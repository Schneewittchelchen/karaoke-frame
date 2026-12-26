import { createReadStream, existsSync, statSync } from 'node:fs'
import path from 'node:path'

const TYPES: Record<string, string> = { 'vocals.flac': 'audio/flac', 'instrumental.flac': 'audio/flac', 'karaoke.mp4': 'video/mp4' }
export default defineEventHandler((event) => {
  const p = load(getRouterParam(event, 'id')), name = getRouterParam(event, 'name')!
  const file = path.join(dirOf(p.id), name)
  if (!Object.hasOwn(TYPES, name) || !existsSync(file)) throw createError({ statusCode: 404, message: 'Datei nicht gefunden' })
  const size = statSync(file).size
  setHeaders(event, { 'content-type': TYPES[name], 'accept-ranges': 'bytes', 'cache-control': 'no-cache' })
  if (getQuery(event).download !== undefined) {
    const nice = [p.artist, p.title].filter(Boolean).join(' - ') + ' (Karaoke).mp4'
    setHeader(event, 'content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nice).replace(/'/g, '%27')}`)
  }
  const m = /^bytes=(\d+)-(\d*)$/.exec(getHeader(event, 'range') || '')
  if (m && +m[1] < size) {
    const start = +m[1], end = m[2] ? Math.min(+m[2], size - 1) : size - 1
    if (end >= start) {
      setResponseStatus(event, 206)
      setHeaders(event, { 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 })
      return sendStream(event, createReadStream(file, { start, end }))
    }
  }
  setHeader(event, 'content-length', size)
  return sendStream(event, createReadStream(file))
})
