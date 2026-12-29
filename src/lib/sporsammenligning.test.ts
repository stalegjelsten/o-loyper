import { describe, expect, it } from 'vitest'
import type { Avspillingsspor } from './avspilling'
import { duell, duellflyt, duellstreker, raskest, vedLikStyrke, årsaker } from './sporduell'
import { funnene, glippen, kurver, lagLøp, sammenlign, summer, veinavn } from './sporsammenligning'

/** [x, y (meter), fart dit (m/s), sekunder i ro der, er det en post?]. Kartet er 1:10 000: 0,1 mm per meter. */
type Sted = [x: number, y: number, fart?: number, stå?: number, post?: boolean]

function løper(id: string, steder: Sted[], valg: { løype?: string; poster?: string[]; start?: number } = {}): Avspillingsspor {
  const start = valg.start ?? 0
  let t = start
  let [x, y] = steder[0]
  let m = 0
  const punkter = [{ x: x / 10, y: y / 10, t, m }]
  const tider: number[] = [t]
  for (const [px, py, fart = 3, stå = 0, post = true] of steder.slice(1)) {
    const l = Math.hypot(px - x, py - y)
    const n = Math.max(1, Math.round(l / fart))
    const [ax, ay, am] = [x, y, m]
    for (let i = 1; i <= n; i++) {
      t += 1000
      x = ax + ((px - ax) * i) / n
      y = ay + ((py - ay) * i) / n
      m = am + (l * i) / n
      punkter.push({ x: x / 10, y: y / 10, t, m })
    }
    for (let i = 0; i < stå; i++) punkter.push({ x: x / 10, y: y / 10, t: (t += 1000), m })
    if (post) tider.push(t)
  }
  const poster = valg.poster ?? tider.map((_, i) => String(i))
  return {
    id,
    navn: id,
    farge: '#000',
    punkter,
    poster,
    passeringer: {
      løype: valg.løype ?? 'A',
      løypenavn: valg.løype ?? 'A',
      koder: [...poster.slice(1, -1), 'Mål'],
      tider,
    },
  }
}

const linje: Sted[] = [[0, 0], [300, 0], [300, 300], [0, 300], [0, 600], [400, 600]]
const med = (fart: number): Sted[] => linje.map(([x, y]) => [x, y, fart])
const A = () => løper('A', med(4))
// B står stille i 30 s på vei til post 2. C går langt til venstre på siste strekk.
const B = () => løper('B', [...med(3).slice(0, 2), [300, 150, 3, 30, false], ...med(3).slice(2)])
const C = (id = 'C') =>
  løper(id, [...med(4).slice(0, 5), [0, 750, 4, 0, false], [400, 750, 4, 0, false], [400, 600, 4]])

