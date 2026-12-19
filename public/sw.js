/* Service worker da Equipe SEALS.
   Só faz duas coisas: mostrar a notificação quando o servidor manda um push e abrir o site ao tocar nela.
   Não guarda nada em cache (o site sempre carrega a versão mais nova). */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' }
  }
  // No iPhone toda mensagem push precisa mostrar uma notificação; por isso sempre chamamos showNotification.
  event.waitUntil(
    self.registration.showNotification(data.title || 'Equipe SEALS', {
      body: data.body || '',
      icon: '/web-app-manifest-192x192.png',
      badge: '/web-app-manifest-192x192.png',
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Só abre páginas do próprio site; qualquer outra coisa cai na página inicial.
  let target = new URL('/', self.location.origin).href
  try {
    const wanted = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin)
    if (wanted.origin === self.location.origin) target = wanted.href
  } catch (e) {}
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue
        await client.focus()
        try {
          await client.navigate(target)
        } catch (e) {
          /* se não puder navegar, o app já está aberto e atualiza sozinho */
        }
        return
      }
      await self.clients.openWindow(target)
    })(),
  )
})
