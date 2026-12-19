/**
 * Løypa som PDF til trykk: kartet, løypepåtrykket og layouten på ett ark.
 *
 * Utsnitt, ark og målestokk følger løypefila når løypeleggeren har satt dem
 * opp der. Ellers lages et utsnitt rundt postene, på et ark som akkurat rommer
 * det.
 */
import type { Paatrykk } from '../kartnorm'
import { allePostIderILøype, harGafling, variantLøype } from '../gafling'
import { delNavn, delvisning, utskriftForDel } from '../loypedeler'
import { lesOcadFil } from '../ocadLes'
import { GAMMEL_OMAP_FEIL, lesOmapFil, omapFormat, type OmapKart } from '../omapLes'
import { rasterformat } from '../rasterkart'
import type { Control, EventData, Kartobjekt, Punkt, Rasterplassering } from '../types'
import type { Lilla } from './loypeTegner'
import { tegnLøype, tilBytes } from './loypeTegner'
import { lesPng, type PngPiksler } from './png'
import type { Karttegning, OcadKart } from './ocadTegner'
import { tegnRaster } from './rasterTegner'
import { medFargejustering, tegnOcad } from './ocadTegner'
import { tegnOmap } from './omapTegner'
import type { Fargejustering } from '../fargejustering'
import { skrivPdf, skrivPdfArk, skrivPdfSider, type Pdfark, type Sideoppsett } from './pdfSkriver'
import { arkfordeling, feltplass, feltstørrelse, omLøypa, perArk, type Arkfordeling, type Samleark } from './utskriftsvalg'
import { Tegneliste, klippTil, type Farge } from './tegneliste'
import { FLYTT, LINJE, type Bane } from './bane'
import { nordlinjestykker, tettereGitter, type Nordlinjevalg } from './nordlinjevalg'
import type { Kartkropp } from '../kartkropp'
import type { Kartinfo } from '../kartinfo'
import { filternøkkel, iGråtoner, type Kartfilter } from './kartfilter'
import type { Symboljustering } from './symboljustering'
import type { Teknikkmaske } from './teknikkmaske'
import { dreidBoks, dreidListe, speiletBoks } from './dreining'
import { kartfaste, objekterIVisningen } from '../layoutverktoy'
import { strekandel, type Strektynning } from './strektynning'
import { mørkekartFor } from './morkekart'

