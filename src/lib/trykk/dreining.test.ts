import { describe, expect, it } from 'vitest'
import { FLYTT, KURVE, LINJE, LUKK } from './bane'
import {
  dreidBoks,
  dreidListe,
  formarkIKartet,
  graderLangsLøypa,
  fraKartformen,
  medKartformen,
  sirkelradius,
  størsteDiameter,
  kanForveksles,
  rensKartform,
  tekstvinkel,
  speiletBoks,
  tilfeldigAv,
  tilfeldigKartform,
} from './dreining'
import { Tegneliste, type Bilde, type Fyll, type Klipp, type Strek, type Tekst } from './tegneliste'

const KVART = Math.PI / 2
const nær = (bane: number[], fasit: number[]) => bane.forEach((v, i) => expect(v).toBeCloseTo(fasit[i]!, 9))

describe('dreidListe', () => {
  it('dreier baner, kurver, klipp, tekst og bilder om midten, uten å endre lista', () => {
    const liste = new Tegneliste()
    liste.strek(1, [FLYTT, 10, 0, LINJE, 20, 0], 0.5, 0, 0)
    liste.fyll(1, [FLYTT, 10, 0, KURVE, 20, 0, 20, 10, 10, 10, LUKK])
    liste.klipp(2, [FLYTT, 0, 0, LINJE, 10, 0], [{ t: 'strek', bane: [FLYTT, 0, 10, LINJE, 0, 20], bredde: 1, ende: 0, hjørne: 0 }])
    liste.tekst(3, { x: 10, y: 0, vinkel: 0.1, størrelse: 4, linjeavstand: 4, linjer: ['7'], fet: false, kursiv: false, juster: 'midt' })
    liste.bilde(4, { x: 10, y: 0, bredde: 4, høyde: 2, piksler: { bredde: 1, høyde: 1, kanaler: 3 } })
    liste.nordlinjegitter = { retning: { x: 0, y: 1 }, avstand: 10, fase: 0, bredde: 0.1, farge: 1, css: '' }

    const dreid = dreidListe(liste, KVART, { x: 0, y: 0 })
    const [strek, fyll] = dreid.lag.get(1) as [Strek, Fyll]
    nær(strek.bane, [FLYTT, 0, 10, LINJE, 0, 20])
    expect(strek.bredde).toBe(0.5)
    nær(fyll.bane, [FLYTT, 0, 10, KURVE, 0, 20, -10, 20, -10, 10, LUKK])
    const [klipp] = dreid.lag.get(2) as [Klipp]
    nær(klipp.klipp, [FLYTT, 0, 0, LINJE, 0, 10])
    nær((klipp.innhold[0] as Strek).bane, [FLYTT, -10, 0, LINJE, -20, 0])
    const [tekst] = dreid.lag.get(3) as [Tekst]
    expect(tekst.x).toBeCloseTo(0)
    expect(tekst.y).toBeCloseTo(10)
    expect(tekst.vinkel).toBeCloseTo(0.1 + KVART)
    const [bilde] = dreid.lag.get(4) as [Bilde]
    nær(bilde.matrise!, [0, 4, -2, 0, 0, 10])
    expect(dreid.nordlinjegitter).toBeNull()
    // Den opprinnelige lista står urørt: grunnkartet er mellomlagret.
    expect((liste.lag.get(1)![0] as Strek).bane).toEqual([FLYTT, 10, 0, LINJE, 20, 0])
  })

  it('dreier om et annet punkt enn origo', () => {
    const liste = new Tegneliste()
    liste.strek(1, [FLYTT, 15, 5, LINJE, 5, 5], 1, 0, 0)
    nær((dreidListe(liste, Math.PI, { x: 5, y: 5 }).lag.get(1)![0] as Strek).bane, [FLYTT, -5, 5, LINJE, 5, 5])
  })
})

describe('dreidBoks', () => {
  it('rommer boksen etter dreiingen', () => {
    const b = dreidBoks({ minX: -20, minY: -10, maxX: 20, maxY: 10 }, KVART, { x: 0, y: 0 })
    expect(b.minX).toBeCloseTo(-10)
    expect(b.maxX).toBeCloseTo(10)
    expect(b.minY).toBeCloseTo(-20)
    expect(b.maxY).toBeCloseTo(20)
  })
})

