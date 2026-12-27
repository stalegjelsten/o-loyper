import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Valgknapper } from './LoypeleggerLayoutPaneler'

/** Veiene på strekket som er valgt i verktøyet «Veivalg», i meter. */
export interface Veilengder {
  luft: number
  beste?: number
  lovlig?: number
  /** Kartet viser ingen lovlig vei. */
  ingen?: boolean
}

/**
 * Valgene i verktøyet «Veivalg»: strekket det tegnes på, hvor lange veiene er,
 * og det som kan gjøres med veien som er framme. Tegningen gjøres i kartet.
 */
export function Veivalgslinje({
  navn,
  lengder,
  slag,
  onSlag,
  harVei,
  egen,
  tegner,
  regner,
  uten,
  onForrige,
  onNeste,
  onForslag,
  onRettFram,
  onTegnPåNytt,
  onTaBort,
}: {
  /** «37–38», eller `null` når ikke noe strekk er valgt. */
  navn: string | null
  lengder: Veilengder | null
  slag: 'beste' | 'lovlig'
  /** Bytter mellom de to veiene, når løypa måles langs den lovlige. */
  onSlag?: (slag: 'beste' | 'lovlig') => void
  harVei: boolean
  /** Den lovlige veien er tegnet for hånd. */
  egen: boolean
  tegner: boolean
  regner: { ferdig: number; av: number } | null
  /** Hvor mange strekk som ikke har et beste veivalg. */
  uten: number
  onForrige: () => void
  onNeste: () => void
  /** Bruker korteste lovlige vei som veivalg, når den er funnet. */
  onForslag?: () => void
  onRettFram?: () => void
  onTegnPåNytt?: () => void
  onTaBort?: () => void
}) {
  const m = (v: number) => `${Math.round(v)} m`
  return (
    <>
      <div className="veivalg-strekk">
        <button type="button" className="liten" onClick={onForrige} aria-label="Forrige strekk" title="Forrige strekk">
          <ChevronLeft aria-hidden="true" />
        </button>
        <strong>{navn ?? 'Velg strekk'}</strong>
        <button type="button" className="liten" onClick={onNeste} aria-label="Neste strekk" title="Neste strekk">
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      {onSlag && (
        <Valgknapper<'beste' | 'lovlig'>
          navn="Tegn"
          verdi={slag}
          valg={[
            ['beste', 'Beste veivalg'],
            ['lovlig', 'Lovlig vei'],
          ]}
          onChange={onSlag}
        />
      )}
      {lengder && (
        <span className="veivalg-lengder" role="status">
          {[
            lengder.beste !== undefined && `beste ${m(lengder.beste)}`,
            lengder.ingen ? 'ingen lovlig vei i kartet' : lengder.lovlig !== undefined && `lovlig ${m(lengder.lovlig)}`,
            `luftlinje ${m(lengder.luft)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      )}
      {!lengder && (
        <span className="veivalg-lengder">
          {regner
            ? `Finner lovlige veier: ${regner.ferdig} av ${regner.av} …`
            : uten > 0
              ? `${uten} strekk uten veivalg`
              : 'Alle strekkene har veivalg'}
        </span>
      )}
      {navn && (
        <div className="knapperad">
          {onForslag && (
            <button type="button" className="liten" onClick={onForslag}>
              Bruk lovlig vei
            </button>
          )}
          {onRettFram && !harVei && slag === 'beste' && (
            <button type="button" className="liten" onClick={onRettFram}>
              Rett fram
            </button>
          )}
          {onTegnPåNytt && (harVei || slag === 'lovlig') && !tegner && (
            <button type="button" className="liten" onClick={onTegnPåNytt}>
              {harVei ? 'Tegn på nytt' : 'Tegn veien'}
            </button>
          )}
          {onTaBort && harVei && (slag === 'beste' || egen) && (
            <button type="button" className="liten" onClick={onTaBort}>
              {slag === 'beste' ? 'Ta bort' : 'Bruk appens vei'}
            </button>
          )}
        </div>
      )}
    </>
  )
}
