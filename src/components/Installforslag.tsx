import { Share, Smartphone, X } from 'lucide-react'
import { appnavn } from '../lib/appnavn'
import { useInstallforslag } from '../lib/installering'

/**
 * Forslaget øverst på startsida om å legge appen på telefonen
 * (`lib/installering.ts`). Vises bare på en telefon eller et nettbrett som
 * ikke alt har appen installert.
 */
export function Installforslag() {
  const { slag, installer, avvis } = useInstallforslag()
  if (!slag) return null
  const navn = appnavn()

  return (
    <aside className="installforslag" aria-label={`Installer ${navn}`}>
      <Smartphone className="installforslag-ikon" aria-hidden="true" />
      <div className="installforslag-tekst">
        <strong>Legg {navn} på telefonen</strong>
        <p>
          Da åpnes den fra hjemskjermen i fullskjerm, uten nettleserlinja, og virker uten dekning.
          Kartene, løpene og det du ikke har fått sendt, blir liggende: nettleseren rydder ikke bort
          det en installert app har lagret.
        </p>
        {slag === 'ios' && (
          <p>
            Trykk på Del-knappen <Share className="installforslag-del" aria-label="Del" /> og velg
            «Legg til på Hjem-skjerm».
          </p>
        )}
        <div className="installforslag-knapper">
          {slag === 'knapp' && (
            <button type="button" className="primar" onClick={() => void installer()}>
              Installer
            </button>
          )}
          <button type="button" onClick={avvis}>
            {slag === 'knapp' ? 'Ikke nå' : 'Ok'}
          </button>
        </div>
      </div>
      <button type="button" className="installforslag-lukk" onClick={avvis} aria-label="Lukk">
        <X aria-hidden="true" />
      </button>
    </aside>
  )
}
