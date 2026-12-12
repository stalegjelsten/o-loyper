/**
 * Kartform: kartet synes bare inne i en form — et juletre, et hjerte, en
 * stjerne, en oval, omrisset i en SVG-fil eller noe man tegner selv.
 *
 * Formen er ikke et eget slag objekt. Den er et hvitt felt som dekker alt
 * utenfor et område (`hvittUtenfor` i layoutverktoy.ts), der området er
 * formen. Dermed står den i løypefila som en vanlig hvit flate, som Purple
 * Pen viser likt, og kartet, forhåndsvisningen og PDF-en tegner den uten å
 * vite at den er en form. Det eneste som skiller den, er `Kartobjekt.kartform`:
 * da dras størrelsen i hjørnene og kantene av boksen rundt formen, framfor at
 * hvert punkt i omrisset har sin egen knott.
 *
 * Alt her er i kartets millimeter, med y oppover.
 */
import { boks, hvittUtenfor, nøkkelhull } from './layoutverktoy'
import { FORMER, type Omriss } from './trykk/formmaske'
import type { Boks, Punkt } from './types'

/** Formene som kan settes ut. `svg` er en fil brukeren velger, `egen` tegnes punkt for punkt. */
export type Kartformvalg = 'juletre' | 'hjerte' | 'stjerne' | 'oval' | 'svg' | 'egen'

/** Minste bredde og høyde en form kan dras til, i kartets millimeter. */
export const MINSTE_KARTFORM = 2

