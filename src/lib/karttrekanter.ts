/**
 * Kartet som trekanter, til å tegnes rett på skjermkortet (karttegnelag.ts).
 *
 * Grunnlaget er den samme tegnelista som utskriften: et lag per farge, med
 * streker, flater og klipp i kartmillimeter. Alt i et orienteringskart har en
 * fast størrelse på papiret, så formene er de samme uansett hvor mye man
 * zoomer. Derfor regnes de ut én gang, når kartet leses, og siden er det bare
 * plasseringen som endres. MapLibre deler i stedet kartet i ruter og lager dem
 * på nytt for hvert zoomnivå, og det er det som får en svak maskin til å henge.
 *
 * Ren utregning uten WebGL, så den kan kjøres i arbeideren og prøves for seg.
 * Tekst og bilder i kartfila tegnes ikke, som i skjermkartet ellers.
 */
import earcut from 'earcut'
import { FLYTT, GJÆRINGSGRENSE, KURVE, LINJE, LUKK, type Bane } from './trykk/bane'
import {
  ENDE_RUND,
  HJØRNE_GJÆRET,
  HJØRNE_RUNDT,
  type Primitiv,
  type Tegneliste,
} from './trykk/tegneliste'

/** Flatene. Tegnes uten kantutjevning; den står i `KANT`. */
export const FYLL = 0
/** En hårfin strek rundt flatene, som gjør kantene jevne. */
export const KANT = 1
/** Strekene. */
export const STREK = 2
/** Runde ender og hjørner på tynne streker: synes ikke før man er tett på. */
export const RUND = 3
/**
 * Flatene og strekene med færre punkter, til oversiktsbilder. De peker på de
 * samme hjørnene som de fine, så de koster bare indeksene.
 */
export const GROV_FYLL = 4
export const GROV_STREK = 5
const ALLE_SLAG = [FYLL, KANT, STREK, RUND, GROV_FYLL, GROV_STREK] as const
export type Slag = (typeof ALLE_SLAG)[number]

/** En sammenhengende bit av indeksene: ett slag i én rute av kartet. */
export interface Geometribit {
  slag: Slag
  /** Første indeks, og hvor mange. */
  fra: number
  antall: number
  /** Det biten dekker, i millimeter fra `midt`: [minX, minY, maxX, maxY]. */
  boks: [number, number, number, number]
}

export interface Geometrilag {
  /** Plassen i fargetabellen: det laveste tallet ligger øverst. */
  orden: number
  /** Rødt, grønt og blått fra 0 til 1. */
  farge: [number, number, number]
  biter: Geometribit[]
}

export interface Kartgeometri {
  /**
   * `HJØRNEBYTE` byte per hjørne: x og y som float32 (mm fra `midt`), så
   * forskyvningen ut fra midtlinja som to int16, se `pakkForskyvning`.
   */
  hjørner: ArrayBuffer
  /** Tre per trekant (Uint32). */
  indekser: ArrayBuffer
  /** Origo for hjørnene, i kartmillimeter. */
  midt: [number, number]
  /** Hvor mange av hjørnene som er kartet selv, og ikke det hvite rundt et utsnitt. */
  karthjørner: number
  /** Et lag per farge, det nederste først. */
  lag: Geometrilag[]
  /**
   * Hvor i indeksene hvert objekt står, når tegnelista er merket med dem
   * (`medObjekter`): objektet, første indeks og antallet (Int32), ordnet etter
   * objektet. Se `objektbiter`.
   */
  objekter?: ArrayBuffer
}

export const HJØRNEBYTE = 12

/** Siden av midtlinja et hjørne står på. Avstanden fra midten gir kantutjevningen. */
export const SIDE_INGEN = 0
export const SIDE_VENSTRE = 1
export const SIDE_HØYRE = 2
export const SIDE_MIDT = 3

/** Så lange ruter deles kartet i, i millimeter. Bare rutene som synes, tegnes. */
const RUTE_MM = 40
/** Så langt fra kurven rettes den ut, i millimeter. */
const KURVETOLERANSE = 0.01
/** Punkter nærmere linja enn dette tas bort. Dagens skjermkart har 0,035. */
const FORENKLING = 0.02
/** Det samme i oversiktsbildet, der dette er mindre enn en halv piksel. */
const GROV_FORENKLING = 0.1
/** Runde og kantete småformer opp til denne størrelsen tegnes som vifter. */
const LITEN_FORM = 2
/** Fra denne bredden synes runde ender også når hele løypa står på skjermen. */
const BRED_STREK = 0.4

/**
 * Forskyvningen i steg på to tusendels millimeter, med siden i det laveste
 * bitet av hver. Skyggeleggeren pakker den ut igjen.
 */
export function pakkForskyvning(v: number, bit: number): number {
  const steg = Math.max(-16383, Math.min(16383, Math.round(v * 500)))
  return (steg << 1) | bit
}

type Ring = number[]

/** En rekke heltall som vokser uten å lage et objekt per tall. */
class Tallrekke {
  data = new Uint32Array(48)
  lengde = 0
  /** Hvor hvert objekt begynner i rekka: objektet og plassen, etter hverandre. */
  readonly eiere: number[] = []

