/**
 * OCADs strekmønster: hvor strekene, mellomrommene og symbolene havner langs
 * en linje av en gitt lengde.
 *
 * Et vanlig stiplemønster gjentar seg til linja tar slutt, og den siste streken
 * blir så lang som den blir. Slik tegner ikke OCAD, og slik ser ikke et
 * orienteringskart ut: en sti skal begynne og slutte med en hel strek, også når
 * den er kort. OCAD velger derfor antall mellomrom som passer best, og strekker
 * eller krymper strekene til mønsteret går nøyaktig opp. Mellomrommene holder
 * sin lengde.
 *
 * Mønsteret er bygget av fem mål:
 *
 *   endestrek  mellomrom  hovedstrek  mellomrom  hovedstrek  mellomrom  endestrek
 *       B          C          A           C          A           C          B
 *
 * Hovedstreken kan ha et sekundært mellomrom D i midten, og endestreken et
 * mellomrom E. Hovedsymbolet står i skjøten mellom strekene — midt i mellomrom
 * C, eller der strekene møtes når C er null. Det er slik et gjerde får tagger
 * med jevn avstand uten at linja brytes.
 *
 * Både trykk-PDF-en og skjermkartet legger ut strekene herfra, så en sti har
 * mellomrommene på samme sted på skjermen som på papiret.
 */
import { SEKSJON } from './bane'
import type { Polylinje } from './bane'

export interface Mønstermål {
  /** A: lengden på hovedstreken. */
  hoved: number
  /** B: lengden på streken i hver ende. */
  ende: number
  /** C: mellomrommet mellom strekene. */
  mellomrom: number
  /** D: mellomrommet midt i hovedstreken. */
  sekundært: number
  /** E: mellomrommet midt i endestreken. */
  endemellomrom: number
  /**
   * Minste antall skjøter. OCAD lagrer −1 for «ingen krav», 0 for minst én, og
   * så videre; her er det allerede regnet om til antallet.
   */
  minst: number
}

/** Linjesymbolets mål slik OCAD lagrer dem, i hundredels millimeter. */
export interface OcadStrekmål {
  mainLength?: number
  endLength?: number
  mainGap?: number
  secGap?: number
  endGap?: number
  minSym?: number
}

/** Mønstermålene til et OCAD-linjesymbol, i millimeter. */
export function mønstermål(s: OcadStrekmål): Mønstermål {
  const mm = (v: number | undefined) => (v ?? 0) / 100
  return {
    hoved: mm(s.mainLength),
    ende: mm(s.endLength),
    mellomrom: mm(s.mainGap),
    sekundært: mm(s.secGap),
    endemellomrom: mm(s.endGap),
    minst: (s.minSym ?? -1) + 1,
  }
}

/** Om symbolet har mellomrom i streken, og ikke bare er en hel linje. */
export function harMellomrom(m: Mønstermål): boolean {
  return m.hoved > 0 && (m.mellomrom > 0 || m.sekundært > 0 || m.endemellomrom > 0)
}

export interface Mønster {
  /** Ingen mellomrom: hele linja tegnes som én strek. */
  hel: boolean
  /** Bitene som tegnes, som lengder fra linjas start. Tom når linja er hel. */
  streker: [number, number][]
  /** Hvor hovedsymbolene står. */
  hovedsymboler: number[]
  /** Hvor de sekundære symbolene står: midt i hovedstrekene. */
  sekundærsymboler: number[]
}

