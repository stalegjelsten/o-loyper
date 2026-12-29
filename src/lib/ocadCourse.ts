import { påLøypeorden } from './loypeorden'
import { medPostId } from './postid'
import type {
  Control,
  ControlKind,
  Course,
  DescriptionBox,
  DescriptionEntry,
  EventData,
  Kartsymbol,
  Leg,
  Punkt,
  Ringklipp,
} from './types'
import { ocadRinger, ocadSymbolArt, type OcadGeometri, type OcadKoordinat } from './kartsymboler'
import { fra2004 } from './iof'
import { utenBuer } from './bueform'
import { legNøkkel, strekklengdeMm } from './legs'

/**
 * Leser løyper fra en OCAD-løypefil.
 *
 * OCAD lagrer løypedata to steder:
 *
 *  - Postene er vanlige kartobjekter (symbol 701 start, 703 post, 706 mål),
 *    der postkode og postbeskrivelse ligger i objektets `objectString`:
 *    `1031  Yc  a31  d1.010  g12.107`
 *
 *  - Løypene ligger som parameterstrenger av type 2, som en rekkefølge av
 *    postkoder: `1  sS1  c31  c32  …  mT1  fM1`. Ledeteksten er løypas navn.
 *    `m` er ikke et navn, men en merket del av løypa: koden viser til et
 *    linjeobjekt (`20T1  Ym  aT1`) som ligger mellom posten før og posten
 *    etter i rekkefølgen.
 *
 * OCAD 9 lagrer det samme, men ikke på objektene: der er posten symbol 702,
 * og koden og beskrivelsen står i en parameterstreng av type 1 som peker på
 * objektet (`31  Yc  d1.10`), og forbindelseslinjene og numrene i en løype
 * har hver sin streng av type 7 (`A  f31  t32`, `A  d31`). Lesingen gjør dem
 * om til objektstrenger først (`medObjektstrenger`), så resten er likt. Se
 * `docs/ocad9-loypefil.md`.
 *
 * I motsetning til Purple Pen-filer er OCAD-løypefiler ofte georeferert, og
 * da trenger kartet ingen kalibrering for å vise GPS-posisjon.
 */

/** OCAD-symbolnumre for løypeoppsett. */
export const SYM_START = 701000
export const SYM_CONTROL = 703000
export const SYM_FINISH = 706000

/**
 * En ferdig oppdelt parameterstreng, slik ocad2geojson leverer den:
 * `_first` er ledeteksten, `_pairs` er feltene i original rekkefølge.
 * Rekkefølgen er vesentlig — den er selve løypa.
 */
export interface ParameterString {
  _first?: string
  _pairs?: { code: string; value: string }[]
  /**
   * Objektet strengen hører til, 1-basert som i fila (0 for ingen). Satt av
   * `kobleStrengerTilObjekter` i ocadLes.ts; brukes for OCAD 9-filer.
   */
  _obj?: number
}

/** Det minimum av OcadFile vi trenger. Holder oss uavhengige av bibliotekets typer. */
export interface OcadFileLike {
  objects: {
    sym: number
    objectString?: string
    coordinates: number[][]
    /** Dreiningen på punktsymboler, i tideler av grader mot klokka. */
    ang?: number
    /**
     * Plassen i objektindeksen, 0-basert, og visningen: 2 er et objekt i en
     * løypevisning som er endret for hånd, 3 et OCAD har laget selv.
     */
    objIndex?: { _index: number; viewType?: number }
  }[]
  /**
   * Symboltabellen, når biblioteket gir oss den. Vi bruker den bare til å
   * kjenne igjen merket løype, som ikke har fast symbolnummer: OCAD har byttet
   * nummerering mellom symbolsettene, og i eldre filer er 705 merket løype
   * mens det i nyere er forbindelseslinja.
   */
  symbols?: {
    symNum: number
    csMode?: number
    csObjType?: number
    /** 1 punkt, 2 linje, 3 flate. */
    type?: number
    description?: string
  }[]
  parameterStrings: Record<string, ParameterString[] | undefined>
  getCrs(): {
    easting: number
    northing: number
    scale: number
    code?: number | null
    name?: string | null
  }
}

/** Første verdi for et felt, eller undefined. */
function field(ps: ParameterString, code: string): string | undefined {
  return ps._pairs?.find((p) => p.code === code)?.value?.trim() || undefined
}

/**
 * Objektstrengen på et løypeobjekt er ikke ferdig oppdelt, så den må deles
 * her: tabulator mellom feltene, og første tegn i hvert felt er feltkoden.
 */
