export const CLIP_MARGIN_M = 500
import {
X
} from 'lucide-react'
import { useRef,useState,type ReactNode } from 'react'
import type { StoredEvent } from '../lib/db'
import * as db from '../lib/db'
import {
synthToMm,
synthToWorld
} from '../lib/geo'
import {
type Boks
} from '../lib/layoutverktoy'
import { finnFerdigkart, huskFerdigkart } from '../lib/ferdigkart'
import { erLåst } from '../lib/kartfilrett'
import { crsLabel } from '../lib/ocadGeoref'
import { loadOcadMap,type ClipBox,type OcadMapResult } from '../lib/ocadMap'
import { GAMMEL_OMAP_FEIL,omapFormat } from '../lib/omapLes'
import { loadOmapMap } from '../lib/omapMap'
import { lastRasterkart,rasterformat } from '../lib/rasterkart'
import {
type Revision
} from '../lib/revisions'

// Tunge sekundærvisninger og dialoger lastes først når de åpnes, så
// førstegangslasting og minnebruk ved oppstart holdes nede på mobil.
import type {
EventData,
Georef
} from '../lib/types'


/**
 * Én linje som forklarer hvorfor GPS-posisjonen eventuelt ikke vises.
 * Meldingene er gjensidig utelukkende, så de ikke legger seg oppå hverandre.
 */
export function kartMelding(
  georef: Georef | null,
  gps: GeolocationPosition | null,
  gpsError: string | null,
  fersk: boolean,
  /** Om GPS-en er startet. Før det er det ingenting å vente på, se lib/gpsbehov.ts. */
  startet: boolean,
): string | null {
  if (!georef) return 'Kartet er ikke kalibrert — GPS vises ikke'
  if (!startet) return null
  if (gpsError) return `Ingen GPS: ${gpsError}`
  if (gps && !fersk) return 'GPS-posisjonen er gammel — venter på en ny …'
  if (!gps) {
    return georef.kind === 'projeksjon'
      ? `Georeferert som ${crsLabel(georef)} — venter på GPS …`
      : 'Venter på GPS-posisjon …'
  }
  return null
}

/**
 * Leser kartet til en kartversjon, uansett om det er en OCAD-fil eller et bilde.
 *
 * Et bilde vet ikke selv hvor det ligger; plasseringen står på versjonen, se
 * lib/rasterkart.ts. Klippingen gjelder bare OCAD-kart — der er det objektene
 * utenfor løypeområdet som koster minne, mens et bilde er like stort uansett.
 */
/** Kartets diagonal i terrenget, i meter, eller null når målestokken er ukjent. */
export function kartdiagonalM(mapData: OcadMapResult): number | null {
  if (!(mapData.crs.scale > 0)) return null
  const [v, s, ø, n] = mapData.bounds
  const [x0, y0] = synthToWorld(v, s, mapData.crs)
  const [x1, y1] = synthToWorld(ø, n, mapData.crs)
  return Math.hypot(x1 - x0, y1 - y0)
}

export async function lesKart(
  mapRevId: string,
  clip: ClipBox | undefined,
  /** Av for et kart som bare åpnes én gang, som i sammenligningen. */
  husk = true,
): Promise<OcadMapResult> {
  // Er kartet regnet ut før, er det nok å hente det (lib/ferdigkart.ts). En
  // låst kartfil skal ikke ligge på enheten, heller ikke som trekanter.
  const kanHuskes = async () => {
    const rev = await db.getRevision(mapRevId)
    return rev?.kind === 'kart' && !rev.raster && !erLåst(rev)
  }
  const huskes = await kanHuskes()
  const ferdig = huskes ? await finnFerdigkart(mapRevId, clip) : null
  if (ferdig) return sjekkKart(ferdig)

  const mapRow = await db.getMap(mapRevId)
  if (!mapRow) throw new Error('Fant ikke kartfila for arrangementet.')
  // IndexedDB returnerer alltid en fersk buffer-kopi, så den kan overføres
  // direkte til workeren uten å doble RAM-toppen med `.slice(0)`.
  const mapData = await lesKartbuffer(mapRow.buffer, () => db.getRevision(mapRevId), clip)
  if (husk && huskes) void huskFerdigkart(mapRevId, clip, mapData, kanHuskes)
  return mapData
}

