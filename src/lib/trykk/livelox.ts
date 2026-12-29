/**
 * Filene til Livelox, i to mapper som svarer til de to stedene i Livelox der
 * filene lastes opp:
 *
 * - **Kart:** kartet uten poster og løyper, georeferert. Det følger arket
 *   til «Alle poster», arket til en løype eller en utgave, eller et utsnitt
 *   brukeren har dratt ut selv (`ark` og `eget`, se eksportutsnitt.ts), kan
 *   tegnes uten nordlinjer og uten ramma og tittelen, og kan få høyderelieff
 *   (alpenglow) under seg, se relieff.ts.
 * - **Løyper:** løypetrykket uten kart, én SVG eller PDF per løype, og løypene
 *   som IOF XML med GPS-posisjon på postene, eller som Purple Pen-fil.
 *
 * XML-fila legger postene på plass i kartet, og trykket gir løypa slik den
 * skrives ut, med kuttede ringer og streker, forbudte områder og flyttede
 * postnumre. En .ppen har ingen georeferering, så postene må da dras på plass
 * i Livelox.
 *
 * Livelox kjenner trykket igjen på navnet, finner starttrekanten i det, og
 * regner ut hvor de andre postene står i trykket av `MapPosition` i XML-fila og
 * målestokken til kartet. Etter veiledningen deres er trykket derfor i samme
 * målestokk som kartet i ZIP-en (`liveloxMålestokk`), beskåret til løypa, og
 * uten postbeskrivelse, ramme og tekst. Trykket kan blandes med kartet
 * (multiply) eller være gjennomsiktig, så kartet synes gjennom det, og numrene kan ha en hvit kant utenpå
 * (`dekning` og `nummerkant`). Hvor store symbolene er i terrenget,
 * følger målestokken løypa skrives ut i. Utgavene er ikke med — Livelox trenger ett trykk per løype — og heller
 * ikke dreining, speiling, rundt kart og maskering: trykket skal ligge oppå
 * kartet slik det står.
 */
import { alleVarianter, harGafling } from '../gafling'
import { georeferertBilde, type Nedlasting } from '../georefbilde'
import { byggIofXml } from '../iofXml'
import type { Kartinfo } from '../kartinfo'
import { forLøype, kartMm, normmål, nummeromriss, NUMMEROMRISS_MM, type Paatrykk } from '../kartnorm'
import { kartfaste, objekterIVisningen, utenPostbeskrivelse } from '../layoutverktoy'
import type { Boks, EventData } from '../types'
import type { Affin } from '../worldfil'
import { eksportarkoppsett } from './eksportutsnitt'
import { trykketIBildet, type Engangsvalg } from './engangsbilder'
import type { Sidevalg } from './loypePdf'
import type { Trykkdekning } from './loypeTegner'
import { hentRelieff } from './relieff'
import { samledeAdvarsler, type Arkadvarsel } from './samledeAdvarsler'
import type { Utskriftsmotor } from './utskriftMotor'
import {
  layoutForUtskrift,
  omLøypa,
  papirvalg,
  standardvalg,
  utskriftsoppsett,
  type Utskriftsvalg,
} from './utskriftsvalg'

export interface Liveloxside {
  /** Løypenavnet slik det står i XML-fila — det Livelox kjenner trykket igjen på. */
  navn: string
  /** Løypa siden er av, uten variantkoden. */
  løypenavn: string
  side: Sidevalg
}

/** Hvordan gaflede løyper blir bilder, se loypebildeEksport.ts. */
export interface Gaflingsbilder {
  /**
   * `tonet`: ett bilde per variant, med postene i de andre greinene tonet ned.
   * `hver`: ett bilde per variant, bare med postene i den. `samlet`: ett bilde
   * per løype, med alle greinene.
   */
  slag: 'tonet' | 'hver' | 'samlet'
  /** Bildet med alle greinene i tillegg til variantene. */
  medSamlet?: boolean
  /** Kodene til variantene som skal med, per løype. Uten er det alle. */
  varianter?: Record<string, string[]>
}

