import { useEffect, useState } from 'react'
import { hentØkt, sammeOpprinnelse, settSuperadmin } from '../lib/server'

/**
 * Ramma rundt skjermen i superadmin-modus.
 *
 * En administrator som har slått på superadmin-modus (i «Innlogging»), er
 * eier i alle arrangementer på serveren, også dem hen ikke er med i. Det skal
 * ikke gå an å glemme: så lenge modusen står på, ligger en rød ramme rundt
 * hele appen — over dialoger og fullskjermsvisninger også — med et merke som
 * sier hva den betyr, og som slår modusen av.
 *
 * Ramma står ved siden av appen (se `main.tsx`), ikke inne i den, så den er
 * der på startsida, i et arrangement og når appen har krasjet til
 * feilmeldinga. Den tar ikke imot trykk; bare merket gjør det.
 *
 * Modusen ligger på økta hos serveren og slår seg av selv
 * (`SUPERADMIN_LEVETID_MS` i `server/src/brukere.ts`). Ramma spør derfor på
 * nytt når tida er ute og når fanen kommer fram igjen, så den ikke blir
 * stående etter at serveren har sluttet å slippe en til.
 */
export function SuperadminVarsel() {
  /** Når modusen går ut, eller `null` når den er av (eller serveren ikke svarer). */
  const [til, setTil] = useState<number | null>(null)
  const [jobber, setJobber] = useState(false)

  useEffect(() => {
    let avbrutt = false
    const sjekk = async () => {
      const økt = await hentØkt(sammeOpprinnelse())
      // Uten svar (ikke noe nett) blir ramma stående som den er: å ta den bort
      // ville si at modusen er av, og det vet vi ikke.
      if (!avbrutt && økt) setTil(økt.superadmin.til)
    }
    void sjekk()
    const vedSynlig = () => {
      if (document.visibilityState === 'visible') void sjekk()
    }
    document.addEventListener('visibilitychange', vedSynlig)
    return () => {
      avbrutt = true
      document.removeEventListener('visibilitychange', vedSynlig)
    }
  }, [])

  // Når tida er ute, er modusen av hos serveren: ta ramma bort uten å spørre.
  useEffect(() => {
    if (til === null) return
    const igjen = til - Date.now()
    if (igjen <= 0) {
      setTil(null)
      return
    }
    // setTimeout tåler ikke mer enn 2^31 ms; modusen varer langt kortere.
    const ur = window.setTimeout(() => setTil(null), igjen)
    return () => window.clearTimeout(ur)
  }, [til])

  if (til === null) return null

  const avslutt = async () => {
    setJobber(true)
    try {
      await settSuperadmin(sammeOpprinnelse(), false)
      // Det som er hentet som superadmin, skal ikke bli stående på skjermen:
      // en ny lasting viser appen slik brukeren selv har tilgang til den.
      window.location.reload()
    } catch {
      setJobber(false)
    }
  }

  return (
    <div className="superadmin-ramme" role="status" aria-label="Superadmin-modus er på">
      <div className="superadmin-merke">
        <span>
          Superadmin <small>til {klokkeslett(til)}</small>
        </span>
        <button disabled={jobber} onClick={() => void avslutt()}>
          Avslutt
        </button>
      </div>
    </div>
  )
}

function klokkeslett(tid: number): string {
  return new Date(tid).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })
}
