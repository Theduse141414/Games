/* Ansichten: Heute, Entdecken, Stapel, Statistik, Mehr */
(function (root) {
  "use strict";
  const { FSRS, Cards, Model, UI, LIBRARY, Store, AI } = root;
  const { esc, icon, num, plural } = UI;
  const V = (root.Views = {});
  const DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  const cls = (d) => "k-" + d.color;
  function preview(c) {
    const n = c.note;
    if (n.type === "cloze") return Cards.clozeHTML(n.front, c.ord, false);
    if (n.type === "occ") return esc(n.front || "Was ist verdeckt?");
    return Cards.fmt(c.ord === "1" ? n.back : n.front) || "Bild";
  }

  // ---------- Heute ----------
  V.heute = () => {
    const now = Date.now(), decks = Model.decks();
    if (!decks.length) return V.start();
    const counts = decks.map((d) => Model.count(d, now));
    const total = counts.reduce((a, c) => a + c.alle, 0);
    const done = Model.day(now), s = Model.streak(now), goal = Model.settings().tagesziel;
    const top = total ? Model.next(decks, now, 0).card : null;
    const topDeck = top && Model.deck(top.note.deck);
    // Die zwei Karten dahinter tragen die Farben anderer Stapel, sonst freie Farben
    const front = (topDeck || decks[0]).color;
    const behind = [...new Set([...decks.map((d) => d.color), "blau", "gelb", "orange"])].filter((c) => c !== front && c !== "rosa").slice(0, 2);
    const tomorrow = Model.forecast(now, 2)[1];
    const week = Array.from({ length: 7 }, (_, i) => FSRS.addDays(FSRS.dayStart(now), i - 6));

    return `<section class="band">
      <div class="innen held">
        <div class="heldtext">
          <h1>${total ? plural(total, "Karte", "Karten") + " für heute" : "Für heute geschafft"}</h1>
          <p>${total ? `Dauert etwa ${UI.span(total * pace())}` : tomorrow ? `Morgen ${tomorrow === 1 ? "wartet" : "warten"} ${plural(tomorrow, "Karte", "Karten")} auf dich.` : "Leg neue Karten an oder hol dir einen fertigen Stapel."}</p>
          <div class="reihe">${total ? `<a class="knopf gross" href="#lernen-alle">Jetzt lernen</a>` : `<button class="knopf gross" data-a="neueKarte">Karte anlegen</button>`}</div>
          <div class="woche">
            <div class="tage">${week.map((t) => { const n = Model.day(t).n, today = t === week[6];
              return `<span class="tag ${n ? "an" : ""} ${today ? "heute" : ""}" title="${plural(n, "Antwort", "Antworten")}"><i>${n ? icon("haken") : ""}</i>${DAYS[new Date(t).getDay()]}</span>`; }).join("")}</div>
            <p>${s.cur ? `${icon("flamme")} ${plural(s.cur, "Tag", "Tage")} in Folge.` : ""} ${done.n >= goal ? `Tagesziel erreicht: ${num(done.n)} Antworten.` : `${num(done.n)} von ${num(goal)} Antworten heute.`}</p>
          </div>
        </div>
        <a class="turm" href="${total ? "#lernen-alle" : "#entdecken"}" aria-label="${total ? "Lernen starten" : "Fertige Stapel ansehen"}">
          ${behind.map((c) => `<span class="blatt k-${c}"></span>`).join("")}
          <span class="blatt oben"><small class="${top ? cls(topDeck) : cls(decks[0])}">${esc(top ? topDeck.name : "Alles gelernt")}</small><b>${top ? preview(top) : icon("haken")}</b></span>
        </a>
      </div></section>
      <section class="innen">
        <div class="titelzeile"><h2>Deine Stapel</h2><button class="knopf still" data-a="neuerStapel">${icon("plus")}Neuer Stapel</button></div>
        <div class="stapelliste">${decks.map((d, i) => deckTile(d, counts[i])).join("")}</div>
      </section>`;
  };
  function pace() {   // Millisekunden je Antwort aus den letzten Tagen, sonst 8 s
    let n = 0, ms = 0;
    for (const k of [...Model.days().keys()].sort().slice(-14)) { n += Model.days().get(k).n; ms += Model.days().get(k).ms; }
    return n > 20 ? ms / n : 8000;
  }
  function deckTile(d, c) {
    const st = Model.stages(Model.notes(d.id)), all = st.reduce((a, b) => a + b, 0);
    return `<a class="kachel ${cls(d)}" href="#stapel-${d.id}"><h3>${esc(d.name)}</h3>
      <p>${c.alle ? `<b>${num(c.alle)}</b> für heute` : all ? "Heute fertig" : "Noch leer"}</p>
      <span class="fortschritt" title="Sitzt: ${num(st[3])} von ${num(all)}"><i style="width:${all ? ((st[2] + st[3]) / all) * 100 : 0}%"></i></span>
      <small>${plural(all, "Karte", "Karten")}${all ? `, ${Math.round(((st[2] + st[3]) / all) * 100)} % gelernt` : ""}</small></a>`;
  }
  V.start = () => `<section class="band"><div class="innen held">
      <div class="heldtext"><h1>Womit fängst du an?</h1>
        <p>Nimm einen fertigen Stapel oder leg eigene Karten an. Behalt zeigt dir jede Karte genau dann wieder, wenn du sie fast vergessen hättest.</p>
        <div class="reihe"><button class="knopf gross" data-a="neuerStapel">Eigenen Stapel anlegen</button><button class="knopf still gross" data-a="importieren">Importieren</button></div></div>
      <a class="turm" href="#entdecken" aria-label="Fertige Stapel ansehen"><span class="blatt k-blau"></span><span class="blatt k-gelb"></span>
        <span class="blatt oben"><small class="k-orange">Spanisch: erste Wörter</small><b>la playa</b></span></a>
    </div></section>
    <section class="innen"><div class="titelzeile"><h2>Fertige Stapel</h2></div>${shelf(LIBRARY)}</section>`;

  // ---------- Entdecken ----------
  const shelf = (list) => `<div class="stapelliste">${list.map((l) => {
    const has = Model.decks().some((d) => d.quelle === l.key), n = l.notes.reduce((a, x) => a + Cards.ords(x).length, 0);
    return `<div class="kachel k-${l.color}"><h3>${esc(l.name)}</h3><p>${esc(l.about)}</p><small>${plural(n, "Karte", "Karten")}</small>
      ${has ? `<span class="da">${icon("haken")}In deinen Stapeln</span>` : `<button class="knopf" data-a="holen" data-key="${l.key}">Hinzufügen</button>`}</div>`;
  }).join("")}</div>`;
  V.entdecken = () => `<section class="band schmal"><div class="innen"><h1>Neue Stapel</h1>
      <div class="wege">
        <button data-a="ki">${icon("stern")}<b>Mit KI erstellen</b><span>Aus Thema, Text oder Foto</span></button>
        <button data-a="importieren">${icon("rein")}<b>Importieren</b><span>Quizlet, Anki, Excel, CSV</span></button>
        <button data-a="neuerStapel">${icon("stift")}<b>Selbst schreiben</b><span>Leerer Stapel</span></button>
      </div></div></section>
    <div class="innen">${[...new Set(LIBRARY.map((l) => l.group))].map((g) => `<div class="titelzeile"><h2>${g}</h2></div>${shelf(LIBRARY.filter((l) => l.group === g))}`).join("")}</div>`;

  // ---------- Stapel ----------
  const list = { deck: "", q: "", filter: "alle", max: 80 };
  const TYPE = { basic: "Normal", both: "Beidseitig", cloze: "Lückentext", occ: "Bild" };
  V.stapel = (id) => {
    const d = Model.deck(id);
    if (!d) return V.weg();
    if (list.deck !== id) Object.assign(list, { deck: id, q: "", filter: "alle", max: 80 });
    const c = Model.count(d, Date.now()), notes = Model.notes(id), st = Model.stages(notes), all = st.reduce((a, b) => a + b, 0);
    return `<section class="band ${cls(d)}"><div class="innen">
        <div class="leiste"><a class="rund" href="#heute" aria-label="Zurück">${icon("zurueck")}</a><button class="rund" data-a="stapelMenue" data-id="${id}" aria-label="Mehr zu diesem Stapel">${icon("punkte")}</button></div>
        <h1>${esc(d.name)}</h1>
        ${all ? `<dl class="dreier"><div><dt>Neu</dt><dd>${num(c.neu)}</dd></div><div><dt>Am Lernen</dt><dd>${num(c.lernen)}</dd></div><div><dt>Fällig</dt><dd>${num(c.faellig)}</dd></div></dl>
        <div class="reihe">${c.alle ? `<a class="knopf gross" href="#lernen-${id}">Lernen</a>` : c.wartend ? `<button class="knopf gross" data-a="mehrNeue" data-id="${id}">10 neue Karten vorziehen</button>` : `<a class="knopf gross" href="#ueben-${id}">Frei üben</a>`}
          <a class="knopf still gross" href="#quiz-${id}">${icon("quiz")}Quiz</a>${c.alle || c.wartend ? `<a class="knopf still gross" href="#ueben-${id}">${icon("runde")}Frei üben</a>` : ""}</div>`
        : `<p>Hier ist noch nichts drin. Schreib die erste Karte, füg eine Liste ein oder lass dir Karten vorschlagen.</p>
        <div class="reihe"><button class="knopf gross" data-a="neueKarte" data-id="${id}">Erste Karte schreiben</button><button class="knopf still gross" data-a="importieren" data-id="${id}">${icon("rein")}Importieren</button><button class="knopf still gross" data-a="ki" data-id="${id}">${icon("stern")}Mit KI</button></div>`}
      </div></section>
      ${all ? `<section class="innen">${stageBar(st, all)}
        <div class="titelzeile"><h2>Karten</h2><div class="reihe"><button class="knopf still" data-a="ki" data-id="${id}">${icon("stern")}KI</button><button class="knopf" data-a="neueKarte" data-id="${id}">${icon("plus")}Karte</button></div></div>
        <div class="suche">${icon("lupe")}<input id="suche" type="search" placeholder="Karten durchsuchen" aria-label="Karten durchsuchen" value="${esc(list.q)}">
          <select id="filter" aria-label="Filter">${[["alle", "Alle"], ["neu", "Neu"], ["schwierig", "Schwierig"], ["pause", "Pausiert"]].map(([v, t]) => `<option value="${v}" ${v === list.filter ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div id="kartenliste">${noteList(id)}</div></section>` : ""}`;
  };
  function noteList(id) {
    const q = list.q.toLowerCase().trim();
    const f = { alle: () => true, neu: (n) => Model.cards(n).some((c) => c.st.s === FSRS.NEW), schwierig: Model.hard, pause: (n) => n.pause }[list.filter];
    const hits = Model.notes(id).filter((n) => f(n) && (!q || (Cards.plain(n.front) + "\n" + Cards.plain(n.back)).toLowerCase().includes(q)));
    if (!hits.length) return `<p class="leer">Keine Karte passt dazu.</p>`;
    return `<ul class="notizen">${hits.slice(0, list.max).map((n) => {
      const cs = Model.cards(n), due = cs.filter((c) => c.st.s !== FSRS.NEW).map((c) => c.st.due).sort()[0];
      const when = n.pause ? "Pausiert" : due == null ? "Neu" : due <= Date.now() ? "Fällig" : "in " + UI.ivl(Math.max(1, FSRS.daysBetween(Date.now(), due)));
      return `<li><button data-a="karteOeffnen" data-id="${n.id}"><span class="v">${esc(Cards.plain(n.front) || (n.type === "occ" ? "Bild mit " + plural(n.boxes.length, "Stelle", "Stellen") : "Bild"))}</span>
        <span class="r">${esc(n.type === "cloze" ? "Lückentext" : Cards.plain(n.back) || TYPE[n.type])}</span><span class="w">${when}${Model.hard(n) ? ", schwierig" : ""}</span></button></li>`;
    }).join("")}</ul>${hits.length > list.max ? `<button class="knopf still" data-a="mehrZeigen">${num(hits.length - list.max)} weitere zeigen</button>` : ""}`;
  }
  V.listInput = (patch) => { Object.assign(list, patch, { max: 80 }); UI.$("#kartenliste").innerHTML = noteList(list.deck); };
  V.listMore = () => { list.max += 200; UI.$("#kartenliste").innerHTML = noteList(list.deck); };

  const stageBar = (st, all) => `<figure class="stufen"><div class="balken" role="img" aria-label="${Model.STAGES.map((n, i) => `${n}: ${st[i]}`).join(", ")}">${st.map((n, i) => (n ? `<i class="s${i}" style="flex-grow:${n}" data-tip="${Model.STAGES[i]}: ${plural(n, "Karte", "Karten")} (${Math.round((n / all) * 100)} %)"></i>` : "")).join("")}</div>
    <figcaption>${Model.STAGES.map((n, i) => `<span><i class="s${i}"></i>${n} <b>${num(st[i])}</b></span>`).join("")}</figcaption></figure>`;
  V.weg = () => `<section class="innen leerseite"><h1>Diesen Stapel gibt es nicht mehr</h1><a class="knopf" href="#heute">Zu deinen Stapeln</a></section>`;

  // ---------- Statistik ----------
  V.statistik = () => {
    const now = Date.now(), days = Model.days(), s = Model.streak(now), today = FSRS.dayStart(now);
    const sum = [...days.values()].reduce((a, d) => ({ n: a.n + d.n, ms: a.ms + d.ms }), { n: 0, ms: 0 });
    let rv = 0, ok = 0;
    for (let i = 0; i < 30; i++) { const d = Model.day(FSRS.addDays(today, -i)); rv += d.rv; ok += d.rvOk; }
    const notes = Model.decks().flatMap((d) => Model.notes(d.id)), st = Model.stages(notes), all = st.reduce((a, b) => a + b, 0);
    const fc = Model.forecast(now, 14), max = Math.max(...fc, 1), peak = fc.indexOf(Math.max(...fc));
    const minutes = Math.round(sum.ms / 60000);
    // Wochenspalten von Montag bis Sonntag
    const wd = (new Date(today).getDay() + 6) % 7, WEEKS = 20;
    const first = FSRS.addDays(today, -wd - 7 * (WEEKS - 1));
    const cells = Array.from({ length: WEEKS * 7 }, (_, i) => FSRS.addDays(first, i));
    const top = Math.max(20, ...cells.map((t) => Model.day(t).n));
    const date = (t, o) => new Date(t).toLocaleDateString("de-DE", o || { weekday: "short", day: "numeric", month: "long" });
    const target = Math.round(Model.settings().ziel * 100);
    return `<section class="band schmal"><div class="innen"><h1>${sum.n ? `${plural(sum.n, "Antwort", "Antworten")} in ${plural([...days.values()].filter((d) => d.n).length, "Lerntag", "Lerntagen")}` : "Noch keine Antworten"}</h1>
      <dl class="vierer"><div><dt>Tage in Folge</dt><dd>${num(s.cur)}</dd><small>Rekord ${num(s.best)}</small></div>
        <div><dt>Behalten</dt><dd>${rv ? Math.round((ok / rv) * 100) + " %" : "–"}</dd><small>${rv ? `Ziel ${target} %, 30 Tage` : "ab der ersten Wiederholung"}</small></div>
        <div><dt>Lernzeit</dt><dd>${minutes < 90 ? minutes + " Min." : num(Math.round(minutes / 60)) + " Std."}</dd><small>insgesamt</small></div>
        <div><dt>Heute</dt><dd>${num(Model.day(now).n)}</dd><small>Ziel ${num(Model.settings().tagesziel)}</small></div></dl></div></section>
    <div class="innen tafeln">
      <section class="tafel breit"><h2>Lerntage</h2><div class="scroll" id="kalenderscroll"><div class="kalender" style="--n:${WEEKS}">
        ${cells.map((t, i) => { const n = t > today ? null : Model.day(t).n;
          const month = i % 7 === 0 && (i === 0 || new Date(t).getMonth() !== new Date(cells[i - 7]).getMonth()) && i < cells.length - 7;
          return (month ? `<b style="grid-column:${i / 7 + 1}">${date(t, { month: "short" })}</b>` : "") + `<i style="grid-column:${Math.floor(i / 7) + 1};grid-row:${(i % 7) + 2}" class="h${n == null ? "x" : n === 0 ? 0 : Math.min(4, Math.ceil((n / top) * 4))}" ${n == null ? "" : `data-tip="${date(t)}: ${plural(n, "Antwort", "Antworten")}"`}></i>`; }).join("")}</div></div>
        <p class="stufenlegende">weniger ${[0, 1, 2, 3, 4].map((i) => `<i class="h${i}"></i>`).join("")} mehr</p></section>
      <section class="tafel"><h2>Fällig in den nächsten 14 Tagen</h2><div class="saeulen">${fc.map((n, i) => { const t = FSRS.addDays(today, i);
        return `<div data-tip="${i ? date(t) : "Heute"}: ${plural(n, "Karte", "Karten")}"><b>${n && (i === peak || i === 0) ? num(n) : ""}</b><i style="height:${n ? Math.max(3, (n / max) * 100) : 0}%"></i><small>${i ? (i % 2 ? "" : new Date(t).getDate() + ".") : "Heute"}</small></div>`; }).join("")}</div></section>
      <section class="tafel"><h2>Wie gut deine Karten sitzen</h2>${all ? stageBar(st, all) : `<p class="leer">Noch keine Karten.</p>`}<p class="klein">„Jung“ heißt: Die nächste Wiederholung liegt weniger als 21 Tage entfernt. Ab 21 Tagen sitzt die Karte.</p></section>
      <details class="tafel breit"><summary>Als Tabelle: letzte 14 Tage</summary><table><thead><tr><th>Tag</th><th>Antworten</th><th>Gewusst</th><th>Minuten</th></tr></thead><tbody>
        ${Array.from({ length: 14 }, (_, i) => FSRS.addDays(today, -i)).map((t) => { const d = Model.day(t); return `<tr><td>${date(t, { weekday: "short", day: "2-digit", month: "2-digit" })}</td><td>${num(d.n)}</td><td>${d.n ? Math.round((d.ok / d.n) * 100) + " %" : "–"}</td><td>${num(Math.round(d.ms / 60000))}</td></tr>`; }).join("")}</tbody></table></details>
    </div>`;
  };

  // ---------- Mehr ----------
  V.mehr = () => {
    const s = Model.settings();
    const where = { wolke: "Deine Karten liegen privat bei diesem Claude-Artefakt und sind auf allen Geräten gleich, auf denen du angemeldet bist.",
      lokal: `Deine Karten liegen nur ${root.Native ? "auf diesem Handy" : "in diesem Browser auf diesem Gerät"}. Speichere ab und zu eine Sicherung.`,
      fluechtig: "Dieser Browser erlaubt kein Speichern. Beim Schließen gehen deine Karten verloren, speichere vorher eine Sicherung." }[Store.kind];
    const r = root.Native && root.Native.reminder();
    return `<section class="band schmal"><div class="innen"><h1>Einstellungen</h1></div></section><div class="innen einstellungen">
      ${r ? `<section><h2>Erinnerung</h2>
        <div class="schalter"><input type="checkbox" id="s-erinnern" ${r.an ? "checked" : ""}><label for="s-erinnern">Täglich ans Lernen erinnern</label></div>
        <label for="s-zeit">Uhrzeit<input id="s-zeit" type="time" value="${esc(r.zeit)}" ${r.an ? "" : "disabled"}></label>
        <p class="klein">Kommt nur, wenn an dem Tag Karten fällig sind.</p></section>` : ""}
      <section><h2>Lernen</h2>
        <label for="s-neu">Neue Karten pro Tag und Stapel<input id="s-neu" type="number" inputmode="numeric" min="0" max="200" value="${s.neu}"></label>
        <label for="s-tagesziel">Tagesziel in Antworten<input id="s-tagesziel" type="number" inputmode="numeric" min="1" max="1000" value="${s.tagesziel}"></label>
        <label for="s-ziel" class="hoch"><span>So viel willst du behalten: <b id="zielwert">${Math.round(s.ziel * 100)} %</b></span><input id="s-ziel" type="range" min="80" max="95" value="${Math.round(s.ziel * 100)}">
          <small>Höher heißt: du vergisst weniger, wiederholst aber öfter. 90 % passt für die meisten.</small></label></section>
      <section><h2>Sicherung</h2><p>${where}</p>
        <div class="reihe"><button class="knopf still" data-a="sichern">${icon("raus")}Sicherung speichern</button><button class="knopf still" data-a="einspielen">${icon("rein")}Sicherung einspielen</button></div>
        <p class="klein">Bilder sind in der Sicherungsdatei nicht enthalten.</p></section>
      <section><h2>${r ? "Gesten und Tastatur" : "Tastatur"}</h2><dl class="tasten"><div><dt>Leertaste</dt><dd>Antwort zeigen, dann „Gut“</dd></div><div><dt>1 bis 4</dt><dd>Nochmal, Schwer, Gut, Einfach</dd></div><div><dt>Z</dt><dd>Letzte Antwort zurücknehmen</dd></div><div><dt>V</dt><dd>Vorlesen</dd></div><div><dt>B</dt><dd>Karte bearbeiten</dd></div></dl>
        <p class="klein">${r ? "Nach" : "Auf dem Handy: nach"} dem Aufdecken nach rechts wischen für „Gut“, nach links für „Nochmal“.</p></section>
      <section><h2>So plant Behalt</h2><p>Nach jeder Antwort schätzt der FSRS-Algorithmus, wie lange du die Karte noch weißt, und legt die nächste Wiederholung kurz vor das Vergessen. Aus Minuten werden so Tage, Wochen und Monate.</p>
        <claude-share></claude-share></section></div>`;
  };
  V.preview = preview;
  V.cls = cls;
})(self);
