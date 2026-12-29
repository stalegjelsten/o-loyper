import { afterEach, describe, expect, it, vi } from 'vitest'
import { mmToSynth, synthToMm, type MapCrs } from './geo'
import { finnFlisplassering, finnPlassering, flettetEtterFarge, Karttegnelag, karttegnelaget, KARTPLASS, velgBiter } from './karttegnelag'
import { brukRaskTegner, girOppRaskTegner, settRaskTegner, trekantvalg } from './karttegner'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { byggKartgeometri, FYLL, objektbiter, STREK, type Geometribit } from './karttrekanter'
import { FLYTT, LINJE, LUKK } from './trykk/bane'
import { Tegneliste } from './trykk/tegneliste'
import type { OcadMapResult } from './ocadMap'
import { kartgrunnlag } from './ocadStil'

const CRS = { easting: 440_000, northing: 6_450_000, scale: 10_000, grivation: 0.05 } as MapCrs

/** Et kart som viser `senter` (mm) midt på skjermen, `skala` piksler per mm, dreid `vinkel`. */
function kart(senter: [number, number], skala: number, vinkel: number, luft = 0) {
  const c = Math.cos(vinkel)
  const s = Math.sin(vinkel)
  return {
    getContainer: () => ({ clientWidth: 800, clientHeight: 600 }) as HTMLElement,
    getCenter: () => {
      const [lng, lat] = mmToSynth(senter[0], senter[1], CRS)
      return { lng, lat }
    },
    project: (p: [number, number]) => {
      const [x, y] = synthToMm(p[0], p[1], CRS)
      const dx = (x - senter[0]) * skala
      const dy = (y - senter[1]) * skala
      return { x: 400 + luft + c * dx - s * dy, y: 300 - (s * dx + c * dy) }
    },
  } as unknown as Parameters<typeof finnPlassering>[0]
}

/** Det skyggeleggeren gjør med et punkt, tilbake til piksler på skjermen. */
function påSkjermen(p: NonNullable<ReturnType<typeof finnPlassering>>, x: number, y: number) {
  const dx = x - p.midt[0]
  const dy = y - p.midt[1]
  const [a, b, c, d] = p.tilSkjerm
  return [((a * dx + c * dy + 1) / 2) * 800, ((1 - (b * dx + d * dy)) / 2) * 600]
}

describe('plasseringen av kartet', () => {
  it.each([
    [0, 0],
    [0.3, 0],
    [-2.5, 60],
  ])('legger punktene der MapLibre legger dem, dreid %f med luft %i', (vinkel, luft) => {
    const map = kart([120, -40], 5, vinkel, luft)
    const origo: [number, number] = [100, 100]
    const p = finnPlassering(map, CRS, origo, 2)!
    for (const [x, y] of [
      [120, -40],
      [130, 0],
      [60, -90],
    ] as const) {
      const fasit = map.project(mmToSynth(x, y, CRS) as [number, number])
      const [sx, sy] = påSkjermen(p, x - origo[0], y - origo[1])
      expect(sx).toBeCloseTo(fasit.x, 1)
      expect(sy).toBeCloseTo(fasit.y, 1)
    }
    expect(p.px).toBeCloseTo(10, 3)
  })

  it('vet hva som synes, og svarer ikke for et kart uten størrelse', () => {
    const p = finnPlassering(kart([0, 0], 4, 0), CRS, [0, 0], 1)!
    expect(p.synlig.map((v) => Math.round(v))).toEqual([-100, -75, 100, 75])
    const tomt = { ...kart([0, 0], 4, 0), getContainer: () => ({ clientWidth: 0, clientHeight: 0 }) }
    expect(finnPlassering(tomt as never, CRS, [0, 0], 1)).toBeNull()
  })
})

