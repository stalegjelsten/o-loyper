/**
 * Minstemålene i kartnormene: hvor kort en linje og hvor liten en flate kan
 * være før den ikke lenger kan leses på kartet.
 *
 * ISOM 2017-2 og ISSprOM 2019-2 oppgir minstemål for mange av symbolene, i
 * millimeter på kartet ved normens målestokk (1:15 000 og 1:4 000). Et kart i
 * en annen målestokk har symbolene forstørret, og minstemålene følger med:
 * 150 % for 1:10 000 i ISOM.
 *
 * Normenes symbolnumre kan ikke brukes til å finne symbolet. Norske kart er
 * tegnet etter ulike utgaver av normen og egne symbolsett — utydelig sti er
 * 507 i ISOM 2017-2, men 508 i mange norske kart — så symbolet kjennes igjen
 * på navnet. Stiplede linjer trenger ikke det: normen krever minst to streker,
 * og strekene står i symbolet.
 *
 * Hvor mye symbolene er forstørret, leses av høydekurven, som er 0,14 mm i
 * ISOM og 0,21 mm i ISSprOM. Et kart tegnet med et eldre symbolsett har ikke
 * nødvendigvis forstørret alt med målestokken.
 */
import { normForMålestokk } from './kartnorm'
import type { Kartnorm } from './kartnorm'
import { FLATEOBJEKT, LINJEOBJEKT, polylinjer } from './kartobjekt'
import type { Kartobjekt } from './kartobjekt'

/** Det minstemålene trenger å vite om et symbol. */
export interface MinstemålSymbol {
  nummer: string
  navn: string
  /** 1 punkt, 2 linje, 3 flate. */
  type: number
  /** Strekbredden til en linje, i hundredels millimeter. */
  linjebredde?: number
  /**
   * Strekene i en stiplet linje, i hundredels millimeter, med OCADs navn:
   * hovedstreken A, endestreken B, mellomrommet C og mellomrommet D midt i
   * hovedstreken. Mangler når linja er hel.
   */
  streker?: Strekmål
}

export interface Strekmål {
  hoved: number
  ende: number
  mellomrom: number
  sekundært: number
}

/** Et minstemål, i millimeter ved normens målestokk. */
export interface Minstemål {
  /** Minste lengde på en linje. */
  lengde?: number
  /** Minste bredde på en flate. */
  bredde?: number
  /** Minste areal på en flate, i kvadratmillimeter. */
  areal?: number
  /** Gjelder bare når objektet står alene, ikke henger sammen med noe annet. */
  alene?: boolean
  /** Hva målet er, når det ikke bare er en lengde: «to streker». */
  forklaring?: string
}

interface Regel {
  type: 2 | 3
  /** Navnet symbolet kjennes igjen på, på norsk, engelsk eller svensk. */
  navn: RegExp
  ikke?: RegExp
  isom?: Minstemål
  issprom?: Minstemål
}

const kvadrat = (side: number): Minstemål => ({ bredde: side, areal: side * side })
const rektangel = (a: number, b: number): Minstemål => ({ bredde: Math.min(a, b), areal: a * b })

/**
 * Minstemålene fra normene, med navnene symbolene har i kartene. Rekkefølgen
 * teller: den første regelen som passer, gjelder.
 */
