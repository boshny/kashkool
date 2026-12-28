import * as db from '../db.js';
import { button } from '../ui.js';
import { backupFile, readFile, parseBackup, restore, filePicker, confirmCard, formatWhen } from '../backup.js';
import { isDark, VERSION } from '../app.js';

const REASONS = { hourly: 'نقطة رجوع تلقائية', 'before-restore': 'قبل آخر استرجاع', update: 'قبل تحديث التطبيق' };

function ask(app, backup) {
  app.data.confirm = backup;
  app.toast = null;
  app.render();
  document.getElementById('confirm').scrollIntoView({ block: 'center' });
}

async function saved(app) {
  await app.saveSettings({ lastBackupAt: Date.now() });
  app.say('اتعملت النسخة. خليها في مكان برا الموبايل');
}

export const settings = {
  render({ settings: s, data }) {
    const canShare = !!navigator.canShare?.({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] });
    const points = data.points;
    return `
      <h2>النسخة الاحتياطية</h2>
      <p>${s.lastBackupAt ? `آخر نسخة: ${formatWhen(s.lastBackupAt)}` : 'لسه معملتش ولا نسخة. لو الموبايل ضاع، البيانات تضيع معاه.'}</p>
      ${canShare ? button('share', 'ابعت نسخة (واتساب أو Drive)', 'big') : ''}
      ${button('download', 'نزّل نسخة على الجهاز', 'btn wide')}
      ${data.confirm ? confirmCard(data.confirm) : filePicker('استرجع من ملف')}
      ${button('points', 'ارجع لوقت قبل كده', 'btn wide')}
      ${points ? (points.map(p => button('point', `<b>${REASONS[p.reason] ?? p.reason}</b><span>${formatWhen(p.at)}</span>`, 'row', p.id)).join('') || '<p>لسه مفيش نقط رجوع.</p>') : ''}
      <h2>الشكل</h2>
      ${button('dark', `<b>الوضع الليلي</b><span>${isDark(s.theme) ? 'شغال ✓' : 'مقفول'}</span>`, 'row')}
      <p class="note">إصدار ${VERSION}</p>`;
  },
  acts: {
    async share(app) {
      const file = backupFile(app);
      try {
        await navigator.share({ files: [file], title: 'نسخة كشكول المحل' });
      } catch (e) {
        if (e.name !== 'AbortError') app.say('المشاركة منفعتش، دوس «نزّل نسخة»');
        return;
      }
      await saved(app);
    },
    async download(app) {
      const file = backupFile(app);
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      await saved(app);
    },
    async pickFile(app, _value, el) {
      const file = el.files[0];
      el.value = '';
      if (file) ask(app, await readFile(file));
    },
    async points(app) {
      app.data.points = await db.listSnapshots();
      app.toast = null;
      app.render();
    },
    point(app, id) { ask(app, parseBackup(app.data.points.find(p => String(p.id) === id).data)); },
    async restore(app) { await restore(app, app.data.confirm, VERSION); },
    cancelRestore(app) { delete app.data.confirm; app.render(); },
    async dark(app) {
      await app.saveSettings({ theme: isDark(app.settings.theme) ? 'light' : 'dark' });
      app.render();
    },
  },
};