  tre(a: number, b: number, c: number): void {
    if (this.lengde + 3 > this.data.length) {
      const ny = new Uint32Array(this.data.length * 2)
      ny.set(this.data)
      this.data = ny
    }
    this.data[this.lengde++] = a
    this.data[this.lengde++] = b
    this.data[this.lengde++] = c
  }
}

interface Rute {
  rad: number
  kolonne: number
  lister: (Tallrekke | undefined)[]
  boks: [number, number, number, number]
}

function ringboks(p: Ring): [number, number, number, number] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i]!
    const y = p[i + 1]!
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return [minX, minY, maxX, maxY]
}

/** Dobbelt areal med fortegn: positivt når ringen går mot klokka. */
function areal2(p: Ring): number {
  let sum = 0
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    sum += p[j]! * p[i + 1]! - p[i]! * p[j + 1]!
  }
  return sum
}

function iRing(x: number, y: number, p: Ring): boolean {
  let inni = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const yi = p[i + 1]!
    const yj = p[j + 1]!
    if (yi > y !== yj > y && x < ((p[j]! - p[i]!) * (y - yi)) / (yj - yi) + p[i]!) inni = !inni
  }
  return inni
}

/** Ramer–Douglas–Peucker mellom punkt `a` og `b`; merker punktene som blir stående. */
function merkPunkter(p: Ring, a: number, b: number, tolSq: number, behold: Uint8Array): void {
  const stakk = [a, b]
  while (stakk.length > 0) {
    const e = stakk.pop()!
    const s = stakk.pop()!
    const ax = p[2 * s]!
    const ay = p[2 * s + 1]!
    const dx = p[2 * e]! - ax
    const dy = p[2 * e + 1]! - ay
    const l = dx * dx + dy * dy
    let lengst = tolSq
    let hvor = -1
    for (let i = s + 1; i < e; i++) {
      const qx = p[2 * i]! - ax
      const qy = p[2 * i + 1]! - ay
      const t = l > 0 ? Math.max(0, Math.min(1, (qx * dx + qy * dy) / l)) : 0
      const fx = qx - t * dx
      const fy = qy - t * dy
      const d = fx * fx + fy * fy
      if (d > lengst) {
        lengst = d
        hvor = i
      }
    }
    if (hvor > 0) {
      behold[hvor] = 1
      stakk.push(s, hvor, hvor, e)
    }
  }
}

/** Hvilke av de `n` første punktene formen trenger, som 1 og 0. */
function velgPunkter(p: Ring, n: number, lukket: boolean, toleranse: number): Uint8Array {
  const behold = new Uint8Array(n)
  if (n < (lukket ? 4 : 3)) return behold.fill(1)
  behold[0] = 1
  const tolSq = toleranse * toleranse
  if (lukket) {
    // Ringen deles i to i punktet lengst fra det første, så begge halvdelene
    // har en linje å måle mot.
    let lengst = -1
    let motsatt = 0
    for (let i = 1; i < n; i++) {
      const d = (p[2 * i]! - p[0]!) ** 2 + (p[2 * i + 1]! - p[1]!) ** 2
      if (d > lengst) {
        lengst = d
        motsatt = i
      }
    }
    behold[motsatt] = 1
    merkPunkter(p, 0, motsatt, tolSq, behold)
    // Siste halvdel går tilbake til det første punktet.
    const rest: Ring = p.slice(2 * motsatt, 2 * n)
    rest.push(p[0]!, p[1]!)
    const del = new Uint8Array(rest.length / 2)
    merkPunkter(rest, 0, del.length - 1, tolSq, del)
    for (let i = 1; i < del.length - 1; i++) if (del[i]) behold[motsatt + i] = 1
  } else {
    behold[n - 1] = 1
    merkPunkter(p, 0, n - 1, tolSq, behold)
  }
  return behold
}

/** Tar bort punktene formen ikke trenger. En lukket ring kommer uten gjentatt startpunkt. */
export function forenkle(p: Ring, lukket: boolean, toleranse: number): Ring {
  let n = p.length / 2
  if (lukket && n > 1 && p[0] === p[2 * n - 2] && p[1] === p[2 * n - 1]) n--
  if (n < (lukket ? 4 : 3)) return n * 2 === p.length ? p : p.slice(0, n * 2)
  const behold = velgPunkter(p, n, lukket, toleranse)
  const ut: Ring = []
  for (let i = 0; i < n; i++) if (behold[i]) ut.push(p[2 * i]!, p[2 * i + 1]!)
  // En ring må ha et areal; blir det bare to punkter igjen, står den som den var.
  return lukket && ut.length < 6 ? p.slice(0, 2 * n) : ut
}

