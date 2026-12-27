/* Start, Navigation und alle Knöpfe (data-a="…") */
(function (root) {
  "use strict";
  const { FSRS, Model, UI, Views, Study, Editor, Store, AI, LIBRARY, Native } = root;
  const { $, $$, icon } = UI;
  const NAV = [["heute", "stapel", "Heute"], ["entdecken", "kompass", "Entdecken"], ["statistik", "balken", "Statistik"], ["mehr", "mehr", "Mehr"]];

  let route = "", stale = false;
  function parse() {
    const h = location.hash.slice(1);
    const m = h.match(/^(stapel|lernen|ueben|quiz)-([a-z0-9]+)$/);
    return m ? { view: m[1], id: m[2] } : { view: NAV.some((n) => n[0] === h) ? h : "heute" };
  }
  function render() {
    const r = parse(), same = route === location.hash, y = scrollY;
    if (Study.active && same) return;      // laufende Runde nicht stören
    document.body.classList.toggle("vollbild", ["lernen", "ueben", "quiz"].includes(r.view));
    if (r.view === "lernen") Study.start(r.id, false);
    else if (r.view === "ueben") Study.start(r.id, true);
    else if (r.view === "quiz") Study.quiz(r.id);
    else $("#app").innerHTML = Views[r.view](r.id);
    $("#nav").innerHTML = NAV.map(([v, ic, t]) => `<a href="#${v}" ${v === r.view || (v === "heute" && r.view === "stapel") ? 'aria-current="page"' : ""}>${icon(ic)}<span>${t}</span></a>`).join("");
    UI.images($("#app"));
    if (r.view === "statistik") { const s = $("#kalenderscroll"); s.scrollLeft = s.scrollWidth; }
    route = location.hash;
    stale = false;
    scrollTo(0, same ? y : 0);
  }
  function go(hash) {
    if (location.hash === "#" + hash) render();
    else location.hash = hash;
  }
  addEventListener("hashchange", () => {
    UI.openDialogs().forEach((d) => d.close());
    Study.stop();
    render();
  });

  const A = {
    neueKarte: (el) => Editor.card(el.dataset.id),
    neuerStapel: () => Editor.deck(),
    importieren: (el) => Editor.importer(el.dataset.id),
    ki: (el) => Editor.ai(el.dataset.id),
    karteOeffnen(el) {
      const n = Model.note(el.dataset.id);
      if (!n) return;
      UI.menu("Karte", [
        ["stift", "Bearbeiten", () => Editor.card(n.deck, n.id)],
        ["pause", n.pause ? "Wieder abfragen" : "Pausieren", () => { Model.saveNote(Object.assign({}, n, { pause: !n.pause })); render(); }],
        ["runde", "Lernstand zurücksetzen", () => { Model.reset(n.id); render(); UI.toast("Die Karte ist wieder neu", "Rückgängig", () => { Model.saveNote(n); render(); }); }],
        ["korb", "Löschen", async () => { if (await UI.ask("Karte löschen?", "Sie verschwindet mit ihrem Lernstand.", "Löschen", true)) { Model.dropNote(n.id); render(); } }, "rot"],
      ]);
    },
    mehrZeigen: () => Views.listMore(),
    stapelMenue(el) {
      const d = Model.deck(el.dataset.id);
      UI.menu(d.name, [
        ["stift", "Stapel bearbeiten", () => Editor.deck(d.id)],
        ["plus", "Karte hinzufügen", () => Editor.card(d.id)],
        ["rein", "Karten importieren", () => Editor.importer(d.id)],
        ["stern", "Karten mit KI erstellen", () => Editor.ai(d.id)],
        ["raus", Native ? "Stapel teilen" : "Stapel teilen (Datei)", () => share(d, false)],
        ["raus", "Stapel teilen (Text kopieren)", () => share(d, true)],
        ["korb", "Stapel löschen", async () => {
          const n = Model.notes(d.id).length;
          if (await UI.ask(`„${d.name}“ löschen?`, n ? `Alle Karten darin (${UI.num(n)}) und ihr Lernstand gehen verloren.` : "Der Stapel ist leer.", "Löschen", true)) { Model.dropDeck(d.id); go("heute"); }
        }, "rot"],
      ]);
    },
    holen(el) {
      const l = LIBRARY.find((x) => x.key === el.dataset.key);
      const d = Model.newDeck({ name: l.name, color: l.color, fl: l.fl, bl: l.bl, mode: l.mode || "umdrehen", quelle: l.key });
      Model.addNotes(d.id, l.notes);
      go("stapel-" + d.id);
    },
    mehrNeue(el) { Model.moreNew(Model.deck(el.dataset.id), 10, Date.now()); go("lernen-" + el.dataset.id); },
    nochNeue(el) { Model.moreNew(Model.deck(el.dataset.id), 10, Date.now()); Study.start(parse().id, false); },
    aufdecken: () => Study.reveal(),
    note: (el) => Study.grade(+el.dataset.g),
    zurueck: () => Study.undo(),
    vorlesen: () => Study.say(),
    lernMenue: () => Study.cardMenu(),
    wahl: (el) => Study.choose(+el.dataset.i),
    quizWeiter: () => Study.quizNext(),
    quizFalsche: () => Study.quizWrong(),
    quizNeu: () => Study.quizNew(),
    sichern: () => UI.save(`behalt-sicherung-${FSRS.dayKey(Date.now())}.json`, JSON.stringify(Model.exportAll())),
    einspielen: () => Editor.restoreFile(),
  };
  function share(d, asText) {
    const j = Model.exportDeck(d), text = JSON.stringify(j, null, asText ? 0 : 1);
    if (!j.karten.length) return UI.toast("Dieser Stapel hat keine Karten zum Teilen.");
    if (asText) return UI.copy(text, "Kopiert. Zum Übernehmen in Behalt unter „Importieren“ einfügen.");
    const file = (d.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "stapel") + ".json";
    Native ? Native.shareFile(file, text) : UI.save(file, text);
  }
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-a]");
    if (el && !el.disabled && A[el.dataset.a]) A[el.dataset.a](el);
  });
  document.addEventListener("submit", (e) => { if (e.target.id === "tippform") { e.preventDefault(); Study.reveal(); } });
  document.addEventListener("keydown", (e) => Study.key(e));
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "suche") Views.listInput({ q: t.value });
    if (t.id === "filter") Views.listInput({ filter: t.value });
    if (t.id === "s-ziel") $("#zielwert").textContent = t.value + " %";
  });
  document.addEventListener("change", (e) => {
    const t = e.target, n = Math.round(+t.value);
    if (t.id === "s-ziel") Model.saveSettings({ ziel: n / 100 });
    if (t.id === "s-neu" && t.value !== "") Model.saveSettings({ neu: Math.max(0, Math.min(200, n || 0)) });
    if (t.id === "s-erinnern") { $("#s-zeit").disabled = !t.checked; Native.setReminder(t.checked, $("#s-zeit").value || "18:00"); }
    if (t.id === "s-zeit" && t.value) Native.setReminder(true, t.value);
    if (t.id === "s-tagesziel" && n > 0) Model.saveSettings({ tagesziel: Math.min(1000, n) });
  });

  // ---- Werte an Diagrammen: Maus und Antippen ----
  const tip = $("#tip");
  function showTip(e) {
    const el = e.target.closest && e.target.closest("[data-tip]");
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + "px";
  }
  document.addEventListener("pointerover", showTip);
  document.addEventListener("pointerdown", showTip);
  addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });

  // ---- Start ----
  function changed() {     // Änderung von einem anderen Gerät
    Model.touch();
    const editing = document.activeElement && document.activeElement.matches("input,textarea,select");
    if (Study.active || UI.openDialogs().length || editing) stale = true;
    else render();
  }
  addEventListener("dialogzu", () => { if (stale && !UI.openDialogs().length) render(); });
  function failed(e) {
    const m = { quota_exceeded: "Der Speicher ist voll. Lösch Karten oder Bilder, die du nicht mehr brauchst.",
      revoked: "Die Verbindung zum Speicher ist weg. Lade die Seite neu." }[e && e.code];
    UI.toast(m || "Speichern hat nicht geklappt. Lade die Seite neu und prüf deine Verbindung.");
  }
  async function start(keep) {
    await Store.open({ change: changed, error: failed, slow() { $("#lade").textContent = "Deine Karten sind gerade nicht erreichbar. Behalt versucht es weiter."; } });
    Model.touch();
    document.body.classList.remove("laedt");
    render();
    AI.init().then(() => { if (parse().view === "mehr") render(); });
    // Entwurf zurückholen, falls die Seite mitten im Schreiben aktualisiert wurde
    if (keep && keep.entwurf && Model.deck(keep.entwurf.deck)) Editor.card(keep.entwurf.deck, null, keep.entwurf.n);
    // Um 4 Uhr beginnt ein neuer Lerntag; offene Seite beim Zurückkehren auffrischen
    let day = FSRS.dayKey(Date.now());
    plan();
    ready = true;
    native("geteilt");
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) plan();
      const k = FSRS.dayKey(Date.now());
      if (!document.hidden && k !== day) { day = k; changed(); }
    });
  }

  // ---- Android-App ----
  const plan = () => { if (Native && Store.kind) Native.plan(Model.outlook(Date.now(), 60)); };
  /** Zurück-Taste: Dialog schließen, sonst eine Ebene hoch. false = App verlassen */
  function back() {
    const d = UI.openDialogs().pop();
    if (d) { d.close(); return true; }
    const r = parse();
    if (r.view === "heute") return false;
    go(["lernen", "ueben", "quiz"].includes(r.view) && r.id !== "alle" ? "stapel-" + r.id : "heute");
    return true;
  }
  let ready = false;
  function native(event, value) {
    if (event === "geteilt" && Native && ready) { const t = Native.takeShared(); if (t) Editor.receive(t); }
    if (event === "lesen") UI.toast("Diese Datei konnte nicht gelesen werden.");
    if (event === "gespeichert") UI.toast(value ? "Datei gespeichert" : "Die Datei konnte nicht gespeichert werden.");
    if (event === "stimme") UI.toast("Für diese Sprache fehlt eine Stimme. Installier sie in den Android-Einstellungen unter „Sprachausgabe“.");
    if (event === "erinnerung" && !value) {
      UI.toast("Android blockiert Benachrichtigungen. Erlaub sie in den App-Einstellungen.");
      if (parse().view === "mehr") render();
    }
  }
  root.App = { render, go, back, native };
  const hot = root.claude && root.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ entwurf: Editor.draft && (Editor.draft.n.front || Editor.draft.n.back) ? Editor.draft : null }));
  if (hot && hot.ready) hot.ready(start);
  else start((hot && hot.data) || {});

  // Selbst gehostet: installierbar und offline nutzbar. Im Claude-Artefakt gibt es keinen Service Worker.
  if (!root.claude && !Native && "serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    const l = document.createElement("link");
    l.rel = "manifest";
    l.href = "manifest.webmanifest";
    document.head.append(l);
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})(self);