function parseObjectString(raw: string): Map<string, string> {
  const fields = new Map<string, string>()
  for (const part of raw.split('\t').slice(1)) {
    if (!part) continue
    if (!fields.has(part[0])) fields.set(part[0], part.slice(1).trim())
  }
  return fields
}

/**
 * Himmelretning per OCAD-retningskode.
 *
 * Rekkefølgen er ikke tilfeldig: OCAD tar først de fire rette retningene mot
 * klokka fra nord (01–04), så de fire diagonale mot klokka fra nordvest
 * (05–08). Utledet av en løypefil med kjent fasit.
 */
export const RETNING_PER_KODE: Record<string, string> = {
  '01': 'N',
  '02': 'W',
  '03': 'S',
  '04': 'E',
  '05': 'NW',
  '06': 'SW',
  '07': 'SE',
  '08': 'NE',
}

/**
 * Oversetter OCADs symbolkode til appens IOF-referanse.
 *
 * OCAD skriver tre sifre etter punktumet, og bruker samme regel i alle
 * kolonner: begynner de tre sifrene med null, er de to siste symbolnummeret og
 * symbolet har ingen retning (`1.010` er 1.10, `12.014` er 12.14). Ellers er
 * første siffer symbolnummeret og de to siste en himmelretning (`12.208` er
 * 12.2 mot nordøst).
 *
 * Nummereringen er den samme som appen bruker internt — begge følger
 * 2024-normen, der plasseringssymbolene ligger i gruppe 12. Bekreftet mot en
 * løypefil med kjent fasit: `12.208` viste «nordøstre kant», `12.7` viste
 * «enden», og `12.014` viste «mellom» på en post der kolonne D og E begge var
 * høydepunkt.
 */
export function toIofRef(box: DescriptionBox, raw: string): DescriptionEntry {
  const m = /^(\d+)\.(\d{3})$/.exec(raw.trim())
  if (!m) return { box, ref: raw.trim() }

  const [, gruppe, sifre] = m

  if (sifre[0] === '0') {
    // Uten retning: de to siste sifrene er symbolnummeret.
    const nummer = String(Number(sifre.slice(1)))
    return { box, ref: `${gruppe}.${nummer}` }
  }

  const retning = RETNING_PER_KODE[sifre.slice(1)]
  return {
    box,
    // Ukjent retningskode: symbolet er likevel riktig, og bedre enn ingenting.
    ref: `${gruppe}.${sifre[0]}${retning ?? ''}`,
  }
}

const KIND_BY_MARKER: Record<string, ControlKind> = {
  s: 'start',
  c: 'normal',
  f: 'finish',
}

/** Kolonnene OCAD bruker i `objectString`, i IOF-rekkefølge. */
export const BOX_KEYS: [string, DescriptionBox][] = [
  ['c', 'C'],
  ['d', 'D'],
  ['e', 'E'],
  ['f', 'F'],
  ['g', 'G'],
  ['h', 'H'],
]

/**
 * Om fila nummererer postbeskrivelsene etter 2004-normen.
 *
 * OCAD følger i dag 2024-normen, der plasseringen i kolonne G ligger i gruppe
 * 12 og tilleggsopplysningene i kolonne H i gruppe 13 — se `toIofRef`. Eldre
 * filer har dem ett hakk lavere: 11 i G og 12 i H. Det er de to gruppene som
 * skiller normene uten tvil, for ingen av dem finnes i den kolonnen i den
 * andre normen.
 *
 * En fil som ikke bruker noen av kolonnene, regnes som 2024. Å løfte den som
 * om den var fra 2004 ville byttet om to symboler som finnes i begge normene:
 * 5.23 og 5.24 er passasje og trapp i 2004, men forbudt område og jernbane i
 * 2024.
 */
export function er2004Nummerert(
  ocad: Pick<OcadFileLike, 'objects'> & Partial<Pick<OcadFileLike, 'symbols' | 'parameterStrings'>>,
): boolean {
  // OCAD 9 kom før 2018-normen, og kan ikke ha noe annet enn 2004.
  if (ocad.parameterStrings && erOcad9Oppsett(ocad as OcadFileLike)) return true
  const syms = løypesymboler(ocad)
  for (const obj of ocad.objects) {
    if (!syms.has(obj.sym)) continue
    const fields = parseObjectString(obj.objectString ?? '')
    if (fields.get('g')?.startsWith('11.') || fields.get('h')?.startsWith('12.')) {
      return true
    }
  }
  return false
}

/** En merket del av en løype, slik løypestrengen viser til den. */
interface Merkevisning {
  /** Koden til merkeobjektet, `T1` i `mT1`. */
  kode: string
  courseId: string
  /** Postene før og etter i løypa — merkinga ligger på strekket mellom dem. */
  fra: string
  til: string
}

