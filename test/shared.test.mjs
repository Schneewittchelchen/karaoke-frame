import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { EN } from '../shared/en.mjs';
import { parseLyrics, guessLang, cleanLineStarts, splitLong } from '../shared/lyrics.mjs';
import { cleanDesign, contrast, effectColors, withColor, DEFAULT_DESIGN, TEMPLATES } from '../shared/design.mjs';
import { introOf, setWord, shiftRange, tapWord, validWords } from '../shared/timing.mjs';
import { switchTime, buildPages, createRenderer } from '../shared/renderer.mjs';

const mk = (...s) => s.map(([start, end]) => ({ text: 'x', start, end, score: 1 }));

test('Abschnittsmarken und Leerzeilen fallen weg', () => {
  assert.deepEqual(parseLyrics('[Strophe 1]\nHallo  du\n\nRefrain:\r\nLa la'), [['Hallo', 'du'], ['La', 'la']]);
});
test('Sprache', () => {
  assert.equal(guessLang([['ich', 'und', 'du']]), 'de');
  assert.equal(guessLang([['you', 'and', 'me']]), 'en');
});
test('kaputte Zeilenanfaenge fallen auf das Original zurueck', () => {
  assert.deepEqual(cleanLineStarts([4, 2, 2], 6, [0, 3]), [0, 2, 4]);
  assert.deepEqual(cleanLineStarts([2, 99], 6, [0, 3]), [0, 3]);
  assert.deepEqual(cleanLineStarts(null, 6, [0, 3]), [0, 3]);
});
test('lange Zeilen werden geteilt, ohne Woerter zu verlieren', () => {
  const words = 'eins zwei drei vier fuenf sechs sieben acht neun zehn'.split(' ').map(text => ({ text }));
  assert.deepEqual(splitLong([0], words, 30), [0, 5]);
});
test('Design wird bereinigt, Templates bleiben unveraendert und lesbar', () => {
  const d = cleanDesign({ motif: 'boese', font: 'x"; url(', energy: 9, position: 'top' });
  assert.equal(d.motif, DEFAULT_DESIGN.motif);
  assert.equal(d.font, DEFAULT_DESIGN.font);
  assert.equal(d.energy, 1);
  assert.equal(d.position, 'top');
  for (const x of TEMPLATES) {
    assert.deepEqual(cleanDesign(x.design), x.design, x.id);
    assert.ok(contrast(x.design.sung, x.design.unsung) >= 1.25, x.id);
  }
});
test('Effekte wechseln die Farbe mit, ohne ihr Aussehen zu aendern', () => {
  for (const x of TEMPLATES) assert.equal(effectColors(x.design), x.design, x.id);
  const sea = TEMPLATES.find(x => x.id === 'meer').design, black = DEFAULT_DESIGN;
  assert.equal(effectColors({ ...black, sung: '#389fff' }).accent, '#389fff'); // alte Projekte: accent blieb gelb
  assert.deepEqual(withColor(black, 'sung', '#389fff'), { ...black, sung: '#389fff', accent: '#389fff' });
  assert.deepEqual(withColor(black, 'bg', '#102030').background, ['#102030', '#102030', '#102030']);
  assert.deepEqual(withColor(sea, 'sung', '#389fff').background, [sea.background[0], sea.background[1], '#389fff']);
});
test('Zeitaenderungen halten die Reihenfolge', () => {
  let w = mk([0, 1], [1, 2], [2, 3]);
  setWord(w, 1, 0.5, 2.5, 10);
  assert.deepEqual(w.map(x => [x.start, x.end]), [[0, 0.5], [0.5, 2.5], [2.5, 3]]);
  setWord(w, 1, -5, 50, 10);
  assert.ok(validWords(w, 3, 10));
  w = mk([0, 1], [1, 2], [2, 3], [3, 4]);
  shiftRange(w, 1, 3, 99, 10); assert.ok(validWords(w, 4, 10));
  shiftRange(w, 1, 3, -99, 10); assert.ok(validWords(w, 4, 10));
});
test('Einklopfen bleibt gueltig, auch weit daneben', () => {
  for (const t of [0, 0.5, 2.5, 7, 9.99]) {
    const w = mk([0, 1], [1, 2], [2, 3], [3, 4]);
    tapWord(w, 1, t, 10);
    assert.ok(validWords(w, 4, 10), JSON.stringify(w));
  }
});
test('Zeile steht vor ihrem Einsatz in der Mitte', () => {
  const l = [{ start: 6, end: 8 }, { start: 8.1, end: 9 }, { start: 20, end: 22 }];
  for (let i = 0; i < 3; i++) assert.ok(switchTime(l, i) < l[i].start);
  assert.ok(switchTime(l, 2) < 11);
});
test('Bloecke: hoechstens vier Zeilen, Pause trennt', () => {
  const l = [0, 2, 4, 6, 8, 20, 22].map(x => ({ start: x, end: x + 1.8 }));
  assert.deepEqual(buildPages(l).map(q => [q.from, q.to, q.rows, q.first, q.last]), [[0, 3, 3, true, false], [3, 5, 3, false, true], [5, 7, 2, true, true]]);
});
// Zeichnet ohne echte Grafik mit und merkt sich, welcher Text wie deutlich zu sehen ist.
function fakeCanvas() {
  const seen = new Map(), g = { addColorStop() {} };
  const ctx = new Proxy({ fillStyle: '', measureText: s => ({ width: s.length * 10 }), createLinearGradient: () => g, createRadialGradient: () => g,
    fillText(s) { const a = +(/,([\d.]+)\)$/.exec(this.fillStyle)?.[1] ?? 1); seen.set(s, Math.max(seen.get(s) || 0, a)); } },
  { get: (o, k) => k in o ? o[k] : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  return { ctx, seen };
}
test('Schneller Rap: jede Zeile ist lesbar da, bevor sie beginnt, und bleibt bis zum Ende', () => {
  const words = [], lineStarts = [];
  for (let i = 0; i < 22; i++) {
    lineStarts.push(words.length);
    for (let k = 0; k < 6; k++) words.push({ text: `z${i}w${k}`, start: 3 + i * 1.2 + k * 0.2, end: 3 + i * 1.2 + (k + 1) * 0.2, score: 1 });
  }
  for (const layout of ['page', 'duo', 'scroll']) {
    const draw = createRenderer(() => ({ width: 320, height: 180, getContext: () => fakeCanvas().ctx }));
    for (let i = 0; i < 22; i++) {
      const text = words.slice(i * 6, i * 6 + 6).map(w => w.text).join(' '), s = 3 + i * 1.2;
      for (const t of [i ? s - 0.25 : s - 0.05, s, s + 0.6, s + 1.15]) {
        const { ctx, seen } = fakeCanvas();
        draw(ctx, 1920, 1080, t, { words, lineStarts, duration: 60, title: '', design: { ...DEFAULT_DESIGN, layout } });
        assert.ok((seen.get(text) || 0) >= 0.5, `${layout} Zeile ${i} bei ${(t - s).toFixed(2)}: ${seen.get(text)}`);
      }
    }
  }
});
test('Zweitstimme steht gleichzeitig mit dem Hauptgesang im Bild', () => {
  const words = mk([5, 6], [6, 7]).map((w, i) => ({ ...w, text: `haupt${i}` }));
  const echo = mk([5.5, 6], [6, 6.5]).map((w, i) => ({ ...w, text: `echo${i}` }));
  for (const layout of ['page', 'duo', 'scroll']) for (const position of ['top', 'middle', 'bottom']) {
    const draw = createRenderer(() => ({ width: 320, height: 180, getContext: () => fakeCanvas().ctx }));
    const at = t => { const { ctx, seen } = fakeCanvas(); draw(ctx, 1920, 1080, t, { words, echo, echoStarts: [0], lineStarts: [0], duration: 60, title: '', design: { ...DEFAULT_DESIGN, layout, position } }); return seen; };
    assert.ok(at(6.2).get('haupt0 haupt1') > 0.5 && at(6.2).get('echo0 echo1') > 0.5, `${layout} ${position}`);
    assert.ok(!at(8).get('echo0 echo1'));
  }
});
test('Vorspann: Titel steht ab dem ersten Bild, der Text kommt rechtzeitig vor dem Einsatz', () => {
  const draw = createRenderer(() => ({ width: 320, height: 180, getContext: () => fakeCanvas().ctx }));
  for (const start of [0, 0.5, 2, 8, 20]) {
    const words = mk([start, start + 1]).map(w => ({ ...w, text: 'zeile' })), p = { words, lineStarts: [0], duration: 60, title: 'Titel', artist: 'Band', design: DEFAULT_DESIGN };
    const at = (t, q = p) => { const { ctx, seen } = fakeCanvas(); draw(ctx, 1920, 1080, t, q); return seen; };
    assert.equal(introOf(p), 4);
    for (const t of [-4, -2.1]) assert.ok(at(t).get('Titel') > 0.9 && at(t).get('Band') > 0.8 && !at(t).get('zeile'), `${start} ${t}`);
    assert.ok(at(start - 1.5).get('zeile') > 0.9 && !at(start - 1.5).get('Titel'), `${start}`);
    assert.equal(introOf({ ...p, intro: false }), 0);
  }
  assert.equal(introOf({ title: '' }), 0);
});
test('Jeder sichtbare Text hat eine englische Fassung', () => {
  const read = dir => readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? read(path.join(dir, f.name)) : [readFileSync(path.join(dir, f.name), 'utf8')]);
  const app = read('app').join('\n'), server = read('server').join('\n');
  const keys = [...app.matchAll(/\bt\('([^']+)'/g), ...app.matchAll(/\|\| '([^']+)'\)/g), ...server.matchAll(/message: '([^']+)'/g), ...server.matchAll(/throw new Error\('([^']+)'\)/g)].map(m => m[1]);
  assert.ok(keys.length > 80);
  assert.deepEqual([...new Set([...keys, ...TEMPLATES.map(x => x.name)])].filter(k => !(k in EN)), []);
});
test('Die Website nutzt denselben Renderer wie die App', () => {
  for (const f of ['design', 'renderer', 'timing']) assert.equal(readFileSync(`docs/tool/${f}.mjs`, 'utf8'), readFileSync(`shared/${f}.mjs`, 'utf8'), `cp shared/${f}.mjs docs/tool/`);
});