describe('sammenligningen', () => {
  const s = sammenlign([A(), B(), C()], 'A')!

  it('gir tiden, lengden og tidstapet for hver løper', () => {
    const { felles, sum, ideal } = summer(s, ['A', 'B', 'C'])
    expect(felles).toEqual([0, 1, 2, 3, 4])
    expect(sum.get('A')).toMatchObject({ tid: 400, bak: 0 })
    expect(sum.get('A')!.lengde).toBeCloseTo(1600)
    expect(sum.get('A')!.omvei).toBeCloseTo(0)
    expect(ideal).toBeCloseTo(400)
    // Stoppet, og ikke noe annet, er det B tapte ut over det vanlige.
    expect(s.deltakere.get('B')!.nivå).toBeCloseTo(4 / 3, 1)
    expect(Math.abs(sum.get('B')!.tap! - 30)).toBeLessThan(2)
  })

  it('veier vegvalgene mot hverandre', () => {
    expect(s.strekk.map((st) => st.veier.length)).toEqual([0, 0, 0, 0, 2])
    const siste = s.strekk[4]
    expect(siste.veier.map((v) => v.ider)).toEqual([['A', 'B'], ['C']])
    expect(veinavn(siste.veier[0].side)).toBe('rett på')
    expect(veinavn(siste.veier[1].side)).toBe('til venstre')
    expect(siste.best).toBe('A')
    expect(siste.tydelig).toBe(true)
    expect(Math.abs(siste.veier[1].kostet! - 75)).toBeLessThan(4)
  })

  it('finner hvor på strekket tiden gikk, og hva som avgjorde', () => {
    const glipp = glippen(s, s.strekk[1], 'B')!
    expect(glipp.t0).toBeLessThanOrEqual(151)
    expect(glipp.t1).toBeGreaterThanOrEqual(178)
    expect(glippen(s, s.strekk[1], 'A')).toBeNull()
    const funn = funnene(s, ['A', 'B', 'C'])
    expect(funn).toContainEqual(expect.objectContaining({ slag: 'tap', strekk: 1, id: 'B' }))
    // C var alene om omveien: sagt én gang, som et tidstap.
    expect(funn.filter((f) => f.strekk === 4).map((f) => f.slag)).toEqual(['tap'])
    const to = sammenlign([A(), B(), C(), C('D')], 'A')!
    expect(funnene(to, ['A', 'C', 'D'])).toContainEqual(expect.objectContaining({ slag: 'vei', strekk: 4, best: 'A' }))
  })

  it('legger ut tiden bak og farten langs løypa', () => {
    const mot = kurver(s, ['A', 'B'], [0, 1, 2, 3, 4], 'A')
    const { sum } = summer(s, ['A', 'B'])
    expect(mot.bak.get('B')!.at(-1)).toBeCloseTo(sum.get('B')!.tid - sum.get('A')!.tid)
    expect(mot.bak.get('A')!.every((g) => Math.abs(g) < 1e-9)).toBe(true)
    expect(mot.x.at(-1)).toBe(1)
    expect(mot.sted.at(-1)).toEqual({ i: 4, f: 1 })
    expect(mot.fart.get('B')![10]).toBeCloseTo(3, 1)
    const best = kurver(s, ['A'], [0, 1, 2, 3, 4], null)
    expect(best.bak.get('A')!.at(-1)).toBeCloseTo(0)
  })

  it('tar med en i en annen løype på strekkene de har felles', () => {
    const annen = løper('X', [[0, 0], [300, 0, 3], [300, 300, 3], [900, 300, 3]], { løype: 'B', poster: ['0', '1', '2', '9'] })
    const t = sammenlign([A(), annen], 'A')!
    expect(t.strekk.map((st) => st.celler.has('X'))).toEqual([true, true, false, false, false])
    expect(summer(t, ['A', 'X']).felles).toEqual([0, 1])
    expect(sammenlign([A()], 'finnes ikke')).toBeNull()
  })

  it('lar bommer ute av styrken', () => {
    const felt = [1, 2, 3, 4].map((n) => løper(`F${n}`, med(4 - n * 0.2)))
    const bom = løper('Bom', [...med(3.8).slice(0, 2), [300, 150, 3.8, 120, false], ...med(3.8).slice(2)])
    const t = sammenlign([...felt, bom], 'A')!
    expect(t.deltakere.get('Bom')!.styrke).toBeCloseTo(t.deltakere.get('F1')!.styrke!, 1)
  })
})

