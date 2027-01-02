export const MIN = 0.04;
// Vorspann in Sekunden: Titel und Interpret stehen da, bevor die Musik beginnt.
// Alle Zeiten zaehlen ab Musikbeginn, der Vorspann laeuft also von -INTRO bis 0.
export const INTRO = 4;
export const introOf = p => p.title && p.intro !== false ? INTRO : 0;
const r = v => Math.round(v * 1000) / 1000;

export function buildLines(words, lineStarts) {
  return lineStarts.map((from, i) => {
    const to = lineStarts[i + 1] ?? words.length;
    return { from, to, start: words[from].start, end: words[to - 1].end };
  });
}

// Setzt ein Wort; Nachbarn werden gekuerzt, die Reihenfolge bleibt erhalten.
export function setWord(words, i, start, end, duration) {
  const prev = words[i - 1], next = words[i + 1], w = words[i];
  const lo = prev ? prev.start + MIN : 0;
  const hi = next ? next.end - MIN : duration;
  start = Math.min(Math.max(start, lo), hi - MIN);
  end = Math.max(Math.min(end, hi), start + MIN);
  w.start = r(start); w.end = r(end);
  if (prev) prev.end = Math.min(prev.end, w.start);
  if (next) next.start = Math.max(next.start, w.end);
}

// Verschiebt words[from..to) gemeinsam, soweit die Nachbarn Platz lassen.
export function shiftRange(words, from, to, delta, duration) {
  const prev = words[from - 1], next = words[to];
  const lo = (prev ? prev.start + MIN : 0) - words[from].start;
  const hi = (next ? next.end - MIN : duration) - words[to - 1].end;
  const d = Math.max(Math.min(delta, Math.max(hi, 0)), Math.min(lo, 0));
  for (let i = from; i < to; i++) {
    words[i].start = r(words[i].start + d);
    words[i].end = r(words[i].end + d);
  }
  if (prev) prev.end = Math.min(prev.end, words[from].start);
  if (next) next.start = Math.max(next.start, words[to - 1].end);
}

// Einklopfen: Wort i beginnt jetzt; spaetere Woerter weichen nach hinten aus.
export function tapWord(words, i, t, duration) {
  const prev = words[i - 1];
  t = Math.min(Math.max(t, prev ? prev.start + MIN : 0), duration - MIN * (words.length - i));
  const w = words[i];
  const len = Math.max(MIN, w.end - w.start);
  w.start = r(t); w.end = r(Math.min(t + len, duration));
  w.score = 1;
  if (prev) prev.end = r(t - prev.start < 1.5 ? t : Math.min(prev.end, t));
  for (let k = i + 1; k < words.length; k++) {
    const floor = words[k - 1].start + MIN;
    if (words[k].start >= floor && words[k].start >= words[k - 1].end) break;
    words[k].start = r(Math.max(words[k].start, floor));
    words[k].end = r(Math.min(duration, Math.max(words[k].end, words[k].start + MIN)));
    words[k - 1].end = Math.min(words[k - 1].end, words[k].start);
  }
}

export function validWords(words, count, duration) {
  return Array.isArray(words) && words.length === count && words.every((w, i) =>
    w && typeof w.text === 'string' && w.text.trim() && w.text.length <= 80 &&
    Number.isFinite(w.start) && Number.isFinite(w.end) &&
    w.start >= 0 && w.end > w.start && w.end <= duration + 0.01 &&
    (i === 0 || w.start >= words[i - 1].start));
}
