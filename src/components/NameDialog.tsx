import { ArkHank } from './Ark'
import { useState } from 'react'
import { displayName, isComplete, type Person } from '../lib/user'

export interface NameDialogProps {
  /** Navnet som alt er lagret, når dialogen åpnes for å endre det. */
  person: Person | null
  onSave: (person: Person) => Promise<void>
  /** Mangler når navnet settes første gang — da er det ingen vei utenom. */
  onClose?: () => void
}

/**
 * Spør om navnet ditt, der serveren ikke kjenner brukeren: med felles passord
 * og for en gjest. En innlogget bruker får navnet fra innloggingen
 * (`personFraInnlogging` i lib/user.ts) og ser aldri denne. Rollen velges i
 * postlista.
 *
 * Første gang appen brukes er dette det eneste som står på skjermen, og det
 * finnes ingen avbryt-knapp. Uten navn ville kommentarer og avkryssinger vært
 * anonyme, og da mister de meste av verdien sin i et lag: poenget med å se at
 * post 31 er satt ut, er å vite hvem man skal spørre om den.
 */
export function NameDialog({ person, onSave, onClose }: NameDialogProps) {
  const [firstName, setFirstName] = useState(person?.firstName ?? '')
  const [lastName, setLastName] = useState(person?.lastName ?? '')
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  const utkast: Person = { firstName, lastName }
  const gyldig = isComplete(utkast)

  const lagre = async () => {
    if (!gyldig || jobber) return
    setJobber(true)
    setFeil(null)
    try {
      await onSave({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        ...(person?.rolle ? { rolle: person.rolle } : {}),
      })
    } catch (err) {
      // Dette er det første en ny bruker møter. Går lagringen ikke — privat
      // nettlesing uten lagringsplass er nok — skal det stå hvorfor, framfor at
      // knappen ser ut til å gjøre ingenting.
      setFeil(
        `Fikk ikke lagret navnet${err instanceof Error ? `: ${err.message}` : '.'}`,
      )
    } finally {
      setJobber(false)
    }
  }

  return (
    <div className="overlegg" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label="Hvem er du?"
        onClick={(e) => e.stopPropagation()}
      >
        {onClose && <ArkHank onClose={onClose} />}
        <h2>Hvem er du?</h2>
        <p className="hjelp">
          Navnet settes på kommentarene du skriver, versjonene du laster opp og
          postene du krysser av — så de andre i klubben vet hvem de skal spørre.
          Navnet blir liggende på denne enheten.
        </p>

        <div className="felt">
          <label htmlFor="fornavn">Fornavn</label>
          <input
            id="fornavn"
            type="text"
            autoComplete="given-name"
            autoCapitalize="words"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void lagre()
            }}
          />
        </div>

        <div className="felt">
          <label htmlFor="etternavn">Etternavn</label>
          <input
            id="etternavn"
            type="text"
            autoComplete="family-name"
            autoCapitalize="words"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void lagre()
            }}
          />
        </div>

        {gyldig && (
          <p className="hjelp">
            Vises som <strong>{displayName(utkast)}</strong>
          </p>
        )}

        {feil && (
          <p className="feil" role="alert">
            {feil}
          </p>
        )}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button
            className="primar"
            disabled={!gyldig || jobber}
            onClick={() => void lagre()}
          >
            Lagre
          </button>
          {onClose && <button onClick={onClose}>Avbryt</button>}
        </div>
      </div>
    </div>
  )
}
