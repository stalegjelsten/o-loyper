import { describe, expect, it } from 'vitest'
import type { OcadKoordinat } from '../kartsymboler'
import { FLYTT, KURVE, LINJE, omriss } from './bane'
import type { OcadKart, OcadObjekt, OcadSymbol } from './ocadTegner'
import { kartfarger, medFargejustering, tegnOcad } from './ocadTegner'
import type { Fyll, Klipp, Primitiv, Strek, Tekst } from './tegneliste'
import { ENDE_BUTT, ENDE_RUND, HJØRNE_RUNDT, HJØRNE_SKÅRET } from './tegneliste'
import { linjebredde } from './tekstbredde'

const pkt = (x: number, y: number, xFlags = 0, yFlags = 0): OcadKoordinat =>
  Object.assign([x, y], { xFlags, yFlags })

const SVART = 2
const BRUN = 15
const GUL = 32
const BLÅ = 16

function farge(number: number, renderOrder: number, cmyk: number[]) {
  return { number, name: `farge ${number}`, cmyk, renderOrder }
}

function kart(symbols: Partial<OcadSymbol>[], objects: Partial<OcadObjekt>[]): OcadKart {
  const colors: OcadKart['colors'] = []
  colors[SVART] = farge(SVART, 0, [0, 0, 0, 100])
  colors[BRUN] = farge(BRUN, 1, [25, 75, 100, 0])
  colors[BLÅ] = farge(BLÅ, 2, [100, 0, 0, 0])
  colors[GUL] = farge(GUL, 3, [0, 27, 79, 0])
  return {
    colors,
    symbols: symbols.map((s) => ({
      number: `${Math.floor(s.symNum! / 1000)}.${s.symNum! % 1000}`,
      description: '',
      status: 0,
      ...s,
    })) as OcadSymbol[],
    objects: objects.map((o) => ({ ang: 0, objIndex: { status: 1 }, ...o })) as OcadObjekt[],
  }
}

const linje = (s: Partial<OcadSymbol>): Partial<OcadSymbol> => ({
  type: 2,
  symNum: 1000,
  lineColor: SVART,
  lineWidth: 0,
  lineStyle: 0,
  ...s,
})

const alle = (lag: Primitiv[] | undefined, t: Primitiv['t']) => (lag ?? []).filter((p) => p.t === t)

/** Antall delbaner: hver begynner med en flytting. */
function delbaner(bane: number[]): number {
  let n = 0
  let i = 0
  while (i < bane.length) {
    const op = bane[i++]!
    if (op === FLYTT) n++
    i += op === KURVE ? 6 : op === 3 ? 0 : 2
  }
  return n
}

