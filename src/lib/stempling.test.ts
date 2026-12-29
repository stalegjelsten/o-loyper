import { describe, expect, it } from 'vitest'
import type { Løpsløype } from './klokkelop'
import type { Sporpunkt } from './sporfil'
import { finnManglende, finnPasseringer, medNærmestePasseringer, stemple } from './stempling'

// Omtrent 1 m nord per 0,000009 grader, og 1 m øst per 0,000017 grader ved 58°.
const N = 0.000009
const Ø = 0.000017
const lat0 = 58
const lon0 = 8
const ved = (øst: number, nord: number): [number, number] => [lat0 + nord * N, lon0 + øst * Ø]

const løype: Pick<Løpsløype, 'poster'> = {
  poster: [
    ['S', ...ved(0, 0), 's'],
    ['31', ...ved(0, 300), 'p'],
    ['32', ...ved(300, 300), 'p'],
    ['M', ...ved(300, 0), 'm'],
  ],
}

/** Et spor som går rett mellom stedene, med `steg` meter per sekund. */
function langs(start: number, ...steder: [number, number][]): Sporpunkt[] {
  const ut: Sporpunkt[] = []
  let t = start
  for (let i = 1; i < steder.length; i++) {
    const [ax, ay] = steder[i - 1]
    const [bx, by] = steder[i]
    const lengde = Math.hypot(bx - ax, by - ay)
    const n = Math.max(1, Math.round(lengde / 10))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const s = k / n
      ut.push([...ved(ax + (bx - ax) * s, ay + (by - ay) * s), t + (lengde * s * 1000) / 4])
    }
    t += (lengde * 1000) / 4
  }
  return ut
}

describe('virtuelle stemplinger', () => {
  it('stempler postene i rekkefølge, med start når sporet går ut av starten', () => {
    const t0 = 1_780_000_000_000
    const spor = langs(t0, [0, -50], [0, 0], [0, 300], [300, 300], [300, 0], [300, -40])
    const s = stemple(løype, 20, spor)
    expect(s).not.toBeNull()
    // Inn i starten etter 50 m (12,5 s), ut etter 70 m: siste punkt innenfor er 60 m.
    expect(s!.start).toBe(Math.round((t0 + 15_000) / 1000))
    // Postene stemples der sporet er nærmest: midt i posten, 350 og 650 m
    // ut i sporet. Målet stemples når sporet kommer inn i sirkelen, etter 930 m.
    const sek = (m: number) => Math.round((m * 1000) / 4 / 1000) - 15
    expect(s!.tider).toEqual([sek(350), sek(650), sek(930)])
  })

  it('stempler der sporet er nærmest posten, ikke der det kommer inn i sirkelen', () => {
    const t0 = 1_780_000_000_000
    // Inn i sirkelen 280 m opp, på skrå forbi posten og ut mot øst. Nærmest
    // er 90 % ut på streken fra 285 m (60 s) til 5 m øst for posten (70 s).
    const spor: Sporpunkt[] = [
      [...ved(0, 0), t0],
      [...ved(0, 50), t0 + 10_000],
      [...ved(0, 285), t0 + 60_000],
      [...ved(5, 300), t0 + 70_000],
      [...ved(40, 300), t0 + 80_000],
    ]
    const s = stemple({ poster: [løype.poster[0], løype.poster[1]] }, 20, spor)!
    expect(s.tider).toEqual([69])
  })

  it('gir mangler for en post sporet aldri var ved, men stempler målet', () => {
    const t0 = 1_780_000_000_000
    // Rett fra post 1 til mål, forbi 32.
    const spor = langs(t0, [0, 0], [0, 300], [300, 0])
    const s = stemple(løype, 20, spor)!
    expect(s.tider[0]).not.toBeNull()
    expect(s.tider[1]).toBeNull()
    expect(s.tider[2]).not.toBeNull()
  })

  it('stempler ikke mål før minst én ordinær post er stemplet (oppvarming gjennom start og mål)', () => {
    const t0 = 1_780_000_000_000
    // Løper varmer opp gjennom start, ut forbi mål og tilbake gjennom mål uten noen post.
    const bareOppvarming = langs(t0, [0, 0], [150, 0], [300, 0], [150, 0])
    const s0 = stemple(løype, 20, bareOppvarming)!
    expect(s0.tider).toEqual([null, null, null])

    // Varmer opp gjennom start og mål, så tilbake i start og ut på løypa.
    const medLøp = langs(t0, [0, 0], [300, 0], [0, 0], [0, 300], [300, 300], [300, 0])
    const s1 = stemple(løype, 20, medLøp)!
    expect(s1.tider.every((t) => t !== null)).toBe(true)
  })

  it('stempler mellom glisne punkter', () => {
    const t0 = 1_780_000_000_000
    // Ett punkt per 100 m: ingen av dem er innenfor radiusen.
    const spor: Sporpunkt[] = [
      [...ved(0, 0), t0],
      [...ved(0, 50), t0 + 10_000],
      [...ved(0, 250), t0 + 50_000],
      [...ved(0, 350), t0 + 70_000],
    ]
    const s = stemple({ poster: [løype.poster[0], løype.poster[1]] }, 20, spor)!
    // Start ved det første punktet. Nærmest posten 300 m opp: midt på
    // streken fra 250 til 350, som går fra 50 til 70 s.
    expect(s.tider).toEqual([60])
  })

  it('starter ved den siste utgangen fra starten før den første posten', () => {
    const t0 = 1_780_000_000_000
    const spor = langs(t0, [0, 0], [0, -200], [0, 0], [0, 300], [300, 300], [300, 0])
    const s = stemple(løype, 20, spor)!
    // Oppvarmingen er 400 m: ut av starten for andre gang etter 400 + 20 m.
    expect(s.start).toBeGreaterThan(Math.round((t0 + 400_000 / 4) / 1000))
  })

  it('gir null når sporet aldri er i starten', () => {
    const t0 = 1_780_000_000_000
    expect(stemple(løype, 20, langs(t0, [500, 500], [600, 600]))).toBeNull()
  })
})

