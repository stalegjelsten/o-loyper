import { describe, expect, it } from 'vitest'
import type { Kartobjekt } from './kartobjekt'
import { geometri, kartforskjell, opptelling, type Affin } from './kartforskjell'

let neste = 1
const obj = (sym: number, type: number, punkter: [number, number][], ang = 0): Kartobjekt => ({
  nøkkel: neste++,
  sym,
  type,
  ang,
  punkter: punkter.map(([x, y]) => ({ x, y, xf: 0, yf: 0 })),
})

const sti = obj(505000, 2, [[0, 0], [1000, 0], [2000, 500]])
const stein = obj(206000, 1, [[5000, 5000]], 450)
const myr = obj(308000, 3, [[10000, 0], [12000, 0], [12000, 2000], [10000, 2000]])

describe('kartforskjell', () => {
  it('finner ingen forskjeller mellom like kart, selv i en annen rekkefølge', () => {
    const etter = [myr, sti, stein].map((o) => ({ ...o, nøkkel: o.nøkkel + 100 }))
    expect(kartforskjell([sti, stein, myr], etter)).toEqual([])
  })

  it('melder nye og borte objekter', () => {
    const bekk = obj(304000, 2, [[20000, 0], [21000, 300]])
    const l = kartforskjell([sti, stein, myr], [sti, myr, bekk])
    expect(opptelling(l)).toEqual({ ny: 1, borte: 1, endret: 0 })
    expect(l.find((f) => f.art === 'ny')?.etter?.sym).toBe(304000)
    expect(l.find((f) => f.art === 'borte')?.før?.sym).toBe(206000)
  })

  it('kjenner igjen et flyttet objekt og sier hvor langt', () => {
    const flyttet = obj(206000, 1, [[5100, 5000]], 450)
    const l = kartforskjell([stein], [flyttet], undefined, { målestokk: 10000 })
    expect(l).toHaveLength(1)
    expect(l[0]!.art).toBe('endret')
    expect(l[0]!.hva).toMatch(/^Flyttet 10 m/)
  })

  it('kjenner igjen et nytt symbol på samme sted', () => {
    const navn = new Map([[505000, '505 Sti'], [506000, '506 Utydelig sti']])
    const ny = { ...sti, sym: 506000, nøkkel: 999 }
    const l = kartforskjell([sti], [ny], undefined, { navnFør: navn, navnEtter: navn })
    expect(l).toHaveLength(1)
    expect(l[0]!.hva).toBe('Nytt symbol: 505 Sti → 506 Utydelig sti')
  })

  it('kjenner igjen en ny form', () => {
    const omformet = obj(308000, 3, [[10000, 0], [12500, 0], [12000, 2000], [10000, 2000]])
    const l = kartforskjell([myr], [omformet])
    expect(l.map((f) => f.hva)).toEqual(['Ny form · 308.0'])
  })

  it('sammenligner etter-kartet der det står etter avbildningen', () => {
    // Etter-fila har origo flyttet 1 cm til høyre: alt står 1000 lenger til venstre.
    const forskjøvet = [sti, stein, myr].map((o) => ({
      ...o,
      punkter: o.punkter.map((p) => ({ ...p, x: p.x - 1000 })),
    }))
    const t: Affin = [1, 0, 1000, 0, 1, 0]
    expect(kartforskjell([sti, stein, myr], forskjøvet, t)).toEqual([])
    expect(kartforskjell([sti, stein, myr], forskjøvet).length).toBeGreaterThan(0)
  })

  it('tåler avrunding etter en ny grivasjon', () => {
    const vinkel = (0.5 * Math.PI) / 180
    const t: Affin = [Math.cos(vinkel), -Math.sin(vinkel), 0, Math.sin(vinkel), Math.cos(vinkel), 0]
    const inv: Affin = [Math.cos(vinkel), Math.sin(vinkel), 0, -Math.sin(vinkel), Math.cos(vinkel), 0]
    // Etter-fila er før-fila dreid tilbake og rundet til hele hundredeler.
    const etter = [sti, stein, myr].map((o) => ({
      ...o,
      ang: o.type === 1 ? o.ang - 5 : o.ang,
      punkter: o.punkter.map((p) => ({
        ...p,
        x: Math.round(inv[0] * p.x + inv[1] * p.y),
        y: Math.round(inv[3] * p.x + inv[4] * p.y),
      })),
    }))
    expect(kartforskjell([sti, stein, myr], etter, t)).toEqual([])
  })

  it('ordner forskjellene ovenfra og ned', () => {
    const øverst = obj(206000, 1, [[0, 90000]])
    const nederst = obj(206000, 1, [[0, -90000]])
    const l = kartforskjell([], [nederst, øverst])
    expect(l.map((f) => f.etter)).toEqual([øverst, nederst])
  })
})

describe('geometri', () => {
  const pos = (x: number, y: number): [number, number] => [x, y]
  it('gir punkt, linje og flate', () => {
    expect(geometri(stein, pos).type).toBe('Point')
    expect(geometri(sti, pos).type).toBe('LineString')
    const g = geometri(myr, pos)
    expect(g.type).toBe('Polygon')
    // Ringen lukkes.
    const ring = (g as GeoJSON.Polygon).coordinates[0]!
    expect(ring[0]).toEqual(ring[ring.length - 1])
  })
})

