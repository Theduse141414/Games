/* node tests/run.js – prüft Zeitplan, Kartenlogik und Stapelauswahl ohne Browser */
"use strict";
const assert = require("assert");
const path = require("path");
const js = (f) => path.join(__dirname, "..", "js", f);
const FSRS = require(js("fsrs.js")), Cards = require(js("cards.js")), LIBRARY = require(js("library.js"));
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok  " + name); };

// ---- FSRS: Sollwerte aus ts-fsrs 5.4.2 (Standardgewichte, ohne Streuung) ----
test("FSRS stimmt mit ts-fsrs überein", () => {
  const T0 = new Date(2026, 0, 5, 12).getTime();
  for (const { retention, steps } of require("./fsrs-soll.json")) {
    let c = FSRS.fresh();
    for (const [day, g, st, d, s, iv] of steps) {
      const now = day === -1 ? c.due : FSRS.addDays(T0, day);
      c = FSRS.schedule(c, now, { retention })[g];
      assert(Math.abs(c.st - st) / st < 1e-6 && Math.abs(c.d - d) < 1e-6, `Stabilität ${c.st} statt ${st}`);
      assert.deepStrictEqual([c.s, c.iv], [s, iv]);
    }
  }
});
test("Vier Antworten sind aufsteigend und die Vorschau ist stabil", () => {
  for (let i = 0; i < 300; i++) {
    const now = new Date(2026, 5, 1, 15).getTime();
    const c = { s: 2, st: 1 + i / 3, d: 1 + (i % 10), due: now, last: FSRS.addDays(now, -(i % 90) - 1), step: 0, reps: i, lapses: 0, iv: 5 };
    const a = FSRS.schedule(c, now, { seed: "k" + i }), b = FSRS.schedule(c, now, { seed: "k" + i });
    assert(a[1].iv < a[2].iv && a[2].iv < a[3].iv && a[3].iv < a[4].iv, JSON.stringify([a[1].iv, a[2].iv, a[3].iv, a[4].iv]));
    assert.deepStrictEqual(a, b);
  }
});
test("Der Lerntag wechselt um 4 Uhr", () => {
  const spaet = new Date(2026, 2, 10, 23, 30).getTime(), nachts = new Date(2026, 2, 11, 2).getTime(), frueh = new Date(2026, 2, 11, 7).getTime();
  assert.strictEqual(FSRS.dayKey(spaet), "2026-03-10");
  assert.strictEqual(FSRS.dayKey(nachts), "2026-03-10");
  assert.strictEqual(FSRS.dayKey(frueh), "2026-03-11");
  assert.strictEqual(FSRS.daysBetween(nachts, frueh), 1);
  // über die Zeitumstellung hinweg
  assert.strictEqual(FSRS.daysBetween(new Date(2026, 2, 28, 12).getTime(), new Date(2026, 2, 30, 12).getTime()), 2);
});

