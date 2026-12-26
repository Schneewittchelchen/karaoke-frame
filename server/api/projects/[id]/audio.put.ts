import { createWriteStream } from 'node:fs'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export default defineEventHandler(async (event) => {
  const p = load(getRouterParam(event, 'id')), file = path.join(dirOf(p.id), 'input')
  if (p.status !== 'new') throw createError({ statusCode: 409, message: 'Audio ist schon vorhanden.' })
  let size = 0
  const limit = new Transform({ transform(chunk, _, cb) {
    size += chunk.length
    cb(size > 200e6 ? new Error('zu groß') : null, chunk)
  } })
  try { await pipeline(event.node.req, limit, createWriteStream(file)) } catch {
    await rm(file, { force: true })
    throw createError({ statusCode: 413, message: 'Upload fehlgeschlagen (höchstens 200 MB).' })
  }
  if (!size) throw createError({ statusCode: 400, message: 'Die Datei ist leer.' })
  startAnalysis(p.id)
  return { ok: true }
})
