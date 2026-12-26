import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false,
  telemetry: false,
  devtools: { enabled: false },
  css: ['~/assets/main.css'],
  app: { head: { title: 'Karaoke Frame', htmlAttrs: { lang: 'de' } } },
  vite: { plugins: [tailwindcss()] },
})