/** Legger ut mønsteret på en linje av lengden `lengde`. */
export function strekmønster(lengde: number, m: Mønstermål): Mønster {
  const hel: Mønster = { hel: true, streker: [], hovedsymboler: [], sekundærsymboler: [] }
  if (lengde <= 0 || m.hoved <= 0) return hel

  // n skjøter gir to endestreker, n − 1 hovedstreker og n mellomrom.
  const periode = m.hoved + m.mellomrom
  const x = (lengde - 2 * m.ende + m.hoved) / periode
  let n = Math.round(x)
  // Av antallene på hver side velges det som strekker eller krymper strekene
  // minst, regnet relativt. En kort linje har få streker, og der gir en
  // avrunding midt imellom fort streker som er altfor lange. Gjelder bare
  // streker med mellomrom; symboler langs linja beholder avrundingen.
  const strekking = (k: number) =>
    Math.abs(Math.log((lengde - k * m.mellomrom) / (2 * m.ende + (k - 1) * m.hoved)))
  const under = Math.floor(x)
  const nomineltUnder = 2 * m.ende + (under - 1) * m.hoved
  if (m.mellomrom > 0 && under >= 1 && nomineltUnder > 0 && lengde - (under + 1) * m.mellomrom > 0) {
    n = strekking(under + 1) < strekking(under) ? under + 1 : under
  }
  n = Math.max(n, 0)
  // Strekene rundt et mellomrom må være minst en tredjedel av endestreken, og
  // halvannen gang så lange som mellomrommet, ellers leses de som prikker.
  const brukbar = (strek: number) => strek >= Math.max(m.ende / 3, 1.5 * m.mellomrom)
  // En kort sti skal fortsatt se ut som en sti. Avrundingen over gir en hel
  // strek så snart linja er kortere enn rundt halvannen endestrek, og da blir
  // en kort stibit en sammenhengende linje — som et gjerde eller en bekk. Er
  // det plass til ett mellomrom med to brukbare streker rundt, får linja det.
  if (n === 0 && m.mellomrom > 0 && brukbar((lengde - m.mellomrom) / 2)) n = 1
  if (n < m.minst) {
    // Symbolet krever et minste antall mellomrom. Med mellomrom i streken
    // gjelder kravet så lenge strekene rundt blir halvannen gang så lange som
    // mellomrommet: en utydelig sti på 3 mm ville ellers fått det lange
    // mellomrommet midt på og strekene krympet til prikker. Kravet er
    // karttegnerens, så her slippes det ikke så tidlig som over — en uthogd
    // linje på 2 mm får fortsatt to streker. Et gjerde (uten mellomrom) får
    // alltid taggene sine.
    const k = m.minst
    const f = (lengde - k * m.mellomrom) / (2 * m.ende + (k - 1) * m.hoved)
    const strek = f * (m.ende > 0 ? m.ende : m.hoved)
    if (m.mellomrom <= 0 || strek >= 1.5 * m.mellomrom) n = k
  }
  if (n === 0) {
    // Hele linja er én endestrek. Har endestreken et mellomrom, som den
    // utydelige stien, får den det midt på — men bare når linja rekker en
    // hel endestrek. En kortere stibit tegner OCAD som én sammenhengende
    // strek; delt på midten ble den to løse prikker uten sammenheng.
    const halv = (lengde - m.endemellomrom) / 2
    if (m.endemellomrom > 0 && lengde >= m.ende && halv >= 1.5 * m.endemellomrom) {
      return { ...hel, hel: false, streker: [[0, halv], [lengde - halv, lengde]] }
    }
    return hel
  }

  const tilStreker = lengde - n * m.mellomrom
  const nominelt = 2 * m.ende + (n - 1) * m.hoved
  // Linja er kortere enn mellomrommene den skulle hatt. Da er en hel strek det
  // eneste som gir mening.
  if (tilStreker <= 0) return hel
  // Mønsteret har ingen streker å strekke: endestreken er null, og linja er
  // for kort til en hovedstrek. Symbolet den skulle hatt, står da på midten.
  if (nominelt <= 0) return { ...hel, hovedsymboler: [lengde / 2] }
  const f = tilStreker / nominelt

  const ut: Mønster = { hel: false, streker: [], hovedsymboler: [], sekundærsymboler: [] }
  const strek = (fra: number, til: number, hull: number) => {
    if (til <= fra) return
    // Mellomrommet midt i streken tas bare med når bitene på hver side blir
    // halvannen gang så lange som det; ellers blir streken to prikker.
    if (hull > 0 && til - fra >= 4 * hull) {
      const midt = (fra + til) / 2
      ut.streker.push([fra, midt - hull / 2], [midt + hull / 2, til])
    } else {
      ut.streker.push([fra, til])
    }
  }

  let pos = 0
  strek(pos, pos + f * m.ende, m.endemellomrom)
  pos += f * m.ende
  for (let i = 0; i < n; i++) {
    ut.hovedsymboler.push(pos + m.mellomrom / 2)
    pos += m.mellomrom
    if (i < n - 1) {
      strek(pos, pos + f * m.hoved, m.sekundært)
      ut.sekundærsymboler.push(pos + (f * m.hoved) / 2)
      pos += f * m.hoved
    }
  }
  strek(pos, lengde, m.endemellomrom)

  ut.streker = slåSammen(ut.streker)
  // Uten mellomrom av noe slag er strekene én sammenhengende linje, og den
  // tegnes bedre som nettopp det — med kurvene i behold.
  if (ut.streker.length === 1 && ut.streker[0]![0] <= 0 && ut.streker[0]![1] >= lengde) {
    ut.hel = true
    ut.streker = []
  }
  return ut
}

