import { useEffect, useRef, useState } from 'react'

/**
 * Holder appen oppdatert, og lar brukeren tvinge fram en sjekk.
 *
 * En service worker serverer det bygget den har cachet til den selv oppdager
 * noe nytt. På mobil er det svært tungvint å tømme den cachen manuelt — og
 * det ville dessuten slettet arrangementene, som ligger i samme lagring.
 * Derfor kontrollerer appen dette selv.
 *
 * En ny versjon tas i bruk av seg selv (`registerType: 'autoUpdate'` og
 * `skipWaiting` i vite.config.ts): den nye service workeren tar over med en
 * gang, og sida lastes på nytt. Det er derfor ingen «Ny versjon er klar» å
 * trykke på her — utkastene er lagret for hvert grep, så en ny innlasting
 * koster ingenting, mens en enhet som ble stående på en gammel versjon, ga
 * feil som var vonde å finne.
 */

/** Hvor ofte appen ser etter ny versjon når den er i bruk. */
const SJEKK_INTERVALL_MS = 60_000

let registrering: ServiceWorkerRegistration | null = null

/** Ber nettleseren se etter en ny versjon nå. Returnerer false uten SW. */
export async function seEtterOppdatering(): Promise<boolean> {
  if (!registrering) return false
  await registrering.update()
  return true
}

/** Appen er avspillingen fra «Se sporene» (`/lop/<kode>/kart`, `lopKartKode` i App). */
function gjestIAvspillingen(): boolean {
  return /^\/lop\/[^/]+\/kart\/?$/.test(location.pathname)
}

export function UpdatePrompt() {
  const [offlineKlar, setOfflineKlar] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    let avbrutt = false

    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (avbrutt) return
        registerSW({
          immediate: true,
          onOfflineReady: () => setOfflineKlar(true),
          onRegisteredSW: (_url, reg) => {
            if (avbrutt) return
            registrering = reg ?? null
            // Se etter ny versjon med jevne mellomrom, og hver gang appen
            // hentes fram igjen — det er da man typisk har fått vite at det
            // finnes en ny versjon.
            if (reg) {
              if (timer.current !== null) window.clearInterval(timer.current)
              timer.current = window.setInterval(() => {
                // Uten dekning avviser nettleseren oppslaget. Det er den
                // vanlige tilstanden i skogen, ikke en feil å melde.
                reg.update().catch(() => {})
              }, SJEKK_INTERVALL_MS)
            }
          },
        })
      })
      .catch((err) => console.warn('[pwa] offline-modus utilgjengelig:', err))

    const vedSynlig = () => {
      if (document.visibilityState === 'visible') {
        registrering?.update().catch(() => {})
      }
    }
    document.addEventListener('visibilitychange', vedSynlig)

    return () => {
      avbrutt = true
      document.removeEventListener('visibilitychange', vedSynlig)
      if (timer.current !== null) clearInterval(timer.current)
    }
  }, [])

  useEffect(() => {
    if (!offlineKlar) return
    const t = setTimeout(() => setOfflineKlar(false), 4000)
    return () => clearTimeout(t)
  }, [offlineKlar])

  // Gjesten i avspillingen fra «Se sporene» har ingenting å gjøre uten
  // dekning, og meldingen kom over løperlista.
  if (offlineKlar && !gjestIAvspillingen()) {
    return (
      <div className="oppdatering">
        <span>Appen virker nå uten dekning</span>
      </div>
    )
  }

  return null
}
