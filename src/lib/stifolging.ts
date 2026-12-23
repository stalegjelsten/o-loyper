import type { Kartindeks } from './kartgjenkjenning'
import { projiser } from './legs'
import type { Punkt } from './types'

/**
 * Veien langs stiene mellom to punkter, regnet av kartet.
 *
 * Stiene og veiene i kartindeksen blir et nett: hvert knekkpunkt er en node,
 * linjer som krysser hverandre, møtes der de krysser, og en ende som stopper
 * like ved en annen sti, regnes som koblet til den — på et kart går streken
 * sjelden helt inn til den neste. Korteste vei i nettet er stien.
 */

/** Vei, sti og rydningsgate (IOF 5.1, 5.2 og 5.3). */
const STIER = new Set(['5.1', '5.2', '5.3'])
/** Så langt fra en sti kan et punkt ligge og likevel høre til den. */
export const STI_FANGST_MM = 3
/** Så stort glipp mellom to stier regnes som et kryss. */
const GLIPP_MM = 1
/** En omvei lengre enn dette, ganget med luftlinja, er ikke veien langs stien. */
const MEST_OMVEI = 3
const RUTE_MM = 4
const FORENKLING_MM = 0.12

interface Segment {
  a: number
  b: number
  /** Nodene som er lagt inn på segmentet, med plassen 0–1. */
  på: { t: number; node: number }[]
}

