import { erKontrollpunkt, type Boks, type Kartobjekt } from './kartobjekt'

/**
 * Hvor hånda til en annen skal peke på det hen har valgt i kartredigereren.
 *
 * Fingeren peker nedenfra, så hånda og navnet ikke dekker objektet: på det
 * nederste punktet som synes. Er ingenting av det på skjermen, er det ingen
 * hånd; da fører navnet i kartet dit (components/Tegnere.tsx).
 */
export function pekepunkt(
  objekter: Kartobjekt[],
  synsfelt: Boks | null,
): { x: number; y: number; punkt: boolean } | null {
  // Litt inn fra kanten, så navnet får plass.
  const luft = synsfelt ? Math.min(synsfelt.maxX - synsfelt.minX, synsfelt.maxY - synsfelt.minY) * 0.06 : 0
  let best: { x: number; y: number; punkt: boolean } | null = null
  for (const o of objekter) {
    for (const p of o.punkter) {
      if (erKontrollpunkt(p)) continue
      if (
        synsfelt &&
        (p.x < synsfelt.minX + luft ||
          p.x > synsfelt.maxX - luft ||
          p.y < synsfelt.minY + luft ||
          p.y > synsfelt.maxY - luft)
      ) {
        continue
      }
      if (!best || p.y < best.y) best = { x: p.x, y: p.y, punkt: o.type === 1 }
    }
  }
  return best
}
