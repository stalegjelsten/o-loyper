import type { IncomingMessage } from 'node:http'

/**
 * Det ene en enhet som ikke er innlogget, får uten å logge inn: en tom service
 * worker i stedet for den ekte.
 *
 * Appen er bak sperra med vilje (se `server/src/index.ts`): den lagrer
 * arrangementer i nettleseren og virker uten dekning, så å slippe ut skallet
 * ville gitt en app hvem som helst kunne bruke. Men en installert app som er
 * logget ut, kjører fra sin egen hurtigbuffer og ser etter ny versjon ved å
 * hente `/sw.js`. Fikk den 401, ble den stående med den gamle utgaven for
 * alltid — også når den gamle ikke kunne logge inn, som da verten byttet til
 * Eventor og appen bare hadde et passordfelt.
 *
 * Svaret er derfor en service worker som tar ned den gamle: tømmer
 * app-skallet den hadde lagret, åpner sidene på nytt fra serveren og melder
 * seg av. Da får enheten innloggingssida, med måtene verten har valgt nå, og
 * etter innloggingen den ekte appen. Arrangementene ligger i IndexedDB og
 * røres ikke: de er der når enheten er inne igjen.
 *
 * Bare app-skallet slettes (`workbox-precache…`), siden det er det appen
 * lagrer i Cache Storage.
 */
export const UTLOGGET_SERVICE_WORKER = `// Enheten er ikke innlogget. Denne tar ned den lagrede appen, så
// innloggingssida kommer fram. Se server/src/utlogget.ts.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (hendelse) => {
  hendelse.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const navn of await caches.keys()) {
        if (navn.startsWith('workbox-precache')) await caches.delete(navn)
      }
      await self.registration.unregister()
      for (const klient of await self.clients.matchAll({ type: 'window' })) {
        klient.navigate(klient.url)
      }
    })(),
  )
})
`

/**
 * Er dette nettleseren som henter service workeren? Bare da gis den tomme ut:
 * nettleseren sender `Service-Worker: script` når den registrerer eller ser
 * etter ny versjon.
 */
export function erServiceWorkerOppslag(req: IncomingMessage): boolean {
  if (req.method !== 'GET') return false
  const sti = new URL(req.url ?? '/', 'http://lokal').pathname
  return sti === '/sw.js' && req.headers['service-worker'] === 'script'
}
