import { describe, expect, it } from 'vitest'
import TdPolyTabell from 'ocad2geojson/src/ocad-reader/td-poly'
import { ocadToGeoJson, ocadToMapboxGlStyle } from 'ocad2geojson'
import {
  LAGET_SYMBOL_FRA,
  Skjermsymboler,
  flateringer,
  kantløp,
  prøveobjekter,
  type Filsymbol,
  type Skjermobjekt,
} from './skjermobjekter'
import { rettDobbeltlinjer, type DobbeltlinjeSymbol } from './dobbeltlinjer'

type Koordinat = number[] & { xFlags: number; yFlags: number }
const TdPoly = TdPolyTabell as unknown as new (
  x: number,
  y: number,
  xFlags: number,
  yFlags: number,
) => Koordinat & { isFirstHolePoint(): boolean }

const p = (x: number, y: number, yFlags = 0, xFlags = 0) => new TdPoly(x, y, xFlags, yFlags)
const firkant = (x: number, y: number, s: number, hull = false) => [
  p(x, y, hull ? 2 : 0),
  p(x + s, y),
  p(x + s, y + s),
  p(x, y + s),
]
const farger = [undefined, { rgb: '#000', renderOrder: 1 }, undefined, { rgb: '#a50', renderOrder: 3 }]

const bygning: Filsymbol = { symNum: 521001, type: 3, status: 0, borderOn: true, borderSym: 521002 }
const kontur: Filsymbol = { symNum: 521002, type: 2, status: 0 }
const dobbel = (mer: Partial<Filsymbol> = {}): Filsymbol => ({
  symNum: 501010,
  type: 2,
  status: 0,
  lineWidth: 0,
  lineColor: 3,
  primSymElements: [],
  secSymElements: [],
  cornerSymElements: [],
  startSymElements: [],
  endSymElements: [],
  doubleLine: {
    dblMode: 1,
    dblFlags: 1,
    dblFillColor: 3,
    dblLeftColor: 1,
    dblRightColor: 1,
    dblWidth: 40,
    dblLeftWidth: 10,
    dblRightWidth: 10,
    dblLength: 0,
    dblGap: 0,
  },
  ...mer,
})

describe('flateringer', () => {
  it('deler flata i ytterkant og hull, og lukker hver ring', () => {
    const ringer = flateringer([...firkant(0, 0, 100), ...firkant(20, 20, 10, true)])
    expect(ringer.map((r) => r.length)).toEqual([5, 5])
    expect([...ringer[1]![4]!]).toEqual([20, 20])
    expect((ringer[1]![0] as ReturnType<typeof p>).isFirstHolePoint()).toBe(false)
  })

  it('lukker ikke en ring som alt slutter der den begynte', () => {
    expect(flateringer([...firkant(0, 0, 100), p(0, 0)])[0]).toHaveLength(5)
  })
})

describe('kantløp', () => {
  it('er null når kanten er på hele veien', () => {
    expect(kantløp([p(0, 0), p(10, 0), p(20, 0)], 'x')).toBeNull()
  })

  it('gir bitene der kanten er på, med kurvepunktene i stykket', () => {
    // Stykket fra (10,0) har ingen venstre kant; (25,0) og (30,0) er kontrollpunkter.
    const c = [p(0, 0), p(10, 0, 0, 4), p(20, 0), p(25, 0, 0, 1), p(30, 0, 0, 2), p(40, 0)]
    const løp = kantløp(c, 'x')!
    expect(løp.map((l) => l.map((k) => k[0]))).toEqual([
      [0, 10],
      [20, 25, 30, 40],
    ])
    expect(kantløp(c, 'y')).toBeNull()
  })
})

