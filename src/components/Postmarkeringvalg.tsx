import { Microchip, Nfc, Ribbon, TreePine, type LucideIcon } from 'lucide-react'
import {
  brukerEnheter,
  POSTMARKERINGER,
  postmarkeringsnavn,
  type Postmarkering,
} from '../lib/postmarkering'
import type { Brikkesystem } from '../lib/postregister'

const IKON: Record<Postmarkering, LucideIcon> = {
  ekt: Microchip,
  emitag: Nfc,
  merkebånd: Ribbon,
  ingen: TreePine,
}

/**
 * Hva som står ute på postene, som kort der ett gjelder. Felles for
 * oppsettveiviseren (steget «Poster») og «Postmarkering» i Oppsett. Se
 * `lib/postmarkering.ts`.
 */
export function Postmarkeringvalg({
  valgt,
  onVelg,
  registersystem,
  medPoster = true,
  låst = false,
}: {
  valgt: Postmarkering | null
  onVelg: (postmarkering: Postmarkering) => void
  /** Brikkesystemet i klubbens postregister, når løpet har et. */
  registersystem?: Brikkesystem
  /** Om løpet bruker Postutsetting: uten er det ingen utsetting å si noe om. */
  medPoster?: boolean
  låst?: boolean
}) {
  return (
    <>
      <div className="veiviser-valg" role="radiogroup" aria-label="Postmarkering">
        {POSTMARKERINGER.map((p) => {
          const Ikon = IKON[p.id]
          return (
            <label key={p.id} className={`veiviser-valgkort ${valgt === p.id ? 'valgt' : ''}`}>
              <input
                type="radio"
                name="postmarkering"
                checked={valgt === p.id}
                onChange={() => onVelg(p.id)}
                disabled={låst}
              />
              <Ikon aria-hidden="true" />
              <span>
                <strong>{p.navn}</strong>
                <small>{p.beskrivelse}</small>
              </span>
            </label>
          )
        })}
      </div>
      {medPoster && valgt && (
        <p className="hjelp">
          {brukerEnheter(valgt)
            ? `Sjekklistene foreslår det som passer for ${postmarkeringsnavn(valgt)}, og postoversikten teller stemplingsenhetene.`
            : 'Streng modus er av, siden postene ikke har noen kode å taste, og appen teller ikke stemplingsenheter.'}
          {valgt === 'ingen' &&
            ' Skal ingen ut og se på postene, kan du ta bort «Postutsetting og løypekontroll» under «Moduler» i Oppsett.'}
        </p>
      )}
      {registersystem && valgt && valgt !== registersystem && (
        <p className="varsel">
          Klubbens postregister for løpet er for {postmarkeringsnavn(registersystem)}, og brukes
          ikke med dette valget.
        </p>
      )}
    </>
  )
}
