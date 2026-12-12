import { describe, expect, it } from 'vitest'
import type { Løpsløype } from './klokkelop'
import type { Sporpunkt } from './sporfil'
import { finnPasseringer, medNærmestePasseringer, stemple } from './stempling'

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