export interface Liveloxvalg extends Pick<Engangsvalg, 'trykk' | 'fargejustering' | 'raster'> {
  /** Utskriftsvalgene som er husket for arrangementet, nøklet som i Utskrift. */
  husket?: Record<string, Utskriftsvalg>
  kartinfo?: Kartinfo | null
  løpsdato?: string | null
  /**
   * Kartet under løypetrykket, med lilla slik løypa skrives ut, framfor
   * trykket alene. Til løypene som georefererte bilder (loypebildeEksport.ts).
   */
  medKart?: boolean
  /** Bildene av de gaflede løypene. Uten er det én side per variant. */
  gafling?: Gaflingsbilder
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
  /** Løypebildene uten postbeskrivelsen på arket. Kartet til Livelox har den aldri. */
  utenBeskrivelse?: boolean
  /** Kartet til Livelox uten ramma, tittelen og logoene på arket. */
  utenLayout?: boolean
  /** Hvordan løypetrykket uten kart ligger på kartet. Uten er strekene blandet (multiply) og numrene heldekkende. */
  dekning?: Trykkdekning
  /** Hvit kant på postnumrene i løypetrykket uten kart. På når det ikke er satt. */
  nummerkant?: boolean
}

/** Papiret et eget utsnitt får i målestokken: det er så stort som kartet i den. */
const egetPapir = (b: Boks, paatrykk: Paatrykk, målestokk: number) => {
  const k = paatrykk.kartmålestokk / målestokk
  return { bredde: (b.maxX - b.minX) * k, høyde: (b.maxY - b.minY) * k }
}

/** Kartfilteret med nordlinjene skjult i tillegg til det som er det fra før. */
const utenNordlinjer = (side: Pick<Sidevalg, 'filter'>): Pick<Sidevalg, 'filter'> => ({
  filter: { ...side.filter, skjul: [...new Set([...(side.filter?.skjul ?? []), 'nordlinjer' as const])] },
})

/** Bare layouten som ligger på kartet: hvite felt som dekker terreng, korridorer og områder. */
function barePåKartet(event: EventData, løypeId: string | null): EventData {
  const fast = kartfaste(objekterIVisningen(event.objekter, løypeId), løypeId)
  return { ...event, objekter: (event.objekter ?? []).filter((o) => fast.has(o.id)) }
}

const utenBeskrivelse = (event: EventData): EventData => ({
  ...event,
  objekter: utenPostbeskrivelse(event.objekter ?? []),
})

/**
 * Luft rundt løypa i løypetrykket uten kart, i kartets millimeter: ringen og
 * nummeret til en post ytterst skal få plass, også når symbolene er forstørret.
 */
function trykkluft(paatrykk: Paatrykk, løypeId: string): number {
  const p = forLøype(paatrykk, løypeId)
  return Math.max(15, 2.5 * kartMm(normmål(p).postring, p))
}

/** Påtrykket til én løype med eller uten hvit kant på numrene: så bred som i Kartpåtrykk, ellers standardbredden. */
function medNummerkant(paatrykk: Paatrykk, løypeId: string, på: boolean): Paatrykk {
  const bredde = på ? nummeromriss(forLøype(paatrykk, løypeId)) || NUMMEROMRISS_MM : 0
  return {
    ...paatrykk,
    perLøype: { ...paatrykk.perLøype, [løypeId]: { ...paatrykk.perLøype?.[løypeId], nummeromriss: bredde } },
  }
}

/** Hvor mye postene i de andre greinene dekker kartet. */
export const ANDRE_GREINER_DEKNING = 0.7