export function parseOcadCourses(fil: OcadFileLike): EventData {
  const ocad = medObjektstrenger(fil)
  const crs = ocad.getCrs()
  const mapScale = crs.scale || 10000
  const er2004 = er2004Nummerert(ocad)
  const syms = løypesymboler(ocad)

  // --- Poster ---
  const controls: Control[] = []
  const byCode = new Map<string, Control>()

  for (const obj of ocad.objects) {
    if (!syms.has(obj.sym)) continue
    const fields = parseObjectString(obj.objectString ?? '')
    const code = fields.get('a')
    if (!code) continue

    const marker = fields.get('Y') ?? 'c'
    // Merket løype (`m`) og postbeskrivelsen på kartet (`d`) har også en
    // kode, men er ikke poster.
    if (marker !== 's' && marker !== 'c' && marker !== 'f') continue
    if (byCode.has(code)) continue
    const point = obj.coordinates?.[0]
    if (!point) continue

    const descriptions: DescriptionEntry[] = []
    for (const [key, box] of BOX_KEYS) {
      const value = fields.get(key)
      if (value) descriptions.push(toIofRef(box, value))
    }

    const control: Control = {
      id: code,
      kind: KIND_BY_MARKER[marker] ?? 'normal',
      // Start og mål har ingen postkode å vise for løperen.
      code: marker === 'c' ? code : undefined,
      // OCAD lagrer koordinater i hundredels millimeter.
      x: point[0] / 100,
      y: point[1] / 100,
      // Appen regner med 2024-normen. Det gjør OCAD også, så bare filer som
      // faktisk er nummerert etter 2004, løftes — se `er2004Nummerert`.
      descriptions: er2004 ? fra2004(descriptions) : descriptions,
    }
    // Klipp i ringen: ekstra koordinater på posten, likt i OCAD 9 og 2018.
    const ringklipp = ocad9Ringklipp(obj.coordinates)
    if (ringklipp.length > 0) control.ringklipp = ringklipp
    controls.push(control)
    byCode.set(code, control)
  }

  // --- Løyper ---
  const courses: Course[] = []
  const merkevisninger: Merkevisning[] = []
  for (const entry of ocad.parameterStrings['2'] ?? []) {
    const head = entry._first?.trim() ?? ''

    // Rekkefølgen i `_pairs` er løypa: start (s), poster (c) og mål (f)
    // ligger under hver sin feltkode, men i den rekkefølgen de skal løpes.
    // En merket del (m) står der den ligger i løypa, mellom to av dem.
    const controlIds: string[] = []
    const ventende: string[] = []
    const merket: Omit<Merkevisning, 'courseId'>[] = []
    for (const p of entry._pairs ?? []) {
      const verdi = p.value.trim()
      if (p.code === 'm') {
        if (verdi) ventende.push(verdi)
        continue
      }
      if (p.code !== 's' && p.code !== 'c' && p.code !== 'f') continue
      if (!byCode.has(verdi)) continue
      const fra = controlIds[controlIds.length - 1]
      // Merking før første post har ikke noe strekk å ligge på.
      if (fra) for (const kode of ventende) merket.push({ kode, fra, til: verdi })
      ventende.length = 0
      controlIds.push(verdi)
    }

    if (controlIds.length === 0) continue

    const id = head || `løype-${courses.length + 1}`
    courses.push({
      id,
      // Ledeteksten er navnet. Klassene tar over når fila har dem, se
      // `applyClassNames`.
      name: head || `Løype ${courses.length + 1}`,
      controlIds,
      lengthM: 0,
    })
    for (const m of merket) merkevisninger.push({ ...m, courseId: id })
  }

  // --- Strekk ---
  const legs = parseLegs(ocad, byCode, courses, merkevisninger)

  // --- Postnumre flyttet for hånd ---
  for (const [id, plass] of nummerplasser(ocad, byCode)) {
    const course = courses.find((c) => c.id === id)
    if (course) course.nummerplass = plass
  }

  for (const course of courses) {
    course.lengthM = courseLength(course, byCode, mapScale, legs)
  }

  // Klassene (type 3) gir løypene navn folk kjenner igjen: 'H21', 'D15-16'.
  applyClassNames(ocad, courses)

  const mapFiles = mapFileNames(ocad)

  // Postkoden er alt OCAD kaller posten, og den brukes som id gjennom hele
  // lesingen. Appens prefiks settes på til slutt, ett sted — se lib/postid.ts,
  // som forklarer hvorfor koden alene ikke holder som id.
  return medPostId(
    {
      title: eventTitle(ocad),
      mapFile: mapFiles[0] ?? '',
      mapFiles,
      mapScale,
      printScale: printScale(ocad),
      controls,
      // I OCAD er id-en navnet løypa har i fila, som regel «1» eller «Løype A»,
      // mens `name` er klassene, se `applyClassNames`. Se lib/loypeorden.ts.
      courses: courses.sort(påLøypeorden),
      legs,
      symboler: parseSymboler(ocad),
    },
    'ocad',
  )
}

