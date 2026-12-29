/**
 * Hjelpere for layouten løypeleggeren tegner: farger på linjer og rammer, og
 * hvite felt — også de som dekker alt *utenfor* et område.
 *
 * Fargene lagres slik Purple Pen gjør: «purple», «black», eller CMYK som
 * «c,m,y,k» med verdier fra 0 til 1. Da forstår både fila, skjermen og
 * trykket dem uten noe eget format.
 */
import type { Nordlinjefelt } from './nordlinjer'
import { kartinfoBlokk, kartinfoMakroer, kartinfoFot, kartmålLinje, type Kartinfo } from './kartinfo'
import { målestokkTekst } from './kartnorm'
import { LAYOUTFARGER } from './kartsymboler'
import { kuttlengdeTekst } from './kutting'
import { delErMed, dragnavn, løypedeler, valgteDrag } from './loypedeler'
import type { Listeløper } from './loperliste'
import type { Boks, Course, EventData, Kartobjekt, KartobjektArt, Punkt, Delvalg } from './types'
export type { Boks }

/** Fargene som ligger klare i paletten. Navnet er det brukeren ser. */
export { LAYOUTFARGER }

/** Purple Pens fargenavn, eller CMYK som «c,m,y,k», til en farge på skjermen. */
export function objektfarge(farge?: string): string {
  if (!farge || farge === 'purple' || farge === 'lower-purple') return '#b0009e'
  if (farge === 'black') return '#000000'
  const cmyk = lesCmyk(farge)
  if (!cmyk) return '#b0009e'
  const [c, m, y, k] = cmyk
  const kanal = (v: number) => Math.round(255 * (1 - v) * (1 - k))
  return `rgb(${kanal(c)}, ${kanal(m)}, ${kanal(y)})`
}