export interface LøypePdfValg {
  /** Kartfila: OCAD, eller et bilde (PNG, JPEG) sammen med `raster`. */
  kart: ArrayBuffer
  /** Hvor kartbildet ligger i kartrommet, når kartet er et bilde. */
  raster?: Rasterplassering
  event: EventData
  /** Løypa som skal trykkes. `null` gir alle postene, med postkode. */
  løypeId: string | null
  /** Variantkode for en gaflet løype (f.eks. «AB»), eller `null`/utelatt for alle varianter. */
  variant?: string | null
  /** Del av en flerdelt løype (0 = Del 1), eller `null`/utelatt for hele løypa. */
  del?: number | null
  /** Med felles ark: løypa står alene på et ark med sin egen størrelse (`Utskriftsvalg.egetArk`). */
  egetArk?: boolean
  /**
   * Målestokker og målemåte for påtrykket, se `kartnorm.ts`. Utskriftsmålestokken
   * her gjelder; løypefilas egen er bare et forslag til den som setter opp dette.
   */
  paatrykk: Paatrykk
  /** Der posten faktisk står, når den er flyttet i felt. */
  posisjon?: (post: Control) => Punkt
  /** Overstyrer utsnittet fra løypefila, i kartets millimeter. */
  utsnitt?: { minX: number; minY: number; maxX: number; maxY: number }
  /** Overstyrer arket fra løypefila, i millimeter. */
  papir?: { bredde: number; høyde: number }
  /** Hvordan lilla legges på kartet. Følger løypefila når det ikke er oppgitt. */
  lilla?: Lilla
  /** Tynnere streker i noen symbolgrupper når kartet forstørres. */
  tynning?: Strektynning
  /**
   * Symbolgrupper som ikke tegnes, og kartet i gråtoner — kurvekart og andre
   * kart til teknikktrening, se kartfilter.ts. Gjelder vektorkart.
   */
  filter?: Kartfilter
  /**
   * Strekbredder, tagger og overtrykk på enkelte symboler i kartet, se
   * symboljustering.ts. Gjelder OCAD-kart.
   */
  symboler?: Symboljustering
  /** Nordlinjene i en annen farge, tettere og klippet, se nordlinjevalg.ts. */
  nordlinjer?: Nordlinjevalg
  /** Golf, smultring eller blinde strekk, se teknikkmaske.ts. */
  maske?: Teknikkmaske
  /**
   * Rotert kart: kartet og løypa dreies `grader` mot klokka om `midt`
   * (kartets millimeter; midten av utsnittet uten), se dreining.ts. Med `frø`
   * dreies hvert postnummer for seg i en tilfeldig vinkel.
   */
  rotasjon?: { grader: number; midt?: Punkt; frø?: string }
  /**
   * Speilvendt kart: kartet og løypa speiles om den loddrette linja gjennom
   * midten av utsnittet (før en dreining). Layouten på arket står rett.
   */
  speilet?: boolean
  /**
   * Karthusk: bare dette strekket av løypa tegnes — postene fra og med plass
   * `fra` til og med `til` blant dem løypa ellers tegner, se karthusk.ts.
   */
  strekk?: { fra: number; til: number }
  /** Karthusk: merket i hjørnet av ruta, og en tynn strek rundt den. */
  rute?: { merke?: string; kant?: boolean }
  /** Rundt kart: alt utenfor sirkelen er hvitt. Radien er i kartets millimeter. */
  sirkel?: { midt?: Punkt; radius: number; kant?: boolean; stiplet?: boolean }
  /** Opplysningene om bakgrunnskartet, til plassholdere i oppsettet. */
  kartinfo?: Kartinfo | null
  /** Løpsdatoen (`ÅÅÅÅ-MM-DD`), til plassholderen `$(EventDate)`. */
  løpsdato?: string | null
  /** Bare løypa og layouten, uten kartet under — til forhåndsvisningen i lag. */
  utenKart?: boolean
  /**
   * Bare kartet og layouten som står i alle løypene (ramme, tittelfelt,
   * logoer), uten poster, strekk, påtrykk, postbeskrivelse og løypenavn: et
   * kart til Livelox og andre som tegner løypene selv. Dreining, sirkel og
   * maskering gjelder ikke.
   */
  utenLøype?: boolean
  /** Endringer i kartets farger, se lib/fargejustering.ts. Gjelder ikke løypa. */
  fargejustering?: Fargejustering
}

export interface LøypePdf {
  pdf: Uint8Array
  /** Det som ikke ble tegnet slik kartfila og løypefila ber om. */
  advarsler: string[]
  /** Arket som ble laget, i millimeter. */
  papir: { bredde: number; høyde: number }
  utsnitt: { minX: number; minY: number; maxX: number; maxY: number }
}

/** Luft rundt postene når løypefila ikke har noe utsnitt, i millimeter på arket. */
const LUFT_MM = 15

/**
 * Kartet, lest inn og klart til å tegnes. Å lese et stort OCAD-kart tar tid,
 * så det gjøres én gang, og brukes til alle sidene og forhåndsvisningene.
 */
export type Kartkilde = (
  | { t: 'ocad'; ocad: OcadKart }
  | { t: 'omap'; omap: OmapKart }
  | {
      t: 'raster'
      bilde: ArrayBuffer
      plassering: Rasterplassering
      /** Dekodet bilde som gjenbrukes på tvers av sider og forhåndsvisninger. */
      bitmap?: Promise<ImageBitmap>
    }
) & {
  /**
   * Arbeidsområdet (`StoredEvent.kartkropp`), i kart-millimeter. Kartet
   * utenfor tegnes ikke — på arket, i forhåndsvisningen eller i bildene.
   */
  kropp?: Kartkropp | null
}

