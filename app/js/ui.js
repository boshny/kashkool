import { formatMoney, fold } from './core.js';
export { fold };

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = t => String(t ?? '').replace(/[&<>"']/g, m => MAP[m]);
export const num = p => `<bdi>${formatMoney(p)}</bdi>`;
export const pounds = p => `${num(p)} جنيه`;

export const button = (act, label, cls = 'btn', arg = '', extra = '') =>
  `<button type="button" class="${cls}" data-act="${act}" data-arg="${esc(arg)}" ${extra}>${label}</button>`;

const attrs = {
  money: 'inputmode="decimal" autocomplete="off"',
  count: 'inputmode="numeric" autocomplete="off"',
  text: 'autocomplete="off" maxlength="60"',
};
export const field = (name, label, value, kind = 'text', hint = '') =>
  `<label for="f-${name}">${label}</label><input id="f-${name}" data-field="${name}" ${attrs[kind]} value="${esc(value)}" placeholder="${esc(hint)}">`;

export const MESSAGES = {
  'name-required': 'اكتب اسم الصنف',
  'name-long': 'الاسم طويل أوي',
  'name-taken': 'فيه صنف بنفس الاسم',
  'price-required': 'اكتب سعر البيع',
  'cost-required': 'اكتب القطعة واقفة عليك بكام',
  'paid-required': 'اكتب دفعت كام',
  'bad-count': 'اكتب العدد صح',
  'bad-damaged': 'البايظ لازم يبقى أقل من العدد',
  'bad-money': 'اكتب المبلغ صح',
  'bad-discount': 'الخصم أكبر من تمن البيعة',
  'no-lines': 'ضيف صنف للفاتورة الأول',
  'too-big': 'الرقم كبير أوي',
  'has-returns': 'البيعة دي فيها مرتجع، الغي المرتجع الأول',
  'used-later': 'اتباع أو اتضاف عليها بعد كده. الغي الحركات الأحدث الأول',
  'no-op': 'الحركة دي اتلغت قبل كده',
  'bad-file': 'الملف ده مش نسخة كشكول سليمة',
  'newer-file': 'النسخة دي من إصدار أحدث، حدّث التطبيق الأول',
  stale: 'البيانات اتغيرت من شباك تاني، حدّثناها. جرّب تاني',
};
