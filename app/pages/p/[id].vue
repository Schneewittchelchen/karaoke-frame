<script setup lang="ts">
import { createRenderer } from '../../../shared/renderer.mjs'
import { buildLines, introOf, setWord, shiftRange, tapWord } from '../../../shared/timing.mjs'
import { MOTIFS, FONTS, LAYOUTS, POSITIONS, ALIGNS, EFFECTS, TEMPLATES, DEFAULT_DESIGN, contrast, cleanDesign, withColor } from '../../../shared/design.mjs'

const id = useRoute().params.id as string
const p = ref<any>(null), job = ref<any>(null), error = ref(''), saving = ref('')
const player = usePlayer()
const { playing, loaded, peaks } = player
const screen = ref<HTMLCanvasElement>(), glow = ref<HTMLCanvasElement>(), tab = ref('look'), word = ref(0), now = ref(0)
const again = ref<HTMLDialogElement>(), tap = ref<number | null>(null), history = ref<string[]>([])
const MOTIF_NAMES: any = { plain: 'Einfarbig', aurora: 'Schleier', bokeh: 'Kreise', stars: 'Sterne', waves: 'Wellen', rays: 'Strahlen', grid: 'Gitter' }
const GROUPS: any = [
  ['Textanzeige', 'layout', LAYOUTS, ['Block', 'Wechsel', 'Rollend']],
  ['Position', 'position', POSITIONS, ['Oben', 'Mitte', 'Unten']],
  ['Ausrichtung', 'align', ALIGNS, ['Links', 'Zentriert']],
  ['Einfärben', 'effect', EFFECTS, ['Fließend', 'Wortweise', 'Kasten']],
]
const activeTemplate = computed(() => TEMPLATES.find((x: any) => JSON.stringify(x.design) === JSON.stringify(cleanDesign(p.value?.design)))?.id)
const STEPS = [['separate', 'Gesang trennen'], ['listen', 'Gesang verstehen'], ['align', 'Wörter einpassen']]
const HINTS: any = { queued: 'Wartet, bis der vorherige Song fertig ist.', separate: 'Gesang und Instrumental werden getrennt.', listen: 'Ein zweites Modell hört mit und merkt sich, wann was gesungen wird.', align: 'Jedes Wort bekommt seinen Zeitpunkt.' }
const stepAt = computed(() => STEPS.findIndex(s => s[0] === job.value?.step))
const lines = computed(() => p.value?.words ? buildLines(p.value.words, p.value.lineStarts) : [])
const current = computed(() => { let i = 0; lines.value.forEach((l: any, k: number) => { if (l.start <= now.value + 0.05) i = k }); return i })
const echoes = computed(() => p.value?.echo?.length ? buildLines(p.value.echo, p.value.echoStarts) : [])
const selEcho = ref(-1) // ausgewaehlte Zweitstimme; -1: es gilt das Wort im Hauptgesang
const selected = computed({ get: () => word.value, set: (i) => { word.value = i; selEcho.value = -1 } })
// Zweitstimmen stehen in der Liste unter der Hauptzeile, bei der sie einsetzen
const echoesOf = (i: number) => echoes.value.map((e: any, k: number) => ({ ...e, k })).filter((e: any) => (i === 0 || e.start >= lines.value[i].start) && (i + 1 >= lines.value.length || e.start < lines.value[i + 1].start))
const selLine = computed(() => lines.value.findIndex((l: any) => selected.value >= l.from && selected.value < l.to))
const doubtful = computed(() => [...p.value.words, ...(p.value.echo || [])].filter((w: any) => w.score < 0.4).length)
const rendering = computed(() => job.value && (job.value.step === 'render' || job.value.step === 'queued') && p.value?.status === 'ready')
const stale = computed(() => p.value?.video && p.value.video.rev !== p.value.rev)
const tint = computed(() => p.value?.design?.sung || DEFAULT_DESIGN.sung)
const room = computed(() => ({ '--color-primary': tint.value, '--color-primary-content': contrast(tint.value, '#141414') > 4.5 ? '#141414' : '#ffffff' }))
const intro = computed(() => p.value ? introOf(p.value) : 0)
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
const lineText = (l: any, words = p.value.words) => words.slice(l.from, l.to).map((w: any) => w.text).join(' ')

