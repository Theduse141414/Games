/* Lernplanung nach FSRS-6 (Free Spaced Repetition Scheduler).
 * Reine Funktionen ohne DOM – laufen im Browser und in Node (siehe tests/).
 *
 * Zustand einer Karte (kompakt, weil er bei jeder Antwort gespeichert wird):
 *   s: 0 neu | 1 lernen | 2 wiederholen | 3 neu lernen (nach Fehler)
 *   st: Stabilität in Tagen, d: Schwierigkeit 1–10
 *   due/last: Zeitstempel (ms), step: Lernschritt, reps, lapses, iv: letztes Intervall in Tagen
 */
(function (root) {
  "use strict";

  const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
    1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
  const S_MIN = 0.001, S_MAX = 36500, MAX_IVL = 36500;
  const DECAY = -W[20];
  const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
  const LEARN_STEPS = [1, 10];   // Minuten
  const RELEARN_STEPS = [10];
  const MIN = 60000, DAY = 86400000;
  const ROLLOVER_H = 4;          // Der Lerntag beginnt um 4 Uhr, nicht um Mitternacht
  const NEW = 0, LEARNING = 1, REVIEW = 2, RELEARNING = 3;

  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const r8 = (v) => Math.round(v * 1e8) / 1e8;

  // ---- Kalender ----
  function dayStart(ts) {
    const d = new Date(ts);
    if (d.getHours() < ROLLOVER_H) d.setDate(d.getDate() - 1);
    d.setHours(ROLLOVER_H, 0, 0, 0);
    return d.getTime();
  }
  function addDays(dayTs, n) {
    const d = new Date(dayTs);
    d.setDate(d.getDate() + n);
    return d.getTime();
  }
  // Runden gleicht die 23/25-Stunden-Tage der Zeitumstellung aus
  const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / DAY);
  function dayKey(ts) {
    const d = new Date(dayStart(ts));
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  // ---- Gedächtnismodell ----
  const retrievability = (t, s) => Math.pow(1 + (FACTOR * t) / s, DECAY);
  const initStability = (g) => Math.max(W[g - 1], 0.1);
  const initDifficultyRaw = (g) => r8(W[4] - Math.exp((g - 1) * W[5]) + 1);

  function nextDifficulty(d, g) {
    const delta = r8((-W[6] * (g - 3) * (10 - d)) / 9);
    return clamp(r8(W[7] * initDifficultyRaw(4) + (1 - W[7]) * (d + delta)), 1, 10);
  }
  function recallStability(d, s, r, g) {
    const hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1;
    const inc = Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * hard * easy;
    return r8(clamp(s * (1 + inc), S_MIN, S_MAX));
  }
  function forgetStability(d, s, r) {
    const f = r8(clamp(W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]), S_MIN, S_MAX));
    return clamp(r8(s / Math.exp(W[17] * W[18])), S_MIN, f);
  }
  function shortTermStability(s, g) {
    const inc = Math.pow(s, -W[19]) * Math.exp(W[17] * (g - 3 + W[18]));
    return r8(clamp(s * (g >= 2 ? Math.max(inc, 1) : inc), S_MIN, S_MAX));
  }
  function memory(card, t, g) {
    if (!card.st) return { d: clamp(initDifficultyRaw(g), 1, 10), st: initStability(g) };
    const { d, st } = card;
    let s;
    if (t === 0) s = shortTermStability(st, g);
    else if (g === 1) s = forgetStability(d, st, retrievability(t, st));
    else s = recallStability(d, st, retrievability(t, st), g);
    return { d: nextDifficulty(d, g), st: s };
  }

  // ---- Intervalle ----
  function interval(s, retention) {
    const mod = (Math.pow(retention, 1 / DECAY) - 1) / FACTOR;
    return clamp(Math.round(s * mod), 1, MAX_IVL);
  }
  // Leichte Streuung, damit zusammen gelernte Karten nicht ewig am selben Tag fällig bleiben
  function fuzz(ivl, elapsed, rnd) {
    if (rnd == null || ivl < 2.5) return ivl;
    let delta = 1;
    for (const [a, b, f] of [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]]) {
      delta += f * Math.max(Math.min(ivl, b) - a, 0);
    }
    let lo = Math.max(2, Math.round(ivl - delta));
    const hi = Math.min(Math.round(ivl + delta), MAX_IVL);
    if (ivl > elapsed) lo = Math.max(lo, elapsed + 1);
    lo = Math.min(lo, hi);
    return Math.floor(rnd * (hi - lo + 1) + lo);
  }
  // Zufall aus der Karte selbst: Vorschau auf den Knöpfen = tatsächliches Ergebnis
  function seeded(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  const fresh = () => ({ s: NEW, st: 0, d: 0, due: 0, last: 0, step: 0, reps: 0, lapses: 0, iv: 0 });

  /** Alle vier möglichen Folgezustände: {1: Nochmal, 2: Schwer, 3: Gut, 4: Einfach} */
  function schedule(card, now, opts) {
    const retention = (opts && opts.retention) || 0.9;
    const seed = opts && opts.seed;
    const rnd = seed == null ? null : seeded(seed + ":" + card.reps);
    const elapsed = card.last ? Math.max(0, daysBetween(card.last, now)) : 0;
    const today = dayStart(now);
    const out = {};

    const base = (g) => Object.assign({}, card, memory(card, elapsed, g), { last: now, reps: card.reps + 1 });
    const inMinutes = (c, m, state, step) => Object.assign(c, { s: state, step, iv: 0, due: now + m * MIN });
    const inDays = (c, n) => Object.assign(c, { s: REVIEW, step: 0, iv: n, due: addDays(today, n) });
    const ivl = (c) => fuzz(interval(c.st, retention), elapsed, rnd);

    if (card.s === REVIEW) {
      const [again, hard, good, easy] = [1, 2, 3, 4].map(base);
      again.lapses++;
      out[1] = inMinutes(again, RELEARN_STEPS[0], RELEARNING, 0);
      let h = ivl(hard), g = ivl(good);
      h = Math.min(h, g);
      g = Math.max(g, h + 1);
      out[2] = inDays(hard, h);
      out[3] = inDays(good, g);
      out[4] = inDays(easy, Math.max(ivl(easy), g + 1));
      return out;
    }

    const steps = card.s === RELEARNING ? RELEARN_STEPS : LEARN_STEPS;
    const state = card.s === NEW ? LEARNING : card.s;
    const step = Math.min(card.step || 0, steps.length - 1);
    out[1] = inMinutes(base(1), steps[0], state, 0);
    out[2] = inMinutes(base(2), steps.length === 1 ? Math.round(steps[0] * 1.5) : Math.round((steps[0] + steps[1]) / 2), state, step);
    const good = base(3);
    out[3] = step + 1 < steps.length ? inMinutes(good, steps[step + 1], state, step + 1) : inDays(good, ivl(good));
    const easy = base(4);
    out[4] = inDays(easy, Math.max(ivl(easy), out[3].s === REVIEW ? out[3].iv + 1 : 1));
    return out;
  }

  const api = { NEW, LEARNING, REVIEW, RELEARNING, MIN, DAY, fresh, schedule, retrievability, interval,
    dayStart, addDays, daysBetween, dayKey, seeded, _memory: memory };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FSRS = api;
})(typeof self !== "undefined" ? self : this);