const avstand = (a: Punkt, b: Punkt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Stiene som går innom boksen, som brukne linjer i kartets millimeter. */
function stierI(
  indeks: Kartindeks,
  boks: { minX: number; minY: number; maxX: number; maxY: number },
): Punkt[][] {
  const ut: Punkt[][] = []
  for (let i = 0; i < indeks.start.length; i++) {
    const s = indeks.symboler[indeks.symIdx[i]!]
    if (!s || s.rolle !== 'linje' || !STIER.has(s.iof)) continue
    const o = i * 4
    if (
      indeks.bbox[o]! > boks.maxX ||
      indeks.bbox[o + 2]! < boks.minX ||
      indeks.bbox[o + 1]! > boks.maxY ||
      indeks.bbox[o + 3]! < boks.minY
    ) {
      continue
    }
    const linje: Punkt[] = []
    for (let k = 0; k < indeks.antall[i]!; k++) {
      const j = indeks.start[i]! + 2 * k
      linje.push({ x: indeks.koord[j]!, y: indeks.koord[j + 1]! })
    }
    if (linje.length > 1) ut.push(linje)
  }
  return ut
}

/** Avstanden fra punktet til nærmeste sti, eller `null` når det ikke er noen innenfor. */
export function avstandTilSti(indeks: Kartindeks, p: Punkt, innenfor = STI_FANGST_MM): number | null {
  const boks = { minX: p.x - innenfor, minY: p.y - innenfor, maxX: p.x + innenfor, maxY: p.y + innenfor }
  let best = Infinity
  for (const linje of stierI(indeks, boks)) best = Math.min(best, projiser(linje, p).avstand)
  return best <= innenfor ? best : null
}

/**
 * Knekkpunktene langs stien fra `fra` til `til`, uten endene selv. `null` når
 * kartet ikke har noen sti som henger sammen mellom dem.
 */
export function langsStien(indeks: Kartindeks, fra: Punkt, til: Punkt): Punkt[] | null {
  const luft = avstand(fra, til)
  if (luft < 0.01) return []
  const rom = Math.max(15, luft)
  const linjer = stierI(indeks, {
    minX: Math.min(fra.x, til.x) - rom,
    minY: Math.min(fra.y, til.y) - rom,
    maxX: Math.max(fra.x, til.x) + rom,
    maxY: Math.max(fra.y, til.y) + rom,
  })
  if (linjer.length === 0) return null

  const noder: Punkt[] = []
  const segmenter: Segment[] = []
  const ender: { node: number; linje: number }[] = []
  const linjeFor: number[] = []
  linjer.forEach((linje, l) => {
    let forrige = -1
    linje.forEach((p, i) => {
      const node = noder.push(p) - 1
      if (forrige >= 0) {
        segmenter.push({ a: forrige, b: node, på: [] })
        linjeFor.push(l)
      }
      if (i === 0 || i === linje.length - 1) ender.push({ node, linje: l })
      forrige = node
    })
  })

  // Rutenett over segmentene, så bare naboer prøves mot hverandre.
  const ruter = new Map<string, number[]>()
  const iRuter = (minX: number, minY: number, maxX: number, maxY: number, f: (nøkkel: string) => void) => {
    for (let x = Math.floor(minX / RUTE_MM); x <= Math.floor(maxX / RUTE_MM); x++) {
      for (let y = Math.floor(minY / RUTE_MM); y <= Math.floor(maxY / RUTE_MM); y++) f(`${x},${y}`)
    }
  }
  segmenter.forEach((s, i) => {
    const a = noder[s.a]!
    const b = noder[s.b]!
    iRuter(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), (n) => {
      const liste = ruter.get(n)
      if (liste) liste.push(i)
      else ruter.set(n, [i])
    })
  })
  const nær = (p: Punkt, r: number): Set<number> => {
    const ut = new Set<number>()
    iRuter(p.x - r, p.y - r, p.x + r, p.y + r, (n) => ruter.get(n)?.forEach((i) => ut.add(i)))
    return ut
  }

  const kanter: { til: number; vekt: number }[][] = noder.map(() => [])
  const nyNode = (p: Punkt): number => {
    kanter.push([])
    return noder.push(p) - 1
  }
  const kobl = (a: number, b: number) => {
    const vekt = avstand(noder[a]!, noder[b]!)
    kanter[a]!.push({ til: b, vekt })
    kanter[b]!.push({ til: a, vekt })
  }
  /** Punktet på segmentet nærmest `p`. */
  const påSegment = (i: number, p: Punkt) => {
    const s = segmenter[i]!
    const a = noder[s.a]!
    const b = noder[s.b]!
    const treff = projiser([a, b], p)
    const lengde = avstand(a, b)
    return { avstand: treff.avstand, punkt: treff.punkt, t: lengde > 0 ? treff.langs / lengde : 0 }
  }
  const settPå = (i: number, treff: { punkt: Punkt; t: number }): number => {
    const node = nyNode(treff.punkt)
    segmenter[i]!.på.push({ t: treff.t, node })
    return node
  }

  // Kryss midt på to stier.
  for (const liste of ruter.values()) {
    for (let m = 0; m < liste.length; m++) {
      for (let n = m + 1; n < liste.length; n++) {
        const i = liste[m]!
        const j = liste[n]!
        if (linjeFor[i] === linjeFor[j]) continue
        const [a, b, c, d] = [segmenter[i]!.a, segmenter[i]!.b, segmenter[j]!.a, segmenter[j]!.b].map(
          (k) => noder[k]!,
        ) as [Punkt, Punkt, Punkt, Punkt]
        const nevner = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x)
        if (Math.abs(nevner) < 1e-9) continue
        const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / nevner
        const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / nevner
        if (t < 0 || t > 1 || u < 0 || u > 1) continue
        const punkt = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
        // Samme par kan stå i flere ruter; da er krysset alt lagt inn.
        if (segmenter[i]!.på.some((p) => avstand(noder[p.node]!, punkt) < 1e-6)) continue
        kobl(settPå(i, { punkt, t }), settPå(j, { punkt, t: u }))
      }
    }
  }
  // Ender som stopper like ved en annen sti.
  for (const { node, linje } of ender) {
    const p = noder[node]!
    let best: { i: number; treff: ReturnType<typeof påSegment> } | null = null
    for (const i of nær(p, GLIPP_MM)) {
      if (linjeFor[i] === linje) continue
      const treff = påSegment(i, p)
      if (treff.avstand <= GLIPP_MM && (!best || treff.avstand < best.treff.avstand)) best = { i, treff }
    }
    if (best) kobl(node, settPå(best.i, best.treff))
  }
  // Punktene det gjelder, festes til den nærmeste stien.
  const fest = (p: Punkt): number | null => {
    let best: { i: number; treff: ReturnType<typeof påSegment> } | null = null
    for (const i of nær(p, STI_FANGST_MM)) {
      const treff = påSegment(i, p)
      if (treff.avstand <= STI_FANGST_MM && (!best || treff.avstand < best.treff.avstand)) best = { i, treff }
    }
    return best ? settPå(best.i, best.treff) : null
  }
  const start = fest(fra)
  const slutt = fest(til)
  if (start === null || slutt === null) return null
  for (const s of segmenter) {
    const rekke = [s.a, ...s.på.sort((x, y) => x.t - y.t).map((p) => p.node), s.b]
    for (let i = 1; i < rekke.length; i++) kobl(rekke[i - 1]!, rekke[i]!)
  }

  const vei = kortest(kanter, start, slutt, luft * MEST_OMVEI + 2 * STI_FANGST_MM)
  if (!vei) return null
  const punkter = forenkle([fra, ...vei.map((n) => noder[n]!), til])
  return punkter.slice(1, -1)
}

