export default defineEventHandler((event) => {
  const p = load(getRouterParam(event, 'id'))
  if (p.status !== 'ready' || jobs.has(p.id)) throw createError({ statusCode: 409, message: 'Das Projekt ist gerade beschäftigt.' })
  startRender(p.id)
  return { ok: true }
})
