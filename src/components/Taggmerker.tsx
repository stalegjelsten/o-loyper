import { Square, SquareCheck } from 'lucide-react'
import { norskTid } from '../lib/eksport'
import { erViktigTagg, type Gjøremål } from '../lib/tagger'

/**
 * Taggene på en post, som merker.
 *
 * Et gjøremål («Trenger bukk») har en rute foran seg: tom så lenge det
 * gjenstår, huket av når det er ordnet. Med `onOrdnet` er merket en bryter, så
 * den som har bygget det som skulle bygges, sier fra der taggen står.
 */
export function Taggmerker({
  tagger,
  gjøremål,
  liten = false,
  onOrdnet,
}: {
  tagger: string[]
  gjøremål: Gjøremål[]
  /** Kompakt, til en rad i en tabell. */
  liten?: boolean
  onOrdnet?: (navn: string, ordnet: boolean) => void
}) {
  if (tagger.length === 0) return null
  return (
    <ul className={liten ? 'taggrad liten' : 'taggrad'} aria-label="Tagger">
      {tagger.map((navn) => {
        const mål = gjøremål.find((g) => g.navn === navn)
        if (!mål) {
          return (
            <li key={navn} className={erViktigTagg(navn) ? 'tagg viktig' : 'tagg'}>
              {navn}
            </li>
          )
        }
        const ordnet = Boolean(mål.ordnet)
        const Rute = ordnet ? SquareCheck : Square
        const klasse = `tagg gjøremål${ordnet ? ' ordnet' : ''}`
        const hvem = mål.ordnet
          ? `Ordnet ${[mål.ordnet.by && `av ${mål.ordnet.by}`, norskTid(mål.ordnet.at)].filter(Boolean).join(', ')}`
          : 'Må ordnes før løpet'
        return (
          <li key={navn}>
            {onOrdnet ? (
              <button
                className={klasse}
                aria-pressed={ordnet}
                aria-label={`${navn}: ${ordnet ? 'ordnet' : 'gjenstår'}`}
                title={`${hvem}. Trykk for å ${ordnet ? 'åpne det igjen' : 'merke det som ordnet'}.`}
                // Merket står i rader som selv tar imot trykk.
                onClick={(e) => {
                  e.stopPropagation()
                  onOrdnet(navn, !ordnet)
                }}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <Rute aria-hidden="true" />
                {navn}
              </button>
            ) : (
              <span className={klasse} title={hvem}>
                <Rute aria-hidden="true" />
                {navn}
                <span className="skjult">{ordnet ? ' (ordnet)' : ' (gjenstår)'}</span>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
