import { projDefinition, type MapCrs } from './geo'

/**
 * Leser OpenOrienteering Mapper-kart (.omap og .xmap).
 *
 * Begge filendelsene bruker samme XML-skjema
 * (`http://openorienteering.org/apps/mapper/xml/v2`): `.omap` er kompakt med
 * koordinater som semikolondelte strenger, mens `.xmap` er innrykket med
 * `<coord>`-elementer. Eldre binære `.omap`-filer (før OOMapper 0.6 / 2015)
 * starter med `OMAP` og avvises med en forklarende melding.
 *
 * Parseren er strømmende og uten avhengighet til `DOMParser`, så den kjører
 * like godt i Web Workers, nettleser og Node, og uten å bygge et helt DOM-tre
 * i minnet for store kartfiler.
 *
 * Koordinatkonvensjoner ved innlesing:
 *  - OOMapper lagrer koordinater i mikrometer (0,001 mm) med y pekende nedover.
 *  - Her regnes alle koordinater om til kart-millimeter med y pekende oppover
 *    (`x = råX / 1000`, `y = -råY / 1000`), som stemmer direkte med Purple Pen
 *    og resten av appen.
 *  - Dreininger på punkt- og tekstobjekter er med klokka i OOMapper (y ned) og
 *    negeres derfor til radianer mot klokka i y-opp. Mønstervinkler i
 *    flatesymboler er allerede mot klokka.
 */

// --- Koordinatflagg (MapCoord::Flag i OpenOrienteering Mapper) --------------

/** Startanker på en kubisk Bézier-kurve: de to neste punktene er kontrollpunkter. */
export const OMAP_KURVE_START = 1
/** Lukker delbanen tilbake til delbanens startpunkt. */
export const OMAP_LUKK = 2
/** Opphold i linja uten å avslutte objektet. */
export const OMAP_GAP = 4
/** Avslutter gjeldende delbane (neste punkt starter et hull eller en ny delbane). */
export const OMAP_HULL = 16
/** Strekpunkt / hjørnepunkt (nullstiller strekmønsteret og kan bære dash-symbol). */
export const OMAP_DASH = 32

// --- Datamodell -------------------------------------------------------------

/** Ett koordinatpunkt i kart-millimeter (y oppover). */
export interface OmapPunkt {
  x: number
  y: number
  flagg: number
}

export interface OmapFarge {
  /** Prioritet i fargetabellen (0 ligger øverst) — brukes også som farge-id. */
  prioritet: number
  navn: string
  /** CMYK, hver kanal 0..1. */
  cmyk: [number, number, number, number]
  /** RGB, hver kanal 0..1. */
  rgb: [number, number, number]
  opacity: number
  /** Sann når fargen trykkes over det som ligger under (spotcolor uten knockout). */
  overtrykk: boolean
}

export interface OmapElement {
  symbol: OmapSymbol
  punkter: OmapPunkt[]
  /** Dreining i radianer mot klokka (y oppover). */
  rotasjon: number
}

export interface OmapPunktSymbol {
  type: 1
  id: number
  kode: string
  navn: string
  skjult: boolean
  roterbar: boolean
  /** Indre radius i mm. */
  indreRadius: number
  /** Fargeprioritet eller -1. */
  indreFarge: number
  /** Strekbredde på ytre sirkel i mm. */
  ytreBredde: number
  /** Fargeprioritet eller -1. */
  ytreFarge: number
  elementer: OmapElement[]
}

export interface OmapLinjeKant {
  farge: number
  /** Strekbredde i mm. */
  bredde: number
  /** Forskyvning utenfor hovedlinjas ytterkant i mm. */
  forskyvning: number
  stiplet: boolean
  /** Streklengde i mm. */
  streklengde: number
  /** Mellomrom i mm. */
  mellomrom: number
}

export interface OmapLinjeSymbol {
  type: 2
  id: number
  kode: string
  navn: string
  skjult: boolean
  farge: number
  /** Strekbredde i mm. */
  bredde: number
  minLengde: number
  /** 0 bevel, 1 miter, 2 round. */
  hjørne: number
  /** 0 flat, 1 round, 2 square, 3 pointed. */
  ende: number
  startForskyvning: number
  sluttForskyvning: number
  stiplet: boolean
  streklengde: number
  mellomrom: number
  strekerIGruppe: number
  gruppeMellomrom: number
  halvEndestrek: boolean
  segmentLengde: number
  endeLengde: number
  visMinstEttSymbol: boolean
  minMidSymboler: number
  minMidSymbolerLukket: number
  midSymbolerPerSted: number
  midSymbolAvstand: number
  /** 0 midt på strek, 1 midt på strekgruppe, 2 midt i mellomrom, 99 ingen. */
  midSymbolPlassering: number
  skjulDashVedEnder: boolean
  startSymbol?: OmapPunktSymbol
  midSymbol?: OmapPunktSymbol
  sluttSymbol?: OmapPunktSymbol
  dashSymbol?: OmapPunktSymbol
  venstreKant?: OmapLinjeKant
  høyreKant?: OmapLinjeKant
}

export interface OmapFlateMønster {
  /** 1 parallelle linjer, 2 punktrutenett. */
  type: 1 | 2
  /** Vinkel i radianer mot klokka (y oppover). */
  vinkel: number
  roterbar: boolean
  /** 0 klipp mot kanten, 1 ikke klipp hvis helt inni, 2 hvis senter inni, 3 hvis delvis inni. */
  klipp: number
  linjeAvstand: number
  linjeForskyvning: number
  langsForskyvning: number
  /** For type 1 (linjemønster). */
  farge: number
  linjeBredde: number
  /** For type 2 (punktrutenett). */
  punktAvstand: number
  punktSymbol?: OmapPunktSymbol
}

