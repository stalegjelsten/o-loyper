/**
 * Stiplede linjer på skjermkartet, med strekene der OCAD setter dem.
 *
 * MapLibre kan stiple en linje selv, men bare med et fast mønster som begynner
 * i linjas start og gjentar seg til linja tar slutt. Endestrekene blir borte,
 * og mønsteret går ikke opp i lengden: en kort sti blir en hel strek, eller
 * slutter med et halvt mellomrom og en stubb. På et orienteringskart er det
 * nettopp korte stibiter som må leses riktig.
 *
 * Her legges strekene ut på forhånd, med samme mønster som trykk-PDF-en
 * bruker, og hver stiplet linje blir en samling av strekbiter. Laget tegner
 * dem så som hele linjer.
 *
 * Mellomrommene krymper med zoomen. En sti har mellomrom på 0,3–0,4 mm, og når
 * kartet er zoomet ut, blir de mindre enn en piksel og forsvinner: stien ser
 * ut som en sammenhengende strek. Strekene legges derfor ut i flere trinn
 * (`TRINN`), med større mellomrom og lengre streker for hvert trinn, og laget
 * deles i ett lag per trinn med zoomgrenser der mellomrommet blir for lite å
 * se. Da er det heller ikke etter normen, men det ser stiplet ut.
 */
import type { Feature, FeatureCollection, MultiLineString, Position } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import type { OcadKoordinat } from './kartsymboler'
import { pikslerPerKartmmVedZoom0 } from './geo'
import { ocadPolylinjer, punktVed } from './trykk/bane'
import type { Polylinje } from './trykk/bane'
import { SKARP_SVING, harMellomrom, linjestreker, mønstermål } from './trykk/strekmonster'
import type { Mønstermål, OcadStrekmål } from './trykk/strekmonster'

/**
 * Trinnene stiplingen legges ut i: hvor mange ganger mellomrommet forstørres.
 * Strekene forlenges med kvadratroten, så linja ser mer stiplet ut jo lenger
 * ut man zoomer, uten at strekene blir urimelig lange.
 */
export const TRINN = [1, 2, 4] as const

/** Det minste et mellomrom kan være på skjermen og fortsatt synes, i CSS-piksler. */
const SYNLIG_MELLOMROM = 1.25

/** Egenskapen som sier hvilket trinn en strekbit hører til. */
export const TRINNEGENSKAP = 'stipl'

/** Mønsteret i et trinn: mellomrommene ganget med `k`, strekene med √k. */
export function grovere(m: Mønstermål, k: number): Mønstermål {
  if (k === 1) return m
  const r = Math.sqrt(k)
  return {
    ...m,
    hoved: m.hoved * r,
    ende: m.ende * r,
    mellomrom: m.mellomrom * k,
    sekundært: m.sekundært * k,
    endemellomrom: m.endemellomrom * k,
  }
}

/**
 * Svingen som er for skarp til et mellomrom i et trinn. I de grove trinnene er
 * mellomrommene store på kartet, men små på skjermen, og en krapp formlinje
 * ville ellers mistet nesten alle.
 */
export function svingTerskel(k: number): number {
  return Math.min(SKARP_SVING * Math.sqrt(k), (100 * Math.PI) / 180)
}

/** Mellomrommet som må synes for at linja skal se stiplet ut, i millimeter. */
function minsteMellomrom(m: Mønstermål): number {
  if (m.mellomrom > 0) return m.mellomrom
  return Math.max(m.sekundært, m.endemellomrom)
}

/**
 * Zoomnivåene der trinnene skiftes, for et mønster: trinn i brukes fra
 * grense i og oppover, til grense i − 1. Det siste trinnet har ingen nedre
 * grense.
 */
export function trinngrenser(m: Mønstermål, målestokk: number): number[] {
  const g = minsteMellomrom(m)
  const z0 = pikslerPerKartmmVedZoom0(målestokk)
  return TRINN.map((k) => Math.log2(SYNLIG_MELLOMROM / (g * k * z0)))
}

/** OCADs objekttype for linjer. */
const LINJEOBJEKT = 2
/** OCADs symboltype for linjer. */
const LINJESYMBOL = 2

export interface KartstrekSymbol extends OcadStrekmål {
  symNum: number
  type: number
  doubleLine?: { dblMode?: number } | null
}

export interface KartstrekObjekt {
  sym: number
  objType: number
  coordinates: OcadKoordinat[]
}

/**
 * Bytter ut geometrien til stiplede linjer med strekbitene, og tar bort
 * MapLibre-stiplingen fra lagene deres.
 *
 * `features` er det ocad2geojson laget av `objects`: objekt nummer i har id
 * i + 1. `tilKart` regner et punkt i kart-millimeter om til koordinatene
 * GeoJSON-dataene står i. Arbeidet gjøres på plass. `målestokk` trengs bare
 * for å dele lagene i trinn; uten den står laget som ett.
 */