const GEOMETRI: Record<number, OcadGeometri> = { 1: 'punkt', 2: 'linje', 3: 'flate' }

/**
 * Leser annet løypepåtrykk enn postene, se lib/kartsymboler.ts.
 *
 * Bare symbolene i 700-serien er løypepåtrykk; resten er kartet. Hvilket
 * symbol det er, leses av navnet i symboltabellen, ikke av nummeret.
 */
function parseSymboler(ocad: OcadFileLike): Kartsymbol[] {
  const arter = new Map<number, ReturnType<typeof ocadSymbolArt>>()
  for (const sym of ocad.symbols ?? []) {
    if (sym.symNum < 700000 || sym.symNum >= 800000) continue
    const geometri = GEOMETRI[sym.type ?? 0]
    if (!geometri) continue
    const art = ocadSymbolArt(sym.description ?? '', geometri)
    if (art) arter.set(sym.symNum, art)
  }
  if (arter.size === 0) return []

  const ut: Kartsymbol[] = []
  for (const obj of ocad.objects) {
    const art = arter.get(obj.sym)
    if (!art) continue
    const [punkter, ...hull] = ocadRinger(obj.coordinates as OcadKoordinat[])
    if (!punkter?.length) continue
    const symbol: Kartsymbol = { art, punkter }
    if (hull.length > 0) symbol.hull = hull
    if (obj.ang) symbol.vinkel = obj.ang / 10
    ut.push(symbol)
  }
  return ut
}

/**
 * Leser strekkene: forbindelseslinjene med knekk, og de merkede delene.
 *
 * OCAD tegner én forbindelseslinje per løype og per strekk, som et vanlig
 * linjeobjekt med løypa og de to postkodene i objektstrengen: `6  fS1  t31`.
 * Har linja mer enn to punkter, er de mellom knekkpunkter løypeleggeren har
 * lagt inn. Endepunktene bruker vi ikke — de er OCADs egen innkorting mot
 * postringene, og posten kan være flyttet siden.
 */
function parseLegs(
  ocad: OcadFileLike,
  byCode: Map<string, Control>,
  courses: Course[],
  merkevisninger: Merkevisning[],
): Leg[] {
  const merkeSymboler = markedRouteSymbols(ocad)
  const legs: Leg[] = []
  const merkede: { punkter: Punkt[]; courseId?: string; kode?: string }[] = []
  const biter = new Map<
    string,
    { fra: string; til: string; courseId?: string; merket: boolean; biter: Punkt[][] }
  >()

  for (const obj of ocad.objects) {
    if ((obj.coordinates?.length ?? 0) < 2) continue
    const felt = obj.objectString ?? ''
    // Et merkeobjekt løypene viser til, sier selv hva det er (`Ym`). Da er
    // ledeteksten OCADs eget løpenummer («20T1»), ikke en løype.
    const erMerkeobjekt = objectField(felt, 'Y') === 'm'
    const merket = erMerkeobjekt || merkeSymboler.has(obj.sym)
    const fra = objectField(felt, 'f')
    const til = objectField(felt, 't')
    const courseId = erMerkeobjekt ? undefined : felt.split('\t')[0]?.trim() || undefined

    if (fra && til && byCode.has(fra) && byCode.has(til)) {
      // Et klipt strekk er flere linjer med de samme postene, se `strekkAvBiter`.
      const nøkkel = `${courseId ?? ''}\t${fra}\t${til}`
      const finnes = biter.get(nøkkel)
      if (finnes) finnes.biter.push(obj.coordinates.map(tilMm))
      else biter.set(nøkkel, { fra, til, courseId, merket, biter: [obj.coordinates.map(tilMm)] })
      continue
    }

    // Merket løype uten postene i objektstrengen. Den er tegnet fra en post mot
    // en annen, så vi finner strekket ut fra hvor linja begynner og slutter.
    if (merket) {
      merkede.push({
        punkter: obj.coordinates.map(tilMm),
        courseId,
        kode: erMerkeobjekt ? objectField(felt, 'a') : undefined,
      })
    }
  }

  for (const b of biter.values()) {
    legs.push(strekkAvBiter(b.fra, b.til, b.courseId, b.merket, b.biter, byCode.get(b.fra)!))
  }

  for (const rute of merkede) {
    // Løypene som viser til objektet, sier selv hvilket strekk det ligger på.
    const vist = rute.kode ? merkevisninger.filter((m) => m.kode === rute.kode) : []
    for (const m of vist) {
      const a = byCode.get(m.fra)
      const b = byCode.get(m.til)
      if (a && b) leggTilMerking(legs, merketPåStrekk(rute.punkter, a, b, m.courseId))
    }
    if (vist.length > 0) continue

    // Ingen løype viser til det: da er strekket det ligger på en gjetning ut
    // fra hvor linja begynner og slutter.
    const leg = merketRuteSomLeg(rute.punkter, rute.courseId, byCode, courses)
    if (leg) legs.push(leg)
  }

  return legs
}

