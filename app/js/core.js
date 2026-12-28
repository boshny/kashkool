// قواعد الحساب فقط: لا واجهة ولا تخزين.
// كل الفلوس أعداد صحيحة بالقروش، والمخزون = (عدد، إجمالي تكلفة) فلا يتخزن متوسط متقرّب.

export const SCHEMA = 2;
export const LOW_STOCK = 3;
export const STALE_DAYS = 30;
const MAX_MONEY = 100_000_000_00;
const MAX_COUNT = 1_000_000;

export class RuleError extends Error {
  constructor(code, data = {}) { super(code); this.code = code; this.data = data; }
}
const need = (cond, code, data) => { if (!cond) throw new RuleError(code, data); };
const isMoney = n => Number.isSafeInteger(n) && n >= 0 && n <= MAX_MONEY;
const isCount = n => Number.isSafeInteger(n) && n >= 0 && n <= MAX_COUNT;

/* ---------- قراءة وكتابة الأرقام ---------- */
function normalize(text) {
  let s = String(text ?? '')
    .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660)
    .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0)
    .replace(/[\s٬]/g, '')
    .replace(/٫/g, '.')
    .replace(/،/g, ',');
  // 1,500 = ألف وخمسمية ، أما 13,5 = تلتاشر ونص
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(/,/g, '.');
  return s;
}
export function parseMoney(text) {
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(normalize(text));
  if (!m || (!m[1] && !m[2])) return null;
  const v = Number(m[1] || 0) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return isMoney(v) ? v : null;
}
export function parseCount(text) {
  const s = normalize(text);
  if (!/^\d+$/.test(s)) return null;
  return isCount(Number(s)) ? Number(s) : null;
}
export function formatMoney(p) {
  const a = Math.abs(p), whole = Math.floor(a / 100), frac = a % 100;
  const tail = frac ? '.' + String(frac).padStart(2, '0').replace(/0$/, '') : '';
  return (p < 0 ? '-' : '') + whole + tail;
}

export const dayOf = date => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'),
].join('-');

/* ---------- الحالة ---------- */
export const emptyState = () => ({ items: {}, ops: [] });

export function applyChange(state, change) {
  const items = { ...state.items };
  for (const it of change.items || []) items[it.id] = it;
  return { items, ops: change.op ? [...state.ops, change.op] : state.ops };
}

export const cancelledIds = state => new Set(state.ops.filter(o => o.type === 'cancel').map(o => o.targetId));
export function activeOps(state) {
  const gone = cancelledIds(state);
  return state.ops.filter(o => o.type !== 'cancel' && !gone.has(o.id));
}

function header(state, ctx, type) {
  const now = ctx.now();
  return { id: ctx.id(), seq: state.ops.reduce((m, o) => Math.max(m, o.seq), 0) + 1, at: now.toISOString(), day: dayOf(now), type };
}
const getItem = (items, id) => { const it = items[id]; need(it, 'no-item'); return it; };

// يغيّر الرصيد ويرجّع التغيير الفعلي، عشان جمع الحركات يساوي الرصيد دايمًا
function move(item, dq, dv) {
  const qty = item.qty + dq;
  let value = item.value + dv;
  if (qty === 0 || (qty > 0 && value < 0)) value = 0;
  return { item: { ...item, qty, value }, line: { itemId: item.id, qty: dq, value: value - item.value } };
}
const meta = it => ({ approx: it.approx, lastUnit: it.lastUnit });

// بحث ومقارنة أسماء مسامحة في الهمزات والتاء المربوطة
export const fold = s => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064b-\u0652]/g, '').replace(/\s+/g, ' ').trim();

// adjust = فلوس تكلفة ملهاش مكان في المخزون ولا في البيعة، فتتخصم من المكسب بدل ما تختفي
const withAdjust = (line, adjust) => (adjust ? { ...line, adjust } : line);