/** Målestokken kartet til Livelox er i, som løypetrykket også får. */
export function liveloxMålestokk(event: EventData, paatrykk: Paatrykk, valg: Liveloxvalg = {}): number {
  return eksportarkoppsett(event, paatrykk, valg.husket, valg.ark)?.valg.målestokk ?? paatrykk.utskriftsmålestokk
}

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
  const feltmålestokk = liveloxMålestokk(event, paatrykk, valg)
  for (const løype of event.courses) {
    const ledd = sidenavn(event, løype, valg.gafling)
    // Bildene av en gaflet løype får det samme arket, rundt alle greinene, så
    // de kan legges oppå hverandre: løypas eget, ellers det en variant har.
    const samlet = Boolean(valg.medKart && valg.gafling && harGafling(løype))
    const fellesnøkkel = [løype.id, ...ledd.map((l) => l.nøkkel)].find((n) => valg.husket?.[n])
    for (const l of ledd) {
      const nøkkel = samlet ? (fellesnøkkel ?? løype.id) : valg.husket?.[l.nøkkel] ? l.nøkkel : løype.id
      const husket = valg.husket?.[nøkkel]
      const gyldig = husket && papirvalg(event, løype.id).includes(husket.papir) ? husket : undefined
      const v: Utskriftsvalg = {
        ...(gyldig ?? standardvalg(event, løype.id, paatrykk)),
        løypeId: løype.id,
        ...(l.variant ? { variant: l.variant } : {}),
      }
      if (!l.variant || samlet) delete v.variant
      delete v.del
      delete v.felt
      const felles = {
        løypeId: løype.id,
        ...(l.variant ? { variant: l.variant } : {}),
        paatrykk: { ...paatrykk, utskriftsmålestokk: v.målestokk },
        ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
        ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
      }
      const trykket = trykketIBildet(nøkkel, v, paatrykk, valg)
      const med = (side: Sidevalg) => ut.push({ navn: l.navn, løypenavn: løype.name, side })

      if (!valg.medKart) {
        const rundt = omLøypa(event, løype.id, null, l.variant)
        if (!rundt) continue
        const luft = trykkluft(felles.paatrykk, løype.id)
        med({
          ...felles,
          paatrykk: medNummerkant(felles.paatrykk, løype.id, valg.nummerkant ?? true),
          event: barePåKartet(event, løype.id),
          utsnitt: {
            minX: rundt.minX - luft,
            minY: rundt.minY - luft,
            maxX: rundt.maxX + luft,
            maxY: rundt.maxY + luft,
          },
          // Fargen løypa trykkes i, men ikke under kartets streker: kartet er
          // ikke i fila. Hvordan den ligger på det, står i `dekning`.
          lilla: 'over',
          ...(trykket.løypefarge ? { løypefarge: trykket.løypefarge } : {}),
          dekning: valg.dekning ?? { strek: 'blandet', numre: 1 },
          utenKart: true,
          feltmålestokk,
        })
        continue
      }

      let ark
      try {
        const oppsett = utskriftsoppsett(event, v, paatrykk)
        ark = { ...oppsett, event: layoutForUtskrift(event, v, oppsett, paatrykk) }
      } catch {
        continue
      }
      if (valg.eget) {
        // Bare det som dekker terreng, er med: rammer og tekst hører til arket.
        ark = {
          utsnitt: valg.eget,
          papir: egetPapir(valg.eget, paatrykk, v.målestokk),
          event: barePåKartet(event, løype.id),
        }
      }
      med({
        ...felles,
        event: valg.utenBeskrivelse ? utenBeskrivelse(ark.event) : ark.event,
        utsnitt: ark.utsnitt,
        papir: ark.papir,
        ...trykket,
        ...(l.variant && valg.gafling?.slag === 'tonet' ? { andreGreiner: ANDRE_GREINER_DEKNING } : {}),
        ...(valg.utenNordlinjer ? utenNordlinjer(trykket) : {}),
      })
    }
  }
  return ut
}

