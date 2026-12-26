<script setup lang="ts">
import { createRenderer } from '../../shared/renderer.mjs'
import { TEMPLATES } from '../../shared/design.mjs'

const sea = TEMPLATES.find((t: any) => t.id === 'meer')!.design
const stage = ref<HTMLCanvasElement>()
let raf = 0
onMounted(() => {
  const c = stage.value!, x = c.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const paint = createRenderer((w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h }))
  // Ruhige Bewegung reicht mit 12 Bildern pro Sekunde in kleiner Aufloesung
  let last = -1
  const loop = () => {
    if (!still) raf = requestAnimationFrame(loop)
    const t = performance.now() / 1000
    if (last >= 0 && t - last < 1 / 12) return
    last = t
    paint.background(x, c.width, c.height, still ? 8 : t * 0.6 + 8, { ...sea, energy: 0.4 }, 0.5)
  }
  loop()
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
const { data: projects, refresh } = await useFetch<any[]>('/api/projects', { default: () => [] })
const file = ref<File | null>(null)
const form = reactive({ title: '', artist: '', lyrics: '', template: 'schwarz', quality: 'best', lang: 'auto' })
const busy = ref(false), error = ref(''), over = ref(false)
const picker = ref<HTMLInputElement>()
const toDelete = ref<any>(null), dialog = ref<HTMLDialogElement>()

function pick(f?: File | null) {
  over.value = false
  if (!f || busy.value) return
  if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|wav|m4a|flac|ogg|aac)$/i.test(f.name)) { error.value = 'Das ist keine Audiodatei.'; return }
  error.value = ''
  file.value = f
  const parts = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').split(' - ')
  if (!form.title) form.title = parts.slice(-1)[0]!.trim()
  if (!form.artist && parts.length > 1) form.artist = parts[0]!.trim()
}
async function create() {
  if (busy.value) return
  if (!file.value) { error.value = 'Bitte zuerst einen Song auswählen.'; return }
  if (!form.lyrics.trim()) { error.value = 'Bitte noch den Songtext einfügen. Ohne ihn weiß Karaoke Frame nicht, was eingeblendet werden soll.'; return }
  busy.value = true
  error.value = ''
  let id = ''
  try {
    id = (await $fetch<any>('/api/projects', { method: 'POST', body: form })).id
    const r = await fetch(`/api/projects/${id}/audio`, { method: 'PUT', body: file.value })
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || 'Upload fehlgeschlagen')
    await navigateTo(`/p/${id}`)
  } catch (e: any) {
    error.value = e.data?.message || (/fetch/i.test(e.message) ? 'Der Server antwortet nicht. Läuft Karaoke Frame noch im Terminal?' : e.message)
    if (id) await $fetch(`/api/projects/${id}`, { method: 'DELETE' }).catch(() => {})
    busy.value = false
  }
}
function confirmDelete(p: any) { toDelete.value = p; dialog.value?.showModal() }
async function remove() {
  try { await $fetch(`/api/projects/${toDelete.value.id}`, { method: 'DELETE' }) } catch (e: any) { error.value = e.data?.message || 'Löschen fehlgeschlagen' }
  await refresh()
}
const label = (p: any) => p.status === 'error' ? 'Fehler' : p.status === 'processing' ? 'In Arbeit' : p.video ? 'Video fertig' : p.status === 'ready' ? 'Bereit' : 'Ohne Audio'
</script>

