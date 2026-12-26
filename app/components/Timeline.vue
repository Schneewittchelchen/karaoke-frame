<script setup lang="ts">
const props = defineProps<{ words: any[]; echo: any[]; echoRange?: any; lineStarts: number[]; peaks: Float32Array; duration: number; time: () => number; playing: boolean; selected: number; tint: string }>()
const emit = defineEmits<{ seek: [t: number]; select: [i: number]; grab: []; edit: [i: number, start: number, end: number] }>()
const el = ref<HTMLCanvasElement>()
const PX = 110, H = props.echo.length ? 158 : 132, TOP = 74
let raf = 0, drag: any = null, seen = ''

let version = 0
watch(() => [props.words, props.echo, props.echoRange, props.lineStarts], () => { version++ }, { deep: true })
function draw() {
  raf = requestAnimationFrame(draw)
  const c = el.value
  if (!c) return
  const w = c.clientWidth, dpr = devicePixelRatio || 1
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = H * dpr }
  const x = c.getContext('2d')!, now = props.time(), t0 = now - w / 2 / PX, key = `${now}|${w}|${dpr}|${props.selected}|${props.tint}|${props.peaks.length}|${version}`
  if (key === seen) return
  seen = key
  const X = (t: number) => (t - t0) * PX
  x.setTransform(dpr, 0, 0, dpr, 0, 0)
  x.clearRect(0, 0, w, H)
  x.fillStyle = props.tint
  x.globalAlpha = 0.75
  for (let px = 0; px < w; px += 2) {
    const v = props.peaks[Math.floor((t0 + px / PX) * 100)] || 0
    x.fillRect(px, 38 - v * 30, 1.5, Math.max(1, v * 60))
  }
  x.globalAlpha = 1
  x.font = '500 13px "Onest Variable", system-ui'
  x.textBaseline = 'middle'
  const starts = new Set(props.lineStarts)
  props.words.forEach((wd, i) => {
    const a = X(wd.start), b = X(wd.end)
    if (b < 0 || a > w) return
    const active = i === props.selected
    x.fillStyle = active ? props.tint : wd.score < 0.4 ? col.warning : col.block
    x.beginPath(); x.roundRect(a + 1, TOP, Math.max(3, b - a - 2), 40, 8); x.fill()
    if (starts.has(i)) { x.fillStyle = col.text; x.fillRect(a, TOP - 8, 2, 54) }
    x.save()
    x.beginPath(); x.rect(a, TOP, b - a - 4, 40); x.clip()
    x.fillStyle = active || wd.score < 0.4 ? col.dark : col.text
    x.fillText(wd.text, a + 7, TOP + 21)
    x.restore()
  })
  // Zweitstimme: eigene Reihe darunter
  props.echo.forEach((wd, i) => {
    const a = X(wd.start), b = X(wd.end), on = props.echoRange && i >= props.echoRange.from && i < props.echoRange.to
    if (b < 0 || a > w) return
    x.fillStyle = on ? props.tint : wd.score < 0.4 ? col.warning : col.block
    x.beginPath(); x.roundRect(a + 1, TOP + 46, Math.max(3, b - a - 2), 26, 6); x.fill()
    x.save()
    x.beginPath(); x.rect(a, TOP + 46, b - a - 4, 26); x.clip()
    x.fillStyle = on || wd.score < 0.4 ? col.dark : col.text
    x.fillText(wd.text, a + 6, TOP + 60)
    x.restore()
  })
  x.fillStyle = col.secondary
  x.fillRect(w / 2 - 1, 0, 2, H)
}
const col = { warning: '', block: '', text: '', dark: '', secondary: '' }
const at = (e: PointerEvent) => { const r = el.value!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: props.time() + (e.clientX - r.left - r.width / 2) / PX } }
function hit(p: { x: number; y: number; t: number }) {
  if (p.y < TOP - 4 || p.y > TOP + 44) return null
  const i = props.words.findIndex(w => p.t >= w.start - 0.03 && p.t <= w.end + 0.03 && p.t < w.end + 0.03)
  if (i < 0) return null
  // An der Grenze zweier Woerter gewinnt das naehere
  const j = props.words[i + 1] && p.t > props.words[i + 1].start ? i + 1 : i
  const w = props.words[j], edge = Math.min(0.07, (w.end - w.start) / 4)
  return { i: j, mode: p.t < w.start + edge ? 'start' : p.t > w.end - edge ? 'end' : 'move' }
}
function down(e: PointerEvent) {
  if (props.playing) { emit('seek', at(e).t); return }
  const p = at(e), h = hit(p)
  el.value!.setPointerCapture(e.pointerId)
  drag = h ? { ...h, x: e.clientX, start: props.words[h.i].start, end: props.words[h.i].end } : { mode: 'scrub', x: e.clientX, t: props.time() }
  if (h) emit('select', h.i)
}
function move(e: PointerEvent) {
  if (!drag) {
    const h = props.playing ? null : hit(at(e))
    el.value!.style.cursor = !h ? 'grab' : h.mode === 'move' ? 'move' : 'ew-resize'
    return
  }
  const d = (e.clientX - drag.x) / PX
  if (drag.mode === 'scrub') return emit('seek', drag.t - d)
  if (!drag.moved) { if (Math.abs(e.clientX - drag.x) < 3) return; drag.moved = true; emit('grab') }
  emit('edit', drag.i, drag.start + (drag.mode === 'end' ? 0 : d), drag.end + (drag.mode === 'start' ? 0 : d))
}
onMounted(() => {
  document.fonts.ready.then(() => { version++ })
  Object.assign(col, { warning: '#ff9f43', block: 'rgba(255,255,255,0.14)', text: '#fff', dark: '#141414', secondary: '#fff' })
  draw()
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <canvas ref="el" class="block w-full touch-none" :style="{ height: H + 'px' }" :aria-label="t('Zeitleiste mit Wörtern')"
    @pointerdown="down" @pointermove="move" @pointerup="drag = null" @pointercancel="drag = null"
    @wheel.prevent="emit('seek', time() + ($event.deltaX || $event.deltaY) / PX)" />
</template>
