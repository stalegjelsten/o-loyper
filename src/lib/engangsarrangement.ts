import * as db from './db'
import {
  ENGANGSBILDE_MAKS_PIKSLER,
  type Engangsløype,
  type Engangsløypedata,
  engangsløyper,
  erLøypeId,
  heleKartet,
  mapantUtsnitt,
  MAKS_ENGANGSBILDE_BYTE,
} from './engangsloype'
import { mmToWgs84 } from './geo'
import { bildestørrelse, plasserMedHjørner, plasserMedWorldfil, rasterDpi, rasterformat } from './rasterkart'
import type { Paatrykk } from './kartnorm'
import { omapFormat } from './omapLes'
import { parsePpen } from './ppen'
import { fileNameSafe } from './revisions'
import { type Engangsbestilling, hentEngangskart, sendEngangsbilde, sendEngangsløyper, type ServerConfig } from './server'
import type { Engangsvalg } from './trykk/engangsbilder'
import type { Sidevalg } from './trykk/loypePdf'
import type { Arkivkartbilde, Utskriftsmotor } from './trykk/utskriftMotor'
import type { EventData, Georef, Rasterplassering } from './types'
import { byggUtkastPpen } from './utkast'

/** Navnet på løypa et engangsarrangement lages med, når kartarkivet ikke har gitt noe. */
export const ENGANGSLØYPE_NAVN = 'Løype 1'

/**
 * Arrangementet på enheten for en engangsløype (`lib/engangsloype.ts`): kartet
 * fra kartarkivet (låst, `MapRevision.låst`), en løypefil med én tom løype
 * (`loypenavn` fra kartarkivet, ellers `ENGANGSLØYPE_NAVN`), dagens dato og tittelen kartarkivet ga, og bare
 * Løyper (`moduler`). Løypeleggeren åpnes med den løypa valgt, så postene
 * havner i løypa med en gang. Det deles aldri.
 */
export function lagEngangsarrangement(
  bestilling: Engangsbestilling,
  kartfil: ArrayBuffer,
  by: string | undefined,
  /** Når kartet er et bilde: plasseringen, og filnavnet med etternavnet. */
  bilde?: { raster: Rasterplassering; filnavn: string },
): Promise<db.StoredEvent> {
  const tittel = bestilling.tittel.trim() || 'Engangsløype'
  const navn = fileNameSafe(tittel) || 'engangsloype'
  const kartnavn = bilde?.filnavn ?? `${navn}.${omapFormat(kartfil) === 'xml' ? 'omap' : 'ocd'}`
  const tekst = byggUtkastPpen(
    tittel,
    { courses: [{ name: bestilling.loypenavn?.trim() || ENGANGSLØYPE_NAVN, classes: [] }] },
    undefined,
    kartnavn,
    bilde ? { målestokk: bilde.raster.ramme.scale, dpi: rasterDpi(bilde.raster) } : undefined,
  )
  const { spor, stemplinger } = bestilling
  return db.createEvent({
    title: tittel,
    // I dag, i lokal tid.
    eventDate: new Date().toLocaleDateString('sv-SE'),
    event: parsePpen(tekst),
    courseFileName: `${navn}.ppen`,
    courseBuffer: new TextEncoder().encode(tekst).buffer as ArrayBuffer,
    mapFileName: kartnavn,
    mapBuffer: kartfil,
    ...(bilde ? { raster: bilde.raster } : {}),
    by,
    moduler: ['løyper'],
    ...(bestilling.kart ? { arkivkart: bestilling.kart } : {}),
    engangsløype: {
      id: bestilling.id,
      tilbake: bestilling.tilbake,
      laget: new Date().toISOString(),
      ...(spor ? { spor } : {}),
      ...(spor && stemplinger ? { stemplinger, klokkeavvik: stemplinger.klokkeavvik } : {}),
      ...(spor && stemplinger && bestilling.auto ? { auto: true } : {}),
    },
  })
}

/**
 * Kartet til en engangsløype på eget kart (`Engangsbestilling.egetKart`):
 * fila fra kartarkivet utenfor (et bilde, som plasseres med hjørnene og
 * målestokken, eller en OCAD-fil), eller MapAnt-flisene rundt sporet. Gir
 * fila og, for et bilde, plasseringen. `framdrift` får hvor langt
 * flisene har kommet.
 */
