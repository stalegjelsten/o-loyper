import { useEffect, useState } from 'react'
import { BORTE_MS, taIBrukNyVersjon, tjenerINettleseren } from '../lib/oppdatering'

/**
 * Holder appen oppdatert mens den er åpen. Når en ny versjon tas i bruk, og
 * hvorfor den ikke gjør det midt i arbeidet, står i lib/oppdatering.ts.
 */

/** Hvor ofte appen ser etter ny versjon når den er i bruk. */
const SJEKK_INTERVALL_MS = 60_000

/** Appen er avspillingen fra «Se sporene» (`/lop/<kode>/kart`, `lopKartKode` i App). */
function gjestIAvspillingen(): boolean {
  return /^\/lop\/[^/]+\/kart\/?$/.test(location.pathname)
}

/** Det som står på skjermen før appen starter: ingenting, til det drøyer eller en ny versjon hentes. */
export function Oppstart({ henter = false }: { henter?: boolean }) {
  return (
    <div className={henter ? 'oppstart' : 'oppstart venter'} role="status">
      <div className="laster">
        <div className="snurr" />
        {henter && <p>Henter ny versjon …</p>}
      </div>
    </div>
  )
}

export function UpdatePrompt() {
  const [offlineKlar, setOfflineKlar] = useState(false)
  const [henter, setHenter] = useState(false)

  useEffect(() => {
    const tjener = tjenerINettleseren()
    if (!tjener) return
    let avbrutt = false
    let registrering: ServiceWorkerRegistration | null = null

    // Uten dekning avviser nettleseren oppslaget. Det er den vanlige
    // tilstanden i skogen, ikke en feil å melde.
    const hentIBakgrunnen = () => void registrering?.update().catch(() => {})

    const førsteGang = !tjener.controller
    tjener
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (avbrutt) return
        registrering = reg
        const første = førsteGang ? reg.installing : null
        første?.addEventListener('statechange', () => {
          if (første.state === 'activated' && !avbrutt) setOfflineKlar(true)
        })
      })
      // Typisk et selvsignert sertifikat under testing.
      .catch((feil) => console.warn('[pwa] offline-modus utilgjengelig:', feil))

    const ur = window.setInterval(hentIBakgrunnen, SJEKK_INTERVALL_MS)

    let skjult: number | null = document.visibilityState === 'hidden' ? Date.now() : null
    const vedSynlighet = () => {
      if (document.visibilityState === 'hidden') {
        skjult = Date.now()
        return
      }
      const borte = skjult === null ? 0 : Date.now() - skjult
      skjult = null
      if (borte < BORTE_MS) {
        hentIBakgrunnen()
        return
      }
      void taIBrukNyVersjon(tjener, { henter: () => setHenter(true) })
        .catch(() => false)
        .then((lastes) => {
          if (!lastes && !avbrutt) setHenter(false)
        })
    }
    document.addEventListener('visibilitychange', vedSynlighet)

    return () => {
      avbrutt = true
      document.removeEventListener('visibilitychange', vedSynlighet)
      clearInterval(ur)
    }
  }, [])

  useEffect(() => {
    if (!offlineKlar) return
    const t = setTimeout(() => setOfflineKlar(false), 4000)
    return () => clearTimeout(t)
  }, [offlineKlar])

  if (henter) {
    return (
      <div className="oppdatering" role="status">
        <span>Henter ny versjon …</span>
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
