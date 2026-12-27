import { useState } from 'react'
import { erOffentlig, type Klokkeløp } from '../lib/klokkelop'

/**
 * Oppslaget til samlingsplassen (`lib/trykk/oppslagPdf.ts`): hva som står på
 * arket, og om gaflingene som er fordelt, skal være med.
 */
export function KlokkelopOppslag({
  løp,
  over,
  jobber,
  onLag,
}: {
  løp: Klokkeløp
  /** Koden er gått ut, så ingen kan bli med. */
  over: boolean
  jobber: boolean
  onLag: (gaflinger: boolean) => void
}) {
  // Av hver gang: det er navn på et sted alle kan se dem.
  const [gaflinger, setGaflinger] = useState(false)
  const tildelt = løp.tildeling?.length ?? 0
  return (
    <div className="klokkelop-oppslag">
      <p className="hjelp">
        Et A4-ark til samlingsplassen, med koden, hvordan løperne kommer i gang, løypene og en
        QR-kode til resultatsida. Alle som ser arket, kan bli med i løpet.
        {erOffentlig(løp) ? '' : ' Resultatsida er bare for dem som er logget inn, og det står på arket.'}
      </p>
      {tildelt > 0 ? (
        <div className="felt">
          <label className="avkryss">
            <input type="checkbox" checked={gaflinger} onChange={(e) => setGaflinger(e.target.checked)} />
            Ta med gaflingene ({tildelt} {tildelt === 1 ? 'løper' : 'løpere'})
          </label>
          <p className="hjelp">
            Hvem som skal løpe hvilken gafling, etter navnet, på egne ark bak. Navnene blir synlige for
            alle som går forbi.
          </p>
        </div>
      ) : (
        løp.løyper.some((l) => l.gafling) && (
          <p className="hjelp">
            Fordeler du gaflingene på løperne under «Innstillinger», kan lista være med på oppslaget.
          </p>
        )
      )}
      <div className="knapperad">
        <button className="primar" disabled={jobber || over} onClick={() => onLag(gaflinger && tildelt > 0)}>
          Lag oppslaget (PDF)
        </button>
      </div>
      <p className="hjelp">
        {over
          ? 'Koden er gått ut. Åpne løpet igjen under «Innstillinger» først.'
          : 'Endrer du navnet, når koden går ut eller hvem som ser resultatene, må du lage arket på nytt.'}
      </p>
    </div>
  )
}
