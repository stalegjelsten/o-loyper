/**
 * Et symbol tegnet på nytt, som i symboleditoren i OCAD.
 *
 * Et OCAD-symbol er bygget av elementer: streker, flater, ringer og prikker,
 * tegnet rundt origo i symbolets eget rom. Et punktsymbol er elementene selv;
 * en linje kan ha symboler langs seg (hoved, sekundær, i hjørnene, i
 * endene), og en flate kan ha et mønster av dem. `Symboltegning` er nye
 * elementer for én eller flere av disse delene. De lagres i millimeter med y
 * oppover, som i fila, og gjøres om til OCAD-elementer (`tilOcad`) før kartet
 * tegnes, så tegneren ikke vet om det. Langs en linje er x framover langs
 * linja, så noe tegnet under x-aksen havner på høyre side av den.
 *
 * Tegningen er en del av symboljusteringen (`Symbolendring.tegning`), og
 * gjelder bare utskriften. Kartfila endres ikke.
 */
import type { OcadKoordinat } from '../kartsymboler'
import type { OcadElement, OcadSymbol } from './ocadTegner'

/** Delene av et symbol som har elementer. */
export type Symboldel = 'symbol' | 'hoved' | 'sekundær' | 'hjørne' | 'start' | 'slutt'

export const SYMBOLDELER: readonly Symboldel[] = ['symbol', 'hoved', 'sekundær', 'hjørne', 'start', 'slutt']

/** Feltet i OCAD-symbolet hver del står i. */
export const DELFELT = {
  symbol: 'elements',
  hoved: 'primSymElements',
  sekundær: 'secSymElements',
  hjørne: 'cornerSymElements',
  start: 'startSymElements',
  slutt: 'endSymElements',
} as const satisfies Record<Symboldel, keyof OcadSymbol>

/** Navnet på delen, slik redigereren viser det. */
export function delnavn(del: Symboldel, type: number): string {
  switch (del) {
    case 'symbol':
      return type === 3 ? 'Mønsteret' : 'Symbolet'
    case 'hoved':
      return 'Langs linja'
    case 'sekundær':
      return 'Midt i strekene'
    case 'hjørne':
      return 'I hjørnene'
    case 'start':
      return 'I starten'
    case 'slutt':
      return 'I slutten'
  }
}

/** 1 strek, 2 flate, 3 ring, 4 prikk — som `OcadElement.type`. */
export type Elementslag = 'strek' | 'flate' | 'ring' | 'prikk'

export const ELEMENTNAVN: Record<Elementslag, string> = {
  strek: 'Strek',
  flate: 'Flate',
  ring: 'Ring',
  prikk: 'Prikk',
}

/** Endene og hjørnene på en strek. */
export type Strekender = 'butte' | 'runde' | 'gjærede'

/** Første kontrollpunkt i en kurve. */
export const KONTROLL1 = 1
/** Andre kontrollpunkt i en kurve. */
export const KONTROLL2 = 2
/** Punktet begynner et hull i en flate. */
export const HULL = 4

/** Et punkt i millimeter, med flaggene over når det har noen. */
export type Tegnepunkt = [number, number] | [number, number, number]

export interface Symbolelement {
  slag: Elementslag
  /** Fargenummeret i kartets fargetabell. */
  farge: number
  /** Strekbredden på en strek eller en ring, i millimeter. */
  strek?: number
  /** Ytterdiameteren på en ring eller en prikk, i millimeter. */
  diameter?: number
  /** Endene på en strek. */
  ender?: Strekender
  /** Punktene; en ring og en prikk har bare midten. */
  punkter: Tegnepunkt[]
}

/** Nye elementer per del av symbolet. */
export type Symboltegning = Partial<Record<Symboldel, Symbolelement[]>>

// --- Fra og til OCAD -------------------------------------------------------------

const SLAG: Record<number, Elementslag> = { 1: 'strek', 2: 'flate', 3: 'ring', 4: 'prikk' }
const TYPE: Record<Elementslag, number> = { strek: 1, flate: 2, ring: 3, prikk: 4 }

const mm = (v: number) => Math.round(v) / 100
const hundredeler = (v: number) => Math.round(v * 100)

/** Elementene i fila slik redigereren tar dem. Elementer av ukjent slag hoppes over. */
export function fraOcad(elementer: readonly OcadElement[]): Symbolelement[] {
  const ut: Symbolelement[] = []
  for (const e of elementer) {
    const slag = SLAG[e.type]
    if (!slag) continue
    const punkter = e.coords.map((c): Tegnepunkt => {
      let f = 0
      if ((c.xFlags ?? 0) & 1) f |= KONTROLL1
      if ((c.xFlags ?? 0) & 2) f |= KONTROLL2
      if ((c.yFlags ?? 0) & 2) f |= HULL
      return f ? [mm(c[0]!), mm(c[1]!), f] : [mm(c[0]!), mm(c[1]!)]
    })
    const el: Symbolelement = { slag, farge: e.color, punkter }
    if (slag === 'strek' || slag === 'ring') el.strek = mm(e.lineWidth)
    if (slag === 'ring' || slag === 'prikk') el.diameter = mm(e.diameter)
    if (slag === 'strek') el.ender = e.flags === 1 ? 'runde' : e.flags === 4 ? 'gjærede' : 'butte'
    ut.push(el)
  }
  return ut
}

