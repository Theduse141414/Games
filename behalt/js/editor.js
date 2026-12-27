/* Eingabe: Karte, Stapel, Import, KI, abgedeckte Bilder */
(function (root) {
  "use strict";
  const { Cards, Model, UI, AI, Store, Study } = root;
  const { $, $$, esc, icon, num, plural, dialog, head } = UI;

  const seg = (name, opts, val) => `<div class="segmente" role="radiogroup">${opts.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${v === val ? "checked" : ""}><span>${t}</span></label>`).join("")}</div>`;
  const options = (list, val) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === val ? "selected" : ""}>${esc(t)}</option>`).join("");
  const deckOptions = (id) => options(Model.decks().map((d) => [d.id, d.name]), id);

  let draft = null;    // offener Entwurf, überlebt ein Neuladen der Seite

  // ---------- Karte ----------
  function card(deckId, noteId, seed) {
    const old = noteId ? Model.note(noteId) : null;
    if (!old && !Model.decks().length) return deck(null, (d) => card(d.id));
    const n = Object.assign({ type: "basic", front: "", back: "", fi: "", bi: "", boxes: [] }, old ? structuredClone(old) : seed || {});
    let target = deckId || (Model.decks()[0] || {}).id, added = 0;
    const fresh = [];   // in diesem Dialog hochgeladene Bilder
    const d = dialog("voll", `${head(old ? "Karte bearbeiten" : "Neue Karte")}<form class="dinhalt" id="kform">
      <label class="feld" for="kstapel">Stapel<select id="kstapel">${deckOptions(target)}</select></label>
      ${seg("typ", [["basic", "Normal"], ["both", "Beidseitig"], ["cloze", "Lückentext"], ...(Store.canImage ? [["occ", "Bild abdecken"]] : [])], n.type)}
      <p class="klein" id="typhilfe"></p><div id="kfelder"></div></form>
      <footer class="dfuss">${old ? `<button type="button" class="knopf still rottext" id="kweg">${icon("korb")}Löschen</button>` : `<span class="klein" id="kzahl"></span>`}
        <button type="submit" form="kform" class="knopf gross">${old ? "Speichern" : "Hinzufügen"}</button></footer>`, () => {
      draft = null;
      for (const r of fresh) if (!usedImages.has(r)) Store.dropImage(r);   // hochgeladen, aber nie gespeichert
      Study.refresh();
    });
    const usedImages = new Set();
    const HELP = { basic: "Frage vorne, Antwort hinten.", both: "Wird in beide Richtungen abgefragt, je Richtung mit eigenem Zeitplan.",
      cloze: "Markiere ein Wort und tippe auf „Lücke“. Jede Nummer wird eine eigene Karte.", occ: "Zieh Rechtecke über die Stellen, die du abfragen willst. Jede Stelle wird eine eigene Karte." };

    function area(id, label, ph) {
      const ref = id === "front" ? n.fi : n.bi;
      return `<div class="feld"><div class="feldkopf"><label for="k-${id}">${label}</label><span class="werkzeug">
        ${n.type === "cloze" && id === "front" ? `<button type="button" class="knopf still klein" data-t="luecke">Lücke</button>` : ""}
        <button type="button" data-t="fett" data-f="${id}" aria-label="Fett"><b>F</b></button><button type="button" data-t="kursiv" data-f="${id}" aria-label="Kursiv"><i>K</i></button>
        ${Store.canImage ? `<button type="button" data-t="bild" data-f="${id}" aria-label="Bild einfügen">${icon("bild")}</button>` : ""}</span></div>
        <textarea id="k-${id}" rows="3" placeholder="${ph}">${esc(n[id])}</textarea>
        ${ref ? `<div class="anhang"><img data-bild="${esc(ref)}" alt="Angehängtes Bild"><button type="button" class="rund" data-t="bildweg" data-f="${id}" aria-label="Bild entfernen">${icon("zu")}</button></div>` : ""}</div>`;
    }
    function fields() {
      $("#typhilfe", d).textContent = HELP[n.type];
      const box = $("#kfelder", d);
      if (n.type === "occ") {
        box.innerHTML = `${n.fi ? `<div class="abdeck malen" id="malen"><img data-bild="${esc(n.fi)}" alt="Bild zum Abdecken" draggable="false">${n.boxes.map((b, i) => `<i data-b="${b.i}" style="${Study.pos(b)}">${i + 1}</i>`).join("")}</div>
          <div class="reihe"><span class="klein">${n.boxes.length ? plural(n.boxes.length, "Stelle", "Stellen") + ". Antippen löscht eine Stelle." : "Noch keine Stelle abgedeckt."}</span><button type="button" class="knopf still klein" data-t="occbild">Anderes Bild</button></div>`
          : `<button type="button" class="ablage" data-t="occbild">${icon("bild")}<b>Bild auswählen</b><span>Schaubild, Karte oder Foto</span></button>`}
          <label class="feld" for="k-front">Überschrift (freiwillig)<input id="k-front" value="${esc(n.front)}" placeholder="z. B. Aufbau des Herzens"></label>`;
        if (n.fi) paint($("#malen", d));
      } else {
        box.innerHTML = area("front", n.type === "cloze" ? "Text mit Lücken" : "Vorderseite", n.type === "cloze" ? "Die Hauptstadt von {{c1::Italien}} ist {{c2::Rom}}." : "Frage oder Begriff")
          + area("back", n.type === "cloze" ? "Zusatzinfo (freiwillig)" : "Rückseite", n.type === "cloze" ? "Erscheint nach dem Aufdecken" : "Antwort");
      }
      UI.images(box);
      draft = old ? null : { deck: target, n };
    }
    function paint(el) {
      let s = null, ghost = null;
      const at = (e) => { const r = el.getBoundingClientRect(); return [Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)), Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))]; };
      const rect = (a, b) => ({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) });
      el.onpointerdown = (e) => { e.preventDefault(); s = at(e); ghost = document.createElement("i"); ghost.className = "geist"; el.append(ghost); el.setPointerCapture(e.pointerId); };
      el.onpointermove = (e) => { if (s) ghost.style.cssText = Study.pos(rect(s, at(e))); };
      el.onpointercancel = () => { s = null; if (ghost) ghost.remove(); };
      el.onpointerup = (e) => {
        if (!s) return;
        const p = at(e), r = rect(s, p);
        s = null;
        ghost.remove();
        if (r.w > 1.5 && r.h > 1.5) n.boxes.push(Object.assign({ i: Cards.uid().slice(0, 5) }, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v * 100) / 100]))));
        else {
          const i = n.boxes.findIndex((b) => p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h);
          if (i < 0) return;
          n.boxes.splice(i, 1);
        }
        fields();
      };
    }
    async function attach(side) {
      const f = await UI.pick("image/*");
      if (!f) return;
      try {
        const ref = await Store.putImage(await UI.shrink(f));
        fresh.push(ref);
        if (side === "back") n.bi = ref; else n.fi = ref;
        fields();
      } catch { UI.toast("Dieses Bild konnte nicht gelesen werden."); }
    }
    function wrap(ta, a, b) {
      const [s, e] = [ta.selectionStart, ta.selectionEnd], v = ta.value;
      const word = v.slice(s, e);
      ta.value = v.slice(0, s) + a + word + b + v.slice(e);
      ta.focus();
      ta.setSelectionRange(s + a.length, s + a.length + word.length);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    d.addEventListener("input", (e) => {
      if (e.target.id === "k-front") n.front = e.target.value;
      if (e.target.id === "k-back") n.back = e.target.value;
      if (e.target.name === "typ") {
        if (n.type === "occ" || e.target.value === "occ") n.boxes = [];
        n.type = e.target.value;
        fields();
      }
      if (e.target.id === "kstapel") target = e.target.value;
    });
    d.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("#kform", d).requestSubmit(); } });
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-t]");
      if (!b) return;
      const ta = $("#k-" + (b.dataset.f || "front"), d);
      if (b.dataset.t === "fett") wrap(ta, "**", "**");
      if (b.dataset.t === "kursiv") wrap(ta, "*", "*");
      if (b.dataset.t === "luecke") wrap(ta, `{{c${Math.max(0, ...Cards.clozeNumbers(ta.value)) + 1}::`, "}}");
      if (b.dataset.t === "bild") attach(b.dataset.f);
      if (b.dataset.t === "occbild") { n.boxes = []; attach("front"); }
      if (b.dataset.t === "bildweg") { n[b.dataset.f === "back" ? "bi" : "fi"] = ""; fields(); }
    });
    if (old) $("#kweg", d).onclick = async () => {
      if (!(await UI.ask("Karte löschen?", "Sie verschwindet mit ihrem Lernstand.", "Löschen", true))) return;
      Model.dropNote(old.id);
      d.close();
      root.App.render();
    };
    $("#kform", d).onsubmit = (e) => {
      e.preventDefault();
      n.front = n.front.trim();
      n.back = n.back.trim();
      const miss = n.type === "occ" ? (!n.fi ? "Wähle zuerst ein Bild aus." : !n.boxes.length ? "Deck mindestens eine Stelle ab." : "")
        : n.type === "cloze" ? (Cards.clozeNumbers(n.front).length ? "" : "Markiere mindestens ein Wort als Lücke.")
        : !n.front && !n.fi ? "Die Vorderseite ist leer." : !n.back && !n.bi ? "Die Rückseite ist leer." : "";
      if (miss) return UI.toast(miss);
      if (old) {
        // Lernstand frisch lesen: er kann sich inzwischen geändert haben
        Model.saveNote(Object.assign({}, Model.note(old.id) || old, { deck: target, type: n.type, front: n.front, back: n.back, fi: n.fi, bi: n.bi, boxes: n.boxes }));
        [n.fi, n.bi].forEach((r) => usedImages.add(r));
        for (const r of [old.fi, old.bi]) if (r && r !== n.fi && r !== n.bi) Store.dropImage(r);
        d.close();
      } else {
        Model.addNotes(target, [n]);
        [n.fi, n.bi].forEach((r) => usedImages.add(r));
        added++;
        UI.quiet();
        $("#kzahl", d).textContent = plural(added, "Karte", "Karten") + " hinzugefügt";
        Object.assign(n, { front: "", back: "", fi: "", bi: "", boxes: [] });
        fields();
        const f = $("#k-front", d);
        if (f) f.focus();
      }
      root.App.render();
    };
    fields();
    if (!old && $("#k-front", d)) $("#k-front", d).focus();
  }

  // ---------- Stapel ----------
  const COLOR_NAMES = { rosa: "Rosa", gelb: "Gelb", blau: "Blau", gruen: "Grün", orange: "Orange", flieder: "Flieder" };
  function deck(id, then) {
    const old = id ? Model.deck(id) : null;
    const v = old || { name: "", color: "", fl: "", bl: "", mode: "umdrehen", auto: false, neu: null };
    const d = dialog("", `${head(old ? "Stapel bearbeiten" : "Neuer Stapel")}<form class="dinhalt" id="sform">
      <label class="feld" for="sname">Name<input id="sname" maxlength="80" value="${esc(v.name)}" placeholder="z. B. Bio-Klausur"></label>
      <fieldset class="farben"><legend>Farbe</legend>${Model.COLORS.map((c) => `<label class="k-${c}" title="${COLOR_NAMES[c]}"><input type="radio" name="farbe" value="${c}" ${c === v.color ? "checked" : ""} aria-label="${COLOR_NAMES[c]}"><span></span></label>`).join("")}</fieldset>
      <div class="feld"><span>Antworten</span>${seg("modus", [["umdrehen", "Aufdecken"], ["tippen", "Eintippen"]], v.mode)}</div>
      ${UI.canSpeak ? `<div class="zwei"><label class="feld" for="sfl">Vorderseite vorlesen<select id="sfl">${options(UI.LANGS, v.fl)}</select></label><label class="feld" for="sbl">Rückseite vorlesen<select id="sbl">${options(UI.LANGS, v.bl)}</select></label></div>
      <label class="schalter" for="sauto"><input type="checkbox" id="sauto" ${v.auto ? "checked" : ""}><span>Beim Lernen automatisch vorlesen</span></label>` : ""}
      <label class="feld" for="sneu">Neue Karten pro Tag<input id="sneu" type="number" inputmode="numeric" min="0" max="500" value="${v.neu == null ? "" : v.neu}" placeholder="${Model.settings().neu} (Standard)"></label>
      </form><footer class="dfuss"><span></span><button type="submit" form="sform" class="knopf gross">${old ? "Speichern" : "Anlegen"}</button></footer>`);
    if (!old) $("#sname", d).focus();
    $("#sform", d).onsubmit = (e) => {
      e.preventDefault();
      const name = $("#sname", d).value.trim();
      if (!name) { UI.toast("Gib dem Stapel einen Namen."); $("#sname", d).focus(); return; }
      const radio = (n) => ($(`[name=${n}]:checked`, d) || {}).value;
      const neu = $("#sneu", d).value;
      const o = { name, mode: radio("modus"), neu: neu === "" ? null : Math.max(0, Math.min(500, Math.round(+neu))) };
      if (radio("farbe")) o.color = radio("farbe");
      if (UI.canSpeak) Object.assign(o, { fl: $("#sfl", d).value, bl: $("#sbl", d).value, auto: $("#sauto", d).checked });
      const s = old ? Model.saveDeck(Object.assign({}, Model.deck(id), o)) : Model.newDeck(o);
      d.close();
      if (then) then(s);
      else if (old) root.App.render();
      else location.hash = "stapel-" + s.id;
    };
  }

  // ---------- Import ----------
  const SEPS = [["", "Automatisch erkennen"], ["\t", "Tabulator"], [";", "Semikolon"], [",", "Komma"], ["|", "Senkrechter Strich"], [" - ", "Bindestrich"], [" = ", "Gleichheitszeichen"], [": ", "Doppelpunkt"]];
  function importer(deckId, text) {
    const d = dialog("voll", `${head("Karten importieren")}<form class="dinhalt" id="iform">
      <p>Füg deine Liste ein, eine Karte pro Zeile: Vorderseite, Trennzeichen, Rückseite. Aus Quizlet mit „Exportieren“, aus Anki mit „Notizen als Text exportieren“, aus Excel einfach zwei Spalten kopieren.</p>
      <textarea id="itext" rows="8" placeholder="la playa;der Strand&#10;el mar;das Meer" aria-label="Liste">${esc(text || "")}</textarea>
      <div class="reihe"><button type="button" class="knopf still" id="idatei">${icon("rein")}Datei öffnen</button></div>
      <div class="zwei"><label class="feld" for="isep">Trennzeichen<select id="isep">${options(SEPS, "")}</select></label>
        <label class="feld" for="iziel">In welchen Stapel?<select id="iziel"><option value="">Neuer Stapel</option>${deckOptions(deckId)}</select></label></div>
      <label class="schalter" for="ibeid"><input type="checkbox" id="ibeid"><span>In beide Richtungen abfragen</span></label>
      <div id="ivor"></div></form><footer class="dfuss"><span class="klein" id="izahl"></span><button type="submit" form="iform" class="knopf gross" id="ilos" disabled>Importieren</button></footer>`);
    let res = { notes: [] }, name = "Importierter Stapel";
    const show = () => {
      const t = $("#itext", d).value;
      const j = json(t);
      if (j) { d.close(); return shared(j); }
      res = t.trim() ? Cards.parseImport(t, $("#isep", d).value) : { notes: [], bad: 0 };
      $("#izahl", d).textContent = res.notes.length || res.bad ? plural(res.notes.length, "Karte", "Karten") + " erkannt" + (res.bad ? `, ${plural(res.bad, "Zeile", "Zeilen")} ohne Rückseite` : "") : "";
      $("#ilos", d).disabled = !res.notes.length;
      $("#ivor", d).innerHTML = res.notes.length ? `<table class="vorschau"><thead><tr><th>Vorderseite</th><th>Rückseite</th></tr></thead><tbody>${res.notes.slice(0, 5).map((n) => `<tr><td>${esc(Cards.plain(n.front))}</td><td>${esc(Cards.plain(n.back))}</td></tr>`).join("")}</tbody></table>${res.notes.length > 5 ? `<p class="klein">und ${num(res.notes.length - 5)} weitere</p>` : ""}` : "";
    };
    $("#itext", d).oninput = $("#isep", d).onchange = show;
    $("#idatei", d).onclick = async () => {
      const f = await UI.pick(".txt,.csv,.tsv,.json,text/plain,text/csv,application/json");
      if (!f) return;
      if (/\.(apkg|colpkg|xlsx?)$/i.test(f.name)) return UI.toast("Dieses Format geht nicht direkt. Exportier die Karten als Text oder CSV.");
      name = f.name.replace(/\.\w+$/, "");
      $("#itext", d).value = await f.text();
      show();
    };
    $("#iform", d).onsubmit = (e) => {
      e.preventDefault();
      if (!res.notes.length) return;
      const id = $("#iziel", d).value || Model.newDeck({ name }).id;
      const both = $("#ibeid", d).checked;
      Model.addNotes(id, res.notes.map((n) => (both && n.type === "basic" ? Object.assign(n, { type: "both" }) : n)));
      d.close();
      UI.toast(plural(res.notes.length, "Karte", "Karten") + " importiert");
      root.App.go("stapel-" + id);
    };
    show();
  }
  function json(t) {
    if (!/^\s*\{/.test(t)) return null;
    try { const j = JSON.parse(t); return j && j.app === "behalt" ? j : null; } catch { return null; }
  }
  async function shared(j) {
    if (j.art === "sicherung") {
      if (!(await UI.ask("Sicherung einspielen?", "Stapel, Karten und Lernstand aus der Datei werden übernommen. Gleiche Karten werden überschrieben, alles andere bleibt.", "Einspielen"))) return;
      UI.toast(plural(Model.restore(j), "Karte", "Karten") + " eingespielt");
      root.App.go("heute");
    } else {
      const r = Model.importDeck(j);
      UI.toast(`„${r.deck.name}“ mit ${plural(r.count, "Karte", "Karten")} hinzugefügt`);
      root.App.go("stapel-" + r.deck.id);
    }
  }
  /** Von einer anderen App geteilt: Behalt-Datei, Kartenliste oder einfach ein Stück Text */
  async function receive(text) {
    const j = json(text);
    if (j && j.art !== "sicherung") {
      const n = Array.isArray(j.karten) ? j.karten.length : 0;
      if (!(await UI.ask("Geteilten Stapel übernehmen?", `„${(j.stapel && j.stapel.name) || "Stapel"}“ mit ${plural(n, "Karte", "Karten")}`, "Übernehmen"))) return;
    }
    if (j) return shared(j);
    Cards.parseImport(text).notes.length ? importer("", text) : card(null, null, { front: text.trim().slice(0, 4000) });
  }
  async function restoreFile() {
    const f = await UI.pick(".json,application/json");
    if (!f) return;
    const j = json(await f.text());
    j ? shared(j) : UI.toast("Das ist keine Behalt-Datei.");
  }

  // ---------- KI ----------
  function ai(deckId) {
    let photo = null, ctl = null, found = [];
    const d = dialog("voll", `${head("Karten mit KI erstellen")}<form class="dinhalt" id="aform">
      <label class="feld" for="athema">Thema oder Wunsch<input id="athema" placeholder="z. B. Französische Revolution, 9. Klasse"></label>
      <label class="feld" for="atext">Text als Quelle (freiwillig)<textarea id="atext" rows="5" placeholder="Mitschrift, Buchtext oder Vokabelliste einfügen"></textarea></label>
      ${AI.photos ? `<div class="reihe"><button type="button" class="knopf still" id="afoto">${icon("bild")}<span>Foto als Quelle</span></button></div>` : ""}
      <div class="zwei"><label class="feld" for="aart">Kartenart<select id="aart">${options([["basic", "Frage und Antwort"], ["both", "Vokabeln (beidseitig)"], ["cloze", "Lückentext"]], "basic")}</select></label>
        <label class="feld" for="azahl">Anzahl<select id="azahl">${options([["5", "5"], ["10", "10"], ["20", "20"], ["30", "30"]], "10")}</select></label></div>
      <label class="feld" for="aziel">In welchen Stapel?<select id="aziel"><option value="">Neuer Stapel</option>${deckOptions(deckId)}</select></label>
      ${AI.ready ? "" : `<p class="klein">Hier gibt es keinen direkten Zugang zu einer KI. ${root.Native ? "Schick den fertigen Auftrag an eine Chatbot-App deiner Wahl. Die Antwort teilst du von dort mit Behalt oder fügst sie im Import ein." : "Kopier den fertigen Auftrag in einen Chatbot deiner Wahl und füg die Antwort danach im Import ein."}</p>`}
      <div id="aliste"></div></form>
      <footer class="dfuss"><span class="klein" id="astand"></span><button type="submit" form="aform" class="knopf gross" id="alos">${AI.ready ? "Karten vorschlagen" : root.Native ? "Auftrag senden" : "Auftrag kopieren"}</button></footer>`, () => ctl && ctl.abort());
    const go = $("#alos", d), say = (t) => { $("#astand", d).textContent = t; };
    if (AI.photos) $("#afoto", d).onclick = async () => {
      const f = await UI.pick("image/*");
      if (!f) return;
      try { photo = await UI.shrink(f, 2000); $("#afoto span", d).textContent = "Foto gewählt: " + f.name; } catch { UI.toast("Dieses Foto konnte nicht gelesen werden."); }
    };
    const chosen = () => found.filter((_, i) => $(`#a-${i}`, d).checked);
    const label = () => { const n = chosen().length; go.textContent = n ? plural(n, "Karte", "Karten") + " hinzufügen" : "Neu vorschlagen"; };
    $("#aliste", d).onchange = label;
    $("#aform", d).onsubmit = async (e) => {
      e.preventDefault();
      if (ctl) { ctl.abort(); return; }
      const picked = found.length ? chosen() : [];
      const topic = $("#athema", d).value.trim();
      if (picked.length) {
        const id = $("#aziel", d).value || Model.newDeck({ name: topic.slice(0, 60) || "KI-Karten" }).id;
        Model.addNotes(id, picked);
        d.close();
        UI.toast(plural(picked.length, "Karte", "Karten") + " hinzugefügt");
        root.App.go("stapel-" + id);
        return;
      }
      const o = { topic, text: $("#atext", d).value.trim(), count: +$("#azahl", d).value, type: $("#aart", d).value, photo };
      if (!o.topic && !o.text && !o.photo) return UI.toast("Gib ein Thema oder einen Text an.");
      if (!AI.ready && root.Native) { d.close(); importer($("#aziel", d).value); return root.Native.shareText(AI.prompt(o)); }
      if (!AI.ready) { await UI.copy(AI.prompt(o), "Auftrag kopiert. Füg die Antwort hier ein."); if (navigator.clipboard) { d.close(); importer($("#aziel", d).value); } return; }
      ctl = new AbortController();
      go.textContent = "Abbrechen";
      say("Claude denkt nach …");
      try {
        found = await AI.cards(o, ctl.signal, (n) => say(`${plural(n, "Karte", "Karten")} geschrieben …`));
        say(found.length ? "" : "Es kamen keine Karten zurück.");
        $("#aliste", d).innerHTML = found.length ? `<h3>Vorschläge</h3><ul class="vorschlaege">${found.map((c, i) => `<li><label for="a-${i}"><input type="checkbox" id="a-${i}" checked><span><b>${c.type === "cloze" ? Cards.clozeHTML(c.front, null, true) : Cards.fmt(c.front)}</b>${Cards.fmt(c.back)}</span></label></li>`).join("")}</ul>` : "";
        $("#aliste", d).scrollIntoView({ block: "start", behavior: "smooth" });
      } catch (err) { say(err.code === "cancelled" ? "Abgebrochen" : AI.message(err)); }
      ctl = null;
      found.length ? label() : (go.textContent = "Karten vorschlagen");
    };
    $("#athema", d).focus();
  }

  root.Editor = { card, deck, importer, ai, receive, restoreFile, get draft() { return draft; } };
})(self);