/** Delbanene i en bane, med kurvene rettet ut, i millimeter fra `ox, oy`. */
export function delbaner(bane: Bane, ox: number, oy: number): { p: Ring; lukket: boolean }[] {
  const ut: { p: Ring; lukket: boolean }[] = []
  let nå: { p: Ring; lukket: boolean } | null = null
  let x = 0
  let y = 0
  const legg = (nx: number, ny: number) => {
    // To like punkter etter hverandre gir et stykke uten retning.
    if (nå!.p.length > 0 && nx === x && ny === y) return
    nå!.p.push(nx, ny)
    x = nx
    y = ny
  }
  for (let i = 0; i < bane.length; ) {
    const op = bane[i++]!
    if (op === FLYTT) {
      nå = { p: [], lukket: false }
      ut.push(nå)
      legg(bane[i]! - ox, bane[i + 1]! - oy)
      i += 2
    } else if (op === LINJE) {
      if (nå) legg(bane[i]! - ox, bane[i + 1]! - oy)
      i += 2
    } else if (op === KURVE) {
      if (nå) {
        const x0 = x
        const y0 = y
        const x1 = bane[i]! - ox
        const y1 = bane[i + 1]! - oy
        const x2 = bane[i + 2]! - ox
        const y2 = bane[i + 3]! - oy
        const x3 = bane[i + 4]! - ox
        const y3 = bane[i + 5]! - oy
        const bøy = Math.max(
          Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2),
          Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3),
        )
        const n = Math.max(1, Math.min(64, Math.ceil(Math.sqrt((0.75 * bøy) / KURVETOLERANSE))))
        for (let k = 1; k < n; k++) {
          const t = k / n
          const u = 1 - t
          const a = u * u * u
          const b = 3 * u * u * t
          const c = 3 * u * t * t
          const d = t * t * t
          legg(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3)
        }
        legg(x3, y3)
      }
      i += 6
    } else if (nå) {
      nå.lukket = true
    }
  }
  return ut
}

/** Om ringen er uten innhakk, så den kan tegnes som en vifte fra midten. */
export function erUtenInnhakk(p: Ring): boolean {
  const n = p.length
  let fortegn = 0
  for (let i = 0; i < n; i += 2) {
    const ax = p[(i + 2) % n]! - p[i]!
    const ay = p[(i + 3) % n]! - p[i + 1]!
    const bx = p[(i + 4) % n]! - p[(i + 2) % n]!
    const by = p[(i + 5) % n]! - p[(i + 3) % n]!
    const kryss = ax * by - ay * bx
    if (Math.abs(kryss) < 1e-9) continue
    if (fortegn !== 0 && Math.sign(kryss) !== fortegn) return false
    fortegn = Math.sign(kryss)
  }
  return fortegn !== 0
}

/**
 * Fordeler ringene i en flate på omriss med hullene sine.
 *
 * Med partall-ulik er en ring inni en annen et hull, og en ring inni hullet
 * et nytt omriss. Ellers er en ring et hull bare når den går motsatt vei av
 * den før som den ligger inni: da summerer omløpene seg til null der.
 */
export function omrissOgHull(ringer: Ring[], jevnOdde: boolean): Ring[][] {
  const med = ringer.filter((r) => r.length >= 6)
  if (med.length < 2) return med.map((r) => [r])
  if (!jevnOdde) {
    const ut: Ring[][] = []
    let ytreAreal = 0
    for (const r of med) {
      const ytre = ut[ut.length - 1]?.[0]
      const a = areal2(r)
      if (ytre && a * ytreAreal < 0 && Math.abs(a) < Math.abs(ytreAreal) && iRing(r[0]!, r[1]!, ytre)) {
        ut[ut.length - 1]!.push(r)
      } else {
        ut.push([r])
        ytreAreal = a
      }
    }
    return ut
  }
  const info = med.map((r) => ({ r, boks: ringboks(r), areal: Math.abs(areal2(r)) }))
  // Den minste ringen rundt et hull er omrisset det hører til.
  const rundt = info.map((a) =>
    info.filter(
      (b) =>
        b !== a &&
        b.areal > a.areal &&
        a.boks[0] >= b.boks[0] &&
        a.boks[1] >= b.boks[1] &&
        a.boks[2] <= b.boks[2] &&
        a.boks[3] <= b.boks[3] &&
        iRing(a.r[0]!, a.r[1]!, b.r),
    ),
  )
  const grupper = new Map<Ring, Ring[]>()
  info.forEach((a, i) => {
    if (rundt[i]!.length % 2 === 0) grupper.set(a.r, [a.r])
  })
  info.forEach((a, i) => {
    if (rundt[i]!.length % 2 === 0) return
    const ytre = rundt[i]!.reduce((x, y) => (y.areal < x.areal ? y : x))
    grupper.get(ytre.r)?.push(a.r)
  })
  return [...grupper.values()]
}

/** En flate skravur og mønster klippes til, med kantene ordnet etter høyden. */
export class Klippflate {
  private readonly kanter: Float64Array
  private readonly rader: number[][]
  private readonly minY: number
  private readonly radhøyde: number

