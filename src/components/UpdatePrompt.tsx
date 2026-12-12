import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Holder appen oppdatert, og lar brukeren tvinge fram en sjekk.
 *
 * En service worker serverer det bygget den har cachet til den selv oppdager
 * noe nytt. På mobil er det svært tungvint å tømme den cachen manuelt — og
 * det ville dessuten slettet arrangementene, som ligger i samme lagring.
 * Derfor kontrollerer appen dette selv.
 */

/** Hvor ofte appen ser etter ny versjon når den er i bruk. */
const SJEKK_INTERVALL_MS = 60_000

let registrering: ServiceWorkerRegistration | null = null
let taIBruk: ((reload?: boolean) => Promise<void>) | null = null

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
  const [klar, setKlar] = useState(false)
  const [offlineKlar, setOfflineKlar] = useState(false)
  const timer = useRef<number | null>(null)

  const oppdater = useCallback(() => {
    if (taIBruk) void taIBruk(true)
    else location.reload()
  }, [])

  useEffect(() => {
    let avbrutt = false

    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (avbrutt) return
        taIBruk = registerSW({
          immediate: true,
          onNeedRefresh: () => setKlar(true),
          onOfflineReady: () => setOfflineKlar(true),
          onRegisteredSW: (_url, reg) => {
            registrering = reg ?? null
            // Se etter ny versjon med jevne mellomrom, og hver gang appen
            // hentes fram igjen — det er da man typisk har fått vite at det
            // finnes en ny versjon.
            if (reg) {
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

  if (klar) {
    return (
      <div className="oppdatering">
        <span>Ny versjon er klar</span>
        <button className="primar" onClick={oppdater}>
          Oppdater
        </button>
      </div>
    )
  }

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