// ---- Karten ----
test("Lückentext: Nummern, Hinweise, mehrfach gleiche Nummer", () => {
  const t = "{{c1::Rom}} liegt in {{c2::Italien::Land}}, {{c1::Rom}} am Tiber";
  assert.deepStrictEqual(Cards.clozeNumbers(t), [1, 2]);
  assert.strictEqual((Cards.clozeHTML(t, 1, false).match(/class="gap"/g) || []).length, 2);
  assert(Cards.clozeHTML(t, 2, false).includes('<span class="gap">Land</span>'));
  assert(Cards.clozeHTML(t, 2, true).includes("<mark>Italien</mark>"));
  assert.strictEqual(Cards.clozeAnswer(t, 2), "Italien");
  assert.strictEqual(Cards.plain(t), "Rom liegt in Italien, Rom am Tiber");
});
test("Text wird nie zu HTML", () => {
  const evil = '<img src=x onerror=alert(1)> **<b>** `<i>` {{c1::<script>::"><svg>}}';
  for (const h of [Cards.fmt(evil), Cards.clozeHTML(evil, 1, false), Cards.clozeHTML(evil, 1, true)]) assert(!/<(img|script|svg)/i.test(h), h);
});
test("Formatierung", () => {
  assert.strictEqual(Cards.fmt("**fett** und *kursiv*"), "<b>fett</b> und <i>kursiv</i>");
  assert.strictEqual(Cards.fmt("2 * 3 * 4"), "2 * 3 * 4");
  assert.strictEqual(Cards.fmt("a\nb"), "a<br>b");
  assert.strictEqual(Cards.fmt("Liste:\n- eins\n- zwei"), "Liste:<ul><li>eins</li><li>zwei</li></ul>");
});
test("Import: Quizlet, Semikolon, CSV mit Anführungszeichen, Bindestrich", () => {
  const p = (t, s) => Cards.parseImport(t, s).notes.map((x) => [x.front, x.back]);
  assert.deepStrictEqual(p("dog\tHund\ncat\tKatze\n"), [["dog", "Hund"], ["cat", "Katze"]]);
  assert.deepStrictEqual(p("dog;Hund, Rüde\r\ncat;Katze"), [["dog", "Hund, Rüde"], ["cat", "Katze"]]);
  assert.deepStrictEqual(p('"Hallo, du","hi ""you"""\nja,yes'), [["Hallo, du", 'hi "you"'], ["ja", "yes"]]);
  assert.deepStrictEqual(p("el mar - das Meer\nel día - der Tag"), [["el mar", "das Meer"], ["el día", "der Tag"]]);
  assert.strictEqual(Cards.parseImport("nur vorne\ndog\tHund").bad, 1);
});
test("Import: Anki-Textexport mit Kopfzeilen, HTML und Lückentext", () => {
  const r = Cards.parseImport("#separator:tab\n#html:true\n#guid column:1\n#deck column:2\nx1\tBio\t<div>Was ist <b>ATP</b>?</div>\tEnergie&nbsp;&amp; mehr<br>zweite Zeile\nx2\tBio\t{{c1::Rom}} ist alt\t\n");
  assert.deepStrictEqual(r.notes, [{ type: "basic", front: "Was ist **ATP**?", back: "Energie & mehr\nzweite Zeile" }, { type: "cloze", front: "{{c1::Rom}} ist alt", back: "" }]);
});
test("Getippte Antworten", () => {
  assert.strictEqual(Cards.check("der strand", "der Strand"), "richtig");
  assert.strictEqual(Cards.check("Bern", "Bern (Bundesstadt)"), "richtig");
  assert.strictEqual(Cards.check("kennen", "wissen, kennen"), "richtig");
  assert.strictEqual(Cards.check("be was/were been", "be – was/were – been"), "richtig");
  assert.strictEqual(Cards.check("der Strnad", "der Strand"), "fast");
  assert.strictEqual(Cards.check("56", "54"), "falsch");
  assert.strictEqual(Cards.check("", "x"), "falsch");
});
test("Fertige Stapel sind vollständig", () => {
  for (const l of LIBRARY) {
    assert(l.notes.length >= 10, l.name);
    for (const x of l.notes) assert(Cards.ords(x).length && (x.type === "cloze" || (x.front && x.back)), l.name + ": " + JSON.stringify(x));
    assert.strictEqual(new Set(l.notes.map((x) => x.front)).size, l.notes.length, "doppelt in " + l.name);
  }
});

// ---- Modell mit einfachem Speicher ----
const mem = new Map();
globalThis.FSRS = FSRS; globalThis.Cards = Cards;
globalThis.Store = { device: "test", get: (k) => mem.get(k), set: (k, v) => (v == null ? mem.delete(k) : mem.set(k, structuredClone(v))), entries: (p) => [...mem].filter(([k]) => k.startsWith(p)), dropImage() {} };
const M = (require(js("model.js")), globalThis.Model);
const at = (d, h) => new Date(2026, 3, 6 + d, h || 10).getTime();

