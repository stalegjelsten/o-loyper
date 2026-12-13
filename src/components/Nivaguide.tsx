import { useState } from 'react'
import { ArkHank, Portal } from './Ark'
import {
  FELLES_TIPS,
  NIVÅER,
  NOF_ARRANGØR_URL,
  PARA,
  SPRINT_N,
  nivå,
  type Nivå,
} from '../lib/loypeniva'

type Fane = Nivå | 'felles'

/**
 * «Løypenivåer» i Løyper: en kort guide til nivåene N1, N2, C, B og A, med
 * lenke til Norges Orienteringsforbund for resten. Se `lib/loypeniva.ts`.
 *
 * Åpner på nivået løypa som er valgt, er lagt for (`start`), når det kan
 * leses av klasseplanen, navnet eller klassene.
 */
export function NivaguideDialog({
  start,
  løypenavn,
  onLukk,
}: {
  start?: Nivå | null
  /** Løypa `start` er lest av, til overskriften over nivået. */
  løypenavn?: string | null
  onLukk: () => void
}) {
  const [fane, setFane] = useState<Fane>(start ?? 'N1')
  const n = fane === 'felles' ? null : nivå(fane)

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog nivaguide"
          role="dialog"
          aria-label="Løypenivåer"
          onClick={(e) => e.stopPropagation()}
        >
          <ArkHank onClose={onLukk} />
          <h2>Løypenivåer</h2>
          <p className="hjelp">
            Riktig nivå gir løperne mestring. Nivået avgjøres av det vanskeligste
            strekket og den vanskeligste posten i løypa — og løperne skal kunne
            stole på at en C-løype er en C-løype fra gang til gang.
          </p>

          <div className="brikker nivaguide-valg" role="group" aria-label="Nivå">
            {NIVÅER.map((v) => (
              <button
                key={v.id}
                type="button"
                className={`nivabrikke niva-${v.farge}`}
                aria-pressed={fane === v.id}
                onClick={() => setFane(v.id)}
              >
                {v.id}
              </button>
            ))}
            <button type="button" aria-pressed={fane === 'felles'} onClick={() => setFane('felles')}>
              For alle nivåer
            </button>
          </div>

          {n ? (
            <section className={`nivaguide-nivå niva-${n.farge}`}>
              <h3>
                {n.id} — {n.for}
                {start === n.id && løypenavn ? (
                  <span className="hjelp"> · nivået til {løypenavn}</span>
                ) : null}
              </h3>
              <p className="hjelp">
                Farge: {n.farge}. Klasser: {n.klasser}.
              </p>
              <h4>Kjennetegn på en god løype</h4>
              <ul>
                {n.kjennetegn.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <h4>Løperne skal kunne</h4>
              <ul>
                {n.løperenKan.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {n.tips.length > 0 && (
                <>
                  <h4>Tips til løypeleggeren</h4>
                  <ul>
                    {n.tips.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </>
              )}
              {(n.sprint || n.id === 'N1' || n.id === 'N2') && (
                <>
                  <h4>I sprint</h4>
                  <ul>
                    {(n.sprint ?? SPRINT_N).map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          ) : (
            <section className="nivaguide-nivå">
              <h3>For alle nivåer</h3>
              <ul>
                {FELLES_TIPS.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <h4>Parautøvere</h4>
              <ul>
                {PARA.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          <p className="hjelp">
            Sammenfattet fra Norges Orienteringsforbunds «Riktige løyper for barn,
            ungdom og nybegynnere i alle aldre». Nivåstigen for o-teknikk,
            løypeeksempler og øvelser finner du hos forbundet:{' '}
            <a href={NOF_ARRANGØR_URL} target="_blank" rel="noopener noreferrer">
              orientering.no — for arrangører
            </a>
            .
          </p>
          <div className="knapperad">
            <button type="button" className="primar" onClick={onLukk}>
              Lukk
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