const areal = (r: readonly Punkt[]) => {
  let s = 0
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!
    const b = r[(i + 1) % r.length]!
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

/** Den største ringen i et omriss, som punkter. Et hvitt felt har bare plass til ett hull. */
export function størsteRing(omriss: Omriss): Punkt[] {
  let best: Punkt[] = []
  let størst = 0
  for (const r of omriss) {
    const p: Punkt[] = []
    for (let i = 0; i + 1 < r.length; i += 2) p.push({ x: r[i]!, y: r[i + 1]! })
    const a = Math.abs(areal(p))
    if (a > størst) {
      størst = a
      best = p
    }
  }
  return best
}

/** Ringen strukket så den fyller ruta fra (0, 0) til (1, 1) i begge retninger. */
export function enhetsring(ring: readonly Punkt[]): Punkt[] {
  if (ring.length < 3) return []
  const b = boks([...ring])
  const bredde = b.maxX - b.minX
  const høyde = b.maxY - b.minY
  if (!(bredde > 0 && høyde > 0)) return []
  return ring.map((p) => ({ x: (p.x - b.minX) / bredde, y: (p.y - b.minY) / høyde }))
}

const oval = (): Punkt[] => {
  const n = 64
  return Array.from({ length: n }, (_, i) => {
    const v = (i * 2 * Math.PI) / n
    return { x: 0.5 + 0.5 * Math.cos(v), y: 0.5 + 0.5 * Math.sin(v) }
  })
}

/** De ferdige formene, hver som en ring som fyller enhetsruta. */
export const KARTFORMER: { form: Exclude<Kartformvalg, 'svg' | 'egen'>; navn: string; ring: Punkt[] }[] = [
  ...FORMER.map((f) => ({ form: f.form, navn: f.navn, ring: enhetsring(størsteRing(f.omriss)) })),
  { form: 'oval', navn: 'Oval', ring: oval() },
]

/** Ringen (i enhetsruta) lagt ut så den fyller boksen. */
export function formIRuta(enhet: readonly Punkt[], b: Boks): Punkt[] {
  const bredde = b.maxX - b.minX
  const høyde = b.maxY - b.minY
  return enhet.map((p) => ({ x: b.minX + p.x * bredde, y: b.minY + p.y * høyde }))
}

/** Punktene strukket fra boksen `fra` til boksen `til`. */
export function skalerTilBoks(punkter: readonly Punkt[], fra: Boks, til: Boks): Punkt[] {
  const sx = (til.maxX - til.minX) / Math.max(1e-9, fra.maxX - fra.minX)
  const sy = (til.maxY - til.minY) / Math.max(1e-9, fra.maxY - fra.minY)
  return punkter.map((p) => ({ x: til.minX + (p.x - fra.minX) * sx, y: til.minY + (p.y - fra.minY) * sy }))
}

/** Hjørnene og kantene størrelsen kan dras i, etter himmelretningen. */
export type Størrelsesgrep = 'nv' | 'n' | 'nø' | 'ø' | 'sø' | 's' | 'sv' | 'v'
export const STØRRELSESGREP: readonly Størrelsesgrep[] = ['nv', 'n', 'nø', 'ø', 'sø', 's', 'sv', 'v']

/** Der knottene står: i hjørnene og midt på kantene av boksen. */
export function størrelsesknotter(b: Boks): { grep: Størrelsesgrep; punkt: Punkt }[] {
  const mx = (b.minX + b.maxX) / 2
  const my = (b.minY + b.maxY) / 2
  return STØRRELSESGREP.map((grep) => ({
    grep,
    punkt: {
      x: grep.includes('v') ? b.minX : grep.includes('ø') ? b.maxX : mx,
      y: grep.includes('s') ? b.minY : grep.includes('n') ? b.maxY : my,
    },
  }))
}

/**
 * Boksen når knotten `grep` dras til `p`. En kant endrer bare bredden eller
 * høyden. Et hjørne endrer begge og beholder forholdet mellom dem, med mindre
 * `fritt` (Shift) — da følger hjørnet pekeren. Motsatt kant eller hjørne står
 * fast, og boksen blir aldri mindre enn `MINSTE_KARTFORM` eller vrengt.
 */
export function boksMedGrep(b: Boks, grep: Størrelsesgrep, p: Punkt, fritt = false): Boks {
  const vest = grep.includes('v')
  const øst = grep.includes('ø')
  const sør = grep.includes('s')
  const nord = grep.includes('n')
  let bredde = b.maxX - b.minX
  let høyde = b.maxY - b.minY
  const nyBredde = vest ? b.maxX - p.x : øst ? p.x - b.minX : bredde
  const nyHøyde = sør ? b.maxY - p.y : nord ? p.y - b.minY : høyde
  if ((vest || øst) && (sør || nord) && !fritt) {
    // Den siden som er dratt lengst, bestemmer; den andre følger forholdet.
    const s = Math.max(nyBredde / bredde, nyHøyde / høyde, MINSTE_KARTFORM / bredde, MINSTE_KARTFORM / høyde)
    bredde *= s
    høyde *= s
  } else {
    bredde = Math.max(MINSTE_KARTFORM, nyBredde)
    høyde = Math.max(MINSTE_KARTFORM, nyHøyde)
  }
  return {
    minX: vest ? b.maxX - bredde : b.minX,
    maxX: vest ? b.maxX : b.minX + bredde,
    minY: sør ? b.maxY - høyde : b.minY,
    maxY: sør ? b.maxY : b.minY + høyde,
  }
}

/**
 * Det hvite feltet med hullet (formen) i ny størrelse, når knotten `grep`
 * dras til `p`. Ytterkanten står. Et felt uten hull kommer uendret tilbake.
 */
export function hullMedStørrelse(punkter: Punkt[], grep: Størrelsesgrep, p: Punkt, fritt = false): Punkt[] {
  const delt = nøkkelhull(punkter)
  if (!delt) return punkter
  const fra = boks(delt.indre)
  return hvittUtenfor(skalerTilBoks(delt.indre, fra, boksMedGrep(fra, grep, p, fritt)), boks(delt.ytre))
}

/** Bredden og høyden på formen i et hvitt felt, eller `null` uten hull. */
export function kartformstørrelse(punkter: Punkt[]): { bredde: number; høyde: number } | null {
  const delt = nøkkelhull(punkter)
  if (!delt) return null
  const b = boks(delt.indre)
  return { bredde: b.maxX - b.minX, høyde: b.maxY - b.minY }
}

/** Det hvite feltet med formen strukket til bredden og høyden, om midten sin. */
export function hullMedMål(punkter: Punkt[], bredde: number, høyde: number): Punkt[] {
  const delt = nøkkelhull(punkter)
  if (!delt) return punkter
  const fra = boks(delt.indre)
  const b = Math.max(MINSTE_KARTFORM, bredde)
  const h = Math.max(MINSTE_KARTFORM, høyde)
  const mx = (fra.minX + fra.maxX) / 2
  const my = (fra.minY + fra.maxY) / 2
  const til = { minX: mx - b / 2, maxX: mx + b / 2, minY: my - h / 2, maxY: my + h / 2 }
  return hvittUtenfor(skalerTilBoks(delt.indre, fra, til), boks(delt.ytre))
}

/**
 * En myk, lukket kurve gjennom punktene (Catmull–Rom), delt i rette stykker
 * — så en form tegnet med noen få trykk får runde kanter. Færre enn tre
 * punkter kommer uendret tilbake.
 */
export function mykRing(punkter: readonly Punkt[], perKant = 8): Punkt[] {
  const n = punkter.length
  if (n < 3) return [...punkter]
  const ut: Punkt[] = []
  for (let i = 0; i < n; i++) {
    const p0 = punkter[(i - 1 + n) % n]!
    const p1 = punkter[i]!
    const p2 = punkter[(i + 1) % n]!
    const p3 = punkter[(i + 2) % n]!
    for (let k = 0; k < perKant; k++) {
      const t = k / perKant
      const t2 = t * t
      const t3 = t2 * t
      const led = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      ut.push({ x: led(p0.x, p1.x, p2.x, p3.x), y: led(p0.y, p1.y, p2.y, p3.y) })
    }
  }
  return ut
}