describe('tegnOcad', () => {
  it('tegner en høydekurve som én strek med kurvene i behold', () => {
    const t = tegnOcad(
      kart(
        [linje({ lineColor: BRUN, lineWidth: 21, lineStyle: 1 })],
        [
          {
            objType: 2,
            sym: 1000,
            coordinates: [pkt(0, 0), pkt(100, 0, 1), pkt(200, 100, 2), pkt(200, 200)],
          },
        ],
      ),
    )
    expect(t.liste.lag.get(BRUN)).toEqual([
      {
        t: 'strek',
        bane: [FLYTT, 0, 0, KURVE, 1, 0, 2, 1, 2, 2],
        bredde: 0.21,
        ende: ENDE_RUND,
        hjørne: HJØRNE_RUNDT,
      },
    ])
    expect(t.advarsler).toEqual([])
  })

  it('tynner linja i linjesymbolene den får beskjed om', () => {
    const t = tegnOcad(
      kart(
        [linje({ symNum: 101000, lineColor: BRUN, lineWidth: 14 })],
        [{ objType: 2, sym: 101000, coordinates: [pkt(0, 0), pkt(100, 0)] }],
      ),
      undefined,
      { strekandel: (s) => (s.number === '101.0' ? 0.75 : 1) },
    )
    expect((alle(t.liste.lag.get(BRUN), 'strek')[0] as Strek).bredde).toBeCloseTo(0.105)
  })

  it('finner rutenettet til nordlinjene (601), også der linjene er kuttet', () => {
    const t = tegnOcad(
      kart(
        [
          linje({ symNum: 601000, lineColor: BLÅ, lineWidth: 18 }),
          linje({ symNum: 506000, lineColor: SVART, lineWidth: 18 }),
        ],
        [
          // Linja ved x = 0 er kuttet i to, og den ved x = 120 mm mangler.
          { objType: 2, sym: 601000, coordinates: [pkt(0, 0), pkt(0, 3000)] },
          { objType: 2, sym: 601000, coordinates: [pkt(0, 3500), pkt(0, 9000)] },
          { objType: 2, sym: 601000, coordinates: [pkt(4000, 0), pkt(4000, 9000)] },
          { objType: 2, sym: 601000, coordinates: [pkt(8000, 9000), pkt(8000, 0)] },
          { objType: 2, sym: 601000, coordinates: [pkt(16000, 0), pkt(16000, 9000)] },
          { objType: 2, sym: 506000, coordinates: [pkt(0, 0), pkt(1000, 0)] },
        ],
      ),
    )
    const g = t.liste.nordlinjegitter!
    expect(g.retning.x).toBeCloseTo(0)
    expect(g.retning.y).toBeCloseTo(1)
    expect(g.avstand).toBeCloseTo(40)
    expect(Math.min(g.fase, 40 - g.fase)).toBeCloseTo(0)
    expect(g.bredde).toBeCloseTo(0.18)
    expect(g.farge).toBe(BLÅ)
    expect(g.css).toBe('rgb(0, 255, 255)')
  })

  it('finner nordlinjene i en skravert flate når kartet ikke har linjer', () => {
    const t = tegnOcad(
      kart(
        [{ type: 3, symNum: 601200, hatchMode: 1, hatchColor: SVART, hatchDist: 4000, hatchLineWidth: 15, hatchAngle1: 900 }],
        [{ objType: 3, sym: 601200, coordinates: [pkt(0, 0), pkt(10000, 0), pkt(10000, 10000), pkt(0, 10000)] }],
      ),
    )
    const g = t.liste.nordlinjegitter!
    expect(g.retning.y).toBeCloseTo(1)
    expect(g.avstand).toBeCloseTo(40)
    expect(g.fase).toBe(0)
    expect(g.bredde).toBeCloseTo(0.15)
  })

  it('gir fargene i tabellens rekkefølge, med CMYK fra 0 til 1', () => {
    const t = tegnOcad(kart([], []))
    expect(t.farger.map((f) => f.nummer)).toEqual([SVART, BRUN, BLÅ, GUL])
    expect(t.farger[1]).toMatchObject({ cmyk: [0.25, 0.75, 1, 0], orden: 1 })
  })

  it('blander fargene som har overtrykk i fargetabellen', () => {
    const k = kart([], [])
    // Strengene står i tabellens rekkefølge: svart, brun, blå, gul.
    k.parameterStrings = { 9: [{ o: '1' }, { o: '0' }, {}, undefined] }
    const t = tegnOcad(k)
    expect(t.farger.find((f) => f.nummer === SVART)?.blandes).toBe(true)
    expect(t.farger.filter((f) => f.blandes).map((f) => f.nummer)).toEqual([SVART])
  })

  it('dekker med alle farger når kartet ikke har fargestrengene', () => {
    expect(tegnOcad(kart([], [])).farger.some((f) => f.blandes)).toBe(false)
  })

  it('stipler en sti i biter som går opp i lengden', () => {
    const t = tegnOcad(
      kart(
        [linje({ lineWidth: 27, mainLength: 150, endLength: 150, mainGap: 38, minSym: -1 })],
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(1000, 0)] }],
      ),
    )
    const [strek] = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    // 10 mm rommer fem mellomrom og seks streker.
    expect(delbaner(strek!.bane)).toBe(6)
    expect(strek!.bane.slice(0, 3)).toEqual([FLYTT, 0, 0])
    expect(strek!.bane.at(-2)).toBeCloseTo(10)
  })

  it('lar strekene møtes i et hjørnepunkt, uten hakk', () => {
    const t = tegnOcad(
      kart(
        [linje({ lineWidth: 27, mainLength: 150, endLength: 150, mainGap: 38, minSym: -1 })],
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(500, 0, 0, 1), pkt(500, 500)] }],
      ),
    )
    const [strek] = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    // Hver halvdel har tre streker; de to som møtes i hjørnet er én delbane.
    expect(delbaner(strek!.bane)).toBe(5)
    const hjørne = strek!.bane.findIndex((v, i) => v === LINJE && strek!.bane[i + 1] === 5 && strek!.bane[i + 2] === 0)
    expect(hjørne).toBeGreaterThan(-1)
    expect(strek!.bane[hjørne + 3]).toBe(LINJE)
  })

  it('setter tagger på høyre side av en skrent', () => {
    const tagg = { type: 1, flags: 0, color: SVART, lineWidth: 18, diameter: 0, coords: [pkt(0, 0), pkt(0, -87)] }
    const t = tegnOcad(
      kart(
        [linje({ lineWidth: 52, lineStyle: 1, mainLength: 75, endLength: 9, minSym: 0, nPrimSym: 1, primSymElements: [tagg] })],
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(300, 0)] }],
      ),
    )
    const streker = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    const tagger = streker.find((s) => s.bredde === 0.18)!
    const linja = streker.find((s) => s.bredde === 0.52)!
    expect(linja.bane).toEqual([FLYTT, 0, 0, LINJE, 3, 0])
    // Halvannen tagg mer enn det er plass til med full avstand: fem, litt tettere.
    expect(delbaner(tagger.bane)).toBe(5)
    // Linja går mot øst, så høyre er sør: taggene peker nedover.
    const boks = omriss(tagger.bane)
    expect(boks.maxY).toBeCloseTo(0)
    expect(boks.minY).toBeCloseTo(-0.87)
    expect(tagger).toMatchObject({ ende: ENDE_BUTT, hjørne: HJØRNE_SKÅRET })
  })

  it('korter inn taggene og tynner grunnlinja med symboljusteringen', () => {
    const tagg = { type: 1, flags: 0, color: SVART, lineWidth: 18, diameter: 0, coords: [pkt(0, -10), pkt(0, -87)] }
    const k = kart(
      [linje({ lineWidth: 25, lineStyle: 1, mainLength: 75, endLength: 9, minSym: 0, nPrimSym: 1, primSymElements: [tagg] })],
      [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(300, 0)] }],
    )
    const t = tegnOcad(k, undefined, { symboler: { '1.0': { strek: 0.18, tagg: 0.33 } } })
    const streker = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    expect(streker.map((s) => s.bredde).sort()).toEqual([0.18, 0.18])
    const boks = omriss(streker.find((s) => delbaner(s.bane) > 1)!.bane)
    // Enden ved linja står fast.
    expect(boks.maxY).toBeCloseTo(-0.1)
    expect(boks.minY).toBeCloseTo(-0.43)
    // Kartfila er urørt.
    expect(k.symbols[0]!.lineWidth).toBe(25)
  })

  it('stipler en linje med strekene og mellomrommene fra symboljusteringen', () => {
    const k = kart(
      [linje({ lineWidth: 25, mainLength: 400, endLength: 200, mainGap: 100, minSym: 0 })],
      [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(3000, 0)] }],
    )
    const streker = (j?: Record<string, object>) =>
      delbaner((alle(tegnOcad(k, undefined, j ? { symboler: j } : {}).liste.lag.get(SVART), 'strek') as Strek[])[0]!.bane)
    const før = streker()
    expect(streker({ '1.0': { hoved: 2, ende: 1 } })).toBeGreaterThan(før)
    // Uten mellomrom blir stien en hel linje.
    expect(streker({ '1.0': { mellomrom: 0 } })).toBe(1)
    expect(k.symbols[0]!.mainLength).toBe(400)
  })

  it('tegner et punktsymbol slik det er tegnet på nytt i symboltegneren', () => {
    const k = kart(
      [{ type: 1, symNum: 1000, elements: [{ type: 4, flags: 0, color: SVART, lineWidth: 0, diameter: 40, coords: [pkt(0, 0)] }] }],
      [{ objType: 1, sym: 1000, coordinates: [pkt(1000, 1000)] }],
    )
    const t = tegnOcad(k, undefined, {
      symboler: { '1.0': { tegning: { symbol: [{ slag: 'ring', farge: BRUN, strek: 0.1, diameter: 0.6, punkter: [[0, 0]] }] } } },
    })
    expect(alle(t.liste.lag.get(SVART), 'fyll')).toHaveLength(0)
    expect((alle(t.liste.lag.get(BRUN), 'strek') as Strek[]).map((s) => s.bredde)).toEqual([0.1])
  })

  it('tegner et symbol med overtrykk i en kopi av fargen som blandes', () => {
    const k = kart(
      [linje({ symNum: 1000, lineColor: BRUN, lineWidth: 14 }), linje({ symNum: 2000, lineColor: BRUN, lineWidth: 30 })],
      [
        { objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(300, 0)] },
        { objType: 2, sym: 2000, coordinates: [pkt(0, 100), pkt(300, 100)] },
      ],
    )
    const t = tegnOcad(k, undefined, {
      symboler: { '1.0': { overtrykk: true } },
      fargejustering: { [String(BRUN)]: { styrke: 0.5 } },
    })
    const kopi = t.farger.find((f) => f.kilde === BRUN)!
    expect(kopi).toMatchObject({ blandes: true, orden: 0.75, cmyk: [0.125, 0.375, 0.5, 0] })
    expect((alle(t.liste.lag.get(kopi.nummer), 'strek') as Strek[]).map((s) => s.bredde)).toEqual([0.14])
    expect((alle(t.liste.lag.get(BRUN), 'strek') as Strek[]).map((s) => s.bredde)).toEqual([0.3])
    expect(t.farger.find((f) => f.nummer === BRUN)?.blandes).toBeUndefined()
  })

  it('lar taggene på et stup stråle ut fra en bue, men ikke møtes på innsiden, etter hovedretningen', () => {
    // Som 201 i et norsk kart: taggen henger til høyre for linja (negativ y).
    const tagg = { type: 1, flags: 0, color: SVART, lineWidth: 18, diameter: 0, coords: [pkt(0, 0), pkt(0, -87)] }
    const stup = linje({ lineWidth: 52, mainLength: 75, endLength: 9, mainGap: 0, nPrimSym: 1, primSymElements: [tagg] })
    // En halvsirkel med radius 1 mm over origo.
    const bue = Array.from({ length: 33 }, (_, i) => Math.PI - (i * Math.PI) / 32).map((t) =>
      pkt(Math.round(100 * Math.cos(t)), Math.round(100 * Math.sin(t))),
    )
    /** Retningen hver tagg peker, fra linja og ut, i grader. */
    const taggretninger = (coordinates: OcadKoordinat[]) => {
      const t = tegnOcad(kart([stup], [{ objType: 2, sym: 1000, coordinates }]), undefined, {
        symboler: { '1.0': { taggerEtterHovedretning: true } },
      })
      const streker = (alle(t.liste.lag.get(SVART), 'strek') as Strek[]).filter((st) => Math.abs(st.bredde - 0.18) < 1e-9)
      const ut: { x: number; y: number; grader: number }[] = []
      for (const st of streker) {
        for (let i = 0; i + 5 < st.bane.length; i += 6) {
          const [, x0, y0, , x1, y1] = st.bane.slice(i, i + 6) as number[]
          ut.push({ x: x0!, y: y0!, grader: (Math.atan2(y1! - y0!, x1! - x0!) * 180) / Math.PI })
        }
      }
      return ut
    }

    // Med klokka over toppen står taggene innover, mot midten: like, rett ned.
    const inn = taggretninger(bue)
    expect(inn.length).toBeGreaterThan(2)
    for (const t of inn) expect(t.grader).toBeCloseTo(-90, 0)

    // Mot klokka står de utover, og stråler ut fra midten av buen.
    const ut = taggretninger([...bue].reverse())
    expect(ut.length).toBeGreaterThan(2)
    for (const t of ut) {
      const fraMidten = (Math.atan2(t.y, t.x) * 180) / Math.PI
      const avvik = Math.abs(((t.grader - fraMidten + 540) % 360) - 180)
      expect(avvik).toBeLessThan(12)
    }
  })

  it('tegner prikker langs en linje uten strek', () => {
    const prikk = { type: 4, flags: 0, color: SVART, lineWidth: 0, diameter: 33, coords: [pkt(0, 0)] }
    const t = tegnOcad(
      kart(
        [linje({ mainLength: 68, minSym: 0, nPrimSym: 1, primSymElements: [prikk] })],
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(680, 0)] }],
      ),
    )
    const lag = t.liste.lag.get(SVART)!
    expect(alle(lag, 'strek')).toHaveLength(0)
    const [fyll] = alle(lag, 'fyll') as Fyll[]
    expect(delbaner(fyll!.bane)).toBe(11)
  })

  it('lar prikkene avta i størrelse mot slutten av linja', () => {
    const prikk = { type: 4, flags: 0, color: SVART, lineWidth: 0, diameter: 40, coords: [pkt(0, 0)] }
    const radier = (decMode: number) => {
      const t = tegnOcad(
        kart(
          [linje({ mainLength: 100, minSym: 0, nPrimSym: 1, primSymElements: [prikk], decrease: { decMode, decSymbolSize: 50 } })],
          [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(400, 0)] }],
        ),
      )
      const bane = (alle(t.liste.lag.get(SVART), 'fyll')[0] as Fyll).bane
      const ut: number[] = []
      // Hver sirkel begynner ytterst til høyre og går først til toppen.
      for (let i = 0; i < bane.length; i += 32) ut.push(+(bane[i + 9]! - bane[i + 2]!).toFixed(4))
      expect(t.advarsler).toEqual([])
      return ut
    }
    expect(radier(0)).toEqual([0.2, 0.2, 0.2, 0.2, 0.2])
    // Mot slutten: fra full størrelse til halv.
    expect(radier(1)).toEqual([0.2, 0.175, 0.15, 0.125, 0.1])
    // Mot begge ender: full størrelse på midten.
    expect(radier(2)).toEqual([0.1, 0.15, 0.2, 0.15, 0.1])
  })

  it('lar strekbredden i symbolet følge med bare når symbolet ber om det', () => {
    const tagg = { type: 1, flags: 0, color: SVART, lineWidth: 20, diameter: 0, coords: [pkt(0, 0), pkt(0, -100)] }
    const bredder = (decSymbolWidth: boolean) => {
      const t = tegnOcad(
        kart(
          [linje({ mainLength: 100, minSym: 0, nPrimSym: 1, primSymElements: [tagg], decrease: { decMode: 1, decSymbolSize: 50, decSymbolWidth } })],
          [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(200, 0)] }],
        ),
      )
      const streker = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
      return {
        bredder: streker.map((s) => +s.bredde.toFixed(4)).sort((a, b) => a - b),
        lengder: streker.map((s) => +omriss(s.bane).minY.toFixed(4)).sort((a, b) => a - b),
      }
    }
    expect(bredder(false).bredder).toEqual([0.2])
    expect(bredder(true).bredder).toEqual([0.1, 0.15, 0.2])
    expect(bredder(true).lengder).toEqual([-1, -0.75, -0.5])
  })

  it('setter hjørnesymbolet i halveringslinja', () => {
    const strek = { type: 1, flags: 0, color: SVART, lineWidth: 21, diameter: 0, coords: [pkt(0, -50), pkt(0, 50)] }
    const t = tegnOcad(
      kart(
        [linje({ lineWidth: 21, cornerSymElements: [strek] })],
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(1000, 0, 0, 1), pkt(1000, 1000)] }],
      ),
    )
    const streker = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    const mast = streker.find((s) => s.bane.length === 6)!
    // Linja svinger fra øst til nord, så tverrstreken står på skrå gjennom hjørnet.
    const d = 0.5 / Math.SQRT2
    expect(mast.bane[1]).toBeCloseTo(10 + d)
    expect(mast.bane[2]).toBeCloseTo(-d)
    expect(mast.bane[4]).toBeCloseTo(10 - d)
    expect(mast.bane[5]).toBeCloseTo(d)
  })

  it('tegner en vei som fyll med en kantlinje på hver side', () => {
    const t = tegnOcad(
      kart(
        [
          linje({
            doubleLine: {
              dblMode: 1, dblFlags: 1, dblFillColor: BRUN, dblLeftColor: SVART, dblRightColor: SVART,
              dblWidth: 45, dblLeftWidth: 21, dblRightWidth: 21, dblLength: 0, dblGap: 0,
            },
          }),
        ],
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(1000, 0)] }],
      ),
    )
    const [fyll] = alle(t.liste.lag.get(BRUN), 'strek') as Strek[]
    expect(fyll).toMatchObject({ bredde: 0.45, bane: [FLYTT, 0, 0, LINJE, 10, 0] })
    const kanter = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    expect(kanter.map((s) => s.bane[2])).toEqual([0.33, -0.33])
    expect(kanter.every((s) => s.bredde === 0.21)).toBe(true)
  })

  it('slår av kantlinja der veien møter en annen', () => {
    const t = tegnOcad(
      kart(
        [
          linje({
            doubleLine: {
              dblMode: 1, dblFlags: 0, dblFillColor: BRUN, dblLeftColor: SVART, dblRightColor: SVART,
              dblWidth: 40, dblLeftWidth: 20, dblRightWidth: 20, dblLength: 0, dblGap: 0,
            },
          }),
        ],
        // Det midterste stykket har ingen venstre kant.
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(100, 0, 4), pkt(200, 0), pkt(300, 0)] }],
      ),
    )
    const [venstre, høyre] = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    expect(delbaner(venstre!.bane)).toBe(2)
    expect(delbaner(høyre!.bane)).toBe(1)
  })

  it('lar en strek smalne mot enden som en fylt flate', () => {
    const t = tegnOcad(
      kart(
        [linje({ lineWidth: 40, lineStyle: 2, distFromStart: 100, distToEnd: 0 })],
        [{ objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(500, 0)] }],
      ),
    )
    const lag = t.liste.lag.get(SVART)!
    expect(alle(lag, 'strek')).toHaveLength(0)
    const [fyll] = alle(lag, 'fyll') as Fyll[]
    // Null bredde i starten, full bredde fra 1 mm og ut.
    expect(fyll!.bane.slice(0, 9)).toEqual([FLYTT, 0, 0, LINJE, 1, 0.2, LINJE, 5, 0.2])
  })

  it('fyller en flate med hull, og tegner kantlinja rundt', () => {
    const t = tegnOcad(
      kart(
        [
          { type: 3, symNum: 3000, fillOn: true, fillColor: BLÅ, borderOn: true, borderSym: 1000 },
          linje({ lineWidth: 18 }),
        ],
        [
          {
            objType: 3,
            sym: 3000,
            coordinates: [
              pkt(0, 0), pkt(1000, 0), pkt(1000, 1000),
              pkt(400, 200, 0, 2), pkt(600, 200), pkt(600, 400),
            ],
          },
        ],
      ),
    )
    const [fyll] = alle(t.liste.lag.get(BLÅ), 'fyll') as Fyll[]
    expect(fyll!.jevnOdde).toBe(true)
    expect(delbaner(fyll!.bane)).toBe(2)
    const [kant] = alle(t.liste.lag.get(SVART), 'strek') as Strek[]
    expect(delbaner(kant!.bane)).toBe(2)
    expect(kant!.bane.filter((v, i) => v === 3 && i > 0).length).toBeGreaterThanOrEqual(2)
  })

  it('skraverer en myr med streker i et fast rutenett, klippet mot kanten', () => {
    const myr = { type: 3, symNum: 3000, hatchMode: 1, hatchColor: BLÅ, hatchLineWidth: 15, hatchDist: 45, hatchAngle1: 0 }
    const t = tegnOcad(
      kart(
        [myr],
        [
          { objType: 3, sym: 3000, coordinates: [pkt(0, 10), pkt(300, 10), pkt(300, 200), pkt(0, 200)] },
          { objType: 3, sym: 3000, coordinates: [pkt(300, 50), pkt(600, 50), pkt(600, 200), pkt(300, 200)] },
        ],
      ),
    )
    const [a, b] = alle(t.liste.lag.get(BLÅ), 'klipp') as Klipp[]
    const høyder = (k: Klipp) => {
      const bane = (k.innhold[0] as Strek).bane
      const ut: number[] = []
      for (let i = 0; i < bane.length; i += 6) ut.push(bane[i + 2]!)
      return ut
    }
    expect(a!.innhold[0]).toMatchObject({ t: 'strek', bredde: 0.15 })
    expect(høyder(a!)).toEqual([0.45, 0.9, 1.35, 1.8])
    // Naboflata begynner høyere opp, men strekene ligger på samme høyder.
    expect(høyder(b!)).toEqual([0.9, 1.35, 1.8])
  })

  it('dreier myrskravuren mot nord ved misvisningen', () => {
    const myr = { type: 3, symNum: 3000, flags: 0, hatchMode: 1, hatchColor: BLÅ, hatchLineWidth: 15, hatchDist: 45, hatchAngle1: 0 }
    const t = tegnOcad(
      kart([myr], [{ objType: 3, sym: 3000, coordinates: [pkt(0, 0), pkt(300, 0), pkt(300, 300), pkt(0, 300)] }]),
      undefined,
      { symboldreining: 0.2 },
    )
    const [k] = alle(t.liste.lag.get(BLÅ), 'klipp') as Klipp[]
    const bane = (k!.innhold[0] as Strek).bane
    expect(Math.atan2(bane[5]! - bane[2]!, bane[4]! - bane[1]!) % Math.PI).toBeCloseTo(0.2)
  })

  it('legger kryss-skravur i to retninger', () => {
    const t = tegnOcad(
      kart(
        [{ type: 3, symNum: 3000, hatchMode: 2, hatchColor: SVART, hatchLineWidth: 30, hatchDist: 180, hatchAngle1: -450, hatchAngle2: 450 }],
        [{ objType: 3, sym: 3000, coordinates: [pkt(0, 0), pkt(1000, 0), pkt(1000, 1000), pkt(0, 1000)] }],
      ),
    )
    const [k] = alle(t.liste.lag.get(SVART), 'klipp') as Klipp[]
    const bane = (k!.innhold[0] as Strek).bane
    const retninger = new Set<number>()
    for (let i = 0; i < bane.length; i += 6) {
      retninger.add(Math.sign((bane[i + 5]! - bane[i + 2]!) * (bane[i + 4]! - bane[i + 1]!)))
    }
    expect([...retninger].sort()).toEqual([-1, 1])
  })

  it('fyller en flate med prikker, forskjøvet i annenhver rad', () => {
    const prikk = { type: 4, flags: 0, color: SVART, lineWidth: 0, diameter: 30, coords: [pkt(0, 0)] }
    const t = tegnOcad(
      kart(
        [{ type: 3, symNum: 3000, fillOn: true, fillColor: GUL, structMode: 2, structWidth: 100, structHeight: 100, structAngle: 0, elements: [prikk] }],
        [{ objType: 3, sym: 3000, coordinates: [pkt(10, 10), pkt(390, 10), pkt(390, 290), pkt(10, 290)] }],
      ),
    )
    expect(alle(t.liste.lag.get(GUL), 'fyll')).toHaveLength(1)
    const [k] = alle(t.liste.lag.get(SVART), 'klipp') as Klipp[]
    const bane = (k!.innhold[0] as Fyll).bane
    const sentre: [number, number][] = []
    for (let i = 0; i < bane.length; i += 32) sentre.push([bane[i + 1]! - 0.15, bane[i + 2]!])
    const rad = (y: number) => sentre.filter((c) => Math.abs(c[1] - y) < 1e-9).map((c) => +c[0].toFixed(3))
    expect(rad(2)).toEqual([0, 1, 2, 3, 4])
    expect(rad(1)).toEqual([0.5, 1.5, 2.5, 3.5])
  })

  it('tegner bare hele prikker med midten innenfor når mønsteret ikke skal klippes', () => {
    const prikk = { type: 4, flags: 0, color: SVART, lineWidth: 0, diameter: 30, coords: [pkt(0, 0)] }
    const t = tegnOcad(
      kart(
        [{ type: 3, symNum: 3000, structMode: 1, structDraw: 3, structWidth: 100, structHeight: 100, elements: [prikk] }],
        [{ objType: 3, sym: 3000, coordinates: [pkt(50, 50), pkt(250, 50), pkt(250, 250), pkt(50, 250)] }],
      ),
    )
    const lag = t.liste.lag.get(SVART)!
    expect(alle(lag, 'klipp')).toHaveLength(0)
    expect(delbaner((alle(lag, 'fyll')[0] as Fyll).bane)).toBe(4)
  })

  it('dreier et punktsymbol med objektet', () => {
    const strek = { type: 1, flags: 1, color: BRUN, lineWidth: 21, diameter: 0, coords: [pkt(0, 0), pkt(0, 69)] }
    const ring = { type: 3, flags: 0, color: BRUN, lineWidth: 20, diameter: 100, coords: [pkt(0, 0)] }
    const t = tegnOcad(
      kart(
        [{ type: 1, symNum: 1000, elements: [strek, ring] }],
        // 90 grader mot klokka: det som pekte opp, peker mot vest.
        [{ objType: 1, sym: 1000, ang: 900, coordinates: [pkt(500, 500)] }],
      ),
    )
    const streker = alle(t.liste.lag.get(BRUN), 'strek') as Strek[]
    const fall = streker.find((s) => s.ende === ENDE_RUND)!
    expect(fall.bane[4]).toBeCloseTo(5 - 0.69)
    expect(fall.bane[5]).toBeCloseTo(5)
    // Diameteren er ringens ytterkant, så streken ligger innenfor.
    const sirkel = streker.find((s) => s.ende === ENDE_BUTT)!
    expect(omriss(sirkel.bane).maxX).toBeCloseTo(5 + 0.4)
  })

  it('dreier symboler som står mot nord tilbake ved misvisningen, men ikke dem med en vinkel', () => {
    // En strek fra midten og rett opp, 0,69 mm.
    const strek = { type: 1, flags: 1, color: BRUN, lineWidth: 21, diameter: 0, coords: [pkt(0, 0), pkt(0, 69)] }
    const spiss = (flags: number, ang: number) => {
      const t = tegnOcad(
        kart(
          [{ type: 1, symNum: 1000, flags, elements: [strek] }],
          [{ objType: 1, sym: 1000, ang, coordinates: [pkt(500, 500)] }],
        ),
        undefined,
        { symboldreining: -Math.PI / 2 },
      )
      const s = (alle(t.liste.lag.get(BRUN), 'strek') as Strek[])[0]!
      return [s.bane[4]!, s.bane[5]!]
    }
    // Kan ikke dreies, eller kan, men uten vinkel: står mot nord, som her er
    // 90° med klokka i kartet, så streken peker mot øst.
    for (const [flags, ang] of [[0, 0], [1, 0]] as const) {
      const [x, y] = spiss(flags, ang)
      expect(x).toBeCloseTo(5 + 0.69)
      expect(y).toBeCloseTo(5)
    }
    // Med en vinkel (90° mot klokka) følger den terrenget: mot vest.
    const [x, y] = spiss(1, 900)
    expect(x).toBeCloseTo(5 - 0.69)
    expect(y).toBeCloseTo(5)
  })

  it('plasserer tekst på grunnlinja, med størrelsen regnet om fra punkt', () => {
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 88, weight: 700, italic: false, alignment: 1, lineSpace: 120 }],
        [{ objType: 4, sym: 4000, ang: 0, text: 'Myra\r\nnord', coordinates: [pkt(100, 200), pkt(100, 150)] }],
      ),
    )
    const [tekst] = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    expect(tekst).toMatchObject({ x: 1, y: 2, linjer: ['Myra', 'nord'], fet: true, juster: 'midt' })
    expect(tekst!.størrelse).toBeCloseTo((8.8 * 25.4) / 72)
    expect(tekst!.linjeavstand).toBeCloseTo(tekst!.størrelse * 1.2)
    expect(t.advarsler).toEqual([])
  })

  it('dreier vannrett tekst tilbake når kartet dreies for misvisningen, men ikke tekst på skrå', () => {
    const symbol = { type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 88, weight: 400, italic: false, alignment: 0, lineSpace: 120 }
    const t = tegnOcad(
      kart(
        [symbol],
        [
          { objType: 4, sym: 4000, ang: 0, text: 'Tittel', coordinates: [pkt(100, 200)] },
          { objType: 4, sym: 4000, ang: 300, text: 'Bekken', coordinates: [pkt(300, 200)] },
        ],
      ),
      undefined,
      { tekstdreining: -0.2 },
    )
    const [tittel, bekk] = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    expect(tittel!.vinkel).toBeCloseTo(-0.2)
    expect(tittel).toMatchObject({ x: 1, y: 2 })
    expect(bekk!.vinkel).toBeCloseTo((30 * Math.PI) / 180)
  })

  it('setter høyrestilt tekst i boks inntil høyre kant av boksen', () => {
    // Som verdiene i kolofonen («1:10 000», «5m» …) ved siden av ledetekstene.
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 100, alignment: 2 }],
        [{ objType: 5, sym: 4000, ang: 0, text: '1:10 000\n5m', coordinates: [pkt(100, 100), pkt(300, 100), pkt(300, 200), pkt(100, 200)] }],
      ),
    )
    const [tekst] = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    const størrelse = (10 * 25.4) / 72
    expect(tekst).toMatchObject({ x: 3, juster: 'høyre' })
    expect(tekst!.y).toBeCloseTo(2 - størrelse * 0.905)
  })

  it('henger tekst med toppjustering under ankeret', () => {
    // Slik står tekstene i en tegnforklaring (alignment 8).
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 50, alignment: 8 }],
        [{ objType: 4, sym: 4000, ang: 0, text: 'Høydekurve', coordinates: [pkt(100, 200)] }],
      ),
    )
    const [tekst] = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    const størrelse = (5 * 25.4) / 72
    expect(tekst!.x).toBeCloseTo(1)
    expect(tekst!.y).toBeCloseTo(2 - størrelse * 0.905)
  })

  it('bryter tekst i boks om mellom ordene, så den får plass i bredden', () => {
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 100, alignment: 0 }],
        // Boksen er 20 mm bred; hvert ord er rundt 8 mm i 10 punkt.
        [{ objType: 5, sym: 4000, ang: 0, text: 'aaaa bbbb cccc\ndd', coordinates: [pkt(0, 0), pkt(2000, 0), pkt(2000, 1000), pkt(0, 1000)] }],
      ),
    )
    const [tekst] = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    expect(tekst!.linjer).toEqual(['aaaa bbbb', 'cccc', 'dd'])
    expect(t.advarsler).toEqual([])
  })

  it('strekker linjene i en blokkjustert boks ut til kantene, unntatt den siste i avsnittet', () => {
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 100, alignment: 3 }],
        [{ objType: 5, sym: 4000, ang: 0, text: 'aaaa bbbb cccc', coordinates: [pkt(0, 0), pkt(2000, 0), pkt(2000, 1000), pkt(0, 1000)] }],
      ),
    )
    const tekster = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    expect(tekster.map((p) => p.linjer)).toEqual([['aaaa bbbb'], ['cccc']])
    expect(linjebredde('aaaa bbbb', tekster[0]!)).toBeCloseTo(20)
    expect(tekster[1]!.ordrom).toBeUndefined()
    expect(tekster[1]!.y).toBeCloseTo(tekster[0]!.y - tekster[0]!.linjeavstand)
  })

  it('gir teksten bokstav- og ordrommet fra symbolet, i prosent av et mellomrom', () => {
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 100, charSpace: 50, wordSpace: 200 }],
        [{ objType: 4, sym: 4000, ang: 0, text: 'a b', coordinates: [pkt(0, 0)] }],
      ),
    )
    const [tekst] = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    const mellomrom = 0.278 * ((10 * 25.4) / 72)
    expect(tekst!.bokstavrom).toBeCloseTo(mellomrom / 2)
    expect(tekst!.ordrom).toBeCloseTo(mellomrom)
  })

  it('trykker Arial Narrow sammen på tvers, så den ikke blir bredere enn i OCAD', () => {
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial Narrow', fontColor: SVART, fontSize: 100, alignment: 2 }],
        [{ objType: 5, sym: 4000, ang: 0, text: 'VÅGSBYGD', coordinates: [pkt(0, 0), pkt(4000, 0), pkt(4000, 1000), pkt(0, 1000)] }],
      ),
    )
    const [tekst] = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    expect(tekst!.smal).toBeCloseTo(0.82)
    const vanlig = linjebredde('VÅGSBYGD', { størrelse: tekst!.størrelse, fet: false })
    expect(linjebredde('VÅGSBYGD', tekst!)).toBeCloseTo(vanlig * 0.82)
  })

  it('setter teksten etter en tabulator ved tabulatorstoppet, og gjentar avstanden etter det siste', () => {
    // Slik er en tegnforklaring bygget: symbolet til venstre, teksten ved tabulatoren.
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'Arial', fontColor: SVART, fontSize: 70, nTabs: 1, tabs: [1500, 0], paraSpace: -20 }],
        [{ objType: 4, sym: 4000, ang: 0, text: 'x', helTekst: '\tTEGNFORKLARING\t\n\thøydekurver\t\ta\tb', coordinates: [pkt(0, 0)] }],
      ),
    )
    const tekster = alle(t.liste.lag.get(SVART), 'tekst') as Tekst[]
    expect(tekster.map((p) => p.linjer[0])).toEqual(['TEGNFORKLARING', 'høydekurver', 'a', 'b'])
    expect(tekster.map((p) => p.x)).toEqual([15, 15, 45, 60].map((x) => expect.closeTo(x)))
    const størrelse = (7 * 25.4) / 72
    // Hver linje er et avsnitt, og avsnittsluften (−0,2 mm) kommer i tillegg.
    expect(tekster[1]!.y).toBeCloseTo(-(størrelse * 1.2 - 0.2))
  })

  it('tegner ikke tekst i en symbolskrift, som ville blitt tilfeldige bokstaver', () => {
    const t = tegnOcad(
      kart(
        [{ type: 4, symNum: 4000, fontName: 'SKTFSYMBOLTTN1', fontColor: SVART, fontSize: 100 }],
        [{ objType: 4, sym: 4000, ang: 0, text: '¨', coordinates: [pkt(0, 0)] }],
      ),
    )
    expect(alle(t.liste.lag.get(SVART), 'tekst')).toEqual([])
    expect(t.advarsler.join()).toMatch(/symbolskrift/)
  })

  it('sier fra om det som ikke tegnes riktig', () => {
    const t = tegnOcad(
      kart(
        [
          { type: 4, symNum: 4000, fontName: 'Futura', fontColor: SVART, fontSize: 80 },
          { type: 4, symNum: 4001, fontName: 'Arial', fontColor: SVART, fontSize: 80 },
        ],
        [
          { objType: 4, sym: 4000, text: 'a', coordinates: [pkt(0, 0)] },
          { objType: 6, sym: 4001, text: 'b', coordinates: [pkt(0, 0), pkt(100, 0)] },
          { objType: 2, sym: 9999, coordinates: [pkt(0, 0), pkt(100, 0)] },
          { objType: 2, sym: 9999, coordinates: [pkt(0, 0), pkt(100, 0)] },
        ],
      ),
    )
    expect(t.advarsler).toHaveLength(3)
    expect(t.advarsler.join('\n')).toMatch(/Futura/)
    expect(t.advarsler.join('\n')).toMatch(/langs linje/)
    expect(t.advarsler.join('\n')).toMatch(/9999/)
  })

  it('hopper over skjulte symboler, slettede objekter og det som ligger utenfor utsnittet', () => {
    const t = tegnOcad(
      kart(
        [linje({ lineWidth: 20 }), linje({ symNum: 1001, lineWidth: 20, status: 2 })],
        [
          { objType: 2, sym: 1000, coordinates: [pkt(0, 0), pkt(100, 0)] },
          { objType: 2, sym: 1001, coordinates: [pkt(0, 0), pkt(100, 0)] },
          { objType: 2, sym: 1000, objIndex: { status: 0 }, coordinates: [pkt(0, 0), pkt(100, 0)] },
          { objType: 2, sym: 1000, coordinates: [pkt(90000, 0), pkt(90100, 0)] },
        ],
      ),
      { minX: -10, minY: -10, maxX: 10, maxY: 10 },
    )
    expect(t.liste.antall).toBe(1)
    expect(t.utstrekning).toEqual({ minX: 0, minY: 0, maxX: 1, maxY: 0 })
  })

  it('tegner objekter uten symbol med fargen og bredden de har selv', () => {
    const t = tegnOcad(
      kart([], [{ objType: 2, sym: -2, col: BRUN, lineWidth: 21, coordinates: [pkt(0, 0), pkt(100, 0)] }]),
    )
    expect(t.liste.lag.get(BRUN)![0]).toMatchObject({ t: 'strek', bredde: 0.21 })
  })
})