describe('store objekter', () => {
  it('kjenner igjen en stor flate der bare én kant er rettet', () => {
    const før = obj(401000, 3, [[0, 0], [20000, 0], [20000, 20000], [0, 20000]])
    // Nederkanten flyttet 1,5 cm ned: midten flytter seg mer enn grensa for «i nærheten».
    const etter = obj(401000, 3, [[0, -1500], [20000, -1500], [20000, 20000], [0, 20000]])
    const l = kartforskjell([før], [etter])
    expect(l.map((f) => f.art)).toEqual(['endret'])
  })

  it('parer ikke flater som bare så vidt overlapper', () => {
    const før = obj(401000, 3, [[0, 0], [2000, 0], [2000, 2000], [0, 2000]])
    const etter = obj(401000, 3, [[1800, 1800], [5800, 1800], [5800, 5800], [1800, 5800]])
    expect(opptelling(kartforskjell([før], [etter]))).toEqual({ ny: 1, borte: 1, endret: 0 })
  })
})

describe('rapporten', () => {
  it('gjør forskjellene om til poster, med kommentar, og regner etter over i før-kartet', async () => {
    const { endringsposterFra, forskjellsnøkkel, invers, påAffin } = await import('./kartforskjell')
    const t: Affin = [1, 0, 1000, 0, 1, -500]
    const ny = obj(304000, 2, [[0, 0], [1000, 0]])
    const l = kartforskjell([stein], [ny], t)
    const poster = endringsposterFra(
      l.map((f) => ({ forskjell: f, kommentar: f.art === 'ny' ? '  Ny bekk her  ' : undefined })),
      t,
    )
    expect(poster.map((p) => [p.nr, p.slag])).toEqual(
      l.map((f, i) => [i + 1, f.art === 'borte' ? 'slettet' : f.art]),
    )
    const nyPost = poster.find((p) => p.slag === 'ny')!
    expect(nyPost.kommentar).toBe('Ny bekk her')
    expect(nyPost.etter!.punkter[0]).toMatchObject({ x: 1000, y: -500 })
    expect(nyPost.etterIEgetKart).toBe(ny)
    expect(poster.find((p) => p.slag === 'slettet')!.kommentar).toBeUndefined()
    // Nøkkelen bygger på objektene, ikke på rekkefølgen.
    expect(new Set(l.map(forskjellsnøkkel)).size).toBe(l.length)
    const [x, y] = påAffin(invers(t), ...påAffin(t, 123, 456))
    expect(x).toBeCloseTo(123)
    expect(y).toBeCloseTo(456)
  })
})

describe('lukkede flater', () => {
  it('regner en flate med og uten sluttpunkt likt startpunktet som den samme, også i hull', async () => {
    const { Y_HULL } = await import('./kartobjekt')
    const ring = (x: number): [number, number][] => [[x, 0], [x + 2000, 0], [x + 2000, 2000], [x, 2000]]
    const åpen = obj(308000, 3, [...ring(0), ...ring(500)])
    åpen.punkter[4]!.yf = Y_HULL
    const lukket = obj(308000, 3, [...ring(0), [0, 0], ...ring(500), [500, 0]])
    lukket.punkter[5]!.yf = Y_HULL
    expect(kartforskjell([åpen], [lukket])).toEqual([])
    expect(kartforskjell([lukket], [åpen])).toEqual([])
    // En linje som slutter der den begynte, er noe annet enn en som ikke gjør det.
    const linje = obj(505000, 2, ring(0))
    const rundt = obj(505000, 2, [...ring(0), [0, 0]])
    expect(opptelling(kartforskjell([linje], [rundt])).endret).toBe(1)
  })
})

describe('symboler som ikke kan dreies', () => {
  it('ser bort fra vinkelen når symbolet ikke kan dreies', () => {
    const steinete = obj(210001, 1, [[3000, 3000]], 0)
    const dreid = { ...steinete, nøkkel: 999, ang: 650 }
    expect(opptelling(kartforskjell([steinete], [dreid])).endret).toBe(1)
    expect(kartforskjell([steinete], [dreid], undefined, { faste: new Set([210001]) })).toEqual([])
  })
})

describe('lukkede flater, ring for ring', () => {
  it('tåler at bare noen av ringene er lukket, og et sluttpunkt på grensen', async () => {
    const { Y_HULL } = await import('./kartobjekt')
    const ytre: [number, number][] = [[0, 0], [4000, 0], [4000, 4000], [0, 4000]]
    const hull: [number, number][] = [[1000, 1000], [2000, 1000], [2000, 2000], [1000, 2000]]
    // Ytre ring lukket i den ene, hullet lukket i den andre.
    const a = obj(308000, 3, [...ytre, [0, 0], ...hull])
    a.punkter[5]!.yf = Y_HULL
    const b = obj(308000, 3, [...ytre, ...hull, [1000, 1000]])
    b.punkter[4]!.yf = Y_HULL
    expect(kartforskjell([a], [b])).toEqual([])
    // Sluttpunktet 3 hundredeler fra starten i den ene, 4 i den andre: like punkter.
    const c = obj(308000, 3, [[0, 4], ...ytre.slice(1), [0, 0]])
    const d = obj(308000, 3, [[0, 3], ...ytre.slice(1), [0, 0]])
    expect(kartforskjell([c], [d])).toEqual([])
  })
})
