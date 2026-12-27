import { useCallback, useMemo, useState } from 'react'
import { alleVarianter, harGafling } from '../lib/gafling'
import { greinsteder, jevntUtvalg } from '../lib/gaflingsvalg'
import { MAKS_LISTELØPERE, type Listeløper, type Løperlister } from '../lib/loperliste'
import type { EventData } from '../lib/types'
import { Dialog } from './Dialog'
import { Løperliste } from './Loperliste'

const INGEN: Listeløper[] = []

/**
 * Løperne i en gaflet løype og gaflingen hver av dem skal løpe
 * (`StoredEvent.løperlister`). Åpnes fra Løyper og Utskrift, med løypene slik
 * de står i utkastet, så en ny grein kan deles ut med en gang.
 */
export function LøperlisteDialog({
  event,
  løypeId,
  lister,
  onLøpere,
  onLukk,
}: {
  event: EventData
  /** Løypa som vises først. */
  løypeId: string | null
  lister: Løperlister | undefined
  onLøpere: (løypeId: string, løpere: Listeløper[]) => void
  onLukk: () => void
}) {
  const gaflede = useMemo(() => event.courses.filter(harGafling), [event])
  const [valgt, setValgt] = useState(løypeId)
  const løype = gaflede.find((l) => l.id === valgt) ?? gaflede[0]
  const varianter = useMemo(() => (løype ? alleVarianter(event, løype) : []), [event, løype])
  const koder = useMemo(() => varianter.map((v) => v.kode), [varianter])
  const utvalg = useCallback(
    (antall: number) => {
      const med = jevntUtvalg(varianter, greinsteder(løype!), antall)
      return koder.filter((k) => med.has(k))
    },
    [varianter, løype, koder],
  )
  if (!løype) return null
  return (
    <Dialog label={`Løpere og gaflinger for ${løype.name}`} className="løperliste-dialog" onClose={onLukk} lukkPåBakgrunn={false}>
      <h2>Løpere og gaflinger · {løype.name}</h2>
      <p className="hjelp">
        Hvem som løper hvilken gafling. Lista følger med når du lager kart til løperne i Utskrift, et løp under «Løp med
        klokka» eller IOF XML-fila til tidtakersystemet.
      </p>
      {gaflede.length > 1 && (
        <div className="felt">
          <label htmlFor="løperliste-løype">Løype</label>
          <select id="løperliste-løype" value={løype.id} onChange={(e) => setValgt(e.target.value)}>
            {gaflede.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
                {lister?.[l.id]?.length ? ` (${lister[l.id]!.length})` : ''}
              </option>
            ))}
          </select>
        </div>
      )}
      <Løperliste
        key={løype.id}
        løpere={lister?.[løype.id] ?? INGEN}
        koder={koder}
        jevntUtvalg={utvalg}
        etappeGreiner={løype.stafett?.etappeGreiner}
        maks={MAKS_LISTELØPERE}
        filnavn={`${event.title || 'Løp'} ${løype.name} løpere`.replace(/[\\/:*?"<>|]+/g, '-')}
        onEndre={(løpere) => onLøpere(løype.id, løpere)}
      />
      <div className="knapperad fyll">
        <button className="primar" onClick={onLukk}>
          Ferdig
        </button>
      </div>
    </Dialog>
  )
}