/**
 * Leser kartfila i `buffer`, som kan overføres til arbeideren (og da ikke kan
 * brukes etterpå). `kartversjon` gir georefereringen til et bildekart.
 */
export async function lesKartbuffer(
  buffer: ArrayBuffer,
  kartversjon: () => Promise<Revision | undefined>,
  clip: ClipBox | undefined,
): Promise<OcadMapResult> {
  if (rasterformat(buffer)) {
    const rev = await kartversjon()
    if (rev?.kind !== 'kart' || !rev.raster) {
      throw new Error(
        'Kartet er et bilde som ikke er georeferert. Last det opp på nytt og pek ut punktene.',
      )
    }
    return lastRasterkart(buffer, rev.raster)
  }
  const omap = omapFormat(buffer)
  if (omap === 'gammel') throw new Error(GAMMEL_OMAP_FEIL)
  if (omap === 'xml') {
    return sjekkKart(await loadOmapMap(buffer, clip))
  }
  return sjekkKart(await loadOcadMap(buffer, clip))
}

/**
 * Leser en kartfil som ikke er lastet opp, til sammenligningen. Bufferet
 * kopieres, så det kan lastes opp etterpå. Et bilde vet ikke hvor det ligger
 * før det er georeferert, og kan derfor ikke sammenlignes før det er tatt i bruk.
 */
export async function lesKartfil(buffer: ArrayBuffer): Promise<OcadMapResult> {
  if (rasterformat(buffer)) {
    throw new Error(
      'Et bildekart må georefereres før det kan sammenlignes. Ta det i bruk først, så kan versjonene sammenlignes.',
    )
  }
  const omap = omapFormat(buffer)
  if (omap === 'gammel') throw new Error(GAMMEL_OMAP_FEIL)
  return sjekkKart(
    omap === 'xml' ? await loadOmapMap(buffer.slice(0)) : await loadOcadMap(buffer.slice(0)),
  )
}

/**
 * Stanser et kart uten gyldig utstrekning før det når MapLibre.
 *
 * Et kart uten objekter, eller med koordinater som ikke lar seg regne om,
 * ville ellers gitt den ene feilen etter den andre om lengde- og breddegrad
 * fra kartvisningen — uten å si noe om hva som er galt med fila.
 */
export function sjekkKart(mapData: OcadMapResult): OcadMapResult {
  if (!mapData.bounds.every(Number.isFinite)) {
    throw new Error(
      mapData.objectCount === 0
        ? 'Kartfila er tom.'
        : 'Kartfila har ingen objekter med gyldige koordinater, så kartet kan ikke vises.',
    )
  }
  return mapData
}

/** Utsnittet kan ikke dras mindre enn dette, i millimeter på kartet. */
export const MINSTE_KROPP_MM = 10

/** Om to rektangler står på samme sted, med litt slingringsmonn for avrunding. */
export function sammeBoks(a: Boks, b: Boks): boolean {
  const nær = (x: number, y: number) => Math.abs(x - y) < 1e-6
  return nær(a.minX, b.minX) && nær(a.minY, b.minY) && nær(a.maxX, b.maxX) && nær(a.maxY, b.maxY)
}

/** Mens et område åpnes. `hode` er toppbaren, så fanene står der også da. */
export const lasterVisning = (hode?: ReactNode) => (
  <div className="app">
    {hode}
    <div className="innhold">
      <div className="midtstilt">
        <div className="laster">
          <div className="snurr" />
          <span>Åpner …</span>
        </div>
      </div>
    </div>
  </div>
)

/**
 * Området kartet klippes til: utsnittet løypeleggeren har beskåret kartet til,
 * eller ellers alle postene med god margin rundt.
 */
