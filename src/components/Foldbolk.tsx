import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

const PREFIKS = 'loypelegging.foldet.'

function lesÅpen(nøkkel: string): boolean {
  try {
    return localStorage.getItem(PREFIKS + nøkkel) === '1'
  } catch {
    return false
  }
}

function skrivÅpen(nøkkel: string, åpen: boolean): void {
  try {
    if (åpen) localStorage.setItem(PREFIKS + nøkkel, '1')
    else localStorage.removeItem(PREFIKS + nøkkel)
  } catch {
    // Uten lagring gjelder valget til appen lukkes.
  }
}

/**
 * En lang bolk i en sidespalte som kan legges sammen, så det som står under
 * den (som «Lag PDF»), er lett å nå. Sammenlagt som standard; om den er åpen,
 * huskes på enheten under `nøkkel`. `antall` og `sammendrag` står i
 * overskriften, så man ser hva som ligger der uten å folde den ut.
 */
export function Foldbolk({
  nøkkel,
  tittel,
  antall,
  sammendrag,
  overskrift = 'gruppe-tittel',
  åpen: alltidÅpen = false,
  children,
}: {
  nøkkel: string
  tittel: string
  antall?: number
  sammendrag?: string
  /** Klassen på overskriften, så bolken ser ut som naboene. */
  overskrift?: string
  /** Står åpen uten foldeknapp, der det er plass til den (som i venstre rute i Utskrift). */
  åpen?: boolean
  children: ReactNode
}) {
  const [åpen, setÅpen] = useState(() => lesÅpen(nøkkel))
  const id = useId()
  if (alltidÅpen) {
    return (
      <>
        <h2 className={overskrift || undefined}>
          {tittel}
          {antall !== undefined && ` (${antall})`}
        </h2>
        {children}
      </>
    )
  }
  const Pil = åpen ? ChevronDown : ChevronRight
  return (
    <>
      <h2 className={overskrift ? `${overskrift} foldbolk-tittel` : 'foldbolk-tittel'}>
        <button
          className="foldbolk-knapp"
          aria-expanded={åpen}
          aria-controls={id}
          onClick={() => {
            setÅpen(!åpen)
            skrivÅpen(nøkkel, !åpen)
          }}
        >
          <Pil aria-hidden="true" className="foldbolk-pil" />
          <span>
            {tittel}
            {antall !== undefined && ` (${antall})`}
          </span>
          {sammendrag && !åpen && <small className="foldbolk-sammendrag">{sammendrag}</small>}
        </button>
      </h2>
      <div id={id} hidden={!åpen}>
        {åpen && children}
      </div>
    </>
  )
}