/* ---------- الأصناف ---------- */
function cleanName(name) {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ');
  need(n, 'name-required'); need(n.length <= 60, 'name-long');
  return n;
}

export function createItem(state, ctx, { name, price, openingQty = 0, openingUnitCost = null }) {
  const n = cleanName(name);
  need(!Object.values(state.items).some(i => fold(i.name) === fold(n)), 'name-taken');
  need(isMoney(price) && price > 0, 'price-required');
  need(isCount(openingQty), 'bad-count');
  const item = { id: ctx.id(), name: n, price, qty: 0, value: 0, lastUnit: 0, approx: false, createdDay: dayOf(ctx.now()) };
  // تكلفة اتكتبت من غير كمية: تتحفظ علشان البيع قبل الشروة
  if (!openingQty) return { items: [isMoney(openingUnitCost) ? { ...item, lastUnit: openingUnitCost } : item], op: null };
  need(isMoney(openingUnitCost), 'cost-required');
  const value = openingQty * openingUnitCost;
  need(isMoney(value), 'too-big');
  const moved = move({ ...item, lastUnit: openingUnitCost, approx: true }, openingQty, value);
  const op = { ...header(state, ctx, 'opening'), lines: [moved.line], prev: { [item.id]: meta(item) } };
  return { items: [moved.item], op };
}

export function updateItem(state, id, { name, price }) {
  const it = getItem(state.items, id);
  const n = cleanName(name);
  need(fold(n) === fold(it.name) || !Object.values(state.items).some(i => i.id !== id && fold(i.name) === fold(n)), 'name-taken');
  need(isMoney(price) && price > 0, 'price-required');
  return { items: [{ ...it, name: n, price }], op: null };
}

/* ---------- اشتريت ---------- */
// تقسيم المواصلات حسب تمن كل سطر، والقروش الباقية تتوزع عشان المجموع يطلع مظبوط
export function splitTransport(transport, weights) {
  let w = weights;
  let total = w.reduce((a, b) => a + b, 0);
  if (!total) { w = weights.map(() => 1); total = w.length; }
  const exact = w.map(x => BigInt(transport) * BigInt(x));
  const shares = exact.map(x => Number(x / BigInt(total)));
  let left = transport - shares.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [Number(x % BigInt(total)), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0; k++, left--) shares[order[k][1]]++;
  return shares;
}

export function purchase(state, ctx, { lines, transport = 0 }) {
  need(lines?.length, 'no-lines');
  need(isMoney(transport), 'bad-money');
  for (const l of lines) {
    getItem(state.items, l.itemId);
    need(isCount(l.count) && l.count > 0, 'bad-count');
    need(isCount(l.bad ?? 0) && (l.bad ?? 0) < l.count, 'bad-damaged');
    need(isMoney(l.paid), 'paid-required');
  }
  const shares = splitTransport(transport, lines.map(l => l.paid));
  const work = {}, prev = {};
  const out = lines.map((l, i) => {
    const old = work[l.itemId] ?? state.items[l.itemId];
    prev[l.itemId] ??= meta(old);
    const good = l.count - (l.bad ?? 0);
    const cost = l.paid + shares[i];
    const newQty = old.qty + good;
    let dv = cost, approx = old.approx;
    if (old.qty <= 0) {
      approx = false;
      // لو كان بايع أكتر من الموجود: الباقي يتحسب بتكلفة الشروة الجديدة، والفرق يروح للمكسب (adjust)
      if (newQty > 0) dv = prorate(cost, newQty, good) - old.value;
      else if (old.qty < 0) dv = prorate(-old.value, good, -old.qty);
    }
    const moved = move({ ...old, approx, lastUnit: Math.round(cost / good) }, good, dv);
    work[l.itemId] = moved.item;
    return { ...withAdjust(moved.line, cost - moved.line.value), count: l.count, bad: l.bad ?? 0, paid: l.paid, share: shares[i] };
  });
  return { items: Object.values(work), op: { ...header(state, ctx, 'purchase'), lines: out, transport, prev } };
}

