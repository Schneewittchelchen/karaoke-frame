import { rmSync } from 'node:fs'
export default defineEventHandler((event) => {
  const p = load(getRouterParam(event, 'id'))
  if (jobs.has(p.id)) throw createError({ statusCode: 409, message: 'Hier läuft gerade noch etwas.' })
  rmSync(dirOf(p.id), { recursive: true })
  return { ok: true }
})
