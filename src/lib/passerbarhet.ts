/**
 * Hva et symbol i kartet betyr for korteste lovlige vei: et hinder, en vei
 * gjennom et hinder, eller ingen av delene.
 *
 * Bare det som ikke kan eller får passeres, er et hinder. Tett skog, myr og
 * bratte bakker er tungt, men lovlig, og betyr ingenting her.
 *
 * Symbolene kjennes igjen på navnet først (norsk, engelsk og svensk), siden
 * norske kart nummererer ulikt, og så på nummeret i normen: ISOM 2000 og ISSOM
 * 2007 har den ene nummereringen, ISOM 2017-2 og ISSprOM 2019-2 den andre.
 * `klassifiserSymbol` i kartgjenkjenning.ts kan ikke brukes: den svarer på hva
 * en post kan stå på, og skiller ikke passerbart fra upasserbart.
 */

/**
 * - `mur`: en strek man ikke kommer over (stup, mur, gjerde, vegg). Den gjelder
 *   uansett hva som er tegnet under eller over; bare et kryssingspunkt eller
 *   en åpning åpner den, og en tunnel går under den.
 * - `kant`: en strek som følger med en flate — strandlinja, en hekk. En vei
 *   eller ei bru som går over den, åpner den.
 * - `bygning`: en flate bare noe bredt og passerbart oppå den åpner (et
 *   overbygg), ikke en sti som er tegnet litt for langt.
 * - `flate`: vann, hage, forbudt område, tett hekk. En vei tegnet oppå åpner den.
 * - `vei`: noe man løper på. Åpner flatene den er tegnet over.
 * - `tunnel`: går under alt, fra den ene enden av linja til den andre.
 * - `åpning`: åpner alt, langs linja, der man går i samme plan.
 * - `bru`: strekene langs ei bru.
 * - `kryssing`: et punkt der man kommer gjennom.
 */
export type Passerbarhet = 'mur' | 'kant' | 'bygning' | 'flate' | 'vei' | 'tunnel' | 'åpning' | 'bru' | 'kryssing'

/** 1 punkt, 2 linje, 3 flate. */
export type Geometrislag = 1 | 2 | 3

const UPASSERBAR =
  /\b(?:im|un|non-?)pass[ae]?ble|\bnot (?:passable|to be (?:crossed|entered))|\buncross|\b[ou]passer|\bikke pass|\b(?:o|u)framkommelig/
const PASSERBAR = /\bpass[ae]?ble|\bpasser|\bcross[ai]ble|\bkryssbar|\bgrunt? vann|\bshallow|\bflomvann/
const VANN = /vann|water|\bsjø|innsjø|\bsjö|\bhav\b|\blake|\bpond|tjern|\btjärn|\bdam\b|\belv|\bälv|\briver|\bmyr|marsh|\bbank ?line|strand/
const BYGNING = /\bbuil(?:d)?ing|\bbygning|\bbygg\b|\bbyggnad|\bhus\b|\bhouse|\blite(?:n)? (?:bygg|hus)|\bbod\b|\bskur\b|\bgarasje|\bpillar\b|\bpilar|\bpelare/
const OVERBYGG = /canopy|overbygg|skjermtak|skärmtak|\btak\b|2 nivå|two.level|building pass|pass(?:age|asje) (?:through|gjennom)|portrom|arkade|arcade/
const FORBUDT =
  /forbidden|\bforbu(?:n)?d|förbjud|out.of.bounds|shall not|\bnot be entered|ikke gå|\bstengt|closed area|settlement|bebyggelse|\btomt|\bprivat|\bhage|\bgarden|trädgård/
const TUNNEL = /tunn?el|underpass|undergang|under(?:gang|jordisk)|genomgång|kulvert|culvert/
const BRU = /\bbridge|foot ?bridge|\bbru\b|\bbro\b|\bgangbru|\bspång|\bklopp/
const KRYSSING = /crossing (?:point|section)|kryssingspunkt|\bgjennomgang|\bstile\b|\bgrind\b|\bgate\b|\båpning/
const TRAPP = /stair|\btrapp/
const VEI =
  /\broad|\bveg\b|\bvei\b|\bväg|\bpath|\btrack|\bsti\b|\bstig\b|paved area|asfalt|\bfast dekke|motorvei|gangvei|sykkelvei|traktor|\bplass\b|\bkjerrevei/

/**
 * Kanten av en plass eller en vei er en strek, ikke noe å løpe på. Ordet står
 * ofte sammensatt («Asfaltkant»), og den samme streken kan også være trinnene i
 * en trapp («Konturlinje och trappa»). Regnes den som vei, åpner den en smal sti
 * i sømmen mellom to hager.
 */
const KANTLINJE = /\bedge|\bstep\b|\bkant|kant\b|kontur|bounding|outline|hjelpelinje|grense\b|gräns\b|boundary/

