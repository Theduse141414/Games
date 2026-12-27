/* Kartenlogik: Notizen -> Karten, Lückentexte, Textformat, Import, Antwortvergleich.
 * Reine Funktionen ohne DOM (siehe tests/).
 *
 * Eine Notiz ist das, was man eingibt; daraus entstehen eine oder mehrere Karten:
 *   basic  Vorderseite -> Rückseite          (1 Karte)
 *   both   zusätzlich Rückseite -> Vorderseite (2 Karten)
 *   cloze  {{c1::Lücke}} je Nummer eine Karte, back = Zusatzinfo
 *   occ    Bild mit abgedeckten Stellen, je Stelle eine Karte
 */
(function (root) {
  "use strict";

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const CLOZE = /\{\{c(\d+)::([\s\S]+?)(?:::([^{}]*?))?\}\}/g;

  const uid = () => {
    let s = "";
    while (s.length < 10) s += Math.random().toString(36).slice(2);
    return s.slice(0, 10);
  };

  // ---- Notiz -> Karten ----
  function clozeNumbers(text) {
    return [...new Set([...String(text).matchAll(CLOZE)].map((m) => +m[1]))].sort((a, b) => a - b);
  }
  function ords(note) {
    if (note.type === "both") return ["0", "1"];
    if (note.type === "cloze") return clozeNumbers(note.front).map(String);
    if (note.type === "occ") return (note.boxes || []).map((b) => b.i);
    return ["0"];
  }

  // ---- Text -> sicheres HTML: **fett**, *kursiv*, `Code`, Listen, Zeilenumbrüche ----
  function inline(s) {
    return s
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*[^\s*]|[^\s*])\*(?![*\w])/g, "$1<i>$2</i>");
  }
  function fmt(text) {
    const out = [];
    let list = null;
    for (const line of esc(text).split(/\r?\n/)) {
      const li = line.match(/^\s*[-•]\s+(.*)/);
      if (li) { (list = list || []).push("<li>" + inline(li[1]) + "</li>"); continue; }
      if (list) { out.push("<ul>" + list.join("") + "</ul>"); list = null; }
      out.push(inline(line) + "<br>");
    }
    if (list) out.push("<ul>" + list.join("") + "</ul>");
    return out.join("").replace(/(<br>)+$/, "").replace(/<br>(?=<ul>)/g, "");
  }
  // active = Nummer der abgefragten Lücke, null = alle Lösungen zeigen
  function clozeHTML(text, active, solved) {
    const parts = [];
    const marked = String(text).replace(CLOZE, (_, n, word, hint) => {
      const on = active == null || +n === +active;
      parts.push(!on ? fmt(word)
        : solved ? "<mark>" + fmt(word) + "</mark>"
        : '<span class="gap">' + (hint ? esc(hint) : "…") + "</span>");
      return "\uE000" + (parts.length - 1) + "\uE001";
    });
    return fmt(marked).replace(/\uE000(\d+)\uE001/g, (_, i) => parts[+i]);
  }
  const clozeAnswer = (text, n) =>
    [...String(text).matchAll(CLOZE)].filter((m) => +m[1] === +n).map((m) => m[2]).join(", ");
  // Reiner Text zum Vorlesen, Suchen und Auflisten
  function plain(text) {
    return String(text || "").replace(CLOZE, "$2").replace(/\*\*|`/g, "").replace(/(^|\s)\*(\S)/g, "$1$2").replace(/(\S)\*(?=\s|$|[.,;!?])/g, "$1").trim();
  }

  // ---- Import ----
  const NAMED = { tab: "\t", comma: ",", semicolon: ";", space: " ", pipe: "|", colon: ":" };
  const CANDIDATES = ["\t", ";", "|", " – ", " — ", " - ", " = ", ",", ": "];

  function rows(text, sep) {
    // Trennzeichen aus einem Zeichen: CSV mit Anführungszeichen; längere: einfache Teilung
    if (sep.length > 1) {
      return text.split(/\r?\n/).map((l) => {
        const i = l.indexOf(sep);
        return i < 0 ? [l] : [l.slice(0, i), l.slice(i + sep.length)];
      });
    }
    const out = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === "") quoted = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); out.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    row.push(cell);
    out.push(row);
    return out;
  }
  function detect(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 60);
    let best = "\t", score = 0;
    for (const s of CANDIDATES) {
      const n = lines.filter((l) => { const i = l.indexOf(s); return i > 0 && l.slice(i + s.length).trim(); }).length;
      if (n > score * 1.15) { best = s; score = n; }
    }
    return best;
  }
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß" };
  function unhtml(s) {
    return s
      .replace(/<br\s*\/?>|<\/(div|p|li|tr|h\d)>/gi, "\n")
      .replace(/<li[^>]*>/gi, "- ")
      .replace(/<\/?(b|strong)(\s[^>]*)?>/gi, "**")
      .replace(/<\/?(i|em)(\s[^>]*)?>/gi, "*")
      .replace(/\[sound:[^\]]*\]/g, "")
      .replace(/<[a-z\/!][^>]*>/gi, "")
      .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
        if (e[0] !== "#") return ENT[e] || m;
        const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      })
      .replace(/\n{3,}/g, "\n\n").trim();
  }
  /** Text aus Quizlet, Anki („Notizen als Text“), Excel/CSV oder Handarbeit -> [{type, front, back}] */
  function parseImport(text, sep) {
    let body = String(text).replace(/^\uFEFF/, "");
    const skip = new Set();
    let html = false;
    while (/^#[\w ]+:/.test(body)) {
      const nl = body.indexOf("\n");
      const head = (nl < 0 ? body : body.slice(0, nl)).trim();
      body = nl < 0 ? "" : body.slice(nl + 1);
      const [k, v] = [head.slice(1, head.indexOf(":")), head.slice(head.indexOf(":") + 1).trim()];
      if (k === "separator") sep = sep || NAMED[v.toLowerCase()] || v;
      if (k === "html") html = v === "true";
      if (/ column$/.test(k)) skip.add(+v - 1);
    }
    sep = sep || detect(body);
    const notes = [];
    let bad = 0;
    for (const raw of rows(body, sep)) {
      let r = raw.filter((_, i) => !skip.has(i)).map((c) => c.trim());
      if (!r.some(Boolean)) continue;
      if (html || r.some((c) => /<br|<div|&nbsp;/i.test(c))) r = r.map(unhtml);
      const front = r[0] || "", back = r[1] || "";
      if (clozeNumbers(front).length) notes.push({ type: "cloze", front, back });
      else if (front && back) notes.push({ type: "basic", front, back });
      else bad++;
    }
    return { notes, sep, bad };
  }

  // ---- Antworten vergleichen (Eintippen) ----
  const norm = (s) => plain(s).toLowerCase().normalize("NFC")
    .replace(/\([^)]*\)/g, " ").replace(/[.,;:!?¡¿"„“”'’`´]/g, "").replace(/[-–—]/g, " ").replace(/\s+/g, " ").trim();
  function distance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  /** "richtig" | "fast" (ein Tippfehler) | "falsch" */
  function check(typed, answer) {
    const t = norm(typed);
    if (!t) return "falsch";
    const alts = [answer, ...String(answer).split(/\s*[\/;,\n]\s*/)].map(norm).filter(Boolean);
    if (alts.includes(t)) return "richtig";
    const near = alts.some((a) => a.length >= 4 && distance(t, a) <= (a.length >= 10 ? 2 : 1));
    return near ? "fast" : "falsch";
  }

  const api = { esc, uid, ords, clozeNumbers, clozeHTML, clozeAnswer, fmt, plain, parseImport, check, distance };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Cards = api;
})(typeof self !== "undefined" ? self : this);
