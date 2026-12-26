import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export const ROOT = process.cwd()
export const DATA = path.join(ROOT, 'data')
mkdirSync(DATA, { recursive: true })

export const jobs = new Map<string, any>() // id -> { step, pct, child }

export function dirOf(id: string | undefined) {
  if (!id || !/^[0-9a-f]{12}$/.test(id)) throw createError({ statusCode: 404, message: 'Projekt nicht gefunden' })
  return path.join(DATA, id)
}
export function load(id: string | undefined) {
  const file = path.join(dirOf(id), 'project.json')
  if (!existsSync(file)) throw createError({ statusCode: 404, message: 'Projekt nicht gefunden' })
  return JSON.parse(readFileSync(file, 'utf8'))
}
export function save(p: any) {
  const file = path.join(dirOf(p.id), 'project.json')
  writeFileSync(file + '.tmp', JSON.stringify(p))
  renameSync(file + '.tmp', file)
  return p
}
export const update = (id: string, patch: object) => save({ ...load(id), ...patch })

export function view(id: string | undefined) {
  const p = load(id), job = jobs.get(p.id)
  if (p.status === 'processing' && !job) {
    p.status = 'error'
    p.error = 'Die Verarbeitung wurde unterbrochen.'
  }
  return { ...p, job: job ? { step: job.step, pct: job.pct } : null }
}
export function list() {
  return readdirSync(DATA).filter(n => /^[0-9a-f]{12}$/.test(n) && existsSync(path.join(DATA, n, 'project.json')))
    .map(view).map(p => ({ id: p.id, title: p.title, artist: p.artist, status: p.status, createdAt: p.createdAt, video: p.video }))
    .sort((a, b) => b.createdAt - a.createdAt)
}
