// Songtext zerlegen: Abschnittsmarken wie [Refrain] und Leerzeilen fallen weg.
export function parseLyrics(text) {
  return text.normalize('NFC').split(/\r?\n/)
    .map(l => l.replace(/\[[^\]]*\]/g, ' ').trim())
    .filter(l => l && !/^\(?\s*(refrain|chorus|strophe|verse|bridge|intro|outro|hook|pre-?chorus)\s*\d*\s*\)?\s*:?$/i.test(l))
    .map(l => l.split(/\s+/));
}

const DE = new Set('und ich du nicht der die das ist ein eine mit auf wir sie mein dein für dich mich wenn'.split(' '));
const EN = new Set('and i you not the is a with on we my your for me when to of in it that'.split(' '));
export function guessLang(lines) {
  let de = 0, en = 0;
  for (const w of lines.flat()) {
    const k = w.toLowerCase().replace(/[^\p{L}]/gu, '');
    if (DE.has(k)) de++;
    if (EN.has(k)) en++;
  }
  return de > en ? 'de' : 'en';
}

// Zeilenanfaenge pruefen; ohne brauchbare Vorgabe gelten die Originalzeilen.
export function cleanLineStarts(starts, total, fallback) {
  const ok = Array.isArray(starts) && starts.every(n => Number.isInteger(n) && n >= 0 && n < total);
  const list = ok && starts.length ? starts : fallback;
  return [...new Set([0, ...list])].sort((a, b) => a - b);
}

// Notfall-Umbruch, wenn eine Zeile trotzdem zu lang fuer den Bildschirm ist.
export function splitLong(starts, words, max = 42) {
  const out = [];
  starts.forEach((s, i) => {
    const end = starts[i + 1] ?? words.length;
    const len = (a, b) => words.slice(a, b).map(w => w.text).join(' ').length;
    const cut = (a, b) => {
      if (len(a, b) <= max || b - a < 2) { out.push(a); return; }
      let best = a + 1, diff = Infinity;
      for (let k = a + 1; k < b; k++) {
        const d = Math.abs(len(a, k) - len(k, b));
        if (d < diff) { diff = d; best = k; }
      }
      cut(a, best); cut(best, b);
    };
    cut(s, end);
  });
  return out;
}
