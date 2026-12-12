import { useMemo, useState } from 'react'
import { ArkHank } from './Ark'
import { lastNedFil, norskDato } from '../lib/eksport'
import { mmToWgs84 } from '../lib/geo'
import {
  endringerGeoJson,
  endringerGpx,
  endringsposter,
  kartkommentarer,
  symbolnavnFra,
  type Rapportvalg,
} from '../lib/kartendringsrapport'
import type { lesOcadFil as LesOcadFil } from '../lib/ocadLes'
import { erOmap, lesOmapFil, type OmapKart } from '../lib/omapLes'
import type { Annotation } from '../lib/annotations'
import { fileNameSafe, medDato, type MapRevision } from '../lib/revisions'
import type { RapportKart } from '../lib/trykk/kartendringsPdf'
import type { Georef } from '../lib/types'

type Filslag = 'pdf' | 'gpx' | 'geojson'

type Lest = Awaited<ReturnType<typeof LesOcadFil>> | OmapKart

const antallI = (v: MapRevision) =>
  (v.endringer?.nye.length ?? 0) + (v.endringer?.endret.length ?? 0) + (v.endringer?.slettet.length ?? 0)

/**
 * Kartendringene som filer til karttegneren.
 *
 * Hver kartversjon laget i kartredigereren har med seg hva den endret. Her
 * velges hvilke versjoner som skal med, og så lages en PDF med kartet før og
 * etter for hver endring, eller de samme endringene som GPX eller GeoJSON.
 */
