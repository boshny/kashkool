import * as core from '../core.js';
import { esc, button, num } from '../ui.js';

const WEEK = 7 * 24 * 3600_000;

export const home = {
  render({ state, settings }) {
    const today = core.summary(state, core.dayOf(new Date()));
    const hasItems = Object.keys(state.items).length > 0;
    const low = core.lowStock(state);
    const needsBackup = state.ops.length && Date.now() - (settings.lastBackupAt ?? settings.createdAt) > WEEK;
    const profit = today.profit < 0
      ? `<div class="card red"><h2>خسرت النهارده</h2><div class="num">${num(-today.profit)} <small>جنيه</small></div></div>`
      : `<div class="card"><h2>كسبت منهم</h2><div class="num">${num(today.profit)} <small>جنيه</small></div>
         <div class="note">قبل المصاريف${today.approx ? '، ورقم تقريبي' : ''}${today.adjust ? '، ومحسوب فيه فرق تكلفة بضاعة اتباعت قبل ما تتسجل' : ''}</div></div>`;
    return `
      <h1>${esc(settings.shopName)}</h1>
      <div class="card"><h2>مبيعات النهارده</h2><div class="num">${num(today.sales)} <small>جنيه</small></div></div>
      ${profit}
      ${hasItems
        ? button('go', 'بعت', 'big', 'sell', 'data-primary') + button('go', 'اشتريت', 'btn wide', 'buy')
        : `<p>الكشكول لسه فاضي. ابدأ بأول صنف عندك.</p>${button('go', 'ضيف أول صنف', 'big', 'newItem', 'data-primary')}`}
      ${needsBackup ? `<div class="warn">بقالك فترة معملتش نسخة احتياطية. ${button('go', 'اعمل نسخة', 'btn', 'settings')}</div>` : ''}
      ${low.slice(0, 5).map(i => `<p class="red">✎ <b>${esc(i.name)}</b> ${i.qty > 0 ? `قرب يخلص، فاضل ${i.qty}` : i.qty === 0 ? 'خلص' : `خلص، وبعت ${-i.qty} زيادة عن المسجل`}</p>`).join('')}
      ${low.length > 5 ? `<p class="red">و${low.length - 5} أصناف تانية قربت تخلص</p>` : ''}`;
  },
};