/**
 * Slår sammen streker som ligger inntil hverandre.
 *
 * To streker som møtes uten mellomrom skal være én strek. Tegnes de hver for
 * seg, får hver sin avslutning, og i en sving blir det et hakk der de møtes.
 */
export function slåSammen(streker: [number, number][]): [number, number][] {
  const ut: [number, number][] = []
  for (const [fra, til] of streker) {
    const forrige = ut[ut.length - 1]
    if (forrige && fra - forrige[1] < 1e-6) forrige[1] = Math.max(forrige[1], til)
    else ut.push([fra, til])
  }
  return ut
}

/** En del av linja mellom to strekpunkter, med mønsteret lagt ut på den. */
export interface Seksjon {
  /** Hvor delen begynner, som lengde fra linjas start. */
  fra: number
  mønster: Mønster
}

export interface Linjestreker {
  /** Linja har ingen mellomrom, og tegnes best som den er. */
  helt: boolean
  /** Bitene som tegnes, som lengder fra linjas start, slått sammen. */
  streker: [number, number][]
  /** Mønsteret for hver del, for symbolene langs linja. */
  seksjoner: Seksjon[]
}

/**
 * Legger ut strekmønsteret langs en hel linje.
 *
 * OCAD begynner mønsteret på nytt i hvert hjørne- og strekpunkt, så hver del
 * mellom dem begynner og slutter med en hel strek. Det er slik løypeleggeren
 * får en strek gjennom et skarpt hjørne på stien.
 *
 * Men mange kart har hjørnepunkter tett i tett langs stiene og formlinjene. Da
 * blir hver del for kort til et mellomrom og tegnes hel, og delene smelter
 * sammen til en lang, sammenhengende strek som ikke ser stiplet ut. En del som
 * ikke rommer et mellomrom, slås derfor sammen med den neste, og mønsteret
 * legges ut over dem begge. Et hjørne kan da havne i et mellomrom, og det
 * ordner `utenomSvinger` etterpå.
 *
 * `skarp` er svingen (i radianer) som er for skarp til å ha et mellomrom i
 * seg. Skjermkartet tillater mer i de grove trinnene, der mellomrommene er
 * store og kartet er zoomet langt ut.
 */
export function linjestreker(p: Polylinje, m: Mønstermål, skarp = SKARP_SVING): Linjestreker {
  const total = p.s[p.s.length - 1] ?? 0
  const grenser = [0]
  for (let i = 1; i < p.x.length - 1; i++) {
    if (p.flagg[i]! & SEKSJON) grenser.push(p.s[i]!)
  }
  grenser.push(total)

  // Delene mønsteret legges ut på: fra hjørne til hjørne, men så lange at de
  // får mellomrom.
  const deler: [number, number][] = []
  let fra = 0
  for (let i = 1; i < grenser.length; i++) {
    const til = grenser[i]!
    if (til <= fra) continue
    if (i < grenser.length - 1 && strekmønster(til - fra, m).hel) continue
    deler.push([fra, til])
    fra = til
  }
  // Den siste delen ble for kort: den går inn i delen foran.
  if (deler.length > 1) {
    const [a, b] = deler[deler.length - 1]!
    if (strekmønster(b - a, m).hel) {
      deler.pop()
      deler[deler.length - 1]![1] = b
    }
  }

  let streker: [number, number][] = []
  const seksjoner: Seksjon[] = []
  let helt = true
  for (const [fra, til] of deler) {
    const mønster = strekmønster(til - fra, m)
    seksjoner.push({ fra, mønster })
    if (mønster.hel) streker.push([fra, til])
    else {
      helt = false
      for (const [a, b] of mønster.streker) streker.push([fra + a, fra + b])
    }
  }
  streker = slåSammen(streker)
  if (!helt) streker = utenomSvinger(p, streker, m, seksjoner, skarp)
  return { helt, streker, seksjoner }
}

