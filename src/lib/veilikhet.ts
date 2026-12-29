/**
 * Hvor like to veier mellom de samme postene er. Brukes både av arbeideren som
 * finner veivalgene, og av appen, som må kjenne igjen en vei når den er regnet
 * på nytt.
 */
import type { Punkt } from './types'

/** Banen som punkter med høyst `steg` mellom seg, med begge endene. */
export function prøver(bane: readonly Punkt[], steg: number): Punkt[] {
  const ut: Punkt[] = []
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const b = bane[i]!
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / steg))
    for (let k = 0; k < n; k++) ut.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
  }
  const siste = bane[bane.length - 1]
  if (siste) ut.push({ x: siste.x, y: siste.y })
  return ut
}

export function avstandTilBane(bane: readonly Punkt[], p: Punkt): number {
  let best = Infinity
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const dx = bane[i]!.x - a.x
    const dy = bane[i]!.y - a.y
    const l2 = dx * dx + dy * dy
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
    const d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
    if (d < best) best = d
  }
  return best
}

/** Så langt fra hverandre, og over så stor del av veien, to veier må gå for å være ulike. */
export interface Skille {
  avstand: number
  andel: number
}

/** Om en vei skiller seg nok fra en annen til å være et annet valg. */
export function skillerSeg(vei: readonly Punkt[], annen: readonly Punkt[], { avstand, andel }: Skille): boolean {
  const punkter = prøver(vei, Math.max(0.3, avstand / 3))
  return punkter.filter((p) => avstandTilBane(annen, p) > avstand).length >= andel * punkter.length
}
