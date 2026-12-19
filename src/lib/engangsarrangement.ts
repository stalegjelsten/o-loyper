import * as db from './db'
import {
  ENGANGSBILDE_MAKS_PIKSLER,
  type Engangsløype,
  type Engangsløypedata,
  engangsløyper,
  erLøypeId,
  heleKartet,
  MAKS_ENGANGSBILDE_BYTE,
} from './engangsloype'
import { mmToWgs84 } from './geo'
import type { Paatrykk } from './kartnorm'
import { omapFormat } from './omapLes'
import { parsePpen } from './ppen'
import { fileNameSafe } from './revisions'
import { type Engangsbestilling, sendEngangsbilde, sendEngangsløyper, type ServerConfig } from './server'
import type { Engangsvalg } from './trykk/engangsbilder'
import type { Sidevalg } from './trykk/loypePdf'
import type { Arkivkartbilde, Utskriftsmotor } from './trykk/utskriftMotor'
import type { EventData, Georef } from './types'
import { byggUtkastPpen } from './utkast'

/**
 * Arrangementet på enheten for en engangsløype (`lib/engangsloype.ts`): kartet
 * fra kartarkivet (låst, `MapRevision.låst`), en tom løypefil, dagens dato og
 * tittelen kartarkivet ga, og bare Løyper (`moduler`). Det deles aldri.
 */
export function lagEngangsarrangement(
  bestilling: Engangsbestilling,
  kartfil: ArrayBuffer,
  by: string | undefined,
): Promise<db.StoredEvent> {
  const tittel = bestilling.tittel.trim() || 'Engangsløype'
  const navn = fileNameSafe(tittel) || 'engangsloype'
  const kartnavn = `${navn}.${omapFormat(kartfil) === 'xml' ? 'omap' : 'ocd'}`
  const tekst = byggUtkastPpen(tittel, { courses: [] }, undefined, kartnavn)
  return db.createEvent({
    title: tittel,
    // I dag, i lokal tid.
    eventDate: new Date().toLocaleDateString('sv-SE'),
    event: parsePpen(tekst),
    courseFileName: `${navn}.ppen`,
    courseBuffer: new TextEncoder().encode(tekst).buffer as ArrayBuffer,
    mapFileName: kartnavn,
    mapBuffer: kartfil,
    by,
    moduler: ['løyper'],
    arkivkart: bestilling.kart,
    engangsløype: { id: bestilling.id, tilbake: bestilling.tilbake, laget: new Date().toISOString() },
  })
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
  await sendEngangsløyper(o.server, o.id, ut)
}