let dirty = true, poll: any, raf = 0, timer: any, gone = false
async function refresh() {
  try {
    const d = await $fetch<any>(`/api/projects/${id}`)
    job.value = d.job
    if (!p.value || p.value.status !== 'ready') {
      p.value = d
      if (d.design) d.design = cleanDesign(d.design)
      if (d.status === 'ready') start()
    } else { p.value.video = d.video; p.value.renderError = d.renderError }
    if (error.value === 'Der Server antwortet nicht.') error.value = ''
  } catch (e: any) { error.value = e.statusCode === 404 ? 'Projekt nicht gefunden.' : 'Der Server antwortet nicht.' }
  if (!gone && (job.value || error.value === 'Der Server antwortet nicht.')) poll = setTimeout(refresh, 700)
}
async function start() {
  await nextTick()
  const c = screen.value!, x = c.getContext('2d')!
  const paint = createRenderer((w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h }))
  // Nur zeichnen, wenn sich etwas geaendert hat: Pausiert kostet die Seite so gut wie nichts
  let last = -1, tick = 0
  dirty = true
  watch(() => [p.value.design, p.value.words, p.value.echo, p.value.lineStarts, p.value.title, p.value.artist, p.value.intro], () => { dirty = true }, { deep: true })
  document.fonts.ready.then(() => { dirty = true })
  watch(intro, v => player.setLead(v), { immediate: true })
  const loop = () => {
    raf = requestAnimationFrame(loop)
    const t = player.time()
    if (t === last && !dirty) return
    const jump = dirty || Math.abs(t - last) > 0.2
    last = t
    dirty = false
    now.value = t
    paint(x, c.width, c.height, t, p.value)
    if (jump || tick++ % 12 === 0) glow.value?.getContext('2d')!.drawImage(c, 0, 0, 64, 36)
  }
  loop()
  try { await player.load(id, p.value.guide) } catch (e: any) { error.value = e.message }
}

