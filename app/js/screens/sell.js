import * as core from '../core.js';
import { esc, button, field, pounds, fold, MESSAGES } from '../ui.js';

// الأكثر بيعًا فوق
function ordered(state, q) {
  const sold = {};
  for (const o of core.activeOps(state)) if (o.type === 'sale') sold[o.itemId] = (sold[o.itemId] ?? 0) + o.qty;
  return Object.values(state.items)
    .filter(i => fold(i.name).includes(fold(q)))
    .sort((a, b) => (sold[b.id] ?? 0) - (sold[a.id] ?? 0) || a.name.localeCompare(b.name, 'ar'));
}
const rows = (state, q) => ordered(state, q).map(i => button('pick', `<b>${esc(i.name)}<small>${pounds(i.price)}</small></b>
  <span class="${i.qty <= core.LOW_STOCK ? 'red' : ''}">موجود <bdi>${i.qty}</bdi></span>`, 'row', i.id)).join('') || '<p>مفيش صنف بالاسم ده</p>';

function read(app) {
  const item = app.state.items[app.data.id], d = app.data;
  const qty = core.parseCount(d.qty ?? '1');
  const unitPrice = d.price === undefined ? item.price : core.parseMoney(d.price);
  const discount = String(d.discount ?? '').trim() ? core.parseMoney(d.discount) : 0;
  return { item, qty, unitPrice, discount };
}

function note(app) {
  const { item, qty, unitPrice, discount } = read(app);
  if (!qty || !unitPrice || discount === null) return '';
  const total = qty * unitPrice - discount;
  if (total < 0) return `<p class="warn">${MESSAGES['bad-discount']}</p>`;
  const loss = total < core.saleCost(item, qty);
  return `<p>الإجمالي <b>${pounds(total)}</b></p>${loss ? '<p class="warn">خلي بالك، كده بتبيع بخسارة</p>' : ''}`;
}

async function record(app, allowShort) {
  const { item, qty, unitPrice, discount } = read(app);
  if (!qty) return app.say(MESSAGES['bad-count']);
  if (!unitPrice) return app.say(MESSAGES['price-required']);
  if (discount === null) return app.say(MESSAGES['bad-money']);
  const assumedCost = String(app.data.cost ?? '').trim() ? core.parseMoney(app.data.cost) : null;
  let change;
  try {
    change = await app.commit((s, ctx) => core.sell(s, ctx, { itemId: item.id, qty, unitPrice, discount, allowShort, assumedCost }));
  } catch (e) {
    if (e.code !== 'short') throw e;
    app.data.short = e.data.have;
    app.toast = null;
    app.render();
    document.getElementById('short')?.scrollIntoView({ block: 'center' });
    return;
  }
  app.go('home', {}, { replace: true });
  app.say(`اتسجلت: ${qty} ${item.name}`, change.op.id);
}

export const sell = {
  render(app) {
    const { state, data } = app;
    if (!state.items[data.id]) {
      return `<h2>بعت إيه؟</h2>
        ${Object.keys(state.items).length > 6 ? field('q', 'دوّر على صنف', data.q ?? '') : ''}
        <div id="list">${Object.keys(state.items).length ? rows(state, data.q ?? '') : `<p>ضيف صنف الأول.</p>${button('go', 'صنف جديد', 'btn wide', 'newItem')}`}</div>`;
    }
    const i = state.items[data.id];
    const short = data.short !== undefined;
    return `
      <h1>${esc(i.name)}</h1>
      <p>موجود <bdi>${i.qty}</bdi></p>
      <label for="f-qty">كام قطعة؟</label>
      <div class="stepper">
        ${button('step', '+', '', '1', 'aria-label="زوّد واحدة"')}
        <input id="f-qty" data-field="qty" inputmode="numeric" autocomplete="off" value="${esc(data.qty ?? '1')}">
        ${button('step', '−', '', '-1', 'aria-label="قلّل واحدة"')}
      </div>
      ${field('price', 'سعر القطعة', data.price ?? core.formatMoney(i.price), 'money')}
      ${data.showDiscount ? field('discount', 'خصم على البيعة كلها', data.discount ?? '', 'money') : button('discount', 'فيه خصم؟')}
      <div id="note">${note(app)}</div>
      ${short
        ? `<div class="warn" id="short">المسجل عندك ${data.short} بس. متأكد إنك بعت أكتر؟</div>${i.lastUnit ? '' : field('cost', 'القطعة واقفة عليك بكام تقريبًا؟', data.cost ?? '', 'money')}${button('force', 'بيع برضه', 'big')}`
        : button('record', 'سجّل', 'big', '', 'data-primary')}`;
  },
  input(app, el) {
    if (el.dataset.field === 'q') { document.getElementById('list').innerHTML = rows(app.state, app.data.q); return; }
    if (el.dataset.field === 'cost') return;
    if (app.data.short !== undefined) { delete app.data.short; app.render(); return; }
    document.getElementById('note').innerHTML = note(app);
  },
  acts: {
    pick(app, id) { app.toast = null; app.go('sell', { id }, { push: true }); },
    step(app, by) {
      app.data.qty = String(Math.max(1, (core.parseCount(app.data.qty ?? '1') ?? 1) + Number(by)));
      delete app.data.short;
      app.toast = null;
      app.render();
    },
    discount(app) { app.data.showDiscount = true; app.render(); document.getElementById('f-discount').focus(); },
    record: app => record(app, false),
    force: app => record(app, true),
  },
};
