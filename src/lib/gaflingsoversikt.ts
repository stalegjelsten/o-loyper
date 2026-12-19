/**
 * Strekkene i oversikten over alle gaflingene i en løype.
 *
 * Tegnes alle variantene av en gaflet løype på ett kart, ligger strekkene
 * oppå hverandre på måter de aldri gjør i én variant: en sløyfe går ut og
 * hjem langs samme linje, og et strekk i én grein går tvers gjennom ringen
 * til en post i en annen. Her legges strekkene som løypeleggeren ikke selv
 * har knekt, slik at de kan leses:
 *
 * - Går et strekk gjennom ringen til en annen post i løypa, legges det i en
 *   slak bue utenom — hele strekket, så det ikke ser ut som det går innom
 *   posten. Går ikke det (posten står for nær en av endene, eller buen ville
 *   truffet andre poster), går strekket rett fram med en liten bue rundt
 *   ringen, som «Bue rundt post».
 * - Løpes samme strekk begge veier, bues de to til hver sin side, så begge
 *   synes.
 *
 * Krysningene kuttes etterpå av tegneren (`kuttKryssinger`), som ellers.
 * Buene er vanlige knekkpunkter, så alt som tegner et strekk, tegner dem
 * likt. De lagres aldri: løypefila har strekkene slik løypeleggeren la dem.
 */

import { banelengde, legNøkkel, projiser, utsnitt } from './legs'
import type { Control, Leg, Punkt } from './types'

export interface Oversiktsmål {
  /**
   * Hvor nær midten av en post et strekk kan gå før det må utenom, i
   * kartfilas millimeter: ringen, streken og lufta ved den.
   */
  fri: (post: Control) => number
  /** Der posten står. Uten den plassen i løypefila. */
  posisjon?: (post: Control) => Punkt
}

const sammeSted = (p: Punkt, q: Punkt) => Math.hypot(p.x - q.x, p.y - q.y) < 0.01

/** Høyeste pil på en bue, som andel av avstanden mellom postene. */
const STØRSTE_PIL = 0.3
/** Vinkelen mellom knekkpunktene i en bue. */
const BUESTEG = (6 * Math.PI) / 180

/**
 * Strekkene i oversikten, med buene lagt inn som knekkpunkter. Strekk som
 * ikke trenger noe, og strekk løypeleggeren har knekt, er de samme som inn.
 */
export function oversiktsstrekk(
  poster: Control[],
  strekkPar: { fromId: string; toId: string }[],
  legs: Map<string, Leg>,
  mål: Oversiktsmål,
): Map<string, Leg> {
  const posisjon = mål.posisjon ?? ((c: Control) => ({ x: c.x, y: c.y }))
  const perId = new Map(poster.map((c) => [c.id, c]))
  const hindre = poster
    .filter((c) => c.kind === 'normal' || c.kind === 'start' || c.kind === 'finish' || c.kind === 'map-exchange')
    .map((c) => ({ id: c.id, p: posisjon(c), fri: mål.fri(c) }))
  const par = new Set(strekkPar.map((s) => legNøkkel(s.fromId, s.toId)))
  const rett = (fraId: string, tilId: string) => (legs.get(legNøkkel(fraId, tilId))?.bends.length ?? 0) === 0

  const ut = new Map(legs)
  for (const { fromId, toId } of strekkPar) {
    const fra = perId.get(fromId)
    const til = perId.get(toId)
    if (!fra || !til || !rett(fromId, toId)) continue
    const a = posisjon(fra)
    const b = posisjon(til)
    const lengde = Math.hypot(b.x - a.x, b.y - a.y)
    if (lengde < 1e-6) continue
    const friFra = mål.fri(fra)
    const friTil = mål.fri(til)
    if (lengde <= friFra + friTil) continue
    const andre = hindre.filter(
      (h) => h.id !== fromId && h.id !== toId && !sammeSted(h.p, a) && !sammeSted(h.p, b),
    )
    // Bare det som tegnes av strekket, teller: det slutter ved ringene i hver
    // ende. Da kan strekket også komme inn til en post fra siden, når ringen
    // til en annen post står inntil den.
    const iVeien = (bane: Punkt[]) => {
      const synlig = utsnitt(bane, friFra, banelengde(bane) - friTil)
      return andre.filter((h) => projiser(synlig, h.p).avstand < h.fri - 1e-6)
    }
    const beggeVeier = par.has(legNøkkel(toId, fromId)) && rett(toId, fromId)
    const treff = iVeien([a, b])
    if (treff.length === 0 && !beggeVeier) continue

    const bends = beggeVeier
      ? tilSiden(a, b, lengde, minstePil(friFra, friTil, lengde), iVeien)
      : (slakBue(a, b, lengde, iVeien) ?? rundtRingene(a, b, treff))
    if (bends.length === 0) continue
    // Tegneren korter strekket inn fra postens midte mot det første
    // knekkpunktet. Buen går helt inn til midten, så knekkpunktene inne i
    // ringene må bort: de første og siste som står igjen, ligger der buen
    // krysser ringen.
    const hel = [a, ...bends, b]
    const synlig = utsnitt(hel, friFra, banelengde(hel) - friTil)
    const leg = legs.get(legNøkkel(fromId, toId))
    ut.set(legNøkkel(fromId, toId), {
      fromId,
      toId,
      merking: 'ingen',
      ...leg,
      bends: synlig,
    })
  }
  return ut
}

