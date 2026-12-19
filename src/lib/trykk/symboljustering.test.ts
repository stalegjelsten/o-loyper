import { describe, expect, it } from 'vitest'
import type { OcadSymbol } from './ocadTegner'
import { isom2030Norge, kartsymboler, medSymboljustering, rensSymboljustering, symbolskala, type Kartsymbol } from './symboljustering'

const sym = (nummer: string, navn: string, type: number, strek?: number, tagg?: number): Kartsymbol => ({
  nummer,
  navn,
  type,
  ...(strek !== undefined ? { strek } : {}),
  ...(tagg !== undefined ? { tagg } : {}),
})

describe('symboljustering', () => {
  it('renser bort det som ikke gjør noe', () => {
    expect(rensSymboljustering({ '101.0': {}, '201.0': { tagg: 0.33, strek: 'x' } })).toEqual({ '201.0': { tagg: 0.33 } })
    expect(rensSymboljustering({ '101.0': { overtrykk: false } })).toBeUndefined()
    expect(rensSymboljustering(null)).toBeUndefined()
    expect(rensSymboljustering({ '201.0': { taggerEtterHovedretning: true } })).toEqual({
      '201.0': { taggerEtterHovedretning: true },
    })
    expect(rensSymboljustering({ '201.0': { taggerEtterHovedretning: 'ja' } })).toBeUndefined()
  })

  it('gir Norges forslag til ISOM 2030 for symbolene i kartet', () => {
    const symboler = [
      sym('101.0', 'Høydekurve', 2, 0.14),
      sym('102.0', 'Tellekurve', 2, 0.25),
      sym('201.0', 'Stup', 2, 0.35, 0.5),
      sym('202.0', 'Skrent', 2, 0.25),
      sym('202.1', 'Skrent med tagger', 2, 0.25, 0.4),
      sym('203.0', 'Liten skrent', 2, 0.25, 0.3),
      sym('308.0', 'Myr', 3),
      sym('309.0', 'Smal myr', 2, 0.25),
      sym('401.0', 'Åpen mark', 3),
    ]
    expect(isom2030Norge(symboler)).toEqual({
      '101.0': { overtrykk: true },
      '102.0': { overtrykk: true },
      '201.0': { tagg: 0.33 },
      '202.1': { tagg: 0.33, strek: 0.18 },
      '308.0': { overtrykk: true },
      '309.0': { overtrykk: true },
    })
  })

  it('forstørrer målene som kartets symboler', () => {
    const symboler = [sym('101.0', 'Høydekurve', 2, 0.21), sym('202.1', 'Skrent med tagger', 2, 0.375, 0.6)]
    expect(symbolskala(symboler)).toBe(1.5)
    expect(isom2030Norge(symboler, 1.5)['202.1']).toEqual({ tagg: 0.495, strek: 0.27 })
  })

  it('tar vare på de nye målene og avviser det som ikke er tall', () => {
    expect(
      rensSymboljustering({ '505.0': { hoved: 2, mellomrom: 0.25, skravurVinkel: -45, størrelse: 5, dobbelKant: 'x' } }),
    ).toEqual({ '505.0': { hoved: 2, mellomrom: 0.25, skravurVinkel: -45 } })
  })

  it('leser målene i symbolene og legger på endringene uten å røre kartfila', () => {
    const sti: OcadSymbol = {
      type: 2, symNum: 505000, number: '505.0', description: 'Sti', status: 0,
      lineWidth: 25, mainLength: 200, endLength: 100, mainGap: 25,
    }
    const vei: OcadSymbol = {
      type: 2, symNum: 503000, number: '503.0', description: 'Vei', status: 0, lineWidth: 0,
      doubleLine: {
        dblMode: 1, dblFlags: 1, dblFillColor: 3, dblLeftColor: 1, dblRightColor: 1,
        dblWidth: 40, dblLeftWidth: 14, dblRightWidth: 14, dblLength: 0, dblGap: 0,
      },
    }
    const myr: OcadSymbol = {
      type: 3, symNum: 310000, number: '310.0', description: 'Myr', status: 0,
      hatchMode: 2, hatchDist: 50, hatchLineWidth: 10, hatchAngle1: 0, hatchAngle2: 900,
    }
    const stein: OcadSymbol = {
      type: 1, symNum: 206000, number: '206.0', description: 'Stein', status: 0,
      elements: [{ type: 4, flags: 0, color: 1, lineWidth: 0, diameter: 40, coords: [Object.assign([10, -20], { xFlags: 0, yFlags: 0 })] }],
    }
    const lest = kartsymboler([sti, vei, myr, stein])
    expect(lest.find((s) => s.nummer === '505.0')).toMatchObject({
      strek: 0.25,
      stipling: { hoved: 2, ende: 1, mellomrom: 0.25, sekundært: 0, endemellomrom: 0 },
    })
    expect(lest.find((s) => s.nummer === '503.0')?.dobbel).toEqual({ bredde: 0.4, kant: 0.14 })
    expect(lest.find((s) => s.nummer === '310.0')?.skravur).toEqual({ avstand: 0.5, strek: 0.1, vinkel: 0 })

    const { symboler } = medSymboljustering([sti, vei, myr, stein], {
      '505.0': { hoved: 3, mellomrom: 0.4, taggerEtterHovedretning: true },
      '503.0': { dobbelBredde: 0.5, dobbelKant: 0.18 },
      '310.0': { skravurAvstand: 0.6, skravurVinkel: 30 },
      '206.0': { størrelse: 150 },
    })
    expect(symboler[0]).toMatchObject({ mainLength: 300, mainGap: 40, endLength: 100, etterHovedretning: true })
    expect(symboler[1]!.etterHovedretning).toBeUndefined()
    expect(symboler[1]!.doubleLine).toMatchObject({ dblWidth: 50, dblLeftWidth: 18, dblRightWidth: 18 })
    // Den kryssende skravuren dreies like mye.
    expect(symboler[2]).toMatchObject({ hatchDist: 60, hatchAngle1: 300, hatchAngle2: 1200 })
    const prikk = symboler[3]!.elements![0]!
    expect(prikk.diameter).toBe(60)
    expect([prikk.coords[0]![0], prikk.coords[0]![1]]).toEqual([15, -30])
    expect(prikk.coords[0]!.yFlags).toBe(0)
    // Kartfila er urørt.
    expect(sti.mainLength).toBe(200)
    expect(stein.elements![0]!.diameter).toBe(40)
  })
})
