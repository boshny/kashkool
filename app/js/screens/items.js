import * as core from '../core.js';
import { esc, button, field, pounds, num, fold, MESSAGES } from '../ui.js';

const byName = state => Object.values(state.items).sort((a, b) => a.name.localeCompare(b.name, 'ar'));

const rows = (state, q) => {
  const list = byName(state).filter(i => fold(i.name).includes(fold(q)));
  if (!list.length) return `<p>${q ? 'مفيش صنف بالاسم ده' : 'لسه مفيش أصناف. دوس «صنف جديد».'}</p>`;
  return list.map(i => button('open', `<b>${esc(i.name)}<small>${pounds(i.price)}</small></b>
    <span class="${i.qty <= core.LOW_STOCK ? 'red' : ''}">موجود <b><bdi>${i.qty}</bdi></b></span>`, 'row', i.id)).join('');
};

export const items = {
  render: ({ state, data }) => `
    ${button('go', '+ صنف جديد', 'btn wide', 'newItem')}
    ${button('go', 'اشتريت', 'btn wide', 'buy')}
    ${Object.keys(state.items).length > 6 ? field('q', 'دوّر على صنف', data.q ?? '') : ''}
    <div id="list">${rows(state, data.q ?? '')}</div>`,
  input(app) { document.getElementById('list').innerHTML = rows(app.state, app.data.q); },
  acts: { open(app, id) { app.toast = null; app.go('item', { id }); } },
};

export const item = {
  render({ state, data }) {
    const i = state.items[data.id];
    if (!i) return '<p>الصنف ده مش موجود.</p>';
    return `
      <h1>${esc(i.name)}</h1>
      <div class="card"><h2>موجود</h2><div class="num"><bdi>${i.qty}</bdi></div></div>
      <div class="card"><h2>القطعة واقفة عليك بـ</h2><div class="num">${num(Math.round(core.unitCost(i)))} <small>جنيه</small></div>
        ${i.approx ? '<div class="note">رقم تقريبي</div>' : ''}</div>
      ${field('name', 'الاسم', data.name ?? i.name)}
      ${field('price', 'سعر البيع', data.price ?? core.formatMoney(i.price), 'money')}
      ${button('save', 'احفظ التعديل', 'btn wide', '', 'data-primary')}`;
  },
  acts: {
    async save(app) {
      const i = app.state.items[app.data.id];
      const name = app.data.name ?? i.name;
      const price = app.data.price === undefined ? i.price : core.parseMoney(app.data.price);
      await app.commit(s => core.updateItem(s, i.id, { name, price }));
      app.say('اتحفظ');
    },
  },
};

export const newItem = {
  render: ({ data }) => `
    <h2>صنف جديد</h2>
    ${field('name', 'اسم الصنف', data.name ?? '', 'text', 'مثلًا: حلق ستانلس')}
    ${field('price', 'بتبيع القطعة بكام؟', data.price ?? '', 'money')}
    ${field('qty', 'عندك منه كام دلوقتي؟', data.qty ?? '', 'count', 'سيبها فاضية لو مفيش')}
    ${field('cost', 'القطعة واقفة عليك بكام تقريبًا؟', data.cost ?? '', 'money')}
    ${button('add', 'ضيف الصنف', 'big', '', 'data-primary')}`,
  acts: {
    async add(app) {
      const { name, price, qty, cost } = app.data;
      const openingQty = String(qty ?? '').trim() ? core.parseCount(qty) : 0;
      if (openingQty === null) return app.say(MESSAGES['bad-count']);
      await app.commit((s, ctx) => core.createItem(s, ctx, {
        name, price: core.parseMoney(price), openingQty, openingUnitCost: core.parseMoney(cost),
      }));
      app.go('items', {}, { replace: true });
      app.say('اتضاف الصنف');
    },
  },
};