/** Pila som skiller to strekk mellom de samme postene: synlig, men ikke en omvei. */
function minstePil(friFra: number, friTil: number, lengde: number): number {
  const fri = Math.min(friFra, friTil)
  return Math.min(Math.max(0.12 * lengde, 0.45 * fri), 0.9 * fri)
}

/**
 * Buen til venstre for løperetningen, for et strekk som løpes begge veier
 * (det andre får da den andre siden). Pila økes til buen går klar av andre
 * poster, om det går; ellers står den minste.
 */
function tilSiden(
  a: Punkt,
  b: Punkt,
  lengde: number,
  pil: number,
  iVeien: (bane: Punkt[]) => unknown[],
): Punkt[] {
  for (let s = pil; s <= STØRSTE_PIL * lengde; s += pil / 2) {
    const bue = buepunkter(a, b, s)
    if (iVeien([a, ...bue, b]).length === 0) return bue
  }
  return buepunkter(a, b, pil)
}

/** Den slakeste buen fra a til b som går klar av alle postene, eller `null`. */
function slakBue(
  a: Punkt,
  b: Punkt,
  lengde: number,
  iVeien: (bane: Punkt[]) => unknown[],
): Punkt[] | null {
  const steg = Math.max(lengde / 80, 0.05)
  for (let s = steg; s <= STØRSTE_PIL * lengde; s += steg) {
    for (const side of [1, -1]) {
      const bue = buepunkter(a, b, side * s)
      if (iVeien([a, ...bue, b]).length === 0) return bue
    }
  }
  return null
}

/**
 * Knekkpunktene langs sirkelbuen fra a til b med pila `pil` (positiv til
 * venstre for retningen fra a til b), uten endene.
 */
export function buepunkter(a: Punkt, b: Punkt, pil: number): Punkt[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengde = Math.hypot(dx, dy)
  const s = Math.abs(pil)
  if (lengde === 0 || s < 1e-9) return []
  const side = Math.sign(pil)
  const nx = (-dy / lengde) * side
  const ny = (dx / lengde) * side
  const radius = (lengde * lengde) / (8 * s) + s / 2
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  // Sentrum ligger på den andre siden av korden enn toppen av buen.
  const cx = mx + nx * (s - radius)
  const cy = my + ny * (s - radius)
  const v0 = Math.atan2(a.y - cy, a.x - cx)
  const v1 = Math.atan2(b.y - cy, b.x - cx)
  // Pila er under halve korden, så buen er den korte veien rundt.
  const sveip = Math.atan2(Math.sin(v1 - v0), Math.cos(v1 - v0))
  const n = Math.max(6, Math.ceil(Math.abs(sveip) / BUESTEG))
  const ut: Punkt[] = []
  for (let k = 1; k < n; k++) {
    const v = v0 + (sveip * k) / n
    ut.push({ x: cx + radius * Math.cos(v), y: cy + radius * Math.sin(v) })
  }
  return ut
}

/**
 * Rett fram, med en bue rundt hver ring strekket går gjennom — på den siden
 * linja alt ligger nærmest, som `bueRundtPost` i loypelegging.ts.
 */