describe('Skjermsymboler', () => {
  it('gir flata kantlinja fra symbolet, med flatas objektnøkkel', () => {
    const s = new Skjermsymboler([bygning, kontur], farger)
    const flate: Skjermobjekt = { sym: 521001, objType: 3, coordinates: firkant(0, 0, 100), objIndex: { _index: 7 } }
    const [kant, ...resten] = s.utvid([flate])
    expect(resten).toHaveLength(0)
    expect(kant).toMatchObject({ sym: 521002, objType: 2, objIndex: { _index: 7 } })
    expect(kant!.coordinates).toHaveLength(5)
  })

  it('ingen kant uten borderOn, eller når kantsymbolet er skjult eller mangler', () => {
    const flate = (): Skjermobjekt => ({ sym: 521001, objType: 3, coordinates: firkant(0, 0, 100) })
    expect(new Skjermsymboler([{ ...bygning, borderOn: false }, kontur], farger).utvid([flate()])).toHaveLength(0)
    expect(new Skjermsymboler([bygning, { ...kontur, status: 2 }], farger).utvid([flate()])).toHaveLength(0)
    expect(new Skjermsymboler([bygning], farger).utvid([flate()])).toHaveLength(0)
  })

  it('gir grafikkobjektene ett symbol per type, farge og bredde', () => {
    const s = new Skjermsymboler([], farger)
    const objekter: Skjermobjekt[] = [
      { sym: -2, objType: 2, col: 3, lineWidth: 72, coordinates: [p(0, 0), p(100, 0)] },
      { sym: -2, objType: 2, col: 3, lineWidth: 72, coordinates: [p(0, 10), p(100, 10)] },
      { sym: -2, objType: 2, col: 1, lineWidth: 27, coordinates: [p(0, 20), p(100, 20)] },
      { sym: -2, objType: 3, col: 1, coordinates: firkant(0, 0, 50) },
      { sym: -2, objType: 2, col: 2, lineWidth: 10, coordinates: [p(0, 0), p(1, 1)] },
    ]
    expect(s.utvid(objekter)).toHaveLength(0)
    const symboler = s.tømNye()
    expect(symboler).toHaveLength(3)
    expect(objekter.map((o) => o.sym)).toEqual([
      LAGET_SYMBOL_FRA,
      LAGET_SYMBOL_FRA,
      LAGET_SYMBOL_FRA + 1,
      LAGET_SYMBOL_FRA + 2,
      -2, // fargen finnes ikke
    ])
    expect(symboler[0]).toMatchObject({ type: 2, lineColor: 3, lineWidth: 72 })
    expect(symboler[2]).toMatchObject({ type: 3, fillColor: 1, fillOn: true })
    // Samme slags objekt senere får samme symbol, og ingen nye.
    const senere: Skjermobjekt = { sym: -2, objType: 2, col: 3, lineWidth: 72, coordinates: [p(0, 0), p(1, 0)] }
    s.utvid([senere])
    expect(senere.sym).toBe(LAGET_SYMBOL_FRA)
    expect(s.tømNye()).toHaveLength(0)
  })

  it('legger ramma som en hel strek i rammefargen langs linja', () => {
    const s = new Skjermsymboler([dobbel({ frWidth: 50, frColor: 3 })], farger)
    const linje: Skjermobjekt = { sym: 501010, objType: 2, coordinates: [p(0, 0), p(100, 0)], objIndex: { _index: 3 } }
    const [ramme] = s.utvid([linje])
    expect(ramme).toMatchObject({ objType: 2, objIndex: { _index: 3 } })
    expect(s.tømNye()).toEqual([
      expect.objectContaining({ symNum: ramme!.sym, type: 2, lineColor: 3, lineWidth: 50 }),
    ])
    expect(linje.sym).toBe(501010)
  })

  it('setter start- og sluttsymbolet som punkter dreid langs linja', () => {
    const vinge = { type: 1, color: 1, lineWidth: 10, coords: [] }
    const s = new Skjermsymboler(
      [{ symNum: 512000, type: 2, status: 0, startSymElements: [vinge], endSymElements: [vinge] }],
      farger,
    )
    const ut = s.utvid([{ sym: 512000, objType: 2, coordinates: [p(0, 0), p(0, 100), p(100, 100)] }])
    expect(ut.map((o) => [o.objType, [...o.coordinates[0]!], Math.round(o.ang!)])).toEqual([
      [1, [0, 0], 900],
      [1, [100, 100], 0],
    ])
    expect(ut[0]!.sym).not.toBe(ut[1]!.sym)
    expect(s.tømNye().map((x) => x.type)).toEqual([1, 1])
  })

  it('tegner en dobbeltlinje med en avslått kant som linja uten kanter, og kantene for seg', () => {
    const s = new Skjermsymboler([dobbel()], farger)
    const linje: Skjermobjekt = {
      sym: 501010,
      objType: 2,
      coordinates: [p(0, 0), p(10, 0, 0, 4), p(20, 0), p(30, 0)],
    }
    const ut = s.utvid([linje])
    const symboler = new Map(s.tømNye().map((x) => [x.symNum, x]))
    const dbl = (sym: number) => symboler.get(sym)!.doubleLine as Record<string, number>
    expect(dbl(linje.sym)).toMatchObject({ dblLeftWidth: 0, dblRightWidth: 0, dblFlags: 1 })
    const [v1, v2, h] = ut
    expect(dbl(v1!.sym)).toMatchObject({ dblLeftWidth: 10, dblRightWidth: 0, dblFlags: 0 })
    expect(v1!.coordinates.map((k) => k[0])).toEqual([0, 10])
    expect(v2!.coordinates.map((k) => k[0])).toEqual([20, 30])
    expect(dbl(h!.sym)).toMatchObject({ dblLeftWidth: 0, dblRightWidth: 10 })
    expect(h!.coordinates).toHaveLength(4)
  })

  it('ocad2geojson og dobbeltlinjene lager lag og objekter av det', () => {
    const vinge = { type: 1, color: 1, lineWidth: 10, diameter: 0, flags: 0, coords: [p(0, 0), p(10, 10)] }
    const filsymboler = [
      dobbel({ frWidth: 50, frColor: 3, isHidden: () => false }),
      {
        symNum: 512000, type: 2, status: 0, lineWidth: 20, lineColor: 1, isHidden: () => false,
        primSymElements: [], cornerSymElements: [], startSymElements: [vinge], endSymElements: [vinge],
      },
    ]
    const objekter = [
      { sym: 501010, objType: 2, coordinates: [p(0, 0), p(10, 0, 0, 4), p(20, 0)], objIndex: { _index: 1 } },
      { sym: 512000, objType: 2, coordinates: [p(0, 50), p(100, 50)], objIndex: { _index: 2 } },
    ]
    const s = new Skjermsymboler(filsymboler, farger)
    const fil = {
      objects: [...objekter] as unknown[],
      symbols: [...filsymboler] as unknown[],
      colors: farger,
      getCrs: () => ({ scale: 15000, toProjectedCoord: (c: number[]) => c }),
    }
    fil.objects.push(...s.utvid(objekter as Skjermobjekt[]))
    const laget = s.tømNye()
    fil.symbols.push(...laget)
    const stil = ocadToMapboxGlStyle(fil as never, {}) as never[]
    rettDobbeltlinjer(stil, fil.symbols as DobbeltlinjeSymbol[], farger as never, 1)
    const id = (stil as { id: string }[]).map((l) => l.id)
    // Ramma, endesymbolene og kantene har lag.
    expect(laget).toHaveLength(6)
    for (const l of laget) expect(id.some((i) => i.startsWith(`symbol-${l.symNum}`))).toBe(true)
    const geojson = ocadToGeoJson(fil as never, { applyCrs: false })
    const elementer = geojson.features.filter((f) => 'element' in (f.properties ?? {}))
    expect(elementer.map((f) => (f.properties as { element: string }).element)).toEqual(
      expect.arrayContaining(
        laget.filter((l) => l.type === 1).map((l) => `${l.symNum}-element-0`),
      ),
    )
  })
})

describe('prøveobjekter', () => {
  it('har ett objekt av hvert synlige symbol som ikke er i bruk, med det det tegnes av', () => {
    const vinge = { type: 1, color: 1, lineWidth: 10, coords: [p(0, 0), p(10, 0)] }
    const sti: Filsymbol = { ...dobbel({ doubleLine: null }), symNum: 505000, endSymElements: [vinge] }
    const symboler: Filsymbol[] = [
      bygning,
      kontur,
      sti,
      { symNum: 417000, type: 1, status: 0 },
      { symNum: 602000, type: 4, status: 0 },
      { symNum: 109000, type: 1, status: 2 },
    ]
    const prøver = prøveobjekter(symboler, new Set([417000]))
    // Tekst, skjulte symboler og det som er i bruk, er ikke med.
    expect(prøver.map((o) => [o.sym, o.coordinates.length])).toEqual([[521001, 3], [521002, 2], [505000, 2]])
    const s = new Skjermsymboler(symboler, farger)
    const ekstra = s.utvid(prøver)
    // Kantlinja til flata, og symbolet i enden av linja.
    expect(ekstra.map((o) => o.sym)).toEqual([521002, LAGET_SYMBOL_FRA])
  })
})
