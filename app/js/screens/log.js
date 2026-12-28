import * as core from '../core.js';
import { esc, button, pounds, MESSAGES } from '../ui.js';

const PAGE = 30;
const when = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

function describe(state, o) {
  const name = id => esc(state.items[id]?.name ?? '');
  const list = () => o.lines.map(l => `${l.count ?? l.qty} ${name(l.itemId)}`).join('، ');
  if (o.type === 'sale') return `<b>بعت ${o.qty} ${name(o.itemId)}</b> بـ ${pounds(o.revenue)}`;
  if (o.type === 'purchase') return `<b>اشتريت ${list()}</b> بـ ${pounds(o.lines.reduce((a, l) => a + l.paid, o.transport))}`;
  if (o.type === 'opening') return `<b>كان عندك ${list()}</b>`;
  return `<b>مرتجع ${o.qty} ${name(o.itemId)}</b> ${o.condition === 'ok' ? 'سليم' : 'بايظ'}، رجّعت ${pounds(o.refund)}`;
}

function actions(app, o) {
  const { data, state } = app;
  if (data.cancel === o.id) {
    return `<p class="warn">متأكد؟ الحركة هتتلغي من الحساب.</p>${button('confirm', 'أيوه، الغيها', 'btn', o.id)}${button('close', 'لأ')}`;
  }
  const left = o.type === 'sale' ? o.qty - core.returnedQty(state, o.id) : 0;
  if (data.back === o.id) {
    return `<div><label for="f-qty">رجع كام قطعة؟</label><input id="f-qty" data-field="qty" inputmode="numeric" value="${esc(data.qty ?? '1')}"></div>
      ${button('returnOk', 'رجعت سليمة', 'btn', o.id)}${button('returnBad', 'رجعت بايظة', 'btn', o.id)}${button('close', 'إلغاء الأمر')}`;
  }
  return `${left > 0 ? button('askReturn', 'مرتجع', 'btn', o.id) : ''}${button('askCancel', 'إلغاء', 'btn', o.id)}`;
}

export const log = {
  render(app) {
    const { state, data } = app;
    const gone = core.cancelledIds(state);
    const all = state.ops.filter(o => o.type !== 'cancel').reverse();
    const shown = data.shown ?? PAGE;
    return `
      <h2>كل اللي اتسجل</h2>
      ${all.slice(0, shown).map(o => `<div class="entry">${describe(state, o)}<div class="note">${when.format(new Date(o.at))}</div>
        <div class="actions">${gone.has(o.id) ? '<span class="red">اتلغت</span>' : actions(app, o)}</div></div>`).join('') || '<p>لسه مفيش حاجة متسجلة.</p>'}
      ${all.length > shown ? button('older', 'اعرض الأقدم', 'btn wide') : ''}`;
  },
  acts: {
    askCancel(app, id) { app.data = { shown: app.data.shown, cancel: id }; app.toast = null; app.render(); },
    askReturn(app, id) { app.data = { shown: app.data.shown, back: id }; app.toast = null; app.render(); },
    close(app) { app.data = { shown: app.data.shown }; app.render(); },
    older(app) { app.data.shown = (app.data.shown ?? PAGE) + PAGE; app.render(); },
    async confirm(app, id) {
      await app.commit((s, ctx) => core.cancel(s, ctx, id));
      app.data = { shown: app.data.shown };
      app.say('اتلغت');
    },
    returnOk: (app, id) => giveBack(app, id, 'ok'),
    returnBad: (app, id) => giveBack(app, id, 'damaged'),
  },
};

async function giveBack(app, saleId, condition) {
  const qty = core.parseCount(app.data.qty ?? '1');
  if (!qty) return app.say(MESSAGES['bad-count']);
  await app.commit((s, ctx) => core.returnSale(s, ctx, { saleId, qty, condition }));
  app.data = { shown: app.data.shown };
  app.say('اتسجل المرتجع');
}