/** Dijkstra med en haug. `null` når det ikke er noen vei kortere enn `maks`. */
function kortest(kanter: { til: number; vekt: number }[][], start: number, slutt: number, maks: number): number[] | null {
  const best = new Float64Array(kanter.length).fill(Infinity)
  const fra = new Int32Array(kanter.length).fill(-1)
  const haug: [number, number][] = [[0, start]]
  best[start] = 0
  const ut = () => {
    const topp = haug[0]!
    const sist = haug.pop()!
    if (haug.length > 0) {
      haug[0] = sist
      for (let i = 0; ; ) {
        let m = i
        for (const b of [2 * i + 1, 2 * i + 2]) if (b < haug.length && haug[b]![0] < haug[m]![0]) m = b
        if (m === i) break
        ;[haug[i], haug[m]] = [haug[m]!, haug[i]!]
        i = m
      }
    }
    return topp
  }
  while (haug.length > 0) {
    const [d, n] = ut()
    if (d > maks) return null
    if (d > best[n]!) continue
    if (n === slutt) {
      const vei: number[] = []
      for (let k = n; k >= 0; k = fra[k]!) vei.push(k)
      return vei.reverse()
    }
    for (const { til, vekt } of kanter[n]!) {
      const ny = d + vekt
      if (ny >= best[til]!) continue
      best[til] = ny
      fra[til] = n
      haug.push([ny, til])
      for (let i = haug.length - 1; i > 0; ) {
        const p = (i - 1) >> 1
        if (haug[p]![0] <= haug[i]![0]) break
        ;[haug[p], haug[i]] = [haug[i]!, haug[p]!]
        i = p
      }
    }
  }
  return null
}

/** Douglas–Peucker, etter at like punkter på rad er slått sammen. */
function forenkle(inn: Punkt[]): Punkt[] {
  const p = inn.filter((q, i) => i === 0 || avstand(q, inn[i - 1]!) > 0.02)
  // Den siste er punktet selv, og skal stå også når den er lik den forrige.
  if (p.length < 2) return [inn[0]!, inn[inn.length - 1]!]
  p[p.length - 1] = inn[inn.length - 1]!
  const med = new Set([0, p.length - 1])
  const kø: [number, number][] = [[0, p.length - 1]]
  while (kø.length > 0) {
    const [a, b] = kø.pop()!
    let verst = 0
    let hvor = -1
    for (let i = a + 1; i < b; i++) {
      const d = projiser([p[a]!, p[b]!], p[i]!).avstand
      if (d > verst) [verst, hvor] = [d, i]
    }
    if (hvor < 0 || verst <= FORENKLING_MM) continue
    med.add(hvor)
    kø.push([a, hvor], [hvor, b])
  }
  return p.filter((_, i) => med.has(i))
}