/** Henter og cacher dekodet ImageBitmap for et rasterkart når plattformen støtter det. */
export async function rasterBitmap(
  kilde: Extract<Kartkilde, { t: 'raster' }>,
): Promise<ImageBitmap | undefined> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') {
    return undefined
  }
  if (!kilde.bitmap) {
    const format = rasterformat(kilde.bilde)
    if (!format) return undefined
    kilde.bitmap = createImageBitmap(new Blob([kilde.bilde], { type: format })).catch((err) => {
      kilde.bitmap = undefined
      throw err
    })
  }
  return kilde.bitmap
}

/** Leser kartfila: OCAD, OpenOrienteering Mapper (.omap/.xmap), eller et bilde med georeferering. */
export async function lesKart(
  kart: ArrayBuffer,
  raster?: Rasterplassering,
  kropp?: Kartkropp | null,
): Promise<Kartkilde> {
  const k = kropp ? { kropp } : {}
  if (rasterformat(kart)) {
    if (!raster) throw new Error('Kartbildet mangler georeferering.')
    return { t: 'raster', bilde: kart, plassering: raster, ...k }
  }
  const omap = omapFormat(kart)
  if (omap === 'gammel') throw new Error(GAMMEL_OMAP_FEIL)
  if (omap === 'xml') {
    return { t: 'omap', omap: lesOmapFil(kart), ...k }
  }
  return { t: 'ocad', ocad: (await lesOcadFil(kart)) as unknown as OcadKart, ...k }
}

/** Det som skal til for én side, når kartet allerede er lest. */
export type Sidevalg = Omit<LøypePdfValg, 'kart' | 'raster'>

/** En side tegnet ferdig, klar for PDF-skriveren eller skjermen. */
export interface Løypetegning {
  liste: Karttegning['liste']
  farger: Karttegning['farger']
  side: Sideoppsett
  advarsler: string[]
  papir: { bredde: number; høyde: number }
  utsnitt: { minX: number; minY: number; maxX: number; maxY: number }
}

