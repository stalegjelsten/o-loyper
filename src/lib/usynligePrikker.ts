/**
 * Prikker og ringer uten størrelse i symbolene, fjernet fra skjermkartet.
 *
 * Mange kart med ISOM 2000-symbolsettet har «avlang punkthøyde» (113) bygget
 * av den brune formen og to svarte prikker med diameter 0 ved endene. OCAD og
 * trykket (`trykk/ocadTegner.ts`) tegner ingenting for dem. ocad2geojson gir
 * dem radius 1 (`diameter / 2 / 10 || 1`), så de står som to svarte prikker
 * ved siden av hver punkthøyde. Her tas de lagene bort.
 */
import type { LayerSpecification } from 'maplibre-gl'

const RING = 3
const PRIKK = 4

export interface PrikkElement {
  type: number
  diameter?: number
  lineWidth?: number
}

export interface PrikkSymbol {
  symNum: number
  elements?: PrikkElement[]
  primSymElements?: PrikkElement[]
  cornerSymElements?: PrikkElement[]
}

/** Om OCAD ville latt elementet være usynlig. */
function usynlig(e: PrikkElement): boolean {
  const d = e.diameter ?? 0
  if (e.type === PRIKK) return d <= 0
  // Ringens strek ligger innenfor diameteren, som i trykket.
  if (e.type === RING) return d <= 0 || (e.lineWidth ?? 0) <= 0
  return false
}

/** Fjerner lagene til prikker og ringer uten størrelse, på stedet. */
export function fjernUsynligePrikker(
  style: LayerSpecification[],
  symbols: PrikkSymbol[],
): void {
  const etterSymbol = new Map(symbols.map((s) => [s.symNum, s]))
  const beholdt = style.filter((lag) => {
    if (lag.type !== 'circle') return true
    // Elementlagene heter `symbol-<symNum>-<element|prim|corner>-<indeks>`.
    const m = /^symbol-(\d+)-(element|prim|corner)-(\d+)$/.exec(lag.id)
    if (!m) return true
    const s = etterSymbol.get(Number(m[1]))
    const liste =
      m[2] === 'element'
        ? s?.elements
        : m[2] === 'prim'
          ? s?.primSymElements
          : s?.cornerSymElements
    const e = liste?.[Number(m[3])]
    return !e || !usynlig(e)
  })
  style.length = 0
  style.push(...beholdt)
}
