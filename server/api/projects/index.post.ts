import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { cleanDesign, TEMPLATES } from '../../../shared/design.mjs'
import { parseLyrics } from '../../../shared/lyrics.mjs'

export default defineEventHandler(async (event) => {
  const b = await readBody(event)
  const text = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)
  const lyrics = text(b?.lyrics, 20000)
  if (!parseLyrics(lyrics).length) throw createError({ statusCode: 400, message: 'Bitte den Songtext einfügen.' })
  const id = randomBytes(6).toString('hex')
  mkdirSync(dirOf(id))
  save({ id, title: text(b.title, 120) || 'Ohne Titel', artist: text(b.artist, 120), lyrics,
    lang: ['de', 'en', 'fr', 'es', 'it'].includes(b.lang) ? b.lang : 'auto',
    design: cleanDesign(TEMPLATES.find(t => t.id === b.template)?.design),
    quality: b.quality === 'fast' ? 'fast' : 'best', status: 'new', guide: 0, rev: 0, createdAt: Date.now(), video: null })
  return { id }
})