const HØY = /\bhigh (?:fence|stone wall|wall)|\bhøy(?:t|e)? (?:gjerde|mur|steinmur|steingjerde)|\bhögt? (?:staket|mur)/

/** Symboler i ISOM 2000 og ISSOM 2007 det ikke går an å passere. */
const GAMLE: Record<number, Passerbarhet> = {
  201: 'mur',
  202: 'bygning',
  301: 'flate',
  302: 'flate',
  304: 'flate',
  309: 'flate',
  421: 'flate',
  521: 'mur',
  524: 'mur',
  526: 'bygning',
  527: 'flate',
  528: 'flate',
  534: 'mur',
  707: 'mur',
  709: 'flate',
  710: 'flate',
}
/** Det samme i ISOM 2017-2 og ISSprOM 2019-2. */
const NYE: Record<number, Passerbarhet> = {
  201: 'mur',
  206: 'bygning',
  301: 'flate',
  307: 'flate',
  411: 'flate',
  515: 'mur',
  518: 'mur',
  520: 'flate',
  521: 'bygning',
  529: 'mur',
  708: 'mur',
  709: 'flate',
  714: 'flate',
}
const GAMLE_VEIER: readonly [number, number][] = [[501, 509], [529, 529]]
const NYE_VEIER: readonly [number, number][] = [[501, 508], [532, 532]]

const iSpenn = (n: number, spenn: readonly [number, number][]) => spenn.some(([a, b]) => n >= a && n <= b)

/**
 * Hva symbolet betyr for den som løper, eller `null` når det ikke hindrer og
 * heller ikke åpner noe. `gammel` er om fila har numrene fra ISOM 2000 eller
 * ISSOM 2007 (`erIsom2000`).
 */
export function passerbarhet(
  nummer: number,
  navn: string | undefined,
  slag: Geometrislag,
  gammel: boolean,
): Passerbarhet | null {
  const n = (navn ?? '').toLowerCase()
  // Løypetrykk og layout som ligger i kartfila, er ikke terreng — bortsett fra
  // forbudte områder og grenser.
  const itrykket = nummer >= 700 && nummer < 800
  if (nummer >= 600 && nummer < 700) return null
  if (nummer < 100 || nummer >= 800) {
    // Klubbens egne symboler, utenfor normen: bare navnet sier noe.
    if (BYGNING.test(n)) return slag === 2 ? 'mur' : 'bygning'
    if (VEI.test(n) && !KANTLINJE.test(n)) return slag === 1 ? null : 'vei'
    return null
  }

  if (OVERBYGG.test(n)) return slag === 3 ? 'vei' : null
  if (TUNNEL.test(n)) return slag === 1 ? 'kryssing' : slag === 2 ? 'tunnel' : 'vei'
  if (BRU.test(n)) return slag === 1 ? 'kryssing' : slag === 2 ? 'bru' : 'vei'
  if (KRYSSING.test(n)) return slag === 1 ? 'kryssing' : slag === 2 ? 'åpning' : 'vei'
  if (TRAPP.test(n)) return slag === 1 || (slag === 2 && KANTLINJE.test(n)) ? null : 'vei'

  const upasserbar = UPASSERBAR.test(n)
  const bygning = BYGNING.test(n) && !itrykket
  if (bygning) return slag === 2 ? 'mur' : 'bygning'
  if (FORBUDT.test(n) && !upasserbar) return hinder(slag, slag === 2 ? 'mur' : 'flate')
  if (upasserbar || HØY.test(n)) {
    if (slag === 2 && (VANN.test(n) || /veget|hedge|hekk|häck/.test(n))) return 'kant'
    if (slag === 3 && /\bwall|\bmur\b|\bcliff|\bstup|\bbrant/.test(n)) return 'bygning'
    return hinder(slag, slag === 2 ? 'mur' : 'flate')
  }
  if (PASSERBAR.test(n)) return null
  if (slag === 2 && nummer >= 500 && nummer < 600 && KANTLINJE.test(n)) return null
  if (VEI.test(n) && nummer >= 500 && nummer < 600) return slag === 1 ? null : 'vei'
  if (/dangerous area|farlig område/.test(n)) return hinder(slag, 'flate')

  const etterNummer = (gammel ? GAMLE : NYE)[nummer]
  if (etterNummer) {
    if (slag === 1) return etterNummer === 'bygning' ? 'bygning' : null
    if (slag === 2) return etterNummer === 'flate' ? (itrykket ? 'mur' : 'kant') : 'mur'
    return etterNummer === 'mur' ? 'bygning' : etterNummer
  }
  if (slag !== 1 && iSpenn(nummer, gammel ? GAMLE_VEIER : NYE_VEIER)) return 'vei'
  if (nummer === 512) return slag === 1 ? null : slag === 2 ? 'bru' : 'vei'
  if (gammel && nummer === 518) return slag === 1 ? 'kryssing' : slag === 2 ? 'tunnel' : 'vei'
  if (gammel && nummer === 525) return slag === 1 ? 'kryssing' : null
  if (!gammel && nummer === 519) return slag === 1 ? 'kryssing' : null
  if (!gammel && nummer === 522) return slag === 3 ? 'vei' : null
  return null
}

