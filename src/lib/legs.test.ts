import { describe, expect, it } from 'vitest'
import { kuttKryssinger, legNøkkel, legOppslag, strekkbiter, strekklengdeMm } from './legs'
import type { Leg } from './types'

const fra = { x: 0, y: 0 }
const til = { x: 100, y: 0 }

/** Punktene i en bit, avrundet, så testene leses som koordinater og ikke tall. */
function punkter(bit: { punkter: { x: number; y: number }[] }) {
  return bit.punkter.map((p) => [
    Math.round(p.x * 100) / 100,
    Math.round(p.y * 100) / 100,
  ])
}

describe('strekkbiter', () => {
  it('kutter det rette strekket ved symbolene i begge ender', () => {
    const [bit] = strekkbiter(fra, til, 2, 3)
    expect(punkter(bit)).toEqual([
      [2, 0],
      [97, 0],
    ])
    expect(bit.merket).toBe(false)
  })

  it('gir ingenting når postene står nærmere hverandre enn symbolene', () => {
    expect(strekkbiter(fra, { x: 4, y: 0 }, 2, 3)).toEqual([])
  })

  it('legger knekkpunktene inn i linja', () => {
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [{ x: 50, y: 40 }],
      merking: 'ingen',
    }
    const [bit] = strekkbiter(fra, til, 5, 5, leg)
    expect(bit.punkter).toHaveLength(3)
    expect(bit.punkter[1]).toEqual({ x: 50, y: 40 })
  })

  it('sikter innkortingen mot knekken, ikke mot posten bak den', () => {
    // Knekken ligger rett opp fra første post. Uten dette ville linja startet
    // ved siden av ringen framfor på den.
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [{ x: 0, y: 50 }],
      merking: 'ingen',
    }
    const [bit] = strekkbiter(fra, til, 5, 5, leg)
    expect(punkter(bit)[0]).toEqual([0, 5])
  })

  it('går ikke tilbake inn i ringen når buen rundt en post begynner der inne', () => {
    // Naboposten står så tett at buen rundt den begynner 3 mm fra midten, inne
    // i ringen på 5. Siktet linja mot det punktet, begynte den på kanten av
    // ringen og gikk tilbake inn før den fulgte buen.
    const bends = [{ x: 3, y: 0 }, { x: 4, y: 4 }, { x: 8, y: 6 }, { x: 12, y: 4 }, { x: 13, y: 0 }]
    const leg: Leg = { fromId: 'a', toId: 'b', bends, merking: 'ingen' }
    for (const [bit, midt] of [
      [strekkbiter(fra, til, 5, 5, leg)[0]!, fra],
      [strekkbiter(til, fra, 5, 5, { ...leg, bends: [...bends].reverse() })[0]!, fra],
    ] as const) {
      const avstand = bit.punkter.map((p) => Math.hypot(p.x - midt.x, p.y - midt.y))
      expect(Math.min(...avstand)).toBeCloseTo(5, 6)
      // Det første punktet ligger på linja mellom knekkene, der den krysser ringen.
      const ved = bit.punkter[avstand.indexOf(Math.min(...avstand))]!
      expect(ved.x).toBeGreaterThan(3)
      expect(ved.y / (ved.x - 3)).toBeCloseTo(4, 6)
      expect(bit.punkter.filter((p) => p.x === 3)).toEqual([])
    }
  })

  it('måler klippene fra midten av posten også når strekket begynner i en bue', () => {
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [{ x: 3, y: 0 }, { x: 3, y: 20 }],
      merking: 'ingen',
      klipp: [{ fra: 10, lengde: 4 }],
    }
    const [en, to] = strekkbiter(fra, til, 5, 5, leg)
    expect(punkter(en!)).toEqual([[3, 4], [3, 7]])
    expect(punkter(to!)[0]).toEqual([3, 11])
  })

  it('merker hele strekket', () => {
    const leg: Leg = { fromId: 'a', toId: 'b', bends: [], merking: 'hele' }
    const biter = strekkbiter(fra, til, 2, 2, leg)
    expect(biter).toHaveLength(1)
    expect(biter[0].merket).toBe(true)
  })

  it('deler strekket der merkinga slutter', () => {
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [{ x: 40, y: 0 }],
      merking: 'første-del',
      merkeSkille: { x: 40, y: 0 },
    }
    const biter = strekkbiter(fra, til, 2, 2, leg)
    expect(biter.map((b) => b.merket)).toEqual([true, false])
    expect(punkter(biter[0])).toEqual([
      [2, 0],
      [40, 0],
    ])
    expect(punkter(biter[1])).toEqual([
      [40, 0],
      [98, 0],
    ])
  })

  it('merker den siste delen når merkinga begynner underveis', () => {
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [{ x: 60, y: 0 }],
      merking: 'siste-del',
      merkeSkille: { x: 60, y: 0 },
    }
    const biter = strekkbiter(fra, til, 2, 2, leg)
    expect(biter.map((b) => b.merket)).toEqual([false, true])
  })

  it('finner skillet selv om det er avrundet bort fra knekkpunktet', () => {
    // Purple Pen lagrer koordinatene som desimaltall, og skillet er skrevet ut
    // for seg. En sammenlikning på likhet ville mistet merkinga her.
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [{ x: 40, y: 0 }],
      merking: 'første-del',
      merkeSkille: { x: 40.0001, y: 0.00004 },
    }
    const biter = strekkbiter(fra, til, 2, 2, leg)
    expect(biter).toHaveLength(2)
    expect(biter[0].merket).toBe(true)
  })

  it('lar hele strekket være merket når skillet mangler', () => {
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [],
      merking: 'første-del',
    }
    const biter = strekkbiter(fra, til, 2, 2, leg)
    expect(biter).toHaveLength(1)
    expect(biter[0].merket).toBe(true)
  })
})