const REGLER: Regel[] = [
  // Flater
  {
    type: 3,
    navn: /bygning|building|byggnad|\bhus\b/i,
    ikke: /tak|canopy|overbygg|ruin/i,
    isom: kvadrat(0.5),
    issprom: { bredde: 0.5, areal: 0.25 },
  },
  {
    type: 3,
    navn: /\btak\b|canopy|overbygg|skärmtak/i,
    isom: { ...kvadrat(0.6), alene: true },
    issprom: { bredde: 0.5, areal: 0.25 },
  },
  {
    type: 3,
    navn: /(upasserbar|impassable|uncrossable|ej passerbar|opasserbar).*(vann|water|vatten)|sjø|innsjø|^vann\b/i,
    isom: { bredde: 0.3, areal: 0.55 * 0.55 },
    issprom: { bredde: 0.3, areal: 0.5 },
  },
  {
    type: 3,
    navn: /grunt vann|shallow|(passable|crossable) body of water|tjern|pytt/i,
    isom: { bredde: 0.3, areal: 0.55 * 0.55 },
    issprom: { bredde: 0.3, areal: 0.5 },
  },
  {
    type: 3,
    navn: /(upasserbar|impassable|uncrossable|opasserbar).*(myr|marsh|sank)/i,
    isom: { bredde: 0.3, areal: 0.5 },
  },
  {
    type: 3,
    navn: /(utydelig|indistinct|diffus|otydlig).*(myr|marsh|sank)/i,
    isom: rektangel(2.0, 0.7),
  },
  {
    type: 3,
    navn: /myr|marsh|sankmark/i,
    ikke: /smal|narrow|bevokst/i,
    isom: rektangel(0.5, 0.4),
  },
  {
    type: 3,
    navn: /(lettløp|^open land|öppen mark).*(spred|scatter|sprid|\bsc?a?\.? trees)/i,
    isom: { bredde: 1.5, areal: 4 },
    issprom: { bredde: 2.2, areal: 6.25 },
  },
  {
    type: 3,
    navn: /(røft|rough|åpent|ojämn).*(spred|scatter|sprid|\bsc?a?\.? trees)/i,
    isom: { bredde: 1.5, areal: 2.5 * 2.5 },
    issprom: { bredde: 2.5, areal: 6.25 },
  },
  {
    type: 3,
    navn: /lettløp|^open land|öppen mark/i,
    ikke: /sand/i,
    isom: kvadrat(0.55),
    issprom: { bredde: 0.3, areal: 0.5 },
  },
  {
    type: 3,
    navn: /røft|rough open|ojämn öppen/i,
    isom: kvadrat(1),
    issprom: { areal: 1 },
  },
  {
    type: 3,
    navn: /(upasserbar|impassable|uncrossable|opasserbar).*(vegeta|kratt)/i,
    issprom: { bredde: 0.4, areal: 0.3 },
  },
  {
    type: 3,
    navn: /vegeta.*(kamp|fight|ikke løpbar|very diffic)|(kamp|fight|very diffic)/i,
    isom: { bredde: 0.25, areal: 0.55 * 0.55 },
    issprom: { bredde: 0.25, areal: 0.3 },
  },
  {
    type: 3,
    navn: /vegeta.*(gangfart|walk).*(god sikt|good visib)|vegeta.*(god sikt|good visib).*(gangfart|walk)/i,
    isom: kvadrat(1),
  },
  {
    type: 3,
    navn: /vegeta.*(god sikt|good visib)/i,
    isom: rektangel(1.5, 1),
  },
  {
    type: 3,
    navn: /vegeta.*(gangfart|walk)|difficult to run/i,
    isom: { bredde: 0.3, areal: 0.7 * 0.7 },
    issprom: { bredde: 0.4, areal: 0.5 },
  },
  {
    type: 3,
    navn: /vegeta.*(nedsatt|slow running)|slow running/i,
    isom: { bredde: 0.4, areal: 1 },
    issprom: { bredde: 0.4, areal: 1 },
  },
  {
    type: 3,
    navn: /dyrket|cultivated|odlad/i,
    isom: kvadrat(3),
    issprom: { bredde: 3, areal: 9 },
  },
  {
    type: 3,
    navn: /frukthage|orchard|fruktodling|vingård|vineyard/i,
    isom: kvadrat(2),
    issprom: { bredde: 2, areal: 4 },
  },
  {
    type: 3,
    navn: /forbudt område|shall not be entered|privat område|private area/i,
    isom: kvadrat(1),
    issprom: { bredde: 0.25, areal: 0.25 },
  },
  {
    type: 3,
    navn: /sand/i,
    isom: kvadrat(1),
    issprom: { bredde: 0.3, areal: 1 },
  },
  {
    type: 3,
    navn: /berg i dagen|bare rock|bart fjell|släta hällar|kalt berg/i,
    isom: kvadrat(1),
    issprom: { bredde: 0.25, areal: 1 },
  },
  {
    type: 3,
    navn: /gigantisk|gigantic|rock pillar|stor steinformasjon|bergpelare/i,
    isom: { bredde: 0.25, areal: 0.3 },
    issprom: { bredde: 0.3, areal: 0.75 },
  },
  {
    type: 3,
    navn: /asfalt|paved area|hårdgjord/i,
    ikke: /spredt|scattered|trær|trees/i,
    isom: kvadrat(1),
  },

  // Linjer. Stiplede linjer er tatt før disse, se `minstemålFor`.
  {
    type: 2,
    navn: /jordvoll|earth wall|jordvall/i,
    isom: { lengde: 1.4 },
    issprom: { lengde: 1.4 },
  },
  {
    type: 2,
    navn: /jordskrent|earth bank|jordbrant/i,
    ikke: /tagg|tick/i,
    isom: { lengde: 0.6 },
  },
  {
    type: 2,
    navn: /erosjon|erosion|ravin/i,
    ikke: /liten|small/i,
    isom: { lengde: 1.15 },
    issprom: { lengde: 2.0 },
  },
  {
    type: 2,
    navn: /stup|cliff|skrent|bergbrant|rock face/i,
    ikke: /fallstrek|tagg|tick/i,
    isom: { lengde: 0.6 },
    issprom: { lengde: 1.1 },
  },
  {
    type: 2,
    navn: /skyttergrav|trench/i,
    ikke: /erosion/i,
    isom: { lengde: 1 },
  },
  {
    type: 2,
    navn: /bekk|watercourse|bäck/i,
    ikke: /flom|utydelig|minor|seasonal|tillfällig/i,
    isom: { lengde: 1, alene: true },
    issprom: { lengde: 1 },
  },
  {
    type: 2,
    navn: /(upasserbar|impassable|uncrossable|opasserbar).*(mur|wall)/i,
    ikke: /jord|earth/i,
    isom: { lengde: 3, alene: true },
    issprom: { lengde: 1 },
  },
  {
    type: 2,
    navn: /(mur|wall).*(fallhøyde|retained|stödmur)|støttemur/i,
    ikke: /jord|earth/i,
    isom: { lengde: 2.4, alene: true },
    issprom: { lengde: 2.4, alene: true },
  },
  {
    type: 2,
    navn: /steingjerde|\bmur\b|stenmur|\bwall\b/i,
    ikke: /jord|earth|ødelagt|ruined|utydelig|tagg|tick/i,
    isom: { lengde: 1.4, alene: true },
    issprom: { lengde: 1.4, alene: true },
  },
  {
    type: 2,
    navn: /(upasserbar|impassable|uncrossable|opasserbar|høyt).*(gjerde|fence|staket|hegn)/i,
    ikke: /tagg|tick/i,
    isom: { lengde: 2, alene: true },
    issprom: { lengde: 3, alene: true },
  },
  {
    type: 2,
    navn: /gjerde|fence|staket|stängsel/i,
    ikke: /ødelagt|ruined|raserat|utydelig|tagg|tick/i,
    isom: { lengde: 1.5, alene: true },
    issprom: { lengde: 2.2, alene: true },
  },
  {
    type: 2,
    navn: /kraftlinje|kraftledning|power ?line|kabelbane|cableway|skitrekk|skilift|kraftledning/i,
    ikke: /stor|major|større/i,
    isom: { lengde: 5, alene: true },
    issprom: { lengde: 3.75 },
  },
]