const getColor = (k: string) => k === 'bg' ? p.value.design.background[0] : p.value.design[k]
// Farbe gilt schon beim Ziehen: Jedes Neuzeichnen setzt das Feld sonst auf die alte Farbe zurueck. Pro Auswahl ein Rueckgaengig-Schritt
let picking = false
function setColor(k: string, v: string) {
  if (!picking) { snapshot(); picking = true }
  p.value.design = withColor(p.value.design, k, v)
  changed()
}
function snapshot() {
  history.value.push(JSON.stringify({ words: p.value.words, echo: p.value.echo, lineStarts: p.value.lineStarts, design: p.value.design, title: p.value.title, artist: p.value.artist, intro: p.value.intro !== false }))
  if (history.value.length > 50) history.value.shift()
}
function undo() {
  const h = history.value.pop()
  if (h) { Object.assign(p.value, JSON.parse(h)); changed() }
}
function changed() { saving.value = 'Speichert'; clearTimeout(timer); timer = setTimeout(flush, 500) }
let sending: Promise<boolean> = Promise.resolve(true)
async function flush(): Promise<boolean> {
  if (saving.value === 'Läuft') await sending
  clearTimeout(timer)
  if (saving.value !== 'Speichert' && saving.value !== 'Nicht gespeichert') return true
  const { words, echo, lineStarts, design, guide, title, artist, intro } = p.value
  saving.value = 'Läuft'
  return sending = send({ words, echo, lineStarts, design, guide, title, artist, intro })
}
async function send(body: any) {
  try {
    const r = await $fetch<any>(`/api/projects/${id}`, { method: 'PATCH', body })
    p.value.rev = r.rev
    if (saving.value === 'Läuft') saving.value = 'Gespeichert'
    return true
  } catch (e: any) { saving.value = 'Nicht gespeichert'; error.value = t(e.data?.message || 'Speichern fehlgeschlagen'); return false }
}
const edit = (fn: () => void) => { snapshot(); fn(); changed() }
const nudge = (d: number) => edit(() => { const e = echoes.value[selEcho.value]; if (e) return shiftRange(p.value.echo, e.from, e.to, d, p.value.duration); const l = lines.value[selLine.value]; if (l) shiftRange(p.value.words, l.from, l.to, d, p.value.duration) })
const nudgeAll = (d: number) => edit(() => { for (const w of [p.value.words, p.value.echo]) if (w?.length) shiftRange(w, 0, w.length, d, p.value.duration) })
const setText = (e: Event) => { const t = (e.target as HTMLInputElement).value.trim().slice(0, 80); if (t) edit(() => { p.value.words[selected.value].text = t }) }
// Der Titel darf nicht leer sein, dann bleibt der alte stehen
function setCredit(k: 'title' | 'artist', e: Event) {
  const el = e.target as HTMLInputElement, v = el.value.trim()
  if (v !== p.value[k] && (v || k === 'artist')) edit(() => { p.value[k] = v })
  el.value = p.value[k]
}
function toggleBreak() {
  edit(() => {
    const s = new Set<number>(p.value.lineStarts)
    s.has(selected.value) ? s.delete(selected.value) : s.add(selected.value)
    p.value.lineStarts = [...s].sort((a, b) => a - b)
  })
}
function goLine(l: any) { stopTap(); selected.value = l.from; player.seek(Math.max(0, l.start - 0.3)) }
function goEcho(e: any) { stopTap(); selEcho.value = e.k; player.seek(Math.max(0, e.start - 0.3)) }
function toggle() { playing.value ? (player.pause(), stopTap()) : player.play() }

const guideBefore = ref(0)
function startTap() {
  const l = lines.value[selLine.value]
  if (!l) return
  snapshot()
  guideBefore.value = p.value.guide
  player.setGuide(1) // zum Einklopfen muss man den Gesang hoeren
  tap.value = l.from
  selected.value = l.from
  player.seek(l.start - 3)
  player.play()
}
function stopTap() {
  if (tap.value === null) return
  tap.value = null
  player.setGuide(guideBefore.value)
}
function hitTap() {
  tapWord(p.value.words, tap.value!, player.time(), p.value.duration)
  selected.value = tap.value!
  changed()
  if (tap.value! + 1 < p.value.words.length) tap.value!++
  else stopTap()
}
function key(e: KeyboardEvent) {
  if (p.value?.status !== 'ready' || e.metaKey && e.key !== 'z') return
  const t = e.target as HTMLElement
  if (t.matches('input:not([type=range]):not([type=color]), textarea, select')) return
  if (e.key === 'z' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); undo() }
  else if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; tap.value !== null ? hitTap() : toggle() }
  else if (e.key === 'Escape') { stopTap(); player.pause() }
}
// Buttons loesen die Leertaste erst beim Loslassen aus
const keyup = (e: KeyboardEvent) => { if (e.code === 'Space' && (e.target as HTMLElement).matches('button, a')) e.preventDefault() }

async function render() {
  error.value = ''
  if (!await flush()) return
  try { await $fetch(`/api/projects/${id}/render`, { method: 'POST' }) } catch (e: any) { error.value = t(e.data?.message || 'Start fehlgeschlagen') }
  clearTimeout(poll)
  refresh()
}
const cancelRender = () => $fetch(`/api/projects/${id}/render`, { method: 'DELETE' })
async function retry(quality?: string) {
  if (!await flush()) return
  try { await $fetch(`/api/projects/${id}/retry`, { method: 'POST', body: { quality } }) } catch (e: any) { error.value = t(e.data?.message || 'Start fehlgeschlagen'); return }
  location.reload()
}

