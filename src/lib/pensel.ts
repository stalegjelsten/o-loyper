/**
 * Skrapepensel: kart til å trene forenkling, der det hvite skrapes bort med
 * en pensel der kartet skal synes.
 *
 * Et penselstrøk er en korridor (`Kartobjekt.art === 'korridor'`) med
 * `pensel: true`: midtlinja er der pensel gikk, med rette stykker
 * (`kantet`), og bredden er penselen, lik hele veien. Slik blir strøkene én
 * åpning i det hvite sammen med korridorene i løypa, og tegnes likt i kartet,
 * på arket og i .ppen-fila (`lib/korridor.ts`). Det eneste som skiller dem,
 * er at de lages med et drag, og at kartet ikke viser midtlinja eller
 * knottene for hvert punkt.
 *
 * Alt er i kartets millimeter.
 */
import { korridorbredde, type Korridor } from './korridor'
import { endreObjekt, leggTilObjekt, slettObjekt, type Løypeutkast } from './loypelegging'
import type { Kartobjekt, Punkt } from './types'

/** Bredden en ny pensel får, i meter i terrenget. */
export const STANDARD_PENSEL_M = 40

/** Om objektet er et penselstrøk. */
export function erPenselstrøk(o: Kartobjekt): boolean {
  return o.art === 'korridor' && o.pensel === true
}

/** Avstanden fra `p` til stykket `a`–`b`. */
function avstandTilStykke(p: Punkt, a: Punkt, b: Punkt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  let t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Avstanden fra `p` til den nærmeste delen av banen (et punkt er en bane). */
export function avstandTilBane(p: Punkt, bane: readonly Punkt[]): number {
  if (bane.length === 0) return Infinity
  if (bane.length === 1) return Math.hypot(p.x - bane[0]!.x, p.y - bane[0]!.y)
  let min = Infinity
  for (let i = 1; i < bane.length; i++) min = Math.min(min, avstandTilStykke(p, bane[i - 1]!, bane[i]!))
  return min
}

/**
 * Banen med færre punkter, så ingen del av den flytter seg mer enn
 * `toleranse` (Douglas–Peucker). Første og siste punkt står.
 */
export function forenkletBane(bane: readonly Punkt[], toleranse: number): Punkt[] {
  if (bane.length <= 2) return [...bane]
  const behold = new Uint8Array(bane.length)
  behold[0] = 1
  behold[bane.length - 1] = 1
  const stabel: [number, number][] = [[0, bane.length - 1]]
  while (stabel.length > 0) {
    const [i, j] = stabel.pop()!
    let størst = -1
    let k = -1
    for (let m = i + 1; m < j; m++) {
      const d = avstandTilStykke(bane[m]!, bane[i]!, bane[j]!)
      if (d > størst) {
        størst = d
        k = m
      }
    }
    if (k >= 0 && størst > toleranse) {
      behold[k] = 1
      stabel.push([i, k], [k, j])
    }
  }
  return bane.filter((_, i) => behold[i])
}

/**
 * Punktene i et penselstrøk slik de lagres: forenklet så langt det går uten
 * at kanten flytter seg synlig — en tidel av bredden.
 */
export function penselpunkter(bane: readonly Punkt[], bredde: number): Punkt[] {
  const ut = forenkletBane(bane, Math.max(0.02, bredde / 10))
  // Et trykk uten drag blir en flekk. Purple Pen vil ha minst to punkter i
  // en linje, så punktet står to ganger.
  return ut.length === 1 ? [ut[0]!, { ...ut[0]! }] : ut
}

/** Banen med et punkt minst hver `steg`, så den kan deles hvor som helst. */
export function tettereBane(bane: readonly Punkt[], steg: number): Punkt[] {
  if (bane.length < 2 || !(steg > 0)) return [...bane]
  const ut: Punkt[] = [bane[0]!]
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const b = bane[i]!
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / steg))
    for (let j = 1; j <= n; j++) ut.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n })
  }
  return ut
}

/**
 * Det som er igjen av et strøk når viskelæret går langs `bane` med halv
 * bredde `halv`: bitene av midtlinja som ligger utenfor. Et punkt tas bort
 * når åpningen rundt det — en halv strøkbredde — ville nådd inn under
 * viskelæret, så alt viskelæret har vært over, blir hvitt igjen. `null` når
 * viskelæret ikke rører strøket.
 */
export function viskStrøk(strøk: Korridor, bane: readonly Punkt[], halv: number, standard: number): Punkt[][] | null {
  const b = korridorbredde(strøk, 0, standard)
  const grense = halv + b / 2
  const tett = tettereBane(strøk.punkter, Math.max(0.05, Math.min(b, 2 * halv) / 4))
  const borte = tett.map((p) => avstandTilBane(p, bane) < grense)
  if (!borte.some(Boolean)) return null
  const biter: Punkt[][] = []
  let bit: Punkt[] = []
  tett.forEach((p, i) => {
    if (borte[i]) {
      if (bit.length > 0) biter.push(bit)
      bit = []
    } else bit.push(p)
  })
  if (bit.length > 0) biter.push(bit)
  return biter.map((p) => penselpunkter(p, b))
}

/**
 * Visker ut langs `bane` i penselstrøkene med id i `ider`: strøk som
 * viskelæret går tvers over, deles i to, og det som blir borte helt,
 * slettes. De nye bitene får det samme som strøket de kom fra.
 */
export function viskUt(
  utkast: Løypeutkast,
  ider: ReadonlySet<string>,
  bane: readonly Punkt[],
  halv: number,
  standard: number,
): Løypeutkast {
  let u = utkast
  for (const o of utkast.event.objekter ?? []) {
    if (!ider.has(o.id) || !erPenselstrøk(o)) continue
    const biter = viskStrøk(o, bane, halv, standard)
    if (!biter) continue
    if (biter.length === 0) {
      u = slettObjekt(u, o.id)
      continue
    }
    const b = korridorbredde(o, 0, standard)
    const [første, ...resten] = biter
    u = endreObjekt(u, o.id, { punkter: første!, bredder: første!.map(() => b) })
    for (const punkter of resten) {
      const { id: _id, ...felles } = o
      u = leggTilObjekt(u, { ...felles, punkter, bredder: punkter.map(() => b) }).utkast
    }
  }
  return u
}
