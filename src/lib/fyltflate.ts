/**
 * Fylte flater på arket (`Kartobjekt.art === 'flate'`) slik de står i .ppen.
 *
 * Purple Pen har rammer og linjer, men ingen fylte flater, og avviser et slag
 * det ikke kjenner. Flaten står derfor som én bred linje som går fram og
 * tilbake over den, tett nok til at den blir fylt; hjørnene står i attributtet
 * `layout-fill`, som er det appen leser.
 */
import type { Punkt } from './types'

/** Bredden på linja som fyller flaten i Purple Pen, i millimeter på arket. */
export const FYLLSTREK_MM = 0.5

/** Om hjørnene svinger samme vei hele veien rundt. */
function konveks(p: Punkt[]): boolean {
  let fortegn = 0
  for (let i = 0; i < p.length; i++) {
    const [a, b, c] = [p[i]!, p[(i + 1) % p.length]!, p[(i + 2) % p.length]!]
    const kryss = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(kryss) < 1e-9) continue
    if (fortegn !== 0 && Math.sign(kryss) !== fortegn) return false
    fortegn = Math.sign(kryss)
  }
  return true
}

/**
 * Linja som fyller flaten med en strek på `bredde` (kartets millimeter). En
 * flate som ikke er konveks, kan ikke fylles med én linje uten å gå utenfor,
 * og får bare omrisset.
 */
export function fyllinje(hjørner: Punkt[], bredde: number): Punkt[] {
  if (hjørner.length < 3 || bredde <= 0) return hjørner
  if (!konveks(hjørner)) return [...hjørner, hjørner[0]!]
  const minY = Math.min(...hjørner.map((p) => p.y))
  const maxY = Math.max(...hjørner.map((p) => p.y))
  // Litt overlapp mellom strekene, så det ikke blir hårfine glipper.
  const rader = Math.max(1, Math.ceil((maxY - minY - bredde) / (bredde * 0.85)) + 1)
  const fra = Math.min((minY + maxY) / 2, minY + bredde / 2)
  const til = Math.max((minY + maxY) / 2, maxY - bredde / 2)
  const ut: Punkt[] = []
  for (let r = 0; r < rader; r++) {
    const y = rader === 1 ? (fra + til) / 2 : fra + ((til - fra) * r) / (rader - 1)
    const x: number[] = []
    hjørner.forEach((a, i) => {
      const b = hjørner[(i + 1) % hjørner.length]!
      if (a.y === b.y || y < Math.min(a.y, b.y) || y > Math.max(a.y, b.y)) return
      x.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
    })
    if (x.length < 2) continue
    // Streken er like bred til sidene der den snur.
    const midt = (Math.min(...x) + Math.max(...x)) / 2
    const v = Math.min(midt, Math.min(...x) + bredde / 2)
    const h = Math.max(midt, Math.max(...x) - bredde / 2)
    ut.push(...(r % 2 === 0 ? [{ x: v, y }, { x: h, y }] : [{ x: h, y }, { x: v, y }]))
  }
  return ut.length >= 2 ? ut : [...hjørner, hjørner[0]!]
}