/**
 * Ett strekk av linjene OCAD har tegnet for det.
 *
 * Som regel er det én linje: endene er OCADs innkorting mot postringene, og
 * punktene imellom er knekk. Er strekket klipt, står det som flere linjer med
 * de samme postene og et hull mellom hver. Da blir hullene klipp, målt langs
 * strekket fra sentrum av posten det går fra, som i Purple Pen.
 */
function strekkAvBiter(
  fra: string,
  til: string,
  courseId: string | undefined,
  merket: boolean,
  biter: Punkt[][],
  fraPost: Punkt,
): Leg {
  const merking = merket ? 'hele' : 'ingen'
  if (biter.length === 1) {
    return { fromId: fra, toId: til, courseId, bends: biter[0]!.slice(1, -1), merking }
  }
  const sortert = [...biter].sort((a, b) => avstand(a[0]!, fraPost) - avstand(b[0]!, fraPost))
  const alle = sortert.flat()
  const klipp: { fra: number; lengde: number }[] = []
  let langs = 0
  let forrige = fraPost
  for (const [i, bit] of sortert.entries()) {
    if (i > 0) {
      const hull = avstand(forrige, bit[0]!)
      klipp.push({ fra: langs, lengde: hull })
      langs += hull
      forrige = bit[0]!
    }
    for (const p of bit) {
      langs += avstand(forrige, p)
      forrige = p
    }
  }
  // Endene av hullene ligger på linja, og er ikke knekk.
  const indre = alle.slice(1, -1)
  const bends = indre.filter((p, i) => {
    const a = i === 0 ? alle[0]! : indre[i - 1]!
    const b = i === indre.length - 1 ? alle[alle.length - 1]! : indre[i + 1]!
    return avstandTilLinje(p, a, b) > 0.05
  })
  return { fromId: fra, toId: til, courseId, bends, klipp, merking }
}

function avstandTilLinje(p: Punkt, a: Punkt, b: Punkt): number {
  const l = avstand(a, b)
  if (l === 0) return avstand(p, a)
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / l
}

/**
 * Rammen rundt et postnummer i OCAD (de fire siste koordinatene i
 * tekstobjektet) er en linjehøyde H høy. Grunnlinja (første koordinat) ligger
 * 0,17·H over bunnen, og hvert siffer er 0,45·H bredt: Arial, med H lik 1,236
 * ganger skriftstørrelsen. Midten av sifrene ligger da `NUMMERMIDT`·H over
 * grunnlinja. Funnet i løypefiler fra OCAD 9 med to ulike skriftstørrelser.
 */
export const NUMMERMIDT = 0.29

/**
 * Postnumrene løypeleggeren har flyttet for hånd, per løype: avstanden fra
 * postens senter til midten av nummeret, som `Course.nummerplass`.
 *
 * Numrene står i løypevisningene som tekstobjekter med `A  d31` (løype A,
 * posten 31). Bare de som er flyttet for hånd (`viewType` 2) tas med; de
 * andre har OCAD lagt selv, og appen legger dem like godt.
 */
function nummerplasser(
  ocad: OcadFileLike,
  byCode: Map<string, Control>,
): Map<string, Record<string, Punkt>> {
  const ut = new Map<string, Record<string, Punkt>>()
  for (const obj of ocad.objects) {
    if (obj.objIndex?.viewType !== 2 || (obj.coordinates?.length ?? 0) < 5) continue
    const felt = obj.objectString ?? ''
    const løype = felt.split('\t')[0]?.trim()
    const kode = objectField(felt, 'd')
    const post = kode ? byCode.get(kode) : undefined
    if (!løype || løype === '<All>' || !post) continue
    const [anker, ...boks] = obj.coordinates.map(tilMm)
    const xs = boks.map((p) => p.x)
    const ys = boks.map((p) => p.y)
    const høyde = Math.max(...ys) - Math.min(...ys)
    const midt = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: anker!.y + NUMMERMIDT * høyde,
    }
    const plass = ut.get(løype) ?? {}
    plass[kode!] = { x: rund(midt.x - post.x), y: rund(midt.y - post.y) }
    ut.set(løype, plass)
  }
  return ut
}