/** Svingen som er for skarp til å ha et mellomrom i seg, i radianer. */
export const SKARP_SVING = (40 * Math.PI) / 180

/**
 * Hvor mye linja svinger mellom to lengder: summen av knekkene i punktene
 * mellom dem, uansett retning. En kurve av mange små knekker teller like mye
 * som ett skarpt hjørne.
 */
export function svingMellom(p: Polylinje, fra: number, til: number): number {
  let sum = 0
  // Første punkt etter `fra`, med binærsøk.
  let lav = 1
  let høy = p.s.length - 1
  while (lav < høy) {
    const midt = (lav + høy) >> 1
    if (p.s[midt]! <= fra) lav = midt + 1
    else høy = midt
  }
  for (let i = lav; i < p.s.length - 1 && p.s[i]! < til; i++) {
    const inn = Math.atan2(p.y[i]! - p.y[i - 1]!, p.x[i]! - p.x[i - 1]!)
    const ut = Math.atan2(p.y[i + 1]! - p.y[i]!, p.x[i + 1]! - p.x[i]!)
    let d = Math.abs(ut - inn)
    if (d > Math.PI) d = 2 * Math.PI - d
    sum += d
  }
  return sum
}

/**
 * Flytter mellomrom som havner i en skarp sving eller krapp kurve.
 *
 * Et mellomrom i en sving gjør at linja ser åpen ut akkurat der den skifter
 * retning, og svingen blir borte. Mellomrommet flyttes derfor langs linja til
 * nærmeste sted den går rett nok, så lenge strekene på hver side blir lange
 * nok til å leses som streker. Finnes det ikke noe slikt sted, tas
 * mellomrommet bort, og svingen tegnes sammenhengende. Symboler som stod midt
 * i mellomrommet, følger med.
 */
function utenomSvinger(
  p: Polylinje,
  streker: [number, number][],
  m: Mønstermål,
  seksjoner: Seksjon[],
  skarp: number,
): [number, number][] {
  const ut: [number, number][] = streker.map(([a, b]) => [a, b])
  // Strekene rundt et mellomrom må fortsatt leses som streker.
  const kortest = (hull: number) => Math.max(m.ende / 3, m.hoved / 3, 1.5 * hull)
  const iSving = (a: number, b: number) => {
    // Litt av linja på hver side regnes med: en knekk rett ved kanten av
    // mellomrommet åpner svingen like mye.
    const kant = Math.max((b - a) / 2, 0.1)
    return svingMellom(p, a - kant, b + kant) > skarp
  }
  const flyttSymbol = (fra: number, til: number) => {
    for (const s of seksjoner) {
      const h = s.mønster.hovedsymboler
      for (let j = 0; j < h.length; j++) {
        if (Math.abs(s.fra + h[j]! - fra) < 1e-6) h[j] = til - s.fra
      }
    }
  }

  for (let i = 0; i < ut.length - 1; i++) {
    const før = ut[i]!
    const etter = ut[i + 1]!
    const a = før[1]
    const b = etter[0]
    const hull = b - a
    if (hull <= 0 || !iSving(a, b)) continue
    const minst = kortest(hull)
    const lavest = før[0] + minst
    const høyest = etter[1] - minst - hull
    const steg = Math.max(hull / 4, 0.05)
    let ny: number | null = null
    for (let d = steg; ny === null && (a - d >= lavest || a + d <= høyest); d += steg) {
      if (a - d >= lavest && !iSving(a - d, a - d + hull)) ny = a - d
      else if (a + d <= høyest && !iSving(a + d, a + d + hull)) ny = a + d
    }
    if (ny !== null) {
      flyttSymbol((a + b) / 2, ny + hull / 2)
      før[1] = ny
      etter[0] = ny + hull
    } else {
      // Ingen plass: de to strekene blir én gjennom svingen.
      før[1] = etter[1]
      ut.splice(i + 1, 1)
      i--
    }
  }
  return ut
}