/** Høydekurvens strekbredde i normene, i millimeter. */
const KURVE: Record<Kartnorm, number> = { isom: 0.14, issprom: 0.21 }
const NORMMÅLESTOKK: Record<Kartnorm, number> = { isom: 15000, issprom: 4000 }
export const NORMNAVN: Record<Kartnorm, string> = { isom: 'ISOM 2017-2', issprom: 'ISSprOM 2019-2' }

/** Kartnormen og hvor mye kartet er forstørret fra den. */
export interface Minstemålsgrunnlag {
  norm: Kartnorm
  /** Forholdet mellom symbolene i kartet og i normen. */
  forstørrelse: number
  /** Kartets målestokk, for å regne om til meter i terrenget. */
  målestokk: number
}

/**
 * Normen kartet følger og forstørrelsen fra den. Forstørrelsen leses av
 * høydekurven når kartet har en, ellers av målestokken.
 */
export function minstemålsgrunnlag(symboler: MinstemålSymbol[], målestokk: number): Minstemålsgrunnlag {
  const norm = normForMålestokk(målestokk)
  const kurve = symboler.find(
    (s) =>
      s.type === 2 &&
      (s.linjebredde ?? 0) > 0 &&
      /^101(\.0*)?$/.test(s.nummer.trim()) &&
      /kurve|contour|höjdkurva|kote/i.test(s.navn),
  )
  const fraKurve = kurve ? kurve.linjebredde! / 100 / KURVE[norm] : 0
  const fraMålestokk = målestokk > 0 ? NORMMÅLESTOKK[norm] / målestokk : 1
  const forstørrelse = fraKurve >= 0.5 && fraKurve <= 3 ? fraKurve : fraMålestokk
  return { norm, forstørrelse, målestokk: målestokk > 0 ? målestokk : NORMMÅLESTOKK[norm] }
}

