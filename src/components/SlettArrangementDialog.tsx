import { useState } from 'react'
import { ArkHank } from './Ark'
import { Dialog } from './Dialog'

/**
 * Spør før et arrangement slettes fra startsida. Til vanlig slettes bare
 * kopien på enheten. Eieren av et arrangement på serveren (med brukere, se
 * `DELETE /api/events/:kode`) kan også slette det der: da legges det i
 * papirkurven, og er borte for alle — en administrator kan hente det tilbake
 * i 30 dager.
 *
 * `påEnheten` er usann for et kort som bare ligger på serveren: da er
 * slettingen der det eneste valget.
 */
export function SlettArrangementDialog({
  tittel,
  påEnheten,
  kanSletteFraServeren,
  onSlett,
  onAvbryt,
}: {
  tittel: string
  påEnheten: boolean
  kanSletteFraServeren: boolean
  onSlett: (fraServeren: boolean) => Promise<void>
  onAvbryt: () => void
}) {
  const [fraServeren, setFraServeren] = useState(!påEnheten)
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  const slett = async () => {
    setJobber(true)
    setFeil(null)
    try {
      await onSlett(fraServeren)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
      setJobber(false)
    }
  }

  return (
    <Dialog label={`Slett ${tittel}`} onClose={jobber ? undefined : onAvbryt}>
      <ArkHank onClose={onAvbryt} />
      <h2>Slette «{tittel}»?</h2>
      {påEnheten ? (
        <p className="hjelp">
          Arrangementet slettes fra denne enheten, med all status som ikke er sendt.
          {kanSletteFraServeren
            ? ' Det ligger også på serveren, der klubben fortsatt finner det.'
            : ' Ligger det på serveren, står det der videre for klubben.'}
        </p>
      ) : (
        <p className="hjelp">Arrangementet ligger bare på serveren.</p>
      )}
      {kanSletteFraServeren && påEnheten && (
        <label className="avkryssing">
          <input
            type="checkbox"
            checked={fraServeren}
            disabled={jobber}
            onChange={(e) => setFraServeren(e.target.checked)}
          />{' '}
          Slett også fra serveren, for alle
        </label>
      )}
      {fraServeren && (
        <p className="hjelp">
          Fra serveren er det borte for alle som har tilgang. En administrator kan hente det
          tilbake fra papirkurven i 30 dager; så slettes det for godt.
        </p>
      )}
      {feil && <p className="feil">{feil}</p>}
      <div className="knapperad fyll">
        <button onClick={onAvbryt} disabled={jobber}>
          Avbryt
        </button>
        <button className="fare" onClick={() => void slett()} disabled={jobber}>
          {jobber ? 'Sletter …' : fraServeren ? 'Slett fra serveren' : 'Slett fra enheten'}
        </button>
      </div>
    </Dialog>
  )
}