/** Sidene en løype får: løypa selv, eller variantene (og oversikten) av en gaflet løype. */
function sidenavn(
  event: EventData,
  løype: EventData['courses'][number],
  gafling: Gaflingsbilder | undefined,
): { nøkkel: string; navn: string; variant: string | null }[] {
  const alle = harGafling(løype) ? alleVarianter(event, løype) : []
  if (alle.length === 0) return [{ nøkkel: løype.id, navn: løype.name, variant: null }]
  const koder = new Set(gafling?.varianter?.[løype.id] ?? [])
  const utvalg = alle.filter((v) => koder.has(v.kode))
  const varianter = gafling?.slag === 'samlet' ? [] : utvalg.length > 0 ? utvalg : alle
  return [
    ...varianter.map((v) => ({ nøkkel: `${løype.id}@${v.kode}`, navn: `${løype.name} ${v.kode}`, variant: v.kode })),
    ...(gafling && (gafling.slag === 'samlet' || gafling.medSamlet)
      ? [{ nøkkel: løype.id, navn: `${løype.name} alle gaflinger`, variant: null }]
      : []),
  ]
}

/** Oppløsningen kartet til Livelox lages i, når det ikke er den de anbefaler. */
export const LIVELOX_DPI = 300

/**
 * Oppløsningen Livelox anbefaler, i piksler per meter i terrenget: 0,75 for
 * vanlige kart og 2,5 for sprint. Et tyngre bilde gjør avspillingen treg.
 */
export function anbefaltPikslerPerMeter(paatrykk: Paatrykk): number {
  return normmål(paatrykk).norm === 'issprom' ? 2.5 : 0.75
}

/** Den samme oppløsningen i punkter per tomme på arket. */
export function anbefaltDpi(paatrykk: Paatrykk, målestokk = paatrykk.utskriftsmålestokk): number {
  return Math.round((anbefaltPikslerPerMeter(paatrykk) * målestokk * 25.4) / 1000)
}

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
  const trykket = fra ? trykketIBildet(valg.ark ?? '', fra.valg, paatrykk, valg) : { lilla: 'over' as const }
  return {
    event: valg.utenLayout ? barePåKartet(ark.event, null) : utenBeskrivelse(ark.event),
    løypeId: null,
    paatrykk: { ...paatrykk, utskriftsmålestokk: målestokk },
    utsnitt: ark.utsnitt,
    papir: ark.papir,
    ...trykket,
    utenLøype: true,
    ...(valg.utenNordlinjer ? utenNordlinjer(trykket) : {}),
    ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
    ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
  }
}

/** Et navn som går som filnavn. */
export function filnavn(navn: string): string {
  return navn.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim()
}

/** Gir hvert navn én gang: det andre «A» blir «A (2)». Store og små bokstaver er like. */
export function unikeNavn(): (navn: string) => string {
  const brukt = new Set<string>()
  return (grunn) => {
    let navn = grunn
    for (let i = 2; brukt.has(navn.toLowerCase()); i++) navn = `${grunn} (${i})`
    brukt.add(navn.toLowerCase())
    return navn
  }
}

/** Løypetrykket uten kart: SVG, PDF, eller ikke med. */
export type Liveloxtrykk = 'svg' | 'pdf' | 'uten'
/** Løypene: IOF XML med GPS-posisjon, løypefila til Purple Pen, eller ikke med. */
export type Liveloxløypefil = 'iof' | 'ppen' | 'uten'

/** Mappene i ZIP-en, etter de to sidene filene lastes opp på i Livelox. */
const KARTMAPPE = 'Kart/'
const LØYPEMAPPE = 'Løyper/'

/**
 * Filene til Livelox, se toppen av fila. `tilWgs84` er kartets
 * georeferering; uten den har postene ingen GPS-posisjon, og løypa må flyttes
 * på plass i Livelox.
 */