describe('fargejustering i tegnOcad', () => {
  it('leser fargetabellen i tabellens rekkefølge, i prosent', () => {
    expect(kartfarger(kart([], []))).toEqual([
      { nummer: SVART, navn: `farge ${SVART}`, cmyk: [0, 0, 0, 100], orden: 0 },
      { nummer: BRUN, navn: `farge ${BRUN}`, cmyk: [25, 75, 100, 0], orden: 1 },
      { nummer: BLÅ, navn: `farge ${BLÅ}`, cmyk: [100, 0, 0, 0], orden: 2 },
      { nummer: GUL, navn: `farge ${GUL}`, cmyk: [0, 27, 79, 0], orden: 3 },
    ])
  })

  it('demper en farge med styrken og bytter sammensetningen på en annen', () => {
    const t = tegnOcad(kart([], []), undefined, {
      fargejustering: { [GUL]: { styrke: 0.5 }, [BLÅ]: { cmyk: [50, 10, 0, 0], styrke: 0.8 } },
    })
    const perNr = new Map(t.farger.map((f) => [f.nummer, f]))
    expect(perNr.get(GUL)!.cmyk).toEqual([0, 0.135, 0.395, 0])
    expect(perNr.get(BLÅ)!.cmyk.map((v) => Math.round(v * 1000) / 1000)).toEqual([0.4, 0.08, 0, 0])
    // Resten, og rekkefølgen, er kartfilas.
    expect(perNr.get(SVART)!.cmyk).toEqual([0, 0, 0, 1])
    expect(perNr.get(GUL)!.orden).toBe(3)
  })

  it('lar fargene være når ingenting er justert', () => {
    const farger = tegnOcad(kart([], [])).farger
    expect(medFargejustering(farger, undefined)).toBe(farger)
    expect(medFargejustering(farger, {})).toBe(farger)
  })
})