/** Tegner løypa på kartet for én side. */
export async function løypetegning(
  kilde: Kartkilde,
  valg: Sidevalg,
  ferdigeBilder?: Map<string, PngPiksler>,
  grunnkartCache?: Map<string, Karttegning>,
): Promise<Løypetegning> {
  const { event, paatrykk } = valg
  const løype = valg.løypeId === null ? null : event.courses.find((c) => c.id === valg.løypeId)
  if (løype === undefined) throw new Error('Løypa finnes ikke i løypefila.')

  const forstørrelse = paatrykk.kartmålestokk / paatrykk.utskriftsmålestokk
  const effektivLøype =
    løype && valg.variant && harGafling(løype)
      ? variantLøype(event, løype, valg.variant, { påKart: true })
      : løype
  const visning = effektivLøype ? delvisning(event, effektivLøype, valg.del) : null
  const oppsett = utskriftForDel(event, valg.løypeId, valg.del)
  const posisjon = valg.posisjon ?? ((c: Control) => ({ x: c.x, y: c.y }))

  const postIder = !løype
    ? undefined
    : harGafling(løype) && !valg.variant
      ? allePostIderILøype(løype)
      : visning?.poster.map((c) => c.id)
  const utsnitt =
    valg.utsnitt ??
    oppsett?.område ??
    // En løype uten poster kan være en ren korridor: da er det den arket legges rundt.
    ((postIder ? postIder.length === 0 : event.controls.length === 0)
      ? medLuft(omLøypa(event, valg.løypeId, valg.del), LUFT_MM / forstørrelse)
      : null) ??
    rundtPostene(event, postIder, posisjon, LUFT_MM / forstørrelse)
  const bredde = (utsnitt.maxX - utsnitt.minX) * forstørrelse
  const høyde = (utsnitt.maxY - utsnitt.minY) * forstørrelse
  // Arket fra løypefila gjelder bare sammen med utsnittet det ble satt opp
  // for; ellers følger arket utsnittet.
  const papir =
    valg.papir ?? (!valg.utsnitt && oppsett?.område ? oppsett.ark : undefined) ?? { bredde, høyde }

  // Rotert kart: kartet og løypa dreies om midten av arket. Kartet må da
  // tegnes for hele området som havner innenfor arket etter dreiingen.
  const vinkel = (((valg.rotasjon?.grader ?? 0) % 360) * Math.PI) / 180
  const dreiemidt = valg.rotasjon?.midt ??
    valg.sirkel?.midt ?? { x: (utsnitt.minX + utsnitt.maxX) / 2, y: (utsnitt.minY + utsnitt.maxY) / 2 }
  const speilet = valg.speilet === true
  const udreid = vinkel !== 0 ? dreidBoks(utsnitt, -vinkel, dreiemidt) : utsnitt
  const kartutsnitt = speilet ? speiletBoks(udreid, dreiemidt) : udreid

  // Et bildekart har ingen symboler å tegne fra, og legges inn som bilde.
  let tegning: Karttegning
  if (valg.utenKart) {
    tegning = { liste: new Tegneliste(), farger: [], advarsler: [], utstrekning: kartutsnitt }
  } else if (kilde.t === 'raster') {
    const bmp = await rasterBitmap(kilde).catch(() => undefined)
    tegning = await tegnRaster(kilde.bilde, kilde.plassering, kartutsnitt, bmp, valg.filter?.gråtoner === true)
    if (kilde.kropp) klippTil(tegning.liste, kilde.kropp)
  } else {
    const tynningNøkkel = valg.tynning
      ? `${valg.tynning.strekforstørrelse}:${valg.tynning.grupper.join(',')}:${JSON.stringify(valg.tynning.perGruppe ?? {})}`
      : ''
    const kartNøkkel = grunnkartCache
      ? `${kartutsnitt.minX},${kartutsnitt.minY},${kartutsnitt.maxX},${kartutsnitt.maxY}|${forstørrelse}|${tynningNøkkel}|${filternøkkel(valg.filter)}|${valg.symboler ? JSON.stringify(valg.symboler) : ''}|${valg.nordlinjer?.farge ?? ''}`
      : null
    const bufret = kartNøkkel ? grunnkartCache?.get(kartNøkkel) : undefined
    if (bufret) {
      tegning = {
        ...bufret,
        liste: bufret.liste.kopi(),
        farger: bufret.farger.slice(),
      }
    } else {
      const ny =
        kilde.t === 'omap'
          ? tegnOmap(kilde.omap, kartutsnitt, {
              strekandel: (s) => strekandel(s.kode, forstørrelse, valg.tynning),
              kropp: kilde.kropp,
              filter: valg.filter,
              ...(valg.nordlinjer?.farge ? { nordlinjefarge: valg.nordlinjer.farge } : {}),
            })
          : tegnOcad(kilde.ocad, kartutsnitt, {
              strekandel: (s) => strekandel(s.number, forstørrelse, valg.tynning),
              kropp: kilde.kropp,
              filter: valg.filter,
              ...(valg.symboler ? { symboler: valg.symboler } : {}),
              ...(valg.nordlinjer?.farge ? { nordlinjefarge: valg.nordlinjer.farge } : {}),
            })
      if (kartNøkkel) {
        grunnkartCache!.set(kartNøkkel, ny)
        tegning = { ...ny, liste: ny.liste.kopi(), farger: ny.farger.slice() }
      } else {
        tegning = ny
      }
    }
    if (valg.nordlinjer) {
      tegnNordlinjer(tegning, valg.nordlinjer, {
        boks: kartutsnitt,
        kropp: kilde.kropp,
        alle: kilde.t === 'omap' && Boolean(valg.nordlinjer.farge),
        strekandel: strekandel('601', forstørrelse, valg.tynning),
      })
    }
    // Etter bufferet, som holder kartfilas farger: justeringen er billig å
    // legge på, og skal ikke tegne kartet på nytt. Før løypa, så lilla ikke
    // påvirkes.
    tegning.farger = medFargejustering(tegning.farger, valg.fargejustering)
    // Gråtonene regnes av de justerte fargene, og før løypa legger til lilla.
    if (valg.filter?.gråtoner) tegning.farger = iGråtoner(tegning.farger)
  }
  const felles = {
    event,
    løype,
    ...(valg.variant !== undefined ? { variant: valg.variant } : {}),
    ...(valg.del !== undefined ? { del: valg.del } : {}),
    paatrykk,
    posisjon,
    lilla: valg.lilla,
    bilder: ferdigeBilder ?? (await lesBilder(event)),
    kartinfo: valg.kartinfo,
    løpsdato: valg.løpsdato,
    ...(valg.strekk ? { strekk: valg.strekk } : {}),
    ...(valg.rute ? { rute: { ...valg.rute, boks: utsnitt } } : {}),
  }
  const påKartet = {
    ...(valg.maske ? { maske: valg.maske } : {}),
    ...(valg.sirkel ? { sirkel: { ...valg.sirkel, midt: valg.sirkel.midt ?? dreiemidt } } : {}),
    ...(valg.rotasjon?.frø !== undefined && vinkel !== 0 ? { nummerfrø: valg.rotasjon.frø } : {}),
    // Hele kartets mørke, også utenfor utsnittet og når kartet ikke tegnes
    // (layoutlaget i forhåndsvisningen): numrene skal stå likt overalt.
    mørke: await mørkekartFor(kilde),
  }
  const advarsler = [...tegning.advarsler]
  if (valg.utenLøype) {
    const objekter = objekterIVisningen(event.objekter, null).filter(
      (o) => o.art !== 'beskrivelse' && o.art !== 'korridor',
    )
    advarsler.push(
      ...tegnLøype(tegning.liste, tegning.farger, { ...felles, løype: null, bareLayout: true, utenLøype: true, objekter }),
    )
  } else if (vinkel === 0 && !speilet) {
    advarsler.push(...tegnLøype(tegning.liste, tegning.farger, { ...felles, ...påKartet }))
  } else {
    // Først kartet, løypa og det som ligger på kartet (korridorer, hvite felt
    // over terreng); så dreies alt, og layouten som står på arket, legges
    // rett oppå.
    const alle = objekterIVisningen(event.objekter, valg.løypeId, valg.del)
    const fast = kartfaste(alle, valg.løypeId, { dreid: true })
    advarsler.push(
      ...tegnLøype(tegning.liste, tegning.farger, {
        ...felles,
        ...påKartet,
        objekter: alle.filter((o) => fast.has(o.id)),
      }),
    )
    tegning.liste = dreidListe(tegning.liste, vinkel, dreiemidt, speilet)
    advarsler.push(
      ...tegnLøype(tegning.liste, tegning.farger, {
        ...felles,
        bareLayout: true,
        objekter: alle.filter((o) => !fast.has(o.id)),
      }),
    )
    // Begge omgangene legger til løypas farger: behold den første av hver.
    const sett = new Set<number>()
    tegning.farger = tegning.farger.filter((f) => !sett.has(f.nummer) && Boolean(sett.add(f.nummer)))
  }

  const baseNavn =
    løype && valg.variant && harGafling(løype) ? `${løype.name} ${valg.variant}` : løype?.name
  const løypeTittel =
    baseNavn && visning?.delInfo && visning.antallDeler > 1
      ? delNavn(baseNavn, visning.delInfo.del, visning.antallDeler)
      : baseNavn
  const side: Sideoppsett = {
    bredde: papir.bredde,
    høyde: papir.høyde,
    utsnitt,
    x: (papir.bredde - bredde) / 2,
    y: (papir.høyde - høyde) / 2,
    forstørrelse,
    tittel: løypeTittel ? `${event.title} – ${løypeTittel}` : event.title,
  }
  return { liste: tegning.liste, farger: tegning.farger, side, advarsler, papir, utsnitt }
}

