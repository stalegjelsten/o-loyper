import { useEffect, useRef } from 'react'
import { ArkHank } from './Ark'

/**
 * Spør før appen går ut av arrangementet og tilbake til lista. Knappen øverst
 * til venstre er alltid veien dit, og den er lett å treffe ved et uhell.
 *
 * Mens dialogen står framme, eier den tastaturet: tastene skal ikke nå
 * redigererne under (Esc ville ellers sluppet et valg, Backspace slettet det).
 */
export function ForlatDialog({
  tilbakeHit = true,
  onBekreft,
  onAvbryt,
}: {
  /** Om arrangementet åpnes i det samme området igjen, se `områdeVedÅpning`. */
  tilbakeHit?: boolean
  onBekreft: () => void
  onAvbryt: () => void
}) {
  // Fokus på «Bli her»: et Enter ved et uhell skal ikke sende brukeren ut.
  const bli = useRef<HTMLButtonElement>(null)
  const ref = useRef({ onBekreft, onAvbryt })
  ref.current = { onBekreft, onAvbryt }

  useEffect(() => {
    bli.current?.focus()
    const tast = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        ref.current.onAvbryt()
      } else if (e.key === 'Backspace') {
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', tast, true)
    return () => window.removeEventListener('keydown', tast, true)
  }, [])

  return (
    <div className="overlegg" onClick={onAvbryt}>
      <div
        className="dialog"
        role="alertdialog"
        aria-label="Tilbake til arrangementslista"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={onAvbryt} />
        <h2>Tilbake til arrangementslista?</h2>
        <p className="hjelp">
          {tilbakeHit
            ? 'Arbeidet ditt er lagret, og du kommer tilbake hit når du åpner arrangementet igjen.'
            : 'Arbeidet ditt er lagret.'}
        </p>
        <div className="knapperad fyll">
          <button ref={bli} onClick={onAvbryt}>
            Bli her
          </button>
          <button className="primar" onClick={onBekreft}>
            Til arrangementslista
          </button>
        </div>
      </div>
    </div>
  )
}
