import { describe, expect, it } from 'vitest'
import type { Kartobjekt } from './kartobjekt'
import { FLATEOBJEKT, LINJEOBJEKT } from './kartobjekt'
import { flatemål, minstemålFor, minstemålsgrunnlag, underMinstemål } from './minstemal'
import type { MinstemålSymbol } from './minstemal'

const kurve: MinstemålSymbol = { nummer: '101.0', navn: 'Høydekurve', type: 2, linjebredde: 21 }
const bygning: MinstemålSymbol = { nummer: '521.0', navn: 'Bygning', type: 3 }
const utydelig: MinstemålSymbol = {
  nummer: '508.0',
  navn: 'Utydelig sti',
  type: 2,
  streker: { hoved: 281, ende: 281, mellomrom: 125, sekundært: 31 },
}
const ødelagtMur: MinstemålSymbol = {
  nummer: '514.0',
  navn: 'Ødelagt steingjerde / mur',
  type: 2,
  streker: { hoved: 300, ende: 124, mellomrom: 0, sekundært: 52 },
}

/** En linje eller flate gjennom punktene, gitt i millimeter. */
const objekt = (type: number, punkter: [number, number][]): Kartobjekt => ({
  nøkkel: -1,
  sym: 0,
  type,
  ang: 0,
  punkter: punkter.map(([x, y]) => ({ x: x * 100, y: y * 100, xf: 0, yf: 0 })),
})
const rektangel = (b: number, h: number) =>
  objekt(FLATEOBJEKT, [
    [0, 0],
    [b, 0],
    [b, h],
    [0, h],
    [0, 0],
  ])
const linje = (lengde: number) =>
  objekt(LINJEOBJEKT, [
    [0, 0],
    [lengde, 0],
  ])

describe('minstemålsgrunnlag', () => {
  it('leser forstørrelsen av høydekurven', () => {
    // 0,21 mm mot ISOMs 0,14: symbolene er forstørret 150 %, som for 1:10 000.
    const g = minstemålsgrunnlag([kurve], 10000)
    expect(g.norm).toBe('isom')
    expect(g.forstørrelse).toBeCloseTo(1.5)
  })

  it('følger kurven også når kartet er tegnet med et eldre symbolsett', () => {
    const g = minstemålsgrunnlag([{ ...kurve, linjebredde: 16 }], 10000)
    expect(g.forstørrelse).toBeCloseTo(16 / 14)
  })

  it('regner med målestokken når kartet ikke har noen høydekurve', () => {
    expect(minstemålsgrunnlag([], 10000).forstørrelse).toBeCloseTo(1.5)
    expect(minstemålsgrunnlag([], 4000)).toMatchObject({ norm: 'issprom', forstørrelse: 1 })
  })

  it('bruker sprintnormen for sprintkart, med kurven på 0,21 mm', () => {
    expect(minstemålsgrunnlag([kurve], 4000)).toMatchObject({ norm: 'issprom', forstørrelse: 1 })
  })
})

describe('underMinstemål', () => {
  const g = minstemålsgrunnlag([kurve], 10000)

  it('varsler om en bygning under 0,5 × 0,5 mm i ISOM, forstørret til 1:10 000', () => {
    const varsel = underMinstemål(rektangel(0.6, 0.6), bygning, g)
    expect(varsel).toContain('ISOM 2017-2')
    expect(varsel).toContain('0,75 mm')
    expect(underMinstemål(rektangel(0.8, 0.8), bygning, g)).toBeNull()
  })

  it('varsler om en bygning som er stor nok, men for smal', () => {
    expect(underMinstemål(rektangel(3, 0.5), bygning, g)).toMatch(/smaleste/)
  })

  it('krever to streker av en stiplet linje', () => {
    // To endestreker på 2,81 mm, krympet til 80 %, og mellomrommet på 1,25.
    expect(minstemålFor(utydelig, g)?.lengde).toBeCloseTo(0.8 * 5.62 + 1.25)
    expect(underMinstemål(linje(4), utydelig, g)).toMatch(/to streker/)
    expect(underMinstemål(linje(7), utydelig, g)).toBeNull()
  })

  it('krever en hel hovedstrek i en ødelagt mur, der mellomrommet står i streken', () => {
    expect(minstemålFor(ødelagtMur, g)?.lengde).toBeCloseTo(0.8 * (2 * 1.24 + 3))
  })

  it('måler ikke en lukket stiplet linje som to streker', () => {
    const ring = objekt(LINJEOBJEKT, [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ])
    expect(underMinstemål(ring, utydelig, g)).toBeNull()
  })

  it('kjenner symbolene igjen på navnet, ikke nummeret', () => {
    const gjerde: MinstemålSymbol = { nummer: '523.0', navn: 'Gjerde', type: 2 }
    const høyt: MinstemålSymbol = { nummer: '525.0', navn: 'Høyt gjerde', type: 2 }
    expect(minstemålFor(gjerde, g)?.lengde).toBeCloseTo(1.5 * 1.5)
    expect(minstemålFor(høyt, g)?.lengde).toBeCloseTo(2 * 1.5)
    expect(minstemålFor({ ...gjerde, navn: 'Passerbart staket (mellantagg)' }, g)).toBeNull()
    expect(minstemålFor({ nummer: '521.0', navn: 'Noe annet', type: 3 }, g)).toBeNull()
  })

  it('skiller åpent område med spredte trær fra røft, også med forkortede navn', () => {
    const sprint = minstemålsgrunnlag([kurve], 4000)
    const røft = { nummer: '404.0', navn: 'Rough open land with sca. trees', type: 3 }
    const lett = { nummer: '402.0', navn: 'Åpent, lettløpt område med spred', type: 3 }
    expect(minstemålFor(røft, sprint)?.bredde).toBe(2.5)
    expect(minstemålFor(lett, g)?.areal).toBeCloseTo(4 * 1.5 * 1.5)
  })

  it('oppgir målet i meter i terrenget', () => {
    expect(underMinstemål(linje(4), utydelig, g)).toMatch(/\(40 m\)/)
  })
})

describe('flatemål', () => {
  it('finner arealet og den minste bredden, også for en skrå flate', () => {
    const v = Math.SQRT1_2
    // Et rektangel på 2 × 0,5 mm, dreid 45°.
    const skrå = objekt(FLATEOBJEKT, [
      [0, 0],
      [2 * v, 2 * v],
      [2 * v - 0.5 * v, 2 * v + 0.5 * v],
      [-0.5 * v, 0.5 * v],
      [0, 0],
    ])
    const m = flatemål(skrå)
    expect(m.areal).toBeCloseTo(1)
    expect(m.bredde).toBeCloseTo(0.5)
  })
})
