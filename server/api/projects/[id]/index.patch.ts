import { cleanDesign } from '../../../../shared/design.mjs'
import { cleanLineStarts } from '../../../../shared/lyrics.mjs'
import { validWords } from '../../../../shared/timing.mjs'

export default defineEventHandler(async (event) => {
  const b = await readBody(event), p = load(getRouterParam(event, 'id'))
  if (p.status !== 'ready') throw createError({ statusCode: 409, message: 'Das Projekt ist noch nicht fertig analysiert.' })
  if (b.words) {
    if (!validWords(b.words, p.words.length, p.duration)) throw createError({ statusCode: 400, message: 'Ungültige Wortzeiten' })
    p.words = b.words.map((w: any) => ({ text: w.text.trim(), start: w.start, end: w.end, score: Number(w.score) || 0 }))
  }
  if (b.echo) {
    if (!validWords(b.echo, (p.echo || []).length, p.duration)) throw createError({ statusCode: 400, message: 'Ungültige Zeiten der Zweitstimme' })
    p.echo = b.echo.map((w: any) => ({ text: w.text.trim(), start: w.start, end: w.end, score: Number(w.score) || 0 }))
  }
  if (b.lineStarts) p.lineStarts = cleanLineStarts(b.lineStarts, p.words.length, p.lineStarts)
  if (b.design) p.design = cleanDesign(b.design, p.design)
  if (Number.isFinite(b.guide)) p.guide = Math.min(1, Math.max(0, b.guide))
  if (typeof b.title === 'string' && b.title.trim()) p.title = b.title.trim().slice(0, 120)
  if (typeof b.artist === 'string') p.artist = b.artist.trim().slice(0, 120)
  if (typeof b.intro === 'boolean') p.intro = b.intro
  p.rev++
  save(p)
  return { rev: p.rev }
})