describe('strekklengdeMm', () => {
  it('måler luftlinja når strekket er rett', () => {
    expect(strekklengdeMm(fra, til)).toBe(100)
  })

  it('måler om knekken', () => {
    const leg: Leg = {
      fromId: 'a',
      toId: 'b',
      bends: [{ x: 50, y: 50 }],
      merking: 'ingen',
    }
    // To sider i en rettvinklet trekant med katetene 50 og 50.
    expect(strekklengdeMm(fra, til, leg)).toBeCloseTo(2 * Math.hypot(50, 50), 6)
  })
})

describe('legOppslag', () => {
  const felles: Leg = { fromId: 'a', toId: 'b', bends: [], merking: 'hele' }
  const løype1: Leg = {
    fromId: 'a',
    toId: 'b',
    courseId: '1',
    bends: [{ x: 1, y: 1 }],
    merking: 'ingen',
  }
  const løype2: Leg = {
    fromId: 'a',
    toId: 'b',
    courseId: '2',
    bends: [{ x: 2, y: 2 }],
    merking: 'ingen',
  }

  it('holder strekk fra andre løyper utenfor', () => {
    const map = legOppslag([løype1, løype2], '2')
    expect(map.get(legNøkkel('a', 'b'))).toBe(løype2)
  })

  it('lar strekket for løypa gå foran det som gjelder alle', () => {
    expect(legOppslag([felles, løype1], '1').get(legNøkkel('a', 'b'))).toBe(
      løype1,
    )
    expect(legOppslag([løype1, felles], '1').get(legNøkkel('a', 'b'))).toBe(
      løype1,
    )
  })

  it('bruker strekk uten løype når ingen løype er valgt', () => {
    const map = legOppslag([felles, løype1], undefined)
    expect(map.get(legNøkkel('a', 'b'))).toBe(felles)
  })
})

describe('kuttKryssinger', () => {
  const bit = (...p: [number, number][]) => [{ punkter: p.map(([x, y]) => ({ x, y })), merket: false }]

  it('kutter det senere strekket der det krysser et tidligere, og lar det første stå', () => {
    const strekk = [bit([0, 0], [10, 0]), bit([10, 0], [10, 10]), bit([10, 10], [5, -5])]
    const ut = kuttKryssinger(strekk, 1)
    expect(ut[0]).toEqual(strekk[0])
    expect(ut[2]).toHaveLength(2)
    // Kuttet ligger rundt krysningen med x-aksen.
    const [før, etter] = ut[2]!
    expect(før!.punkter.at(-1)!.y).toBeGreaterThan(0.9)
    expect(etter!.punkter[0]!.y).toBeLessThan(-0.9)
  })

  it('kutter ikke strekk som bare møtes i samme post', () => {
    const strekk = [bit([0, 0], [10, 0]), bit([10, 0], [10, 10])]
    expect(kuttKryssinger(strekk, 1)).toEqual(strekk)
  })
})
