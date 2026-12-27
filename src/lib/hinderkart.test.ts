import { describe, expect, it } from 'vitest'
import {
  byggHinderkart,
  finnLovligVei,
  hinderkartFraOcad,
  hinderkartFraOmap,
  INGEN_LØYPEHINDRE,
  type Løypehindre,
  type Råhinder,
} from './hinderkart'
import type { OcadKoordinat } from './kartsymboler'
import type { OmapKart, OmapSymbol } from './omapLes'
import type { Punkt } from './types'

type P = [number, number]
const pkt = (r: P[]): Punkt[] => r.map(([x, y]) => ({ x, y }))
const linje = (slag: Råhinder['slag'], r: P[], halv = 0.2, orden = 0): Råhinder => ({ slag, geometri: 2, orden, halv, ringer: [pkt(r)] })
const flate = (slag: Råhinder['slag'], orden: number, ...r: P[][]): Råhinder => ({ slag, geometri: 3, orden, halv: 0, ringer: r.map(pkt) })
const boks = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const VERDEN = { minX: 0, minY: 0, maxX: 100, maxY: 100 }
const søk = (rå: Råhinder[], a: P, b: P, løype: Partial<Løypehindre> = {}, sideA?: P) =>
  finnLovligVei(
    byggHinderkart(rå, { ...VERDEN }),
    { punkt: { x: a[0], y: a[1] }, ...(sideA ? { side: { x: sideA[0], y: sideA[1] } } : {}) },
    { punkt: { x: b[0], y: b[1] } },
    { ...INGEN_LØYPEHINDRE, ...løype },
  )

