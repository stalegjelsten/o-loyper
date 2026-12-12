import { useEffect, useRef, useState } from 'react'
import { ArkHank } from './Ark'

/**
 * Første gang løypeleggeren gjør noe en OCAD-løypefil ikke kan ta imot — en ny
 * post, en ny løype, ny rekkefølge, knekk, påtrykk eller layout — sies det fra,
 * én gang per arrangement. Se lib/ocadKonvertering.ts.
 *
 * Ingenting stoppes: utkastet står, og man kan tegne videre. Men når det
 * lagres, blir løypa en Purple Pen-fil, og det er bedre å vite før enn etter.
 * Mens dialogen står framme, eier den tastaturet, som `ForlatDialog`.
 */
export function OcadVarselDialog({
  onGjørOm,
  onFortsett,
}: {
  /** Lagrer utkastet som en ny versjon i Purple Pen-format. */
  onGjørOm: () => Promise<void>
  onFortsett: () => void
}) {
  const fortsett = useRef<HTMLButtonElement>(null)
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const ref = useRef({ onFortsett, jobber })
  ref.current = { onFortsett, jobber }

  useEffect(() => {
    fortsett.current?.focus()
    const tast = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        if (!ref.current.jobber) ref.current.onFortsett()
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', tast, true)
    return () => window.removeEventListener('keydown', tast, true)
  }, [])

  const gjørOm = async () => {
    setJobber(true)
    setFeil(null)
    try {
      await onGjørOm()
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      setJobber(false)
    }
  }

  return (
    <div className="overlegg" onClick={jobber ? undefined : onFortsett}>
      <div
        className="dialog"
        role="alertdialog"
        aria-label="Dette kan ikke lagres i OCAD-fila"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={jobber ? () => {} : onFortsett} />
        <h2>Dette kan ikke lagres i OCAD-fila</h2>
        <p>
          Løypefila er fra OCAD. Der kan appen flytte poster som alt finnes, og
          rette kodene og beskrivelsene deres — men ikke lage nye poster og
          løyper, endre rekkefølgen eller legge inn knekk, påtrykk og layout.
        </p>
        <p>
          Gjør løypene om til Purple Pen-format (.ppen), appens eget format, så
          kan alt lagres. Feltarbeidet følger med postene, og OCAD-fila blir
          liggende som versjonen før. Fila kan åpnes i Purple Pen, og løypene
          kan føres tilbake til OCAD som IOF XML fra Eksport.
        </p>
        <p className="hjelp">
          Tegner du videre, gjøres løypene om når du lagrer versjonen. Vil du
          beholde OCAD-fila, angrer du det du nettopp gjorde.
        </p>
        {feil && <p className="feil">{feil}</p>}
        <div className="knapperad fyll">
          <button ref={fortsett} onClick={onFortsett} disabled={jobber}>
            Tegn videre
          </button>
          <button className="primar" onClick={() => void gjørOm()} disabled={jobber}>
            {jobber ? 'Gjør om …' : 'Gjør om til Purple Pen nå'}
          </button>
        </div>
      </div>
    </div>
  )
}