/* ---------- بعت ---------- */
const prorate = (total, part, whole) => Number((BigInt(total) * BigInt(part) * 2n + BigInt(whole)) / (BigInt(whole) * 2n));

export function saleCost(item, n) {
  if (item.qty > 0 && n <= item.qty) return prorate(item.value, n, item.qty);
  const have = Math.max(item.qty, 0);
  return (have ? item.value : 0) + (n - have) * item.lastUnit;
}
export const unitCost = item => (item.qty > 0 ? item.value / item.qty : item.lastUnit);

export function sell(state, ctx, { itemId, qty, unitPrice, discount = 0, allowShort = false, assumedCost = null }) {
  const it = getItem(state.items, itemId);
  need(isCount(qty) && qty > 0, 'bad-count');
  need(isMoney(unitPrice) && unitPrice > 0, 'price-required');
  need(isMoney(discount) && discount <= qty * unitPrice, 'bad-discount');
  const revenue = qty * unitPrice - discount;
  need(isMoney(revenue), 'too-big');
  const short = qty > Math.max(it.qty, 0);
  need(!short || allowShort, 'short', { have: Math.max(it.qty, 0) });
  // مفيش أي تكلفة معروفة: لازم صاحب المحل يقول رقم تقريبي
  const unknown = short && !it.lastUnit;
  need(!unknown || isMoney(assumedCost), 'cost-required');
  const base = unknown ? { ...it, lastUnit: assumedCost } : it;
  const cost = saleCost(base, qty);
  need(isMoney(cost), 'too-big');
  const approx = it.approx || short;
  const moved = move({ ...base, approx }, -qty, -cost);
  const op = { ...header(state, ctx, 'sale'), lines: [withAdjust(moved.line, -cost - moved.line.value)], itemId, qty, unitPrice, discount, revenue, cost, approx, prev: { [itemId]: meta(it) } };
  return { items: [moved.item], op };
}

/* ---------- مرتجع وإلغاء ---------- */
export const returnedQty = (state, saleId) =>
  activeOps(state).filter(o => o.type === 'return' && o.saleId === saleId).reduce((a, o) => a + o.qty, 0);

export function returnSale(state, ctx, { saleId, qty, condition }) {
  const sale = activeOps(state).find(o => o.id === saleId && o.type === 'sale');
  need(sale, 'no-sale');
  need(condition === 'ok' || condition === 'damaged', 'bad-condition');
  const done = returnedQty(state, saleId);
  need(isCount(qty) && qty > 0 && qty <= sale.qty - done, 'bad-count');
  const part = total => prorate(total, done + qty, sale.qty) - prorate(total, done, sale.qty);
  const refund = part(sale.revenue), cost = part(sale.cost);
  const it = getItem(state.items, sale.itemId);
  const moved = condition === 'ok' ? move(it, qty, cost) : null;
  const op = { ...header(state, ctx, 'return'), saleId, itemId: it.id, qty, condition, refund, cost, approx: sale.approx, lines: moved ? [withAdjust(moved.line, cost - moved.line.value)] : [] };
  return { items: moved ? [moved.item] : [], op };
}