describe('poster som mangler underveis', () => {
  const t0 = 1_780_000_000_000
  // Fem poster rett nordover med 200 m mellom, og målet etter dem.
  const rett: Pick<Løpsløype, 'poster'> = {
    poster: [
      ['S', ...ved(0, 0), 's'],
      ['31', ...ved(0, 200), 'p'],
      ['32', ...ved(0, 400), 'p'],
      ['33', ...ved(0, 600), 'p'],
      ['34', ...ved(0, 800), 'p'],
      ['M', ...ved(0, 1000), 'm'],
    ],
  }
  /** Rett gjennom løypa, men `bort` meter øst for post 32. */
  const forbi = (bort: number) =>
    langs(t0, [0, 0], [0, 200], [0, 300], [bort, 350], [bort, 450], [0, 500], [0, 1000])

  it('finner en post sporet gikk like utenfor sirkelen til, og alle etter den', () => {
    const s = stemple(rett, 20, forbi(28))!
    expect(s.tider.every((t) => t !== null)).toBe(true)
    expect(s.utenfor).toEqual([1])
    expect([...s.tider].sort((a, b) => a! - b!)).toEqual(s.tider)
  })

  it('lar bare den ene posten mangle når løperen ikke var ved den', () => {
    const s = stemple(rett, 20, forbi(80))!
    expect(s.tider.map((t) => t !== null)).toEqual([true, false, true, true, true])
    expect(s.utenfor).toEqual([])
  })

  it('finner starten også når det er den første posten som mangler', () => {
    // Tilbake til starten etter målgang: den siste utgangen er ikke starten.
    const spor = langs(t0, [0, 0], [80, 150], [80, 250], [0, 300], [0, 1000], [200, 500], [0, 0], [-100, 0])
    const s = stemple(rett, 20, spor)!
    expect(s.tider.map((t) => t !== null)).toEqual([false, true, true, true, true])
    expect(s.fra).toBeLessThan(t0 + 10_000)
  })

  it('teller ikke postene løperen gikk forbi etter målgang', () => {
    // Fra 31 rett til mål, og så tilbake langs løypa.
    const spor = langs(t0, [0, 0], [0, 200], [100, 300], [100, 900], [0, 1000], [0, 200], [100, 900], [0, 1000])
    const s = stemple(rett, 20, spor)!
    expect(s.tider.map((t) => t !== null)).toEqual([true, false, false, false, true])
  })

  it('krever et nytt besøk når den samme posten står flere ganger', () => {
    // 31 – 32 – 31 – mål, der løperen aldri var ved 32: ett besøk på 31.
    const sløyfe: Pick<Løpsløype, 'poster'> = {
      poster: [rett.poster[0], rett.poster[1], ['32', ...ved(400, 200), 'p'], rett.poster[1], rett.poster[5]],
    }
    const s = stemple(sløyfe, 20, langs(t0, [0, 0], [0, 200], [0, 1000]))!
    expect(s.tider.filter((t) => t !== null)).toHaveLength(2)
  })

  describe('i sporet fra klokka', () => {
    const start = t0 / 1000 + 5
    const sek = (m: number) => Math.round(m / 4) - 5

    it('gir postene klokka ikke stemplet, og rører ikke de andre', () => {
      const funnet = finnManglende(rett, 20, forbi(28), { start, tider: [sek(180), null, null, null, 260] })
      expect(funnet.map(([i]) => i)).toEqual([1, 2, 3])
      const tider = funnet.map(([, t]) => t)
      expect(tider).toEqual([...tider].sort((a, b) => a - b))
      expect(tider[0]).toBeGreaterThan(sek(180))
      expect(tider[2]).toBeLessThan(260)
    })

    it('finner målet når klokka ventet på den første posten hele veien', () => {
      const spor = langs(t0, [0, 0], [28, 150], [28, 250], [0, 300], [0, 1000])
      const funnet = finnManglende(rett, 20, spor, { start, tider: [null, null, null, null, null] })
      expect(funnet.map(([i]) => i)).toEqual([0, 1, 2, 3, 4])
    })

    it('leter ikke i fri rekkefølge, i en poengløype eller når ingenting mangler', () => {
      expect(finnManglende(rett, 20, forbi(28), { start, tider: [100, null, 60, 150, 260] })).toEqual([])
      const poeng = { ...rett, poeng: { verdier: [1, 1, 1, 1, 0], makstid: 2700, trekk: 1, grense: null } }
      expect(finnManglende(poeng, 20, forbi(28), { start, tider: [40, null, null, null, 260] })).toEqual([])
      expect(finnManglende(rett, 20, forbi(28), { start, tider: [40, 90, 140, 190, 240] })).toEqual([])
    })
  })
})