function rund(mm: number): number {
  return Math.round(mm * 100) / 100
}

/**
 * Legger merkinga på strekket. Har løypa alt en forbindelseslinje der, og hele
 * strekket er merket, er det den som blir merket — knekkene løypeleggeren har
 * lagt inn, skal ikke byttes ut med en rett strek.
 */
function leggTilMerking(legs: Leg[], merket: Leg): void {
  const finnes = legs.findIndex(
    (l) =>
      l.courseId === merket.courseId && l.fromId === merket.fromId && l.toId === merket.toId,
  )
  if (finnes < 0) legs.push(merket)
  else if (merket.merking === 'hele') legs[finnes] = { ...legs[finnes]!, merking: 'hele' }
  else legs[finnes] = merket
}

/**
 * Merkinga på et strekk løypa selv har pekt ut.
 *
 * Ender linja ved begge postene, er hele strekket merket. Ender den ved den
 * ene, er det den delen. Ender den ved ingen av dem — et merket stykke midt på
 * strekket — har appen ikke noe eget ord for det, og den regnes som merket fra
 * der linja begynner og fram til posten etter: løperen følger merkinga inn.
 */
function merketPåStrekk(punkter: Punkt[], a: Control, b: Control, courseId: string): Leg {
  const start = punkter[0]!
  const slutt = punkter[punkter.length - 1]!
  const vedA = avstand(start, a) <= MERKING_TOLERANSE_MM
  const vedB = avstand(slutt, b) <= MERKING_TOLERANSE_MM
  const felles = { fromId: a.id, toId: b.id, courseId }

  if (vedA && vedB) return { ...felles, bends: punkter.slice(1, -1), merking: 'hele' }
  if (vedA) {
    return { ...felles, bends: punkter.slice(1), merking: 'første-del', merkeSkille: slutt }
  }
  return {
    ...felles,
    bends: vedB ? punkter.slice(0, -1) : punkter,
    merking: 'siste-del',
    merkeSkille: start,
  }
}

/**
 * Symbolnumrene som betyr merket løype.
 *
 * Nummeret er ikke til å stole på — OCAD har flyttet det mellom symbolsett —
 * men symboltabellen sier hva symbolet er brukt til: `csObjType` 3 er merket
 * løype, og `csMode` 1 skiller løypepåtrykket fra vanlige karttegn.
 */
function markedRouteSymbols(ocad: OcadFileLike): Set<number> {
  const set = new Set<number>()
  for (const sym of ocad.symbols ?? []) {
    if (sym.csMode === 1 && sym.csObjType === 3) set.add(sym.symNum)
  }
  return set
}

/**
 * Hvor nær en merket løype må ende på en post for at vi skal si at den hører
 * til det strekket. Merkinga starter ved postringen, ikke i sentrum, så det må
 * være rom for ringen selv og litt til — men ikke så mye at en snitslet
 * omvei fra et helt annet sted i kartet fanges opp.
 */
const MERKING_TOLERANSE_MM = 8

/**
 * Kobler en fritegnet merket løype til strekket den hører til.
 *
 * Ender den ved begge postene, er hele strekket merket. Ender den bare ved den
 * ene, er det den delen som er merket — som en snitslet start ut fra
 * startpunktet, eller innløpet mot mål.
 */
function merketRuteSomLeg(
  punkter: Punkt[],
  courseId: string | undefined,
  byCode: Map<string, Control>,
  courses: Course[],
): Leg | null {
  const start = punkter[0]
  const slutt = punkter[punkter.length - 1]

  let beste: Leg | null = null
  let besteAvstand = Infinity

  for (const course of courses) {
    if (courseId && course.id !== courseId) continue
    for (let i = 1; i < course.controlIds.length; i++) {
      const a = byCode.get(course.controlIds[i - 1])
      const b = byCode.get(course.controlIds[i])
      if (!a || !b) continue

      const vedA = avstand(start, a)
      const vedB = avstand(slutt, b)
      if (vedA > MERKING_TOLERANSE_MM && vedB > MERKING_TOLERANSE_MM) continue
      if (vedA + vedB >= besteAvstand) continue

      besteAvstand = vedA + vedB
      const helt = vedA <= MERKING_TOLERANSE_MM && vedB <= MERKING_TOLERANSE_MM
      beste = {
        fromId: a.id,
        toId: b.id,
        courseId: courseId ?? course.id,
        // Endene som treffer en post erstattes av postens egen posisjon, som
        // kan være flyttet i felt; resten av linja står som tegnet.
        bends: helt
          ? punkter.slice(1, -1)
          : vedA <= MERKING_TOLERANSE_MM
            ? punkter.slice(1)
            : punkter.slice(0, -1),
        merking: helt
          ? 'hele'
          : vedA <= MERKING_TOLERANSE_MM
            ? 'første-del'
            : 'siste-del',
        merkeSkille: helt
          ? undefined
          : vedA <= MERKING_TOLERANSE_MM
            ? slutt
            : start,
      }
    }
  }

  return beste
}