<template>
  <main class="relative min-h-dvh overflow-hidden">
    <canvas ref="stage" width="640" height="400" class="fixed inset-0 size-full" aria-hidden="true" />
    <div class="relative mx-auto grid min-h-dvh max-w-7xl items-center gap-10 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_30rem] lg:gap-16 lg:px-10">
      <div>
        <h1 class="text-5xl leading-[1.12] font-extrabold tracking-tight sm:text-6xl xl:text-7xl">
          <span class="sweep block">Song rein.</span>
          <span class="sweep block" style="animation-delay: 2s">Text rein.</span>
          <span class="sweep block" style="animation-delay: 4s">Mitsingen.</span>
        </h1>
        <p class="mt-6 max-w-md text-lg text-white/80">Karaoke Frame nimmt den Gesang raus, setzt jedes Wort auf den Takt und macht daraus dein Karaoke-Video.</p>

        <section v-if="projects.length" class="mt-12 max-w-lg">
          <h2 class="font-semibold">Deine Songs</h2>
          <ul class="mt-3 max-h-72 space-y-2 overflow-y-auto">
            <li v-for="p in projects" :key="p.id" class="group flex items-center gap-2 rounded-field bg-black/35 pr-2 transition-colors hover:bg-black/55">
              <NuxtLink :to="`/p/${p.id}`" class="flex min-w-0 flex-1 items-center gap-4 rounded-field px-4 py-3">
                <span class="min-w-0 flex-1"><span class="block truncate font-semibold">{{ p.title }}</span><span v-if="p.artist" class="block truncate text-sm text-white/70">{{ p.artist }}</span></span>
                <span class="text-sm" :class="p.status === 'error' ? 'text-error' : p.video ? 'text-primary' : 'text-white/70'">{{ label(p) }}</span>
              </NuxtLink>
              <button class="btn btn-ghost btn-sm btn-square" :aria-label="`${p.title} löschen`" @click="confirmDelete(p)">
                <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </li>
          </ul>
        </section>
      </div>

      <form class="pane flex flex-col gap-3 rounded-box p-5 sm:p-6" @submit.prevent="create" @dragover.prevent="over = true" @dragleave.self="over = false" @drop.prevent="pick($event.dataTransfer?.files[0])">
        <button type="button" class="flex items-center gap-4 rounded-2xl p-4 text-left transition-colors" :class="over ? 'bg-primary text-primary-content' : 'bg-white/10 hover:bg-white/15'" @click="picker?.click()">
          <span class="grid size-12 shrink-0 place-items-center rounded-full" :class="over ? 'bg-black/15' : 'bg-primary text-primary-content'">
            <svg viewBox="0 0 24 24" class="size-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path v-if="file" d="M5 13l4 4L19 7" /><g v-else><path d="M9 18V6l11-2v12" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></g></svg>
          </span>
          <span class="min-w-0"><span class="block truncate font-semibold">{{ file ? file.name : 'Song auswählen' }}</span>
            <span class="block text-sm opacity-75">{{ file ? `${(file.size / 1e6).toFixed(1)} MB, klicken zum Ändern` : 'MP3, WAV, M4A oder FLAC, auch per Drag-and-drop' }}</span></span>
        </button>
        <input ref="picker" type="file" accept="audio/*" class="hidden" @change="pick(($event.target as HTMLInputElement).files?.[0])">
        <div class="grid grid-cols-2 gap-3">
          <input v-model="form.title" class="input w-full" maxlength="120" placeholder="Titel" aria-label="Titel">
          <input v-model="form.artist" class="input w-full" maxlength="120" placeholder="Interpret" aria-label="Interpret">
        </div>
        <textarea v-model="form.lyrics" class="textarea h-44 w-full resize-none text-base leading-relaxed" maxlength="20000" aria-label="Songtext" placeholder="Songtext einfügen. Refrains bitte so oft ausschreiben, wie sie gesungen werden." />
        <TemplatePicker class="grid-cols-5" :active="form.template" @pick="form.template = $event.id" />
        <div class="grid grid-cols-2 gap-3">
        <select v-model="form.quality" class="select w-full" aria-label="Qualität"><option value="best">Beste Qualität (dauert länger)</option><option value="fast">Schnell</option></select>
        <select v-model="form.lang" class="select w-full" aria-label="Sprache">
          <option value="auto">Sprache erkennen</option><option value="de">Deutsch</option><option value="en">Englisch</option>
          <option value="fr">Französisch</option><option value="es">Spanisch</option><option value="it">Italienisch</option>
        </select>
        </div>
        <div v-if="error" role="alert" class="alert alert-error">{{ error }}</div>
        <button class="btn btn-primary btn-lg mt-1" :disabled="busy"><span v-if="busy" class="loading loading-spinner" />{{ busy ? 'Wird hochgeladen' : 'Karaoke-Video erstellen' }}</button>
      </form>
    </div>

    <dialog ref="dialog" class="modal">
      <form method="dialog" class="modal-box">
        <h3 class="text-lg font-semibold">„{{ toDelete?.title }}“ löschen?</h3>
        <p class="py-3">Audio, Timing und Video werden endgültig entfernt.</p>
        <div class="modal-action"><button class="btn">Behalten</button><button class="btn btn-error" @click="remove">Löschen</button></div>
      </form>
    </dialog>
  </main>
</template>