describe('passeringer for spor uten tider', () => {
  const lang: Løpsløype = { id: 'lang', navn: 'Lang', lengde: 900, poster: løype.poster }
  const kort: Løpsløype = {
    id: 'kort',
    navn: 'Kort',
    lengde: 600,
    poster: [
      ['S', ...ved(0, 0), 's'],
      ['40', ...ved(-300, 0), 'p'],
      ['M', ...ved(300, 0), 'm'],
    ],
  }

  it('finner løypa sporet ble løpt i, og gir tidene ved postene', () => {
    const t0 = 1_780_000_000_000
    const spor = langs(t0, [0, -50], [0, 0], [0, 300], [300, 300], [300, 0], [300, -40])
    const p = finnPasseringer([kort, lang], 20, spor)
    expect(p?.løype).toBe('lang')
    expect(p?.koder).toEqual(['31', '32', 'Mål'])
    expect(p?.tider).toHaveLength(4)
    expect(p?.tider.every((t) => t !== null)).toBe(true)
    expect(p!.tider[0]).toBe(t0 + 15_000)
  })

  it('gir ingenting når sporet ikke passer i noen løype', () => {
    const spor = langs(1_780_000_000_000, [1000, 1000], [2000, 2000])
    expect(finnPasseringer([kort, lang], 20, spor)).toBeNull()
  })
})

describe('klokkas stemplinger flyttet dit sporet var nærmest', () => {
  const t0 = 1_780_000_000_000
  // 4 m/s: 350 m ut i sporet er midt i post 31, 650 m midt i 32, mål 930 m.
  const spor = langs(t0, [0, -50], [0, 0], [0, 300], [300, 300], [300, 0], [300, -40])
  const ms = (m: number) => t0 + (m * 1000) / 4
  const klokka = {
    løype: 'A',
    løypenavn: 'A',
    koder: ['31', '32', 'Mål'],
    // Klokka stemplet 20 m før hver post, i det den kom innenfor radiusen.
    tider: [ms(60), ms(330), ms(630), ms(910)],
  }

  it('flytter postene til midt i posten, men ikke starten og målet', () => {
    const ut = medNærmestePasseringer(klokka, løype, spor, 20)
    expect(ut.tider).toEqual([ms(60), ms(350), ms(650), ms(910)])
  })

  it('lar brikketider og stemplinger langt fra posten stå', () => {
    const brikke = { ...klokka, kilde: 'brikke' as const }
    expect(medNærmestePasseringer(brikke, løype, spor, 20)).toBe(brikke)
    const forHånd = { ...klokka, tider: [ms(60), ms(200), ms(630), ms(910)] }
    expect(medNærmestePasseringer(forHånd, løype, spor, 20).tider[1]).toBe(ms(200))
  })
})