export function clipFor(
  event: EventData,
  kropp: StoredEvent['kartkropp'],
): ClipBox | undefined {
  if (kropp) return { ...kropp, marginM: 0 }
  const pts = event.controls
  if (pts.length === 0) return undefined
  return {
    minX: Math.min(...pts.map((p) => p.x)),
    minY: Math.min(...pts.map((p) => p.y)),
    maxX: Math.max(...pts.map((p) => p.x)),
    maxY: Math.max(...pts.map((p) => p.y)),
    marginM: CLIP_MARGIN_M,
  }
}

/**
 * Størrelsen på hele kartet i terrenget, eller `null` når kartet er lest med et
 * utsnitt (`clipFor`): da er utstrekningen bare den til utsnittet.
 */
export function helKartstørrelseM({
  mapData,
  kartLestMed,
  courseRev,
}: {
  mapData: Pick<OcadMapResult, 'bounds' | 'crs' | 'bilder'>
  kartLestMed?: StoredEvent['kartkropp'] | 'hele'
  courseRev: { event: EventData }
}): { bredde: number; høyde: number } | null {
  if (!mapData.bilder && kartLestMed !== 'hele' && clipFor(courseRev.event, kartLestMed)) return null
  const [v, sør, ø, n] = mapData.bounds
  const [x0, y0] = synthToMm(v, sør, mapData.crs)
  const [x1, y1] = synthToMm(ø, n, mapData.crs)
  const s = (mapData.crs.scale || courseRev.event.mapScale) / 1000
  const bredde = Math.abs(x1 - x0) * s
  const høyde = Math.abs(y1 - y0) * s
  return bredde > 0 && høyde > 0 ? { bredde, høyde } : null
}

/** En kartfil som ikke kunne leses da arrangementet ble åpnet. */
export interface Kartfeil {
  eventId: string
  /** Arrangementets navn, så meldingen sier hvilket det gjelder. */
  navn: string
  melding: string
}

/**
 * Meldingen om at kartfila ikke kunne leses, med en knapp for å velge en
 * annen fil. Det er én linje som står til den lukkes eller fila er byttet —
 * ikke et varsel som kommer igjen for hvert forsøk.
 */
export function Kartfeillinje({
  kartfeil,
  onErstatt,
  onLukk,
}: {
  kartfeil: Kartfeil
  onErstatt: (fil: File) => Promise<void>
  onLukk: () => void
}) {
  const filvalg = useRef<HTMLInputElement>(null)
  const [arbeider, setArbeider] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  const velg = async (fil: File | undefined) => {
    if (!fil) return
    setArbeider(true)
    setFeil(null)
    try {
      await onErstatt(fil)
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setArbeider(false)
    }
  }

  return (
    <div className="versjonslinje feil kartfeil" role="alert">
      <span>
        Kartet til «{kartfeil.navn}» kan ikke åpnes: {kartfeil.melding}
        {feil ? (
          <>
            <br />
            Den nye fila kunne heller ikke brukes: {feil}
          </>
        ) : (
          ' Er det kanskje løypefila som er lastet opp som kart? Velg den riktige kartfila, så blir den en ny kartversjon.'
        )}
      </span>
      <input
        ref={filvalg}
        type="file"
        accept=".ocd,.omap,.xmap"
        hidden
        onChange={(e) => {
          const fil = e.target.files?.[0]
          e.target.value = ''
          void velg(fil)
        }}
      />
      <button
        className="primar"
        disabled={arbeider}
        onClick={() => filvalg.current?.click()}
      >
        {arbeider ? 'Leser kartet …' : 'Erstatt kartfila'}
      </button>
      <button className="lukk" onClick={onLukk} aria-label="Lukk meldingen">
        <X aria-hidden="true" />
      </button>
    </div>
  )
}

/** Vertsnavnet i en adresse, til å si hvor noe lastes opp. */
export function vertsnavn(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