describe('korteste lovlige vei', () => {
  it('rett fram når ingenting er i veien, og rundt det som er det', () => {
    expect(søk([], [20, 50], [60, 50])).toEqual({ punkter: [], mm: 40 })
    const v = søk([linje('mur', [[40, 40], [40, 90]])], [20, 50], [60, 50])!
    // Muren har en bredde, så hjørnet kan bli to knekk like ved hverandre.
    expect(v.punkter.length).toBeLessThanOrEqual(2)
    expect(v.mm).toBeCloseTo(2 * Math.hypot(20, 10), 0)
  })

  it('finner en vei langt utenfor det første vinduet, og den korteste av to', () => {
    // Muren går nesten til kanten av kartet i sør, og et stykke lenger enn vinduet i nord.
    const v = søk([linje('mur', [[50, 2], [50, 80]])], [45, 30], [55, 30])!
    expect(Math.abs(v.mm - 2 * Math.hypot(5, 28))).toBeLessThan(0.8)
    expect(v.punkter[0]!.y).toBeLessThan(3)
  })

  it('ingen vei ut av et inngjerdet område, og heller ikke utenfor kartet', () => {
    const ring: P[] = [...boks(40, 40, 60, 60), [40, 40]]
    expect(søk([linje('mur', ring)], [50, 50], [80, 50])).toBeNull()
    expect(søk([linje('mur', [[50, -5], [50, 105]])], [30, 50], [70, 50])).toBeNull()
  })

  it('går gjennom en åpning i gjerdet', () => {
    const ring: P[] = [[40, 50.2], [40, 60], [60, 60], [60, 40], [40, 40], [40, 49.9]]
    const v = søk([linje('mur', ring)], [50, 50], [80, 50])!
    expect(v.punkter.some((p) => Math.abs(p.x - 40) < 0.5 && Math.abs(p.y - 50) < 0.3)).toBe(true)
  })

  it('en vei tegnet over vannet er ei bru; en vei under det er ikke', () => {
    const vann = flate('flate', 5, boks(0, 40, 100, 60))
    const vei = (orden: number) => flate('vei', orden, boks(70, 30, 72, 70))
    expect(søk([vann], [50, 20], [50, 80])).toBeNull()
    expect(søk([vann, vei(3)], [50, 20], [50, 80])).not.toBeNull()
    expect(søk([vann, vei(8)], [50, 20], [50, 80])).toBeNull()
  })

  it('en vei åpner strandlinja, men ikke en mur eller et hus', () => {
    const vei = linje('vei', [[50, 20], [50, 80]], 0.3)
    expect(søk([linje('kant', [[0, 50], [100, 50]], 0.1), vei], [30, 20], [30, 80])).not.toBeNull()
    expect(søk([linje('mur', [[0, 50], [100, 50]], 0.1), vei], [30, 20], [30, 80])).toBeNull()
    expect(søk([flate('bygning', 5, boks(0, 40, 100, 60)), vei], [30, 20], [30, 80])).toBeNull()
  })

  it('et overbygg tegnet oppå huset er en passasje', () => {
    const hus = flate('bygning', 5, boks(0, 40, 100, 60))
    expect(søk([hus, flate('vei', 2, boks(49, 39, 51, 61))], [30, 20], [30, 80])).not.toBeNull()
  })

  it('undergangen mellom to streker åpner alt den går under', () => {
    const hinder = [
      linje('mur', [[0, 48], [100, 48]]),
      flate('bygning', 5, boks(0, 49, 100, 55)),
      linje('mur', [[0, 56], [100, 56]]),
    ]
    const sider = [linje('tunnel', [[60, 47], [60, 57]], 0.12), linje('tunnel', [[61, 57], [61, 47]], 0.12)]
    const v = søk([...hinder, ...sider], [30, 20], [30, 80])!
    expect(v).not.toBeNull()
    expect(v.punkter.every((p) => p.y < 46 || p.y > 58 || (p.x > 59.8 && p.x < 61.2))).toBe(true)
    // Én av strekene er passasjen selv.
    expect(søk([...hinder, sider[0]!], [30, 20], [30, 80])).not.toBeNull()
  })

  /** En vei fra vest til øst med en tykk mur på hver side, og en undergang tvers under den. */
  const veimurer = [linje('mur', [[0, 48], [100, 48]], 0.25), linje('mur', [[0, 56], [100, 56]], 0.25)]
  const undergang = (fra: number, til: number) => [
    linje('tunnel', [[60, fra], [60, til]], 0.12),
    linje('tunnel', [[60.6, fra], [60.6, til]], 0.12),
  ]

  it('strekene i undergangen slutter gjerne midt i portalmuren', () => {
    for (const [fra, til] of [[48, 56], [48.4, 55.6], [47.5, 56.5]] as const) {
      const v = søk([...veimurer, ...undergang(fra, til)], [60.3, 40], [60.3, 64])!
      expect(v).not.toBeNull()
      expect(v.mm).toBeCloseTo(24, 0)
    }
    // En mur lenger ute hører ikke til munningen.
    expect(søk([...veimurer, linje('mur', [[0, 45], [100, 45]], 0.25), ...undergang(48, 56)], [60.3, 40], [60.3, 64])).toBeNull()
  })

  it('man faller ikke ned i undergangen fra veien over', () => {
    const kart = [...veimurer, ...undergang(48, 56)]
    expect(søk(kart, [60.3, 52], [60.3, 64])).toBeNull()
    expect(søk(kart, [30, 52], [90, 52])).toEqual({ punkter: [], mm: 60 })
  })

  it('måler gjennom knekken i undergangen, og finner den langt unna', () => {
    const knekk = linje('tunnel', [[60, 48], [60, 52], [68, 52], [68, 56]], 0.12)
    const v = søk([...veimurer, knekk], [60, 47], [68, 57])!
    expect(v.mm).toBeCloseTo(18, 0)
    expect(v.punkter.filter((p) => p.y === 52).map((p) => p.x)).toEqual([60, 68])
    const langt = søk([...veimurer, ...undergang(48, 56)], [10, 46], [10, 58])!
    expect(Math.abs(langt.mm - 108.6)).toBeLessThan(1)
  })

  it('en bred undergang tvinger ingen innom midten', () => {
    const bred = [linje('tunnel', [[60, 48], [60, 56]], 0.12), linje('tunnel', [[64, 48], [64, 56]], 0.12)]
    expect(søk([...veimurer, ...bred], [60.4, 40], [60.4, 64])!.mm).toBeLessThan(24.2)
  })

  it('et forbudt område over veien stenger undergangen bare når det dekker en munning', () => {
    const kart = [...veimurer, ...undergang(48, 56)]
    const over = [pkt(boks(-5, 48.3, 105, 55.7))]
    const munning = [pkt(boks(55, 55, 65, 60))]
    expect(søk(kart, [60.3, 40], [60.3, 64], { flater: [over] })).not.toBeNull()
    expect(søk(kart, [60.3, 40], [60.3, 64], { flater: [munning] })).toBeNull()
  })

  it('to bruer ved siden av hverandre åpner ikke vannet mellom dem', () => {
    const vann = flate('flate', 5, boks(0, 40, 100, 60))
    const side = (x: number) => linje('bru', [[x, 38], [x, 62]], 0.12)
    expect(søk([vann, side(50), side(51)], [50.5, 20], [50.5, 80])).toBeNull()
    // Ei kort gangbru er strekene alene.
    const bekk = flate('flate', 5, boks(0, 49, 100, 51))
    const kort = (x: number) => linje('bru', [[x, 48], [x, 52]], 0.12)
    expect(søk([bekk, kort(50), kort(51)], [50.5, 20], [50.5, 80])).not.toBeNull()
  })

  it('et kryssingspunkt i kartet åpner gjerdet der det står', () => {
    const gjerde = linje('mur', [[0, 50], [100, 50]])
    const punkt: Råhinder = { slag: 'kryssing', geometri: 1, orden: 0, halv: 0.4, ringer: [[{ x: 70, y: 50 }]] }
    expect(søk([gjerde], [50, 40], [50, 60])).toBeNull()
    expect(søk([gjerde, punkt], [50, 40], [50, 60])!.mm).toBeCloseTo(2 * Math.hypot(20, 10), 0)
  })

  it('forbudt område og grense i påtrykket stenger, og kryssingspunktet i påtrykket åpner', () => {
    const område = [pkt(boks(30, 45, 70, 55))]
    expect(søk([], [50, 40], [50, 60], { flater: [område] })!.mm).toBeGreaterThan(40)
    const grense = { grenser: [pkt([[-5, 50], [105, 50]])] }
    expect(søk([], [50, 40], [50, 60], grense)).toBeNull()
    const kryssing = { punkt: { x: 60, y: 50 }, vinkel: 90 }
    expect(søk([], [50, 40], [50, 60], { ...grense, kryssinger: [kryssing] })!.mm).toBeCloseTo(2 * Math.hypot(10, 10), 0)
    // Kryssingspunktet åpner også et gjerde i kartet.
    expect(søk([linje('mur', [[0, 50], [100, 50]])], [50, 40], [50, 60], { kryssinger: [kryssing] })).not.toBeNull()
    expect(
      søk([], [50, 40], [50, 60], { ...grense, seksjoner: [pkt([[70, 50], [75, 50]])] })!.mm,
    ).toBeLessThan(2 * Math.hypot(20, 10) + 0.5)
  })

  it('en post midt på muren står på den sida beskrivelsen sier', () => {
    const mur = linje('mur', [[20, 50], [80, 50]])
    const nord = søk([mur], [50, 50], [50, 70], {}, [0, 1])!
    const sør = søk([mur], [50, 50], [50, 70], {}, [0, -1])!
    expect(nord.mm).toBeLessThan(21)
    expect(sør.mm).toBeGreaterThan(60)
  })
})