describe('plasseringen i en flis av terrenget', () => {
  it('legger punktene der flisa har dem, med nord opp', () => {
    const z = 15
    const n = 2 ** z
    const iFlisa = ([lon, lat]: [number, number]) => ({
      x: ((lon + 180) / 360) * n,
      y: ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n,
    })
    const origo: [number, number] = [100, 100]
    const her = iFlisa(mmToSynth(120, -40, CRS) as [number, number])
    const flis = { z, x: Math.floor(her.x), y: Math.floor(her.y) }
    const p = finnFlisplassering(flis, 1024, CRS, origo)!
    for (const [x, y] of [
      [120, -40],
      [130, 0],
      [60, -90],
    ] as const) {
      const fasit = iFlisa(mmToSynth(x, y, CRS) as [number, number])
      const [dx, dy] = [x - origo[0] - p.midt[0], y - origo[1] - p.midt[1]]
      const [a, b, c, d] = p.tilSkjerm
      expect((a * dx + c * dy + 1) / 2).toBeCloseTo(fasit.x - flis.x, 3)
      expect((1 - (b * dx + d * dy)) / 2).toBeCloseTo(fasit.y - flis.y, 3)
    }
    // Målestokken er pikslene i flisa per millimeter i kartet.
    const bredde = iFlisa(mmToSynth(121, -40, CRS) as [number, number]).x - her.x
    expect(p.px).toBeCloseTo((bredde * 1024) / Math.cos(CRS.grivation!), 1)
  })
})

describe('bitene som tegnes', () => {
  const bit = (slag: 0 | 2, fra: number, antall: number, x: number): Geometribit => ({
    slag,
    fra,
    antall,
    boks: [x, 0, x + 10, 10],
  })

  it('tar bare det som synes, og slår sammen naboer', () => {
    const antall: number[] = []
    const fra: number[] = []
    const biter = [bit(FYLL, 0, 6, 0), bit(FYLL, 6, 3, 10), bit(FYLL, 9, 3, 90), bit(FYLL, 12, 9, 20), bit(STREK, 21, 3, 0)]
    velgBiter(biter, FYLL, [0, 0, 40, 40], antall, fra)
    expect(antall).toEqual([9, 9])
    expect(fra).toEqual([0, 48])
    velgBiter(biter, STREK, [0, 0, 40, 40], antall, fra)
    expect([antall, fra]).toEqual([[3], [84]])
    velgBiter(biter, STREK, [50, 50, 60, 60], antall, fra)
    expect(antall).toEqual([])
  })
})

describe('bryteren', () => {
  afterEach(() => {
    settRaskTegner(true)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('er på til den slås av, og hopper over kantene på en tett skjerm', () => {
    vi.stubGlobal('devicePixelRatio', 2)
    expect(brukRaskTegner()).toBe(true)
    expect(trekantvalg()).toEqual({ kanter: true })
    vi.stubGlobal('devicePixelRatio', 3)
    expect(trekantvalg()).toEqual({ kanter: false })
    settRaskTegner(false)
    expect(brukRaskTegner()).toBe(false)
    expect(trekantvalg()).toBeNull()
    settRaskTegner(true)
    expect(brukRaskTegner()).toBe(true)
  })

  it('den som slo den på mens den var et valg, har den fortsatt på', () => {
    localStorage.setItem('loypelegging.karttegner', 'rask')
    expect(brukRaskTegner()).toBe(true)
  })

  it('slår seg av og laster på nytt når den ikke lar seg starte', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const last = vi.fn()
    girOppRaskTegner(new Error('ingen skyggelegger'), last)
    expect(brukRaskTegner()).toBe(false)
    expect(last).toHaveBeenCalledTimes(1)
  })

  it('laster ikke på nytt om og om igjen når valget ikke kan lagres', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {},
    })
    const last = vi.fn()
    girOppRaskTegner(new Error('ingen skyggelegger'), last)
    expect(last).not.toHaveBeenCalled()
  })

  it('gir laget en plass øverst blant kartlagene', () => {
    const { layers, sources } = kartgrunnlag({
      data: new Blob([]),
      style: [],
      crs: CRS,
      bounds: [0, 0, 1, 1],
      objectCount: 1,
      keptCount: 1,
      geometri: { hjørner: new ArrayBuffer(0), karthjørner: 0, indekser: new ArrayBuffer(0), midt: [0, 0], lag: [] },
    } as OcadMapResult)
    expect(layers.map((l) => l.id)).toEqual(['bakgrunn', KARTPLASS])
    expect((sources.kart as { data: unknown }).data).toEqual({ type: 'FeatureCollection', features: [] })
  })
})

describe('fargelagene i kartet og utkastet', () => {
  const med = (...ordener: number[]) => ({
    geometri: { lag: ordener.map((orden) => ({ orden, farge: [0, 0, 0] as [number, number, number], biter: [] })) },
  })

  it('utkastet kommer rett over kartet i samme farge, og en ny farge på sin plass', () => {
    const under = med(9, 5, 1)
    const over = med(12, 5, 3, 0)
    const ut = flettetEtterFarge(under, over).map(({ kilde, lag }) => `${kilde === under ? 'k' : 'u'}${lag.orden}`)
    expect(ut).toEqual(['u12', 'k9', 'k5', 'u5', 'u3', 'k1', 'u0'])
    expect(flettetEtterFarge(under, null)).toHaveLength(3)
  })
})

