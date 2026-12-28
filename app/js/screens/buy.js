import * as core from '../core.js';
import { esc, button, field, pounds, num, fold, MESSAGES } from '../ui.js';

const NEW = 'new';
const LINE = ['pick', 'name', 'price', 'count', 'paid', 'bad'];
const filled = d => ['name', 'price', 'count', 'paid', 'bad'].some(k => String(d[k] ?? '').trim()) || (d.pick && d.pick !== NEW);
const picked = (state, d) => d.pick ?? (Object.keys(state.items).length ? '' : NEW);

// يقرا السطر المكتوب ويرجّع رسالة لو فيه حاجة ناقصة
function readLine(app) {
  const d = app.data, pick = picked(app.state, d);
  if (!pick) return { error: 'اختار الصنف' };
  const line = {
    pick,
    count: core.parseCount(d.count),
    paid: core.parseMoney(d.paid),
    bad: String(d.bad ?? '').trim() ? core.parseCount(d.bad) : 0,
  };
  if (pick === NEW) {
    line.name = String(d.name ?? '').trim();
    line.price = core.parseMoney(d.price);
    if (!line.name) return { error: MESSAGES['name-required'] };
    const taken = [...Object.values(app.state.items), ...(d.lines ?? [])].some(x => x.name && fold(x.name) === fold(line.name));
    if (taken) return { error: MESSAGES['name-taken'] };
    if (!line.price) return { error: MESSAGES['price-required'] };
  }
  if (!line.count) return { error: MESSAGES['bad-count'] };
  if (line.paid === null) return { error: MESSAGES['paid-required'] };
  if (line.bad === null || line.bad >= line.count) return { error: MESSAGES['bad-damaged'] };
  return { line };
}

const transportOf = d => (String(d.transport ?? '').trim() ? core.parseMoney(d.transport) : 0);
const nameOf = (state, l) => (l.pick === NEW ? l.name : state.items[l.pick].name);

function allLines(app) {
  const lines = [...(app.data.lines ?? [])];
  if (!filled(app.data)) return { lines };
  const { line, error } = readLine(app);
  return error ? { lines, error } : { lines: [...lines, line] };
}

function totals(app) {
  const { lines, error } = allLines(app);
  const transport = transportOf(app.data);
  if (error || transport === null || !lines.length) return '';
  const shares = core.splitTransport(transport, lines.map(l => l.paid));
  const paid = lines.reduce((a, l) => a + l.paid, 0);
  const each = lines.map((l, k) => `<p>${esc(nameOf(app.state, l))}: القطعة هتقف عليك بـ <b>${pounds(Math.round((l.paid + shares[k]) / (l.count - l.bad)))}</b></p>`);
  return `<div class="card">${each.join('')}<h2>دفعت كله ${num(paid + transport)} جنيه</h2></div>`;
}

export const buy = {
  render(app) {
    const { state, data } = app;
    const pick = picked(state, data);
    const lines = data.lines ?? [];
    const options = Object.values(state.items).sort((a, b) => a.name.localeCompare(b.name, 'ar'))
      .map(i => `<option value="${esc(i.id)}" ${pick === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('');
    return `
      <h2>اشتريت</h2>
      ${lines.map((l, k) => `<div class="entry"><b>${esc(nameOf(state, l))}</b>: <bdi>${l.count}</bdi> قطعة بـ ${pounds(l.paid)}${l.bad ? `، منهم ${l.bad} بايظ` : ''}
        <div class="actions">${button('drop', 'شيله من الفاتورة', 'btn', k)}</div></div>`).join('')}
      <label for="f-pick">${lines.length ? 'الصنف اللي بعده' : 'اشتريت إيه؟'}</label>
      <select id="f-pick" data-field="pick" data-change="choose">
        <option value="" ${pick ? '' : 'selected'}>اختار الصنف</option>
        <option value="${NEW}" ${pick === NEW ? 'selected' : ''}>+ صنف جديد</option>
        ${options}
      </select>
      ${pick === NEW ? field('name', 'اسم الصنف', data.name ?? '') + field('price', 'هتبيع القطعة بكام؟', data.price ?? '', 'money') : ''}
      ${field('count', 'كام قطعة؟', data.count ?? '', 'count')}
      ${field('paid', 'دفعت فيهم كام كلهم؟', data.paid ?? '', 'money')}
      ${field('bad', 'فيهم كام بايظ؟', data.bad ?? '', 'count', 'سيبها فاضية لو مفيش')}
      ${button('more', '+ ضيف صنف تاني للفاتورة', 'btn wide')}
      ${field('transport', 'المواصلات', data.transport ?? '', 'money', 'سيبها فاضية لو مفيش')}
      <div id="totals">${totals(app)}</div>
      ${button('save', 'سجّل الفاتورة', 'big', '', 'data-primary')}`;
  },
  input(app) { document.getElementById('totals').innerHTML = totals(app); },
  acts: {
    choose(app) { app.render(); },
    more(app) {
      const { line, error } = readLine(app);
      if (error) return app.say(error);
      app.data.lines = [...(app.data.lines ?? []), line];
      for (const k of LINE) delete app.data[k];
      app.toast = null;
      app.render();
    },
    drop(app, k) { app.data.lines.splice(Number(k), 1); app.render(); },
    async save(app) {
      const { lines, error } = allLines(app);
      if (error) return app.say(error);
      if (!lines.length) return app.say('اكتب اشتريت إيه الأول');
      const transport = transportOf(app.data);
      if (transport === null) return app.say(MESSAGES['bad-money']);
      // الأصناف الجديدة والفاتورة بيتحفظوا مع بعض في مرة واحدة
      await app.commit((state, ctx) => {
        let work = state;
        const created = [];
        const ready = lines.map(l => {
          let itemId = l.pick;
          if (itemId === NEW) {
            const r = core.createItem(work, ctx, { name: l.name, price: l.price });
            work = core.applyChange(work, r);
            created.push(...r.items);
            itemId = r.items[0].id;
          }
          return { itemId, count: l.count, bad: l.bad, paid: l.paid };
        });
        const r = core.purchase(work, ctx, { lines: ready, transport });
        const merged = new Map([...created, ...r.items].map(i => [i.id, i]));
        return { items: [...merged.values()], op: r.op };
      });
      app.invoice = null;
      app.go('items', {}, { replace: true });
      app.say('اتسجلت الفاتورة');
    },
  },
};