function avstand(a: Punkt, b: Punkt): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** OCAD lagrer koordinater i hundredels millimeter. */
function tilMm(c: number[]): Punkt {
  return { x: c[0] / 100, y: c[1] / 100 }
}

/**
 * Verdien til et felt i en objektstreng, uten å røre ledeteksten foran første
 * tabulator — på forbindelseslinjer er den løypenummeret.
 */
function objectField(raw: string, code: string): string | undefined {
  for (const part of raw.split('\t').slice(1)) {
    if (part[0] === code) return part.slice(1).trim() || undefined
  }
  return undefined
}

/**
 * Utskriftsmålestokken, fra OCADs utskriftsparametre (type 1026, felt `a`).
 *
 * Løypefiler har den nesten alltid satt, og den er sjelden lik kartets egen
 * målestokk — et 1:10 000-kart trykkes gjerne i 1:7 500 til en mellomdistanse.
 * Postringene måles opp etter den, ikke etter kartmålestokken.
 */
function printScale(ocad: OcadFileLike): number | undefined {
  for (const entry of ocad.parameterStrings['1026'] ?? []) {
    const scale = Number(field(entry, 'a'))
    if (scale > 0) return scale
  }
  return undefined
}

/**
 * OCAD navngir løypene indirekte: hver klasse (type 3) peker på et løypenummer
 * med feltet `c`. Flere klasser deler ofte løype, og da settes navnene sammen.
 */
function applyClassNames(ocad: OcadFileLike, courses: Course[]): void {
  const namesByCourse = new Map<string, string[]>()

  for (const entry of ocad.parameterStrings['3'] ?? []) {
    const className = entry._first?.trim()
    const courseId = field(entry, 'c')
    if (!courseId || !className) continue
    const list = namesByCourse.get(courseId) ?? []
    list.push(className)
    namesByCourse.set(courseId, list)
  }

  for (const course of courses) {
    const names = namesByCourse.get(course.id)
    if (names?.length) {
      course.name = names.join(', ')
      course.klasser = names
    }
  }
}

function eventTitle(ocad: OcadFileLike): string {
  for (const entry of ocad.parameterStrings['1031'] ?? []) {
    const name = field(entry, 'e')
    if (name) return name
  }
  return 'OCAD-løyper'
}

/**
 * Kartfilene løypene er tegnet på, oppgitt som bakgrunnskart (type 8).
 *
 * OCAD tillater flere bakgrunnskart i samme løypefil, og løypeleggere bruker
 * det: sprintkartet ved siden av skogskartet, eller kartet med et eget
 * påtrykksark over. Fila sier ikke hvilket av dem løypene «egentlig» hører
 * til, så alle blir med i den rekkefølgen de står — det er brukeren som vet
 * hvilket kart hen har.
 */
function mapFileNames(ocad: OcadFileLike): string[] {
  const navn: string[] = []
  for (const entry of ocad.parameterStrings['8'] ?? []) {
    const name = entry._first?.trim()
    // Samme kart kan stå flere ganger, ett innslag per utsnitt. Som valg er
    // de det samme kartet, og to like knapper er ikke et valg.
    if (name && !navn.includes(name)) navn.push(name)
  }
  return navn
}

/**
 * Løypelengde i meter, målt langs linja slik den er tegnet — altså om
 * knekkene, som er den lengden løypeleggeren har oppgitt, men ikke rundt
 * ringene til poster strekket går gjennom.
 */
function courseLength(
  course: Course,
  byCode: Map<string, Control>,
  mapScale: number,
  legs: Leg[],
): number {
  const bøyde = new Map<string, Leg>()
  const poster = [...byCode.values()]
  for (const leg of legs) {
    if (leg.courseId && leg.courseId !== course.id) continue
    const nøkkel = legNøkkel(leg.fromId, leg.toId)
    if (leg.courseId || !bøyde.has(nøkkel)) bøyde.set(nøkkel, leg)
  }

  let mm = 0
  for (let i = 1; i < course.controlIds.length; i++) {
    const a = byCode.get(course.controlIds[i - 1])
    const b = byCode.get(course.controlIds[i])
    if (!a || !b) continue
    mm += strekklengdeMm(a, b, utenBuer(bøyde.get(legNøkkel(a.id, b.id)), poster))
  }
  return Math.round((mm * mapScale) / 1000)
}