test("Tageslimit, Gegenrichtung erst am nächsten Tag", () => {
  M.saveSettings({ neu: 5 });
  const d = M.newDeck({ name: "A" });
  M.addNotes(d.id, Array.from({ length: 10 }, (_, i) => ({ type: "both", front: "f" + i, back: "b" + i })));
  assert.strictEqual(M.count(d, at(0)).neu, 5);
  let now = at(0), turn = 0, r;
  const seen = new Set();
  while ((r = M.next([M.deck(d.id)], now, turn++)).card) {
    seen.add(r.card.note.id + r.card.ord);
    M.answer(r.card, 3, now, 5000);
    now += 60000;
    assert(turn < 100, "Endlosschleife");
  }
  assert.strictEqual(seen.size, 5);
  assert(![...seen].some((k) => k.endsWith("1")), "Gegenrichtung am selben Tag gezeigt");
  assert.strictEqual(M.day(now).n, 10);
  assert.strictEqual(M.count(d, now).alle, 0);
  assert(M.count(d, at(1)).neu === 5);
  M.moreNew(M.deck(d.id), 3, now);
  assert.strictEqual(M.count(M.deck(d.id), now).neu, 3);
  M.dropDeck(d.id);
  assert.strictEqual(M.decks().length, 0);
  assert.strictEqual(M.notes(d.id).length, 0);
});
test("Rückgängig stellt Karte und Protokoll wieder her", () => {
  mem.clear(); M.touch();
  const d = M.newDeck({ name: "B" });
  M.addNotes(d.id, [{ type: "basic", front: "a", back: "b" }]);
  const before = JSON.stringify(M.count(d, at(0)));
  const u = M.answer(M.next([d], at(0), 0).card, 1, at(0), 3000);
  assert.strictEqual(M.count(d, at(0)).lernen, 1);
  M.undo(u);
  assert.strictEqual(JSON.stringify(M.count(d, at(0))), before);
  assert.strictEqual(M.day(at(0)).n, 0);
});
test("Serie und Rekord", () => {
  mem.clear(); M.touch();
  for (const k of [0, 1, 2, 3, 5, 6]) globalThis.Store.set("l:" + FSRS.dayKey(at(k)) + ":x", { n: 3, ok: 3, ms: 1, rv: 0, rvOk: 0, neu: {} });
  M.touch();
  assert.deepStrictEqual(M.streak(at(6)), { cur: 2, best: 4, today: true });
  assert.strictEqual(M.streak(at(7)).cur, 2);
  assert.strictEqual(M.streak(at(8)).cur, 0);
});
test("Teilen und Sichern", () => {
  mem.clear(); M.touch();
  const d = M.newDeck({ name: "C", fl: "es-ES", mode: "tippen" });
  M.addNotes(d.id, [{ type: "both", front: "a", back: "b" }, { type: "cloze", front: "{{c1::x}} y", back: "" }]);
  const r = M.importDeck(JSON.parse(JSON.stringify(M.exportDeck(d))));
  assert.strictEqual(r.count, 2);
  assert.notStrictEqual(r.deck.id, d.id);
  assert.strictEqual(r.deck.mode, "tippen");
  M.answer(M.next([d], at(0), 0).card, 3, at(0), 1000);
  const all = JSON.parse(JSON.stringify(M.exportAll())), was = JSON.stringify([...mem].sort());
  mem.clear(); M.touch();
  assert.strictEqual(M.restore(all), 4);
  assert.strictEqual(JSON.stringify([...mem].sort()), was);
  assert.strictEqual(M.restore({ daten: { "d:abc": { id: "abc", name: "x", color: '"><img>' }, "n:q": { id: "q" }, boese: {} } }), 0);
});
console.log(`\n${n} Prüfungen bestanden`);