describe('tegnOcad med kartfilter', () => {
  const treningskart = () =>
    kart(
      [
        linje({ symNum: 101000, lineColor: BRUN, lineWidth: 14 }),
        linje({ symNum: 505000, lineColor: SVART, lineWidth: 18 }),
        linje({ symNum: 601000, lineColor: BLÅ, lineWidth: 14 }),
      ],
      [
        { objType: 2, sym: 101000, coordinates: [pkt(0, 0), pkt(100, 0)] },
        { objType: 2, sym: 505000, coordinates: [pkt(0, 50), pkt(100, 50)] },
        { objType: 2, sym: 601000, coordinates: [pkt(0, 0), pkt(0, 1000)] },
        { objType: 2, sym: 601000, coordinates: [pkt(3000, 0), pkt(3000, 1000)] },
      ],
    )

  it('tegner alt uten filter', () => {
    const t = tegnOcad(treningskart())
    expect(alle(t.liste.lag.get(BRUN), 'strek')).toHaveLength(1)
    expect(alle(t.liste.lag.get(SVART), 'strek')).toHaveLength(1)
    expect(t.liste.nordlinjegitter).not.toBeNull()
  })

  it('hopper over symbolgruppene som er skjult', () => {
    const t = tegnOcad(treningskart(), undefined, { filter: { skjul: ['stier'] } })
    expect(alle(t.liste.lag.get(BRUN), 'strek')).toHaveLength(1)
    expect(alle(t.liste.lag.get(SVART), 'strek')).toHaveLength(0)
    expect(alle(t.liste.lag.get(BLÅ), 'strek').length).toBeGreaterThan(0)
  })

  it('tar bort nordlinjene, og rutenettet hvite felt tegner dem fra', () => {
    const t = tegnOcad(treningskart(), undefined, { filter: { skjul: ['nordlinjer'] } })
    expect(alle(t.liste.lag.get(BLÅ), 'strek')).toHaveLength(0)
    expect(t.liste.nordlinjegitter).toBeNull()
    expect(alle(t.liste.lag.get(BRUN), 'strek')).toHaveLength(1)
  })

  it('tegner nordlinjene i en annen farge fra kartet, med kuttene som står', () => {
    const før = alle(tegnOcad(treningskart()).liste.lag.get(BLÅ), 'strek').length
    const t = tegnOcad(treningskart(), undefined, { nordlinjefarge: 'svart' })
    expect(alle(t.liste.lag.get(BLÅ), 'strek')).toHaveLength(0)
    expect(alle(t.liste.lag.get(SVART), 'strek')).toHaveLength(1 + før)
    expect(t.liste.nordlinjegitter?.farge).toBe(SVART)
  })
})