export async function liveloxFiler(
  motor: Pick<Utskriftsmotor, 'lagPdf' | 'lagSvg' | 'arkbilder'>,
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
    løypetrykk?: Liveloxtrykk
    løypefil?: Liveloxløypefil
    /** Løypefila som Purple Pen-fil, når `løypefil` er `ppen`. */
    ppen?: Uint8Array
    /** Kartet i oppløsningen Livelox anbefaler, framfor i 300 dpi. */
    anbefaltOppløsning?: boolean
  } & Liveloxvalg,
): Promise<{ filer: Nedlasting[]; løyper: number; målestokk: number; advarsler: string[] }> {
  const sider = liveloxSider(event, paatrykk, { ...meta, medKart: false })
  if (sider.length === 0) throw new Error('Det er ingen løyper med poster å skrive ut.')
  const filer: Nedlasting[] = []
  const advarsler: string[] = []
  const tittel = filnavn(meta.tittel) || 'Løyper'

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
    const dpi = meta.anbefaltOppløsning ? anbefaltDpi(paatrykk, kartside.paatrykk.utskriftsmålestokk) : LIVELOX_DPI
    const r = await motor.arkbilder([kartside], 'png', dpi)
    const b = r.bilder[0]
    if (b) {
      filer.push(...georeferertBilde(`${KARTMAPPE}${tittel} kart`, 'png', b.data, meta.projeksjon ?? null, b.kart, b))
      for (const a of r.advarsler[0] ?? []) advarsler.push(`Kartet: ${a}`)
      if (b.dpi < dpi) advarsler.push(`Kartet: oppløsningen er satt ned til ${b.dpi} dpi, for arket er stort.`)
      if (!meta.projeksjon || !kartside.utsnitt) advarsler.push('Kartet er ikke georeferert i UTM, så bildet har ingen world-fil.')
    }
  }

  const løypetrykk = meta.løypetrykk ?? 'svg'
  const omTrykket: Arkadvarsel[] = []
  const unikt = unikeNavn()
  const trykknavn = (s: Liveloxside, endelse: string) => `${LØYPEMAPPE}${unikt(filnavn(s.navn) || 'Løype')}${endelse}`
  if (løypetrykk === 'svg') {
    if (!motor.lagSvg) throw new Error('Nettleseren kan ikke lage løypetrykket som SVG.')
    const r = await motor.lagSvg(sider.map((s) => s.side))
    for (const [i, s] of sider.entries()) {
      filer.push({ navn: trykknavn(s, '.svg'), data: new TextEncoder().encode(r.svg[i]!), type: 'image/svg+xml' })
      for (const tekst of r.advarsler[i] ?? []) omTrykket.push({ om: s.navn, tekst })
    }
  } else if (løypetrykk === 'pdf') {
    for (const s of sider) {
      const r = await motor.lagPdf([s.side], meta.tittel)
      filer.push({ navn: trykknavn(s, '.pdf'), data: r.pdf, type: 'application/pdf' })
      for (const tekst of r.advarsler[0] ?? []) omTrykket.push({ om: s.navn, tekst })
    }
  }

  advarsler.push(...samledeAdvarsler(omTrykket, sider.length, 'løyper'))

  const løypefil = meta.løypefil ?? 'iof'
  if (løypefil === 'ppen') {
    if (!meta.ppen) throw new Error('Fant ikke løypefila å lage Purple Pen-fila av.')
    filer.push({ navn: `${LØYPEMAPPE}${tittel} løyper.ppen`, data: meta.ppen, type: 'application/xml' })
  } else if (løypefil === 'iof') {
    const xml = byggIofXml(event, {
      navn: meta.tittel,
      ...(meta.dato ? { dato: meta.dato } : {}),
      ...(meta.tilWgs84 ? { tilWgs84: meta.tilWgs84 } : {}),
    })
    filer.push({
      navn: `${LØYPEMAPPE}${tittel} løyper.xml`,
      data: new TextEncoder().encode(xml),
      type: 'application/xml',
    })
  }
  return { filer, løyper: sider.length, målestokk: liveloxMålestokk(event, paatrykk, meta), advarsler }
}