/**
 * «To streker» for en stiplet linje, i millimeter. Med mellomrom C mellom
 * strekene er det to endestreker og et mellomrom. Er mellomrommet bare midt i
 * hovedstreken (D), som i en ødelagt mur, trengs en hel hovedstrek mellom
 * endestrekene for at det skal bli et mellomrom i det hele tatt. Normen lar
 * strekene krympe til 80 % av lengden sin.
 */
function toStreker(m: Strekmål): number | null {
  const ende = m.ende > 0 ? m.ende : m.hoved
  if (ende <= 0) return null
  if (m.mellomrom > 0) return (0.8 * 2 * ende + m.mellomrom) / 100
  if (m.sekundært > 0 && m.hoved > 0) return (0.8 * (2 * ende + m.hoved)) / 100
  return null
}

/**
 * Minstemålet for et symbol, i millimeter i kartfila (forstørrelsen er regnet
 * inn). En stiplet linje skal ha minst to streker. `lukket` er en linje som
 * går rundt, som en hjelpekurve rundt en knaus: den har sitt eget minstemål,
 * og regnes ikke som to streker.
 */
export function minstemålFor(
  s: MinstemålSymbol,
  g: Minstemålsgrunnlag,
  lukket = false,
): Minstemål | null {
  if (s.type === LINJEOBJEKT && s.streker) {
    // En ruin er et omriss, med minstemål som flate, ikke to streker.
    if (lukket || /ruin/i.test(s.navn)) return null
    const lengde = toStreker(s.streker)
    if (lengde !== null) return { lengde, alene: true, forklaring: 'to streker' }
  }
  const regel = REGLER.find(
    (r) => r.type === s.type && r.navn.test(s.navn) && !(r.ikke && r.ikke.test(s.navn)),
  )
  const mål = regel?.[g.norm]
  if (!mål) return null
  const f = g.forstørrelse
  return {
    ...mål,
    lengde: mål.lengde !== undefined ? mål.lengde * f : undefined,
    bredde: mål.bredde !== undefined ? mål.bredde * f : undefined,
    areal: mål.areal !== undefined ? mål.areal * f * f : undefined,
  }
}

/** Om linja går rundt og ender der den begynte. */
export function erLukket(o: Kartobjekt): boolean {
  const a = o.punkter[0]
  const b = o.punkter[o.punkter.length - 1]
  return o.punkter.length > 2 && !!a && !!b && a.x === b.x && a.y === b.y
}

/** Lengden av en linje, i millimeter. */
export function linjelengde(o: Kartobjekt): number {
  let s = 0
  for (const p of polylinjer(o)) s += p.s[p.s.length - 1] ?? 0
  return s / 100
}