export interface OmapFlateSymbol {
  type: 4
  id: number
  kode: string
  navn: string
  skjult: boolean
  farge: number
  mønstre: OmapFlateMønster[]
}

export interface OmapTekstSymbol {
  type: 8
  id: number
  kode: string
  navn: string
  skjult: boolean
  roterbar: boolean
  skriftNavn: string
  /** Skriftstørrelse i mm. */
  skriftStørrelse: number
  fet: boolean
  kursiv: boolean
  farge: number
  linjeAvstand: number
}

export type OmapKombinertDel =
  | { symbolId: number }
  | { privat: OmapSymbol }

export interface OmapKombinertSymbol {
  type: 16
  id: number
  kode: string
  navn: string
  skjult: boolean
  deler: OmapKombinertDel[]
}

export type OmapSymbol =
  | OmapPunktSymbol
  | OmapLinjeSymbol
  | OmapFlateSymbol
  | OmapTekstSymbol
  | OmapKombinertSymbol

export interface OmapObjekt {
  /** 0 punkt, 1 bane (linje eller flate), 4 tekst. */
  type: 0 | 1 | 4
  symbol: number
  punkter: OmapPunkt[]
  /** Dreining i radianer mot klokka (y oppover) for punkt/tekst, eller mønsterrotasjon for flate. */
  rotasjon: number
  /** Mønsterets forankringspunkt i kart-mm (y oppover), når satt på flateobjektet. */
  mønsterOpprinnelse?: { x: number; y: number }
  tekst?: string
  /** 0 venstre, 1 midt, 2 høyre. */
  hJuster?: number
  /** 0 grunnlinje, 1 topp, 2 midt, 3 bunn. */
  vJuster?: number
  /** Tekstboks i mm, når oppgitt. */
  boks?: { bredde: number; høyde: number }
}

export interface OmapGeoref {
  scale: number
  grivation: number
  declination: number
  /** Papirets referansepunkt i kart-mm (y oppover). */
  refMap: { x: number; y: number }
  /** Projeksjonens referansepunkt i meter, når georeferert. */
  refProj?: { x: number; y: number }
  refGeo?: { lat: number; lon: number }
  crsId: string
  crsSpec?: string
  crsParams: string[]
}

export interface OmapKart {
  versjon: number
  georef: OmapGeoref
  crs: MapCrs
  farger: OmapFarge[]
  symboler: Map<number, OmapSymbol>
  objekter: OmapObjekt[]
}

// --- Formatgjenkjenning -----------------------------------------------------

/**
 * Kjenner igjen en OpenOrienteering Mapper-fil på innholdet:
 *  - `'xml'` for moderne XML-baserte `.omap`- og `.xmap`-filer
 *  - `'gammel'` for binære `.omap`-filer fra før versjon 0.6 (2015)
 *  - `null` for alt annet (OCAD, PNG, JPEG, …)
 */
export function omapFormat(buffer: ArrayBuffer | Uint8Array): 'xml' | 'gammel' | null {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  if (bytes.byteLength < 4) return null
  // Gammelt binært OOMapper-format starter med ASCII "OMAP".
  if (
    bytes[0] === 0x4f &&
    bytes[1] === 0x4d &&
    bytes[2] === 0x41 &&
    bytes[3] === 0x50
  ) {
    return 'gammel'
  }
  // Hopp over eventuell UTF-8 BOM og blanke tegn før XML-start.
  let start = 0
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3
  while (
    start < bytes.byteLength &&
    start < 64 &&
    (bytes[start] === 0x20 ||
      bytes[start] === 0x09 ||
      bytes[start] === 0x0a ||
      bytes[start] === 0x0d)
  ) {
    start++
  }
  if (start >= bytes.byteLength || bytes[start] !== 0x3c /* '<' */) return null
  const hode = new TextDecoder().decode(
    bytes.subarray(start, Math.min(bytes.byteLength, start + 512)),
  )
  if (
    /<map\b/.test(hode) &&
    hode.includes('openorienteering.org/apps/mapper/xml')
  ) {
    return 'xml'
  }
  return null
}

/** Sann for en lesbar XML-basert OpenOrienteering Mapper-fil (.omap / .xmap). */
export function erOmap(buffer: ArrayBuffer | Uint8Array): boolean {
  return omapFormat(buffer) === 'xml'
}

export const GAMMEL_OMAP_FEIL =
  'Fila er i et gammelt binært OpenOrienteering Mapper-format (før versjon 0.6). ' +
  'Åpne den i en nyere versjon av OpenOrienteering Mapper og lagre den på nytt som .omap eller .xmap.'

// --- Georeferering -> MapCrs ------------------------------------------------

/**
 * Tolker OOMappers `<projected_crs>` til en EPSG-kode appen kan regne i
 * (`projDefinition`), eller `null` hvis kartet er lokalt / bruker en ukjent projeksjon.
 */