function rundtRingene(a: Punkt, b: Punkt, treff: { p: Punkt; fri: number }[]): Punkt[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const A = dx * dx + dy * dy
  const buer: { t: number; punkter: Punkt[] }[] = []
  let forrige = 0
  const langs = (h: { p: Punkt }) => ((h.p.x - a.x) * dx + (h.p.y - a.y) * dy) / A
  for (const h of [...treff].sort((x, y) => langs(x) - langs(y))) {
    const fx = a.x - h.p.x
    const fy = a.y - h.p.y
    const B = 2 * (fx * dx + fy * dy)
    const C = fx * fx + fy * fy - h.fri * h.fri
    const disk = B * B - 4 * A * C
    if (disk <= 0) continue
    const t0 = (-B - Math.sqrt(disk)) / (2 * A)
    const t1 = (-B + Math.sqrt(disk)) / (2 * A)
    // Ringer som går inn i hverandre: den første får buen.
    if (t0 <= forrige || t1 >= 1) continue
    const v0 = Math.atan2(fy + t0 * dy, fx + t0 * dx)
    const v1 = Math.atan2(fy + t1 * dy, fx + t1 * dx)
    let sveip = Math.atan2(Math.sin(v1 - v0), Math.cos(v1 - v0))
    // Rett gjennom midten: venstre side i løperetningen.
    if (Math.abs(Math.abs(sveip) - Math.PI) < 1e-9) sveip = -Math.PI
    const n = Math.max(2, Math.ceil(Math.abs(sveip) / ((20 * Math.PI) / 180)))
    const steg = sveip / n
    const ytre = h.fri / Math.cos(steg / 2)
    const punkter: Punkt[] = []
    for (let k = 0; k <= n; k++) {
      const v = v0 + k * steg
      const r = k === 0 || k === n ? h.fri : ytre
      punkter.push({ x: h.p.x + r * Math.cos(v), y: h.p.y + r * Math.sin(v) })
    }
    buer.push({ t: t0, punkter })
    forrige = t1
  }
  return buer.flatMap((x) => x.punkter)
}

/** Lengden av hver arm i pila, som andel av postringens diameter. */
export const PILARM_ANDEL = 0.3

/**
 * Pila som viser løperetningen på et strekk i oversikten: en vinkel (›) midt
 * på den lengste biten som tegnes, med spissen i retningen strekket løpes.
 * Gir de tre punktene (arm, spiss, arm), eller `null` når ingen bit er lang
 * nok til at pila får plass med strek på begge sider.
 */
export function strekkpil(biter: Punkt[][], arm: number): Punkt[] | null {
  let lengst: Punkt[] | null = null
  let lengde = 0
  for (const bit of biter) {
    if (bit.length < 2) continue
    const l = banelengde(bit)
    if (l > lengde) {
      lengst = bit
      lengde = l
    }
  }
  if (!lengst || arm <= 0 || lengde < 4 * arm) return null
  // Vinkelen står midt på biten: spissen et halvt armlengde forbi midten.
  const dybde = arm * Math.cos(VINKEL)
  const mål = (lengde + dybde) / 2
  let igjen = mål
  for (let i = 1; i < lengst.length; i++) {
    const a = lengst[i - 1]!
    const b = lengst[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l < 1e-9) continue
    if (igjen <= l || i === lengst.length - 1) {
      const t = Math.min(igjen / l, 1)
      const spiss = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      // Retningen langs banen ved spissen, over et stykke like langt som pila,
      // så en bue med tette knekkpunkter ikke vrir den.
      const bak = punktPå(lengst, Math.max(0, mål - dybde))
      const dx = spiss.x - bak.x
      const dy = spiss.y - bak.y
      const d = Math.hypot(dx, dy) || 1
      const ux = dx / d
      const uy = dy / d
      const ben = (side: number) => {
        const c = Math.cos(VINKEL)
        const s = Math.sin(VINKEL) * side
        // Bakover fra spissen, dreid ut til hver side.
        return { x: spiss.x - arm * (ux * c - uy * s), y: spiss.y - arm * (uy * c + ux * s) }
      }
      return [ben(1), spiss, ben(-1)]
    }
    igjen -= l
  }
  return null
}

/** Halve åpningen i pila. */
const VINKEL = (35 * Math.PI) / 180

function punktPå(bane: Punkt[], s: number): Punkt {
  let igjen = s
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const b = bane[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (igjen <= l && l > 0) return { x: a.x + ((b.x - a.x) * igjen) / l, y: a.y + ((b.y - a.y) * igjen) / l }
    igjen -= l
  }
  return bane[bane.length - 1]!
}