describe('et streif av ringen før løperen er ved posten', () => {
  const t0 = 1_780_000_000_000
  // Forbi 31 på 18 m, ut av ringen (24 m), og så inn til posten og videre til 32.
  const spor = langs(t0, [0, 0], [-18, 285], [-18, 300], [-24, 310], [0, 300], [300, 300], [300, 0], [300, -40])
  const ved31 = spor.find((p) => p[0] === ved(0, 300)[0] && p[1] === ved(0, 300)[1])![2]

  it('stempler der sporet kom klart nærmere, ikke ved streifet', () => {
    const s = stemple(løype, 20, spor)!
    expect(Math.abs((s.start + s.tider[0]!) * 1000 - ved31)).toBeLessThanOrEqual(1000)
    expect(s.utenfor).toEqual([])
  })

  it('flytter også klokkas stempling dit, men aldri forbi den neste', () => {
    const inne = t0 + 72_000
    const klokka = { løype: 'A', løypenavn: 'A', koder: ['31', '32', 'Mål'], tider: [t0, inne, ved31 + 70_000, ved31 + 140_000] }
    expect(Math.abs(medNærmestePasseringer(klokka, løype, spor, 20).tider[1]! - ved31)).toBeLessThanOrEqual(1000)
    const tett = { ...klokka, tider: [t0, inne, ved31 - 4_000, ved31 + 140_000] }
    expect(medNærmestePasseringer(tett, løype, spor, 20).tider[1]!).toBeLessThanOrEqual(ved31 - 4_000)
  })

  it('men ikke når en av de neste postene da ville manglet', () => {
    // 41 er tatt mellom streifet og turen tilbake forbi 31.
    const nær: Pick<Løpsløype, 'poster'> = {
      poster: [løype.poster[0], løype.poster[1], ['41', ...ved(-34, 312), 'p'], løype.poster[2], løype.poster[3]],
    }
    const s = stemple(nær, 14, langs(t0, [0, 0], [-12, 290], [-12, 300], [-25, 310], [0, 300], [300, 300], [300, 0], [300, -40]))!
    expect(s.tider.every((t) => t !== null)).toBe(true)
    expect((s.start + s.tider[0]!) * 1000).toBeLessThan(ved31)
  })
})

describe('klokkas stempling der sporet har et hull', () => {
  it('står, siden ingen vet når løperen var nærmest', () => {
    const t0 = 1_780_000_000_000
    const spor = langs(t0, [0, 0], [0, 300], [300, 300], [300, 0])
    const klokka = { løype: 'A', løypenavn: 'A', koder: ['31', '32', 'Mål'], tider: [t0, t0 + 70_000, t0 + 145_000, t0 + 220_000] }
    expect(medNærmestePasseringer(klokka, løype, spor, 20).tider[1]).toBe(t0 + 75_000)
    const hull = spor.filter((p) => p[2] < t0 + 66_000 || p[2] > t0 + 90_000)
    const ut = medNærmestePasseringer(klokka, løype, hull, 20)
    expect(ut.tider[1]).toBe(t0 + 70_000)
    expect(ut.tider[2]).toBe(t0 + 150_000)
  })
})

describe('en post løperen blir stående ved', () => {
  const t0 = 1_780_000_000_000
  const intervall: Pick<Løpsløype, 'poster' | 'drag'> = { ...løype, drag: [0] }
  /** Til 31 etter 75 s, to minutter der mens GPS-en driver, nærmest midt i pausen, og videre. */
  const spor: Sporpunkt[] = (() => {
    const ut = langs(t0, [0, 0], [0, 297])
    let t = ut[ut.length - 1][2]
    for (let i = 1; i <= 120; i++) ut.push([...ved(i === 60 ? 0 : 3, i === 60 ? 300 : 297), (t += 1000)])
    ut.push(...langs(t + 1000, [3, 297], [300, 300], [300, -40]))
    return ut
  })()

  it('har tiden løperen kom, ikke der sporet var nærmest i pausen', () => {
    const start = stemple(intervall, 20, spor)!
    const framme = start.start + start.tider[0]! - t0 / 1000
    expect(framme).toBeGreaterThan(70)
    expect(framme).toBeLessThan(76)
    // Avgangen er ut av ringen etter pausen.
    const [[, gikk]] = start.avgang!
    expect(start.start + gikk - t0 / 1000).toBeGreaterThan(194)
    // Uten draget er posten en vanlig post, der det nærmeste gjelder.
    const vanlig = stemple(løype, 20, spor)!
    expect(vanlig.start + vanlig.tider[0]! - t0 / 1000).toBeGreaterThan(130)
  })

  it('flytter ikke klokkas stempling inn i pausen', () => {
    const kom = t0 + 70_000
    const klokka = { løype: '1', løypenavn: 'I', koder: ['31', '32', 'Mål'], tider: [t0, kom, t0 + 280_000, t0 + 350_000] }
    expect(medNærmestePasseringer(klokka, intervall, spor, 20).tider[1]! - kom).toBeLessThan(6_000)
    expect(medNærmestePasseringer(klokka, løype, spor, 20).tider[1]! - kom).toBeGreaterThan(60_000)
  })
})
