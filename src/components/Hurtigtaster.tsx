import type { ReactNode } from 'react'
import { Portal } from './Ark'

/** En gruppe hurtigtaster: tasten først, så hva den gjør. */
export interface Tastegruppe {
  gruppe: string
  taster: [string, string][]
}

/**
 * Oversikten over hurtigtastene, felles for løypeleggeren og kartredigereren.
 * `children` står under tastene, til det som hører hjelpen til.
 */
export function Hurtigtaster({
  grupper,
  onLukk,
  children,
  className,
}: {
  grupper: Tastegruppe[]
  onLukk: () => void
  children?: ReactNode
  /** Ekstra klasse på overlegget, for å legge panelet over noe som ligger over appen. */
  className?: string
}) {
  return (
    <Portal>
      <div className={`overlegg${className ? ` ${className}` : ''}`} onClick={onLukk}>
        <div
          className="dialog hurtigtaster"
          role="dialog"
          aria-label="Hurtigtaster"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Hurtigtaster</h2>
          <div className="hurtigtaster-grupper">
            {grupper.map((g) => (
              <section key={g.gruppe}>
                <h3>{g.gruppe}</h3>
                <dl>
                  {g.taster.map(([t, hva]) => (
                    <div key={t + hva}>
                      <dt>
                        <kbd>{t}</kbd>
                      </dt>
                      <dd>{hva}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          {children}
          <div className="knapperad fyll">
            <button className="primar" onClick={onLukk}>
              Lukk
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
