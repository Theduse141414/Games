/* Speicher: Schlüssel/Wert im Arbeitsspeicher, dauerhaft gesichert in einer von zwei Ablagen.
 *
 *   lokal  IndexedDB im Browser (Datei geöffnet oder selbst gehostet)
 *   wolke  Datenbank des Claude-Artefakts, privat je Person, auf allen Geräten gleich
 *
 * Schlüssel: "d:<id>" Stapel, "n:<id>" Notiz, "l:<tag>:<gerät>" Tagesprotokoll, "s" Einstellungen.
 * Gelöschtes wird als null gespeichert, damit andere Geräte es mitbekommen.
 */
(function (root) {
  "use strict";
  const SHARDS = 48, PENDING = "behalt-offen";
  const data = new Map();
  const pending = new Map();
  let backend = null, timer = 0, flushing = null, listener = () => {}, onError = () => {};

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* privat */ } },
  };
  let device = ls.get("behalt-geraet");
  if (!device) { device = root.Cards.uid().slice(0, 6); ls.set("behalt-geraet", device); }

  // ---------- lokal: IndexedDB ----------
  const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function openLocal() {
    let db = null;
    const mem = new Map();
    try {
      const o = indexedDB.open("behalt", 1);
      o.onupgradeneeded = () => { o.result.createObjectStore("kv"); o.result.createObjectStore("img"); };
      db = await req(o);
    } catch { /* kein IndexedDB: nur für diese Sitzung */ }
    return {
      kind: db ? "lokal" : "fluechtig",
      async load() {
        if (!db) return;
        const st = db.transaction("kv").objectStore("kv");
        const [keys, vals] = await Promise.all([req(st.getAllKeys()), req(st.getAll())]);
        keys.forEach((k, i) => data.set(k, vals[i]));
      },
      async write(batch) {
        if (!db) return;
        const tx = db.transaction("kv", "readwrite"), st = tx.objectStore("kv");
        for (const [k, v] of batch) v == null ? st.delete(k) : st.put(v, k);
        await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
      },
      canImage: true,
      async putImage(blob) {
        const id = "l:" + root.Cards.uid();
        if (db) await req(db.transaction("img", "readwrite").objectStore("img").put(blob, id));
        else mem.set(id, blob);
        return id;
      },
      async getImage(id) {
        const b = db ? await req(db.transaction("img").objectStore("img").get(id)) : mem.get(id);
        return b ? URL.createObjectURL(b) : "";
      },
      async dropImage(id) { if (db) await req(db.transaction("img", "readwrite").objectStore("img").delete(id)); },
    };
  }

  // ---------- Wolke: Datenbank des Artefakts ----------
  // Alle Einträge verteilen sich auf feste Dokumente; so kostet ein Import von 500 Karten
  // höchstens 48 Schreibvorgänge, und jede Antwort ändert nur ihren eigenen Schlüssel.
  function shardOf(key) {
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    return "s" + ((h >>> 0) % SHARDS);
  }
  function same(a, b) {
    if (a == null || b == null) return a == b;
    if (typeof a !== "object" || typeof b !== "object") return a === b;
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
  }
  async function openCloud() {
    const use = root.claude && root.claude.use;
    if (!use) return null;
    const [db, user] = await Promise.all([root.claude.use("db"), root.claude.use("user")]);
    const id = db && user ? await user.id() : null;
    if (!id || (await user.can("data.write")) === false) return null;
    const col = db.collection("data/users/" + id);
    const assets = await root.claude.use("assets").catch(() => null);
    const known = new Set();

    return {
      kind: "wolke",
      load(slow) {
        return new Promise((ok, no) => {
          let ready = false;
          const t = setTimeout(() => { if (!ready) slow(); }, 10000);
          col.onSnapshot((snap) => {
            let changed = false;
            for (const { type, doc } of snap.docChanges()) {
              if (type === "removed") { known.delete(doc.id); continue; }
              if (!doc.metadata.fromCache) known.add(doc.id);
              const items = (doc.data() || {}).i || {};
              for (const k in items) {
                if (pending.has(k)) continue;   // eigene, noch nicht gesicherte Änderung geht vor
                if (same(data.get(k), items[k])) continue;
                items[k] == null ? data.delete(k) : data.set(k, structuredClone(items[k]));
                changed = true;
              }
            }
            if (!ready && !snap.metadata.fromCache) { ready = true; clearTimeout(t); ok(); }
            else if (ready && changed) listener("fern");
          }, (e) => { clearTimeout(t); ready ? onError(e) : no(e); });
        });
      },
      async write(batch) {
        const groups = new Map();
        for (const [k, v] of batch) {
          const s = shardOf(k);
          if (!groups.has(s)) groups.set(s, {});
          groups.get(s)[k] = v ?? null;
        }
        const jobs = [...groups];
        const save = async (s, i) => {
          const ref = col.doc(s);
          if (!known.has(s) && !(await ref.get()).exists) await ref.set({ i });
          else await ref.update({ i });
          known.add(s);
        };
        await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await save(...jobs.shift()); }));
      },
      canImage: !!assets,
      putImage: async (blob) => "a:" + (await assets.upload(blob)).id,
      getImage: async (id) => "/_blob/" + id.slice(2),
      async dropImage(id) { if (assets) await assets.delete(id.slice(2)); },
    };
  }

  // ---------- gemeinsame Oberfläche ----------
  // Sicherheitsnetz: Schließt jemand den Tab vor dem Sichern, geht nichts verloren
  function stash() {
    ls.set(PENDING, null);
    if (pending.size) ls.set(PENDING, JSON.stringify([...pending]));
  }
  let stashSoon = false;
  function stashLater() {
    if (stashSoon) return;
    stashSoon = true;
    queueMicrotask(() => { stashSoon = false; stash(); });
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(flush, ms); }
  let tries = 0;
  async function flush() {
    clearTimeout(timer);
    if (flushing) { await flushing; return pending.size ? flush() : undefined; }
    if (!pending.size || !backend) return;
    const batch = [...pending];
    flushing = backend.write(batch).then(() => {
      for (const [k, v] of batch) if (pending.get(k) === v) pending.delete(k);
      tries = 0;
      stash();
    }, (e) => {
      const retry = !["quota_exceeded", "revoked", "not_granted", "invalid_argument"].includes(e && e.code);
      if (retry && tries++ < 6) schedule(1500 * 2 ** tries);
      else onError(e);
    });
    await flushing;
    flushing = null;
  }
  function set(key, value) {
    value == null ? data.delete(key) : data.set(key, value);
    // Kopie: so bleibt erkennbar, ob sich der Eintrag während des Sicherns noch einmal geändert hat
    pending.set(key, value == null ? null : structuredClone(value));
    stashLater();
    schedule(400);
  }

  const urls = new Map();
  const Store = {
    device,
    get kind() { return backend ? backend.kind : ""; },
    get canImage() { return !!backend && backend.canImage; },
    async open({ slow, change, error }) {
      listener = change; onError = error;
      try {
        backend = await openCloud();
        if (backend) await backend.load(slow);
      } catch (e) { onError(e); data.clear(); backend = null; }
      if (!backend) { backend = await openLocal(); await backend.load(); }
      // Was beim letzten Schließen noch nicht gesichert war
      try {
        for (const [k, v] of JSON.parse(ls.get(PENDING) || "[]")) set(k, v);
      } catch { ls.set(PENDING, null); }
      addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
      addEventListener("pagehide", flush);
    },
    get: (k) => data.get(k),
    set, flush,
    entries: (prefix) => [...data].filter(([k]) => k.startsWith(prefix)),
    async putImage(blob) {
      const id = await backend.putImage(blob);
      urls.set(id, URL.createObjectURL(blob));
      return id;
    },
    async image(id) {
      if (!urls.has(id)) urls.set(id, await backend.getImage(id).catch(() => ""));
      return urls.get(id);
    },
    dropImage: (id) => backend.dropImage(id).catch(() => {}),
  };
  root.Store = Store;
})(self);