export function epsgFraOmapGeoref(geo: OmapGeoref): { code: number | null; name: string | null } {
  const id = geo.crsId.trim()
  const lav = id.toLowerCase()
  if (!id || lav === 'local' || lav === 'local coordinates') {
    return { code: null, name: null }
  }

  const prøv = (kode: number, navn?: string) =>
    projDefinition(kode) ? { code: kode, name: navn ?? `EPSG:${kode}` } : null

  const spec = geo.crsSpec ?? ''
  const erEtrs89 = /\+ellps=GRS80\b/i.test(spec) || /etrs89/i.test(id)

  // 1. Eksplisitt EPSG-parameter eller +init=epsg:NNNN
  if (lav === 'epsg' && geo.crsParams[0]) {
    const k = Number(geo.crsParams[0].trim())
    if (Number.isInteger(k)) {
      const treff = prøv(k, utmNavn(k) ?? `EPSG:${k}`)
      if (treff) return treff
    }
  }
  const initTreff = spec.match(/\+init=epsg:(\d+)/i)
  if (initTreff) {
    const k = Number(initTreff[1])
    const treff = prøv(k, utmNavn(k) ?? `EPSG:${k}`)
    if (treff) return treff
  }

  // 2. UTM fra id="UTM" + parameter ("32 N", "33 S", "32N")
  if (lav === 'utm' && geo.crsParams[0]) {
    const m = geo.crsParams[0].trim().match(/^(\d{1,2})\s*([NS])?$/i)
    if (m) {
      const sone = Number(m[1])
      const sør = (m[2] ?? 'N').toUpperCase() === 'S'
      const k = utmEpsgFraSone(sone, sør, erEtrs89)
      if (k !== null) {
        const treff = prøv(k, utmNavn(k) ?? `UTM ${sone}${sør ? 'S' : 'N'}`)
        if (treff) return treff
      }
    }
  }

  // 3. PROJ.4-streng med +proj=utm +zone=N
  const utmTreff = spec.match(/\+proj=utm\b/i)
  if (utmTreff) {
    const soneTreff = spec.match(/\+zone=(\d{1,2})\b/i)
    if (soneTreff) {
      const sone = Number(soneTreff[1])
      const sør = /\+south\b/i.test(spec)
      const k = utmEpsgFraSone(sone, sør, erEtrs89)
      if (k !== null) {
        const treff = prøv(k, utmNavn(k) ?? `UTM ${sone}${sør ? 'S' : 'N'}`)
        if (treff) return treff
      }
    }
  }

  return { code: null, name: id || null }
}

function utmEpsgFraSone(sone: number, sør: boolean, etrs89: boolean): number | null {
  if (sone < 1 || sone > 60) return null
  if (!sør && etrs89 && sone >= 28 && sone <= 38) return 25800 + sone
  return (sør ? 32700 : 32600) + sone
}

function utmNavn(epsg: number): string | null {
  if (epsg >= 25828 && epsg <= 25838) return `ETRS89 / UTM sone ${epsg - 25800}N`
  if (epsg >= 32601 && epsg <= 32660) return `WGS 84 / UTM sone ${epsg - 32600}N`
  if (epsg >= 32701 && epsg <= 32760) return `WGS 84 / UTM sone ${epsg - 32700}S`
  return null
}

/**
 * Regner OOMappers `<georeferencing>` om til appens `MapCrs`.
 *
 * OOMapper forankrer projeksjonen i `refMap` (som ikke trenger å være origo).
 * Vi flytter forankringen tilbake til papirets origo `(0, 0)` langs
 * grivasjonen, slik at `mmToWorld(x, y, crs)` gir eksakt samme projiserte
 * meter som OOMappers egen `Georeferencing::toProjectedCoords`.
 */
export function mapCrsFraOmap(geo: OmapGeoref): MapCrs {
  const scale = Number.isFinite(geo.scale) && geo.scale > 0 ? geo.scale : 10000
  const grivation = Number.isFinite(geo.grivation) ? geo.grivation : 0
  const { code, name } = epsgFraOmapGeoref(geo)

  let easting = 0
  let northing = 0
  if (geo.refProj && Number.isFinite(geo.refProj.x) && Number.isFinite(geo.refProj.y)) {
    const f = scale / 1000
    const t = (-grivation * Math.PI) / 180
    const cos = Math.cos(t)
    const sin = Math.sin(t)
    const rx = geo.refMap.x * cos - geo.refMap.y * sin
    const ry = geo.refMap.x * sin + geo.refMap.y * cos
    easting = geo.refProj.x - rx * f
    northing = geo.refProj.y - ry * f
  }

  return { easting, northing, scale, code, name, grivation }
}

// --- Strømmende XML-leser ---------------------------------------------------

type Attrs = Record<string, string>

interface XmlLytter {
  start(tag: string, attrs: Attrs, tom: boolean): void
  tekst(verdi: string): void
  slutt(tag: string): void
}

function avkodXml(s: string): string {
  if (!s.includes('&')) return s
  return s.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (_, ent: string) => {
    switch (ent) {
      case 'amp':
        return '&'
      case 'lt':
        return '<'
      case 'gt':
        return '>'
      case 'quot':
        return '"'
      case 'apos':
        return "'"
      default: {
        const kode = ent[1] === 'x' || ent[1] === 'X'
          ? parseInt(ent.slice(2), 16)
          : parseInt(ent.slice(1), 10)
        return Number.isInteger(kode) && kode >= 0 && kode <= 0x10ffff
          ? String.fromCodePoint(kode)
          : `&${ent};`
      }
    }
  })
}

