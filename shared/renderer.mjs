// Zeichnet ein Einzelbild. Laeuft identisch im Browser (Vorschau) und in Node
// (Video) und haengt nur von t und dem Projekt ab.
import { effectColors, luminance } from './design.mjs';
import { buildLines, introOf } from './timing.mjs';

const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const rgba = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${clamp(a).toFixed(3)})`;

function levelAt(levels, t) {
  if (!levels?.length) return 0;
  const x = clamp(t * 20, 0, levels.length - 1), i = Math.floor(x);
  let sum = 0;
  for (let k = -1; k <= 2; k++) sum += levels[clamp(i + k, 0, levels.length - 1)];
  return sum / 4;
}

function blob(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const MOTIF = {
  plain() {},
  aurora() {},
  bokeh(ctx, w, h, t, d, lv) {
    const speed = 0.01 + d.energy * 0.03;
    for (let i = 0; i < 26; i++) {
      const r = h * (0.02 + rnd(i) * 0.07) * (1 + lv * 0.25 * d.energy);
      const y = h * (1.15 - ((rnd(i + 50) + t * speed * (0.5 + rnd(i + 9))) % 1.3));
      const x = w * rnd(i + 99) + Math.sin(t * 0.4 + i) * w * 0.02;
      ctx.fillStyle = rgba(i % 3 ? d.accent : d.sung, 0.05 + rnd(i + 7) * 0.12);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  },
  stars(ctx, w, h, t, d, lv) {
    const speed = 0.02 + d.energy * 0.12;
    for (let i = 0; i < 170; i++) {
      const z = 1 - ((rnd(i) + t * speed) % 1);
      const x = w / 2 + (rnd(i + 200) - 0.5) * w / (z + 0.08);
      const y = h / 2 + (rnd(i + 400) - 0.5) * h / (z + 0.08);
      if (x < 0 || x > w || y < 0 || y > h) continue;
      ctx.fillStyle = rgba(i % 5 ? '#ffffff' : d.accent, (1 - z) * (0.6 + lv * 0.4));
      ctx.beginPath(); ctx.arc(x, y, h * 0.0035 * (1.3 - z), 0, 7); ctx.fill();
    }
  },
  waves(ctx, w, h, t, d, lv) {
    for (let k = 0; k < 4; k++) {
      const base = h * (0.72 + k * 0.075), amp = h * (0.015 + 0.05 * d.energy * lv + 0.012 * k);
      ctx.fillStyle = rgba(k % 2 ? d.accent : d.background[2], 0.2);
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        ctx.lineTo(u * w, base + Math.sin(u * 7 + t * (0.5 + k * 0.17) + k * 2) * amp + Math.sin(u * 13 - t * 0.6 + k) * amp * 0.4);
      }
      ctx.lineTo(w, h); ctx.fill();
    }
  },
  rays(ctx, w, h, t, d, lv) {
    const n = 14, R = w * 0.9;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + t * (0.02 + d.energy * 0.07);
      ctx.fillStyle = rgba(i % 2 ? d.accent : d.background[2], 0.09 + lv * 0.1 * d.energy);
      ctx.beginPath(); ctx.moveTo(w / 2, h * 1.05);
      ctx.lineTo(w / 2 + Math.cos(a) * R, h * 1.05 + Math.sin(a) * R);
      ctx.lineTo(w / 2 + Math.cos(a + 0.2) * R, h * 1.05 + Math.sin(a + 0.2) * R);
      ctx.fill();
    }
  },
  grid(ctx, w, h, t, d, lv) {
    const hz = h * 0.66, R = h * (0.3 + lv * 0.015);
    // Sonne mit Streifen, die hinter dem Horizont versinkt
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, hz); ctx.clip();
    blob(ctx, w / 2, hz - R * 0.35, R * 2.1, d.background[2], 0.45);
    const sun = ctx.createLinearGradient(0, hz - R * 1.35, 0, hz);
    sun.addColorStop(0, d.sung); sun.addColorStop(0.75, d.accent);
    ctx.fillStyle = sun;
    ctx.beginPath();
    for (let y = -R, i = 0; y < R; i++) {
      const step = R * 0.16, cut = Math.max(0, i - 4) * R * 0.014;
      ctx.rect(w / 2 - R, hz - R * 0.35 + y, R * 2, step - cut);
      y += step;
    }
    ctx.clip();
    ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.arc(w / 2, hz - R * 0.35, R, 0, 7); ctx.fill();
    ctx.restore();
    ctx.lineWidth = h * 0.002;
    ctx.strokeStyle = rgba(d.accent, 0.35 + lv * 0.35);
    ctx.beginPath();
    for (let i = -14; i <= 14; i++) { ctx.moveTo(w / 2 + i * w * 0.035, hz); ctx.lineTo(w / 2 + i * w * 0.2, h); }
    const shift = (t * (0.3 + d.energy * 0.9)) % 1;
    for (let i = 0; i < 12; i++) {
      const y = hz + (h - hz) * ((i + shift) / 12) ** 2.2;
      ctx.moveTo(0, y); ctx.lineTo(w, y);
    }
    ctx.stroke();
  },
};

function background(ctx, w, h, t, d, lv, soft) {
  if (d.motif === 'plain') { ctx.fillStyle = d.background[0]; ctx.fillRect(0, 0, w, h); return; }
  d = effectColors(d);
  // Weiche Verlaeufe klein rechnen und hochskalieren: gleiches Bild, viel schneller.
  const s = soft.getContext('2d'), sw = soft.width, sh = soft.height;
  const g = s.createLinearGradient(0, 0, sw * 0.4, sh);
  g.addColorStop(0, d.background[0]); g.addColorStop(1, d.background[1]);
  s.fillStyle = g; s.fillRect(0, 0, sw, sh);
  const sp = 0.05 + d.energy * 0.2;
  const strength = d.motif === 'aurora' ? 0.75 : 0.35;
  for (let i = 0; i < 4; i++) {
    blob(s, sw * (0.5 + 0.45 * Math.sin(t * sp * (0.7 + i * 0.2) + i * 1.9)),
      sh * (0.5 + 0.45 * Math.cos(t * sp * (0.9 - i * 0.13) + i * 2.7)),
      sw * (0.3 + 0.05 * i + lv * 0.08 * d.energy),
      [d.background[2], d.background[1], d.accent, d.background[2]][i], strength * (i === 2 ? 0.4 : 1));
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(soft, 0, 0, w, h);
  MOTIF[d.motif](ctx, w, h, t, d, lv);
  // Hinter dem Text abdunkeln, damit er immer lesbar bleibt; die Raender duerfen leuchten
  const v = ctx.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, 'rgba(0,0,0,0.12)'); v.addColorStop(0.3, 'rgba(0,0,0,0.36)');
  v.addColorStop(0.72, 'rgba(0,0,0,0.34)'); v.addColorStop(1, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

const fontOf = (d, px) => `${d.font === "Impact" ? "normal" : "bold"} ${px.toFixed(1)}px "${d.font}", "Helvetica Neue", Arial, sans-serif`;
const show = (d, s) => d.uppercase ? s.toLocaleUpperCase('de') : s;

function fit(ctx, d, text, px, max) {
  ctx.font = fontOf(d, px);
  const width = ctx.measureText(text).width;
  if (width > max) { px *= max / width; ctx.font = fontOf(d, px); }
  return px;
}

const MARGIN = 0.1; // Rand links und rechts, dort laeuft auch der Einsatz-Cursor

function drawLine(ctx, w, y, line, words, t, d, size, alpha) {
  const list = words.slice(line.from, line.to);
  const texts = list.map(x => show(d, x.text));
  const full = texts.join(' ');
  const px = fit(ctx, d, full, size, w * (1 - 2 * MARGIN));
  const width = ctx.measureText(full).width, left = d.align === 'left' ? w * MARGIN : (w - width) / 2;
  const base = color => {
    if (d.outline) {
      ctx.lineJoin = 'round'; ctx.lineWidth = px * 0.16;
      ctx.strokeStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
      ctx.strokeText(full, left, y);
    } else if (d.motif !== 'plain') {
      ctx.fillStyle = `rgba(0,0,0,${(alpha * 0.4).toFixed(3)})`;
      ctx.fillText(full, left, y + px * 0.045);
    }
    ctx.fillStyle = color;
    ctx.fillText(full, left, y);
  };
  base(rgba(d.unsung, alpha));
  if (t < line.start) return { left, px };

  // Fortschritt: Kanten des aktuellen Wortes und Position darin
  let x0 = width, x1 = width, part = 1, prefix = '';
  for (let i = 0; i < list.length; i++) {
    if (t < list[i].end || (i + 1 < list.length && t < list[i + 1].start)) {
      x0 = ctx.measureText(prefix).width;
      x1 = ctx.measureText(prefix + texts[i]).width;
      part = clamp((t - list[i].start) / (list[i].end - list[i].start));
      break;
    }
    prefix += texts[i] + ' ';
  }
  const active = x0 < width;
  if (d.effect === 'box' && active) {
    const pad = px * 0.14;
    ctx.fillStyle = rgba(d.sung, alpha);
    ctx.beginPath(); ctx.roundRect(left + x0 - pad, y - px * 0.6, x1 - x0 + pad * 2, px * 1.2, px * 0.16); ctx.fill();
  }
  const paint = (from, to, color) => {
    if (to <= from) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(left + from, y - px * 1.2, to - from, px * 2.4); ctx.clip();
    ctx.fillStyle = color;
    ctx.fillText(full, left, y); ctx.fillText(full, left, y);
    ctx.restore();
  };
  if (d.effect === 'box') {
    paint(-px, active ? x0 : width + px, rgba(d.sung, alpha));
    if (active) paint(x0 - px * 0.05, x1 + px * 0.05, luminance(d.sung) > 0.35 ? `rgba(0,0,0,${alpha.toFixed(3)})` : `rgba(255,255,255,${alpha.toFixed(3)})`);
  } else {
    const to = d.effect === 'word' ? x1 : x0 + (x1 - x0) * part;
    paint(-px, active ? to : width + px, rgba(d.sung, alpha));
  }
  return { left, px };
}

const LEAD = 0.25; // so lange vor dem ersten Wort steht eine Zeile spaetestens fertig da
const PAUSE = 3, LONG_PAUSE = 6; // Sekunden: ab wann Einsatz-Cursor bzw. drei Punkte kommen

// Ende der Zeile davor; vor der ersten Zeile der Anfang des Videos (lines.intro: Laenge des Vorspanns)
const endBefore = (lines, i) => i ? lines[i - 1].end : -(lines.intro || 0);

// Ab wann gehoert der Bildschirm Zeile i?
export function switchTime(lines, i) {
  const start = lines[i].start;
  if (i === 0) return start - (start >= 10 ? 7 : Math.min(3.2, (start - endBefore(lines, 0)) * 0.5));
  const prevEnd = lines[i - 1].end;
  if (start - prevEnd > PAUSE) return Math.min(prevEnd + 0.8, start - 0.6);
  // Bei schnellem Text schon wechseln, waehrend das letzte Wort noch laeuft
  return Math.max(Math.min(prevEnd, start - LEAD), start - 0.6);
}

// Abschnitte zwischen Pausen, darin Bloecke mit hoechstens vier Zeilen.
export function buildPages(lines, max = 4) {
  const pages = [];
  let from = 0;
  for (let i = 1; i <= lines.length; i++) {
    if (i < lines.length && lines[i].start - lines[i - 1].end <= PAUSE) continue;
    const n = i - from, parts = Math.ceil(n / max), rows = Math.ceil(n / parts);
    for (let k = 0; k < parts; k++) {
      pages.push({ from: from + Math.round(n * k / parts), to: from + Math.round(n * (k + 1) / parts), rows, first: k === 0, last: k === parts - 1 });
    }
    from = i;
  }
  return pages;
}

// Einsatzhilfe vor einer Zeile: Cursor wandert auf das erste Wort zu, bei langen Pausen zaehlen Punkte mit.
function cue(ctx, w, h, t, d, lines, i, y, box, alpha, dotsY) {
  const start = lines[i].start, before = endBefore(lines, i), gap = start - before, left = start - t;
  if (left <= -0.15 || gap < PAUSE) return;
  if (left < 3) {
    // Gleichmaessiges Tempo, damit man den Einsatz kommen sieht; am Wort angekommen blendet er kurz aus
    const end = box.left - box.px * 0.12, room = Math.min(h * 0.18, end - w * 0.02);
    const x = end - room * Math.max(0, left) / 3, a = alpha * clamp((3 - left) * 3) * clamp(1 + left / 0.15);
    const bar = (width, color) => { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); };
    // So hoch wie die Grossbuchstaben; die Schrift ist von drawLine noch eingestellt, die runden Enden zaehlen mit
    const thick = Math.max(3, h * 0.01), m = ctx.measureText('H');
    const top = y - m.actualBoundingBoxAscent + thick / 2, bottom = y + m.actualBoundingBoxDescent - thick / 2;
    ctx.lineCap = 'round';
    if (d.outline) bar(thick * 2, `rgba(0,0,0,${a.toFixed(3)})`);
    bar(thick, rgba(d.sung, a));
  }
  if (gap >= LONG_PAUSE && left > 0) {
    const from = switchTime(lines, i), done = clamp((t - from) / (start - from)) * 3;
    const r = h * 0.016, cy = dotsY;
    for (let k = 0; k < 3; k++) {
      const x = d.align === 'left' ? w * MARGIN + r + k * h * 0.065 : w / 2 + (k - 1) * h * 0.065, f = ease(done - k);
      ctx.fillStyle = rgba(d.unsung, alpha * 0.3);
      ctx.beginPath(); ctx.arc(x, cy, r, 0, 7); ctx.fill();
      if (f > 0) { ctx.fillStyle = rgba(d.sung, alpha * f); ctx.beginPath(); ctx.arc(x, cy, r * (1 + 0.3 * f), 0, 7); ctx.fill(); }
    }
  }
}

// Zweitstimme: eigene kleinere Zeile an festem Platz, laeuft unabhaengig vom Hauptgesang.
const ECHO_Y = {
  page: { top: 0.83, middle: 0.88, bottom: 0.2 },
  duo: { top: 0.53, middle: 0.76, bottom: 0.48 },
  scroll: { top: 0.82, middle: 0.92, bottom: 0.2 },
};
function drawEcho(ctx, w, h, t, p) {
  if (!p.echo?.length) return;
  const lines = buildLines(p.echo, p.echoStarts), d = p.design;
  const from = i => Math.max(lines[i].start - 1.2, i ? Math.min(lines[i - 1].end + 0.1, lines[i].start - 0.1) : 0);
  for (let i = 0; i < lines.length; i++) {
    const to = Math.min(lines[i].end + 0.6, i + 1 < lines.length ? from(i + 1) : Infinity);
    if (t < from(i) || t >= to) continue;
    const a = Math.min(ease((t - from(i)) / 0.12), ease((to - t) / 0.12));
    if (a > 0.02) drawLine(ctx, w, h * ECHO_Y[d.layout][d.position], lines[i], p.echo, t, d, h * 0.06, a);
  }
}

export function createRenderer(makeCanvas) {
  const soft = makeCanvas(320, 180);
  draw.background = (ctx, w, h, t, d, lv = 0.4) => background(ctx, w, h, t, d, lv, soft);
  return draw;
  function draw(ctx, w, h, t, p) {
    const d = p.design, lv = levelAt(p.levels, t), intro = introOf(p);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    background(ctx, w, h, t + intro, d, lv, soft);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';

    const lines = Object.assign(buildLines(p.words, p.lineStarts), { intro });
    let cur = -1;
    while (cur + 1 < lines.length && t >= switchTime(lines, cur + 1)) cur++;
    const into = cur < 0 ? 0 : ease((t - switchTime(lines, cur)) / LEAD);
    const last = lines[lines.length - 1];
    const visible = cur < 0 ? 0 : (cur === 0 ? into : 1) * (1 - ease((t - last.end - 1.2) / 0.8));

    if (visible > 0.01) {
      // Obere Kante eines Textblocks mit n Zeilen, je nach Position
      const topOf = (n, gap) => d.position === 'top' ? h * 0.2 : d.position === 'bottom' ? h * 0.88 - (n - 1) * gap : h * 0.5 - (n - 1) * gap / 2;
      const mark = (i, y, box, a, dotsY) => { if (i === cur) cue(ctx, w, h, t, d, lines, i, y, box, a, dotsY); };
      if (d.layout === 'scroll') {
        const pos = cur - 1 + into, size = h * 0.09, gap = h * 0.17;
        const cy = d.position === 'top' ? h * 0.28 : d.position === 'bottom' ? h * 0.7 : h * 0.46;
        const pause = lines[cur].start - endBefore(lines, cur) >= LONG_PAUSE && t < lines[cur].start;
        for (let k = Math.max(0, cur - 2); k <= Math.min(lines.length - 1, cur + 2); k++) {
          if (pause && k < cur) continue; // Platz fuer die drei Punkte
          const dist = k - pos, ad = Math.abs(dist), y = cy + dist * gap;
          const a = visible * clamp(ad < 0.02 ? 1 : dist < 0 ? 1 - ad * 0.45 : 1.15 - ad * 0.45);
          if (a < 0.02 || y > h * 0.97 || y < h * 0.03) continue;
          mark(k, y, drawLine(ctx, w, y, lines[k], p.words, t, d, size * (1 - 0.3 * clamp(ad)), a), a, cy - gap * 0.8);
        }
      } else if (d.layout === 'duo') {
        // Oben und unten im Wechsel: Waehrend eine Zeile gesungen wird, steht die naechste schon da.
        const gap = h * 0.16, top = topOf(2, gap), at = switchTime(lines, cur);
        for (const k of [cur - 1, cur, cur + 1]) {
          if (k < 0 || k >= lines.length) continue;
          const y = top + (k % 2) * gap;
          // Die alte Zeile bleibt, bis ihr letztes Wort gesungen ist
          const gone = k === cur - 1 ? Math.max(at, Math.min(lines[k].end, lines[cur].start + 0.3)) : cur ? Math.max(at, Math.min(lines[cur - 1].end, lines[cur].start + 0.3)) : at;
          let a = visible;
          if (k === cur - 1) a *= 1 - ease((t - gone) / 0.12);
          if (k === cur + 1) a *= 0.72 * ease((t - gone - 0.12) / 0.15);
          if (k === cur) a *= cur ? 0.72 + 0.28 * into : 1;
          if (a > 0.02) mark(k, y, drawLine(ctx, w, y, lines[k], p.words, t, d, h * 0.095, a), a, top - h * 0.125);
        }
      } else {
        // Block: Gesungene Zeilen machen schon dem naechsten Block Platz, waehrend
        // die letzte Zeile noch laeuft. So steht der Text bei schnellem Rap immer rechtzeitig da.
        const pages = buildPages(lines), n = pages.findIndex(q => cur < q.to), page = pages[n], next = pages[n + 1], prev = pages[n - 1];
        const gap = h * 0.155, top = topOf(page.rows, gap);
        const row = (k, slot, a, y0 = top) => {
          if (a < 0.02) return;
          const y = y0 + slot * gap;
          mark(k, y, drawLine(ctx, w, y, lines[k], p.words, t, d, h * 0.085, a), a, y0 - h * 0.125);
        };
        const lastLine = lines[page.to - 1], ahead = next && !next.first && page.to - page.from > 1;
        const turn = ahead ? switchTime(lines, page.to - 1) + LEAD : Infinity; // ab hier wird vorgeblaettert
        const flip = (t - Math.max(turn, page.to - 2 >= page.from ? Math.min(lines[page.to - 2].end, lastLine.start + 0.3) : turn)) / 0.12;
        const since = t - switchTime(lines, page.from);
        const enter = n ? page.first ? ease(since / LEAD) : 1 : 1;
        for (let slot = 0; slot < page.rows; slot++) {
          const k = page.from + slot, isLast = k === page.to - 1;
          if (k < page.to) {
            const wasAhead = prev && !page.first && slot < prev.to - prev.from - 1; // stand schon da
            const appear = page.first ? enter : wasAhead ? 1 : ease((t - Math.max(switchTime(lines, page.from), Math.min(prev.to ? lines[prev.to - 1].end : 0, lines[page.from].start + 0.3)) - 0.12) / 0.12);
            const dim = k > cur ? 0.75 : k === cur && slot === 0 && !page.first ? 0.75 + 0.25 * into : 1;
            row(k, slot, visible * appear * dim * (isLast || !ahead ? 1 : 1 - ease(flip)));
          }
          // Vorschau auf den naechsten Block in den schon gesungenen Zeilen
          if (ahead && !isLast && slot < page.to - page.from - 1 && next.from + slot < next.to) row(next.from + slot, slot, visible * 0.75 * ease(flip - 1));
        }
        // Letzte Zeile des alten Blocks zu Ende singen lassen
        if (prev) {
          const end = Math.max(switchTime(lines, page.from), Math.min(lines[prev.to - 1].end, lines[page.from].start + 0.3));
          const a = visible * (1 - ease((t - end) / 0.12));
          if (!page.first) row(prev.to - 1, prev.to - 1 - prev.from, a);
          else if (since < LEAD) for (let k = prev.from; k < prev.to; k++) row(k, k - prev.from, visible * (1 - ease(since / 0.12)), topOf(prev.rows, gap));
        }
      }
    }
    drawEcho(ctx, w, h, t, p);
    const first = lines[0].start;
    if (p.title && (intro || first >= 3) && cur <= 0) {
      // Mit Vorspann steht der Titel ab dem ersten Bild da, das ist dann auch das Vorschaubild der Datei
      const a = (1 - (cur < 0 ? 0 : into)) * (intro ? 1 : ease(t / 0.6));
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(d.sung, a);
      fit(ctx, d, show(d, p.title), h * 0.13, w * 0.86);
      ctx.fillText(show(d, p.title), w / 2, h * (p.artist ? 0.45 : 0.5));
      if (p.artist) {
        ctx.fillStyle = rgba(d.unsung, a * 0.85);
        fit(ctx, d, show(d, p.artist), h * 0.055, w * 0.8);
        ctx.fillText(show(d, p.artist), w / 2, h * 0.58);
      }
    }
    const out = ease((t - p.duration + 1.2) / 1.2);
    if (out > 0) { ctx.fillStyle = `rgba(0,0,0,${out.toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
  }
}