/** Elementene som OCAD-elementer, i hundredels millimeter. */
export function tilOcad(elementer: readonly Symbolelement[]): OcadElement[] {
  return elementer.map((e) => ({
    type: TYPE[e.slag],
    flags: e.slag === 'strek' ? (e.ender === 'runde' ? 1 : e.ender === 'gjærede' ? 4 : 0) : 0,
    color: e.farge,
    lineWidth: e.slag === 'strek' || e.slag === 'ring' ? hundredeler(e.strek ?? 0) : 0,
    diameter: e.slag === 'ring' || e.slag === 'prikk' ? hundredeler(e.diameter ?? 0) : 0,
    coords: e.punkter.map((p) => {
      const c = [hundredeler(p[0]), hundredeler(p[1])] as OcadKoordinat
      const f = p[2] ?? 0
      c.xFlags = (f & KONTROLL1 ? 1 : 0) | (f & KONTROLL2 ? 2 : 0)
      c.yFlags = f & HULL ? 2 : 0
      return c
    }),
  }))
}

/** Delene symbolet har, med elementene fra fila. */
export function symboldeler(s: OcadSymbol): Symboltegning {
  const ut: Symboltegning = {}
  if (s.type === 1) ut.symbol = fraOcad(s.elements ?? [])
  if (s.type === 3 && (s.structMode ?? 0) > 0) ut.symbol = fraOcad(s.elements ?? [])
  if (s.type === 2) {
    for (const del of SYMBOLDELER) {
      if (del === 'symbol') continue
      const el = (s[DELFELT[del]] as OcadElement[] | undefined) ?? []
      // Langs linja kan det tegnes symboler så lenge linja har en avstand å
      // sette dem med; de andre delene bare når fila har dem.
      if (el.length > 0 || (del === 'hoved' && (s.mainLength ?? 0) > 0)) ut[del] = fraOcad(el)
    }
  }
  return ut
}

/** Symbolet med de tegnede delene i stedet for filas. */
export function medTegning(s: OcadSymbol, tegning: Symboltegning | undefined): OcadSymbol {
  if (!tegning) return s
  let ny: OcadSymbol = s
  for (const del of SYMBOLDELER) {
    const el = tegning[del]
    if (!el) continue
    if (del === 'symbol' ? s.type !== 1 && s.type !== 3 : s.type !== 2) continue
    ny = { ...ny, [DELFELT[del]]: tilOcad(el) }
    // Et nytt symbol langs en linje som ikke hadde noen.
    if (del === 'hoved' && el.length > 0 && (s.nPrimSym ?? 0) < 1) ny.nPrimSym = 1
  }
  return ny
}

// --- Rens ------------------------------------------------------------------------

/** Tak, så en ødelagt eller fiendtlig justering ikke henger tegneren. */
const MAKS_ELEMENTER = 200
const MAKS_PUNKTER = 1000
const MAKS_MM = 100