/** Fargen som «#rrggbb», til en fargevelger. */
export function fargeHex(farge?: string): string {
  const css = objektfarge(farge)
  if (css.startsWith('#')) return css
  const tall = css.match(/\d+/g)!.map(Number)
  return `#${tall.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/** «#rrggbb» fra en fargevelger, til CMYK slik fila lagrer det. */
export function hexTilFarge(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim())
  if (!m) return 'purple'
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h!, 16) / 255) as [
    number,
    number,
    number,
  ]
  const k = 1 - Math.max(r, g, b)
  if (k >= 1) return 'black'
  const del = (v: number) => (1 - v - k) / (1 - k)
  const rund = (v: number) => String(Math.round(v * 100) / 100)
  return [del(r), del(g), del(b), k].map(rund).join(',')
}

export function lesCmyk(farge: string): [number, number, number, number] | null {
  const tall = farge.split(',').map(Number)
  if (tall.length !== 4 || tall.some((v) => !Number.isFinite(v))) return null
  return tall.map((v) => Math.min(1, Math.max(0, v))) as [number, number, number, number]
}

// --- Hvilke løyper layouten står i ------------------------------------------

/**
 * Purple Pens id for «Alle poster». En layout kan høre til den som til en
 * vanlig løype — da står den der og ikke i løypene.
 */
export const ALLE_POSTER = '0'

/**
 * Om layout eller påtrykk med `løyper` (og ev. `deler`) vises i løypa
 * `løypeId` (`null` er «Alle poster») og delen `del` (`null`/`undefined` er
 * hele løypa). Uten løypeliste vises det overalt.
 */
export function iVisningen(
  løyper: string[] | undefined,
  løypeId: string | null,
  del?: Delvalg | null,
  deler?: Record<string, number[]>,
): boolean {
  if (!løyper || løyper.length === 0) return true
  if (!løyper.includes(løypeId ?? ALLE_POSTER)) return false
  return løypeId === null || delErMed(deler?.[løypeId], del)
}

/**
 * Layoutobjektene som vises i løypa `løypeId` (`null` er «Alle poster»). En
 * postbeskrivelse som står overalt, viker for en som hører til visningen selv:
 * beskrivelsen for alle postene er ofte lengre og står et annet sted enn
 * løypenes, og to ark oppå hverandre er ingen til hjelp.
 */
export function objekterIVisningen<
  T extends { art: KartobjektArt; løyper?: string[]; deler?: Record<string, number[]> },
>(objekter: readonly T[] | undefined, løypeId: string | null, del?: Delvalg | null): T[] {
  const synlige = (objekter ?? []).filter((o) => iVisningen(o.løyper, løypeId, del, o.deler))
  const overalt = (o: T) => !o.løyper || o.løyper.length === 0
  const egenBeskrivelse = synlige.some((o) => o.art === 'beskrivelse' && !overalt(o))
  if (!egenBeskrivelse) return synlige
  return synlige.filter((o) => !(o.art === 'beskrivelse' && overalt(o)))
}

/**
 * Løypas egen layout som er med i vinduet på et ark med kartvinduer: en
 * postbeskrivelse løypa har fått satt ut, og hvite felt som dekker noe i
 * terrenget (`kartfaste`). De hvite feltene hører til kartet, ikke arket, og
 * klippes til vinduet som resten av kartet. Resten av løypas layout (ramme,
 * tekst, hvit marg …) viker for oppsettets.
 */
export function iKartvinduet<
  T extends {
    id: string
    art: KartobjektArt
    punkter: Punkt[]
    løyper?: string[]
    deler?: Record<string, number[]>
  },
>(objekter: readonly T[] | undefined, løypeId: string | null, del?: Delvalg | null): T[] {
  const vises = objekterIVisningen(objekter, løypeId, del)
  const påKartet = kartfaste(vises, løypeId)
  return vises.filter((o) => o.art === 'beskrivelse' || påKartet.has(o.id))
}

/**
 * Løypelista et nytt layoutobjekt får når det legges i `løypeId` (`null` er
 * «Alle poster»). I en løype hører det til den. I «Alle poster» står det
 * overalt — unntatt postbeskrivelsen, som hører til «Alle poster» alene slik
 * Purple Pen gjør det: hver løype har sin egen, og arket for alle postene ville
 * ellers dukket opp oppå dem.
 */
export function løyperForNyttObjekt(art: KartobjektArt, løypeId: string | null): string[] | undefined {
  if (løypeId) return [løypeId]
  return art === 'beskrivelse' ? [ALLE_POSTER] : undefined
}

/** Kort tekst om hvor et layoutobjekt står, til panelet for objektet. */
export function løypeplassering(løyper: string[] | undefined): string {
  if (!løyper || løyper.length === 0) return 'i alle løyper'
  const vanlige = løyper.filter((l) => l !== ALLE_POSTER).length
  const antall = vanlige === 1 ? '1 løype' : `${vanlige} løyper`
  if (vanlige === løyper.length) return `i ${antall}`
  return vanlige === 0 ? 'bare i Alle poster' : `i Alle poster og ${antall}`
}

// --- Hvite felt --------------------------------------------------------------

/** De fire hjørnene i rektangelet med `a` og `b` som motstående hjørner. */
export function rektangel(a: Punkt, b: Punkt): Punkt[] {
  return [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]
}

/** Areal med fortegn: positivt mot klokka når y peker opp. */
function areal(ring: Punkt[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

const lik = (a: Punkt, b: Punkt) => a.x === b.x && a.y === b.y

/**
 * Et hvitt felt som dekker alt i `ytre` unntatt området `indre`.
 *
 * Purple Pen kjenner bare flater med én ring, så hullet lages som et
 * nøkkelhull: ringen går rundt området, over en bro til ytterkanten, rundt
 * den motsatt vei, og tilbake over samme bro. Broen har ingen bredde, og
 * fordi de to ringene går hver sin vei, fylles bare det som ligger mellom dem
 * — i Purple Pen, i PDF-en og her.
 */
export function hvittUtenfor(indre: Punkt[], ytre: Boks): Punkt[] {
  const rå =
    indre.length > 1 &&
    indre[0]!.x === indre[indre.length - 1]!.x &&
    indre[0]!.y === indre[indre.length - 1]!.y
      ? indre.slice(0, -1)
      : indre
  const ring = areal(rå) > 0 ? rå : [...rå].reverse()
  const start = ring[0]!
  const hjørner = [
    { x: ytre.minX, y: ytre.minY },
    { x: ytre.maxX, y: ytre.minY },
    { x: ytre.maxX, y: ytre.maxY },
    { x: ytre.minX, y: ytre.maxY },
  ]
  // Med klokka, motsatt av ringen inni; broen går til nærmeste hjørne.
  const medKlokka = [hjørner[0]!, hjørner[3]!, hjørner[2]!, hjørner[1]!]
  let nærmest = 0
  medKlokka.forEach((h, i) => {
    const n = medKlokka[nærmest]!
    if (Math.hypot(h.x - start.x, h.y - start.y) < Math.hypot(n.x - start.x, n.y - start.y)) {
      nærmest = i
    }
  })
  const rundt = [...medKlokka.slice(nærmest), ...medKlokka.slice(0, nærmest)]
  return [...ring, start, ...rundt, rundt[0]!]
}

/**
 * Ringene i et hvitt felt: én for en vanlig flate, eller ytterkanten og
 * hullet når feltet er laget med `hvittUtenfor`. Ytterkanten kommer først.
 */
export function hvitfeltRinger(punkter: Punkt[]): Punkt[][] {
  const delt = nøkkelhull(punkter)
  if (!delt) return [punkter]
  return [delt.ytre, delt.indre]
}

/**
 * Et hvitt felt slik nordlinjene trenger det: flata, og kanten mot kartet —
 * hullet i et nøkkelhull (kartutsnittet), eller feltets egen kant.
 */
export function nordlinjefelt(punkter: Punkt[]): Nordlinjefelt {
  const delt = nøkkelhull(punkter)
  return delt
    ? { ringer: [delt.ytre, delt.indre], kanter: [delt.indre], utenfor: true }
    : { ringer: [punkter], kanter: [punkter] }
}

/** Hullet og ytterkanten i et nøkkelhull, eller `null` for en vanlig flate. */
export function nøkkelhull(punkter: Punkt[]): { indre: Punkt[]; ytre: Punkt[] } | null {
  const første = punkter[0]
  if (!første) return null
  const k = punkter.findIndex((p, i) => i > 0 && lik(p, første))
  if (k < 3) return null
  const resten = punkter.slice(k + 1)
  if (resten.length < 4 || !lik(resten[0]!, resten.at(-1)!)) return null
  const a = punkter.slice(0, k)
  const b = resten.slice(0, -1)
  return Math.abs(areal(a)) < Math.abs(areal(b)) ? { indre: a, ytre: b } : { indre: b, ytre: a }
}

/** Ytterkanten av punktene. */
export function boks(punkter: Punkt[]): Boks {
  return {
    minX: Math.min(...punkter.map((p) => p.x)),
    minY: Math.min(...punkter.map((p) => p.y)),
    maxX: Math.max(...punkter.map((p) => p.x)),
    maxY: Math.max(...punkter.map((p) => p.y)),
  }
}

/**
 * Flytter hullet i et nøkkelhull og lar ytterkanten stå. Et vanlig hvitt
 * felt flyttes som det er.
 */
export function flyttHvittFelt(punkter: Punkt[], dx: number, dy: number): Punkt[] {
  const delt = nøkkelhull(punkter)
  if (!delt) return punkter.map((p) => ({ x: p.x + dx, y: p.y + dy }))
  return hvittUtenfor(
    delt.indre.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    boks(delt.ytre),
  )
}

/**
 * Det et layoutobjekt dekker på arket, slik rammevalget ser det. Et nøkkelhull
 * er hullet (ytterkanten dekker gjerne hele kartet), og postbeskrivelsen er
 * hele arket når størrelsen i ruter er kjent — ellers bare hjørnet.
 */
export function layoutboks(
  o: Pick<Kartobjekt, 'art' | 'punkter' | 'kolonner'>,
  beskrivelse?: (kolonner: number) => { kolonner: number; rader: number } | undefined,
): Boks | null {
  if (o.punkter.length === 0) return null
  if (o.art === 'whiteout') {
    const hull = nøkkelhull(o.punkter)
    return boks(hull ? hull.indre : o.punkter)
  }
  if (o.art === 'beskrivelse') {
    const [a, b] = o.punkter
    const ark = beskrivelse?.(o.kolonner ?? 1)
    if (!a || !b || !ark) return boks(o.punkter.slice(0, 1))
    const rute = Math.hypot(b.x - a.x, b.y - a.y)
    return { minX: a.x, maxX: a.x + rute * ark.kolonner, maxY: a.y, minY: a.y - rute * ark.rader }
  }
  return boks(o.punkter)
}

/**
 * Id-ene til objektene som ligger helt inni rammen med `a` og `b` som
 * motstående hjørner, i den rekkefølgen de står.
 */
export function objekterIRamme(
  objekter: readonly Pick<Kartobjekt, 'id' | 'art' | 'punkter' | 'kolonner'>[],
  a: Punkt,
  b: Punkt,
  beskrivelse?: (kolonner: number) => { kolonner: number; rader: number } | undefined,
): string[] {
  const r = boks([a, b])
  return objekter
    .filter((o) => {
      const k = layoutboks(o, beskrivelse)
      return k !== null && k.minX >= r.minX && k.maxX <= r.maxX && k.minY >= r.minY && k.maxY <= r.maxY
    })
    .map((o) => o.id)
}

/**
 * Laget et layoutobjekt tegnes i på arket. Trykket legges ut farge for farge
 * (se `tegnLøype`): hvite felt nederst, så lilla, innfelte kart, fylte flater, egne farger,
 * SVG-bilder, svart og bilder, og postbeskrivelsen øverst. Hvilket lag som ligger over
 * hvilket, er derfor gitt av fargen. Bare innenfor ett lag bestemmer
 * rekkefølgen objektene står i, hva som ligger foran.
 */
export interface Tegnelag {
  nøkkel: string
  navn: string
  /** Høyere ligger over. */
  rang: number
}

export function tegnelag(o: Pick<Kartobjekt, 'art' | 'farge' | 'bilde' | 'innfelt'>): Tegnelag {
  // Et innfelt kart dekker kartet og løypa, og ligger under resten av layouten.
  if (o.innfelt) return { nøkkel: 'innfelt', navn: 'Innfelte kart', rang: 22 }
  if (o.art === 'beskrivelse') return { nøkkel: 'beskrivelse', navn: 'Postbeskrivelse', rang: 60 }
  if (o.art === 'filterområde') return { nøkkel: 'kartinnhold', navn: 'Kartinnhold i områder', rang: -10 }
  if (o.art === 'whiteout' || o.art === 'korridor') return { nøkkel: 'hvitt', navn: 'Hvite felt', rang: 0 }
  if (o.art === 'bilde') {
    return o.bilde?.format === 'svg'
      ? { nøkkel: 'svg', navn: 'Vektorbilder (SVG)', rang: 40 }
      : { nøkkel: 'svart', navn: 'Svart og bilder', rang: 50 }
  }
  if (o.art === 'flate') return { nøkkel: 'flate', navn: 'Fylte flater', rang: 25 }
  if (o.farge === 'black') return { nøkkel: 'svart', navn: 'Svart og bilder', rang: 50 }
  if (o.farge === 'lower-purple') return { nøkkel: 'nedre-lilla', navn: 'Nedre lilla', rang: 10 }
  if (!o.farge || o.farge === 'purple' || !lesCmyk(o.farge)) return { nøkkel: 'lilla', navn: 'Lilla', rang: 20 }
  const kjent = LAYOUTFARGER.find((f) => f.farge === o.farge)?.navn
  return { nøkkel: `egen:${o.farge}`, navn: kjent ?? `Egen farge (${o.farge})`, rang: 30 }
}

/**
 * Objektene gruppert i lagene de tegnes i, det øverste laget først og det
 * som ligger øverst i laget først — slik de ligger på arket, sett ovenfra.
 * Lag med samme rang (egne farger) står i den rekkefølgen trykket gir dem:
 * etter hvor de først dukker opp.
 */
export function tegnerekkefølge<T extends Pick<Kartobjekt, 'art' | 'farge' | 'bilde' | 'innfelt'>>(
  objekter: readonly T[],
): { lag: Tegnelag; objekter: T[] }[] {
  const grupper = new Map<string, { lag: Tegnelag; objekter: T[]; først: number }>()
  objekter.forEach((o, i) => {
    const lag = tegnelag(o)
    const g = grupper.get(lag.nøkkel)
    if (g) g.objekter.push(o)
    else grupper.set(lag.nøkkel, { lag, objekter: [o], først: i })
  })
  return [...grupper.values()]
    .sort((a, b) => b.lag.rang - a.lag.rang || b.først - a.først)
    .map(({ lag, objekter }) => ({ lag, objekter: [...objekter].reverse() }))
}

/**
 * Flytter et objekt ett hakk fram (over) eller bak (under) i laget sitt.
 * Naboen er det nærmeste objektet i samme lag blant `synlige` (dem som står
 * på arket som vises); objekter på andre ark blir stående der de er. Gir
 * `null` når objektet alt er øverst eller nederst.
 */
export function flyttILaget<T extends Pick<Kartobjekt, 'id' | 'art' | 'farge' | 'bilde'>>(
  alle: readonly T[],
  synlige: ReadonlySet<string>,
  id: string,
  retning: 'fram' | 'bak',
): T[] | null {
  const fra = alle.findIndex((o) => o.id === id)
  if (fra < 0) return null
  const lag = tegnelag(alle[fra]!).nøkkel
  const steg = retning === 'fram' ? 1 : -1
  let til = fra + steg
  while (til >= 0 && til < alle.length) {
    const o = alle[til]!
    if (synlige.has(o.id) && tegnelag(o).nøkkel === lag) break
    til += steg
  }
  if (til < 0 || til >= alle.length) return null
  const ut = [...alle]
  const [flyttet] = ut.splice(fra, 1)
  // Lå naboen foran, har den rykket ett hakk ned når objektet er tatt ut, og
  // `til` er plassen rett etter den. Lå den bak, er `til` plassen rett før.
  ut.splice(til, 0, flyttet!)
  return ut
}

/**
 * Hjørnene og kantene i et rektangel som kan dras: n, s, ø og v er kantene,
 * og hjørnene er to av dem satt sammen. Nord er størst y, som i kartet.
 */
export type Kropphåndtak = 'n' | 's' | 'ø' | 'v' | 'nv' | 'nø' | 'sv' | 'sø'

export const KROPPHÅNDTAK: Kropphåndtak[] = ['nv', 'n', 'nø', 'ø', 'sø', 's', 'sv', 'v']

/** Der knotten for et hjørne eller en kant står. */
export function kropphåndtakPunkt(b: Boks, h: Kropphåndtak): Punkt {
  const midtX = (b.minX + b.maxX) / 2
  const midtY = (b.minY + b.maxY) / 2
  return {
    x: h.includes('v') ? b.minX : h.includes('ø') ? b.maxX : midtX,
    y: h.includes('n') ? b.maxY : h.includes('s') ? b.minY : midtY,
  }
}

/**
 * Rektangelet med ett hjørne eller én kant dratt til `p`.
 *
 * En kant flytter bare sin egen akse. Dras den forbi kanten på motsatt side,
 * stopper den `minst` fra den, framfor å vrenge rektangelet.
 */
export function justerKropp(b: Boks, h: Kropphåndtak, p: Punkt, minst = 0): Boks {
  const ut = { ...b }
  if (h.includes('v')) ut.minX = Math.min(p.x, b.maxX - minst)
  if (h.includes('ø')) ut.maxX = Math.max(p.x, b.minX + minst)
  if (h.includes('s')) ut.minY = Math.min(p.y, b.maxY - minst)
  if (h.includes('n')) ut.maxY = Math.max(p.y, b.minY + minst)
  return ut
}

// --- Bilder ------------------------------------------------------------------

/**
 * Hjørnet i et bilde som dras, med størrelsesforholdet holdt fast: det
 * motstående hjørnet står, og bildet blir så stort som pekeren rekker i den
 * retningen den er lengst unna. Uten fast forhold går hjørnet dit pekeren er.
 */
export function bildehjørne(fast: Punkt, gammelt: Punkt, peker: Punkt): Punkt {
  const bredde = Math.abs(gammelt.x - fast.x)
  const høyde = Math.abs(gammelt.y - fast.y)
  if (bredde === 0 || høyde === 0) return peker
  const forhold = høyde / bredde
  const dx = peker.x - fast.x
  const dy = peker.y - fast.y
  const b = Math.max(Math.abs(dx), Math.abs(dy) / forhold)
  // Et hjørne som dras over til den andre sida, speiler bildet ikke: retningen
  // følger pekeren, og står den rett på linja, beholdes den gamle.
  const retning = (d: number, før: number) => (d === 0 ? Math.sign(før) || 1 : Math.sign(d))
  return {
    x: fast.x + retning(dx, gammelt.x - fast.x) * b,
    y: fast.y + retning(dy, gammelt.y - fast.y) * b * forhold,
  }
}

// --- Punktene i flater og linjer --------------------------------------------

/** Om punktet står mer enn én gang — broen i et nøkkelhull. */
function dobbelt(punkter: Punkt[], p: Punkt): boolean {
  return punkter.filter((q) => lik(q, p)).length > 1
}

/**
 * Kantene et nytt punkt kan settes inn i, med midtpunktet der knotten står.
 * `etter` er indeksen det nye punktet kommer etter. En lukket flate har også
 * kanten fra siste punkt tilbake til det første. Broen i et nøkkelhull går
 * mellom to punkter som begge står to ganger; den har ingen bredde, og får
 * ingen knott.
 */
export function mellompunkter(
  punkter: Punkt[],
  lukket: boolean,
): { etter: number; punkt: Punkt }[] {
  const n = punkter.length
  if (n < 2) return []
  const ut: { etter: number; punkt: Punkt }[] = []
  const kanter = lukket && n >= 3 ? n : n - 1
  for (let i = 0; i < kanter; i++) {
    const a = punkter[i]!
    const b = punkter[(i + 1) % n]!
    if (lik(a, b)) continue
    if (dobbelt(punkter, a) && dobbelt(punkter, b)) continue
    ut.push({ etter: i, punkt: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } })
  }
  return ut
}

/** Punktene med `p` satt inn etter indeks `etter`. */
export function settInnPunkt(punkter: Punkt[], etter: number, p: Punkt): Punkt[] {
  return [...punkter.slice(0, etter + 1), p, ...punkter.slice(etter + 1)]
}

/** Naboene til punkt `i`: forrige og neste, rundt for en lukket flate. */
export function naboer(punkter: Punkt[], i: number, lukket: boolean): Punkt[] {
  const n = punkter.length
  const ut: Punkt[] = []
  if (i > 0) ut.push(punkter[i - 1]!)
  else if (lukket) ut.push(punkter[n - 1]!)
  if (i < n - 1) ut.push(punkter[i + 1]!)
  else if (lukket) ut.push(punkter[0]!)
  return ut
}

/**
 * Punktene uten punkt `i`, eller `null` når det ikke går: en flate trenger
 * tre punkter og en linje to, og broen i et nøkkelhull kan ikke tas bort.
 */
export function fjernPunkt(punkter: Punkt[], i: number, lukket: boolean): Punkt[] | null {
  const p = punkter[i]
  if (!p || dobbelt(punkter, p)) return null
  const ut = punkter.filter((_, j) => j !== i)
  if (nøkkelhull(punkter)) {
    const delt = nøkkelhull(ut)
    return delt && delt.indre.length >= 3 && delt.ytre.length >= 3 ? ut : null
  }
  return ut.length >= (lukket ? 3 : 2) ? ut : null
}

/** Indeksen til punktet nærmest `p` innenfor `maksAvstand`, eller `null`. */
export function nærmestePunkt(
  punkter: readonly Punkt[],
  p: Punkt,
  maksAvstand: number,
): number | null {
  let best = maksAvstand
  let indeks: number | null = null
  for (let i = 0; i < punkter.length; i++) {
    const q = punkter[i]!
    const d = Math.hypot(q.x - p.x, q.y - p.y)
    if (d <= best) {
      best = d
      indeks = i
    }
  }
  return indeks
}

/**
 * Kanten nærmest `p` på en polylinje eller lukket flate: gir indeksen `etter`
 * (til `settInnPunkt`), det projiserte punktet på kanten og avstanden dit.
 */
export function nærmesteKant(
  punkter: readonly Punkt[],
  p: Punkt,
  lukket: boolean,
): { etter: number; punkt: Punkt; avstand: number } | null {
  const n = punkter.length
  if (n < 2) return null
  const antall = lukket ? n : n - 1
  let best: { etter: number; punkt: Punkt; avstand: number } | null = null
  for (let i = 0; i < antall; i++) {
    const a = punkter[i]!
    const b = punkter[(i + 1) % n]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
    const punkt = { x: a.x + dx * t, y: a.y + dy * t }
    const avstand = Math.hypot(p.x - punkt.x, p.y - punkt.y)
    if (!best || avstand < best.avstand) best = { etter: i, punkt, avstand }
  }
  return best
}

/**
 * Forlenger en åpen polylinje fra starten eller slutten med `nye` punkter
 * (i rekkefølgen de ble tegnet ut fra endepunktet).
 */
export function forlengPunkter(
  punkter: readonly Punkt[],
  ende: 'start' | 'slutt',
  nye: readonly Punkt[],
): Punkt[] {
  if (nye.length === 0) return [...punkter]
  return ende === 'slutt' ? [...punkter, ...nye] : [...[...nye].reverse(), ...punkter]
}

/** Forlenger korridorbredder i takt med `forlengPunkter`. */
export function forlengBredder(
  bredder: readonly number[],
  ende: 'start' | 'slutt',
  antall: number,
  bredde: number,
): number[] {
  if (antall <= 0) return [...bredder]
  const tillegg = Array.from({ length: antall }, () => bredde)
  return ende === 'slutt' ? [...bredder, ...tillegg] : [...tillegg, ...bredder]
}

/**
 * Deler en åpen polylinje i to ved et indre punkt (`0 < indeks < length - 1`).
 * Begge halvdelene får delingspunktet slik at det ikke blir noe gap.
 */
export function delPunkter(punkter: readonly Punkt[], indeks: number): [Punkt[], Punkt[]] | null {
  if (indeks <= 0 || indeks >= punkter.length - 1) return null
  return [punkter.slice(0, indeks + 1), punkter.slice(indeks)]
}

/** Deler korridorbredder i takt med `delPunkter`. */
export function delBredder(bredder: readonly number[], indeks: number): [number[], number[]] | null {
  if (indeks <= 0 || indeks >= bredder.length - 1) return null
  return [bredder.slice(0, indeks + 1), bredder.slice(indeks)]
}

// --- Avrundede hjørner, ellipser og dobbeltlinjer ----------------------------

/**
 * Omrisset av et rektangel, eventuelt med avrundede hjørner, som en lukket
 * punktliste (siste punkt = første).
 */
export function avrundetRektangel(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  steg = 6,
): Punkt[] {
  const b = x1 - x0
  const h = y1 - y0
  const r = Math.max(0, Math.min(radius, b / 2, h / 2))
  if (r <= 1e-6) {
    return [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
      { x: x0, y: y0 },
    ]
  }
  const hjørner: [number, number, number, number][] = [
    [x1 - r, y0 + r, -Math.PI / 2, 0],
    [x1 - r, y1 - r, 0, Math.PI / 2],
    [x0 + r, y1 - r, Math.PI / 2, Math.PI],
    [x0 + r, y0 + r, Math.PI, (3 * Math.PI) / 2],
  ]
  const ut: Punkt[] = []
  for (const [cx, cy, fra, til] of hjørner) {
    for (let i = 0; i <= steg; i++) {
      const v = fra + ((til - fra) * i) / steg
      ut.push({ x: cx + r * Math.cos(v), y: cy + r * Math.sin(v) })
    }
  }
  ut.push(ut[0]!)
  return ut
}

/** Lukket punktliste for en ellipse. */
export function ellipsePunkter(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  steg = 64,
): Punkt[] {
  const ut: Punkt[] = []
  for (let i = 0; i <= steg; i++) {
    const v = (i / steg) * 2 * Math.PI
    ut.push({ x: cx + rx * Math.cos(v), y: cy + ry * Math.sin(v) })
  }
  return ut
}

/**
 * Forskyver en polylinje parallelt til side med `d` (positivt til venstre for
 * fartsretningen). Brukes til dobbeltlinjer i layouten. Skarpe hjørner
 * begrenses så spissen ikke skyter langt ut.
 */
export function parallellLinje(punkter: Punkt[], d: number, lukket = false): Punkt[] {
  const n = punkter.length
  if (n < 2) return punkter
  const ren = lukket && n > 2 && lik(punkter[0]!, punkter[n - 1]!) ? punkter.slice(0, -1) : punkter
  const m = ren.length
  if (m < 2) return punkter

  const normal = (a: Punkt, b: Punkt): Punkt | null => {
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l < 1e-9) return null
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }
  }

  const ut: Punkt[] = []
  for (let i = 0; i < m; i++) {
    const forrige = i > 0 ? ren[i - 1]! : lukket ? ren[m - 1]! : null
    const nå = ren[i]!
    const neste = i < m - 1 ? ren[i + 1]! : lukket ? ren[0]! : null
    const n1 = forrige ? normal(forrige, nå) : null
    const n2 = neste ? normal(nå, neste) : null
    if (n1 && n2) {
      const bx = n1.x + n2.x
      const by = n1.y + n2.y
      const bl = Math.hypot(bx, by)
      if (bl < 1e-6) {
        ut.push({ x: nå.x + n1.x * d, y: nå.y + n1.y * d })
      } else {
        const ux = bx / bl
        const uy = by / bl
        const dot = ux * n1.x + uy * n1.y
        const skala = Math.min(2.5, 1 / Math.max(0.25, dot))
        ut.push({ x: nå.x + ux * d * skala, y: nå.y + uy * d * skala })
      }
    } else {
      const nv = n1 ?? n2 ?? { x: 0, y: 0 }
      ut.push({ x: nå.x + nv.x * d, y: nå.y + nv.y * d })
    }
  }
  if (lukket && ut.length > 0) ut.push(ut[0]!)
  return ut
}

// --- Tekstplassholdere (Purple Pen SpecialText) ------------------------------

/**
 * Skriftstørrelsen for en tekst med oppgitt høyde, krympet når linjene ellers
 * ville gått et godt stykke ut av boksen. Gjelder bare kartopplysningene
 * (`$(MapBlock)`, `$(MapCredits)`), der antallet linjer avhenger av hva som er
 * fylt inn — som linjene om hvem som har laget kartet. Annen tekst står med
 * høyden den har fått, også i tett tegnede bokser fra Purple Pen.
 */
export function tekstIBoksen(
  størrelse: number,
  boksHøyde: number,
  antallLinjer: number,
  kilde: string,
): number {
  if (!/\$\(Map(Block|Credits)\)/.test(kilde)) return størrelse
  if (antallLinjer <= 1 || boksHøyde <= 0) return størrelse
  if (antallLinjer * størrelse * 1.2 <= boksHøyde + størrelse * 0.6) return størrelse
  return boksHøyde / (antallLinjer * 1.2)
}

/** Løperen et kart er til (`lib/loperliste.ts`), til plassholderne i tekst. */
export type Kartløper = Pick<Listeløper, 'navn' | 'startnr' | 'lag' | 'etappe'>

/** Teksten «Navn på arket …» setter ut: nummeret og navnet på løperen. */
export const LØPERTEKST = '$(BibNumber) $(Runner)'

/** Om noe på arket skriver hvem kartet er til. */
export function harLøpertekst(objekter: readonly { tekst?: string }[] | undefined): boolean {
  return Boolean(objekter?.some((o) => /\$\((Runner|BibNumber|TeamName)\)/.test(o.tekst ?? '')))
}

/**
 * Løperen kartet i løypeleggeren viser i teksten, så den kan settes på plass:
 * den første i lista som har varianten som vises, ellers en oppdiktet. Et kart
 * med alle gaflingene er ikke til noen, og har ikke noe navn.
 */
export function eksempelløper(
  løpere: readonly Listeløper[] | undefined,
  variant: string | null | undefined,
): Kartløper | null {
  if (!variant) return null
  return (
    løpere?.find((l) => l.gafling === variant) ??
    løpere?.[0] ?? { startnr: '12', navn: 'Navn Navnesen', lag: 'Lag 1', etappe: 1 }
  )
}

/**
 * Teksten slik kartet i appen viser den. Er den tom fordi kartet ikke er til
 * noen løper, står plassholderen der i stedet, `svak`: den kommer ikke på
 * arket, men teksten skal fortsatt kunne velges og flyttes.
 */
export function tekstIKartet(
  tekst: string,
  tekstmakro: ((tekst: string) => string) | undefined,
): { tekst: string; svak: boolean } {
  const vist = tekstmakro ? tekstmakro(tekst) : tekst
  return vist.trim() === '' && harLøpertekst([{ tekst }]) ? { tekst, svak: true } : { tekst: vist, svak: false }
}

export const TEKSTMAKROER: { makro: string; navn: string }[] = [
  { makro: '$(CourseName)', navn: 'Løypenavn' },
  { makro: '$(Variation)', navn: 'Variant (f.eks. AB)' },
  { makro: '$(Runner)', navn: 'Løper (fra løperlista)' },
  { makro: '$(BibNumber)', navn: 'Startnummer (fra løperlista)' },
  { makro: '$(TeamName)', navn: 'Lag (fra løperlista)' },
  { makro: '$(RelayLeg)', navn: 'Etappe (fra løperlista)' },
  { makro: '$(CoursePart)', navn: 'Del (f.eks. Del 1 av 2)' },
  { makro: '$(CourseLength)', navn: 'Lengde (km)' },
  { makro: '$(CutLength)', navn: 'Lengde med blå kutting (km)' },
  { makro: '$(CourseClimb)', navn: 'Stigning (m)' },
  { makro: '$(PrintScale)', navn: 'Målestokk' },
  { makro: '$(ClassList)', navn: 'Klasser' },
  { makro: '$(EventTitle)', navn: 'Arrangement' },
  { makro: '$(EventDate)', navn: 'Dato' },
  { makro: '$(MapInfo)', navn: 'Kartopplysninger (alt på én linje)' },
  { makro: '$(MapBlock)', navn: 'Kartopplysninger og målestokk (flere linjer)' },
  { makro: '$(MapScale)', navn: 'Målestokk og ekvidistanse' },
  { makro: '$(MapFooter)', navn: 'Kartopplysninger til en smal linje' },
  { makro: '$(MapName)', navn: 'Kartnavn' },
  { makro: '$(MapPublished)', navn: 'Utgitt år' },
  { makro: '$(MapRevised)', navn: 'Revidert år' },
  { makro: '$(MapContourInterval)', navn: 'Ekvidistanse' },
  { makro: '$(MapOwner)', navn: 'Karteier' },
  { makro: '$(MapApproved)', navn: 'Godkjent av kretsen (med år)' },
  { makro: '$(MapApprovedYear)', navn: 'Godkjent år' },
  { makro: '$(MapCredits)', navn: 'Konstruksjon, synfaring, rentegning og revisjon' },
]

/**
 * En plassholder i en tekst: `$(Navn)`, eller `$(Navn:valg)` for de som tar
 * et valg (`$(CutLength:Grønn)`). Navnet er gruppe 1, valget gruppe 2.
 */
export const MAKRO = /\$\((\w+)(?::([^()]*))?\)/g

/**
 * Erstatter Purple Pens plassholdere i tekst: `$(CourseName)`, `$(PrintScale)`
 * osv. Ukjente plassholdere blir stående, så det synes om noe er skrevet feil.
 */
const MÅNEDER = [
  'januar', 'februar', 'mars', 'april', 'mai', 'juni',
  'juli', 'august', 'september', 'oktober', 'november', 'desember',
]

/** `2026-12-12` som «12. desember 2026». Tom tekst uten gyldig dato. */
export function datoTekst(dato: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dato ?? '')
  if (!m) return ''
  const måned = MÅNEDER[Number(m[2]) - 1]
  const dag = Number(m[3])
  if (!måned || dag < 1 || dag > 31) return ''
  return `${dag}. ${måned} ${m[1]}`
}

export function erstattTekstmakroer(
  tekst: string,
  kontekst: {
    event: EventData
    løype: Course | null
    utskriftsmålestokk: number
    del?: Delvalg | null
    antallDeler?: number
    variant?: string | null
    /** Opplysningene om bakgrunnskartet, se lib/kartinfo.ts. */
    kartinfo?: Kartinfo | null
    /** Løpsdatoen som `ÅÅÅÅ-MM-DD` (`StoredEvent.eventDate`). */
    løpsdato?: string | null
    /** Et kart uten løyper: løypenavnet blir tomt, ikke «Alle poster». */
    utenLøype?: boolean
    /** Løperen kartet er til, når det skrives ut ett til hver i løperlista. */
    løper?: Kartløper | null
  },
): string {
  const { event, løype, utskriftsmålestokk, del, antallDeler, variant, kartinfo, løpsdato } = kontekst
  // Et drag i en intervalløype som skrives ut for seg, har sin egen lengde.
  const delen =
    løype && typeof del === 'number' && antallDeler && antallDeler > 1
      ? løypedeler(event, løype)[del]
      : undefined
  // Noen av dragene på samme ark: «Drag 1–2 av 4», og lengden på dem til sammen.
  const drag = løype ? valgteDrag(event, løype, del) : null
  const delTekst = drag
    ? `${dragnavn(drag.map((d) => d.del))} av ${drag[0]!.antall}`
    : typeof del === 'number' && antallDeler && antallDeler > 1
      ? `${delen?.drag ? 'Drag' : 'Del'} ${del + 1} av ${antallDeler}`
      : ''
  const lengdeM = drag
    ? drag.reduce((sum, d) => sum + d.lengdeM, 0)
    : delen?.drag
      ? delen.lengdeM
      : (løype?.lengthM ?? 0)
  const km = (m: number) => (m / 1000).toFixed(1).replace('.', ',')
  const verdier: Record<string, string> = {
    EventTitle: event.title,
    EventDate: datoTekst(løpsdato),
    CourseName: løype?.name ?? (kontekst.utenLøype ? '' : 'Alle poster'),
    Variation: variant ?? '',
    Runner: kontekst.løper?.navn ?? '',
    BibNumber: kontekst.løper?.startnr ?? '',
    TeamName: kontekst.løper?.lag ?? '',
    // Purple Pens navn: laget er nummeret det har, og etappen nummeret på den.
    RelayTeam: kontekst.løper?.etappe ? (kontekst.løper.startnr ?? '') : '',
    RelayLeg: kontekst.løper?.etappe ? String(kontekst.løper.etappe) : '',
    CoursePart: delTekst,
    PrintScale: målestokkTekst(utskriftsmålestokk),
    CourseLength: løype ? km(lengdeM) : '',
    CourseClimb: løype?.climbM ? String(Math.round(løype.climbM)) : '',
    ClassList: løype?.klasser?.join(', ') ?? løype?.undertittel ?? '',
    ...kartinfoMakroer(kartinfo),
    MapBlock: kartinfoBlokk(kartinfo, målestokkTekst(utskriftsmålestokk)),
    MapScale: kartmålLinje(kartinfo, målestokkTekst(utskriftsmålestokk)),
    MapFooter: kartinfoFot(kartinfo, målestokkTekst(utskriftsmålestokk)),
  }
  const erstattet = tekst.replace(MAKRO, (hele, navn: string, arg?: string) =>
    navn === 'CutLength' ? (løype ? kuttlengdeTekst(event, løype, arg) : '') : (verdier[navn] ?? hele),
  )
  // Uten startnummer skal ikke navnet begynne med mellomrommet etter det.
  const medLøper = /\$\((Runner|BibNumber|TeamName|RelayTeam|RelayLeg)\)/.test(tekst)
  return (
    (medLøper ? erstattet.replace(/^ +| +$/gm, '') : erstattet)
      // En plassholder uten innhold skal ikke etterlate et skilletegn: «Lang · »
      // blir «Lang» når løypa ikke har deler.
      .replace(/( · ){2,}/g, ' · ')
      .replace(/^( · )+|( · )+$/gm, '')
  )
}

// --- Måleverktøy (linjal) ----------------------------------------------------

const HIMMELRETNINGER = ['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV'] as const

/** Avstand i meter og himmelretning langs en målt linje i kartkoordinater (mm). */
export function målLinje(
  punkter: Punkt[],
  kartmålestokk: number,
): { totalM: number; sisteM: number; grader: number; retning: string } | null {
  if (punkter.length < 2) return null
  let totalMm = 0
  let sisteMm = 0
  for (let i = 1; i < punkter.length; i++) {
    const a = punkter[i - 1]!
    const b = punkter[i]!
    sisteMm = Math.hypot(b.x - a.x, b.y - a.y)
    totalMm += sisteMm
  }
  const fra = punkter[punkter.length - 2]!
  const til = punkter[punkter.length - 1]!
  // Kartnord er +y, øst er +x. Kompasskurs er 0° mot nord, med klokka.
  const rad = Math.atan2(til.x - fra.x, til.y - fra.y)
  const grader = ((Math.round((rad * 180) / Math.PI) % 360) + 360) % 360
  const retning = HIMMELRETNINGER[Math.round(grader / 45) % 8]!
  return {
    totalM: Math.round((totalMm * kartmålestokk) / 1000),
    sisteM: Math.round((sisteMm * kartmålestokk) / 1000),
    grader,
    retning,
  }
}

/**
 * Antall kolonner (1–3) en postbeskrivelse deles i når høyre kant dras til
 * `breddeMm` fra venstre hjørne, gitt rutestørrelsen og bredden på én kolonne
 * i ruter (8 for symboler, 12 for tekst, 17 for begge).
 */
export function beskrivelsesKolonnerFraBredde(
  breddeMm: number,
  rute: number,
  enKolonneRuter = 8,
): 1 | 2 | 3 {
  if (!(rute > 0) || !(enKolonneRuter > 0)) return 1
  if (breddeMm >= (2.45 * enKolonneRuter + 0.75) * rute) return 3
  if (breddeMm >= (1.45 * enKolonneRuter + 0.25) * rute) return 2
  return 1
}

/**
 * Layout som hører til kartet framfor arket: vanlige hvite felt (ikke
 * nøkkelhull) som står i bestemte løyper — denne blant dem — og dekker noe i
 * terrenget, som en del av kartet utenfor konkurranseområdet som flere løyper
 * deler. De blir liggende på kartet når arket flyttes eller får en annen
 * målestokk. Et hvitt felt med tekst, bilde, postbeskrivelse eller annen
 * layout inni er bakgrunnen for den, og står på arket som resten — rammer,
 * tekst, nøkkelhull og hvite felt som står i alle løyper (uten `løyper`),
 * som en hvit marg.
 *
 * På et dreid kart (`dreid`) følger også hvite felt man har tegnet selv
 * (de som slipper nordlinjene gjennom) kartet, selv om de står i alle
 * løyper: de dekker terreng, og må dreies med det de dekker. Arkmalenes
 * hvite felt har ikke nordlinjene, og står rett på arket.
 */
export function kartfaste<
  T extends { id: string; art: KartobjektArt; punkter: Punkt[]; løyper?: string[]; nordlinjer?: boolean },
>(objekter: T[], løypeId: string | null, valg: { dreid?: boolean } = {}): Set<string> {
  const ut = new Set<string>()
  // En korridor følger terrenget, i alle løypene den står i.
  // Det samme gjelder et område med eget kartinnhold.
  for (const o of objekter) if (o.art === 'korridor' || o.art === 'filterområde') ut.add(o.id)
  if (!løypeId && !valg.dreid) return ut
  const bokser = new Map(objekter.filter((o) => o.punkter.length > 0).map((o) => [o.id, boks(o.punkter)]))
  for (const o of objekter) {
    if (o.art !== 'whiteout') continue
    const iLøypa = løypeId !== null && Boolean(o.løyper?.includes(løypeId))
    if (!iLøypa && !(valg.dreid && o.nordlinjer)) continue
    if (nøkkelhull(o.punkter)) continue
    const b = bokser.get(o.id)
    if (!b) continue
    const bakgrunn = objekter.some((a) => {
      if (a.id === o.id || a.art === 'whiteout') return false
      const c = bokser.get(a.id)
      return Boolean(c && c.minX >= b.minX && c.maxX <= b.maxX && c.minY >= b.minY && c.maxY <= b.maxY)
    })
    if (!bakgrunn) ut.add(o.id)
  }
  return ut
}

/**
 * Layouten uten postbeskrivelsen, og uten hvite felt som bare er bakgrunnen
 * for den: de ville stått igjen som en tom boks over kartet. Et felt med noe
 * annet i seg også, som et tittelfelt, blir stående.
 */
export function utenPostbeskrivelse<T extends { id: string; art: KartobjektArt; punkter: Punkt[] }>(objekter: T[]): T[] {
  if (!objekter.some((o) => o.art === 'beskrivelse')) return objekter
  const inni = (a: Boks, b: Boks) => a.minX >= b.minX && a.maxX <= b.maxX && a.minY >= b.minY && a.maxY <= b.maxY
  return objekter.filter((o) => {
    if (o.art === 'beskrivelse') return false
    if (o.art !== 'whiteout' || o.punkter.length === 0 || nøkkelhull(o.punkter)) return true
    const felt = boks(o.punkter)
    const i = objekter.filter((a) => a.art !== 'whiteout' && a.punkter.length > 0 && inni(boks(a.punkter), felt))
    return i.length === 0 || i.some((a) => a.art !== 'beskrivelse')
  })
}

/** En hjelpelinje som viser hva et objekt er rettet inn etter, fra `a` til `b`. */
export interface Hjelpelinje {
  a: Punkt
  b: Punkt
}

/**
 * Snapping når layout dras: kantene og midten av boksen som flyttes, legges
 * på kantene eller midten av et annet objekt eller arket når de er nærmere
 * enn `terskel` (kartmillimeter). Hver akse for seg, den nærmeste vinner.
 * Gir forskyvningen som skal legges på, og en hjelpelinje for hver
 * innretning som da gjelder — fra det ene objektet til det andre.
 */
export function snappBoks(
  b: Boks,
  mål: readonly Boks[],
  terskel: number,
): { dx: number; dy: number; linjer: Hjelpelinje[] } {
  const xer = (k: Boks) => [k.minX, (k.minX + k.maxX) / 2, k.maxX]
  const yer = (k: Boks) => [k.minY, (k.minY + k.maxY) / 2, k.maxY]
  const nærmest = (egne: number[], andre: (k: Boks) => number[]): number => {
    let beste = 0
    // Litt over terskelen, så en avstand på terskelen selv også gjelder.
    let avstand = terskel + 1e-9
    for (const k of mål) {
      for (const t of andre(k)) {
        for (const e of egne) {
          const d = Math.abs(t - e)
          // Like nære: den første beholdes, så det ikke hopper.
          if (d < avstand) {
            beste = t - e
            avstand = d
          }
        }
      }
    }
    return beste
  }
  const dx = nærmest(xer(b), xer)
  const dy = nærmest(yer(b), yer)
  const f = { minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy }
  const likt = (p: number, q: number) => Math.abs(p - q) < 1e-6
  const linjer: Hjelpelinje[] = []
  for (const k of mål) {
    for (const x of xer(f)) {
      if (xer(k).some((t) => likt(t, x))) {
        linjer.push({ a: { x, y: Math.min(f.minY, k.minY) }, b: { x, y: Math.max(f.maxY, k.maxY) } })
      }
    }
    for (const y of yer(f)) {
      if (yer(k).some((t) => likt(t, y))) {
        linjer.push({ a: { x: Math.min(f.minX, k.minX), y }, b: { x: Math.max(f.maxX, k.maxX), y } })
      }
    }
  }
  return { dx, dy, linjer }
}
