import { useEffect, useState } from 'react'
import { Dialog } from './Dialog'
import { hentForespørsler, sammeOpprinnelse, svarPåForespørsel } from '../lib/server'
import { NIVÅER, NIVÅNAVN, type Nivå, type Tilgangsforespørsel } from '../lib/tilgang'

/**
 * Spørsmålet eieren av et arrangement får når en administrator har bedt om
 * tilgang (fra «Arrangementer på serveren», `ArrangementerDialog`).
 *
 * En administrator ser ikke inn i arrangementer hen ikke er med i, og må be
 * eierne om å slippe inn. Spørsmålet kommer opp når appen åpnes og når fanen
 * kommer fram igjen, ett om gangen, til det er besvart. «Senere» lar det
 * ligge til neste gang appen lastes. Står ved siden av appen (se `main.tsx`),
 * så det kommer på startsida og inne i et arrangement.
 */
export function Tilgangsforesporsler() {
  const [forespørsler, setForespørsler] = useState<Tilgangsforespørsel[]>([])
  /** De brukeren har utsatt, til sida lastes på nytt. */
  const [utsatt, setUtsatt] = useState<string[]>([])
  const [nivå, setNivå] = useState<Nivå>('innsyn')
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  useEffect(() => {
    let avbrutt = false
    const sjekk = () => {
      hentForespørsler(sammeOpprinnelse())
        .then((svar) => {
          if (!avbrutt) setForespørsler(svar)
        })
        // Ikke innlogget, eller uten nett: da er det ingenting å spørre om nå.
        .catch(() => undefined)
    }
    sjekk()
    const vedSynlig = () => {
      if (document.visibilityState === 'visible') sjekk()
    }
    document.addEventListener('visibilitychange', vedSynlig)
    return () => {
      avbrutt = true
      document.removeEventListener('visibilitychange', vedSynlig)
    }
  }, [])

  const nøkkel = (f: Tilgangsforespørsel) => `${f.shareCode}|${f.brukerId}`
  const aktuell = forespørsler.find((f) => !utsatt.includes(nøkkel(f)))
  if (!aktuell) return null

  const senere = () => setUtsatt((før) => [...før, nøkkel(aktuell)])

  const svar = async (gi: Nivå | null) => {
    setJobber(true)
    setFeil(null)
    try {
      setForespørsler(await svarPåForespørsel(sammeOpprinnelse(), aktuell, gi))
      setNivå('innsyn')
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(false)
    }
  }

  return (
    <Dialog label="Forespørsel om tilgang" onClose={senere} lukkPåBakgrunn={false}>
      <h2>Forespørsel om tilgang</h2>
      <p>
        <strong>{aktuell.navn}</strong>, som er administrator på tjenesten, ber om tilgang
        til <strong>{aktuell.title}</strong>
        {aktuell.eventDate ? ` (${aktuell.eventDate})` : ''}.
      </p>
      {aktuell.melding && <blockquote className="hjelp">{aktuell.melding}</blockquote>}
      <p className="hjelp">
        En administrator ser ikke løypene og postene i arrangementet uten at du slipper hen
        inn. Skal hen løpe løpet, kan du avslå.
      </p>
      <div className="felt">
        <label htmlFor="foresporsel-niva">Gi tilgang som</label>
        <select
          id="foresporsel-niva"
          value={nivå}
          disabled={jobber}
          onChange={(e) => setNivå(e.target.value as Nivå)}
        >
          {NIVÅER.map((n) => (
            <option key={n} value={n}>
              {NIVÅNAVN[n]}
            </option>
          ))}
        </select>
      </div>
      {feil && <p className="feil">{feil}</p>}
      <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
        <button className="primar" disabled={jobber} onClick={() => void svar(nivå)}>
          Gi tilgang
        </button>
        <button disabled={jobber} onClick={() => void svar(null)}>
          Avslå
        </button>
        <button disabled={jobber} onClick={senere}>
          Senere
        </button>
      </div>
    </Dialog>
  )
}