describe('postnumrene på et dreid kart', () => {
  it('trekker det samme tallet for samme frø og post, og ulike for ulike', () => {
    expect(tilfeldigAv('abc|12')).toBe(tilfeldigAv('abc|12'))
    const tall = ['1', '2', '3', '4', '5', '6', '7', '8'].map((id) => tilfeldigAv(`abc|${id}`))
    for (const t of tall) expect(t).toBeGreaterThanOrEqual(0)
    for (const t of tall) expect(t).toBeLessThan(1)
    expect(new Set(tall.map((t) => Math.floor(t * 12))).size).toBeGreaterThan(4)
    expect(tilfeldigAv('abd|1')).not.toBe(tilfeldigAv('abc|1'))
  })

  it('setter strek under tall som blir et annet tall opp ned', () => {
    for (const t of ['6', '9', '16', '18', '66', '68', '89', '90', '109']) expect(kanForveksles(t), t).toBe(true)
    for (const t of ['1', '8', '11', '69', '88', '96', '2', '17', '61x', '35']) expect(kanForveksles(t), t).toBe(false)
  })
})

describe('rensKartform', () => {
  it('er tom for et rett, firkantet kart, og holder gradene innenfor sirkelen', () => {
    expect(rensKartform(undefined)).toBeUndefined()
    expect(rensKartform({ grader: 0 })).toBeUndefined()
    expect(rensKartform({ grader: 360, kant: true })).toBeUndefined()
    expect(rensKartform({ grader: -90 })).toEqual({ grader: 270, frø: 'a' })
    expect(rensKartform({ grader: 45, frø: 'x', rundt: true, kant: true })).toEqual({ grader: 45, frø: 'x', rundt: true, kant: true })
    expect(rensKartform({ rundt: true })).toEqual({ rundt: true })
  })

  it('trekker en vinkel som ikke er nær rett vei, med nytt frø', () => {
    const tall = [0, 0.999, 0.5, 0.25]
    let i = 0
    const a = tilfeldigKartform({ rundt: true }, () => tall[i++ % tall.length]!)
    expect(a).toMatchObject({ rundt: true, grader: 20 })
    let j = 0
    const b = tilfeldigKartform(a, () => [0.999, 0.3][j++]!)
    expect(b.grader).toBe(340)
    expect(b.frø).not.toBe(a.frø)
  })
})

describe('speilvendt kart', () => {
  it('speiler baner og bilder om midten, og lar teksten stå leselig på den speilvendte plassen', () => {
    const liste = new Tegneliste()
    liste.strek(1, [FLYTT, 10, 0, LINJE, 20, 5], 0.5, 0, 0)
    liste.tekst(3, { x: 10, y: 0, vinkel: 0.1, størrelse: 4, linjeavstand: 4, linjer: ['Myra'], fet: false, kursiv: false, juster: 'venstre' })
    liste.bilde(4, { x: 10, y: 0, bredde: 4, høyde: 2, piksler: { bredde: 1, høyde: 1, kanaler: 3 } })
    const speilet = dreidListe(liste, 0, { x: 0, y: 0 }, true)
    nær((speilet.lag.get(1)![0] as Strek).bane, [FLYTT, -10, 0, LINJE, -20, 5])
    const [tekst] = speilet.lag.get(3) as [Tekst]
    expect(tekst.x).toBeCloseTo(-10)
    expect(tekst.vinkel).toBeCloseTo(-0.1)
    // Teksten begynte i punktet og gikk mot øst; nå slutter den der.
    expect(tekst.juster).toBe('høyre')
    nær((speilet.lag.get(4)![0] as Bilde).matrise!, [-4, 0, 0, 2, -10, 0])
  })

  it('speiler først og dreier etterpå', () => {
    const liste = new Tegneliste()
    liste.strek(1, [FLYTT, 15, 5, LINJE, 5, 15], 1, 0, 0)
    // Speilet om x = 5: (-5, 5) og (5, 15). Dreid 90° om (5, 5): (5, -5) og (-5, 5).
    nær((dreidListe(liste, KVART, { x: 5, y: 5 }, true).lag.get(1)![0] as Strek).bane, [FLYTT, 5, -5, LINJE, -5, 5])
  })

  it('speiler boksen kartet hentes fra, og huskes i formen', () => {
    expect(speiletBoks({ minX: 0, minY: 1, maxX: 10, maxY: 2 }, { x: 20, y: 0 })).toEqual({ minX: 30, minY: 1, maxX: 40, maxY: 2 })
    expect(rensKartform({ speilet: true })).toEqual({ speilet: true })
    expect(rensKartform({ speilet: false })).toBeUndefined()
  })
})