watch(current, (i) => { if (playing.value) document.getElementById(`line-${i}`)?.scrollIntoView({ block: 'nearest' }) })
const leaving = (e: BeforeUnloadEvent) => { if (['Speichert', 'Läuft', 'Nicht gespeichert'].includes(saving.value)) e.preventDefault() }
onMounted(() => { refresh(); addEventListener('keydown', key); addEventListener('keyup', keyup); addEventListener('beforeunload', leaving) })
onBeforeUnmount(() => {
  gone = true
  flush()
  clearTimeout(poll)
  cancelAnimationFrame(raf)
  removeEventListener('keydown', key); removeEventListener('keyup', keyup); removeEventListener('beforeunload', leaving)
})
</script>

<template>
  <main class="relative flex min-h-dvh flex-col overflow-hidden lg:h-dvh" :style="room">
    <canvas ref="glow" width="64" height="36" class="pointer-events-none fixed inset-0 size-full scale-125 opacity-70 blur-2xl" aria-hidden="true" />

    <header class="relative flex flex-wrap items-center gap-3 px-4 pt-3 pb-2 lg:px-5">
      <NuxtLink to="/" class="btn btn-ghost btn-sm btn-circle" :aria-label="t('Alle Songs')"><svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg></NuxtLink>
      <h1 v-if="p" class="min-w-0 flex-1 truncate font-bold">{{ p.title }}<span v-if="p.artist" class="ml-2 font-normal text-white/70">{{ p.artist }}</span></h1>
      <template v-if="p?.status === 'ready'">
        <span class="text-sm text-white/70" aria-live="polite">{{ t(saving) }}</span>
        <button class="btn btn-ghost btn-sm btn-circle" :aria-label="t('Rückgängig')" :title="t('Rückgängig (Cmd+Z)')" :disabled="!history.length || tap !== null" @click="undo"><svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" /></svg></button>
        <a v-if="p.video && !rendering" class="btn btn-sm rounded-full bg-white! px-5 text-black!" :href="`/api/projects/${id}/file/karaoke.mp4?download`" download>{{ t('Video herunterladen') }}</a>
        <span v-if="p.video && stale && !rendering" class="text-sm text-white/70">{{ t('Letzte Änderungen fehlen im Video') }}</span>
        <button v-if="!rendering" class="btn btn-primary btn-sm rounded-full px-5" @click="render">{{ p.video ? t('Neu rendern') : t('Video rendern') }}</button>
        <div v-else class="flex items-center gap-3">
          <progress class="progress progress-primary w-32" :value="job.pct * 100" max="100" />
          <span class="w-10 text-sm tabular-nums">{{ Math.round(job.pct * 100) }} %</span>
          <button class="btn btn-ghost btn-sm" @click="cancelRender">{{ t('Abbrechen') }}</button>
        </div>
      </template>
    </header>

    <div v-if="error || p?.renderError" role="alert" class="alert alert-error relative mx-5 mb-2">{{ error ? t(error) : t('Rendern fehlgeschlagen: {0}', t(p.renderError)) }}</div>
    <div v-if="p?.notice" role="status" class="alert alert-warning relative mx-5 mb-2">{{ p.notice }}</div>

    <section v-if="p && p.status !== 'ready'" class="relative mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-24">
      <template v-if="p.status === 'processing'">
        <ol class="space-y-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
          <li v-for="(s, i) in STEPS" :key="s[0]" class="transition-colors duration-500" :class="i < stepAt ? 'text-primary/50' : i === stepAt ? 'text-primary' : 'text-white/30'">{{ t(s[1]) }}</li>
        </ol>
        <progress v-if="job?.step === 'listen'" class="progress progress-primary mt-10 w-full" />
        <progress v-else class="progress progress-primary mt-10 w-full" :value="(job?.pct || 0) * 100" max="100" />
        <p class="mt-4 text-white/70">{{ job ? t(HINTS[job.step]) : '' }}</p>
      </template>
      <template v-else-if="p.status === 'error'">
        <h2 class="text-4xl font-extrabold tracking-tight">{{ t('Das hat nicht geklappt') }}</h2>
        <p class="mt-3 text-white/75">{{ t(p.error) }}</p>
        <button class="btn btn-primary mt-6 self-start rounded-full px-6" @click="retry()">{{ t('Nochmal versuchen') }}</button>
        <NuxtLink to="/" class="btn btn-ghost mt-2 self-start rounded-full px-6">{{ t('Anderen Song hochladen') }}</NuxtLink>
      </template>
      <p v-else>{{ t('Zu diesem Song fehlt die Audiodatei. Bitte lege ihn neu an.') }}</p>
    </section>

    <template v-if="p?.status === 'ready'">
      <div class="relative grid min-h-0 flex-1 gap-4 px-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:px-5">
        <div class="grid min-h-0 min-w-0 place-items-center lg:[container-type:size]">
          <canvas ref="screen" width="1280" height="720" class="block aspect-video w-full cursor-pointer rounded-2xl shadow-2xl shadow-black/60 lg:w-[min(100cqw,177.7cqh)]" :aria-label="t('Vorschau, klicken für Wiedergabe')" @click="toggle" />
        </div>

        <aside class="pane flex min-h-0 flex-col rounded-box">
          <div role="tablist" class="m-3 mb-0 grid grid-cols-2 rounded-full bg-black/30 p-1 text-sm font-semibold">
            <button v-for="x in [['look', 'Look'], ['text', 'Text']]" :key="x[0]" role="tab" :aria-selected="tab === x[0]" class="rounded-full py-1.5 transition-colors" :class="tab === x[0] ? 'bg-white text-black' : 'text-white/75 hover:text-white'" @click="tab = x[0]!">{{ t(x[1]) }}</button>
          </div>
          <div v-if="tab === 'look'" class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 text-sm">
            <TemplatePicker class="grid-cols-3" :active="activeTemplate" @pick="x => edit(() => p.design = cleanDesign(x.design))" />
            <div v-for="g in GROUPS" :key="g[1]">
              <h2 class="mb-2 font-semibold">{{ t(g[0]) }}</h2>
              <div class="flex gap-1.5" role="group" :aria-label="t(g[0])">
                <button v-for="(v, i) in g[2]" :key="v" class="flex-1 rounded-field py-2 text-xs font-medium transition-colors" :class="p.design[g[1]] === v ? 'bg-primary text-primary-content' : 'bg-white/10 hover:bg-white/20'" :aria-pressed="p.design[g[1]] === v" @click="edit(() => p.design[g[1]] = v)">{{ t(g[3][i]) }}</button>
              </div>
            </div>
            <div>
              <h2 class="mb-2 font-semibold">{{ t('Hintergrund') }}</h2>
              <div class="grid grid-cols-4 gap-1.5" role="group" :aria-label="t('Hintergrund')">
                <button v-for="m in MOTIFS" :key="m" class="truncate rounded-field px-1 py-2 text-xs font-medium transition-colors" :class="p.design.motif === m ? 'bg-primary text-primary-content' : 'bg-white/10 hover:bg-white/20'" :aria-pressed="p.design.motif === m" @click="edit(() => p.design.motif = m)">{{ t(MOTIF_NAMES[m]) }}</button>
              </div>
            </div>
            <select class="select w-full text-base" :style="{ fontFamily: p.design.font }" :value="p.design.font" :aria-label="t('Schrift')" @change="edit(() => p.design.font = ($event.target as HTMLSelectElement).value)"><option v-for="f in FONTS" :key="f">{{ f }}</option></select>
            <div class="flex justify-between">
              <label v-for="c in [['unsung', 'Text'], ['sung', 'Gesungen'], ['bg', 'Hintergrund']]" :key="c[0]" class="flex cursor-pointer items-center gap-2">
                <span class="relative size-7 overflow-hidden rounded-full ring-2 ring-white/25" :style="{ background: getColor(c[0]!) }"><input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" :value="getColor(c[0]!)" @click="picking = false" @input="setColor(c[0]!, ($event.target as HTMLInputElement).value)"></span>{{ t(c[1]) }}</label>
            </div>
            <div>
              <label class="mb-2 flex cursor-pointer items-center justify-between font-semibold">{{ t('Titel am Anfang zeigen') }}<input type="checkbox" class="toggle toggle-primary toggle-sm" :checked="p.intro !== false" @change="edit(() => p.intro = ($event.target as HTMLInputElement).checked)"></label>
              <div class="grid grid-cols-2 gap-1.5">
                <input v-for="c in [['title', 'Titel'], ['artist', 'Interpret']] as const" :key="c[0]" class="input input-sm w-full" maxlength="120" :value="p[c[0]]" :placeholder="t(c[1])" :aria-label="t(c[1])" @change="setCredit(c[0], $event)" @keydown.enter="($event.target as HTMLInputElement).blur()">
              </div>
            </div>
            <label><span class="flex justify-between"><span>{{ t('Originalgesang im Video') }}</span><span class="tabular-nums">{{ Math.round(p.guide * 100) }} %</span></span>
              <input v-model.number="p.guide" type="range" class="range range-primary range-xs mt-3 w-full" min="0" max="1" step="0.05" :disabled="tap !== null" @input="player.setGuide(p.guide); changed()"></label>
          </div>
          <ol v-else class="max-h-96 min-h-0 flex-1 overflow-y-auto p-3 lg:max-h-none">
            <li v-for="(l, i) in lines" :id="`line-${i}`" :key="i">
              <button class="flex w-full gap-3 rounded-field px-3 py-2 text-left transition-colors hover:bg-white/10" :class="{ 'bg-white/10': i === selLine && selEcho < 0, 'font-semibold text-primary': i === current }" @click="goLine(l)">
                <span class="shrink-0 pt-0.5 text-xs tabular-nums opacity-70">{{ clock(l.start) }}</span><span class="min-w-0 break-words">{{ lineText(l) }}</span>
              </button>
              <button v-for="e in echoesOf(i)" :key="e.k" class="flex w-full gap-3 rounded-field py-1.5 pr-3 pl-8 text-left text-sm transition-colors hover:bg-white/10" :class="{ 'bg-white/10': e.k === selEcho, 'text-primary': now >= e.start && now < e.end }" :title="t('Zweitstimme')" @click="goEcho(e)">
                <span class="shrink-0 pt-0.5 text-xs tabular-nums opacity-70">{{ clock(e.start) }}</span><span class="min-w-0 break-words">{{ lineText(e, p.echo) }}</span>
              </button>
            </li>
          </ol>
        </aside>
      </div>

      <section class="pane relative mt-4 rounded-none pb-3" :aria-label="t('Zeitleiste')">
        <div v-if="tap !== null" class="flex flex-wrap items-center gap-3 bg-primary px-5 py-3 text-primary-content">
          <span class="flex-1 text-lg">{{ t('Leertaste, sobald „{0}“ beginnt', p.words[tap].text) }}</span>
          <button class="btn btn-sm rounded-full bg-black! text-white!" @click="hitTap">{{ t('Jetzt') }}</button>
          <button class="btn btn-ghost btn-sm rounded-full" @click="stopTap(); player.pause()">{{ t('Fertig') }}</button>
        </div>
        <div v-else class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:px-5">
          <button class="grid size-11 shrink-0 place-items-center rounded-full bg-white text-black transition-transform hover:scale-105 disabled:opacity-60" :disabled="!loaded" :aria-label="playing ? t('Pause') : t('Abspielen')" @click="toggle">
            <span v-if="!loaded" class="loading loading-spinner loading-sm" />
            <svg v-else viewBox="0 0 24 24" class="size-6" fill="currentColor"><path :d="playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5l11 7-11 7z'" /></svg>
          </button>
          <span class="text-sm tabular-nums">{{ clock(now + intro) }} <span class="text-white/60">/ {{ clock(p.duration + intro) }}</span></span>
          <div class="flex flex-1 flex-wrap items-center justify-end gap-2">
            <input class="input input-sm w-32 font-semibold" :value="p.words[selected].text" :aria-label="t('Ausgewähltes Wort')" @change="setText" @keydown.enter="($event.target as HTMLInputElement).blur()">
            <button class="btn btn-sm" :disabled="selected === 0" @click="toggleBreak">{{ p.lineStarts.includes(selected) ? t('Mit Zeile davor verbinden') : t('Zeile umbrechen') }}</button>
            <div v-for="n in [['Zeile', nudge], ['Alles', nudgeAll]] as any" :key="n[0]" class="flex items-center rounded-field bg-white/10 text-sm">
              <button class="px-3 py-1.5 hover:text-primary" :aria-label="t('{0} 50 ms früher', t(n[0]))" :title="t('50 ms früher')" @click="n[1](-0.05)">−</button><span>{{ n[0] === 'Zeile' && selEcho >= 0 ? t('Zweitstimme') : t(n[0]) }}</span>
              <button class="px-3 py-1.5 hover:text-primary" :aria-label="t('{0} 50 ms später', t(n[0]))" :title="t('50 ms später')" @click="n[1](0.05)">+</button>
            </div>
            <button class="btn btn-sm" :disabled="!loaded" :title="t('Zeiten ab dieser Zeile im Takt neu setzen')" @click="startTap">{{ t('Einklopfen') }}</button>
            <button class="btn btn-sm" :disabled="!!job" :title="t('Songtext noch einmal automatisch einpassen')" @click="again?.showModal()">{{ t('Neu erkennen') }}</button>
          </div>
        </div>
        <input type="range" class="range range-primary range-xs mx-4 w-[calc(100%-2rem)] lg:mx-5 lg:w-[calc(100%-2.5rem)]" :min="-intro" :max="p.duration" step="0.01" :value="now" :aria-label="t('Position')" @input="player.seek(+($event.target as HTMLInputElement).value)">
        <Timeline class="mt-1" :words="p.words" :echo="p.echo || []" :echo-range="echoes[selEcho]" :line-starts="p.lineStarts" :peaks="peaks" :duration="p.duration" :time="player.time" :playing="playing" :selected="selected" :tint="tint"
          @seek="player.seek" @select="selected = $event" @grab="snapshot" @edit="(i, a, b) => { setWord(p.words, i, a, b, p.duration); changed() }" />
        <p v-if="doubtful" class="px-5 text-sm text-white/75">{{ doubtful === 1 ? t('1 Wort ist orange: Dort war sich die Erkennung unsicher.') : t('{0} Wörter sind orange: Dort war sich die Erkennung unsicher.', doubtful) }}</p>
      </section>
      <dialog ref="again" class="modal">
        <form method="dialog" class="modal-box">
          <h3 class="text-lg font-semibold">{{ t('Timing neu erkennen?') }}</h3>
          <p class="py-3">{{ t('Der Song wird noch einmal analysiert. Deine eigenen Änderungen an Zeiten, Wörtern und Zeilen gehen dabei verloren, der Look bleibt. Die beste Qualität trennt Gesang und Musik sauberer, dauert aber einige Minuten und lastet den Mac aus.') }}</p>
          <div class="modal-action"><button class="btn">{{ t('Behalten') }}</button><button class="btn" @click="retry('fast')">{{ t('Schnell') }}</button><button class="btn btn-primary" @click="retry('best')">{{ t('Beste Qualität') }}</button></div>
        </form>
      </dialog>
    </template>
  </main>
</template>
