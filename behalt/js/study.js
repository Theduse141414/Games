/* Lernen (mit Zeitplan), freies Üben (ohne) und Quiz */
(function (root) {
  "use strict";
  const { FSRS, Cards, Model, UI, Views, AI } = root;
  const { $, esc, icon, num, plural } = UI;
  const GRADES = [[1, "Nochmal"], [2, "Schwer"], [3, "Gut"], [4, "Einfach"]];
  let S = null;    // laufende Runde
  const main = () => $("#app");

  const img = (ref) => (ref ? `<img data-bild="${esc(ref)}" alt="">` : "");
  function occHTML(n, ord, solved) {
    return `<div class="abdeck"><img data-bild="${esc(n.fi)}" alt="Bild mit verdeckten Stellen">${n.boxes.map((b) => {
      const on = b.i === ord;
      return on && solved ? `<i class="auf" style="${pos(b)}"></i>` : `<i class="${on ? "frage" : ""}" style="${pos(b)}">${on ? "?" : ""}</i>`;
    }).join("")}</div>`;
  }
  const pos = (b) => `left:${+b.x}%;top:${+b.y}%;width:${+b.w}%;height:${+b.h}%`;
  function faces(n, ord) {
    if (n.type === "cloze") return { f: Cards.clozeHTML(n.front, ord, false) + img(n.fi), b: Cards.clozeHTML(n.front, ord, true) + img(n.fi), extra: Cards.fmt(n.back) + img(n.bi), whole: true };
    if (n.type === "occ") return { f: occHTML(n, ord, false) + (n.front ? `<p>${Cards.fmt(n.front)}</p>` : ""), b: occHTML(n, ord, true) + (n.front ? `<p>${Cards.fmt(n.front)}</p>` : ""), extra: Cards.fmt(n.back), whole: true };
    const a = Cards.fmt(n.front) + img(n.fi), b = Cards.fmt(n.back) + img(n.bi);
    return ord === "1" ? { f: b, b: a } : { f: a, b };
  }
  function sound(n, ord, side) {
    const d = Model.deck(n.deck);
    if (n.type === "occ") return ["", ""];
    if (n.type === "cloze") return side ? [Cards.plain(n.front), d.fl] : ["", ""];
    const front = (side === 0) === (ord !== "1");
    return front ? [Cards.plain(n.front), d.fl] : [Cards.plain(n.back), d.bl];
  }
  const answerText = (n, ord) => (n.type === "cloze" ? Cards.clozeAnswer(n.front, ord) : ord === "1" ? n.front : n.back);
  const typable = (c) => S.type && c.note.type !== "occ" && !(c.note.type !== "cloze" && !Cards.plain(answerText(c.note, c.ord)));

  // ---------- Lernen und freies Üben ----------
  function start(id, cram) {
    const decks = id === "alle" ? Model.decks() : [Model.deck(id)].filter(Boolean);
    if (!decks.length) { main().innerHTML = Views.weg(); return; }
    S = { id, decks, cram, turn: 0, right: 0, t0: Date.now(), undo: [], open: false, typed: "", avoid: null };
    if (cram) {
      const all = decks.flatMap((d) => Model.notes(d.id)).filter((n) => !n.pause).flatMap(Model.cards);
      S.queue = shuffle(all).map((c) => ({ id: c.note.id, ord: c.ord }));
      S.total = S.queue.length;
    }
    advance();
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function advance() {
    S.open = false;
    S.typed = "";
    if (S.cram) {
      while (S.queue.length && !Model.note(S.queue[0].id)) S.queue.shift();
      const q = S.queue[0];
      S.card = q ? { note: Model.note(q.id), ord: q.ord } : null;
      S.left = S.queue.length;
    } else {
      const r = Model.next(S.decks.map((d) => Model.deck(d.id)).filter(Boolean), Date.now(), S.turn, S.avoid);
      S.card = r.card;
      S.counts = r.left;
      S.left = r.left.neu + r.left.lernen + r.left.faellig;
    }
    if (!S.card) return finish();
    S.type = Model.deck(S.card.note.deck).mode === "tippen";
    S.shown = Date.now();
    render();
    const d = Model.deck(S.card.note.deck);
    if (d.auto) UI.speak(...sound(S.card.note, S.card.ord, 0));
  }
  function render() {
    const { note: n, ord } = S.card, d = Model.deck(n.deck), f = faces(n, ord), typing = typable(S.card);
    const done = S.cram ? S.total - S.left : S.turn, whole = done + S.left;
    const [txt, lang] = sound(n, ord, S.open ? 1 : 0);
    let verdict = "", suggest = 3;
    if (S.open && typing && S.typed) {
      const v = Cards.check(S.typed, answerText(n, ord));
      suggest = v === "falsch" ? 1 : v === "fast" ? 2 : 3;
      verdict = `<p class="urteil ${v}">${icon(v === "falsch" ? "zu" : "haken")}<span>${{ richtig: "Richtig", fast: "Fast richtig", falsch: "Leider nicht" }[v]}</span>${v === "richtig" ? "" : `<q>${esc(S.typed)}</q>`}</p>`;
    }
    const ch = S.open && !S.cram ? Model.choices({ note: n, ord, st: Model.state(n, ord) }, Date.now()) : null;
    main().innerHTML = `<section class="lernen ${Views.cls(d)}">
      <header class="leiste"><a class="rund" href="${S.id === "alle" ? "#heute" : "#stapel-" + S.id}" aria-label="Lernen beenden">${icon("zu")}</a>
        <div class="lauf"><i style="width:${whole ? (done / whole) * 100 : 0}%"></i></div><span class="rest" aria-label="Noch ${S.left} Karten">${num(S.left)}</span>
        <button class="rund" data-a="zurueck" aria-label="Letzte Antwort zurücknehmen" ${S.undo.length ? "" : "disabled"}>${icon("undo")}</button>
        <button class="rund" data-a="lernMenue" aria-label="Mehr zu dieser Karte">${icon("punkte")}</button></header>
      <div class="buehne"><article class="karte ${S.open ? "offen" : ""}" id="karte">
        <div class="kopfzeile"><span>${esc(d.name)}</span>${txt && lang && UI.canSpeak ? `<button class="rund" data-a="vorlesen" aria-label="Vorlesen">${icon("ton")}</button>` : ""}</div>
        <div class="inhalt" ${S.open || typing ? "" : 'data-a="aufdecken"'}>
          ${S.open && f.whole ? "" : `<div class="seite">${f.f}</div>`}
          ${S.open ? `${verdict}<div class="seite antwort">${f.b}</div>${f.extra ? `<div class="extra">${f.extra}</div>` : ""}<div id="erklaerung" class="extra" hidden></div>` : ""}
          ${!S.open && typing ? `<form id="tippform"><input id="tipp" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${n.type === "cloze" || !lang ? "" : `lang="${sound(n, ord, 1)[1]}"`} placeholder="Antwort eintippen" aria-label="Antwort eintippen"></form>` : ""}
        </div></article></div>
      <footer class="noten">${!S.open ? `<button class="knopf gross voll" data-a="aufdecken">${typing ? "Prüfen" : "Antwort zeigen"}</button>`
        : S.cram ? `<button class="note n1" data-a="note" data-g="1"><b>Weiß ich nicht</b><small>kommt nochmal</small></button><button class="note n3 tipp" data-a="note" data-g="3"><b>Weiß ich</b><small>erledigt</small></button>`
        : GRADES.map(([g, t]) => `<button class="note n${g} ${g === suggest ? "tipp" : ""}" data-a="note" data-g="${g}"><b>${t}</b><small>${ch[g].s === FSRS.REVIEW ? UI.ivl(ch[g].iv) : UI.span(ch[g].due - Date.now())}</small></button>`).join("")}</footer></section>`;
    S.suggest = suggest;
    UI.images(main());
    if (!S.open && typing) $("#tipp").focus({ preventScroll: true });
    if (S.open) swipe($("#karte"));
  }
  function reveal() {
    if (!S || S.open || !S.card) return;
    const t = $("#tipp");
    S.typed = t ? t.value.trim() : "";
    S.open = true;
    render();
    const d = Model.deck(S.card.note.deck);
    if (d.auto) UI.speak(...sound(S.card.note, S.card.ord, 1));
  }
  function grade(g) {
    if (!S || !S.open || !S.card) return;
    UI.hush();
    if (S.ctl) S.ctl.abort();
    if (S.cram) {
      const q = S.queue.shift();
      S.undo.push({ cram: q, g });
      if (g === 1) S.queue.splice(Math.min(S.queue.length, 4), 0, q);
      else S.right++;
      S.turn++;
    } else {
      S.undo.push(Object.assign(Model.answer(S.card, g, Date.now(), Date.now() - S.shown), { g }));
      S.avoid = { id: S.card.note.id, ord: S.card.ord };
      S.turn++;
      if (g > 1) S.right++;
    }
    if (S.undo.length > 100) S.undo.shift();
    advance();
  }
  function undo() {
    const u = S && S.undo.pop();
    if (!u) return;
    S.turn--;
    if (u.g > 1) S.right--;
    if (u.cram) {
      const i = S.queue.findIndex((q) => q === u.cram);
      if (i >= 0) S.queue.splice(i, 1);
      S.queue.unshift(u.cram);
      return advance();
    }
    Model.undo(u);
    // genau diese Karte noch einmal zeigen
    const n = Model.note(u.id);
    if (!n) return advance();
    S.card = { note: n, ord: u.ord };
    S.left++;
    S.open = false;
    S.typed = "";
    S.avoid = null;
    S.type = Model.deck(n.deck).mode === "tippen";
    S.shown = Date.now();
    render();
  }
  function finish() {
    const ms = Date.now() - S.t0, s = Model.streak(Date.now()), n = S.turn;
    const wait = S.cram ? null : S.decks.map((d) => Model.deck(d.id)).filter(Boolean).find((d) => Model.count(d, Date.now()).wartend);
    const back = S.id === "alle" ? "#heute" : "#stapel-" + S.id;
    const color = S.id === "alle" ? "k-rosa" : Views.cls(S.decks[0]);
    main().innerHTML = `<section class="lernen ende ${color}"><div class="buehne"><article class="karte">
      <div class="kopfzeile"><span>${S.cram ? "Frei geübt" : "Lernrunde"}</span></div><div class="inhalt">
      ${n ? `<h1>${S.cram ? "Einmal ganz durch" : "Geschafft"}</h1><dl class="dreier"><div><dt>Antworten</dt><dd>${num(n)}</dd></div><div><dt>Gewusst</dt><dd>${Math.round((S.right / n) * 100)} %</dd></div><div><dt>Zeit</dt><dd>${UI.span(ms)}</dd></div></dl>
        <p>${S.cram ? "Freies Üben ändert deinen Zeitplan nicht." : s.cur > 1 ? `${num(s.cur)} Tage in Folge gelernt.` : "Komm morgen wieder, dann sitzt es besser."}</p>`
        : `<h1>Hier ist gerade nichts fällig</h1><p>${S.cram ? "Der Stapel hat noch keine Karten." : "Die nächsten Karten kommen, kurz bevor du sie vergisst."}</p>`}
      </div></article></div><footer class="noten"><a class="knopf gross" href="${back}">Fertig</a>${wait ? `<button class="knopf still gross" data-a="nochNeue" data-id="${wait.id}">10 neue vorziehen</button>` : ""}</footer></section>`;
    UI.hush();
    root.Store.flush();
  }

  // Wischen: rechts = Gut, links = Nochmal
  function swipe(el) {
    let x0 = null, y0 = 0, dx = 0;
    el.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" && !e.target.closest("button,a")) { x0 = e.clientX; y0 = e.clientY; dx = 0; } });
    el.addEventListener("pointermove", (e) => {
      if (x0 == null) return;
      dx = e.clientX - x0;
      if (Math.abs(e.clientY - y0) > Math.abs(dx) && Math.abs(dx) < 24) { x0 = null; dx = 0; el.style.transform = ""; return; }
      el.style.transform = `translateX(${dx}px) rotate(${dx / 28}deg)`;
      el.dataset.wisch = dx > 70 ? "gut" : dx < -70 ? "nochmal" : "";
    });
    const end = () => {
      if (x0 == null) return;
      x0 = null;
      el.style.transform = "";
      el.dataset.wisch = "";
      if (Math.abs(dx) > 70) grade(dx > 0 ? 3 : 1);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", () => { x0 = null; el.style.transform = ""; el.dataset.wisch = ""; });
  }
  async function explain() {
    if (!S.open) reveal();
    const box = $("#erklaerung"), { note: n, ord } = S.card;
    const f = n.type === "cloze" ? Cards.plain(n.front) : Cards.plain(ord === "1" ? n.back : n.front);
    box.hidden = false;
    box.textContent = "Claude denkt nach …";
    S.ctl = new AbortController();
    try { await AI.explain(f, Cards.plain(answerText(n, ord)), S.ctl.signal, (t) => { box.textContent = t; }); }
    catch (e) { if (e.code !== "cancelled") box.textContent = AI.message(e); }
  }
  function cardMenu() {
    if (!S || !S.card) return;
    const n = S.card.note;
    UI.menu("Diese Karte", [
      ["stift", "Bearbeiten", () => root.Editor.card(n.deck, n.id)],
      AI.ready && n.type !== "occ" && ["stern", "Erklären lassen", explain],
      ["pause", "Pausieren", () => { Model.saveNote(Object.assign({}, Model.note(n.id), { pause: true })); advance(); UI.toast("Karte pausiert", "Rückgängig", () => { Model.saveNote(Object.assign({}, Model.note(n.id), { pause: false })); }); }],
      ["korb", "Löschen", async () => { if (await UI.ask("Karte löschen?", "Sie verschwindet mit ihrem Lernstand.", "Löschen", true)) { Model.dropNote(n.id); advance(); } }, "rot"],
    ]);
  }
  /** Nach dem Bearbeiten: Karte neu zeichnen oder, falls weg, weiter */
  function refresh() {
    if (!S || !S.card) return;
    const n = Model.note(S.card.note.id);
    if (!n || !Cards.ords(n).includes(S.card.ord)) return advance();
    S.card = { note: n, ord: S.card.ord };
    render();
  }

  // ---------- Quiz ----------
  let Q = null;
  function quiz(id, again) {
    const d = Model.deck(id);
    if (!d) { main().innerHTML = Views.weg(); return; }
    const all = Model.notes(id).filter((n) => !n.pause && n.type !== "occ").flatMap(Model.cards)
      .map((c) => ({ key: c.note.id + c.ord, q: faces(c.note, c.ord).f, a: Cards.plain(answerText(c.note, c.ord)), kind: c.note.type + (c.note.type === "both" ? c.ord : "") })).filter((x) => x.a);
    if (new Set(all.map((x) => x.a)).size < 4) {
      S = null; Q = null;
      main().innerHTML = `<section class="innen leerseite"><h1>Für ein Quiz fehlen noch Karten</h1><p>Es braucht mindestens vier Karten mit verschiedenen Antworten.</p><a class="knopf" href="#stapel-${id}">Zurück zum Stapel</a></section>`;
      return;
    }
    const pickFrom = again || shuffle([...all]).slice(0, 10);
    Q = { id, d, i: 0, right: 0, wrong: [], picked: null, qs: pickFrom.map((x) => {
      const pool = [...new Set(all.filter((o) => o.kind === x.kind && o.a !== x.a).map((o) => o.a))];
      const rest = [...new Set(all.filter((o) => o.a !== x.a).map((o) => o.a))].filter((a) => !pool.includes(a));
      return Object.assign({}, x, { opts: shuffle([x.a, ...[...shuffle(pool), ...shuffle(rest)].slice(0, 3)]) });
    }) };
    S = null;
    renderQuiz();
  }
  function renderQuiz() {
    const q = Q.qs[Q.i];
    if (!q) {
      main().innerHTML = `<section class="lernen ende ${Views.cls(Q.d)}"><div class="buehne"><article class="karte"><div class="kopfzeile"><span>Quiz</span></div><div class="inhalt">
        <h1>${Q.right} von ${Q.qs.length} richtig</h1>${Q.wrong.length ? `<ul class="falsche">${Q.wrong.map((w) => `<li><span>${w.q}</span><b>${esc(w.a)}</b></li>`).join("")}</ul>` : "<p>Alles gewusst.</p>"}</div></article></div>
        <footer class="noten">${Q.wrong.length ? `<button class="knopf gross" data-a="quizFalsche">Falsche nochmal</button>` : `<button class="knopf gross" data-a="quizNeu">Neues Quiz</button>`}<a class="knopf still gross" href="#stapel-${Q.id}">Fertig</a></footer></section>`;
      UI.images(main());
      return;
    }
    main().innerHTML = `<section class="lernen ${Views.cls(Q.d)}"><header class="leiste"><a class="rund" href="#stapel-${Q.id}" aria-label="Quiz beenden">${icon("zu")}</a><div class="lauf"><i style="width:${(Q.i / Q.qs.length) * 100}%"></i></div><span class="rest">${Q.i + 1}/${Q.qs.length}</span></header>
      <div class="buehne"><article class="karte"><div class="kopfzeile"><span>${esc(Q.d.name)}</span></div><div class="inhalt"><div class="seite">${q.q}</div></div></article></div>
      <footer class="wahl">${q.opts.map((o, i) => `<button data-a="wahl" data-i="${i}" ${Q.picked == null ? "" : "disabled"} class="${Q.picked == null ? "" : o === q.a ? "ja" : i === Q.picked ? "nein" : ""}">${Q.picked != null && (o === q.a || i === Q.picked) ? icon(o === q.a ? "haken" : "zu") : ""}<span>${esc(o)}</span></button>`).join("")}
      ${Q.picked == null ? "" : `<button class="knopf gross voll" data-a="quizWeiter">Weiter</button>`}</footer></section>`;
    UI.images(main());
  }
  function choose(i) {
    if (!Q || Q.picked != null || !Q.qs[Q.i] || i >= Q.qs[Q.i].opts.length) return;
    const q = Q.qs[Q.i], ok = q.opts[i] === q.a;
    Q.picked = i;
    ok ? Q.right++ : Q.wrong.push(q);
    renderQuiz();
    const at = Q.i;
    if (ok) setTimeout(() => { if (Q && Q.i === at && Q.picked != null && $(".wahl")) quizNext(); }, 900);
  }
  function quizNext() { if (!Q || Q.picked == null) return; Q.i++; Q.picked = null; renderQuiz(); }

  function key(e) {
    if (UI.openDialogs().length) return;
    const typing = e.target.matches && e.target.matches("input,textarea,select");
    if (Q && $(".wahl")) {
      if (/^[1-4]$/.test(e.key)) choose(+e.key - 1);
      else if (e.key === "Enter" || e.key === " ") { if (Q.picked != null) { e.preventDefault(); quizNext(); } }
      return;
    }
    if (!S || !S.card || typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "enter") {
      if (e.target.closest && e.target.closest("a,button") && k === "enter") return;
      e.preventDefault();
      S.open ? grade(S.suggest) : reveal();
    } else if (/^[1-4]$/.test(k) && S.open) grade(S.cram ? (k === "1" ? 1 : 3) : +k);
    else if (k === "z") undo();
    else if (k === "v") say();
    else if (k === "b") { e.preventDefault(); root.Editor.card(S.card.note.deck, S.card.note.id); }
  }
  const say = () => S && S.card && UI.speak(...sound(S.card.note, S.card.ord, S.open ? 1 : 0));

  root.Study = { start, reveal, grade, undo, advance, explain, cardMenu, refresh, quiz, choose, quizNext, key, say,
    quizWrong: () => quiz(Q.id, Q.wrong), quizNew: () => quiz(Q.id),
    stop() { if (S && S.ctl) S.ctl.abort(); UI.hush(); S = null; Q = null; }, get active() { return !!(S || Q); }, faces, pos };
})(self);