/**
 * Nordlinjene utskriften legger til, mellom kartets egne (eller alle, med
 * `alle`), utenom klippene, i fargen kartets linjer har fått. Linjene i
 * hvite felt som slipper dem gjennom, følger det tettere rutenettet.
 */
function tegnNordlinjer(
  tegning: Karttegning,
  valg: Nordlinjevalg,
  o: { boks: { minX: number; minY: number; maxX: number; maxY: number }; kropp: Kartkropp | null | undefined; alle: boolean; strekandel: number },
): void {
  const g = tegning.liste.nordlinjegitter
  if (!g) return
  const tetthet = valg.tetthet ?? 1
  const u = tegning.utstrekning
  const boks = {
    minX: Math.max(o.boks.minX, u.minX, o.kropp?.minX ?? -Infinity),
    minY: Math.max(o.boks.minY, u.minY, o.kropp?.minY ?? -Infinity),
    maxX: Math.min(o.boks.maxX, u.maxX, o.kropp?.maxX ?? Infinity),
    maxY: Math.min(o.boks.maxY, u.maxY, o.kropp?.maxY ?? Infinity),
  }
  const stykker = nordlinjestykker(g, tetthet, boks, valg.klipp ?? [], o.alle)
  if (stykker.length > 0) {
    const bane: Bane = []
    for (const [p, q] of stykker) bane.push(FLYTT, p.x, p.y, LINJE, q.x, q.y)
    tegning.liste.strek(g.farge, bane, g.bredde * o.strekandel, 0, 0)
  }
  tegning.liste.nordlinjegitter = tettereGitter(g, tetthet)
}