const ocadpunkter = (r: P[]): OcadKoordinat[] =>
  r.map(([x, y]) => Object.assign([x * 100, y * 100], { xFlags: 0, yFlags: 0 }) as OcadKoordinat)

describe('hindrene lest av kartfila', () => {
  it('OCAD: symbolnavnet, fargerekkefølgen og strekbredden', () => {
    const kart = hinderkartFraOcad({
      colors: [{ renderOrder: 0 }, { renderOrder: 1 }, { renderOrder: 2 }],
      symbols: [
        { symNum: 304001, type: 3, description: 'Impassable body of water', fillOn: true, fillColor: 2 },
        { symNum: 529000, type: 3, description: 'Paved area (urban)', fillOn: true, fillColor: 1 },
        { symNum: 524000, type: 2, description: 'Impassable fence', lineColor: 0, lineWidth: 40 },
        { symNum: 524001, type: 2, status: 2, description: 'Impassable fence', lineColor: 0, lineWidth: 40 },
      ],
      objects: [
        { sym: 304001, objType: 3, coordinates: ocadpunkter(boks(0, 40, 100, 60)) },
        { sym: 529000, objType: 3, coordinates: ocadpunkter(boks(70, 30, 72, 70)) },
        { sym: 524000, objType: 2, coordinates: ocadpunkter([[0, 0], [100, 0]]) },
        // Slettet, og et symbol som er slått av.
        { sym: 524000, objType: 2, coordinates: ocadpunkter([[0, 35], [100, 35]]), objIndex: { status: 0 } },
        { sym: 524001, objType: 2, coordinates: ocadpunkter([[0, 35], [100, 35]]) },
      ],
    })
    expect(kart.objekter.map((o) => o.slag)).toEqual(['flate', 'vei', 'mur'])
    expect(kart.objekter[2]!.halv).toBeCloseTo(0.2)
    expect(finnLovligVei(kart, { punkt: { x: 50, y: 20 } }, { punkt: { x: 50, y: 80 } })!.punkter.length).toBeGreaterThan(0)
  })

  it('veien går ikke på blankt papir utenfor kartet, men gjerne gjennom hvit skog', () => {
    const felt = (x0: number, y0: number, x1: number, y1: number) => ({ sym: 401000, objType: 3, coordinates: ocadpunkter(boks(x0, y0, x1, y1)) })
    const kart = (ekstra: { sym: number; objType: number; coordinates: OcadKoordinat[] }[]) =>
      hinderkartFraOcad({
        colors: [{ renderOrder: 0 }],
        symbols: [
          { symNum: 401000, type: 3, description: 'Open land', fillOn: true, fillColor: 0 },
          { symNum: 524000, type: 2, description: 'Impassable fence', lineColor: 0, lineWidth: 40 },
          { symNum: 850000, type: 2, description: 'Ramme', lineColor: 0, lineWidth: 10 },
        ],
        objects: [
          // Ei ramme langt utenfor, og et kart som er en ring av åpent rundt hvit skog.
          { sym: 850000, objType: 2, coordinates: ocadpunkter([...boks(0, 0, 200, 200), [0, 0]]) },
          felt(60, 60, 140, 75),
          felt(60, 125, 140, 140),
          felt(60, 60, 75, 140),
          felt(125, 60, 140, 140),
          ...ekstra,
        ],
      })
    const fra = { punkt: { x: 65, y: 100 } }
    const til = { punkt: { x: 135, y: 100 } }
    expect(finnLovligVei(kart([]), fra, til)).toEqual({ punkter: [], mm: 70 })
    // Et gjerde tvers over kartet kan ikke rundes på papiret.
    const gjerde = { sym: 524000, objType: 2, coordinates: ocadpunkter([[100, 58], [100, 142]]) }
    expect(finnLovligVei(kart([gjerde]), fra, til)).toBeNull()
    // Står posten selv utenfor, gjelder ikke kanten.
    expect(finnLovligVei(kart([gjerde]), { punkt: { x: 65, y: 30 } }, til)).not.toBeNull()
  })

  it('OpenOrienteering Mapper: kombinerte symboler og fargene i fila', async () => {
    const felles = { skjult: false }
    const symboler = new Map<number, OmapSymbol>([
      [1, { type: 4, id: 1, kode: '301.1', navn: 'Uncrossable body of water', farge: 5, mønstre: [], ...felles }],
      [2, { type: 2, id: 2, kode: '501', navn: 'Road', farge: 2, bredde: 1, ...felles } as unknown as OmapSymbol],
      [3, { type: 16, id: 3, kode: '518', navn: 'Impassable fence', deler: [{ symbolId: 4 }], ...felles }],
      [4, { type: 2, id: 4, kode: '518.1', navn: 'Strek', farge: 0, bredde: 0.4, ...felles } as unknown as OmapSymbol],
    ])
    const bane = (symbol: number, r: P[]) => ({ type: 1 as const, symbol, rotasjon: 0, punkter: r.map(([x, y]) => ({ x, y, flagg: 0 })) })
    const kart = await hinderkartFraOmap({
      symboler,
      objekter: [bane(1, boks(0, 40, 100, 60)), bane(2, [[70, 30], [70, 70]]), bane(3, [[0, 10], [100, 10]])],
    } as unknown as OmapKart)
    expect(kart.objekter.map((o) => o.slag)).toEqual(['flate', 'vei', 'mur'])
    expect(finnLovligVei(kart, { punkt: { x: 50, y: 20 } }, { punkt: { x: 50, y: 80 } })).not.toBeNull()
    expect(finnLovligVei(kart, { punkt: { x: 50, y: 5 } }, { punkt: { x: 50, y: 20 } })).toBeNull()
  })
})