function lesXml(xml: string, lytter: XmlLytter): void {
  const n = xml.length
  let i = 0

  while (i < n) {
    const lt = xml.indexOf('<', i)
    if (lt < 0) {
      if (i < n) lytter.tekst(xml.slice(i))
      break
    }
    if (lt > i) lytter.tekst(xml.slice(i, lt))

    const neste = xml.charCodeAt(lt + 1)
    // Kommentar <!-- ... -->, CDATA <![CDATA[ ... ]]>, eller DOCTYPE <!...>
    if (neste === 0x21 /* '!' */) {
      if (xml.startsWith('<!--', lt)) {
        const slutt = xml.indexOf('-->', lt + 4)
        i = slutt < 0 ? n : slutt + 3
        continue
      }
      if (xml.startsWith('<![CDATA[', lt)) {
        const slutt = xml.indexOf(']]>', lt + 9)
        if (slutt < 0) {
          lytter.tekst(xml.slice(lt + 9))
          break
        }
        lytter.tekst(xml.slice(lt + 9, slutt))
        i = slutt + 3
        continue
      }
      const slutt = xml.indexOf('>', lt + 2)
      i = slutt < 0 ? n : slutt + 1
      continue
    }
    // Prosesseringsinstruksjon <?...?>
    if (neste === 0x3f /* '?' */) {
      const slutt = xml.indexOf('?>', lt + 2)
      i = slutt < 0 ? n : slutt + 2
      continue
    }
    // Sluttagg </tag>
    if (neste === 0x2f /* '/' */) {
      const slutt = xml.indexOf('>', lt + 2)
      if (slutt < 0) break
      const tag = xml.slice(lt + 2, slutt).trim()
      lytter.slutt(tag)
      i = slutt + 1
      continue
    }

    // Starttagg <tag attr="val" ...> eller <tag .../>
    let p = lt + 1
    while (p < n) {
      const c = xml.charCodeAt(p)
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d || c === 0x2f || c === 0x3e) break
      p++
    }
    const tag = xml.slice(lt + 1, p)
    const attrs: Attrs = {}
    let tom = false

    while (p < n) {
      // Hopp over mellomrom
      while (p < n) {
        const c = xml.charCodeAt(p)
        if (c !== 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) break
        p++
      }
      if (p >= n) break
      const c = xml.charCodeAt(p)
      if (c === 0x3e /* '>' */) {
        p++
        break
      }
      if (c === 0x2f /* '/' */ && xml.charCodeAt(p + 1) === 0x3e) {
        tom = true
        p += 2
        break
      }
      // Attributtnavn
      const navnStart = p
      while (p < n) {
        const cc = xml.charCodeAt(p)
        if (cc === 0x3d || cc === 0x20 || cc === 0x09 || cc === 0x0a || cc === 0x0d || cc === 0x2f || cc === 0x3e) break
        p++
      }
      const navn = xml.slice(navnStart, p)
      while (p < n && (xml.charCodeAt(p) === 0x20 || xml.charCodeAt(p) === 0x09)) p++
      if (xml.charCodeAt(p) !== 0x3d /* '=' */) {
        // Et løst tegn (f.eks. `/` uten `>`) gir tomt attributtnavn; gå videre så løkka ikke henger.
        if (p === navnStart) p++
        continue
      }
      p++
      while (p < n && (xml.charCodeAt(p) === 0x20 || xml.charCodeAt(p) === 0x09)) p++
      const sitat = xml.charCodeAt(p)
      if (sitat === 0x22 /* '"' */ || sitat === 0x27 /* "'" */) {
        p++
        const valStart = p
        const valSlutt = xml.indexOf(sitat === 0x22 ? '"' : "'", p)
        if (valSlutt < 0) {
          p = n
          break
        }
        attrs[navn] = avkodXml(xml.slice(valStart, valSlutt))
        p = valSlutt + 1
      }
    }

    lytter.start(tag, attrs, tom)
    if (tom) lytter.slutt(tag)
    i = p
  }
}

// --- Hjelpere for tall og koordinater ---------------------------------------

const tall = (v: string | undefined, standard = 0): number => {
  if (v === undefined || v === '') return standard
  const n = Number(v)
  return Number.isFinite(n) ? n : standard
}

const heltall = (v: string | undefined, standard = 0): number => {
  if (v === undefined || v === '') return standard
  const n = parseInt(v, 10)
  return Number.isFinite(n) ? n : standard
}

const bool = (v: string | undefined, standard = false): boolean =>
  v === undefined ? standard : v === 'true' || v === '1'

const umTilMm = (v: string | undefined, standard = 0): number => tall(v, standard) / 1000
const neg = (v: number): number => (v === 0 ? 0 : -v)

/** Parser kompakt `<coords>`-streng (`x y [flags];x y;...`) til kart-mm (y opp). */
function parseKompakteKoordinater(tekst: string, ut: OmapPunkt[]): void {
  const n = tekst.length
  let i = 0
  while (i < n) {
    // Hopp over mellomrom og tomme semikolon
    while (i < n) {
      const c = tekst.charCodeAt(i)
      if (c !== 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d && c !== 0x3b) break
      i++
    }
    if (i >= n) break
    let slutt = tekst.indexOf(';', i)
    if (slutt < 0) slutt = n

    // Les opp til 3 heltall: x, y, og valgfritt flagg
    let p = i
    const nesteTall = (): number | null => {
      while (p < slutt && (tekst.charCodeAt(p) === 0x20 || tekst.charCodeAt(p) === 0x09)) p++
      if (p >= slutt) return null
      let fortegn = 1
      if (tekst.charCodeAt(p) === 0x2d /* '-' */) {
        fortegn = -1
        p++
      } else if (tekst.charCodeAt(p) === 0x2b /* '+' */) {
        p++
      }
      let v = 0
      let fant = false
      while (p < slutt) {
        const d = tekst.charCodeAt(p) - 0x30
        if (d < 0 || d > 9) break
        v = v * 10 + d
        fant = true
        p++
      }
      return fant ? fortegn * v : null
    }

    const rx = nesteTall()
    const ry = nesteTall()
    const rf = nesteTall()
    if (rx !== null && ry !== null) {
      ut.push({ x: rx / 1000, y: neg(ry / 1000), flagg: rf ?? 0 })
    }
    i = slutt + 1
  }
}

function cmykTilRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)]
}

// --- OOMapper-parser --------------------------------------------------------