export function KartendringerDialog({
  versjoner,
  kartversjoner,
  annotations,
  gjeldendeRevId,
  hentKart,
  georef,
  event,
  onClose,
}: {
  /** Kartversjonene som har endringer gjort i appen. */
  versjoner: MapRevision[]
  /** Alle kartversjonene: hver kommentar tegnes på den den ble skrevet på. */
  kartversjoner: MapRevision[]
  /** Alle lappene i arrangementet. De som gjelder kartet, kan tas med. */
  annotations: Annotation[]
  /** Kartversjonen som er i bruk: oversikten tegnes på den. */
  gjeldendeRevId: string
  hentKart: (revId: string) => Promise<ArrayBuffer | undefined>
  georef: Georef | null
  event: { title: string; eventDate: string }
  onClose: () => void
}) {
  const sortert = useMemo(() => [...versjoner].sort((a, b) => a.n - b.n), [versjoner])
  const [valgt, setValgt] = useState(() => new Set(sortert.map((v) => v.id)))
  const [lager, setLager] = useState<Filslag | null>(null)
  const [feil, setFeil] = useState<string | null>(null)

  const fraFelt = useMemo(() => kartkommentarer(annotations), [annotations])
  const [medKommentarer, setMedKommentarer] = useState(true)

  const med = sortert.filter((v) => valgt.has(v.id))
  const antall =
    med.reduce((sum, v) => sum + antallI(v), 0) + (medKommentarer ? fraFelt.length : 0)

  const veksle = (id: string) =>
    setValgt((s) => {
      const ny = new Set(s)
      if (!ny.delete(id)) ny.add(id)
      return ny
    })

  const lag = async (slag: Filslag) => {
    setLager(slag)
    setFeil(null)
    try {
      const { lesOcadFil } = await import('../lib/ocadLes')
      // Kartfilene leses én gang hver, også når flere versjoner bygger på samme.
      const lest = new Map<string, Promise<Lest | null>>()
      const les = (revId: string) => {
        let l = lest.get(revId)
        if (!l) {
          l = hentKart(revId).then(async (buffer): Promise<Lest | null> => {
            if (!buffer) return null
            return erOmap(buffer) ? lesOmapFil(buffer) : await lesOcadFil(buffer)
          })
          lest.set(revId, l)
        }
        return l
      }

      // Kartet som er i bruk. Er det et bilde framfor en vektorfil, finnes det
      // ingen symboler å lese, og GPX og GeoJSON klarer seg uten.
      const kart = await les(gjeldendeRevId).catch(() => null)
      if (!kart && (slag === 'pdf' || med.length > 0)) {
        throw new Error(
          'Kartet som er i bruk, er ikke en OCAD- eller OpenOrienteering Mapper-fil som ligger på denne enheten.',
        )
      }
      const erOmapKart = Boolean(kart && 'objekter' in kart)
      const målestokk =
        (kart
          ? erOmapKart
            ? (kart as OmapKart).crs.scale
            : Number((kart as Awaited<ReturnType<typeof LesOcadFil>>).getCrs().scale)
          : 0) || 10000
      const navn = symbolnavnFra(
        kart && !erOmapKart
          ? ((kart as Awaited<ReturnType<typeof LesOcadFil>>).symbols as unknown as {
              symNum: number
              number?: string
              description?: string
            }[])
          : [],
      )
      const poster = endringsposter(med.map((v) => ({ n: v.n, endringer: v.endringer! })))
      const kommentarer = medKommentarer
        ? kartkommentarer(annotations, poster.length + 1, kartversjoner)
        : []
      const filnavn = `${medDato(event.eventDate, fileNameSafe(event.title))} kartendringer`
      const gjeldendeFil = versjoner.find((v) => v.id === gjeldendeRevId)?.fileName

      if (slag === 'pdf') {
        const før = new Map<number, RapportKart>()
        const etter = new Map<number, RapportKart>()
        for (const v of med) {
          const e = await les(v.id)
          if (!e) throw new Error(`Kartfila for v${v.n} ligger ikke på denne enheten.`)
          etter.set(v.n, e as unknown as RapportKart)
          // Uten kartet det bygger på vises det nye i begge rutene. Merket står
          // der objektet var, så endringen kan fortsatt leses.
          før.set(v.n, ((await les(v.endringer!.basis)) ?? e) as unknown as RapportKart)
        }
        // Kartet hver kommentar ble skrevet på. Finnes ikke fila her, eller er
        // kartet et bilde, tegnes kommentaren på kartet som er i bruk.
        const kommentarkart = new Map<string, { kart: RapportKart; n: number }>()
        for (const id of new Set(kommentarer.map((k) => k.kartversjon))) {
          const v = id ? kartversjoner.find((r) => r.id === id) : undefined
          if (!v || v.raster) continue
          const k = await les(v.id).catch(() => null)
          if (k) kommentarkart.set(v.id, { kart: k as unknown as RapportKart, n: v.n })
        }
        const { kartendringsPdf } = await import('../lib/trykk/kartendringsPdf')
        const pdf = await kartendringsPdf({
          tittel: event.title,
          undertittel: [
            gjeldendeFil,
            med.length > 0 ? `kartversjon ${med.map((v) => `v${v.n}`).join(', ')}` : null,
            norskDato(new Date()),
          ]
            .filter(Boolean)
            .join(' · '),
          poster,
          kommentarer,
          gjeldende: kart as unknown as RapportKart,
          gjeldendeNr: kartversjoner.find((r) => r.id === gjeldendeRevId)?.n,
          kommentarkart: (k) => (k.kartversjon ? kommentarkart.get(k.kartversjon) : undefined),
          kart: (post, tilstand) => (tilstand === 'før' ? før : etter).get(post.versjon!)!,
          målestokk,
          navn,
          posisjon: georef
            ? (x, y) => {
                const { lat, lon } = mmToWgs84(georef, x, y)
                return `${lat.toFixed(5)}, ${lon.toFixed(5)}`
              }
            : undefined,
        })
        lastNedFil(
          new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
          `${filnavn}.pdf`,
        )
        return
      }

      if (!georef) throw new Error('Kartet må være georeferert eller kalibrert først.')
      const rapport: Rapportvalg = {
        tittel: event.title,
        målestokk,
        navn,
        tilWgs84: (x, y) => mmToWgs84(georef, x, y),
        tid: new Date().toISOString(),
      }
      if (slag === 'gpx') {
        lastNedFil(
          new Blob([endringerGpx(poster, rapport, kommentarer)], { type: 'application/gpx+xml' }),
          `${filnavn}.gpx`,
        )
      } else {
        lastNedFil(
          new Blob([endringerGeoJson(poster, rapport, kommentarer)], { type: 'application/geo+json' }),
          `${filnavn}.geojson`,
        )
      }
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lage fila.')
    } finally {
      setLager(null)
    }
  }

  const ingen = antall === 0 || lager !== null

  return (
    <div className="overlegg" onClick={lager ? undefined : onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label="Kartendringer til karttegneren"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={lager ? () => {} : onClose} />
        <h2>Kartendringer til karttegneren</h2>
        <p className="hjelp">
          Det som er tegnet, flyttet og slettet i kartredigereren, og kommentarene fra felt som
          gjelder kartet, som filer karttegneren kan ta med ut. Numrene er de samme i alle
          filene.
        </p>
        {sortert.map((v) => (
          <label className="avkryss" key={v.id}>
            <input
              type="checkbox"
              checked={valgt.has(v.id)}
              disabled={lager !== null}
              onChange={() => veksle(v.id)}
            />
            <span>
              Kartversjon v{v.n}
              <small>
                {v.endringer!.slettet.length} slettet, {v.endringer!.endret.length} endret,{' '}
                {v.endringer!.nye.length} nye · {norskDato(new Date(v.at))}
                {v.by ? ` · ${v.by}` : ''}
              </small>
            </span>
          </label>
        ))}
        {fraFelt.length > 0 ? (
          <label className="avkryss">
            <input
              type="checkbox"
              checked={medKommentarer}
              disabled={lager !== null}
              onChange={(e) => setMedKommentarer(e.target.checked)}
            />
            <span>
              Kommentarer fra felt
              <small>
                {fraFelt.length} {fraFelt.length === 1 ? 'lapp' : 'lapper'} merket «Gjelder kartet»
              </small>
            </span>
          </label>
        ) : (
          <p className="hjelp">
            Kommentarer og notater i kartet kan også tas med: åpne lappen og kryss av «Gjelder
            kartet».
          </p>
        )}
        {!georef && (
          <p className="hjelp">
            GPX og GeoJSON trenger at kartet er georeferert eller kalibrert. Det gjøres under
            Kalibrering. PDF-en kan lages uten.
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
  )
}
