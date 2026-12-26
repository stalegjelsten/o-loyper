import { Shapes } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import { ArkHank, Portal } from './Ark'

/**
 * Verktøyene i en redigerer på telefon.
 *
 * På bred skjerm står de i en palett langs kartet. På en telefon ble den
 * paletten høyere enn kartflata: elleve ikoner i Utskrift la seg oppå
 * toppbaren, og hvert av dem dekket kart. Her står bare de to eller tre man
 * bytter mellom hele tiden (`Verktøyskinne`), og resten ligger bak den siste
 * knappen, i et ark med navn på hvert verktøy. En telefon har ingen peker å
 * holde over et ikon, så uten navnet måtte man prøve seg fram.
 */

export interface Verktøyvalg {
  id: string
  navn: string
  /** Under tegnet i arket, når navnet er langt. */
  kort?: string
  ikon: ComponentType<SVGProps<SVGSVGElement>>
  /** Verktøyet som er i bruk, eller en bryter som er på. */
  valgt?: boolean
  av?: boolean
  onVelg: () => void
}

export interface Verktøybolk {
  tittel?: string
  verktøy: Verktøyvalg[]
}

/** Knappene som alltid står i kartet, nederst til høyre der tommelen er. */
export function Verktøyskinne({
  liste,
  faste,
  aktivt,
  onÅpne,
}: {
  /** Lista (eller forhåndsvisningen) som hører til kartet, øverst i skinna. */
  liste?: Verktøyvalg
  faste: Verktøyvalg[]
  /** Verktøyet i bruk når det ikke er blant de faste: da viser den siste knappen det. */
  aktivt?: Verktøyvalg | null
  onÅpne: () => void
}) {
  const Ikon = aktivt?.ikon ?? Shapes
  return (
    <div
      className="kart-knapper skinne"
      role="toolbar"
      aria-label="Verktøy"
      aria-orientation="vertical"
    >
      {liste && (
        <button onClick={liste.onVelg} aria-label={liste.navn} title={liste.navn} className="skinne-liste">
          <liste.ikon aria-hidden="true" />
        </button>
      )}
      {faste.map((v) => (
        <button
          key={v.id}
          onClick={v.onVelg}
          aria-pressed={v.valgt ?? false}
          aria-label={v.navn}
          title={v.navn}
          disabled={v.av}
        >
          <v.ikon aria-hidden="true" />
        </button>
      ))}
      <button
        onClick={onÅpne}
        aria-pressed={Boolean(aktivt)}
        aria-haspopup="menu"
        aria-label={aktivt ? `Verktøy: ${aktivt.navn}` : 'Flere verktøy'}
        title={aktivt ? `Verktøy: ${aktivt.navn}` : 'Flere verktøy'}
        className="skinne-flere"
      >
        <Ikon aria-hidden="true" />
      </button>
    </div>
  )
}

/** Alle verktøyene med navn, i et ark nedenfra. */
export function Verktøyark({ bolker, onLukk }: { bolker: Verktøybolk[]; onLukk: () => void }) {
  return (
    <Portal>
      <div className="overlegg lett" onClick={onLukk}>
        <div
          className="dialog verktøyark"
          role="menu"
          aria-label="Verktøy"
          onClick={(e) => e.stopPropagation()}
        >
          <ArkHank onClose={onLukk} />
          {bolker
            .filter((b) => b.verktøy.length > 0)
            .map((b, i) => (
              <section key={b.tittel ?? i}>
                {b.tittel && <h3>{b.tittel}</h3>}
                <div className="verktøyark-rutenett">
                  {b.verktøy.map((v) => (
                    <button
                      key={v.id}
                      role="menuitemradio"
                      aria-checked={v.valgt ?? false}
                      aria-label={v.navn}
                      disabled={v.av}
                      onClick={() => {
                        onLukk()
                        v.onVelg()
                      }}
                    >
                      <v.ikon aria-hidden="true" />
                      <span>{v.kort ?? v.navn}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
        </div>
      </div>
    </Portal>
  )
}
