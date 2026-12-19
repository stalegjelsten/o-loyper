import { MessageSquare, MoveUpRight, NotebookPen, Spline } from 'lucide-react'
import {
  arrowLengthM,
  erNotat,
  lastActivity,
  preview,
  sortAnnotations,
  type Annotation,
} from '../lib/annotations'

export interface AnnotationListProps {
  annotations: Annotation[]
  /** Postkoden en kommentar er knyttet til, hvis den er det. */
  controlLabel?: (controlId: string) => string | undefined
  /** Kartets målestokk, så pillengden kan vises i meter terreng. */
  mapScale: number
  /** Kommentaren som står åpen i panelet, merket i lista. */
  valgt?: string
  /** Om de løste tegnes i kartet. Uten `onVisLøsteIKartet` står ingen bryter. */
  visLøsteIKartet?: boolean
  onVisLøsteIKartet?: (vis: boolean) => void
  onSelect: (id: string) => void
}

/**
 * Oversikt over alt som er skrevet i kartet.
 *
 * Kommentarene bor på stedet de gjelder, og det er der de hører hjemme — men
 * et sted må man kunne se om noe er ubesvart uten å lete over hele kartet
 * etter en gul flekk. Uløste først, nyeste øverst, se lib/annotations.ts.
 *
 * Notatene står i sin egen bunke nederst. De er ikke oppgaver, og lå de mellom
 * kommentarene, ville de tre tingene som faktisk må ordnes druknet i tjue
 * lapper som bare er greie å vite.
 */
export function AnnotationList({
  annotations,
  controlLabel,
  mapScale,
  valgt,
  visLøsteIKartet,
  onVisLøsteIKartet,
  onSelect,
}: AnnotationListProps) {
  const notat = annotations.filter(erNotat)
  const kommentarer = annotations.filter((a) => !erNotat(a))
  const åpne = kommentarer.filter((a) => a.status === 'åpen')
  const løste = kommentarer.filter((a) => a.status === 'løst')

  return (
    <div className="liste">
      <div className="sammendrag">
        <div>
          <div className="tall">{åpne.length}</div>
          <div className="etikett">åpne</div>
        </div>
        <div>
          <div className="tall">{løste.length}</div>
          <div className="etikett">løste</div>
        </div>
        <div>
          <div className="tall">{notat.length}</div>
          <div className="etikett">notat</div>
        </div>
        <div>
          <div className="tall">{annotations.length}</div>
          <div className="etikett">totalt</div>
        </div>
      </div>

      {onVisLøsteIKartet && løste.length > 0 && (
        <label className="avkryss">
          <input
            type="checkbox"
            checked={!!visLøsteIKartet}
            onChange={(e) => onVisLøsteIKartet(e.target.checked)}
          />
          Vis løste i kartet
        </label>
      )}

      {(
        [
          ['Åpne kommentarer', åpne],
          ['Løste kommentarer', løste],
          ['Notat', notat],
        ] as const
      ).map(([tittel, rader]) =>
        rader.length === 0 ? null : (
          <section key={tittel}>
            <h2 className="gruppe-tittel">
              {tittel} ({rader.length})
            </h2>
            {sortAnnotations(rader).map((annotation) => {
              const pil = annotation.geometry.kind === 'pil'
              const strekk = annotation.geometry.kind === 'strekk'
              const notatrad = erNotat(annotation)
              const løst = !notatrad && annotation.status === 'løst'
              const lengde = arrowLengthM(annotation.geometry, mapScale)
              const kode = annotation.controlId
                ? controlLabel?.(annotation.controlId)
                : undefined
              return (
                <button
                  key={annotation.id}
                  className="rad"
                  aria-current={annotation.id === valgt ? 'true' : undefined}
                  onClick={() => onSelect(annotation.id)}
                >
                  <span
                    className={`kommentar-ikon${notatrad ? ' notat' : ''}${løst ? ' løst' : ''}`}
                    aria-hidden="true"
                  >
                    {notatrad ? (
                      <NotebookPen />
                    ) : pil ? (
                      <MoveUpRight />
                    ) : strekk ? (
                      <Spline />
                    ) : (
                      <MessageSquare />
                    )}
                  </span>
                  <span className="tekst">
                    {/* Et utkast uten tekst kan ligge her når det nettopp er
                        satt, og skal si hva det er framfor å være en tom rad. */}
                    {annotation.text.trim()
                      ? preview(annotation.text)
                      : notatrad
                        ? 'Notat uten tekst'
                        : pil
                          ? 'Pil uten tekst'
                          : 'Kommentar uten tekst'}
                    <small>
                      {annotation.by ?? 'Ukjent'} ·{' '}
                      {tidspunkt(lastActivity(annotation))}
                      {kode ? ` · post ${kode}` : ''}
                      {lengde !== null ? ` · ${Math.round(lengde)} m` : ''}
                      {annotation.replies.length > 0
                        ? ` · ${annotation.replies.length} svar`
                        : ''}
                    </small>
                  </span>
                </button>
              )
            })}
          </section>
        ),
      )}

      {annotations.length === 0 && (
        <p className="hjelp">
          Ingen kommentarer ennå. Sett en kommentar eller tegn en pil i kartet med
          knappene nede til høyre, eller skriv en kommentar eller et notat på en
          post.
        </p>
      )}
    </div>
  )
}

/** Kort dato og klokkeslett, som i kommentarpanelet. */
function tidspunkt(iso: string): string {
  return new Date(iso).toLocaleString('nb-NO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
