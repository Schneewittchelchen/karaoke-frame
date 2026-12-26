export default defineEventHandler(async (event) => {
  const p = view(getRouterParam(event, 'id')), quality = (await readBody(event).catch(() => null))?.quality
  if (!['error', 'ready'].includes(p.status) || p.job) throw createError({ statusCode: 409, message: 'Hier läuft gerade schon etwas.' })
  if (['fast', 'best'].includes(quality)) update(p.id, { quality })
  startAnalysis(p.id)
  return { ok: true }
})
