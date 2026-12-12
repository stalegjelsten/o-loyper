import { describe, expect, it } from 'vitest'
import { linjestreker, slåSammen, strekmønster, svingMellom } from './strekmonster'
import { SEKSJON, polylinje } from './bane'

const mål = (m: Partial<Parameters<typeof strekmønster>[1]>) => ({
  hoved: 0,
  ende: 0,
  mellomrom: 0,
  sekundært: 0,
  endemellomrom: 0,
  minst: 0,
  ...m,
})

const sum = (streker: [number, number][]) => streker.reduce((s, [a, b]) => s + b - a, 0)

describe('strekmønster', () => {
  it('gir en hel strek når symbolet ikke har noe mønster', () => {
    expect(strekmønster(10, mål({}))).toEqual({
      hel: true,
      streker: [],
      hovedsymboler: [],
      sekundærsymboler: [],
    })
  })

  it('begynner og slutter med en hel strek, og holder mellomrommene uendret', () => {
    // Liten sti: strek 1,5 og mellomrom 0,38.
    const m = strekmønster(10, mål({ hoved: 1.5, ende: 1.5, mellomrom: 0.38 }))
    expect(m.hel).toBe(false)
    expect(m.streker[0]![0]).toBe(0)
    expect(m.streker.at(-1)![1]).toBeCloseTo(10)
    for (let i = 1; i < m.streker.length; i++) {
      expect(m.streker[i]![0] - m.streker[i - 1]![1]).toBeCloseTo(0.38)
    }
    // Strekene er like lange: det er de som strekkes for at mønsteret går opp.
    const lengder = m.streker.map(([a, b]) => b - a)
    for (const l of lengder) expect(l).toBeCloseTo(lengder[0]!)
    expect(lengder[0]!).toBeGreaterThan(1.2)
    expect(lengder[0]!).toBeLessThan(1.8)
  })

  it('tegner en kort linje hel når den ikke rommer et mellomrom', () => {
    // To streker på et halvt millimeter ville lest som prikker.
    expect(strekmønster(1.4, mål({ hoved: 1.5, ende: 1.5, mellomrom: 0.38 })).hel).toBe(true)
  })

  it('gir en kort sti ett mellomrom midt på, så den ikke ser ut som en hel linje', () => {
    // Liten sti på 2 mm: avrundingen alene ville gitt null mellomrom.
    const m = strekmønster(2, mål({ hoved: 1.5, ende: 1.5, mellomrom: 0.38 }))
    expect(m.hel).toBe(false)
    expect(m.streker).toHaveLength(2)
    expect(m.streker[0]![0]).toBe(0)
    expect(m.streker[1]![1]).toBeCloseTo(2)
    expect(m.streker[0]![1]).toBeCloseTo(1 - 0.19)
    expect(m.streker[1]![0]).toBeCloseTo(1 + 0.19)
  })

  it('gir også en kort tydelig sti et mellomrom', () => {
    // 2,8 mm tydelig sti: to streker på 1,2 mm, ikke en hel strek som en vei.
    const m = strekmønster(2.8, mål({ hoved: 3, ende: 3, mellomrom: 0.38 }))
    expect(m.streker).toHaveLength(2)
  })

  it('legger mellomrommene symmetrisk på en kort sti', () => {
    // Tydelig sti, 8 mm: to mellomrom, ingen på rare steder.
    const m = strekmønster(8, mål({ hoved: 3, ende: 3, mellomrom: 0.38 }))
    expect(m.streker).toHaveLength(3)
    const lengder = m.streker.map(([a, b]) => b - a)
    expect(lengder[0]!).toBeCloseTo(lengder[2]!)
    expect(lengder[0]!).toBeCloseTo(lengder[1]!)
    expect(m.streker[0]![0]).toBe(0)
    expect(m.streker[2]![1]).toBeCloseTo(8)
  })

  it('tvinger fram et mellomrom når symbolet krever minst ett', () => {
    const m = strekmønster(2, mål({ hoved: 1.5, ende: 1.5, mellomrom: 0.38, minst: 1 }))
    expect(m.streker).toHaveLength(2)
    expect(sum(m.streker)).toBeCloseTo(2 - 0.38)
  })

  it('setter symboler med jevn avstand uten å bryte linja', () => {
    // Steingjerde: prikk hver 3 mm, halv avstand i endene.
    const m = strekmønster(12, mål({ hoved: 3, ende: 1.5 }))
    expect(m.hel).toBe(true)
    expect(m.hovedsymboler).toEqual([1.5, 4.5, 7.5, 10.5])
  })

  it('strekker avstanden mellom symbolene så de går opp i lengden', () => {
    const m = strekmønster(13, mål({ hoved: 3, ende: 1.5 }))
    expect(m.hovedsymboler).toHaveLength(4)
    expect(m.hovedsymboler[0]!).toBeCloseTo(13 / 8)
    expect(m.hovedsymboler[3]!).toBeCloseTo(13 - 13 / 8)
  })

  it('setter symboler i begge ender når endestreken er null', () => {
    // Vegetasjonsgrense: prikker hele veien, også ytterst.
    const m = strekmønster(6.8, mål({ hoved: 0.68 }))
    expect(m.hovedsymboler).toHaveLength(11)
    expect(m.hovedsymboler[0]).toBe(0)
    expect(m.hovedsymboler.at(-1)!).toBeCloseTo(6.8)
  })

  it('setter symbolet midt på en linje som er for kort til mønsteret', () => {
    const m = strekmønster(0.2, mål({ hoved: 0.68, minst: 1 }))
    expect(m.hel).toBe(true)
    expect(m.hovedsymboler).toEqual([0.1])
  })

  it('deler hovedstreken i to med et sekundært mellomrom', () => {
    // Utydelig sti: to korte streker, så et lengre mellomrom.
    const m = strekmønster(
      20,
      mål({ hoved: 3.38, ende: 3.38, mellomrom: 1.2, sekundært: 0.38, endemellomrom: 0.38, minst: 1 }),
    )
    const mellomrom = m.streker.slice(1).map(([a], i) => a - m.streker[i]![1])
    expect(mellomrom.filter((g) => Math.abs(g - 0.38) < 1e-9).length).toBeGreaterThan(1)
    expect(mellomrom.filter((g) => Math.abs(g - 1.2) < 1e-9).length).toBeGreaterThan(1)
    expect(mellomrom.every((g) => Math.abs(g - 0.38) < 1e-9 || Math.abs(g - 1.2) < 1e-9)).toBe(true)
  })

  describe('kort utydelig sti', () => {
    const utydelig = mål({ hoved: 3.38, ende: 3.38, mellomrom: 1.2, sekundært: 0.38, endemellomrom: 0.38, minst: 1 })
    const lengder = (m: ReturnType<typeof strekmønster>) => m.streker.map(([a, b]) => b - a)

    it('er én hel strek når den er kortere enn endestreken, slik OCAD tegner den', () => {
      // 3 mm: kravet om ett langt mellomrom ville gitt streker på 0,26 mm, og
      // endestrekens mellomrom ville delt den i to løse biter.
      expect(strekmønster(3, utydelig).hel).toBe(true)
      expect(strekmønster(2, utydelig).hel).toBe(true)
    })

    it('blir to streker med det korte mellomrommet når den rekker en endestrek', () => {
      const m = strekmønster(4, utydelig)
      expect(m.hel).toBe(false)
      expect(m.streker).toHaveLength(2)
      expect(m.streker[1]![0] - m.streker[0]![1]).toBeCloseTo(0.38)
      for (const l of lengder(m)) expect(l).toBeGreaterThan(1)
    })

    it('får det lange mellomrommet når strekene rundt rekker til', () => {
      const m = strekmønster(6, utydelig)
      expect(m.streker).toHaveLength(4)
      const mellomrom = m.streker.slice(1).map(([a], i) => a - m.streker[i]![1])
      expect(mellomrom.map((g) => +g.toFixed(2))).toEqual([0.38, 1.2, 0.38])
      for (const l of lengder(m)) expect(l).toBeGreaterThan(0.6)
    })

    it('har aldri streker som leses som prikker', () => {
      for (let l = 0.6; l <= 20; l += 0.1) {
        const m = strekmønster(l, utydelig)
        for (const s of m.hel ? [l] : lengder(m)) expect(s, `lengde ${l.toFixed(1)}`).toBeGreaterThan(0.55)
      }
    })
  })

  it('gir en kort uthogd linje mellomrommet den krever, men ikke prikker', () => {
    // Uthogd linje: strek 3 mm, mellomrom 0,38, minst ett mellomrom.
    const uthogd = mål({ hoved: 3, ende: 3, mellomrom: 0.38, minst: 1 })
    const m = strekmønster(2, uthogd)
    expect(m.streker).toHaveLength(2)
    expect(sum(m.streker)).toBeCloseTo(2 - 0.38)
    expect(strekmønster(1.2, uthogd).hel).toBe(true)
  })

  it('setter prikken midt på streken i en ødelagt mur', () => {
    // Ingen hovedmellomrom, bare et sekundært: strekene møtes i skjøten der
    // symbolet står, og blir én strek med prikken på midten.
    const m = strekmønster(11.48, mål({ hoved: 3, ende: 1.24, sekundært: 0.52 }))
    expect(m.hel).toBe(false)
    for (const pos of m.hovedsymboler) {
      const strek = m.streker.find(([a, b]) => a < pos && pos < b)
      expect(strek).toBeDefined()
      expect((strek![0] + strek![1]) / 2).toBeCloseTo(pos)
    }
  })
})

