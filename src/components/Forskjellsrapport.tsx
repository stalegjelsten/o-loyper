import { useState } from 'react'
import { X } from 'lucide-react'
import { ArkHank, Portal } from './Ark'
import { lastNedFil, norskDato } from '../lib/eksport'
import { mmToWgs84 } from '../lib/geo'
import {
  endringerGeoJson,
  endringerGpx,
  symbolnavnFra,
  type Endringspost,
} from '../lib/kartendringsrapport'
import type { Forskjell } from '../lib/kartforskjell'
import { fileNameSafe } from '../lib/revisions'
import type { RapportKart } from '../lib/trykk/kartendringsPdf'
import type { Georef } from '../lib/types'

type Filslag = 'pdf' | 'gpx' | 'geojson'

/** En forskjell som er valgt til rapporten, med kommentaren til karttegneren. */
export interface Rapportpost {
  nøkkel: string
  forskjell: Forskjell
  kommentar: string
}

/**
 * Rapporten til karttegneren, bygget av forskjellene i «Sammenlign kart».
 *
 * Det samme som «Endringer til karttegneren» lager av endringene gjort i
 * appen — PDF med før og etter for hver endring, GPX og GeoJSON med de samme
 * numrene — men av forskjellene mellom to kartfiler, de løypeleggeren har
 * valgt, og med en kommentar til hver.
 */
