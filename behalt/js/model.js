/* Stapel, Notizen, Lernprotokoll und die Auswahl der nächsten Karte. Kein DOM. */
(function (root) {
  "use strict";
  const { FSRS, Cards, Store } = root;
  const COLORS = ["rosa", "gelb", "blau", "gruen", "orange", "flieder"];
  const LEARN_AHEAD = 20 * FSRS.MIN;
  const LEECH = 8;               // ab so vielen Aussetzern gilt eine Karte als schwierig
  const DEFAULTS = { neu: 15, ziel: 0.9, tagesziel: 30 };

  // ---- Zwischenspeicher, verworfen bei jeder Änderung ----
  let cache = {};
  const memo = (name, make) => (name in cache ? cache[name] : (cache[name] = make()));
  const touch = () => { cache = {}; };
  function put(key, value) { Store.set(key, value); touch(); }

  const settings = () => Object.assign({}, DEFAULTS, Store.get("s"));
  const saveSettings = (patch) => put("s", Object.assign(settings(), patch));

  // ---- Stapel ----
  const decks = () => memo("decks", () => Store.entries("d:").map(([, d]) => d).sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true })));
  const deck = (id) => Store.get("d:" + id);
  const saveDeck = (d) => { put("d:" + d.id, d); return d; };
  function newDeck(o) {
    const used = decks().map((d) => d.color);
    const color = COLORS.find((c) => !used.includes(c)) || COLORS[used.length % COLORS.length];
    return saveDeck(Object.assign({ id: Cards.uid(), name: "Neuer Stapel", color, fl: "", bl: "", mode: "umdrehen", auto: false, neu: null, created: Date.now() }, o));
  }
  function dropDeck(id) {
    const gone = notes(id);
    gone.forEach((n) => { dropImages(n); Store.set("n:" + n.id, null); });
    Store.set("d:" + id, null);
    touch();
  }

  // ---- Notizen ----
  const byDeck = () => memo("byDeck", () => {
    const m = new Map();
    for (const [, n] of Store.entries("n:")) (m.get(n.deck) || m.set(n.deck, []).get(n.deck)).push(n);
    for (const l of m.values()) l.sort((a, b) => a.created - b.created || (a.pos || 0) - (b.pos || 0));
    return m;
  });
  const notes = (deckId) => byDeck().get(deckId) || [];
  const note = (id) => Store.get("n:" + id);
  const saveNote = (n) => { put("n:" + n.id, n); return n; };
  function addNotes(deckId, list) {
    const created = Date.now();
    return list.map((x, pos) => saveNote({
      id: Cards.uid(), deck: deckId, type: x.type || "basic", front: x.front || "", back: x.back || "",
      fi: x.fi || "", bi: x.bi || "", boxes: x.boxes || [], pause: false, c: x.c || {}, created, pos,
    }));
  }
  function dropImages(n) { for (const r of [n.fi, n.bi]) if (r) Store.dropImage(r); }
  function dropNote(id) { const n = note(id); if (n) { dropImages(n); put("n:" + id, null); } }

  const state = (n, ord) => n.c[ord] || FSRS.fresh();
  const cards = (n) => Cards.ords(n).map((ord) => ({ note: n, ord, st: state(n, ord) }));

  // ---- Protokoll: je Tag und Gerät ein Eintrag, damit zwei Geräte sich nicht überschreiben ----
  const EMPTY = () => ({ n: 0, ok: 0, ms: 0, rv: 0, rvOk: 0, neu: {} });
  const days = () => memo("days", () => {
    const m = new Map();
    for (const [k, l] of Store.entries("l:")) {
      const day = k.split(":")[1];
      const t = m.get(day) || m.set(day, EMPTY()).get(day);
      for (const f of ["n", "ok", "ms", "rv", "rvOk"]) t[f] += l[f] || 0;
      for (const d in l.neu) t.neu[d] = (t.neu[d] || 0) + (l.neu[d] || 0);
    }
    return m;
  });
  const day = (ts) => days().get(FSRS.dayKey(ts)) || EMPTY();
  function streak(now) {
    let cur = 0, best = 0, run = 0;
    const done = (ts) => day(ts).n > 0;
    const today = FSRS.dayStart(now);
    let t = done(today) ? today : FSRS.addDays(today, -1);
    while (done(t)) { cur++; t = FSRS.addDays(t, -1); }
    let last = null;
    for (const k of [...days().keys()].filter((k) => days().get(k).n > 0).sort()) {
      const ts = new Date(k + "T12:00:00").getTime();
      run = last != null && FSRS.daysBetween(last, ts) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      last = ts;
    }
    return { cur, best, today: done(today) };
  }

  // ---- Fällige Karten ----
  function newLeft(d, now) {
    const key = FSRS.dayKey(now);
    const extra = d.extra && d.extra.day === key ? d.extra.n : 0;
    const limit = d.neu == null ? settings().neu : d.neu;
    return Math.max(0, limit + extra - (day(now).neu[d.id] || 0));
  }
  function pool(d, now) {
    const today = FSRS.dayStart(now), end = FSRS.addDays(today, 1);
    const out = { neu: [], lernen: [], faellig: [], wartend: 0 };
    const left = newLeft(d, now);
    for (const n of notes(d.id)) {
      if (n.pause) continue;
      const cs = cards(n);
      let fromNote = 0;
      for (const c of cs) {
        const { s, due, last } = c.st;
        if (s === FSRS.LEARNING || s === FSRS.RELEARNING) { out.lernen.push(c); continue; }
        if (s === FSRS.REVIEW && due >= end) continue;
        // Gegenrichtung erst an einem anderen Tag, sonst verrät eine Seite die andere
        if (n.type === "both" && (fromNote || cs.some((o) => o !== c && o.st.last >= today))) continue;
        if (s === FSRS.REVIEW) { out.faellig.push(c); fromNote++; }
        else if (out.neu.length < left) { out.neu.push(c); fromNote++; }
        else out.wartend++;
      }
    }
    return out;
  }
  const count = (d, now) => {
    const p = pool(d, now);
    return { neu: p.neu.length, lernen: p.lernen.length, faellig: p.faellig.length, wartend: p.wartend, alle: p.neu.length + p.lernen.length + p.faellig.length };
  };

  /** Nächste Karte: fällige Lernschritte zuerst, dann Wiederholungen mit eingestreuten neuen Karten */
  function next(deckList, now, turn, avoid) {
    const all = { neu: [], lernen: [], faellig: [] };
    for (const d of deckList) { const p = pool(d, now); for (const k in all) all[k].push(...p[k]); }
    const salt = FSRS.dayKey(now);
    const rank = (c) => FSRS.seeded(c.note.id + c.ord + salt);
    all.lernen.sort((a, b) => a.st.due - b.st.due);
    all.faellig.sort((a, b) => rank(a) - rank(b));
    const left = { neu: all.neu.length, lernen: all.lernen.length, faellig: all.faellig.length };
    const isAvoid = (c) => avoid && c.note.id === avoid.id && c.ord === avoid.ord;
    let card = all.lernen.find((c) => c.st.due <= now && !isAvoid(c));
    if (!card) {
      const every = all.neu.length ? Math.max(1, Math.floor(all.faellig.length / all.neu.length)) + 1 : 0;
      const takeNew = all.neu.length && (!all.faellig.length || turn % every === every - 1);
      card = takeNew ? all.neu[0] : all.faellig[0];
    }
    if (!card) card = all.lernen.find((c) => c.st.due <= now + LEARN_AHEAD && !isAvoid(c)) || all.lernen.find((c) => c.st.due <= now + LEARN_AHEAD);
    return { card: card || null, left };
  }

  // ---- Antwort speichern und rückgängig machen ----
  const choices = (card, now) => FSRS.schedule(card.st, now, { retention: settings().ziel, seed: card.note.id + card.ord });
  function answer(card, grade, now, ms) {
    const n = note(card.note.id), before = state(n, card.ord);
    const lkey = "l:" + FSRS.dayKey(now) + ":" + Store.device;
    const undo = { id: n.id, ord: card.ord, st: n.c[card.ord], lkey, log: Store.get(lkey) };
    const st = choices({ note: n, ord: card.ord, st: before }, now)[grade];
    const log = Object.assign(EMPTY(), structuredClone(undo.log || {}));
    log.n++;
    log.ms += Math.min(ms, 60000);
    if (grade > 1) log.ok++;
    if (before.s === FSRS.REVIEW) { log.rv++; if (grade > 1) log.rvOk++; }
    if (before.s === FSRS.NEW) log.neu[n.deck] = (log.neu[n.deck] || 0) + 1;
    Store.set("n:" + n.id, Object.assign({}, n, { c: Object.assign({}, n.c, { [card.ord]: st }) }));
    Store.set(lkey, log);
    touch();
    return undo;
  }
  function undo(u) {
    const n = note(u.id);
    if (n) Store.set("n:" + u.id, Object.assign({}, n, { c: Object.assign({}, n.c, { [u.ord]: u.st || FSRS.fresh() }) }));
    Store.set(u.lkey, u.log || EMPTY());
    touch();
  }
  function moreNew(d, n, now) {
    const key = FSRS.dayKey(now), had = d.extra && d.extra.day === key ? d.extra.n : 0;
    saveDeck(Object.assign({}, d, { extra: { day: key, n: had + n } }));
  }
  function reset(id) {
    const n = note(id);
    saveNote(Object.assign({}, n, { c: Object.fromEntries(Object.keys(n.c).map((o) => [o, FSRS.fresh()])) }));
  }

  // ---- Auswertung ----
  const STAGES = ["Neu", "Am Lernen", "Jung", "Sitzt"];   // sitzt: Abstand ab 21 Tagen
  const stage = (st) => (st.s === FSRS.NEW ? 0 : st.s !== FSRS.REVIEW ? 1 : st.iv < 21 ? 2 : 3);
  function stages(list) {
    const out = [0, 0, 0, 0];
    for (const n of list) for (const c of cards(n)) out[stage(c.st)]++;
    return out;
  }
  function forecast(now, span) {
    const today = FSRS.dayStart(now), out = Array(span).fill(0);
    for (const [, n] of Store.entries("n:")) {
      if (n.pause || !deck(n.deck)) continue;
      for (const { st } of cards(n)) {
        if (st.s === FSRS.NEW) continue;
        const i = Math.max(0, FSRS.daysBetween(today, st.due));
        if (i < span) out[i]++;
      }
    }
    return out;
  }
  /** Ungefähre Kartenzahl für die nächsten Tage, wenn bis dahin nicht gelernt wird (Erinnerung) */
  function outlook(now, span) {
    const out = {}, today = FSRS.dayStart(now), fc = forecast(now, span);
    const fresh = decks().map((d) => ({ limit: d.neu == null ? settings().neu : d.neu,
      left: notes(d.id).filter((n) => !n.pause).flatMap(cards).filter((c) => c.st.s === FSRS.NEW).length }));
    const neu = fresh.reduce((a, d) => a + Math.min(d.limit, d.left), 0);
    let due = 0;
    for (let i = 0; i < span; i++) {
      due += fc[i];
      out[FSRS.dayKey(FSRS.addDays(today, i))] = i ? due + neu : decks().reduce((a, d) => a + count(d, now).alle, 0);
    }
    return out;
  }
  const hard = (n) => cards(n).some((c) => c.st.lapses >= LEECH);

  // ---- Sichern und Teilen ----
  function exportDeck(d) {
    return { app: "behalt", art: "stapel", v: 1, stapel: { name: d.name, color: d.color, fl: d.fl, bl: d.bl, mode: d.mode },
      karten: notes(d.id).filter((n) => n.type !== "occ").map(({ type, front, back }) => ({ type, front, back })) };
  }
  function exportAll() {
    const e = (p) => Object.fromEntries(Store.entries(p));
    return { app: "behalt", art: "sicherung", v: 1, am: new Date().toISOString(), daten: Object.assign({}, e("d:"), e("n:"), e("l:"), e("s")) };
  }
  const str = (v, max) => String(v == null ? "" : v).slice(0, max || 20000);
  function importDeck(j) {
    const s = j.stapel || {};
    const d = newDeck({ name: str(s.name, 80) || "Geteilter Stapel", fl: str(s.fl, 10), bl: str(s.bl, 10),
      color: COLORS.includes(s.color) ? s.color : "blau", mode: s.mode === "tippen" ? "tippen" : "umdrehen" });
    const list = (Array.isArray(j.karten) ? j.karten : []).filter((k) => k && ["basic", "both", "cloze"].includes(k.type) && k.front)
      .map((k) => ({ type: k.type, front: str(k.front), back: str(k.back) }));
    addNotes(d.id, list);
    return { deck: d, count: list.length };
  }
  function restore(j) {
    let n = 0;
    for (const [k, v] of Object.entries(j.daten || {})) {
      if (!v || typeof v !== "object" || !(k === "s" || /^d:[a-z0-9]+$/.test(k) || /^n:[a-z0-9]+$/.test(k) || /^l:\d{4}-\d\d-\d\d:[a-z0-9]+$/.test(k))) continue;
      if (k[0] === "n" && (typeof v.c !== "object" || !v.c || !v.deck || v.id !== k.slice(2))) continue;
      if (k[0] === "d" && (v.id !== k.slice(2) || typeof v.name !== "string" || !COLORS.includes(v.color))) continue;
      Store.set(k, v);
      n += k[0] === "n";
    }
    touch();
    return n;
  }

  root.Model = { COLORS, STAGES, LEECH, settings, saveSettings, decks, deck, saveDeck, newDeck, dropDeck, notes, note, saveNote,
    addNotes, dropNote, cards, state, days, day, streak, pool, count, next, choices, answer, undo, moreNew, reset, stage, stages,
    forecast, outlook, hard, exportDeck, exportAll, importDeck, restore, touch };
})(typeof self !== "undefined" ? self : globalThis);
