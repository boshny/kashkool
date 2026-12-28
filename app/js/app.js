import * as core from './core.js';
import * as db from './db.js';
import { esc, button, MESSAGES } from './ui.js';
import { screens } from './screens/index.js';

export const VERSION = '1.0.1';
const HOUR = 3600_000;
const root = document.getElementById('app');
const TABS = [['home', 'الرئيسية'], ['items', 'البضاعة'], ['reports', 'كسبت كام'], ['settings', 'الإعدادات']];
const PARENT = { item: 'items', newItem: 'items', buy: 'items', sell: 'home', log: 'reports' };

const newId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const ctx = { id: newId, now: () => new Date() };

export const app = {
  state: core.emptyState(),
  settings: null,
  view: 'home',
  data: {},          // مسودة الشاشة الحالية
  toast: null,
  busy: false,
  invoice: null,     // الفاتورة اللي لسه متسجلتش
  ctx,

  go(view, data = {}, { replace = false, push = false } = {}) {
    const leaving = this.view;
    this.view = view;
    this.data = view === 'buy' ? (this.invoice ??= {}) : data;
    history[!push && (replace || leaving === view) ? 'replaceState' : 'pushState']({ view, data }, '');
    this.render();
    window.scrollTo(0, 0);
  },

  say(text, undo) {
    this.toast = { text, undo };
    this.render();
  },

  render() {
    applyTheme(this.settings?.theme);
    const view = this.settings ? this.view : 'setup';
    const screen = screens[view] ?? screens.home;
    const current = PARENT[view] ?? view;
    const nav = this.settings
      ? `<nav>${TABS.map(([v, t]) => button('go', t, '', v, v === current ? 'aria-current="page"' : '')).join('')}</nav>`
      : '';
    const toast = this.toast
      ? `<div class="toast" role="status"><span>${esc(this.toast.text)}</span>${this.toast.undo ? button('undo', 'رجّع', '') : ''}</div>`
      : '';
    const active = document.activeElement;
    const focused = active?.id, start = active?.selectionStart, end = active?.selectionEnd;
    root.innerHTML = nav + `<main>${screen.render(this)}</main>` + toast;
    if (focused) {
      const next = document.getElementById(focused);
      next?.focus({ preventScroll: true });
      if (next && typeof start === 'number') next.setSelectionRange?.(start, end);
    }
    screen.mounted?.(this);
  },

  // الطريق الوحيد لتغيير البيانات: احسب ← احفظ ← حدّث الشاشة
  async commit(build) {
    const change = build(this.state, this.ctx);
    await this.hourlySnapshot();
    this.settings = await db.commit(change, this.settings);
    this.state = core.applyChange(this.state, change);
    return change;
  },

  async hourlySnapshot() {
    const now = Date.now();
    if (!this.state.ops.length || now - (this.settings.lastSnapshotAt ?? 0) < HOUR) return;
    await this.snapshot('hourly');
  },

  async snapshot(reason) {
    const now = new Date();
    await db.addSnapshot(reason, core.exportData(this.state, this.settings, now), now.toISOString());
    this.settings = { ...this.settings, lastSnapshotAt: now.getTime() };
  },

  async saveSettings(patch) {
    this.settings = await db.commit(null, { ...this.settings, ...patch });
  },

  async reload() {
    const { settings, state } = await db.load();
    this.settings = settings;
    this.state = state;
  },

  async start(shopName, activity) {
    this.settings = await db.commit(null, { shopName, activity, theme: 'auto', rev: 0, appVersion: VERSION, createdAt: Date.now() });
    navigator.storage?.persist?.().catch(() => {});
  },
};

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
export const isDark = theme => (theme === 'dark' || (theme !== 'light' && darkQuery.matches));
function applyTheme(theme) {
  const dark = isDark(theme);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#0b0b0b' : '#faf5e6';
}
darkQuery.addEventListener('change', () => app.render());

async function handle(fn) {
  if (app.busy) return; // دوستين ورا بعض ميسجلوش مرتين
  app.busy = true;
  try {
    await fn();
  } catch (e) {
    if (e.code === 'stale') await app.reload();
    if (!MESSAGES[e.code]) console.error(e);
    app.say(MESSAGES[e.code] ?? 'محصلش حفظ. جرّب تاني');
  } finally {
    app.busy = false;
  }
}

const globalActs = {
  go: (a, view) => { a.toast = null; a.go(view); },
  async undo(a) {
    const id = a.toast?.undo;
    if (!id) return;
    await a.commit((s, c) => core.cancel(s, c, id));
    a.say('رجّعنا البيعة');
  },
};

root.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const { act, arg } = el.dataset;
  const fn = globalActs[act] ?? screens[app.settings ? app.view : 'setup']?.acts?.[act] ?? screens.shared?.acts?.[act];
  if (fn) handle(() => fn(app, arg, el));
});
root.addEventListener('input', e => {
  const el = e.target.closest('[data-field]');
  if (!el) return;
  app.data[el.dataset.field] = el.value;
  screens[app.settings ? app.view : 'setup']?.input?.(app, el);
});
root.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const fn = screens[app.settings ? app.view : 'setup']?.acts?.[el.dataset.change];
  if (fn) handle(() => fn(app, el.value, el));
});
// زرار Enter في الكيبورد = الزرار الأساسي في الشاشة
root.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input[data-field]')) {
    e.preventDefault();
    root.querySelector('[data-primary]')?.click();
  }
});
addEventListener('popstate', e => {
  app.view = e.state?.view ?? 'home';
  app.data = app.view === 'buy' ? (app.invoice ??= {}) : (e.state?.data ?? {});
  app.toast = null;
  app.render();
});

async function boot() {
  try {
    await app.reload();
    if (app.settings) {
      // قبل ما إصدار جديد يلمس البيانات: نقطة رجوع
      if (app.settings.appVersion !== VERSION) {
        await app.snapshot('update');
        await app.saveSettings({ appVersion: VERSION });
      } else if (app.state.ops.length && Date.now() - (app.settings.lastSnapshotAt ?? 0) >= HOUR) {
        await app.snapshot('hourly');
        await app.saveSettings({});
      }
    }
    history.replaceState({ view: 'home', data: {} }, '');
    app.render();
  } catch (e) {
    console.error(e);
    root.innerHTML = '<p class="loading">مقدرناش نفتح البيانات. اقفل التطبيق وافتحه تاني، ومتمسحش بيانات المتصفح.</p>';
  }
}
// رجعت للتطبيق بعد فترة: اقرا آخر بيانات واعرض النهارده مش امبارح
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !app.settings || app.busy) return;
  handle(async () => { await app.reload(); app.render(); });
});
navigator.serviceWorker?.register('./sw.js').catch(e => console.error(e));
boot();
