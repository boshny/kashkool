import * as core from './core.js';
import * as db from './db.js';
import { esc, button } from './ui.js';

const MAX_FILE = 25 * 1024 * 1024;
const when = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const formatWhen = t => when.format(new Date(t));

// امتداد txt عشان الموبايل يرضى يبعته على واتساب (Chrome بيرفض مشاركة ملفات json)
export function backupFile(app) {
  const now = new Date();
  const json = JSON.stringify(core.exportData(app.state, app.settings, now));
  return new File([json], `kashkool-${core.dayOf(now)}.txt`, { type: 'text/plain' });
}

export function parseBackup(data) {
  return { ...core.readBackup(data), at: data.exportedAt };
}

export async function readFile(file) {
  let data;
  try {
    if (file.size > MAX_FILE) throw new Error('size');
    data = JSON.parse(await file.text());
  } catch {
    throw new core.RuleError('bad-file');
  }
  return parseBackup(data);
}

export async function restore(app, backup, version) {
  if (app.settings) await app.snapshot('before-restore'); // الوضع الحالي محفوظ قبل أي رجوع
  const base = app.settings ?? { createdAt: Date.now(), appVersion: version };
  await db.replaceAll(backup.state, { ...base, ...backup.settings }, app.settings?.rev ?? 0);
  await app.reload();
  app.go('home', {}, { replace: true });
  app.say('رجّعنا النسخة');
}

export const filePicker = label =>
  `<label class="btn wide file">${label}<input type="file" data-change="pickFile" accept=".txt,.json,text/plain,application/json"></label>`;

export function confirmCard(backup) {
  return `<div class="warn" id="confirm">هترجع لنسخة «${esc(backup.settings.shopName)}»
      بتاريخ ${formatWhen(backup.at)}، فيها ${Object.keys(backup.state.items).length} صنف.
      اللي متسجل دلوقتي هيتبدل بيها.</div>
    ${button('restore', 'أيوه، رجّعها', 'btn wide')}${button('cancelRestore', 'لأ', 'btn wide')}`;
}
