import { describe, expect, it } from 'vitest'
import { dragtider, medFunnet, type Løpsløype, type Løpsresultat } from './klokkelop'
import { finnStopp } from './dragpause'
import type { Sporpunkt } from './sporfil'
import { lesSporet, medNærmestePasseringer, stemple } from './stempling'

const N = 0.000009
const Ø = 0.000009 / Math.cos((58 * Math.PI) / 180)
const START = 1_785_340_800
type Sted = [øst: number, nord: number]
const geo = ([øst, nord]: Sted): [number, number] => [58 + nord * N, 8 + øst * Ø]

/** Et spor med ett punkt i sekundet, bygget av å løpe og stå. */
class Økt {
  punkter: Sporpunkt[] = []
  #her: Sted
  constructor(her: Sted) {
    this.#her = her
    this.#legg(her)
  }
  /** Sekunder siden sporet begynte. */
  get t() {
    return this.punkter.length - 1
  }
  #legg(s: Sted) {
    this.punkter.push([...geo(s), (START + this.punkter.length) * 1000])
  }
  løp(til: Sted, fart = 4) {
    const fra = this.#her
    const n = Math.max(1, Math.round(Math.hypot(til[0] - fra[0], til[1] - fra[1]) / fart))
    for (let k = 1; k <= n; k++) this.#legg([fra[0] + ((til[0] - fra[0]) * k) / n, fra[1] + ((til[1] - fra[1]) * k) / n])
    this.#her = til
    return this
  }
  /** Står stille, med GPS-en på vei `drift` bort og tilbake. */
  stå(s: number, drift: Sted = [0, 0]) {
    for (let k = 1; k <= s; k++) {
      const f = Math.sin((Math.PI * k) / s)
      this.#legg([this.#her[0] + drift[0] * f, this.#her[1] + drift[1] * f])
    }
    return this
  }
}

/** To drag i en rundløype: start, 31, 50 (pause), 32 og mål ved 50. */
const løype: Løpsløype = {
  id: '1',
  navn: 'Intervall',
  lengde: 1200,
  poster: [
    ['S', ...geo([0, 0]), 's'],
    ['31', ...geo([200, 0]), 'p'],
    ['50', ...geo([200, 200]), 'p'],
    ['32', ...geo([400, 200]), 'p'],
    ['M', ...geo([400, 400]), 'm'],
  ],
  drag: [1],
}

const drag = (ø: Økt, l = løype) => {
  const s = stemple(l, 20, ø.punkter)!
  return dragtider({ tider: s.tider, avgang: s.avgang }, l)
}

describe('stoppene i et spor', () => {
  it('finner når løperen sto, også når GPS-en driver', () => {
    const ø = new Økt([0, 0]).løp([100, 0])
    const kom = ø.t
    ø.stå(120, [10, 0])
    const gikk = ø.t
    ø.løp([200, 0])
    const [s, ...flere] = finnStopp(ø.punkter, { lat: geo([100, 0])[0], lon: geo([100, 0])[1] }, 0, Infinity)
    expect(flere).toEqual([])
    expect(Math.abs(s.fra / 1000 - START - kom)).toBeLessThanOrEqual(2)
    expect(Math.abs(s.til / 1000 - START - gikk)).toBeLessThanOrEqual(2)
    expect(s.dInn).toBeLessThan(5)
  })

  it('tar ikke rolig løping for et stopp, men en klokke som sto på pause, for ett', () => {
    const rolig = new Økt([0, 0]).løp([200, 0], 1.5)
    const sted = { lat: 58, lon: 8 }
    expect(finnStopp(rolig.punkter, sted, 0, Infinity)).toEqual([])
    // Med autopause har fila ingen punkter i pausen.
    const ø = new Økt([0, 0]).løp([100, 0]).stå(90).løp([200, 0])
    const uten = ø.punkter.filter((_, i) => i <= 26 || i >= 114)
    const stopp = finnStopp(uten, sted, 0, Infinity)
    expect(stopp).toHaveLength(1)
    expect((stopp[0].til - stopp[0].fra) / 1000).toBeGreaterThan(85)
  })
})