export async function hentEgetKart(
  server: ServerConfig,
  bestilling: Engangsbestilling,
  framdrift?: (tekst: string) => void,
): Promise<{ kartfil: ArrayBuffer; bilde?: { raster: Rasterplassering; filnavn: string } }> {
  const k = bestilling.egetKart
  if (!k) throw new Error('Bestillingen har ikke noe eget kart.')
  const navn = fileNameSafe(bestilling.tittel.trim()) || 'engangsloype'
  if (k.format === 'mapant') {
    const utsnitt = mapantUtsnitt(bestilling.spor ?? [])
    if (!utsnitt) throw new Error('MapAnt-bakgrunnen lages rundt sporet, og sporet mangler.')
    const { lagBakgrunnsbilde } = await import('./bakgrunnsbilde')
    const b = await lagBakgrunnsbilde(utsnitt, 'mapant', `${navn}.png`, (ferdig, totalt) =>
      framdrift?.(`Henter MapAnt (${ferdig} av ${totalt} fliser) …`),
    )
    const raster = plasserMedWorldfil(b.world, { bredde: b.bredde, høyde: b.høyde }, k.malestokk, b.epsg)
    return { kartfil: b.buffer, bilde: { raster: { ...raster, kilde: b.kilde }, filnavn: b.navn } }
  }
  if (!bestilling.harKart) throw new Error('Kartarkivet har ikke sendt kartfila ennå. Prøv igjen fra kartarkivet.')
  const kartfil = await hentEngangskart(server, bestilling.id)
  if (k.format === 'ocad') return { kartfil }
  const format = rasterformat(kartfil)
  if (!format) throw new Error('Kartbildet fra kartarkivet er ikke et PNG eller JPEG.')
  const størrelse = await bildestørrelse(kartfil, format)
  const raster = plasserMedHjørner(k.hjorner, størrelse, k.malestokk)
  return { kartfil, bilde: { raster, filnavn: `${navn}.${format === 'image/png' ? 'png' : 'jpg'}` } }
}

/**
 * Løypene slik de sendes til kartarkivet, med postene i WGS84 etter
 * georefereringen som gjelder, og løypa i arrangementet hver hører til.
 * En id som ikke kan stå i en adresse, får et nummer.
 */
export function engangsløyperFra(
  event: EventData,
  georef: Georef,
): { løypeId: string; løype: Engangsløypedata }[] {
  return engangsløyper(event.courses, event.controls, (x, y) => mmToWgs84(georef, x, y)).map((l, i) => ({
    løypeId: l.id,
    løype: erLøypeId(l.id) ? l : { ...l, id: `loype-${i + 1}` },
  }))
}

/** Tettheten bildene prøves i: et bilde som ikke lar seg tegne eller blir for stort, prøves tynnere. */
const PIKSELTAK = [ENGANGSBILDE_MAKS_PIKSLER, 16_000_000, 6_000_000]

/** Tegner bildet, så tynt som må til for at nettleseren skal klare det og fila ikke blir for stor. */
async function tegnBilde(motor: Utskriftsmotor, side: Sidevalg | null, georef: Georef): Promise<Arkivkartbilde> {
  if (!motor.løypebilde) throw new Error('Nettleseren kan ikke tegne kartet.')
  let feil: unknown = null
  for (const tak of PIKSELTAK) {
    try {
      const bilde = await motor.løypebilde(side, georef, tak)
      if (bilde.jpeg.length <= MAKS_ENGANGSBILDE_BYTE) return bilde
      feil = new Error('Bildet ble for stort.')
    } catch (f) {
      feil = f
    }
  }
  throw feil instanceof Error ? feil : new Error('Fikk ikke tegnet kartet.')
}

/**
 * «Send til kartarkivet»: tegner hver løype på kartet slik utskriften gjør
 * det, uten arket rundt (lib/trykk/engangsbilder.ts), laster opp bildene ett
 * for ett, og så løypene. Uten løyper sendes hele kartet uten påtrykk.
 * `framdrift` får det som skjer, til linja øverst. Kaster når noe ikke går;
 * arrangementet står da, og alt kan sendes på nytt.
 */
export async function sendEngangsløypene(o: {
  server: ServerConfig
  id: string
  event: EventData
  georef: Georef
  paatrykk: Paatrykk
  valg?: Engangsvalg
  motor: Utskriftsmotor
  framdrift: (tekst: string) => void
  /** Klokkeavviket løperen endte på, på eget kart med stemplinger. */
  klokkeavvik?: number
}): Promise<void> {
  // Utskriftsvalgene og layouten hører til utskriften, som lastes når den trengs.
  const { engangsside } = await import('./trykk/engangsbilder')
  const lagt = engangsløyperFra(o.event, o.georef)
  const liste = lagt.length > 0 ? lagt : [{ løypeId: null, løype: heleKartet() }]
  const ut: Engangsløype[] = []
  for (const [i, { løypeId, løype }] of liste.entries()) {
    const navn = løypeId === null ? 'kartet' : `«${løype.navn || løype.id}»`
    const av = liste.length > 1 ? ` (${i + 1} av ${liste.length})` : ''
    o.framdrift(`Tegner ${navn}${av} …`)
    let side: Sidevalg | null = null
    if (løypeId !== null) {
      side = engangsside(o.event, løypeId, o.paatrykk, o.valg)
      if (!side) throw new Error(`Fant ikke noe å tegne for ${navn}.`)
    }
    const bilde = await tegnBilde(o.motor, side, o.georef)
    o.framdrift(`Laster opp ${navn}${av} …`)
    const mål = await sendEngangsbilde(o.server, o.id, løype.id, bilde.jpeg)
    ut.push({ ...løype, bilde: { bredde: mål.bredde, hoyde: mål.hoyde, hjorner: bilde.hjørner } })
  }
  o.framdrift('Sender løypene …')
  await sendEngangsløyper(o.server, o.id, ut, o.klokkeavvik)
}
