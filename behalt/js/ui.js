/* Bausteine der Oberfläche: Symbole, Dialoge, Hinweise, Vorlesen, Bilder, Dateien */
(function (root) {
  "use strict";
  const { esc } = root.Cards;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];

  const PATHS = {
    stapel: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M6 8V5h12v3"/>',
    kompass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    balken: '<path d="M5 20v-6M12 20V4M19 20v-9"/>',
    mehr: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    punkte: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    zurueck: '<path d="m15 5-7 7 7 7"/>',
    vor: '<path d="m9 5 7 7-7 7"/>',
    zu: '<path d="M6 6l12 12M18 6 6 18"/>',
    ton: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11h-3"/>',
    stift: '<path d="M4 20h4L19.5 8.5l-4-4L4 16zM13 7l4 4"/>',
    korb: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    lupe: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    stern: '<path d="M12 3.5 13.9 10l6.6 2-6.6 2L12 20.5 10.1 14l-6.6-2 6.6-2z"/>',
    rein: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19.5h16"/>',
    raus: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 19.5h16"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    haken: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    bild: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 17 5-4 3.5 2.5L16 12l4.5 4"/>',
    flamme: '<path d="M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2.3 1.8 2.5C10 9 10.5 5.5 12 3z"/>',
    tippen: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10.5h.01M11 10.5h.01M15 10.5h.01M8 14h8" stroke-width="2.2"/>',
    quiz: '<path d="M4 6.5h2M4 12h2M4 17.5h2M10 6.5h10M10 12h10M10 17.5h10"/>',
    runde: '<path d="M5 12a7 7 0 0 1 12-5l2 2M19 12a7 7 0 0 1-12 5l-2-2"/><path d="M19 5v4h-4M5 19v-4h4"/>',
  };
  const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[n]}</svg>`;

  const num = (n) => Number(n).toLocaleString("de-DE");
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
  function span(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return m + " Min.";
    if (m < 1440) return Math.round(m / 60) + " Std.";
    return ivl(Math.round(m / 1440));
  }
  function ivl(d) {
    if (d < 1) return "heute";
    if (d < 31) return plural(d, "Tag", "Tage");
    if (d < 365) return (d / 30.4).toLocaleString("de-DE", { maximumFractionDigits: d < 100 ? 1 : 0 }) + " Mon.";
    return (d / 365).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " J.";
  }

  // ---- Hinweis unten, optional mit Rückgängig ----
  let toastTimer;
  function toast(text, action, fn) {
    const t = $("#toast");
    t.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action)}</button>` : ""}`;
    if (action) $("button", t).onclick = () => { t.classList.remove("an"); fn(); };
    // In einem offenen Dialog läge der Hinweis sonst dahinter
    (openDialogs().pop() || document.body).append(t);
    t.classList.add("an");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("an"), action ? 7000 : 3500);
  }

  const quiet = () => $("#toast").classList.remove("an");

  // ---- Dialoge ----
  const openDialogs = () => $$("dialog[open]");
  function dialog(cls, html, onclose) {
    const d = document.createElement("dialog");
    d.className = cls || "";
    d.innerHTML = html;
    document.body.append(d);
    d.addEventListener("click", (e) => { if (e.target.closest("[data-zu]")) d.close(); });
    d.addEventListener("close", () => {
      const t = $("#toast", d);
      if (t) document.body.append(t);
      d.remove();
      if (onclose) onclose(d.returnValue);
      dispatchEvent(new Event("dialogzu"));
    });
    d.showModal();
    return d;
  }
  const head = (title) => `<header class="dkopf"><h2>${esc(title)}</h2><button type="button" class="rund" data-zu aria-label="Schließen">${icon("zu")}</button></header>`;
  function ask(title, text, yes, danger) {
    return new Promise((ok) => {
      const d = dialog("klein", `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="reihe rechts">
        <button type="button" class="knopf still" data-zu>Abbrechen</button>
        <button type="button" class="knopf ${danger ? "rot" : ""}" id="ja">${esc(yes)}</button></div>`, (v) => ok(v === "ja"));
      $("#ja", d).onclick = () => d.close("ja");
    });
  }
  /** Aktionsmenü: items = [[Symbol, Text, Funktion, "rot"?], …] */
  function menu(title, items) {
    const d = dialog("menue", head(title) + items.filter(Boolean).map(([ic, label, , cls], i) =>
      `<button type="button" class="zeile ${cls || ""}" data-i="${i}">${icon(ic)}<span>${esc(label)}</span></button>`).join(""));
    const list = items.filter(Boolean);
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-i]");
      if (b) { d.close(); list[+b.dataset.i][2](); }
    });
  }

  // ---- Vorlesen ----
  const LANGS = [["", "Nicht vorlesen"], ["de-DE", "Deutsch"], ["en-GB", "Englisch (GB)"], ["en-US", "Englisch (US)"], ["es-ES", "Spanisch"], ["fr-FR", "Französisch"],
    ["it-IT", "Italienisch"], ["pt-PT", "Portugiesisch"], ["nl-NL", "Niederländisch"], ["pl-PL", "Polnisch"], ["tr-TR", "Türkisch"], ["ru-RU", "Russisch"],
    ["uk-UA", "Ukrainisch"], ["sv-SE", "Schwedisch"], ["el-GR", "Griechisch"], ["ar-SA", "Arabisch"], ["ja-JP", "Japanisch"], ["ko-KR", "Koreanisch"], ["zh-CN", "Chinesisch"]];
  const Native = root.Native, synth = root.speechSynthesis;
  const canSpeak = !!Native || (!!synth && "SpeechSynthesisUtterance" in root);
  function speak(text, lang) {
    if (!canSpeak || !lang || !text) return;
    if (Native) return Native.speak(text, lang);
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    const v = synth.getVoices().filter((x) => x.lang.replace("_", "-").startsWith(lang.slice(0, 2)));
    u.voice = v.find((x) => x.lang.replace("_", "-") === lang) || v[0] || null;
    synth.speak(u);
  }
  const hush = () => { if (Native) Native.hush(); else if (canSpeak) synth.cancel(); };

  // ---- Bilder: verkleinern und nachladen ----
  async function shrink(file, max) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, (max || 1400) / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Bild"))), "image/jpeg", 0.85));
  }
  function images(el) {
    for (const i of $$("img[data-bild]:not([src])", el)) {
      root.Store.image(i.dataset.bild).then((u) => { if (u) i.src = u; else i.replaceWith("Bild fehlt"); });
    }
  }
  function pick(accept) {
    return new Promise((ok) => {
      const i = document.createElement("input");
      i.type = "file";
      i.accept = accept;
      i.onchange = () => ok(i.files[0] || null);
      i.click();
    });
  }

  // ---- Dateien und Zwischenablage ----
  async function save(filename, text) {
    if (Native) return Native.save(filename, text);   // Android fragt nach dem Ort und meldet das Ergebnis
    if (root.claude && root.claude.use) {
      const dl = await root.claude.use("downloads").catch(() => null);
      if (!dl) return copy(text, "Herunterladen geht hier nicht. Der Inhalt liegt jetzt in der Zwischenablage.");
      try { await dl.save({ filename, data: text }); toast("Datei gespeichert"); }
      catch (e) { if (e.code !== "declined") toast("Die Datei konnte hier nicht gespeichert werden."); }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function copy(text, done) {
    if (Native) { Native.copy(text); toast(done || "Kopiert"); return; }
    try { await navigator.clipboard.writeText(text); toast(done || "Kopiert"); }
    catch {
      const d = dialog("", head("Zum Kopieren") + `<div class="dinhalt"><textarea rows="10" readonly aria-label="Text zum Kopieren"></textarea></div>`);
      $("textarea", d).value = text;
      $("textarea", d).select();
    }
  }

  root.UI = { $, $$, esc, icon, num, plural, span, ivl, toast, quiet, dialog, openDialogs, head, ask, menu, LANGS, canSpeak, speak, hush, shrink, images, pick, save, copy };
})(self);