  constructor(ringer: Ring[]) {
    let n = 0
    for (const r of ringer) n += r.length / 2
    this.kanter = new Float64Array(n * 4)
    let k = 0
    let minY = Infinity
    let maxY = -Infinity
    for (const r of ringer) {
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        this.kanter[k++] = r[j]!
        this.kanter[k++] = r[j + 1]!
        this.kanter[k++] = r[i]!
        this.kanter[k++] = r[i + 1]!
        if (r[i + 1]! < minY) minY = r[i + 1]!
        if (r[i + 1]! > maxY) maxY = r[i + 1]!
      }
    }
    const antall = Math.max(1, Math.min(256, Math.ceil(n / 4)))
    this.minY = minY
    this.radhøyde = Math.max(1e-6, (maxY - minY) / antall)
    this.rader = Array.from({ length: antall }, () => [])
    for (let i = 0; i < k; i += 4) {
      const a = this.rad(Math.min(this.kanter[i + 1]!, this.kanter[i + 3]!))
      const b = this.rad(Math.max(this.kanter[i + 1]!, this.kanter[i + 3]!))
      for (let r = a; r <= b; r++) this.rader[r]!.push(i)
    }
  }

  private rad(y: number): number {
    return Math.max(0, Math.min(this.rader.length - 1, Math.floor((y - this.minY) / this.radhøyde)))
  }

  inni(x: number, y: number): boolean {
    let ja = false
    const k = this.kanter
    for (const i of this.rader[this.rad(y)]!) {
      const y0 = k[i + 1]!
      const y1 = k[i + 3]!
      if (y0 > y !== y1 > y && x < ((k[i + 2]! - k[i]!) * (y - y0)) / (y1 - y0) + k[i]!) ja = !ja
    }
    return ja
  }

  /** Hvor på stykket fra a til b kanten krysses, som andeler av lengden. */
  kryss(ax: number, ay: number, bx: number, by: number, ut: number[]): void {
    const dx = bx - ax
    const dy = by - ay
    const k = this.kanter
    const til = this.rad(Math.max(ay, by))
    for (let r = this.rad(Math.min(ay, by)); r <= til; r++) {
      for (const i of this.rader[r]!) {
        const ex = k[i + 2]! - k[i]!
        const ey = k[i + 3]! - k[i + 1]!
        const det = dx * ey - dy * ex
        if (det === 0) continue
        const qx = k[i]! - ax
        const qy = k[i + 1]! - ay
        const u = (qx * dy - qy * dx) / det
        if (u < 0 || u > 1) continue
        const t = (qx * ey - qy * ex) / det
        if (t > 0 && t < 1) ut.push(t)
      }
    }
  }
}

class Bygger {
  private antall = 0
  private plass = 1 << 16
  private buffer = new ArrayBuffer(this.plass * HJØRNEBYTE)
  private flyt = new Float32Array(this.buffer)
  private heltall = new Int16Array(this.buffer)
  private ruter = new Map<string, Rute>()
  /** Objektet formene hører til, eller -1. */
  private objekt = -1

  constructor(
    private readonly ox: number,
    private readonly oy: number,
    private readonly medKanter: boolean,
  ) {}

  private hjørne(x: number, y: number, fx: number, fy: number, side: number): number {
    const i = this.antall
    if (i === this.plass) {
      this.plass *= 2
      const ny = new ArrayBuffer(this.plass * HJØRNEBYTE)
      new Uint8Array(ny).set(new Uint8Array(this.buffer))
      this.buffer = ny
      this.flyt = new Float32Array(ny)
      this.heltall = new Int16Array(ny)
    }
    this.flyt[i * 3] = x
    this.flyt[i * 3 + 1] = y
    this.heltall[i * 6 + 4] = pakkForskyvning(fx, side & 1)
    this.heltall[i * 6 + 5] = pakkForskyvning(fy, side >> 1)
    this.antall++
    return i
  }

  private rute(b: [number, number, number, number], marg: number): Rute {
    // Det som er større enn en rute, samles i grovere ruter.
    const stor = b[2] - b[0] > RUTE_MM || b[3] - b[1] > RUTE_MM
    const mål = stor ? RUTE_MM * 4 : RUTE_MM
    const kolonne = Math.floor((b[0] + b[2]) / 2 / mål)
    const rad = Math.floor((b[1] + b[3]) / 2 / mål)
    const nøkkel = `${stor ? 's' : ''}${rad}/${kolonne}`
    let r = this.ruter.get(nøkkel)
    if (!r) {
      r = { rad: stor ? rad - 1e6 : rad, kolonne, lister: [], boks: [Infinity, Infinity, -Infinity, -Infinity] }
      this.ruter.set(nøkkel, r)
    }
    if (b[0] - marg < r.boks[0]) r.boks[0] = b[0] - marg
    if (b[1] - marg < r.boks[1]) r.boks[1] = b[1] - marg
    if (b[2] + marg > r.boks[2]) r.boks[2] = b[2] + marg
    if (b[3] + marg > r.boks[3]) r.boks[3] = b[3] + marg
    return r
  }

  private liste(r: Rute, slag: Slag): Tallrekke {
    const l = (r.lister[slag] ??= new Tallrekke())
    if (this.objekt >= 0 && l.eiere[l.eiere.length - 2] !== this.objekt) l.eiere.push(this.objekt, l.lengde)
    return l
  }

