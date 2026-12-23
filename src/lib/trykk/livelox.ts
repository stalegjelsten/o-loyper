/**
 * Løypene til Livelox: løypetrykket uten kart under, én PDF per løype, og
 * løypene som IOF XML med GPS-posisjon på postene. Og kartet: arket til
 * «Alle poster» med ramma og layouten, uten løyper, som PNG i 300 dpi med
 * world-fil og .prj, så Livelox legger det på plass uten kalibrering.
 * Kartet kan få høyderelieff (alpenglow) under seg, se relieff.ts. Det kan
 * også følge arket til en løype eller en utgave, eller et utsnitt brukeren
 * har dratt ut selv (`ark` og `eget`, se eksportutsnitt.ts), og tegnes uten
 * nordlinjer (`utenNordlinjer`), som er roligere på skjerm.
 *
 * Det er det samme Purple Pen sender når det publiserer til Livelox
 * (`PublishManager.cs`). XML-fila legger postene på plass i kartet, og PDF-ene
 * gir trykket slik det skrives ut, med kuttede ringer, forbudte områder og
 * flyttede postnumre. En .ppen har ingen georeferering, og et .ocd-kart gjør
 * Livelox om til et bilde med en gang, så den må ellers flyttes for hånd.
 *
 * Hver løype tegnes på arket den ville fått i Utskrift: det som er husket for
 * løypa på enheten, ellers arket i løypefila, ellers standardarket. Utgavene
 * er ikke med — Livelox trenger ett trykk per løype. Trykket skal ligge oppå
 * kartet slik det står, så dreining, speiling, rundt kart og maskering er
 * aldri med, og løyper som ellers deler ark, får hver sin fil.
 */
import { alleVarianter, harGafling } from '../gafling'
import { georeferertBilde, type Nedlasting } from '../georefbilde'
import { byggIofXml } from '../iofXml'
import type { Kartinfo } from '../kartinfo'
import type { Paatrykk } from '../kartnorm'
import { kartfaste } from '../layoutverktoy'
import type { Boks, EventData } from '../types'
import type { Affin } from '../worldfil'
import { eksportarkoppsett } from './eksportutsnitt'
import type { Sidevalg } from './loypePdf'
import { hentRelieff } from './relieff'
import type { Utskriftsmotor } from './utskriftMotor'
import {
  layoutForUtskrift,
  papirvalg,
  standardvalg,
  utskriftsoppsett,
  type Utskriftsvalg,
} from './utskriftsvalg'

export interface Liveloxside {
  /** Løypenavnet slik det står i XML-fila — det Livelox kjenner trykket igjen på. */
  navn: string
  side: Sidevalg
}

export interface Liveloxvalg {
  /** Utskriftsvalgene som er husket for arrangementet, nøklet som i Utskrift. */
  husket?: Record<string, Utskriftsvalg>
  kartinfo?: Kartinfo | null
  løpsdato?: string | null
  /**
   * Kartet under løypetrykket, med lilla slik løypa skrives ut, framfor
   * trykket alene. Til løypene som georefererte bilder (loypebildeEksport.ts).
   */
  medKart?: boolean
  /**
   * Arket kartet til Livelox følger, som nøkkelen i Utskrift (en løype eller
   * en utgave). Uten er det «Alle poster». `husket` må ha arkene til utgavene
   * (`medUtgaveark`).
   */
  ark?: string
  /** Et eget utsnitt av kartet, i kartets millimeter. Går foran arket, og er uten layouten på det. */
  eget?: Boks | null
  /** Kartet uten nordlinjer. */
  utenNordlinjer?: boolean
}

/** Papiret et eget utsnitt får i målestokken: det er så stort som kartet i den. */
const egetPapir = (b: Boks, paatrykk: Paatrykk, målestokk: number) => {
  const k = paatrykk.kartmålestokk / målestokk
  return { bredde: (b.maxX - b.minX) * k, høyde: (b.maxY - b.minY) * k }
}

const UTEN_NORDLINJER: Pick<Sidevalg, 'filter'> = { filter: { skjul: ['nordlinjer'] } }

