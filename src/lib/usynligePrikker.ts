/**
 * Prikker og ringer uten størrelse i symbolene, fjernet fra skjermkartet.
 *
 * Mange kart med ISOM 2000-symbolsettet har «avlang punkthøyde» (113) bygget
 * av den brune formen og to svarte prikker med diameter 0 ved endene. OCAD og
 * trykket (`trykk/ocadTegner.ts`) tegner ingenting for dem. ocad2geojson gir
 * dem radius 1 (`diameter / 2 / 10 || 1`), så de står som to svarte prikker
 * ved siden av hver punkthøyde. Her tas de lagene bort.
 *
 * Ringene som står, får riktig størrelse (`rettRinger`): ocad2geojson legger
 * streken utenfor diameteren og skalerer ikke strekbredden med målestokken,
 * så et tre på et sprintkart ble en tykk smultring flere ganger for stor.
 */
import type { CircleLayerSpecification, LayerSpecification } from 'maplibre-gl'
import { eksp } from './dobbeltlinjer'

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

/** Elementet et sirkellag fra ocad2geojson er laget av. */
function elementetTil(
  lag: LayerSpecification,
  etterSymbol: Map<number, PrikkSymbol>,
): PrikkElement | undefined {
  if (lag.type !== 'circle') return undefined
  // Elementlagene heter `symbol-<symNum>-<element|prim|corner>-<indeks>`.
  const m = /^symbol-(\d+)-(element|prim|corner)-(\d+)$/.exec(lag.id)
  if (!m) return undefined
  const s = etterSymbol.get(Number(m[1]))
  const liste =
    m[2] === 'element'
      ? s?.elements
      : m[2] === 'prim'
        ? s?.primSymElements
        : s?.cornerSymElements
  return liste?.[Number(m[3])]
}

/** Fjerner lagene til prikker og ringer uten størrelse, på stedet. */
export function fjernUsynligePrikker(
  style: LayerSpecification[],
  symbols: PrikkSymbol[],
): void {
  const etterSymbol = new Map(symbols.map((s) => [s.symNum, s]))
  const beholdt = style.filter((lag) => {
    const e = elementetTil(lag, etterSymbol)
    return !e || !usynlig(e)
  })
  style.length = 0
  style.push(...beholdt)
}

/**
 * Gir ringene i punkt- og linjesymbolene størrelsen OCAD og trykket gir dem,
 * på stedet: diameteren er ytterkanten av ringen, og streken ligger innenfor.
 * MapLibre legger streken utenfor `circle-radius`, så radien er diameteren
 * minus streken, og begge skaleres med målestokken (`skala`, målestokken /
 * 15 000), som i `kartflater.ts`.
 */
export function rettRinger(
  style: LayerSpecification[],
  symbols: PrikkSymbol[],
  skala: number,
): void {
  const etterSymbol = new Map(symbols.map((s) => [s.symNum, s]))
  const bredde = (v: number) => eksp((v / 10) * skala)
  for (const lag of style) {
    const e = elementetTil(lag, etterSymbol)
    if (!e || e.type !== RING || usynlig(e)) continue
    const strek = Math.min(e.lineWidth!, e.diameter! / 2)
    const paint = ((lag as CircleLayerSpecification).paint ??= {})
    paint['circle-radius'] = bredde(e.diameter! / 2 - strek)
    paint['circle-stroke-width'] = bredde(strek)
  }
}