  /** En flate: omrisset først, så hullene. */
  private flate(ringer: Ring[]): void {
    const boks = ringboks(ringer[0]!)
    if (
      ringer.length === 1 &&
      Math.max(boks[2] - boks[0], boks[3] - boks[1]) <= LITEN_FORM &&
      erUtenInnhakk(ringer[0]!)
    ) {
      this.småform(ringer[0]!, boks)
      return
    }
    const flat: number[] = []
    const hull: number[] = []
    for (const [i, r] of ringer.entries()) {
      if (i > 0) hull.push(flat.length / 2)
      for (const v of r) flat.push(v)
    }
    const trekanter = earcut(flat, hull.length > 0 ? hull : undefined, 2)
    if (trekanter.length === 0) return
    const rute = this.rute(boks, 0)
    const liste = this.liste(rute, FYLL)
    const første = this.antall
    for (let i = 0; i < flat.length; i += 2) {
      this.hjørne(flat[i]!, flat[i + 1]!, 0, 0, SIDE_INGEN)
    }
    for (let i = 0; i < trekanter.length; i += 3) {
      liste.tre(første + trekanter[i]!, første + trekanter[i + 1]!, første + trekanter[i + 2]!)
    }
    this.grovFlate(ringer, første, this.liste(rute, GROV_FYLL))
    // Kanten har bredden 0 på papiret; skyggeleggeren gir den en halv piksel
    // til hver side. Forskyvningen er da bare en retning.
    if (!this.medKanter) return
    for (const r of ringer) this.bånd(r, true, 1, true, HJØRNE_RUNDT, false, this.liste(rute, KANT))
  }

  /** Flaten med færre punkter, av hjørnene som begynner på `første`. */
  private grovFlate(ringer: Ring[], første: number, liste: Tallrekke): void {
    const flat: number[] = []
    const hull: number[] = []
    const hjørner: number[] = []
    let forbi = første
    for (const [i, r] of ringer.entries()) {
      const n = r.length / 2
      const behold = velgPunkter(r, n, true, GROV_FORENKLING)
      let antall = 0
      for (const b of behold) antall += b
      // Et hull som er blitt til en strek, synes ikke. Det gjør heller ikke
      // en flate så liten.
      if (antall >= 3) {
        if (i > 0) hull.push(hjørner.length)
        for (let k = 0; k < n; k++) {
          if (!behold[k]) continue
          flat.push(r[2 * k]!, r[2 * k + 1]!)
          hjørner.push(forbi + k)
        }
      } else if (i === 0) return
      forbi += n
    }
    const trekanter = earcut(flat, hull.length > 0 ? hull : undefined, 2)
    for (let i = 0; i < trekanter.length; i += 3) {
      liste.tre(hjørner[trekanter[i]!]!, hjørner[trekanter[i + 1]!]!, hjørner[trekanter[i + 2]!]!)
    }
  }

  /**
   * En prikk eller et annet lite symbol: en vifte fra midten, der avstanden
   * til kanten følger med og gjør den jevn uten en egen strek rundt.
   */
  private småform(p: Ring, boks: [number, number, number, number]): void {
    const x = (boks[0] + boks[2]) / 2
    const y = (boks[1] + boks[3]) / 2
    const rute = this.rute(boks, 0)
    const liste = this.liste(rute, STREK)
    const midt = this.hjørne(x, y, 0, 0, SIDE_MIDT)
    const første = this.antall
    const n = p.length / 2
    for (let i = 0; i < n; i++) this.hjørne(x, y, p[2 * i]! - x, p[2 * i + 1]! - y, SIDE_VENSTRE)
    for (let i = 0; i < n; i++) liste.tre(midt, første + i, første + ((i + 1) % n))
    this.grovVifte(midt, første, n, this.liste(rute, GROV_STREK))
  }

  /** En vifte med høyst fire av hjørnene rundt midten. */
  private grovVifte(midt: number, første: number, n: number, liste: Tallrekke): void {
    const antall = Math.min(4, n)
    for (let i = 0; i < antall; i++) {
      liste.tre(
        midt,
        første + Math.floor((i * n) / antall),
        første + (Math.floor(((i + 1) * n) / antall) % n),
      )
    }
  }

  /** En vifte rundt et punkt, fra vinkelen `fra` og `spenn` radianer rundt. */
  private vifte(x: number, y: number, h: number, fra: number, spenn: number, liste: Tallrekke): void {
    const n = Math.max(1, Math.ceil((Math.abs(spenn) / Math.PI) * Math.min(10, 3 + h * 6)))
    const midt = this.hjørne(x, y, 0, 0, SIDE_MIDT)
    let forrige = -1
    for (let i = 0; i <= n; i++) {
      const a = fra + (spenn * i) / n
      const nå = this.hjørne(x, y, Math.cos(a) * h, Math.sin(a) * h, SIDE_VENSTRE)
      if (forrige >= 0) liste.tre(midt, forrige, nå)
      forrige = nå
    }
  }