function hinder(slag: Geometrislag, ellers: Passerbarhet): Passerbarhet | null {
  return slag === 1 ? null : ellers
}

// --- Underlaget -------------------------------------------------------------

/**
 * Det løperen har under føttene, fra det raskeste til det tyngste. Tallene er
 * hvor lang en meter er på hvert av dem mot en meter på asfalt. De er anslag,
 * satt av hvordan sprintløpere velger: hardt underlag før sti, sti før gress,
 * gress før hvit skog, og hvit skog før grønt. De brukes bare til å finne
 * veivalgene. Korteste lovlige vei, som løypa måles langs, bryr seg ikke om
 * underlaget, og lengdene appen viser, er alltid ekte meter.
 */
export const UNDERLAG = {
  hvitt: 1.35,
  hardt: 1,
  sti: 1.05,
  utydeligSti: 1.1,
  trapp: 1.3,
  gult: 1.12,
  ujevntGult: 1.25,
  sand: 1.3,
  lysegrønt: 1.8,
  mellomgrønt: 2.8,
  mørkegrønt: 5,
  myr: 1.7,
  grunntVann: 2.2,
} as const

export type Underlag = keyof typeof UNDERLAG

const HARDT = /\bpaved\b|asfalt|\bfast dekke|\bhardt underlag|\bbrostein|(?<!icke |inte )\bbelagd\b/
const UTYDELIG = /less distinct|indistinct|utydelig|otydlig|\bnarrow ride|\brågång/
const STI = /\bfootpath|\bpath\b|\btrack|\bsti\b|\bstig\b|traktor|\bkjerrevei|\bunpaved|\bobelagd|\bgrusvei/
const MYR = /\bmarsh|\bmyr|sankmark|\bkärr/

/**
 * Nummeret i normen, for symboler navnet ikke sier noe om. ISOM 2000 og ISSOM
 * 2007 er like opp til 410; etter det skiller de seg fra ISOM 2017-2 og ISSprOM
 * 2019-2, som har åker, frukthage og vingård på 412–414.
 */
const FLATER: Record<number, Underlag> = {
  401: 'gult',
  402: 'gult',
  403: 'ujevntGult',
  404: 'ujevntGult',
  405: 'hvitt',
  406: 'lysegrønt',
  407: 'lysegrønt',
  408: 'mellomgrønt',
  409: 'mellomgrønt',
  410: 'mørkegrønt',
  412: 'gult',
  413: 'gult',
  414: 'gult',
}

/**
 * Hva slags underlag symbolet er, eller `null` når det ikke sier noe om det. Det
 * er flatene og veiene som teller; strekene langs dem gjør det ikke.
 */
export function underlag(nummer: number, navn: string | undefined, slag: Geometrislag, gammel: boolean): Underlag | null {
  if (slag === 1) return null
  const n = (navn ?? '').toLowerCase()
  if (KANTLINJE.test(n) && slag === 2) return null
  if (nummer < 100) return VEI.test(n) ? 'hardt' : null
  if (nummer >= 600) return null
  if (nummer >= 500) {
    if (passerbarhet(nummer, navn, slag, gammel) !== 'vei') return null
    if (TRAPP.test(n) || (!gammel && nummer === 532)) return 'trapp'
    if (HARDT.test(n)) return 'hardt'
    if (UTYDELIG.test(n)) return 'utydeligSti'
    if (STI.test(n)) return 'sti'
    if (nummer <= 509) {
      const [hardt, sti] = gammel ? [504, 507] : [503, 506]
      return nummer <= hardt ? 'hardt' : nummer <= sti ? 'sti' : 'utydeligSti'
    }
    return 'hardt'
  }
  if (nummer >= 400) {
    // Tette hekker og trerekker tegnet som strek er for smale til å løpe i.
    if (slag === 2) return null
    if (gammel && (nummer === 414 || nummer === 416)) return null
    return FLATER[nummer] ?? (gammel && nummer === 415 ? 'gult' : null)
  }
  if (nummer >= 300) {
    if (slag === 2) return null
    if (MYR.test(n)) return 'myr'
    return PASSERBAR.test(n) ? 'grunntVann' : null
  }
  return slag === 3 && /\bsand|\bstony|\bsteinet/.test(n) ? 'sand' : null
}