export function leggUtKartstreker(
  objects: KartstrekObjekt[],
  symbols: KartstrekSymbol[],
  features: FeatureCollection,
  style: LayerSpecification[],
  tilKart: (x: number, y: number) => Position,
  målestokk?: number,
): void {
  const stiplede = new Map<number, ReturnType<typeof mønstermål>>()
  for (const s of symbols) {
    if (s.type !== LINJESYMBOL) continue
    // En dobbeltlinje tegnes med sitt eget mønster, fra andre mål.
    if ((s.doubleLine?.dblMode ?? 0) > 0) continue
    const mål = mønstermål(s)
    if (harMellomrom(mål)) stiplede.set(s.symNum, mål)
  }
  if (stiplede.size === 0) return

  const linjer = new Map<number, Feature>()
  for (const f of features.features) {
    if (f.geometry?.type !== 'LineString' || typeof f.id !== 'number') continue
    if (f.properties && 'element' in f.properties) continue
    if (!stiplede.has(f.properties?.sym)) continue
    linjer.set(f.id, f)
  }

  objects.forEach((o, i) => {
    if (o.objType !== LINJEOBJEKT) return
    const mål = stiplede.get(o.sym)
    const f = linjer.get(i + 1)
    if (!mål || !f) return
    const polylinjer = ocadPolylinjer(o.coordinates)
    const trinn = TRINN.map((k) => {
      const m = grovere(mål, k)
      const skarp = svingTerskel(k)
      const biter: Position[][] = []
      let helt = true
      for (const p of polylinjer) {
        const ut = linjestreker(p, m, skarp)
        if (ut.helt) biter.push(punkter(p, 0, Infinity, tilKart, 1).pos)
        else {
          helt = false
          let indeks = 1
          for (const [a, b] of ut.streker) {
            const r = punkter(p, a, b, tilKart, indeks)
            biter.push(r.pos)
            indeks = r.neste
          }
        }
      }
      return { helt, biter }
    })
    // Ingen mellomrom å vise: linja står som ocad2geojson laget den, og
    // tegnes i alle trinn.
    if (trinn[0]!.helt) return
    const geometri = (t: (typeof trinn)[number]): MultiLineString => ({
      type: 'MultiLineString',
      coordinates: t.biter,
    })
    const egenskaper = f.properties ?? {}
    TRINN.forEach((k, j) => {
      const g = geometri(trinn[j]!)
      if (j === 0) {
        f.geometry = g
        f.properties = { ...egenskaper, [TRINNEGENSKAP]: k }
      } else {
        features.features.push({
          type: 'Feature',
          id: f.id,
          properties: { ...egenskaper, [TRINNEGENSKAP]: k },
          geometry: g,
        })
      }
    })
  })

  // Hvert lag deles i ett lag per trinn, med zoomgrensene der mellomrommet
  // blir for lite. Linjer uten trinn (som ikke har noen mellomrom) tegnes i
  // alle.
  for (let i = style.length - 1; i >= 0; i--) {
    const layer = style[i]!
    if (layer.type !== 'line' || !layer.paint) continue
    const sym = Number(/^symbol-(\d+)$/.exec(layer.id)?.[1])
    const mål = stiplede.get(sym)
    if (!mål) continue
    delete (layer.paint as Record<string, unknown>)['line-dasharray']
    if (!målestokk) continue
    // MapLibre godtar bare zoomgrenser mellom 0 og 24.
    const grenser = trinngrenser(mål, målestokk).map((z) => Math.min(24, Math.max(0, z)))
    const lag = TRINN.map((k, j): LayerSpecification => {
      const iTrinn = [
        'any',
        ['!', ['has', TRINNEGENSKAP]],
        ['==', ['get', TRINNEGENSKAP], k],
      ]
      const kopi = {
        ...layer,
        id: j === 0 ? layer.id : `${layer.id}-stipl${k}`,
        paint: { ...layer.paint },
        filter: (layer.filter ? ['all', layer.filter, iTrinn] : iTrinn) as never,
      } as LayerSpecification & { minzoom?: number; maxzoom?: number }
      if (j < TRINN.length - 1) kopi.minzoom = Math.max(grenser[j]!, layer.minzoom ?? 0)
      if (j > 0) kopi.maxzoom = Math.min(grenser[j - 1]!, layer.maxzoom ?? 24)
      return kopi
    })
    style.splice(i, 1, ...lag)
  }
}

/** Biten av linja mellom to lengder, som kartkoordinater. */
function punkter(
  p: Polylinje,
  fra: number,
  til: number,
  tilKart: (x: number, y: number) => Position,
  startIndeks: number,
): { pos: Position[]; neste: number } {
  const total = p.s[p.s.length - 1]!
  const a = Math.max(fra, 0)
  const b = Math.min(til, total)
  const ut: Position[] = []
  const start = punktVed(p, a)
  ut.push(tilKart(start.x, start.y))
  let i = startIndeks
  while (i < p.s.length && p.s[i]! <= a) i++
  while (i < p.s.length && p.s[i]! < b) {
    ut.push(tilKart(p.x[i]!, p.y[i]!))
    i++
  }
  const slutt = punktVed(p, b)
  ut.push(tilKart(slutt.x, slutt.y))
  return { pos: ut, neste: i }
}