const tall = (v: unknown, min: number, maks: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= maks ? Math.round(v * 1000) / 1000 : undefined

function rensElement(v: unknown): Symbolelement | undefined {
  if (!v || typeof v !== 'object') return undefined
  const x = v as Record<string, unknown>
  const slag = typeof x.slag === 'string' && x.slag in TYPE ? (x.slag as Elementslag) : undefined
  const farge = typeof x.farge === 'number' && Number.isInteger(x.farge) && x.farge >= 0 && x.farge < 1_000_000 ? x.farge : undefined
  if (!slag || farge === undefined || !Array.isArray(x.punkter) || x.punkter.length > MAKS_PUNKTER) return undefined
  const punkter: Tegnepunkt[] = []
  for (const p of x.punkter) {
    if (!Array.isArray(p)) return undefined
    const px = tall(p[0], -MAKS_MM, MAKS_MM)
    const py = tall(p[1], -MAKS_MM, MAKS_MM)
    if (px === undefined || py === undefined) return undefined
    const f = typeof p[2] === 'number' && Number.isInteger(p[2]) ? p[2] & (KONTROLL1 | KONTROLL2 | HULL) : 0
    punkter.push(f ? [px, py, f] : [px, py])
  }
  const min = slag === 'strek' ? 2 : slag === 'flate' ? 3 : 1
  if (punkter.length < min) return undefined
  const el: Symbolelement = { slag, farge, punkter }
  if (slag === 'strek' || slag === 'ring') el.strek = tall(x.strek, 0, 10) ?? 0
  if (slag === 'ring' || slag === 'prikk') el.diameter = tall(x.diameter, 0, 2 * MAKS_MM) ?? 0
  if (slag === 'strek') el.ender = x.ender === 'runde' || x.ender === 'gjærede' ? x.ender : 'butte'
  return el
}

/** Tegningen uten det som ikke kan tegnes, eller `undefined` når ingenting er igjen. */
export function rensTegning(v: unknown): Symboltegning | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const ut: Symboltegning = {}
  for (const del of SYMBOLDELER) {
    const liste = (v as Record<string, unknown>)[del]
    if (!Array.isArray(liste) || liste.length > MAKS_ELEMENTER) continue
    // En tom liste er gyldig: delen er tegnet tom.
    ut[del] = liste.map(rensElement).filter((e): e is Symbolelement => Boolean(e))
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

// --- Geometri for redigereren ------------------------------------------------------

/** Hvor langt fra origo elementene rekker, i millimeter. */
export function tegningsradius(elementer: readonly Symbolelement[]): number {
  let r = 0
  for (const e of elementer) {
    const tillegg = (e.diameter ?? 0) / 2 + (e.strek ?? 0) / 2
    for (const p of e.punkter) r = Math.max(r, Math.hypot(p[0], p[1]) + tillegg)
  }
  return r
}

/**
 * Banen til en strek eller en flate som SVG, med y oppover i millimeter
 * (redigereren speiler y). Kurvene står som kurver, og et hull begynner en
 * ny delbane.
 */
export function svgBane(punkter: readonly Tegnepunkt[], lukket: boolean): string {
  const deler: string[] = []
  for (let i = 0; i < punkter.length; i++) {
    const p = punkter[i]!
    const f = p[2] ?? 0
    if (i === 0 || f & HULL) {
      if (i > 0 && lukket) deler.push('Z')
      deler.push(`M${p[0]} ${p[1]}`)
      continue
    }
    const c2 = punkter[i + 1]
    const ende = punkter[i + 2]
    if (f & KONTROLL1 && c2 && ende) {
      deler.push(`C${p[0]} ${p[1]} ${c2[0]} ${c2[1]} ${ende[0]} ${ende[1]}`)
      i += 2
      continue
    }
    deler.push(`L${p[0]} ${p[1]}`)
  }
  if (lukket && punkter.length > 0) deler.push('Z')
  return deler.join(' ')
}

/** Avstanden fra et punkt til et linjestykke. */
export function avstandTilStykke(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Om et punkt ligger inne i en flate (partall-ulik, kontrollpunktene som hjørner). */
function innenfor(px: number, py: number, punkter: readonly Tegnepunkt[]): boolean {
  let inne = false
  let start = 0
  for (let i = 0; i <= punkter.length; i++) {
    const slutt = i === punkter.length || (i > start && ((punkter[i]![2] ?? 0) & HULL) !== 0)
    if (!slutt) continue
    for (let a = start, b = i - 1; a < i; b = a++) {
      const [ax, ay] = punkter[a]!
      const [bx, by] = punkter[b]!
      if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inne = !inne
    }
    start = i
  }
  return inne
}

/** Om et punkt treffer elementet, med `slingring` millimeter å gå på. */
export function treffer(e: Symbolelement, x: number, y: number, slingring: number): boolean {
  if (e.slag === 'ring' || e.slag === 'prikk') {
    const [cx, cy] = e.punkter[0] ?? [0, 0]
    const r = (e.diameter ?? 0) / 2
    const d = Math.hypot(x - cx, y - cy)
    return e.slag === 'prikk' ? d <= r + slingring : Math.abs(d - (r - (e.strek ?? 0) / 2)) <= (e.strek ?? 0) / 2 + slingring
  }
  if (e.slag === 'flate' && innenfor(x, y, e.punkter)) return true
  const bredde = e.slag === 'strek' ? (e.strek ?? 0) / 2 : 0
  for (let i = 1; i < e.punkter.length; i++) {
    const a = e.punkter[i - 1]!
    const b = e.punkter[i]!
    if (((b[2] ?? 0) & HULL) !== 0) continue
    if (avstandTilStykke(x, y, a[0], a[1], b[0], b[1]) <= bredde + slingring) return true
  }
  if (e.slag === 'flate' && e.punkter.length > 2) {
    const a = e.punkter[e.punkter.length - 1]!
    const b = e.punkter[0]!
    if (avstandTilStykke(x, y, a[0], a[1], b[0], b[1]) <= slingring) return true
  }
  return false
}

/** Elementet flyttet. */
export function flyttet(e: Symbolelement, dx: number, dy: number): Symbolelement {
  const r = (v: number) => Math.round(v * 1000) / 1000
  return { ...e, punkter: e.punkter.map((p) => [r(p[0] + dx), r(p[1] + dy), ...(p.length > 2 ? [p[2]!] : [])] as Tegnepunkt) }
}

/** Elementet speilet om aksen gjennom origo: `x` speiler venstre–høyre, `y` opp–ned. */
export function speilet(e: Symbolelement, akse: 'x' | 'y'): Symbolelement {
  return {
    ...e,
    punkter: e.punkter.map((p) => {
      const [x, y] = akse === 'x' ? [-p[0], p[1]] : [p[0], -p[1]]
      return (p.length > 2 ? [x + 0, y + 0, p[2]!] : [x + 0, y + 0]) as Tegnepunkt
    }),
  }
}