/** Om fila inneholder løypeoppsett, og ikke bare er et vanlig kart. */
export function hasCourses(ocad: OcadFileLike): boolean {
  const syms = løypesymboler(ocad)
  return ocad.objects.some((o) => syms.has(o.sym))
}

/**
 * Symbolene for start, post og mål.
 *
 * I nyere OCAD er det 701, 703 og 706. I OCAD 9 er posten 702 (703 er
 * nummeret), så symboltabellen spørres også: `csMode` 1 er et løypeobjekt,
 * og `csObjType` 0, 1 og 2 er start, post og mål.
 */
function løypesymboler(ocad: Partial<Pick<OcadFileLike, 'symbols'>>): Set<number> {
  const syms = new Set([SYM_START, SYM_CONTROL, SYM_FINISH])
  for (const s of ocad.symbols ?? []) {
    if (s.csMode === 1 && (s.csObjType === 0 || s.csObjType === 1 || s.csObjType === 2)) {
      syms.add(s.symNum)
    }
  }
  return syms
}

/**
 * Om fila har løypene slik OCAD 9 lagrer dem: postkoden i en streng av type 1
 * som peker på objektet, ikke i objektets egen streng.
 */
export function erOcad9Oppsett(ocad: Pick<OcadFileLike, 'parameterStrings'>): boolean {
  return (ocad.parameterStrings['1'] ?? []).some((p) => !!p._obj && !!field(p, 'Y'))
}

/**
 * Klippene i postringen.
 *
 * De står som ekstra koordinater på postobjektet, ett klipp per koordinat
 * (likt i OCAD 9 og OCAD 2018):
 * x er der klippet begynner og y der det slutter, i tideler av grader mot
 * klokka fra øst — hele tallet, ikke koordinaten med flaggene skilt ut.
 * Funnet med klipp rett nord (71,6°–103,1°) og rett øst (−15,8°–10,1°).
 * Det er samme mål som `Ringklipp`; et klipp som begynner under null,
 * flyttes en runde fram, så `til` heller går over 360.
 */
function ocad9Ringklipp(koordinater: number[][]): Ringklipp[] {
  const ut: Ringklipp[] = []
  for (const k of koordinater.slice(1)) {
    const flagg = k as number[] & { xFlags?: number; yFlags?: number }
    let fra = (k[0]! * 256 + (flagg.xFlags ?? 0)) / 10
    let til = (k[1]! * 256 + (flagg.yFlags ?? 0)) / 10
    if (til < fra) til += 360
    while (fra < 0) {
      fra += 360
      til += 360
    }
    ut.push({ fra, til })
  }
  return ut
}

/**
 * Fila med objektstrenger slik nyere OCAD har dem, også når den er fra OCAD 9.
 *
 * Strengen av type 1 (`31  Yc  d1.10`) blir `\ta31\tYc\td1.10` på objektet
 * den peker på, og strengen av type 7 (`A  f31  t32`) blir stående som den er.
 * Begge peker på objektet med nummeret i fila (1-basert), se
 * `kobleStrengerTilObjekter` i ocadLes.ts. Fila røres ikke.
 */
export function medObjektstrenger(ocad: OcadFileLike): OcadFileLike {
  if (!erOcad9Oppsett(ocad)) return ocad
  const felt = (p: ParameterString) => (p._pairs ?? []).map((f) => `${f.code}${f.value}`)
  const perObjekt = new Map<number, string>()
  for (const p of ocad.parameterStrings['1'] ?? []) {
    const kode = p._first?.trim()
    if (p._obj && kode) perObjekt.set(p._obj, ['', `a${kode}`, ...felt(p)].join('\t'))
  }
  for (const p of ocad.parameterStrings['7'] ?? []) {
    if (p._obj) perObjekt.set(p._obj, [p._first ?? '', ...felt(p)].join('\t'))
  }
  return {
    objects: ocad.objects.map((o) => {
      if (o.objectString || !o.objIndex) return o
      const streng = perObjekt.get(o.objIndex._index + 1)
      return streng ? { ...o, objectString: streng } : o
    }),
    symbols: ocad.symbols,
    parameterStrings: ocad.parameterStrings,
    getCrs: () => ocad.getCrs(),
  }
}