describe('slåSammen', () => {
  it('gjør streker som møtes til én', () => {
    expect(slåSammen([[0, 1], [1, 2], [2.5, 3]])).toEqual([[0, 2], [2.5, 3]])
  })
})

describe('linjestreker', () => {
  const sti = mål({ hoved: 1.5, ende: 1.5, mellomrom: 0.38 })

  it('legger mønsteret ut på nytt fra hvert strekpunkt', () => {
    // To stykker på 4 mm med et strekpunkt i knekken: hvert stykke begynner og
    // slutter med en strek, og strekene møtes i knekken.
    const p = polylinje([0, 4, 4], [0, 0, 4], [0, SEKSJON, 0])
    const ut = linjestreker(p, sti)
    expect(ut.helt).toBe(false)
    expect(ut.seksjoner.map((s) => s.fra)).toEqual([0, 4])
    const gjennom = ut.streker.find(([a, b]) => a < 4 && b > 4)
    expect(gjennom).toBeDefined()
  })

  it('slår sammen korte deler mellom tette hjørnepunkter, så linja ikke blir hel', () => {
    // 20 mm rett linje med et hjørnepunkt hver millimeter: hver del er for
    // kort til et mellomrom, men linja skal likevel se stiplet ut.
    const n = 21
    const x = Array.from({ length: n }, (_, i) => i)
    const flagg = x.map((_, i) => (i > 0 && i < n - 1 ? SEKSJON : 0))
    const ut = linjestreker(polylinje(x, x.map(() => 0), flagg), sti)
    expect(ut.helt).toBe(false)
    const lengste = Math.max(...ut.streker.map(([a, b]) => b - a))
    expect(lengste).toBeLessThan(2 * sti.hoved)
    expect(ut.streker.length).toBeGreaterThan(8)
  })

  it('legger ikke et mellomrom i en skarp sving', () => {
    // En spiss knekk ved 2,6 mm, uten hjørneflagg: mønsteret alene ville lagt
    // et mellomrom akkurat der.
    const lengde = 2 * 1.5 + 0.38 + 1.5 + 0.38 + 1.5
    const knekk = 1.5 + 0.38 / 2
    const p = polylinje([0, knekk, 0], [0, 0, lengde - knekk])
    const ut = linjestreker(p, sti)
    expect(ut.helt).toBe(false)
    for (let i = 0; i < ut.streker.length - 1; i++) {
      const a = ut.streker[i]![1]
      const b = ut.streker[i + 1]![0]
      expect(svingMellom(p, a - 0.05, b + 0.05)).toBeLessThan(Math.PI / 4)
    }
    // Knekken ligger inne i en strek.
    expect(ut.streker.some(([a, b]) => a < knekk && b > knekk)).toBe(true)
  })

  it('måler svingen i en krapp kurve som summen av knekkene', () => {
    // En kvart sirkel med radius 0,5 mm, delt i ti.
    const t = Array.from({ length: 11 }, (_, i) => (i / 10) * (Math.PI / 2))
    const p = polylinje(t.map((v) => 0.5 * Math.cos(v)), t.map((v) => 0.5 * Math.sin(v)))
    expect(svingMellom(p, 0, p.s.at(-1)!)).toBeCloseTo(Math.PI / 2 - Math.PI / 20, 5)
  })

  it('er hel når ingen del har mellomrom', () => {
    const p = polylinje([0, 1], [0, 0])
    expect(linjestreker(p, sti)).toMatchObject({ helt: true, streker: [[0, 1]] })
  })
})
