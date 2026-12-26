import { draglengde, type Dragspenn } from '../lib/loypedeler'
import { MAKS_DRAGSIDER } from '../lib/trykk/utgaver'

/**
 * Hvilken side hvert drag i en intervalløype står på, når dragene er fordelt
 * på flere ark — som drag 1 og 2 på forsiden og resten på baksiden. Et drag
 * kan også være uten side, og er da ikke med i utskriften.
 */
export function Dragsider({
  navn,
  drag,
  fordeling,
  flereVarianter,
  bareVarianten,
  onBareVarianten,
  onSide,
  låst = false,
}: {
  /** Løypa eller varianten det gjelder. */
  navn: string
  drag: Dragspenn[]
  /** Siden hvert drag står på, fra 1. 0 er ikke med. */
  fordeling: number[]
  flereVarianter: boolean
  bareVarianten: boolean
  onBareVarianten: (bare: boolean) => void
  onSide: (drag: number, side: number) => void
  låst?: boolean
}) {
  const brukt = Math.max(1, ...fordeling)
  // Én side til enn dem som er i bruk, så draget kan få en ny.
  const sider = Array.from({ length: Math.min(MAKS_DRAGSIDER, drag.length, Math.max(2, brukt + 1)) }, (_, i) => i + 1)
  const uten = fordeling.flatMap((s, i) => (s === 0 ? [i + 1] : []))
  const iBruk = new Set(fordeling.filter((s) => s > 0)).size
  return (
    <div className="dragsider">
      <table aria-label={`Siden hvert drag i ${navn} står på`}>
        <thead>
          <tr>
            <th scope="col">{navn}</th>
            {sider.map((s) => (
              <th key={s} scope="col">
                Side {s}
              </th>
            ))}
            <th scope="col">Ikke med</th>
          </tr>
        </thead>
        <tbody>
          {drag.map((d, i) => (
            <tr key={i} role="radiogroup" aria-label={`Drag ${i + 1}`}>
              <th scope="row">
                Drag {i + 1} <small>{draglengde(d)}</small>
              </th>
              {[...sider, 0].map((s) => (
                <td key={s}>
                  <input
                    type="radio"
                    name={`dragside-${i}`}
                    disabled={låst}
                    checked={fordeling[i] === s}
                    onChange={() => onSide(i, s)}
                    aria-label={s === 0 ? `Drag ${i + 1} er ikke med` : `Drag ${i + 1} på side ${s}`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {uten.length > 0 && (
        <p className="hjelp">
          Drag {uten.join(', ')} står ikke på noen side, og blir ikke skrevet ut.
        </p>
      )}
      {flereVarianter && (
        <label className="løypelegger-kryss">
          <input
            type="checkbox"
            checked={!bareVarianten}
            disabled={låst}
            onChange={(e) => onBareVarianten(!e.target.checked)}
          />
          Likt for alle variantene
        </label>
      )}
      <p className="hjelp">
        {iBruk > 1 && iBruk % 2 === 1
          ? 'Hver side blir ett ark i PDF-en. Med et odde antall sider havner neste løype på baksiden når du skriver ut tosidig, så skriv da ut én løype om gangen.'
          : 'Hver side blir ett ark i PDF-en. Skriv ut tosidig, så havner side 1 og 2 på hver sin side av samme papir.'}
      </p>
    </div>
  )
}