describe('dragene uten ventingen', () => {
  // Drag 1 er 400 m og drag 2 400 m, i 4 m/s: 100 s hver.
  const inn = () => new Økt([0, 0]).stå(20).løp([200, 0]).løp([200, 200])

  it('når løperen står ved posten', () => {
    const [a, b] = drag(inn().stå(90, [6, 0]).løp([400, 200]).løp([400, 430]))
    expect(Math.abs(a! - 100)).toBeLessThanOrEqual(3)
    // Målet stemples i det løperen kommer inn i sirkelen, 5 s før.
    expect(Math.abs(b! - 95)).toBeLessThanOrEqual(3)
  })

  it('når laget venter like utenfor ringen', () => {
    const ø = inn().stå(5).løp([200, 230], 1.3).stå(120).løp([400, 200]).løp([400, 430])
    const [a, b] = drag(ø)
    expect(Math.abs(a! - 100)).toBeLessThanOrEqual(3)
    expect(b!).toBeLessThan(102)
  })

  it('når løperen stopper før hen er ved posten, og først går bort til den i pausen', () => {
    const ø = new Økt([0, 0]).stå(20).løp([200, 0]).løp([200, 172]).stå(100).løp([200, 200], 1.3).stå(10)
    const [a] = drag(ø.løp([400, 200]).løp([400, 430]))
    expect(Math.abs(a! - 93)).toBeLessThanOrEqual(3)
  })

  it('men tar med den som stopper kort for å lese kartet', () => {
    const [, b] = drag(inn().stå(90).løp([235, 200]).stå(8).løp([400, 200]).løp([400, 430]))
    expect(Math.abs(b! - 103)).toBeLessThanOrEqual(3)
  })

  it('og den som løper rett videre, uten pause', () => {
    const s = stemple(løype, 20, inn().løp([400, 200]).løp([400, 430]).punkter)!
    expect(s.avgang![0][1] - s.tider[1]!).toBeLessThanOrEqual(3)
  })

  it('når dragene begynner og slutter samme sted som målet', () => {
    const runde: Løpsløype = {
      ...løype,
      poster: [
        ['S', ...geo([0, 0]), 's'],
        ['31', ...geo([200, 0]), 'p'],
        ['50', ...geo([0, 0]), 'p'],
        ['31', ...geo([200, 0]), 'p'],
        ['50', ...geo([0, 0]), 'p'],
        ['31', ...geo([200, 0]), 'p'],
        ['M', ...geo([0, 0]), 'm'],
      ],
      drag: [1, 3],
    }
    const ø = new Økt([0, 0]).stå(20)
    for (let d = 0; d < 3; d++) ø.løp([200, 0]).løp([0, 0]).stå(60, [5, 5])
    const tider = drag(ø, runde)
    expect(tider).toHaveLength(3)
    for (const t of tider) expect(Math.abs(t! - 98)).toBeLessThanOrEqual(5)
    // Bommet GPS-en på 31 i det andre draget, er det likevel ikke pause til slutten av det.
    const uten = { ...runde, poster: runde.poster.map((p, i) => (i === 3 ? (['31', ...geo([200, 90]), 'p'] as typeof p) : p)) }
    const [, midt] = drag(ø, uten)
    expect(Math.abs(midt! - 100)).toBeLessThanOrEqual(5)
  })
})

describe('klokka som stemplet for sent', () => {
  // Løperen stopper 28 m før posten, og GPS-en driver inn i ringen etter 80 s.
  const ø = new Økt([0, 0]).stå(20).løp([200, 0]).løp([200, 172])
  const kom = ø.t
  ø.stå(80).løp([200, 185], 1).stå(30)
  const gikk = ø.t
  ø.løp([400, 200]).løp([400, 430])
  const r: Løpsresultat = {
    id: 'a',
    navn: 'Kari',
    løype: '1',
    løypenavn: 'Intervall',
    start: START + 20,
    tider: [45, kom + 88 - 20, gikk + 48 - 20, gikk + 95 - 20],
    manuelle: [],
    avgang: [[1, gikk + 6 - 20]],
    ferdig: true,
    oppdatert: 0,
  }

  it('får tiden løperen stoppet, og merkes', () => {
    const ut = medFunnet(r, lesSporet(løype, [], 20, ø.punkter, r))
    expect(Math.abs(ut.tider[1]! - (kom - 20))).toBeLessThanOrEqual(2)
    expect(Math.abs(ut.avgang![0][1] - (gikk - 20))).toBeLessThanOrEqual(2)
    expect(ut.fraSpor).toEqual([1])
    // 32 er flyttet dit sporet var nærmest, uten merke. Målet er klokkas.
    expect(ut.tider[2]! - r.tider[2]!).toBeGreaterThan(0)
    expect(ut.tider[2]! - r.tider[2]!).toBeLessThanOrEqual(5)
    expect(ut.tider[3]).toBe(r.tider[3])
  })

  it('men ikke når løperen stemplet for hånd', () => {
    const forHånd = { ...r, manuelle: [1] }
    expect(medFunnet(forHånd, lesSporet(løype, [], 20, ø.punkter, forHånd)).tider[1]).toBe(r.tider[1])
  })

  it('og avspillingen flytter ikke posten inn i pausen', () => {
    const ms = (s: number) => (r.start + s) * 1000
    const p = { løype: '1', løypenavn: 'I', koder: ['31', '50', '32', 'Mål'], tider: [ms(0), ms(45), ms(kom - 20), ms(r.tider[2]!), ms(r.tider[3]!)] }
    expect(medNærmestePasseringer(p, løype, ø.punkter, 20).tider[2]).toBe(p.tider[2])
  })
})