export function Forskjellsrapport({
  poster: valgte,
  lagPoster,
  onKommentar,
  onFjern,
  onVis,
  onClose,
  tittel,
  navnFør,
  navnEtter,
  filFør,
  filEtter,
  georef,
  etterRom,
}: {
  poster: Rapportpost[]
  /** De valgte, som poster i rapporten, i før-kartets millimeter. */
  lagPoster: () => Endringspost[]
  onKommentar: (nøkkel: string, tekst: string) => void
  onFjern: (nøkkel: string) => void
  onVis: (nøkkel: string) => void
  onClose: () => void
  tittel: string
  navnFør: string
  navnEtter: string
  filFør: () => Promise<ArrayBuffer>
  filEtter: () => Promise<ArrayBuffer>
  /** Før-kartets plassering i terrenget. Uten den lages bare PDF-en. */
  georef: Georef | null
  etterRom?: {
    punkt: (x: number, y: number) => [number, number]
    skala: number
  }
}) {
  const [lager, setLager] = useState<Filslag | null>(null)
  const [feil, setFeil] = useState<string | null>(null)

  const lag = async (slag: Filslag) => {
    setLager(slag)
    setFeil(null)
    try {
      const { lesOcadFil } = await import('../lib/ocadLes')
      const [før, etter] = await Promise.all([
        filFør().then((b) => lesOcadFil(b.slice(0))),
        filEtter().then((b) => lesOcadFil(b.slice(0))),
      ])
      type Symboler = Parameters<typeof symbolnavnFra>[0]
      // Navnene fra før-kartet, og fra etter-kartet for symboler som er nye der.
      const navn = symbolnavnFra([
        ...(etter.symbols as unknown as Symboler),
        ...(før.symbols as unknown as Symboler),
      ])
      const målestokk = Number(før.getCrs().scale) || 10000
      const poster = lagPoster()
      const filnavn = `${fileNameSafe(tittel)} kartendringer`
      if (slag === 'pdf') {
        const { kartendringsPdf } = await import('../lib/trykk/kartendringsPdf')
        const pdf = await kartendringsPdf({
          tittel,
          undertittel: [`${navnFør} → ${navnEtter}`, norskDato(new Date())].join(' · '),
          poster,
          gjeldende: før as unknown as RapportKart,
          kart: (_p, tilstand) => (tilstand === 'før' ? før : etter) as unknown as RapportKart,
          målestokk,
          navn,
          posisjon: georef
            ? (x, y) => {
                const { lat, lon } = mmToWgs84(georef, x, y)
                return `${lat.toFixed(5)}, ${lon.toFixed(5)}`
              }
            : undefined,
          etterRom,
          rutenavn: { før: `Før: ${navnFør}`, etter: `Etter: ${navnEtter}` },
        })
        lastNedFil(
          new Blob([pdf as Uint8Array<ArrayBuffer>], {
            type: 'application/pdf',
          }),
          `${filnavn}.pdf`,
        )
        return
      }
      if (!georef) throw new Error('Kartet må være georeferert eller kalibrert først.')
      const valg = {
        tittel,
        målestokk,
        navn,
        tilWgs84: (x: number, y: number) => mmToWgs84(georef, x, y),
        tid: new Date().toISOString(),
      }
      if (slag === 'gpx') {
        lastNedFil(
          new Blob([endringerGpx(poster, valg)], {
            type: 'application/gpx+xml',
          }),
          `${filnavn}.gpx`,
        )
      } else {
        lastNedFil(
          new Blob([endringerGeoJson(poster, valg)], {
            type: 'application/geo+json',
          }),
          `${filnavn}.geojson`,
        )
      }
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lage fila.')
    } finally {
      setLager(null)
    }
  }

  const ingen = valgte.length === 0 || lager !== null

  return (
    <Portal>
      <div className="overlegg forskjellsrapport-overlegg" onClick={lager ? undefined : onClose}>
        <div
          className="dialog forskjellsrapport"
          role="dialog"
          aria-label="Rapport til karttegneren"
          onClick={(e) => e.stopPropagation()}
        >
          <ArkHank onClose={lager ? () => {} : onClose} />
          <h2>Rapport til karttegneren</h2>
          <p className="hjelp">
            Forskjellene du har valgt mellom {navnFør} og {navnEtter}, med kommentaren din til hver.
            PDF-en viser kartet før og etter for hver endring; GPX og GeoJSON har de samme numrene.
          </p>
          {valgte.length === 0 && (
            <p className="hjelp">
              Ingen forskjeller er valgt ennå. Bla til en forskjell og kryss av «Med i rapporten»
              nederst i kartet.
            </p>
          )}
          <ol className="forskjellsrapport-liste">
            {valgte.map((p) => (
              <li key={p.nøkkel}>
                <div className="forskjellsrapport-topp">
                  <span className={`forskjellsrapport-art ${p.forskjell.art}`} aria-hidden="true" />
                  <button
                    className="lenkeknapp"
                    onClick={() => onVis(p.nøkkel)}
                    title="Vis i kartet"
                  >
                    {p.forskjell.hva}
                  </button>
                  <button
                    className="lukk"
                    onClick={() => onFjern(p.nøkkel)}
                    disabled={lager !== null}
                    aria-label={`Ta ut av rapporten: ${p.forskjell.hva}`}
                  >
                    <X aria-hidden="true" size={16} />
                  </button>
                </div>
                <textarea
                  rows={2}
                  placeholder="Kommentar til karttegneren (valgfritt)"
                  value={p.kommentar}
                  disabled={lager !== null}
                  onChange={(e) => onKommentar(p.nøkkel, e.target.value)}
                />
              </li>
            ))}
          </ol>
          {!georef && (
            <p className="hjelp">
              GPX og GeoJSON trenger at kartet til venstre er georeferert eller kalibrert. PDF-en
              kan lages uten.
            </p>
          )}
          {feil && <p className="feil">{feil}</p>}
          <div className="knapperad fyll">
            <button className="primar" disabled={ingen} onClick={() => void lag('pdf')}>
              {lager === 'pdf' ? 'Lager PDF …' : 'PDF'}
            </button>
            <button disabled={ingen || !georef} onClick={() => void lag('gpx')}>
              GPX
            </button>
            <button disabled={ingen || !georef} onClick={() => void lag('geojson')}>
              GeoJSON
            </button>
          </div>
          <div className="knapperad fyll">
            <button onClick={onClose} disabled={lager !== null}>
              Lukk
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