type Kontekst =
  | { t: 'map' }
  | { t: 'georef'; del: 'rot' | 'proj' | 'geo' }
  | { t: 'colors' }
  | { t: 'color'; farge: OmapFarge; harSpot: boolean; knockout: boolean }
  | { t: 'symbols' }
  | { t: 'symbol'; sym: OmapSymbol; topp: boolean }
  | { t: 'point_symbol'; sym: OmapPunktSymbol }
  | { t: 'element'; eier: OmapPunktSymbol; el: { symbol?: OmapSymbol; punkter: OmapPunkt[]; rotasjon: number } }
  | { t: 'line_symbol'; sym: OmapLinjeSymbol }
  | { t: 'borders'; sym: OmapLinjeSymbol; kanter: OmapLinjeKant[] }
  | { t: 'sub_symbol'; mål: (s: OmapPunktSymbol) => void }
  | { t: 'area_symbol'; sym: OmapFlateSymbol }
  | { t: 'area_pattern'; sym: OmapFlateSymbol; mønster: OmapFlateMønster }
  | { t: 'text_symbol'; sym: OmapTekstSymbol }
  | { t: 'combined_symbol'; sym: OmapKombinertSymbol }
  | { t: 'combined_part'; sym: OmapKombinertSymbol }
  | { t: 'parts' }
  | { t: 'part' }
  | { t: 'objects' }
  | { t: 'object'; obj: OmapObjekt; iElement?: { punkter: OmapPunkt[]; rotasjon: number } }
  | { t: 'obj_pattern'; obj: OmapObjekt }
  | { t: 'coords'; punkter: OmapPunkt[]; buf: string }
  | { t: 'tekst'; mål: (s: string) => void; buf: string }
  | { t: 'ignorer'; dybde: number }

function lagTomtSymbol(attrs: Attrs): OmapSymbol {
  const type = heltall(attrs.type, 1)
  const id = heltall(attrs.id, -1)
  const kode = attrs.code ?? ''
  const navn = attrs.name ?? ''
  const skjult = bool(attrs.is_hidden, false)
  if (type === 2) {
    return {
      type: 2,
      id,
      kode,
      navn,
      skjult,
      farge: -1,
      bredde: 0,
      minLengde: 0,
      hjørne: 1,
      ende: 0,
      startForskyvning: 0,
      sluttForskyvning: 0,
      stiplet: false,
      streklengde: 4,
      mellomrom: 1,
      strekerIGruppe: 1,
      gruppeMellomrom: 0.5,
      halvEndestrek: false,
      segmentLengde: 4,
      endeLengde: 0,
      visMinstEttSymbol: true,
      minMidSymboler: 0,
      minMidSymbolerLukket: 0,
      midSymbolerPerSted: 1,
      midSymbolAvstand: 0,
      midSymbolPlassering: 0,
      skjulDashVedEnder: false,
    }
  }
  if (type === 4) {
    return {
      type: 4,
      id,
      kode,
      navn,
      skjult,
      farge: -1,
      mønstre: [],
    }
  }
  if (type === 8) {
    return {
      type: 8,
      id,
      kode,
      navn,
      skjult,
      roterbar: false,
      skriftNavn: 'Arial',
      skriftStørrelse: 2,
      fet: false,
      kursiv: false,
      farge: -1,
      linjeAvstand: 1,
    }
  }
  if (type === 16) {
    return {
      type: 16,
      id,
      kode,
      navn,
      skjult,
      deler: [],
    }
  }
  return {
    type: 1,
    id,
    kode,
    navn,
    skjult,
    roterbar: false,
    indreRadius: 0,
    indreFarge: -1,
    ytreBredde: 0,
    ytreFarge: -1,
    elementer: [],
  }
}