  private strek(p: Ring, lukket: boolean, bredde: number, ende: number, hjørne: number): void {
    const h = bredde / 2
    const punkter = forenkle(p, lukket, FORENKLING)
    const rund = ende === ENDE_RUND
    if (punkter.length < 4) {
      if (rund && punkter.length === 2) {
        const [x, y] = punkter as [number, number]
        const rute = this.rute([x, y, x, y], h)
        const midt = this.antall
        this.vifte(x, y, h, 0, 2 * Math.PI, this.liste(rute, STREK))
        this.grovVifte(midt, midt + 1, this.antall - midt - 2, this.liste(rute, GROV_STREK))
      }
      return
    }
    const rute = this.rute(ringboks(punkter), h * GJÆRINGSGRENSE)
    this.bånd(
      punkter,
      lukket,
      h,
      false,
      hjørne,
      rund,
      this.liste(rute, STREK),
      () => this.liste(rute, bredde >= BRED_STREK ? STREK : RUND),
      this.liste(rute, GROV_STREK),
    )
  }

  /**
   * Et bånd langs punktene, `h` til hver side. Med `kant` er bredden på
   * papiret null, og `h` bare lengden av retningen.
   */
  private bånd(
    p: Ring,
    lukketØnsket: boolean,
    h: number,
    kant: boolean,
    hjørne: number,
    rund: boolean,
    liste: Tallrekke,
    rundt: () => Tallrekke = () => liste,
    grovt: Tallrekke | null = null,
  ): void {
    const n = p.length / 2
    const lukket = lukketØnsket && n > 2
    const stykker = lukket ? n : n - 1
    // Hjørnene deles av stykkene på hver side når svingen er slak og stykkene
    // lange nok; ellers får hvert stykke sine egne, med et fyll på utsiden.
    const slakt = kant ? 0 : hjørne === HJØRNE_GJÆRET ? 0.5 : 0.8
    const par = (x: number, y: number, nx: number, ny: number): [number, number] => [
      this.hjørne(x, y, nx, ny, SIDE_VENSTRE),
      this.hjørne(x, y, -nx, -ny, SIDE_HØYRE),
    ]
    const retning = (s: number): [number, number, number] => {
      const i = (s % n) * 2
      const j = ((s + 1) % n) * 2
      const dx = p[j]! - p[i]!
      const dy = p[j + 1]! - p[i + 1]!
      const l = Math.hypot(dx, dy)
      return l > 0 ? [dx / l, dy / l, l] : [1, 0, 0]
    }

    /** Hjørnet mellom to stykker: paret det første slutter på, og det neste begynner på. */
    const møte = (
      x: number,
      y: number,
      a: [number, number, number],
      b: [number, number, number],
    ): [[number, number], [number, number]] => {
      const cos = a[0] * b[0] + a[1] * b[1]
      const n1x = -a[1] * h
      const n1y = a[0] * h
      const n2x = -b[1] * h
      const n2y = b[0] * h
      const innover = cos > -0.999 ? Math.sqrt((1 - cos) / (1 + cos)) * h : Infinity
      const felles = cos >= slakt && (kant || innover <= Math.min(a[2], b[2]))
      if (felles) {
        const g = 1 / (1 + cos)
        const m = par(x, y, (n1x + n2x) * g, (n1y + n2y) * g)
        return [m, m]
      }
      const slutt = par(x, y, n1x, n1y)
      const start = par(x, y, n2x, n2y)
      if (!kant) {
        // Svinger linja til venstre, er utsiden til høyre.
        const ytre = a[0] * b[1] - a[1] * b[0] > 0 ? 1 : 0
        const s = ytre === 0 ? 1 : -1
        const side = ytre === 0 ? SIDE_VENSTRE : SIDE_HØYRE
        if (hjørne === HJØRNE_RUNDT) {
          const fra = Math.atan2(n1y * s, n1x * s)
          let spenn = Math.atan2(n2y * s, n2x * s) - fra
          if (spenn > Math.PI) spenn -= 2 * Math.PI
          else if (spenn < -Math.PI) spenn += 2 * Math.PI
          this.vifte(x, y, h, fra, spenn, rundt())
        } else {
          const midt = this.hjørne(x, y, 0, 0, SIDE_MIDT)
          const gjæring = Math.sqrt(2 / Math.max(1e-9, 1 + cos))
          if (hjørne === HJØRNE_GJÆRET && gjæring <= GJÆRINGSGRENSE) {
            const g = s / (1 + cos)
            const spiss = this.hjørne(x, y, (n1x + n2x) * g, (n1y + n2y) * g, side)
            liste.tre(midt, slutt[ytre]!, spiss)
            liste.tre(midt, spiss, start[ytre]!)
          } else {
            liste.tre(midt, slutt[ytre]!, start[ytre]!)
          }
        }
      }
      return [slutt, start]
    }

    let første: [number, number]
    let ved0: [number, number] | null = null
    let nå = retning(0)
    if (lukket) {
      ;[ved0, første] = møte(p[0]!, p[1]!, retning(n - 1), nå)
    } else {
      første = par(p[0]!, p[1]!, -nå[1] * h, nå[0] * h)
      if (rund) this.vifte(p[0]!, p[1]!, h, Math.atan2(nå[0], -nå[1]), Math.PI, rundt())
    }
    // Paret den grove utgaven kom fra sist, og punktene den går gjennom.
    const grove = grovt && velgPunkter(p, n, lukket, GROV_FORENKLING)
    let grovForrige = første
    let forrige = første
    for (let s = 0; s < stykker; s++) {
      const e = ((s + 1) % n) * 2
      const x = p[e]!
      const y = p[e + 1]!
      let slutt: [number, number]
      let start: [number, number]
      let etter = nå
      if (s === stykker - 1) {
        if (lukket) slutt = start = ved0!
        else {
          slutt = start = par(x, y, -nå[1] * h, nå[0] * h)
          if (rund) this.vifte(x, y, h, Math.atan2(-nå[0], nå[1]), Math.PI, rundt())
        }
      } else {
        etter = retning(s + 1)
        ;[slutt, start] = møte(x, y, nå, etter)
      }
      liste.tre(forrige[0], forrige[1], slutt[0])
      liste.tre(forrige[1], slutt[1], slutt[0])
      if (grovt && grove![(s + 1) % n]) {
        grovt.tre(grovForrige[0], grovForrige[1], slutt[0])
        grovt.tre(grovForrige[1], slutt[1], slutt[0])
        grovForrige = start
      }
      forrige = start
      nå = etter
    }
  }

