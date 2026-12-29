/**
 * Buene rundt poster i knekkpunktene til et strekk.
 *
 * `bueRundtPost` legger dem som vanlige knekkpunkter, så de tegnes likt overalt
 * og står i løypefila. De er bare tegning: løperen går ikke rundt ringen. Den
 * som måler strekket (`utenBuer`), eller tegner det på et kart uten posten
 * (`strekkPåKartet`), må derfor kjenne dem igjen.
 */
// Endelsen står med vilje, som i klypeo.ts: serveren måler løypene også.
import type { Control, Leg, Punkt } from './types.ts'

/** En bue rundt en post i knekkpunktene til et strekk. */
export interface Bue {
  postId: string
  /** Plassene i `Leg.bends`. */
  plasser: number[]
}

/** Avvik fra sirkelen som tåles, i kartets millimeter: koordinatene i en fil er avrundet. */
const SLINGRING_MM = 0.03
/** Og i vinkelen mellom to punkter, i radianer. */
const SLINGRING_VINKEL = 0.03
/** `bueRundtPost` legger punktene med høyst 20° imellom. */
const STØRSTE_STEG = (21 * Math.PI) / 180

/**
 * Lengden på buen rundt `sentrum` som begynner i `punkter[fra]`, eller 0.
 *
 * Mønsteret er det `bueRundtPost` legger: like store steg rundt posten, med
 * endene på sirkelen og punktene mellom dem litt utenfor. Knekk lagt for hånd
 * ser ikke slik ut, og en bue noen har dratt i, er deres egen.
 */
function buelengde(punkter: readonly Punkt[], fra: number, sentrum: Punkt): number {
  const avstand = (p: Punkt) => Math.hypot(p.x - sentrum.x, p.y - sentrum.y)
  const vinkel = (a: Punkt, b: Punkt) => {
    const v = Math.atan2(b.y - sentrum.y, b.x - sentrum.x) - Math.atan2(a.y - sentrum.y, a.x - sentrum.x)
    return Math.atan2(Math.sin(v), Math.cos(v))
  }
  const [første, andre] = [punkter[fra], punkter[fra + 1]]
  if (!første || !andre) return 0
  const radius = avstand(første)
  const steg = vinkel(første, andre)
  if (radius < 0.1 || Math.abs(steg) > STØRSTE_STEG || Math.abs(steg) < 1e-3) return 0
  const ytre = radius / Math.cos(steg / 2)
  let sum = steg
  for (let i = fra + 1; i < punkter.length; i++) {
    const p = punkter[i]!
    if (i > fra + 1) {
      const v = vinkel(punkter[i - 1]!, p)
      if (Math.abs(v - steg) > SLINGRING_VINKEL) return 0
      sum += v
      if (Math.abs(sum) > Math.PI + 0.1) return 0
    }
    const r = avstand(p)
    const n = i - fra + 1
    // Med små steg er punktene på og utenfor sirkelen nesten like langt ute.
    // Da er den lengste rekka buen.
    const neste = punkter[i + 1]
    const videre =
      neste && Math.abs(vinkel(p, neste) - steg) <= SLINGRING_VINKEL && Math.abs(r - ytre) <= SLINGRING_MM
    if (n >= 3 && Math.abs(r - radius) <= SLINGRING_MM && !videre) return n
    if (Math.abs(r - ytre) > SLINGRING_MM) return 0
  }
  return 0
}

/**
 * Buene i et strekk. Går det utenom to poster som står tett, kan den ene buen
 * ligge inne i den andre: den som ble lagt sist, finnes først og løftes ut.
 */
export function buerIStrekket(leg: Leg, poster: readonly Control[]): Bue[] {
  if (leg.bends.length < 3) return []
  const mulige = poster.filter(
    (c) => (c.kind === 'normal' || c.kind === 'start' || c.kind === 'finish') && c.id !== leg.fromId && c.id !== leg.toId,
  )
  const ut: Bue[] = []
  let igjen = leg.bends.map((_, i) => i)
  for (let funnet = true; funnet && igjen.length >= 3; ) {
    funnet = false
    const punkter = igjen.map((i) => leg.bends[i]!)
    for (let i = 0; i + 2 < punkter.length && !funnet; i++) {
      for (const c of mulige) {
        const n = buelengde(punkter, i, c)
        if (n === 0) continue
        const plasser = igjen.slice(i, i + n)
        ut.push({ postId: c.id, plasser })
        igjen = igjen.filter((x) => !plasser.includes(x))
        funnet = true
        break
      }
    }
  }
  return ut
}

/** Buene som er funnet, per postliste og strekk: ingen av dem endres på stedet. */
const bueminne = new WeakMap<Control[], WeakMap<Leg, Bue[]>>()

export function buerI(leg: Leg, poster: Control[]): Bue[] {
  let perLeg = bueminne.get(poster)
  if (!perLeg) bueminne.set(poster, (perLeg = new WeakMap()))
  let buer = perLeg.get(leg)
  if (!buer) perLeg.set(leg, (buer = buerIStrekket(leg, poster)))
  return buer
}

/**
 * Strekket slik det måles: uten buene rundt postene det går gjennom. Knekk
 * løypeleggeren har lagt selv, er med, for de sier hvor løypa går.
 */
export function utenBuer<L extends Leg | undefined>(leg: L, poster: Control[]): L {
  if (!leg || leg.bends.length < 3) return leg
  const buer = buerI(leg, poster)
  if (buer.length === 0) return leg
  const bort = new Set(buer.flatMap((b) => b.plasser))
  return { ...leg, bends: leg.bends.filter((_, i) => !bort.has(i)) }
}
