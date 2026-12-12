import { describe, expect, it } from 'vitest'
import { mmToSynth, synthToMm, synthToWorld, type MapCrs } from './geo'
import {
  affinHøyreTilVenstre,
  dreininger,
  forskyvningMellom,
  INGEN_FORSKYVNING,
  overførPunkt,
  overførZoom,
  standardJustering,
  tilHøyre,
  tilVenstre,
} from './kartsammenligning'

const gammel: MapCrs = { easting: 600000, northing: 6640000, scale: 10000, code: 25832, grivation: 2 }
// Samme terreng, ny fil: annet origo, annen målestokk og annen grivasjon.
const ny: MapCrs = { easting: 601200, northing: 6639500, scale: 15000, code: 25832, grivation: 3.5 }
const uten: MapCrs = { easting: 0, northing: 0, scale: 10000, code: 0 }

const nær = (a: [number, number], b: [number, number], des = 6) => {
  expect(a[0]).toBeCloseTo(b[0], des)
  expect(a[1]).toBeCloseTo(b[1], des)
}

describe('kartsammenligning', () => {
  it('stiller etter terrenget bare når begge har samme koordinatsystem', () => {
    expect(standardJustering(gammel, ny)).toBe('terreng')
    expect(standardJustering(gammel, uten)).toBe('ark')
    expect(standardJustering(gammel, { ...ny, code: 32633 })).toBe('ark')
  })

  it('etter terrenget havner et punkt på det samme stedet i projeksjonen', () => {
    const p = mmToSynth(120, -80, gammel)
    const q = overførPunkt(p, gammel, ny, 'terreng')
    nær(synthToWorld(q[0], q[1], ny), synthToWorld(p[0], p[1], gammel), 3)
    expect(overførZoom(15, gammel, ny, 'terreng')).toBe(15)
  })

  it('etter arket havner et punkt på den samme kartmillimeteren', () => {
    const p = mmToSynth(120, -80, gammel)
    nær(overførPunkt(p, gammel, ny, 'ark'), mmToSynth(120, -80, ny))
    // 1:15 000 må zoomes inn for at en millimeter skal være like stor.
    expect(overførZoom(15, gammel, ny, 'ark')).toBeCloseTo(15 + Math.log2(10000 / 15000))
  })

  it('går fram og tilbake med forskyvning', () => {
    const p = mmToSynth(40, 30, gammel)
    const forskyvning: [number, number] = [0.0003, -0.0002]
    const h = tilHøyre(p, gammel, ny, 'terreng', forskyvning)
    nær(tilVenstre(h, gammel, ny, 'terreng', forskyvning), p, 9)
  })

  it('forskyvningen holder kartene slik de står', () => {
    const v = mmToSynth(40, 30, gammel)
    const h = mmToSynth(45, 20, ny)
    const f = forskyvningMellom(v, h, gammel, ny, 'ark')
    nær(tilHøyre(v, gammel, ny, 'ark', f), h, 9)
    nær(forskyvningMellom(v, tilHøyre(v, gammel, ny, 'ark', INGEN_FORSKYVNING), gammel, ny, 'ark'), [0, 0], 9)
  })

  it('etter terrenget står begge med samme dreining, etter arket hver med sitt kartnord', () => {
    const [a, b] = dreininger(gammel, ny, 'terreng')
    expect(a).toBe(b)
    const [c, d] = dreininger(gammel, ny, 'ark')
    expect(c).not.toBeCloseTo(d, 3)
  })
})

describe('affinHøyreTilVenstre', () => {
  it('er identiteten for samme papir uten forskyvning', () => {
    const t = affinHøyreTilVenstre(uten, uten, 'ark', INGEN_FORSKYVNING)
    const forvent = [1, 0, 0, 0, 1, 0]
    t.forEach((v, i) => expect(v).toBeCloseTo(forvent[i]!, 6))
  })

  it('legger et punkt i høyre fil der det samme terrenget står i venstre', () => {
    const t = affinHøyreTilVenstre(gammel, ny, 'terreng', INGEN_FORSKYVNING)
    const [x, y] = [12_345, -6_789]
    const s = mmToSynth(x / 100, y / 100, ny)
    const fasit = synthToMm(...overførPunkt(s, ny, gammel, 'terreng'), gammel)
    expect(t[0] * x + t[1] * y + t[2]).toBeCloseTo(fasit[0] * 100, 3)
    expect(t[3] * x + t[4] * y + t[5]).toBeCloseTo(fasit[1] * 100, 3)
  })
})