const pngDataCache = new Map<string, PngPiksler | null>()
const MAKS_PNG_CACHE = 32

/**
 * Pikslene i layoutbildene som ikke er JPEG, per objekt-id. En JPEG legges i
 * PDF-en som den er; en PNG må pakkes opp først, se `png.ts`.
 */
export async function lesBilder(event: EventData): Promise<Map<string, PngPiksler>> {
  const ut = new Map<string, PngPiksler>()
  for (const o of event.objekter ?? []) {
    // SVG tegnes som vektorgrafikk i loypeTegner, JPEG legges inn som den er.
    if (o.art !== 'bilde' || !o.bilde || o.bilde.format === 'svg') continue
    const data = o.bilde.data
    let png = pngDataCache.get(data)
    if (png === undefined) {
      const bytes = tilBytes(data)
      const lest = bytes ? await lesPng(bytes) : null
      png = lest && bytes ? { ...lest, fil: bytes } : null
      if (pngDataCache.size >= MAKS_PNG_CACHE) {
        const eldste = pngDataCache.keys().next().value
        if (eldste !== undefined) pngDataCache.delete(eldste)
      }
      pngDataCache.set(data, png)
    }
    if (png) ut.set(o.id, png)
  }
  return ut
}

/** Lager en trykk-PDF av en løype på kartet. */
export async function løypePdf(valg: LøypePdfValg): Promise<LøypePdf> {
  const kilde = await lesKart(valg.kart, valg.raster)
  const t = await løypetegning(kilde, valg)
  const pdf = await skrivPdf(t.liste, t.farger, t.side)
  return { pdf, advarsler: t.advarsler, papir: t.papir, utsnitt: t.utsnitt }
}

/** Flere løyper i én PDF, en side per løype. */
export interface LøyperPdf {
  pdf: Uint8Array
  /** Advarslene for hver side, i samme rekkefølge som sidene. */
  advarsler: string[][]
}

/**
 * Lager én PDF med en side for hver løype. Med `samleark` legges løypene i
 * stedet i felt på felles ark, i den rekkefølgen de kommer — hver løype (eller
 * del) midt i sitt felt, klippet til utsnittet sitt.
 */
export async function løyperPdf(
  kilde: Kartkilde,
  sider: Sidevalg[],
  tittel: string,
  samleark?: Samleark,
): Promise<LøyperPdf> {
  const tegnet = await tegnSidene(kilde, sider)
  const pdf = samleark
    ? await skrivPdfArk(await påFellesArk(tegnet, samleark, sider), tittel)
    : await skrivPdfSider(tegnet, tittel)
  return { pdf, advarsler: tegnet.map((t) => t.advarsler) }
}