export function cancel(state, ctx, targetId) {
  const live = activeOps(state);
  const target = live.find(o => o.id === targetId);
  need(target, 'no-op');
  if (target.type === 'sale') need(!returnedQty(state, targetId), 'has-returns');
  // بيعة اتغطّت بشروة بعدها وطلع فيها فرق تكلفة: الشروة تتلغي الأول
  if (target.type === 'sale' && target.approx) need(!live.some(o => o.type === 'purchase' && o.seq > target.seq && o.lines.some(l => l.itemId === target.itemId && l.adjust)), 'used-later');
  const touched = new Set(target.lines.map(l => l.itemId));
  const usedLater = id => live.some(o => o.seq > target.seq && o.lines.some(l => l.itemId === id));
  // إلغاء شروة اتباع منها بعد كده هيبوّظ التكلفة، فلازم اللي بعدها يتلغي الأول
  if (target.type === 'purchase' || target.type === 'opening') need(![...touched].some(usedLater), 'used-later');
  const work = {}, lines = [];
  for (const l of [...target.lines].reverse()) {
    const moved = move(work[l.itemId] ?? getItem(state.items, l.itemId), -l.qty, -l.value);
    work[l.itemId] = moved.item;
    lines.push(withAdjust(moved.line, -l.value - moved.line.value));
  }
  for (const id of touched) if (target.prev?.[id] && !usedLater(id)) work[id] = { ...work[id], ...target.prev[id] };
  return { items: Object.values(work), op: { ...header(state, ctx, 'cancel'), targetId, lines } };
}

/* ---------- التقارير ---------- */
export function summary(state, period) {
  const out = { sales: 0, profit: 0, pieces: 0, adjust: 0, approx: false, byItem: {} };
  const rowOf = id => (out.byItem[id] ??= { itemId: id, pieces: 0, profit: 0 });
  const live = activeOps(state);
  for (const o of [...live, ...state.ops.filter(x => x.type === 'cancel')]) {
    if (!o.day.startsWith(period)) continue;
    for (const l of o.lines) {
      if (!l.adjust) continue;
      out.adjust += l.adjust; out.profit -= l.adjust; rowOf(l.itemId).profit -= l.adjust;
    }
  }
  for (const o of live) {
    if (!o.day.startsWith(period) || (o.type !== 'sale' && o.type !== 'return')) continue;
    const sales = o.type === 'sale' ? o.revenue : -o.refund;
    const profit = o.type === 'sale' ? o.revenue - o.cost : -(o.refund - (o.condition === 'ok' ? o.cost : 0));
    const pieces = o.type === 'sale' ? o.qty : -o.qty;
    const row = rowOf(o.itemId);
    row.pieces += pieces; row.profit += profit;
    out.sales += sales; out.profit += profit; out.pieces += pieces;
    out.approx ||= !!o.approx;
  }
  out.top = Object.values(out.byItem).filter(r => r.pieces > 0).sort((a, b) => b.pieces - a.pieces || b.profit - a.profit);
  return out;
}

export function lowStock(state) {
  return Object.values(state.items).filter(i => i.qty <= LOW_STOCK).sort((a, b) => a.qty - b.qty);
}
export function staleItems(state, today) {
  const limit = new Date(today + 'T12:00:00');
  limit.setDate(limit.getDate() - STALE_DAYS);
  const edge = dayOf(limit);
  const last = {};
  for (const o of activeOps(state)) if (o.type === 'sale' && o.day > (last[o.itemId] ?? '')) last[o.itemId] = o.day;
  return Object.values(state.items).filter(i => i.qty > 0 && (last[i.id] ?? i.createdDay) <= edge);
}

/* ---------- سعر البيع المقترح (من غير شاشة في المرحلة دي) ---------- */
export function suggestPrice({ stockValue, stockQty, wanted, expenses, sales }) {
  if (!(stockQty > 0) || !(sales > expenses)) return null;
  const top = (BigInt(stockValue) + BigInt(wanted) * BigInt(stockQty)) * BigInt(sales);
  const bottom = BigInt(stockQty) * BigInt(sales - expenses) * 100n;
  return Number((top + bottom - 1n) / bottom) * 100; // مقرّب لأعلى لأقرب جنيه
}

/* ---------- النسخة الاحتياطية ---------- */
export const ACTIVITIES = ['إكسسوارات', 'مكتبة', 'ألعاب', 'طعام', 'مشروبات', 'سوبر ماركت', 'تاني'];

export function exportData(state, settings, now) {
  const { shopName, activity, theme } = settings;
  return { app: 'kashkool', schema: SCHEMA, exportedAt: now.toISOString(), settings: { shopName, activity, theme }, items: Object.values(state.items), ops: state.ops };
}