/**
 * Én side per løype, og per variant for en gaflet løype (med navnet IOF
 * XML-fila gir den). Løyper uten noe å trykke er ikke med.
 */
export function liveloxSider(
  event: EventData,
  paatrykk: Paatrykk,
  valg: Liveloxvalg = {},
): Liveloxside[] {
  const ut: Liveloxside[] = []
  for (const løype of event.courses) {
    const varianter = harGafling(løype) ? alleVarianter(event, løype) : []
    const ledd = varianter.length > 0
      ? varianter.map((v) => ({ nøkkel: `${løype.id}@${v.kode}`, navn: `${løype.name} ${v.kode}`, variant: v.kode }))
      : [{ nøkkel: løype.id, navn: løype.name, variant: null }]
    for (const l of ledd) {
      const husket = valg.husket?.[l.nøkkel] ?? valg.husket?.[løype.id]
      const gyldig = husket && papirvalg(event, løype.id).includes(husket.papir) ? husket : undefined
      const v: Utskriftsvalg = {
        ...(gyldig ?? standardvalg(event, løype.id, paatrykk)),
        løypeId: løype.id,
        ...(l.variant ? { variant: l.variant } : {}),
        ...(valg.medKart ? {} : { lilla: 'over' as const }),
      }
      delete v.del
      delete v.felt
      let ark
      try {
        const oppsett = utskriftsoppsett(event, v, paatrykk)
        ark = { ...oppsett, event: layoutForUtskrift(event, v, oppsett, paatrykk) }
      } catch {
        continue
      }
      if (valg.medKart && valg.eget) {
        // Bare det som dekker terreng, er med: rammer og tekst hører til arket.
        const fast = kartfaste(event.objekter ?? [], løype.id)
        ark = {
          utsnitt: valg.eget,
          papir: egetPapir(valg.eget, paatrykk, v.målestokk),
          event: { ...event, objekter: (event.objekter ?? []).filter((o) => fast.has(o.id)) },
        }
      }
      ut.push({
        navn: l.navn,
        side: {
          event: ark.event,
          løypeId: løype.id,
          ...(l.variant ? { variant: l.variant } : {}),
          paatrykk: { ...paatrykk, utskriftsmålestokk: v.målestokk },
          utsnitt: ark.utsnitt,
          papir: ark.papir,
          lilla: v.lilla,
          ...(valg.medKart ? {} : { utenKart: true }),
          ...(valg.medKart && valg.utenNordlinjer ? UTEN_NORDLINJER : {}),
          ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
          ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
        },
      })
    }
  }
  return ut
}

/** Oppløsningen kartet til Livelox lages i. */
export const LIVELOX_DPI = 300

/**
 * Kartet til Livelox: arket «Alle poster» har i Utskrift, eller løypa eller
 * utgaven i `ark` (det som er husket, ellers standardarket) — samme utsnitt,
 * ark og målestokk — med kartet og
 * layouten som står i alle løypene, men uten poster, strekk, påtrykk og
 * postbeskrivelse (`utenLøype`). Livelox tegner løypene selv. Null når det
 * ikke er noe å legge arket rundt. Et eget utsnitt er bare kartet.
 */
export function liveloxKartside(event: EventData, paatrykk: Paatrykk, valg: Liveloxvalg = {}): Sidevalg | null {
  const fra = eksportarkoppsett(event, paatrykk, valg.husket, valg.ark)
  if (!fra && !valg.eget) return null
  const målestokk = fra?.valg.målestokk ?? paatrykk.utskriftsmålestokk
  const ark = valg.eget
    ? { utsnitt: valg.eget, papir: egetPapir(valg.eget, paatrykk, målestokk), event: { ...event, objekter: [] } }
    : { ...fra!.oppsett, event: layoutForUtskrift(event, fra!.valg, fra!.oppsett, paatrykk) }
  return {
    event: ark.event,
    løypeId: null,
    paatrykk: { ...paatrykk, utskriftsmålestokk: målestokk },
    utsnitt: ark.utsnitt,
    papir: ark.papir,
    lilla: fra?.valg.lilla ?? 'over',
    utenLøype: true,
    ...(valg.utenNordlinjer ? UTEN_NORDLINJER : {}),
    ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
    ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
  }
}

