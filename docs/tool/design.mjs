export const MOTIFS = ['plain', 'aurora', 'bokeh', 'stars', 'waves', 'rays', 'grid'];
export const LAYOUTS = ['page', 'duo', 'scroll'];
export const POSITIONS = ['top', 'middle', 'bottom'];
export const ALIGNS = ['left', 'center'];
export const EFFECTS = ['fill', 'word', 'box'];
export const FONTS = ['Avenir Next', 'Futura', 'Helvetica Neue', 'Georgia', 'Didot', 'Arial Rounded MT Bold', 'Marker Felt', 'American Typewriter', 'Impact'];

const base = {
  background: ['#000000', '#000000', '#000000'], sung: '#ffe14d', unsung: '#ffffff', accent: '#ffe14d',
  motif: 'plain', font: 'Avenir Next', energy: 0.5, uppercase: false, outline: false,
  layout: 'page', position: 'middle', align: 'center', effect: 'fill',
};
const make = (id, name, d) => ({ id, name, design: { ...base, ...d } });

export const TEMPLATES = [
  make('schwarz', 'Schwarz', {}),
  make('weiss', 'Weiß', { background: ['#ffffff', '#ffffff', '#ffffff'], unsung: '#1a1a1a', sung: '#f0323c', accent: '#f0323c', font: 'Helvetica Neue' }),
  make('klassik', 'Klassik', { background: ['#0a1fb8', '#0a1fb8', '#0a1fb8'], sung: '#ffd400', accent: '#ffd400', font: 'Arial Rounded MT Bold', outline: true, position: 'bottom', layout: 'duo' }),
  make('plakat', 'Plakat', { background: ['#ff4a1c', '#ff4a1c', '#ff4a1c'], unsung: '#3d0d00', sung: '#ffffff', accent: '#ffffff', font: 'Impact', uppercase: true, align: 'left', effect: 'word' }),
  make('marker', 'Marker', { background: ['#111111', '#111111', '#111111'], unsung: '#9a9a9a', sung: '#c6ff3d', accent: '#c6ff3d', font: 'Helvetica Neue', effect: 'box', align: 'left' }),
  make('kino', 'Kino', { font: 'Georgia', unsung: '#8f8f8f', sung: '#ffffff', accent: '#ffffff', position: 'bottom', layout: 'duo' }),
  make('synthwave', 'Synthwave', { background: ['#16062e', '#4a0f5c', '#ff5a36'], sung: '#4df3e0', accent: '#ff4fb8', motif: 'grid', font: 'Futura', uppercase: true, energy: 0.6 }),
  make('nacht', 'Nacht', { background: ['#02040f', '#0a1a3a', '#2b5fc4'], sung: '#8fd0ff', accent: '#8fd0ff', motif: 'stars', energy: 0.4 }),
  make('meer', 'Meer', { background: ['#04141c', '#0a3a42', '#ff5a36'], sung: '#ffe14d', accent: '#ff9466', motif: 'waves' }),
  make('greenscreen', 'Greenscreen', { background: ['#00b140', '#00b140', '#00b140'], unsung: '#ffffff', sung: '#ffe14d', accent: '#ffe14d', outline: true, font: 'Arial Rounded MT Bold' }),
];
export const DEFAULT_DESIGN = TEMPLATES[0].design;

const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export const luminance = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
  .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const flat = d => d.background.every(x => x === d.background[0]);
// Bei einfarbigem Hintergrund haben die Effekte immer die Gesungen-Farbe, auch in aelteren Projekten mit anderem accent.
export const effectColors = d => flat(d) && d.accent !== d.sung ? { ...d, accent: d.sung } : d;
// Selbst gewaehlte Farbe ('bg', 'sung' oder 'unsung'): Die Effekte wechseln nur die Farbe, ihr Aussehen bleibt.
export function withColor(d, key, v) {
  const [a, b, c] = d.background;
  if (key === 'bg') return { ...d, background: flat(d) ? [v, v, v] : [v, b, c] };
  if (key === 'sung') return { ...d, sung: v, accent: v, background: flat(d) ? d.background : [a, b, v] };
  return { ...d, [key]: v };
}

export function cleanDesign(d, old = DEFAULT_DESIGN) {
  d = d && typeof d === 'object' ? d : {};
  const from = { ...base, ...old };
  const one = (key, list) => list.includes(d[key]) ? d[key] : from[key];
  const color = key => hex(d[key]) ? d[key] : from[key];
  const flag = key => typeof d[key] === 'boolean' ? d[key] : from[key];
  return {
    background: Array.isArray(d.background) && d.background.length === 3 && d.background.every(hex) ? d.background : from.background,
    sung: color('sung'), unsung: color('unsung'), accent: color('accent'),
    motif: one('motif', MOTIFS), font: one('font', FONTS),
    energy: Number.isFinite(d.energy) ? Math.min(1, Math.max(0, d.energy)) : from.energy,
    uppercase: flag('uppercase'), outline: flag('outline'),
    layout: one('layout', LAYOUTS), position: one('position', POSITIONS), align: one('align', ALIGNS), effect: one('effect', EFFECTS),
  };
}