describe('to og to', () => {
  // Sammen i 300 m, så går B 150 m til siden, så sammen igjen.
  const a = løper('a', [[0, 0], [300, 0, 4, 0, false], [700, 0, 4, 0, false], [1000, 0, 4]])
  const b = løper('b', [[0, 0], [300, 0, 4, 0, false], [300, 150, 4, 0, false], [700, 150, 4, 0, false], [700, 0, 4, 0, false], [1000, 0, 3]])
  const kamp = (p: Avspillingsspor, q: Avspillingsspor) => {
    const [ra, rb] = [lagLøp(p, 0.1)!, lagLøp(q, 0.1)!]
    const runde = (s: Avspillingsspor) => ({ t0: 0, t1: s.passeringer!.tider[1]! / 1000 })
    const [la, lb] = [runde(p), runde(q)]
    const d = duell(ra, la, rb, lb)
    return { d, flyt: duellflyt(d, la, lb) }
  }

  it('skiller stykkene der de løp sammen og hver sin vei', () => {
    const { d } = kamp(a, b)
    expect(d.stykker.map((s) => s.ulik)).toEqual([false, true, false])
    const [samme, ulik, slutt] = d.stykker
    expect(Math.abs(samme.vunnet)).toBeLessThan(3)
    expect(Math.abs(ulik.vunnet - 75)).toBeLessThan(6)
    expect(Math.abs(ulik.b.lengde - ulik.a.lengde - 300)).toBeLessThan(25)
    expect(Math.abs(slutt.vunnet - 25)).toBeLessThan(5)
    // Stykkene er hele strekket.
    const forskjell = (b.passeringer!.tider[1]! - a.passeringer!.tider[1]!) / 1000
    expect(d.stykker.reduce((s, q) => s + q.vunnet, 0)).toBeCloseTo(forskjell)
    expect(d.ved(0).ledelse).toBeCloseTo(0)
    expect(d.ved(1).ledelse).toBeCloseTo(forskjell)
    // Den andre veien er alt motsatt.
    expect(kamp(b, a).d.ved(1).ledelse).toBeCloseTo(-forskjell)
  })

  it('legger streker bare der de løp hver sin vei', () => {
    const { d, flyt } = kamp(a, b)
    const streker = duellstreker(d.stykker, flyt, 5)
    expect(streker).toHaveLength(1)
    expect(Math.abs(streker[0][0].ledelse)).toBeLessThan(5)
    expect(streker[0].every((s) => s.ta < d.stykker[1].a.t1 && s.tb < d.stykker[1].b.t1)).toBe(true)
    // Et stopp på samme vei gir ingen streker, og tiden vinnes ved stoppet.
    const stopp = kamp(
      løper('a', [[0, 0], [300, 0, 4, 0, false], [600, 0, 4]]),
      løper('b', [[0, 0], [300, 0, 4, 40, false], [600, 0, 4]]),
    )
    expect(duellstreker(stopp.d.stykker, stopp.flyt, 5)).toEqual([])
    const vunnet = stopp.flyt.takt.flatMap((r, i) => (Math.abs(r) > 0.1 ? [stopp.flyt.p[i]] : []))
    expect(Math.min(...vunnet)).toBeGreaterThan(0.4)
    expect(Math.max(...vunnet)).toBeLessThan(0.6)
  })

  it('deler forskjellen i vei og fart', () => {
    const hvorfor = årsaker({ tid: 250, lengde: 1000 }, { tid: 350, lengde: 1300 })
    expect(hvorfor.vei + hvorfor.fart).toBeCloseTo(100)
    expect(hvorfor.vei).toBeCloseTo(77.9, 1)
  })

  it('sier hva vegvalget var verdt med lik styrke', () => {
    // b er 25 % tregere overalt, og løper 300 m lenger på et strekk på 1000 m.
    const rask = løper('a', [[0, 0], [300, 0, 5, 0, false], [700, 0, 5, 0, false], [1000, 0, 5]])
    const treg = løper('b', [[0, 0], [300, 0, 4, 0, false], [300, 150, 4, 0, false], [700, 150, 4, 0, false], [700, 0, 4, 0, false], [1000, 0, 4]])
    const lik = vedLikStyrke(kamp(rask, treg).d.stykker, 1, 1.25)
    expect(Math.abs(lik.valget - 67)).toBeLessThan(6)
    expect(Math.abs(lik.resten)).toBeLessThan(4)
    expect(lik.tydelig).toBe(true)
  })

  it('bytter hvem som er raskest bare når ledelsen virkelig snur', () => {
    expect(raskest([0, 1, 3, 5, 4.5, 5, 6, 4, 2, 0])).toEqual([1, 1, 1, 1, 1, 1, -1, -1, -1, -1])
    expect(raskest([0, 0.5, 0, -0.5])).toEqual([-1, -1, -1, -1])
    expect(raskest([0, 0, 0])).toEqual([0, 0, 0])
  })
})