/**
 * Løypene på felles ark, slik de står i PDF-en: kartene i feltene og
 * layouten fra kartoppsettet over. Til forhåndsvisningen av hele arket.
 */
export async function løyperPåArk(
  kilde: Kartkilde,
  sider: Sidevalg[],
  samleark: Samleark,
): Promise<{ ark: Pdfark[]; advarsler: string[][] }> {
  const tegnet = await tegnSidene(kilde, sider)
  const ark = await påFellesArk(tegnet, samleark, sider)
  return { ark, advarsler: tegnet.map((t) => t.advarsler) }
}

/**
 * Arkene slik de står i PDF-en, én per side eller løypene i felt på felles
 * ark. Til å lage bilder av utskriften framfor en PDF.
 */
export async function utskriftsark(
  kilde: Kartkilde,
  sider: Sidevalg[],
  samleark?: Samleark,
): Promise<{ ark: Pdfark[]; advarsler: string[][] }> {
  if (samleark) return løyperPåArk(kilde, sider, samleark)
  const tegnet = await tegnSidene(kilde, sider)
  return {
    ark: tegnet.map((t) => ({ bredde: t.side.bredde, høyde: t.side.høyde, felt: [t] })),
    advarsler: tegnet.map((t) => t.advarsler),
  }
}

/** Tegner hver side, med bildene og grunnkartet lest én gang. */
async function tegnSidene(kilde: Kartkilde, sider: Sidevalg[]): Promise<Løypetegning[]> {
  const bildeCache = new WeakMap<EventData, Map<string, PngPiksler>>()
  const grunnkartCache = new Map<string, Karttegning>()
  const tegnet: Løypetegning[] = []
  for (const s of sider) {
    let bilder = bildeCache.get(s.event)
    if (!bilder) {
      bilder = await lesBilder(s.event)
      bildeCache.set(s.event, bilder)
    }
    tegnet.push(await løypetegning(kilde, s, bilder, grunnkartCache))
  }
  return tegnet
}

/** Hvilke sider som står på hvilket ark, etter `egetArk` på sidene. */
export function fordelingFor(sider: Pick<Sidevalg, 'egetArk'>[], samleark: Samleark): Arkfordeling[] {
  return arkfordeling(
    sider.map((s) => Boolean(s.egetArk)),
    perArk(samleark),
  )
}

/** Tegningene på felles ark (og ark for seg), med layouten fra et kartoppsett over. */
async function påFellesArk(tegnet: Løypetegning[], samleark: Samleark, sider: Sidevalg[]): Promise<Pdfark[]> {
  const fordeling = fordelingFor(sider, samleark)
  return medArklayout(påSamleark(tegnet, samleark, fordeling), samleark, sider, fordeling)
}

/**
 * Fordeler tegningene på felles ark, hver midt i sitt felt. En løype med
 * eget ark står alene på arket den er tegnet for.
 */
export function påSamleark(
  tegnet: Løypetegning[],
  samleark: Samleark,
  fordeling: Arkfordeling[] = arkfordeling(
    tegnet.map(() => false),
    perArk(samleark),
  ),
): Pdfark[] {
  return fordeling.map((a) => {
    if (a.eget) {
      const t = tegnet[a.sider[0]!]!
      return { bredde: t.side.bredde, høyde: t.side.høyde, felt: [t] }
    }
    return {
      bredde: samleark.bredde,
      høyde: samleark.høyde,
      felt: a.sider.map((i, k) => {
        const t = tegnet[i]!
        const felt = feltstørrelse(samleark, k)
        const plass = feltplass(samleark, k)
        return {
          liste: t.liste,
          farger: t.farger,
          side: {
            ...t.side,
            x: plass.x + (felt.bredde - t.side.bredde) / 2 + t.side.x,
            y: plass.y + (felt.høyde - t.side.høyde) / 2 + t.side.y,
          },
        }
      }),
    }
  })
}

/**
 * Legger layouten fra et kartoppsett med kartvinduer over kartene på hvert
 * ark: det felles én gang, og det som hører til hvert vindu med løypa eller
 * delen som står der — så postbeskrivelsen og plassholderne gjelder den.
 * Layouten måles i millimeter på arket.
 */
