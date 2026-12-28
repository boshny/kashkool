// IndexedDB: كل عملية بتتحفظ في معاملة واحدة (يا كلها يا ولا حاجة)
const NAME = 'kashkool';
const KEEP_SNAPSHOTS = 24;
let opening;

function open() {
  return (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('settings');
      db.createObjectStore('items', { keyPath: 'id' });
      db.createObjectStore('ops', { keyPath: 'id' });
      db.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  }));
}

async function tx(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode, { durability: 'strict' });
    const out = {};
    t.oncomplete = () => resolve(out.value);
    t.onabort = () => reject(out.error ?? t.error ?? new Error('abort'));
    work(t, out);
  });
}

export function load() {
  return tx(['settings', 'items', 'ops'], 'readonly', (t, out) => {
    const s = t.objectStore('settings').get('main');
    const i = t.objectStore('items').getAll();
    const o = t.objectStore('ops').getAll();
    o.onsuccess = () => {
      out.value = {
        settings: s.result ?? null,
        state: { items: Object.fromEntries(i.result.map(x => [x.id, x])), ops: o.result.sort((a, b) => a.seq - b.seq) },
      };
    };
  });
}

// بيرفض الحفظ لو البيانات اتغيرت من شباك تاني، عشان الأرصدة متتلخبطش
function guarded(stores, rev, work) {
  return tx(stores, 'readwrite', (t, out) => {
    const get = t.objectStore('settings').get('main');
    get.onsuccess = () => {
      if ((get.result?.rev ?? 0) !== rev) {
        out.error = Object.assign(new Error('stale'), { code: 'stale' });
        t.abort();
        return;
      }
      work(t, out);
    };
  });
}

export function commit(change, settings) {
  const next = { ...settings, rev: (settings.rev ?? 0) + 1 };
  return guarded(['settings', 'items', 'ops'], settings.rev ?? 0, (t, out) => {
    for (const item of change?.items ?? []) t.objectStore('items').put(item);
    if (change?.op) t.objectStore('ops').add(change.op);
    t.objectStore('settings').put(next, 'main');
    out.value = next;
  });
}

export function replaceAll(state, settings, rev) {
  const next = { ...settings, rev: rev + 1 };
  return guarded(['settings', 'items', 'ops'], rev, (t, out) => {
    const items = t.objectStore('items'), ops = t.objectStore('ops');
    items.clear(); ops.clear();
    for (const i of Object.values(state.items)) items.put(i);
    for (const o of state.ops) ops.put(o);
    t.objectStore('settings').put(next, 'main');
    out.value = next;
  });
}

export function addSnapshot(reason, data, at) {
  return tx(['snapshots'], 'readwrite', t => {
    const store = t.objectStore('snapshots');
    store.add({ reason, at, data });
    const keys = store.getAllKeys();
    keys.onsuccess = () => keys.result.slice(0, -KEEP_SNAPSHOTS).forEach(k => store.delete(k));
  });
}

export function listSnapshots() {
  return tx(['snapshots'], 'readonly', (t, out) => {
    const all = t.objectStore('snapshots').getAll();
    all.onsuccess = () => { out.value = all.result.reverse(); };
  });
}
