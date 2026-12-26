// Nur fuer diesen Rechner: fremde Webseiten duerfen die API nicht ansprechen.
export default defineEventHandler((event) => {
  const host = (getHeader(event, 'host') || '').replace(/:\d+$/, '')
  const site = getHeader(event, 'sec-fetch-site')
  const foreign = event.path.startsWith('/api/') && site && !['same-origin', 'none'].includes(site)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host) || foreign) throw createError({ statusCode: 403, message: 'Nur lokal erreichbar' })
})
