/**
 * Shift gir rette linjer i alle redigererne (Kart, Løyper og Utskrift): et
 * stykke som tegnes eller et punkt som dras, legges vannrett, loddrett eller
 * på 45°.
 */

export interface Xy {
  x: number
  y: number
}

const STEG = Math.PI / 4

/**
 * `til` lagt vannrett, loddrett eller på 45° ut fra `fra`, i den av de åtte
 * retningene pekeren ligger nærmest. Punktet legges rett ut for pekeren
 * (projisert på retningen), så det følger musa langs linja.
 */
export function rettRetning(fra: Xy, til: Xy): Xy {
  const dx = til.x - fra.x
  const dy = til.y - fra.y
  if (dx === 0 && dy === 0) return { x: fra.x, y: fra.y }
  const v = Math.round(Math.atan2(dy, dx) / STEG) * STEG
  // Rene akser regnes uten trigonometri, så de blir helt rette.
  const cos = Math.abs(Math.cos(v)) < 1e-9 ? 0 : Math.cos(v)
  const sin = Math.abs(Math.sin(v)) < 1e-9 ? 0 : Math.sin(v)
  if (sin === 0) return { x: til.x, y: fra.y }
  if (cos === 0) return { x: fra.x, y: til.y }
  const t = dx * cos + dy * sin
  return { x: fra.x + t * cos, y: fra.y + t * sin }
}

/**
 * Et punkt som dras med Shift, rettet inn mot naboene sine i linja eller
 * flata, så minst ett av stykkene inn til det blir vannrett, loddrett eller
 * 45°.
 *
 * Det stykket som trenger minst flytting, rettes. Er punktet nær hjørnet der
 * begge stykkene blir vannrette eller loddrette (innen `hjørneRadius`),
 * legges det i hjørnet. Uten naboer flyttes det bare rett ut fra `start`.
 */
export function rettMotNaboer(
  naboer: readonly Xy[],
  rå: Xy,
  start: Xy,
  hjørneRadius = 0,
): Xy {
  if (naboer.length === 0) return rettRetning(start, rå)
  const avstand = (p: Xy) => Math.hypot(p.x - rå.x, p.y - rå.y)
  const nærmest = (kandidater: Xy[]) =>
    kandidater.reduce((best, p) => (avstand(p) < avstand(best) ? p : best))
  if (naboer.length >= 2 && hjørneRadius > 0) {
    const [a, b] = naboer as [Xy, Xy]
    const hjørne = nærmest([
      { x: a.x, y: b.y },
      { x: b.x, y: a.y },
    ])
    if (avstand(hjørne) <= hjørneRadius) return hjørne
  }
  return nærmest(naboer.map((n) => rettRetning(n, rå)))
}
