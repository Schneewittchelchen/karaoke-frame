export default defineEventHandler((event) => {
  cancel(load(getRouterParam(event, 'id')).id)
  return { ok: true }
})