  /** Legger formene i et lag, klippet til flatene de står i. */
  legg(biter: Primitiv[], klipp: Klippflate[] = []): void {
    for (const p of biter) {
      // Formene inne i et klipp hører til objektet klippet hører til.
      if (klipp.length === 0) this.objekt = ('o' in p ? p.o : undefined) ?? -1
      if (p.t === 'fyll') {
        const ringer: Ring[] = []
        for (const d of delbaner(p.bane, this.ox, this.oy)) {
          if (d.p.length < 6) continue
          const b = ringboks(d.p)
          // Prikkene i et mønster tas med hele når midten er innenfor.
          if (klipp.length > 0 && !klipp.every((k) => k.inni((b[0] + b[2]) / 2, (b[1] + b[3]) / 2))) continue
          // Små symboler forenkles mindre, så en prikk fortsatt er rund.
          const størst = Math.max(b[2] - b[0], b[3] - b[1])
          ringer.push(forenkle(d.p, true, Math.min(FORENKLING, størst * 0.06)))
        }
        for (const f of omrissOgHull(ringer, p.jevnOdde)) this.flate(f)
      } else if (p.t === 'strek') {
        if (!(p.bredde > 0)) continue
        for (const d of delbaner(p.bane, this.ox, this.oy)) {
          if (klipp.length === 0) this.strek(d.p, d.lukket, p.bredde, p.ende, p.hjørne)
          else this.klippetStrek(d.p, p.bredde, klipp)
        }
      } else if (p.t === 'klipp') {
        const ringer = delbaner(p.klipp, this.ox, this.oy)
          .map((d) => d.p)
          .filter((r) => r.length >= 6)
        if (ringer.length > 0) this.legg(p.innhold, [...klipp, new Klippflate(ringer)])
      }
    }
  }

  private klippetStrek(p: Ring, bredde: number, klipp: Klippflate[]): void {
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i]!
      const ay = p[i + 1]!
      const dx = p[i + 2]! - ax
      const dy = p[i + 3]! - ay
      const t = [0, 1]
      for (const k of klipp) k.kryss(ax, ay, ax + dx, ay + dy, t)
      t.sort((a, b) => a - b)
      let fra = -1
      const slutt = (til: number) => {
        if (fra < 0) return
        this.strek([ax + dx * fra, ay + dy * fra, ax + dx * til, ay + dy * til], false, bredde, 0, HJØRNE_GJÆRET)
        fra = -1
      }
      for (let k = 0; k + 1 < t.length; k++) {
        const midt = (t[k]! + t[k + 1]!) / 2
        const med = klipp.every((f) => f.inni(ax + dx * midt, ay + dy * midt))
        if (med && fra < 0) fra = t[k]!
        else if (!med) slutt(t[k]!)
      }
      slutt(1)
    }
  }

  /** Rutene i laget som nettopp er lagt, og gjør klar til det neste. */
  tømRuter(): Rute[] {
    const ut = [...this.ruter.values()].sort((a, b) => a.rad - b.rad || a.kolonne - b.kolonne)
    this.ruter.clear()
    return ut
  }

  get antallHjørner(): number {
    return this.antall
  }

  hjørnene(): ArrayBuffer {
    return this.buffer.slice(0, this.antall * HJØRNEBYTE)
  }
}