// يرفض أي ملف ناقص أو متعدّل بحيث الأرصدة متطابقش الحركات
export function readBackup(data) {
  const bad = cond => need(cond, 'bad-file');
  const int = n => Number.isSafeInteger(n);
  const id = s => typeof s === 'string' && /^[\w-]{1,64}$/.test(s);
  const day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const keep = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const time = s => typeof s === 'string' && !Number.isNaN(Date.parse(s));
  bad(data && data.app === 'kashkool' && time(data.exportedAt));
  need(data.schema <= SCHEMA, 'newer-file');
  const s = data.settings;
  bad(s && typeof s.shopName === 'string' && s.shopName && ACTIVITIES.includes(s.activity));
  bad(Array.isArray(data.items) && Array.isArray(data.ops));
  const items = {};
  for (const i of data.items) {
    bad(i && id(i.id) && !items[i.id] && typeof i.name === 'string' && i.name && isMoney(i.price) && int(i.qty) && int(i.value) && int(i.lastUnit) && typeof i.approx === 'boolean' && day(i.createdDay));
    items[i.id] = keep(i, ['id', 'name', 'price', 'qty', 'value', 'lastUnit', 'approx', 'createdDay']);
  }
  const sum = {}, seen = new Set();
  for (const o of data.ops) {
    bad(o && id(o.id) && !seen.has(o.id) && int(o.seq) && day(o.day) && time(o.at) && Array.isArray(o.lines));
    bad(['opening', 'purchase', 'sale', 'return', 'cancel'].includes(o.type));
    seen.add(o.id);
    for (const l of o.lines) {
      bad(l && items[l.itemId] && int(l.qty) && int(l.value) && (l.adjust === undefined || int(l.adjust)));
      const t = (sum[l.itemId] ??= { qty: 0, value: 0 });
      t.qty += l.qty; t.value += l.value;
    }
    if (o.type === 'sale') bad(items[o.itemId] && isCount(o.qty) && o.qty > 0 && isMoney(o.revenue) && int(o.cost) && isMoney(o.unitPrice) && isMoney(o.discount));
    if (o.type === 'return') bad(items[o.itemId] && id(o.saleId) && isCount(o.qty) && isMoney(o.refund) && int(o.cost) && ['ok', 'damaged'].includes(o.condition));
    if (o.type === 'purchase') bad(isMoney(o.transport) && o.lines.every(l => isCount(l.count) && isCount(l.bad) && isMoney(l.paid)));
    if (o.type === 'cancel') bad(id(o.targetId));
  }
  const ops = data.ops.map(o => {
    const out = keep(o, ['id', 'seq', 'at', 'day', 'type', 'itemId', 'qty', 'unitPrice', 'discount', 'revenue', 'cost', 'approx', 'saleId', 'condition', 'refund', 'transport', 'targetId']);
    out.lines = o.lines.map(l => keep(l, o.type === 'purchase' ? ['itemId', 'qty', 'value', 'adjust', 'count', 'bad', 'paid', 'share'] : ['itemId', 'qty', 'value', 'adjust']));
    if (o.prev) {
      out.prev = {};
      for (const [k, v] of Object.entries(o.prev)) {
        bad(items[k] && v && typeof v.approx === 'boolean' && int(v.lastUnit));
        out.prev[k] = { approx: v.approx, lastUnit: v.lastUnit };
      }
    }
    return out;
  });
  for (const i of data.items) bad((sum[i.id]?.qty ?? 0) === i.qty && (sum[i.id]?.value ?? 0) === i.value);
  return {
    settings: { shopName: s.shopName.slice(0, 60), activity: s.activity, theme: ['light', 'dark'].includes(s.theme) ? s.theme : 'auto' },
    state: { items, ops: ops.sort((a, b) => a.seq - b.seq) },
  };
}
