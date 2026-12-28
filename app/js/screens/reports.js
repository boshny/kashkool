import * as core from '../core.js';
import { esc, button, num, pounds } from '../ui.js';

export const reports = {
  render({ state, data }) {
    const month = data.period === 'month';
    const today = core.dayOf(new Date());
    const r = core.summary(state, month ? today.slice(0, 7) : today);
    const top = r.top.slice(0, 5).map(x => `<div class="row"><b>${esc(state.items[x.itemId].name)}<small>اتباع <bdi>${x.pieces}</bdi> قطعة</small></b>
      <span>${x.profit < 0 ? `<span class="red">خسارة ${pounds(-x.profit)}</span>` : `كسبت ${pounds(x.profit)}`}</span></div>`).join('');
    const stale = core.staleItems(state, today);
    return `
      <div class="grid">
        ${button('period', 'النهارده', 'btn', 'day', `aria-pressed="${!month}"`)}
        ${button('period', 'الشهر ده', 'btn', 'month', `aria-pressed="${month}"`)}
      </div>
      <div class="card ${r.profit < 0 ? 'red' : ''}"><h2>${r.profit < 0 ? 'خسرت' : 'كسبت'}</h2>
        <div class="num">${num(Math.abs(r.profit))} <small>جنيه</small></div>
        <div class="note">قبل المصاريف${r.approx ? '، ورقم تقريبي' : ''}${r.adjust ? '، ومحسوب فيه فرق تكلفة بضاعة اتباعت قبل ما تتسجل' : ''}</div></div>
      <div class="card"><h2>بعت بـ</h2><div class="num">${num(r.sales)} <small>جنيه</small></div></div>
      <h2>أكتر حاجة اتباعت</h2>
      ${top || `<p>لسه مبعتش حاجة ${month ? 'الشهر ده' : 'النهارده'}.</p>`}
      ${stale.length ? `<h2>بضاعة راكدة</h2><p>مبعتش منها من ${core.STALE_DAYS} يوم:</p>${stale.map(i => `<div class="row"><b>${esc(i.name)}</b><span>موجود <bdi>${i.qty}</bdi></span></div>`).join('')}` : ''}
      ${button('go', 'كل اللي اتسجل (مرتجع أو إلغاء)', 'btn wide', 'log')}`;
  },
  acts: { period(app, period) { app.data.period = period; app.toast = null; app.render(); } },
};
