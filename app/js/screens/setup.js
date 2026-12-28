import { ACTIVITIES } from '../core.js';
import { button, field } from '../ui.js';
import { readFile, restore, filePicker, confirmCard } from '../backup.js';
import { VERSION } from '../app.js';

export const setup = {
  render: ({ data }) => `
    <h1>أهلًا بيك</h1>
    ${field('name', 'اسم محلك إيه؟', data.name ?? '', 'text', 'مثلًا: إكسسوارات نور')}
    <h2>بتبيع إيه؟</h2>
    <div class="grid">${ACTIVITIES.map(t => button('pick', t, 'btn', t, `aria-pressed="${data.activity === t}"`)).join('')}</div>
    ${button('start', 'كمّل بالجاهز', 'big', '', 'data-primary')}
    ${data.confirm ? confirmCard(data.confirm) : filePicker('عندي نسخة قديمة، رجّعها')}`,
  acts: {
    async pickFile(app, _value, el) {
      const file = el.files[0];
      el.value = '';
      if (!file) return;
      app.data.confirm = await readFile(file);
      app.toast = null;
      app.render();
    },
    async restore(app) { await restore(app, app.data.confirm, VERSION); },
    cancelRestore(app) { delete app.data.confirm; app.render(); },
    pick(app, activity) { app.data.activity = activity; app.toast = null; app.render(); },
    async start(app) {
      const name = String(app.data.name ?? '').trim();
      if (!name) return app.say('اكتب اسم المحل');
      if (!app.data.activity) return app.say('اختار بتبيع إيه');
      await app.start(name.slice(0, 60), app.data.activity);
      app.toast = null;
      app.go('home', {}, { replace: true });
    },
  },
};
