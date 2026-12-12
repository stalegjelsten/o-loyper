import { useEffect, useRef, useState } from 'react'
import { ArkHank, Portal } from './Ark'
import { lesStreng, skrivStreng } from '../lib/lagring'

/**
 * Advarslene om at en OCAD-fil appen har skrevet, ikke bør bli originalfila.
 *
 * Appen skriver OCAD-formatet etter det som er kartlagt av filene selv, ikke
 * etter en spesifikasjon fra OCAD AG, og leser fila tilbake før den godtas.
 * Men den kan ikke se alt OCAD ser, og en feil som ikke synes i dag, kan dukke
 * opp når karttegneren arbeider videre i fila om et år. Originalfila holdes
 * derfor ren: endringer går til karttegneren, som legger dem inn i programmet
 * kartet er laget i (OCAD eller OpenOrienteering Mapper). Filene appen skriver,
 * er til feltarbeid og utskrift.
 *
 * Teksten står ett sted, så kartredigereren, lagringen av en OCAD-løypefil og
 * Eksport sier det samme.
 */
export function OriginalfilVarsel({ hva }: { hva: 'kart' | 'løype' }) {
  return (
    <div className="varsel" role="note">
      <strong>Ikke gjør dette til den nye originalfila</strong>
      {hva === 'kart' ? (
        <p>
          Kartversjonen er appens kopi av OCAD-fila, til feltarbeid og utskrift. Appen
          skriver OCAD-formatet så godt den kan, men den er ikke OCAD, og en feil i fila
          synes ikke alltid med en gang. Hold originalfila ren: send endringene til
          karttegneren med «Endringer til karttegneren», og la hen legge dem inn i OCAD,
          eller i OpenOrienteering Mapper om kartet er laget der.
        </p>
      ) : (
        <p>
          Appen skriver endringene inn i en kopi av OCAD-løypefila. Den er god nok til
          feltarbeid og utskrift, men appen er ikke OCAD. Skal løypene arbeides videre med
          i OCAD, så behold originalfila, og gjør endringene der — eller åpne kopien i OCAD
          og se den nøye over før du bygger videre på den.
        </p>
      )}
    </div>
  )
}

/** Satt på enheten når brukeren ikke vil se dialogen før en kartversjon igjen. */
const SETT = 'kartredigerer.originalvarsel'

/** Om dialogen skal vises før neste kartversjon. */
export function skalVarsleOmOriginalfil(): boolean {
  return lesStreng(SETT) !== 'sett'
}

/**
 * Står foran «Lag kartversjon» til brukeren krysser av for at hen har forstått
 * det. Mens dialogen står framme, eier den tastaturet, som `OcadVarselDialog`.
 */
export function KartversjonVarselDialog({
  onLag,
  onAvbryt,
}: {
  onLag: () => void
  onAvbryt: () => void
}) {
  const lag = useRef<HTMLButtonElement>(null)
  const [ikkeIgjen, setIkkeIgjen] = useState(false)
  const ref = useRef(onAvbryt)
  ref.current = onAvbryt

  useEffect(() => {
    lag.current?.focus()
    const tast = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        ref.current()
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.metaKey || e.ctrlKey) {
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', tast, true)
    return () => window.removeEventListener('keydown', tast, true)
  }, [])

  const lagVersjon = () => {
    if (ikkeIgjen) skrivStreng(SETT, 'sett')
    onLag()
  }

  return (
    <Portal>
      <div className="overlegg" onClick={onAvbryt}>
        <div
          className="dialog"
          role="alertdialog"
          aria-label="Kartversjonen er appens kopi"
          onClick={(e) => e.stopPropagation()}
        >
          <ArkHank onClose={onAvbryt} />
          <h2>Kartversjonen er appens kopi</h2>
          <p>
            «Lag kartversjon» skriver endringene inn i en kopi av OCAD-fila. Den brukes i
            Poster, Løyper og Utskrift, og deles med klubben. Selve originalfila røres ikke.
          </p>
          <OriginalfilVarsel hva="kart" />
          <label className="avkryssing">
            <input
              type="checkbox"
              checked={ikkeIgjen}
              onChange={(e) => setIkkeIgjen(e.target.checked)}
            />{' '}
            Jeg har forstått det — ikke vis dette igjen på denne enheten
          </label>
          <div className="knapperad fyll">
            <button onClick={onAvbryt}>Avbryt</button>
            <button ref={lag} className="primar" onClick={lagVersjon}>
              Lag kartversjonen
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
