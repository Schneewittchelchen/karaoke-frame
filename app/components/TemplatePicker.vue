<script setup lang="ts">
import { TEMPLATES } from '../../shared/design.mjs'
import { createRenderer } from '../../shared/renderer.mjs'

// Kleine echte Standbilder aus dem Renderer, keine nachgebauten Vorschaubilder
const props = defineProps<{ active?: string }>()
defineEmits<{ pick: [t: any] }>()
const refs = ref<HTMLCanvasElement[]>([])
function drawAll() {
  const text = [t('Das ist dein Song').split(' '), t('Sing einfach mit').split(' ')]
  const words = text.flat().map((w, i) => ({ text: w, start: 1 + i * 0.4, end: 1.4 + i * 0.4, score: 1 }))
  const paint = createRenderer((w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h }))
  TEMPLATES.forEach((tpl: any, i: number) => {
    const c = refs.value[i]!
    paint(c.getContext('2d'), c.width, c.height, 2.02, { words, lineStarts: [0, text[0]!.length], duration: 60, title: '', design: tpl.design })
  })
}
onMounted(drawAll)
watch(uiLang, drawAll)
</script>

<template>
  <div class="grid gap-2" role="group" aria-label="Template">
    <button v-for="(x, i) in TEMPLATES" :key="x.id" type="button" class="group text-left" :aria-pressed="props.active === x.id" @click="$emit('pick', x)">
      <canvas :ref="(el: any) => { if (el) refs[i] = el }" width="320" height="180" class="block aspect-video w-full rounded-field outline-2 outline-offset-2 transition-[outline-color]" :class="props.active === x.id ? 'outline-white' : 'outline-transparent group-hover:outline-white/40'" />
      <span class="mt-1.5 block truncate text-xs" :class="props.active === x.id ? 'font-semibold' : 'text-white/75'">{{ t(x.name) }}</span>
    </button>
  </div>
</template>