/** Arealet og den minste bredden av ytterkanten til en flate, i millimeter. */
export function flatemål(o: Kartobjekt): { areal: number; bredde: number } {
  const ring = polylinjer(o)[0]
  if (!ring || ring.x.length < 3) return { areal: 0, bredde: 0 }
  const xs = ring.x.map((v) => v / 100)
  const ys = ring.y.map((v) => v / 100)
  let a = 0
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) a += xs[j]! * ys[i]! - xs[i]! * ys[j]!
  return { areal: Math.abs(a) / 2, bredde: minsteBredde(xs, ys) }
}

/**
 * Den minste bredden av et sett punkter: den smaleste stripa de får plass i.
 * Den ligger alltid langs en av kantene i det konvekse skallet.
 */
function minsteBredde(xs: number[], ys: number[]): number {
  const p = xs.map((x, i) => [x, ys[i]!] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const kryss = (o: readonly number[], a: readonly number[], b: readonly number[]) =>
    (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!)
  const nedre: (readonly [number, number])[] = []
  for (const q of p) {
    while (nedre.length >= 2 && kryss(nedre[nedre.length - 2]!, nedre[nedre.length - 1]!, q) <= 0) nedre.pop()
    nedre.push(q)
  }
  const øvre: (readonly [number, number])[] = []
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!
    while (øvre.length >= 2 && kryss(øvre[øvre.length - 2]!, øvre[øvre.length - 1]!, q) <= 0) øvre.pop()
    øvre.push(q)
  }
  const skall = nedre.slice(0, -1).concat(øvre.slice(0, -1))
  if (skall.length < 3) return 0
  let best = Infinity
  for (let i = 0; i < skall.length; i++) {
    const a = skall[i]!
    const b = skall[(i + 1) % skall.length]!
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l === 0) continue
    let lengst = 0
    for (const q of skall) lengst = Math.max(lengst, Math.abs(kryss(a, b, q)) / l)
    best = Math.min(best, lengst)
  }
  return best
}

const tall = (v: number) => v.toLocaleString('nb-NO', { maximumFractionDigits: v < 1 ? 2 : 1 })

/**
 * En advarsel når objektet er under minstemålet for symbolet sitt, eller
 * null. Målene oppgis i millimeter på kartet og i meter i terrenget.
 */
export function underMinstemål(
  o: Kartobjekt,
  s: MinstemålSymbol,
  g: Minstemålsgrunnlag,
): string | null {
  if (o.type !== s.type) return null
  const krav = minstemålFor(s, g, erLukket(o))
  if (!krav) return null
  const meter = (mm: number) => `${tall((mm * g.målestokk) / 1000)} m`
  const norm = NORMNAVN[g.norm]
  const alene = krav.alene ? ' når den står alene' : ''
  // Litt slingringsmonn, så et objekt tegnet akkurat på målet ikke varsles.
  const under = (verdi: number, minst: number) => verdi < minst * 0.98

  if (o.type === LINJEOBJEKT && krav.lengde !== undefined) {
    const l = linjelengde(o)
    if (!under(l, krav.lengde)) return null
    const hva = krav.forklaring ? ` (${krav.forklaring})` : ''
    return (
      `Linja er ${tall(l)} mm (${meter(l)}). ${norm} krever minst ${tall(krav.lengde)} mm` +
      ` (${meter(krav.lengde)})${hva}${alene}.`
    )
  }
  if (o.type === FLATEOBJEKT) {
    const { areal, bredde } = flatemål(o)
    const smal = krav.bredde !== undefined && under(bredde, krav.bredde)
    const liten = krav.areal !== undefined && under(areal, krav.areal)
    if (!smal && !liten) return null
    const deler: string[] = []
    if (smal) deler.push(`minst ${tall(krav.bredde!)} mm bred (${meter(krav.bredde!)})`)
    if (liten) deler.push(`minst ${tall(krav.areal!)} mm²`)
    const er = smal ? `${tall(bredde)} mm på det smaleste` : `${tall(areal)} mm²`
    return `Flata er ${er}. ${norm} krever ${deler.join(' og ')}${alene ? ' når den står alene' : ''}.`
  }
  return null
}