describe('rundt kart: diameter og kant', () => {
  const ark = { minX: 0, minY: 0, maxX: 297, maxY: 210 }

  it('er størst mulig uten valgt diameter, og aldri større enn arket rommer', () => {
    // 1 mm på arket er 1 mm i kartet: 105 mm til nærmeste kant, 5 mm unna den.
    expect(sirkelradius(ark, { rundt: true }, 1)).toBe(100)
    expect(sirkelradius(ark, { rundt: true, diameter: 120 }, 1)).toBe(60)
    expect(sirkelradius(ark, { rundt: true, diameter: 900 }, 1)).toBe(100)
    // Forstørret til det dobbelte er arket halvparten så stort i kartet.
    expect(sirkelradius({ minX: 0, minY: 0, maxX: 148.5, maxY: 105 }, { rundt: true, diameter: 120 }, 0.5)).toBe(30)
    expect(størsteDiameter({ bredde: 297, høyde: 210 })).toBe(200)
  })

  it('tar vare på diameteren og den stiplede kanten bare der de gjelder', () => {
    expect(rensKartform({ rundt: true, kant: true, stiplet: true, diameter: 120.4 })).toEqual({
      rundt: true,
      kant: true,
      stiplet: true,
      diameter: 120,
    })
    expect(rensKartform({ rundt: true, stiplet: true, diameter: 5 })).toEqual({ rundt: true, diameter: 40 })
    expect(rensKartform({ grader: 30, frø: 'x', diameter: 120 })).toEqual({ grader: 30, frø: 'x' })
  })
})

describe('arket og løypa på et dreid kart', () => {
  it('legger punktet der det havner på arket: speilet først, så dreid', () => {
    const midt = { x: 5, y: 5 }
    expect(medKartformen({ x: 15, y: 5 }, undefined, midt)).toEqual({ x: 15, y: 5 })
    expect(medKartformen({ x: 15, y: 5 }, { speilet: true }, midt)).toEqual({ x: -5, y: 5 })
    const p = medKartformen({ x: 15, y: 5 }, { speilet: true, grader: 90 }, midt)
    expect(p.x).toBeCloseTo(5)
    expect(p.y).toBeCloseTo(-5)
  })

  it('finner punktet i kartet igjen fra arket, også dreid og speilvendt', () => {
    const midt = { x: 5, y: 5 }
    for (const form of [undefined, { grader: 3.4 }, { speilet: true }, { speilet: true, grader: 250 }]) {
      const p = fraKartformen(medKartformen({ x: 17, y: -2 }, form, midt), form, midt)
      expect(p.x).toBeCloseTo(17)
      expect(p.y).toBeCloseTo(-2)
    }
  })

  it('dreier arket den andre veien i kartet, og samme vei når kartet er speilvendt', () => {
    const ark = { minX: -20, minY: -10, maxX: 20, maxY: 10 }
    expect(formarkIKartet(ark, undefined)[0]).toEqual({ x: -20, y: -10 })
    const [a] = formarkIKartet(ark, { grader: 90 })
    expect(a!.x).toBeCloseTo(-10)
    expect(a!.y).toBeCloseTo(20)
    const [b] = formarkIKartet(ark, { grader: 90, speilet: true })
    expect(b!.x).toBeCloseTo(10)
    expect(b!.y).toBeCloseTo(-20)
    // Et punkt i hjørnet av arket i kartet havner i hjørnet av arket på papiret.
    const c = medKartformen(a!, { grader: 90 }, { x: 0, y: 0 })
    expect(c.x).toBeCloseTo(-20)
    expect(c.y).toBeCloseTo(-10)
  })

  it('finner dreiningen som legger løypa langs den lengste sida av arket', () => {
    const nordøst = [0, 1, 2, 3].map((i) => ({ x: i * 10, y: i * 10 }))
    // Løypa går 45° opp mot høyre: 45° med klokka legger den vannrett.
    expect(graderLangsLøypa(nordøst, true)).toBe(315)
    expect(graderLangsLøypa(nordøst, false)).toBe(45)
    const østvest = [{ x: 0, y: 0 }, { x: 50, y: 1 }, { x: 100, y: 0 }]
    expect(graderLangsLøypa(østvest, true)).toBe(0)
    expect(graderLangsLøypa(østvest, false)).toBe(90)
    expect(graderLangsLøypa([{ x: 1, y: 1 }], true)).toBe(0)
  })
})

describe('tekstvinkel', () => {
  it('dreier bare tekst som står vannrett', () => {
    expect(tekstvinkel(0, -0.2)).toBeCloseTo(-0.2)
    expect(tekstvinkel(2 * Math.PI, -0.2)).toBeCloseTo(2 * Math.PI - 0.2)
    expect(tekstvinkel(0.5, -0.2)).toBe(0.5)
    expect(tekstvinkel(Math.PI, -0.2)).toBe(Math.PI)
    expect(tekstvinkel(0, 0)).toBe(0)
  })
})