/** Leser en OpenOrienteering Mapper-fil (.omap eller .xmap) til `OmapKart`. */
export function lesOmapFil(buffer: ArrayBuffer | Uint8Array): OmapKart {
  const format = omapFormat(buffer)
  if (format === 'gammel') throw new Error(GAMMEL_OMAP_FEIL)
  if (format !== 'xml') {
    throw new Error('Fila er ikke en gyldig OpenOrienteering Mapper-fil (.omap / .xmap).')
  }

  const xml = new TextDecoder('utf-8').decode(
    buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer),
  )

  let versjon = 0
  const georef: OmapGeoref = {
    scale: 10000,
    grivation: 0,
    declination: 0,
    refMap: { x: 0, y: 0 },
    crsId: 'Local',
    crsParams: [],
  }
  const farger: OmapFarge[] = []
  const symboler = new Map<number, OmapSymbol>()
  const objekter: OmapObjekt[] = []

  const stakk: Kontekst[] = []
  const topp = () => stakk[stakk.length - 1]

  lesXml(xml, {
    start(tag, attrs) {
      const k = topp()

      // Ignorer hele undertrær vi ikke trenger (<templates>, <view>, <undo>, <print>, <tags>, <description>, ...)
      if (k?.t === 'ignorer') {
        k.dybde++
        return
      }

      if (!k) {
        if (tag === 'map') {
          versjon = heltall(attrs.version, 0)
          stakk.push({ t: 'map' })
        }
        return
      }

      if (k.t === 'map') {
        if (tag === 'barrier') return // Gjennomsiktig wrapper i OOMapper XML
        if (tag === 'georeferencing') {
          georef.scale = tall(attrs.scale, 10000)
          georef.grivation = tall(attrs.grivation, 0)
          georef.declination = tall(attrs.declination, 0)
          stakk.push({ t: 'georef', del: 'rot' })
          return
        }
        if (tag === 'colors') {
          stakk.push({ t: 'colors' })
          return
        }
        if (tag === 'symbols') {
          stakk.push({ t: 'symbols' })
          return
        }
        if (tag === 'parts') {
          stakk.push({ t: 'parts' })
          return
        }
        stakk.push({ t: 'ignorer', dybde: 1 })
        return
      }

      if (k.t === 'georef') {
        if (tag === 'projected_crs') {
          georef.crsId = attrs.id ?? 'Local'
          k.del = 'proj'
          return
        }
        if (tag === 'geographic_crs') {
          k.del = 'geo'
          return
        }
        if (tag === 'ref_point') {
          const x = tall(attrs.x, 0)
          const y = tall(attrs.y, 0)
          if (k.del === 'proj') {
            georef.refProj = { x, y }
          } else if (k.del === 'rot') {
            // Papirets referansepunkt i OOMapper er i mm med y nedover -> neger y.
            georef.refMap = { x, y: neg(y) }
          }
          return
        }
        if (tag === 'ref_point_deg') {
          georef.refGeo = { lat: tall(attrs.lat, 0), lon: tall(attrs.lon, 0) }
          return
        }
        if (tag === 'spec' && k.del === 'proj') {
          stakk.push({ t: 'tekst', buf: '', mål: (s) => { georef.crsSpec = s.trim() } })
          return
        }
        if (tag === 'parameter' && k.del === 'proj') {
          stakk.push({ t: 'tekst', buf: '', mål: (s) => { georef.crsParams.push(s.trim()) } })
          return
        }
        return
      }

      if (k.t === 'colors') {
        if (tag === 'color') {
          const c = tall(attrs.c, 0)
          const m = tall(attrs.m, 0)
          const y = tall(attrs.y, 0)
          const kv = tall(attrs.k, 0)
          const farge: OmapFarge = {
            prioritet: heltall(attrs.priority, farger.length),
            navn: attrs.name ?? '',
            cmyk: [c, m, y, kv],
            rgb: cmykTilRgb(c, m, y, kv),
            opacity: tall(attrs.opacity, 1),
            overtrykk: false,
          }
          stakk.push({ t: 'color', farge, harSpot: false, knockout: false })
        }
        return
      }

      if (k.t === 'color') {
        if (tag === 'spotcolors') {
          k.harSpot = true
          k.knockout = bool(attrs.knockout, false)
        } else if (tag === 'rgb' && attrs.r !== undefined && attrs.g !== undefined && attrs.b !== undefined) {
          k.farge.rgb = [tall(attrs.r, 0), tall(attrs.g, 0), tall(attrs.b, 0)]
        }
        return
      }

      if (k.t === 'symbols') {
        if (tag === 'symbol') {
          stakk.push({ t: 'symbol', sym: lagTomtSymbol(attrs), topp: true })
        }
        return
      }

      if (k.t === 'symbol') {
        const s = k.sym
        if (tag === 'description') {
          stakk.push({ t: 'ignorer', dybde: 1 })
          return
        }
        if (tag === 'point_symbol' && s.type === 1) {
          s.roterbar = bool(attrs.rotatable, false)
          s.indreRadius = umTilMm(attrs.inner_radius, 0)
          s.indreFarge = heltall(attrs.inner_color, -1)
          s.ytreBredde = umTilMm(attrs.outer_width, 0)
          s.ytreFarge = heltall(attrs.outer_color, -1)
          stakk.push({ t: 'point_symbol', sym: s })
          return
        }
        if (tag === 'line_symbol' && s.type === 2) {
          s.farge = heltall(attrs.color, -1)
          s.bredde = umTilMm(attrs.line_width, 0)
          s.minLengde = umTilMm(attrs.minimum_length, 0)
          s.hjørne = heltall(attrs.join_style, 1)
          s.ende = heltall(attrs.cap_style, 0)
          s.startForskyvning = umTilMm(attrs.start_offset, 0)
          s.sluttForskyvning = umTilMm(attrs.end_offset, 0)
          s.stiplet = bool(attrs.dashed, false)
          s.streklengde = umTilMm(attrs.dash_length, 4000)
          s.mellomrom = umTilMm(attrs.break_length, 1000)
          s.strekerIGruppe = Math.max(1, heltall(attrs.dashes_in_group, 1))
          s.gruppeMellomrom = umTilMm(attrs.in_group_break_length, 500)
          s.halvEndestrek = bool(attrs.half_outer_dashes, false)
          s.segmentLengde = umTilMm(attrs.segment_length, 4000)
          s.endeLengde = umTilMm(attrs.end_length, 0)
          s.visMinstEttSymbol = bool(attrs.show_at_least_one_symbol, false)
          s.minMidSymboler = heltall(attrs.minimum_mid_symbol_count, 0)
          s.minMidSymbolerLukket = heltall(attrs.minimum_mid_symbol_count_when_closed, 0)
          s.midSymbolerPerSted = heltall(attrs.mid_symbols_per_spot, 1)
          s.midSymbolAvstand = umTilMm(attrs.mid_symbol_distance, 0)
          s.midSymbolPlassering = heltall(attrs.mid_symbol_placement, 0)
          s.skjulDashVedEnder = bool(attrs.suppress_dash_symbol_at_ends, false)
          stakk.push({ t: 'line_symbol', sym: s })
          return
        }
        if (tag === 'area_symbol' && s.type === 4) {
          s.farge = heltall(attrs.inner_color, -1)
          stakk.push({ t: 'area_symbol', sym: s })
          return
        }
        if (tag === 'text_symbol' && s.type === 8) {
          s.roterbar = bool(attrs.rotatable, false)
          stakk.push({ t: 'text_symbol', sym: s })
          return
        }
        if (tag === 'combined_symbol' && s.type === 16) {
          stakk.push({ t: 'combined_symbol', sym: s })
          return
        }
        return
      }

      if (k.t === 'point_symbol') {
        if (tag === 'element') {
          stakk.push({ t: 'element', eier: k.sym, el: { punkter: [], rotasjon: 0 } })
        }
        return
      }

      if (k.t === 'element') {
        if (tag === 'symbol') {
          stakk.push({ t: 'symbol', sym: lagTomtSymbol(attrs), topp: false })
        } else if (tag === 'object') {
          const objType = heltall(attrs.type, 1) as 0 | 1 | 4
          const obj: OmapObjekt = {
            type: objType,
            symbol: -1,
            punkter: k.el.punkter,
            rotasjon: neg(tall(attrs.rotation, 0)),
          }
          k.el.rotasjon = obj.rotasjon
          stakk.push({ t: 'object', obj, iElement: k.el })
        }
        return
      }

      if (k.t === 'line_symbol') {
        if (tag === 'start_symbol') {
          stakk.push({ t: 'sub_symbol', mål: (s) => { k.sym.startSymbol = s } })
        } else if (tag === 'mid_symbol') {
          stakk.push({ t: 'sub_symbol', mål: (s) => { k.sym.midSymbol = s } })
        } else if (tag === 'end_symbol') {
          stakk.push({ t: 'sub_symbol', mål: (s) => { k.sym.sluttSymbol = s } })
        } else if (tag === 'dash_symbol') {
          stakk.push({ t: 'sub_symbol', mål: (s) => { k.sym.dashSymbol = s } })
        } else if (tag === 'borders') {
          stakk.push({ t: 'borders', sym: k.sym, kanter: [] })
        }
        return
      }

      if (k.t === 'borders') {
        if (tag === 'border') {
          k.kanter.push({
            farge: heltall(attrs.color, -1),
            bredde: umTilMm(attrs.width, 0),
            forskyvning: umTilMm(attrs.shift, 0),
            stiplet: bool(attrs.dashed, false),
            streklengde: umTilMm(attrs.dash_length, 0),
            mellomrom: umTilMm(attrs.break_length, 0),
          })
        }
        return
      }

      if (k.t === 'sub_symbol') {
        if (tag === 'symbol') {
          stakk.push({ t: 'symbol', sym: lagTomtSymbol(attrs), topp: false })
        }
        return
      }

      if (k.t === 'area_symbol') {
        if (tag === 'pattern') {
          const pType = heltall(attrs.type, 1) === 2 ? 2 : 1
          const flagg = heltall(attrs.flags, 0)
          const klippAttr = attrs.no_clipping !== undefined ? heltall(attrs.no_clipping, 0) : (flagg & 0x03)
          const roterbar = bool(attrs.rotatable, (flagg & 0x10) !== 0)
          const mønster: OmapFlateMønster = {
            type: pType,
            vinkel: tall(attrs.angle, 0),
            roterbar,
            klipp: klippAttr,
            linjeAvstand: umTilMm(attrs.line_spacing, 0),
            linjeForskyvning: umTilMm(attrs.line_offset, 0),
            langsForskyvning: umTilMm(attrs.offset_along_line, 0),
            farge: heltall(attrs.color, -1),
            linjeBredde: umTilMm(attrs.line_width, 0),
            punktAvstand: umTilMm(attrs.point_distance, 0),
          }
          stakk.push({ t: 'area_pattern', sym: k.sym, mønster })
        }
        return
      }

      if (k.t === 'area_pattern') {
        if (tag === 'symbol') {
          stakk.push({ t: 'symbol', sym: lagTomtSymbol(attrs), topp: false })
        }
        return
      }

      if (k.t === 'text_symbol') {
        if (tag === 'font') {
          k.sym.skriftNavn = attrs.family ?? 'Arial'
          k.sym.skriftStørrelse = umTilMm(attrs.size, 2000)
          k.sym.fet = bool(attrs.bold, false)
          k.sym.kursiv = bool(attrs.italic, false)
        } else if (tag === 'text') {
          k.sym.farge = heltall(attrs.color, -1)
          k.sym.linjeAvstand = tall(attrs.line_spacing, 1)
        }
        return
      }

      if (k.t === 'combined_symbol') {
        if (tag === 'part') {
          if (attrs.private === 'true') {
            stakk.push({ t: 'combined_part', sym: k.sym })
          } else if (attrs.symbol !== undefined) {
            k.sym.deler.push({ symbolId: heltall(attrs.symbol, -1) })
          }
        }
        return
      }

      if (k.t === 'combined_part') {
        if (tag === 'symbol') {
          stakk.push({ t: 'symbol', sym: lagTomtSymbol(attrs), topp: false })
        }
        return
      }

      if (k.t === 'parts') {
        if (tag === 'part') stakk.push({ t: 'part' })
        return
      }

      if (k.t === 'part') {
        if (tag === 'objects') stakk.push({ t: 'objects' })
        return
      }

      if (k.t === 'objects') {
        if (tag === 'object') {
          const råType = heltall(attrs.type, 1)
          const objType: 0 | 1 | 4 = råType === 0 ? 0 : råType === 4 ? 4 : 1
          const obj: OmapObjekt = {
            type: objType,
            symbol: heltall(attrs.symbol, -1),
            punkter: [],
            rotasjon: neg(tall(attrs.rotation, 0)),
            ...(attrs.h_align !== undefined ? { hJuster: heltall(attrs.h_align, 0) } : {}),
            ...(attrs.v_align !== undefined ? { vJuster: heltall(attrs.v_align, 0) } : {}),
          }
          stakk.push({ t: 'object', obj })
        }
        return
      }

      if (k.t === 'object') {
        if (tag === 'coords') {
          stakk.push({ t: 'coords', punkter: k.obj.punkter, buf: '' })
        } else if (tag === 'pattern') {
          // For flateobjekter er mønsterets rotasjon mot klokka i y-opp (ikke neger).
          k.obj.rotasjon = tall(attrs.rotation, 0)
          stakk.push({ t: 'obj_pattern', obj: k.obj })
        } else if (tag === 'size') {
          k.obj.boks = {
            bredde: umTilMm(attrs.width, 0),
            høyde: umTilMm(attrs.height, 0),
          }
        } else if (tag === 'text') {
          stakk.push({ t: 'tekst', buf: '', mål: (s) => { k.obj.tekst = s } })
        } else if (tag === 'tags') {
          stakk.push({ t: 'ignorer', dybde: 1 })
        }
        return
      }

      if (k.t === 'obj_pattern') {
        if (tag === 'coord') {
          k.obj.mønsterOpprinnelse = {
            x: umTilMm(attrs.x, 0),
            y: neg(umTilMm(attrs.y, 0)),
          }
        }
        return
      }

      if (k.t === 'coords') {
        // .xmap-formatet bruker `<coord x="..." y="..." flags="..."/>`
        if (tag === 'coord') {
          k.punkter.push({
            x: umTilMm(attrs.x, 0),
            y: neg(umTilMm(attrs.y, 0)),
            flagg: heltall(attrs.flags, 0),
          })
        }
      }
    },

    tekst(verdi) {
      const k = topp()
      if (!k) return
      if (k.t === 'coords') {
        k.buf += verdi
      } else if (k.t === 'tekst') {
        k.buf += verdi
      }
    },

    slutt(tag) {
      const k = topp()
      if (!k) return

      if (k.t === 'ignorer') {
        k.dybde--
        if (k.dybde <= 0) stakk.pop()
        return
      }
      if (k.t === 'map') {
        if (tag === 'map') stakk.pop()
        return
      }
      if (k.t === 'georef') {
        if (tag === 'projected_crs' || tag === 'geographic_crs') k.del = 'rot'
        else if (tag === 'georeferencing') stakk.pop()
        return
      }
      if (k.t === 'tekst') {
        stakk.pop()
        k.mål(avkodXml(k.buf))
        return
      }
      if (k.t === 'coords') {
        if (tag === 'coords') {
          if (k.buf.trim().length > 0) parseKompakteKoordinater(k.buf, k.punkter)
          stakk.pop()
        }
        return
      }
      if (k.t === 'color') {
        if (tag === 'color') {
          k.farge.overtrykk = k.harSpot && !k.knockout
          farger.push(k.farge)
          stakk.pop()
        }
        return
      }
      if (k.t === 'colors') {
        if (tag === 'colors') stakk.pop()
        return
      }
      if (k.t === 'borders') {
        if (tag === 'borders') {
          if (k.kanter.length === 1) {
            k.sym.venstreKant = k.kanter[0]
            k.sym.høyreKant = k.kanter[0]
          } else if (k.kanter.length >= 2) {
            k.sym.venstreKant = k.kanter[0]
            k.sym.høyreKant = k.kanter[1]
          }
          stakk.pop()
        }
        return
      }
      if (k.t === 'point_symbol' && tag === 'point_symbol') {
        stakk.pop()
        return
      }
      if (k.t === 'element' && tag === 'element') {
        if (k.el.symbol) {
          k.eier.elementer.push({
            symbol: k.el.symbol,
            punkter: k.el.punkter,
            rotasjon: k.el.rotasjon,
          })
        }
        stakk.pop()
        return
      }
      if (k.t === 'line_symbol' && tag === 'line_symbol') {
        stakk.pop()
        return
      }
      if (
        k.t === 'sub_symbol' &&
        (tag === 'start_symbol' || tag === 'mid_symbol' || tag === 'end_symbol' || tag === 'dash_symbol')
      ) {
        stakk.pop()
        return
      }
      if (k.t === 'area_pattern' && tag === 'pattern') {
        k.sym.mønstre.push(k.mønster)
        stakk.pop()
        return
      }
      if (k.t === 'area_symbol' && tag === 'area_symbol') {
        stakk.pop()
        return
      }
      if (k.t === 'text_symbol' && tag === 'text_symbol') {
        stakk.pop()
        return
      }
      if (k.t === 'combined_part' && tag === 'part') {
        stakk.pop()
        return
      }
      if (k.t === 'combined_symbol' && tag === 'combined_symbol') {
        stakk.pop()
        return
      }
      if (k.t === 'symbol' && tag === 'symbol') {
        stakk.pop()
        if (k.topp) {
          if (k.sym.id >= 0) symboler.set(k.sym.id, k.sym)
        } else {
          const eier = topp()
          if (eier?.t === 'element') {
            eier.el.symbol = k.sym
          } else if (eier?.t === 'sub_symbol' && k.sym.type === 1) {
            eier.mål(k.sym)
          } else if (eier?.t === 'area_pattern' && k.sym.type === 1) {
            eier.mønster.punktSymbol = k.sym
          } else if (eier?.t === 'combined_part') {
            eier.sym.deler.push({ privat: k.sym })
          }
        }
        return
      }
      if (k.t === 'symbols' && tag === 'symbols') {
        stakk.pop()
        return
      }
      if (k.t === 'obj_pattern' && tag === 'pattern') {
        stakk.pop()
        return
      }
      if (k.t === 'object' && tag === 'object') {
        stakk.pop()
        if (!k.iElement) objekter.push(k.obj)
        return
      }
      if (k.t === 'objects' && tag === 'objects') {
        stakk.pop()
        return
      }
      if (k.t === 'part' && tag === 'part') {
        stakk.pop()
        return
      }
      if (k.t === 'parts' && tag === 'parts') {
        stakk.pop()
      }
    },
  })

  farger.sort((a, b) => a.prioritet - b.prioritet)
  const crs = mapCrsFraOmap(georef)
  return { versjon, georef, crs, farger, symboler, objekter }
}

/**
 * Leser kun georeferering og målestokk fra en `.omap`/`.xmap`-fil uten å parse
 * symboler eller objekter — rask sjekk ved bytte av kartversjon.
 */
export function lesOmapKoordinatsystem(buffer: ArrayBuffer | Uint8Array): MapCrs | null {
  if (omapFormat(buffer) !== 'xml') return null
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  // `<georeferencing>` står helt først i fila (rett etter `<notes>`).
  const utsnitt = new TextDecoder('utf-8').decode(
    bytes.subarray(0, Math.min(bytes.byteLength, 16384)),
  )
  const slutt = utsnitt.indexOf('</georeferencing>')
  if (slutt < 0) return null
  const start = utsnitt.indexOf('<georeferencing')
  if (start < 0 || start > slutt) return null
  const mini = `<map xmlns="http://openorienteering.org/apps/mapper/xml/v2">${utsnitt.slice(start, slutt + '</georeferencing>'.length)}</map>`
  return lesOmapFil(new TextEncoder().encode(mini)).crs
}
