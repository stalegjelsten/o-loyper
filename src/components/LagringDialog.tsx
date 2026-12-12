import { useState } from 'react'
import type { DelingsFramdrift, MeldFramdrift } from '../lib/deltarrangement'
import { Framdrift } from './ShareDialog'

export interface LagringDialogProps {
  eventTitle: string
  /** Vertsnavnet til serveren, så det står hvor dataene havner. */
  vert: string
  /** Laster opp kart og løyper til serveren, uten å dele dem. */
  onLagre: (meld: MeldFramdrift) => Promise<void>
  /** Svarer at arrangementet bare skal ligge på denne enheten. */
  onBareHer: () => void
}

/**
 * Spør om et nytt arrangement skal lagres på serveren.
 *
 * Det er et valg, ikke noe som skjer av seg selv: kartet og løypene lastes opp
 * til en server noen andre driver, og det skal brukeren ha sagt ja til. Til
 * gjengjeld følger arrangementet brukeren til hver enhet hen logger inn på.
 * Å lagre er ikke å dele — nøkkelen slipper ingen inn før eieren åpner den,
 * eller gir noen tilgang.
 *
 * Bare der innloggingen gir brukere (Eventor): med det felles passordet vet
 * ikke serveren hvem arrangementet skulle fulgt.
 */
export function LagringDialog({ eventTitle, vert, onLagre, onBareHer }: LagringDialogProps) {
  const [jobber, setJobber] = useState<DelingsFramdrift | null>(null)
  const [feil, setFeil] = useState<string | null>(null)

  const lagre = async () => {
    setFeil(null)
    setJobber({ steg: 'Gjør klar …', andel: null })
    try {
      await onLagre(setJobber)
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(null)
    }
  }

  return (
    <div className="overlegg">
      <div className="dialog" role="dialog" aria-label="Lagre på serveren">
        <h2>Lagre «{eventTitle}» på serveren?</h2>
        <p>
          Da har du arrangementet på alle enhetene du logger inn på, og en kopi
          om noe skjer med denne. Kartet og løypene lastes opp til{' '}
          <strong>{vert}</strong>.
        </p>
        <p className="hjelp">
          Det deles ikke med noen av det. Bare du kommer inn, til du deler det
          med klubben eller gir noen i klubben tilgang under «Del med klubben».
        </p>
        <p className="hjelp">
          Velger du «Bare på denne enheten», ligger alt bare her. Du kan lagre
          det på serveren senere under «Del med klubben».
        </p>

        {feil && <p className="feil">{feil}</p>}
        {jobber && <Framdrift framdrift={jobber} />}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-3)' }}>
          <button onClick={onBareHer} disabled={Boolean(jobber)}>
            Bare på denne enheten
          </button>
          <button className="primar" onClick={() => void lagre()} disabled={Boolean(jobber)}>
            {jobber ? 'Lagrer …' : 'Lagre på serveren'}
          </button>
        </div>
      </div>
    </div>
  )
}