export interface Boks {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Så langt utenfor utsnittet det hvite går, i millimeter. */
const HVITT_UT = 5000

/** Gjør en tegneliste om til trekanter, det nederste fargelaget først. */
export function byggKartgeometri(
  liste: Tegneliste,
  farger: { nummer: number; orden: number }[],
  rgb: (nummer: number) => [number, number, number],
  utstrekning: Boks,
  valg: {
    /** Uten kanter blir flatene uten kantutjevning; det synes ikke på en tett skjerm. */
    kanter?: boolean
    /**
     * Kartet vises bare innenfor. Det som stikker ut — en lang høydekurve, en
     * innsjø — dekkes av hvitt, siden bare hele objekter er silt ut på forhånd.
     */
    utsnitt?: Boks | null
  } = {},
): Kartgeometri {
  const { kanter = true, utsnitt = null } = valg
  const harUtstrekning = Number.isFinite(utstrekning.minX)
  const midt: [number, number] = harUtstrekning
    ? [(utstrekning.minX + utstrekning.maxX) / 2, (utstrekning.minY + utstrekning.maxY) / 2]
    : [0, 0]
  const bygger = new Bygger(midt[0], midt[1], kanter)
  const lag: Geometrilag[] = []
  const deler: Tallrekke[] = []
  let antall = 0
  /** Objektet, første indeks og antallet, etter hverandre. */
  const eiere: number[] = []
  const leggLag = (innhold: Primitiv[], farge: [number, number, number], orden: number) => {
    bygger.legg(innhold)
    const ruter = bygger.tømRuter()
    const biter: Geometribit[] = []
    for (const slag of ALLE_SLAG) {
      for (const r of ruter) {
        const l = r.lister[slag]
        if (!l || l.lengde === 0) continue
        biter.push({ slag, fra: antall, antall: l.lengde, boks: r.boks })
        deler.push(l)
        for (let i = 0; i < l.eiere.length; i += 2) {
          const fra = l.eiere[i + 1]!
          const til = l.eiere[i + 3] ?? l.lengde
          if (til > fra) eiere.push(l.eiere[i]!, antall + fra, til - fra)
        }
        antall += l.lengde
      }
    }
    if (biter.length > 0) lag.push({ orden, farge, biter })
  }
  for (const f of [...farger].sort((a, b) => b.orden - a.orden)) {
    const innhold = liste.lag.get(f.nummer)
    if (innhold && innhold.length > 0) leggLag(innhold, rgb(f.nummer), f.orden)
  }
  const karthjørner = bygger.antallHjørner
  if (utsnitt && lag.length > 0) {
    const ut = {
      minX: Math.min(utstrekning.minX, utsnitt.minX) - HVITT_UT,
      minY: Math.min(utstrekning.minY, utsnitt.minY) - HVITT_UT,
      maxX: Math.max(utstrekning.maxX, utsnitt.maxX) + HVITT_UT,
      maxY: Math.max(utstrekning.maxY, utsnitt.maxY) + HVITT_UT,
    }
    leggLag([{ t: 'fyll', bane: [...rektangel(ut), ...rektangel(utsnitt)], jevnOdde: true }], [1, 1, 1], -Infinity)
  }
  const indekser = new Uint32Array(antall)
  let i = 0
  for (const d of deler) {
    indekser.set(d.data.subarray(0, d.lengde), i)
    i += d.lengde
  }
  return {
    hjørner: bygger.hjørnene(),
    karthjørner,
    indekser: indekser.buffer,
    midt,
    lag,
    ...(eiere.length > 0 ? { objekter: ordnetEtterObjekt(eiere) } : {}),
  }
}

function ordnetEtterObjekt(eiere: number[]): ArrayBuffer {
  const n = eiere.length / 3
  const rekkefølge = Array.from({ length: n }, (_, i) => i * 3).sort((a, b) => eiere[a]! - eiere[b]! || a - b)
  const ut = new Int32Array(eiere.length)
  rekkefølge.forEach((fra, i) => {
    ut[i * 3] = eiere[fra]!
    ut[i * 3 + 1] = eiere[fra + 1]!
    ut[i * 3 + 2] = eiere[fra + 2]!
  })
  return ut.buffer
}

/** Bitene av indeksene et objekt har, som første indeks og antall. */
export function objektbiter(g: Kartgeometri, objekt: number): [fra: number, antall: number][] {
  if (!g.objekter) return []
  const o = new Int32Array(g.objekter)
  let lav = 0
  let høy = o.length / 3
  while (lav < høy) {
    const midt = (lav + høy) >> 1
    if (o[midt * 3]! < objekt) lav = midt + 1
    else høy = midt
  }
  const ut: [number, number][] = []
  for (let i = lav * 3; i < o.length && o[i] === objekt; i += 3) ut.push([o[i + 1]!, o[i + 2]!])
  return ut
}

function rektangel(b: Boks): Bane {
  return [
    FLYTT, b.minX, b.minY,
    LINJE, b.maxX, b.minY,
    LINJE, b.maxX, b.maxY,
    LINJE, b.minX, b.maxY,
    LUKK,
  ]
}

/**
 * Utstrekningen til kartet etter en omregning av hvert hjørne, som
 * [minX, minY, maxX, maxY]. `regn` må være rettlinjet: den kalles bare for tre punkter.
 */
export function geometriutstrekning(
  g: Kartgeometri,
  regn: (x: number, y: number) => [number, number],
): [number, number, number, number] {
  const [x0, y0] = regn(g.midt[0], g.midt[1])
  const [xx, xy] = regn(g.midt[0] + 1, g.midt[1])
  const [yx, yy] = regn(g.midt[0], g.midt[1] + 1)
  const f = new Float32Array(g.hjørner)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < g.karthjørner * 3; i += 3) {
    const a = f[i]!
    const b = f[i + 1]!
    const x = x0 + a * (xx - x0) + b * (yx - x0)
    const y = y0 + a * (xy - y0) + b * (yy - y0)
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return [minX, minY, maxX, maxY]
}
