/**
 * Dobbeltlinjene på skjermkartet — veiene — tegnet slik OCAD og trykket gjør.
 *
 * ocad2geojson gjør tre ting galt med en dobbeltlinje:
 *
 * - Hovedlinja under kantene blir borte. Mange kart har veifyllet nettopp der,
 *   som en bred strek i «Vei fyll», og ikke som dobbeltlinjas eget fyll. Uten
 *   den står veien igjen som to tynne kanter med hvitt imellom.
 * - Kantene settes `dblWidth + kant/2` ut fra midten, som om `dblWidth` var
 *   halve bredden. Den er hele bredden mellom kantene: trykket og OCAD setter
 *   kantene `dblWidth/2 + kant/2` ut.
 * - Fyllet, når det er slått på, blir dobbelt så bredt som det skal, med en
 *   bred strek i kantfargen under framfor to kanter.
 *
 * Her byttes lagene til hvert dobbeltlinjesymbol ut med hovedlinja, fyllet og
 * de to kantene, med samme mål som i `trykk/ocadTegner.ts`.
 */
import type { LayerSpecification, LineLayerSpecification } from 'maplibre-gl'

/** OCADs symboltype for linjer. */
const LINJESYMBOL = 2
/** Flagget i `dblFlags` som slår på fyllet mellom kantene. */
const FYLL_PÅ = 1

export interface DobbeltlinjeSymbol {
  symNum: number
  type: number
  lineColor?: number
  lineWidth?: number
  mainLength?: number
  mainGap?: number
  doubleLine?: {
    dblMode: number
    dblFlags: number
    dblFillColor: number
    dblLeftColor: number
    dblRightColor: number
    dblWidth: number
    dblLeftWidth: number
    dblRightWidth: number
    dblLength: number
    dblGap: number
  } | null
}

export interface DobbeltlinjeFarge {
  rgb: string
  renderOrder: number
}

type Lag = LayerSpecification & { metadata?: { sort?: number } }

/**
 * Bytter ut lagene til dobbeltlinjesymbolene i `style`, på plass.
 *
 * `skala` er ocad2geojsons skalafaktor (kartets målestokk / 15 000), slik at
 * bredder og forskyvninger regnes om på samme måte som i resten av stilen.
 */
export function rettDobbeltlinjer(
  style: LayerSpecification[],
  symbols: DobbeltlinjeSymbol[],
  colors: DobbeltlinjeFarge[],
  skala: number,
): void {
  const dobbel = new Map<number, DobbeltlinjeSymbol>()
  for (const s of symbols) {
    if (s.type === LINJESYMBOL && (s.doubleLine?.dblMode ?? 0) > 0) dobbel.set(s.symNum, s)
  }
  if (dobbel.size === 0) return

  const ut: Lag[] = []
  const ferdig = new Set<number>()
  for (const layer of style as Lag[]) {
    const sym = Number(/^symbol-(\d+)(?:_fill|_\d+)?$/.exec(layer.id)?.[1])
    const s = dobbel.get(sym)
    if (!s || layer.type !== 'line') {
      ut.push(layer)
      continue
    }
    if (ferdig.has(sym)) continue
    ferdig.add(sym)
    ut.push(...dobbeltlinjelag(layer as LineLayerSpecification & Lag, s, colors, skala))
  }

  // Lagene står sortert etter fargenes plass i fargetabellen, og de nye lagene
  // har fått sine egne farger. Sorteringen er stabil, så resten står som før.
  ut.sort((a, b) => (b.metadata?.sort ?? 0) - (a.metadata?.sort ?? 0))
  style.length = 0
  style.push(...ut)
}

function dobbeltlinjelag(
  mal: LineLayerSpecification & Lag,
  s: DobbeltlinjeSymbol,
  colors: DobbeltlinjeFarge[],
  skala: number,
): Lag[] {
  const d = s.doubleLine!
  const id = `symbol-${s.symNum}`
  const lag: Lag[] = []

  const strek = (
    lagId: string,
    bredde: number,
    farge: number,
    stipling: [number, number] | null,
    forskyvning = 0,
  ) => {
    const c = colors[farge]
    if (bredde <= 0 || !c) return
    const b = (bredde / 10) * skala
    const paint: LineLayerSpecification['paint'] = {
      'line-color': c.rgb,
      'line-width': eksp(b),
    }
    // MapLibre måler stiplingen i linjebredder.
    if (stipling && stipling[0] > 0 && stipling[1] > 0) {
      paint['line-dasharray'] = [stipling[0] / (10 * b), stipling[1] / (10 * b)]
    }
    if (forskyvning !== 0) paint['line-offset'] = eksp((forskyvning / 10) * skala)
    lag.push({
      ...mal,
      id: lagId,
      paint,
      metadata: { ...mal.metadata, sort: c.renderOrder },
    } as Lag)
  }

  // Hovedlinja ligger under, og er ofte selve veifyllet.
  strek(
    id,
    s.lineWidth ?? 0,
    s.lineColor ?? -1,
    [s.mainLength ?? 0, s.mainGap ?? 0],
  )
  const dblStipling: [number, number] = [d.dblLength, d.dblGap]
  if (d.dblFlags & FYLL_PÅ) {
    strek(`${id}_fill`, d.dblWidth, d.dblFillColor, d.dblMode === 4 ? dblStipling : null)
  }
  // Modus 2 stipler venstre kant, 3 begge. Venstre er negativ forskyvning i
  // MapLibre.
  strek(
    `${id}_0`,
    d.dblLeftWidth,
    d.dblLeftColor,
    d.dblMode >= 2 ? dblStipling : null,
    -(d.dblWidth / 2 + d.dblLeftWidth / 2),
  )
  strek(
    `${id}_1`,
    d.dblRightWidth,
    d.dblRightColor,
    d.dblMode >= 3 ? dblStipling : null,
    d.dblWidth / 2 + d.dblRightWidth / 2,
  )
  return lag
}

/** Samme zoomfunksjon som ocad2geojson bruker: verdien dobles per zoomnivå. */
export function eksp(grunn: number) {
  return {
    type: 'exponential' as const,
    base: 2,
    stops: [
      [0, grunn * Math.pow(2, -15)],
      [24, grunn * Math.pow(2, 9)],
    ] as [number, number][],
  }
}