/** Et navn som går som filnavn. */
function filnavn(navn: string): string {
  return navn.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
}

/**
 * Filene til Livelox: PDF-ene, med løypenavnet som filnavn, og XML-fila.
 * `tilWgs84` er kartets georeferering; uten den har postene ingen
 * GPS-posisjon, og løypa må flyttes på plass i Livelox.
 */
export async function liveloxFiler(
  motor: Pick<Utskriftsmotor, 'lagPdf' | 'arkbilder'>,
  event: EventData,
  paatrykk: Paatrykk,
  meta: {
    tittel: string
    dato?: string | null
    tilWgs84?: (x: number, y: number) => { lat: number; lon: number }
    /** Veien fra kartmillimeter til UTM, til world-fila (`tilProjeksjon`). */
    projeksjon?: { epsg: number; affin: Affin } | null
    /**
     * Høyderelieff (alpenglow) under kartet, med styrken fra 0 til 1
     * (`RELIEFFSTYRKE`). Terrengmodellen hentes fra Kartverket, se relieff.ts.
     */
    relieff?: { styrke: number; hent?: typeof fetch } | null
  } & Liveloxvalg,
): Promise<{ filer: Nedlasting[]; løyper: number; advarsler: string[] }> {
  const sider = liveloxSider(event, paatrykk, meta)
  if (sider.length === 0) throw new Error('Det er ingen løyper med poster å skrive ut.')
  const filer: Nedlasting[] = []
  const advarsler: string[] = []
  const brukt = new Set<string>()
  for (const s of sider) {
    const r = await motor.lagPdf([s.side], meta.tittel)
    const grunn = filnavn(s.navn) || 'Løype'
    let navn = grunn
    for (let i = 2; brukt.has(navn.toLowerCase()); i++) navn = `${grunn} (${i})`
    brukt.add(navn.toLowerCase())
    filer.push({ navn: `${navn}.pdf`, data: r.pdf, type: 'application/pdf' })
    for (const a of r.advarsler[0] ?? []) advarsler.push(`${s.navn}: ${a}`)
  }
  const kartside = motor.arkbilder ? liveloxKartside(event, paatrykk, meta) : null
  if (kartside && motor.arkbilder) {
    if (meta.relieff) {
      if (!meta.projeksjon || !kartside.utsnitt) advarsler.push('Høyderelieffet krever et kart georeferert i UTM, så kartet er uten.')
      else {
        try {
          kartside.relieff = await hentRelieff(kartside.utsnitt, meta.projeksjon, meta.relieff.styrke, meta.relieff.hent)
        } catch (e) {
          advarsler.push(`Kartet er uten høyderelieff: ${e instanceof Error ? e.message : String(e)}`)
        }
      }
    }
    const r = await motor.arkbilder([kartside], 'png', LIVELOX_DPI)
    const b = r.bilder[0]
    if (b) {
      const navn = `${filnavn(meta.tittel) || 'Kart'} kart`
      filer.push(...georeferertBilde(navn, 'png', b.data, meta.projeksjon ?? null, b.kart))
      for (const a of r.advarsler[0] ?? []) advarsler.push(`Kartet: ${a}`)
      if (b.dpi < LIVELOX_DPI) advarsler.push(`Kartet: oppløsningen er satt ned til ${b.dpi} dpi, for arket er stort.`)
      if (!meta.projeksjon || !kartside.utsnitt) advarsler.push('Kartet er ikke georeferert i UTM, så bildet har ingen world-fil.')
    }
  }
  const xml = byggIofXml(event, {
    navn: meta.tittel,
    ...(meta.dato ? { dato: meta.dato } : {}),
    ...(meta.tilWgs84 ? { tilWgs84: meta.tilWgs84 } : {}),
  })
  filer.push({
    navn: `${filnavn(meta.tittel) || 'Løyper'} løyper.xml`,
    data: new TextEncoder().encode(xml),
    type: 'application/xml',
  })
  return { filer, løyper: sider.length, advarsler }
}