export async function medArklayout(
  ark: Pdfark[],
  samleark: Samleark,
  sider: Sidevalg[],
  fordeling: Arkfordeling[] = fordelingFor(sider, samleark),
): Promise<Pdfark[]> {
  const layout = samleark.layout
  if (!layout) return ark
  const bilder = await lesBilder({ objekter: [...layout.felles, ...layout.perVindu.flat()] } as EventData)
  const side: Sideoppsett = {
    bredde: samleark.bredde,
    høyde: samleark.høyde,
    utsnitt: { minX: 0, minY: 0, maxX: samleark.bredde, maxY: samleark.høyde },
    x: 0,
    y: 0,
    forstørrelse: 1,
    tittel: '',
  }
  const tegn = (objekter: Kartobjekt[], s: Sidevalg) => {
    const liste = new Tegneliste()
    const farger: Farge[] = []
    tegnLøype(liste, farger, {
      event: s.event,
      løype: s.løypeId === null ? null : (s.event.courses.find((c) => c.id === s.løypeId) ?? null),
      ...(s.variant !== undefined ? { variant: s.variant } : {}),
      ...(s.del !== undefined ? { del: s.del } : {}),
      // Kartets millimeter er arkets: layouten står i millimeter på arket.
      paatrykk: { ...s.paatrykk, kartmålestokk: s.paatrykk.utskriftsmålestokk },
      ...(s.lilla ? { lilla: s.lilla } : {}),
      bilder,
      kartinfo: s.kartinfo,
      løpsdato: s.løpsdato,
      bareLayout: true,
      objekter,
    })
    return { liste, farger, side }
  }
  return ark.map((a, nr) => {
    const plass = fordeling[nr]
    // En løype med eget ark har sin egen layout, ikke oppsettets.
    if (!plass || plass.eget) return a
    const påArket = plass.sider.map((i) => sider[i]!)
    const først = påArket[0]
    if (!først) return a
    const felt = [...a.felt]
    if (layout.felles.length > 0) felt.push(tegn(layout.felles, først))
    // Har vinduene på arket ulik målestokk, står målestokken ved løypenavnet
    // i hvert av dem.
    const ulik = new Set(påArket.map((s) => s.paatrykk.utskriftsmålestokk)).size > 1
    const medMålestokk = (o: Kartobjekt): Kartobjekt =>
      ulik && o.art === 'tekst' && o.tekst?.includes('$(CourseName)') && !o.tekst.includes('$(PrintScale)')
        ? { ...o, tekst: `${o.tekst} · $(PrintScale)` }
        : o
    layout.perVindu.forEach((alle, k) => {
      const s = påArket[k]
      if (!s) return
      const objekter = alle.map(medMålestokk)
      // En postbeskrivelse løypa har fått satt ut, står i feltet med kartet;
      // da tegnes ikke den fra oppsettet i tillegg.
      const egen = (s.event.objekter ?? []).some((o) => o.art === 'beskrivelse')
      const disse = egen ? objekter.filter((o) => o.art !== 'beskrivelse') : objekter
      if (disse.length > 0) felt.push(tegn(disse, s))
    })
    return { ...a, felt }
  })
}

function medLuft<B extends { minX: number; minY: number; maxX: number; maxY: number }>(b: B | null, luft: number) {
  return b ? { minX: b.minX - luft, minY: b.minY - luft, maxX: b.maxX + luft, maxY: b.maxY + luft } : null
}

/** Et utsnitt som rommer postene, med luft rundt. */
function rundtPostene(
  event: EventData,
  ider: string[] | undefined,
  posisjon: (post: Control) => Punkt,
  luft: number,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const med = ider ? new Set(ider) : null
  const poster = event.controls.filter((c) => !med || med.has(c.id))
  if (poster.length === 0) throw new Error('Løypa har ingen poster å lage utsnitt rundt.')
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const c of poster) {
    const p = posisjon(c)
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX: minX - luft, minY: minY - luft, maxX: maxX + luft, maxY: maxY + luft }
}