describe('objekter som skjules', () => {
  /** En WebGL-kontekst som bare husker hva som skrives over i bufferne. */
  function falskGl() {
    const skrevet: { fra: number; data: number[] }[] = []
    const slåttAv: string[] = []
    const gl0 = { NO_ERROR: 1 }
    const gl = new Proxy(
      {},
      {
        get: (_m, navn: string) => {
          if (navn === 'bufferSubData') {
            return (_t: number, fra: number, data: Uint32Array) => skrevet.push({ fra, data: [...data] })
          }
          if (navn === 'disable') return (hva: unknown) => slåttAv.push(String(hva))
          if (navn === 'DEPTH_TEST' || navn === 'STENCIL_TEST') return navn
          if (navn === 'getProgramParameter') return () => true
          if (navn === 'getExtension') return () => null
          if (navn === 'getError') return () => gl0.NO_ERROR
          if (navn === 'isContextLost') return () => false
          if (navn === 'OUT_OF_MEMORY') return 2
          return navn === navn.toUpperCase() ? 1 : () => ({})
        },
      },
    )
    return { gl: gl as WebGL2RenderingContext, skrevet, slåttAv }
  }

  it('nulles ut én gang, og får sine egne trekanter tilbake', () => {
    const firkant = (x: number) => [FLYTT, x, 0, LINJE, x + 9, 0, LINJE, x + 9, 9, LINJE, x, 9, LUKK]
    const l = new Tegneliste()
    for (const o of [1, 2]) {
      l.objekt = o
      l.fyll(1, firkant(o * 10), true)
    }
    const g = byggKartgeometri(l, [{ nummer: 1, orden: 0 }], () => [0, 0, 0], { minX: 0, minY: 0, maxX: 30, maxY: 9 })
    const map = { triggerRepaint: vi.fn(), getCanvas: () => ({ width: 0, clientWidth: 0 }), getContainer: () => ({ clientWidth: 0, clientHeight: 0 }) } as unknown as MapLibreMap
    const { gl, skrevet } = falskGl()
    const lag = new Karttegnelag(g, CRS)
    lag.onAdd(map, gl)
    expect(karttegnelaget(map)).toBe(lag)

    lag.settSkjulte([2])
    expect(map.triggerRepaint).toHaveBeenCalled()
    expect(skrevet).toHaveLength(0)
    lag.render(gl)
    const biter = objektbiter(g, 2)
    expect(skrevet.map((s) => [s.fra / 4, s.data.length])).toEqual(biter)
    expect(skrevet.every((s) => s.data.every((v) => v === 0))).toBe(true)

    skrevet.length = 0
    lag.render(gl)
    expect(skrevet).toHaveLength(0)

    lag.settSkjulte([])
    lag.render(gl)
    const idx = [...new Uint32Array(g.indekser)]
    expect(skrevet.map((s) => s.data)).toEqual(biter.map(([fra, antall]) => idx.slice(fra, fra + antall)))

    lag.onRemove(map, gl)
    expect(karttegnelaget(map)).toBeUndefined()
  })

  it('lar dybdetesten stå, så det hvite rundt arbeidsområdet dekker kartet', () => {
    // MapLibre tegner heldekkende flater før vårt lag, også dem som ligger over.
    const l = new Tegneliste()
    l.fyll(1, [FLYTT, 0, 0, LINJE, 9, 0, LINJE, 9, 9, LUKK], true)
    const g = byggKartgeometri(l, [{ nummer: 1, orden: 0 }], () => [0, 0, 0], { minX: 0, minY: 0, maxX: 9, maxY: 9 })
    const map = {
      triggerRepaint: vi.fn(),
      getCanvas: () => ({ width: 100, clientWidth: 100 }),
      getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
      getCenter: () => ({ lng: 0, lat: 0 }),
      project: ([lng, lat]: [number, number]) => ({ x: lng * 1e5, y: -lat * 1e5 }),
    } as unknown as MapLibreMap
    const { gl, slåttAv } = falskGl()
    const lag = new Karttegnelag(g, CRS)
    lag.onAdd(map, gl)
    lag.render(gl)
    expect(slåttAv).toContain('STENCIL_TEST')
    expect(slåttAv).not.toContain('DEPTH_TEST')
  })
})
