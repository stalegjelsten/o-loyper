import { describe, expect, it, vi } from 'vitest'
import {
  Avspillingsklokke,
  type Avspillingsspor,
  løpstid,
  retningVed,
  sporetVed,
  strekktid,
  tidslinje,
} from './avspilling'
import {
  fellespauser,
  fraStart,
  kanSamles,
  medJustertStart,
  samletVedPostene,
  tidslinjestrekk,
} from './avspillingstid'

/**
 * Et spor østover, der løperen er ved post `i` (hver 100 mm) til `tider[i]`
 * (sekunder), med `før` sekunder i ro før start.
 */
function løper(
  id: string,
  tider: (number | null)[],
  valg: { før?: number; klokke?: number; koder?: string[]; brikke?: boolean; drag?: [number, number][] } = {},
): Avspillingsspor {
  const { før = 0, klokke = 0 } = valg
  const kjente = tider.flatMap((t, i) => (t === null ? [] : [{ t, x: i * 100 }]))
  const gikk = new Map(valg.drag ?? [])
  const sist = kjente.at(-1)!.t
  const punkter = []
  for (let t = -før; t <= sist; t++) {
    let x = 0
    for (let i = 1; i < kjente.length; i++) {
      const a = kjente[i - 1]
      const fra = gikk.get(a.x / 100) ?? a.t
      if (t > fra) x = a.x + (kjente[i].x - a.x) * Math.min(1, (t - fra) / (kjente[i].t - fra))
    }
    punkter.push({ x, y: 0, t: klokke + t * 1000, m: x * 10 })
  }
  return {
    id,
    navn: id,
    farge: '#000',
    punkter,
    passeringer: {
      løype: 'A',
      løypenavn: 'Lang',
      koder: valg.koder ?? [...tider.slice(2).map((_, i) => String(31 + i)), 'Mål'],
      tider: tider.map((t) => (t === null ? null : klokke + t * 1000)),
      ...(valg.brikke ? { kilde: 'brikke' as const } : {}),
      ...(valg.drag ? { drag: valg.drag.map(([p, t]) => [p, klokke + t * 1000] as [number, number]) } : {}),
    },
  }
}

const felles = { felles: true, hale: null }
const xVed = (s: Avspillingsspor, sek: number) => sporetVed(s.punkter, sek * 1000, felles).at(-1)?.x

describe('felles start', () => {
  it('regnes fra starten, ikke fra det første punktet i sporet', () => {
    // Den samme løpet to ganger: fila har et minutt før starten, som ved opplasting på resultatsida.
    const alle = fraStart([løper('klokke', [0, 60, 120]), løper('fil', [0, 60, 120], { før: 60, klokke: 5_000_000 })])
    expect(tidslinje(alle, true)).toEqual({ fra: 0, til: 120_000 })
    for (const t of [30, 60, 90]) expect(xVed(alle[1], t)).toBeCloseTo(xVed(alle[0], t)!)
    expect(løpstid(alle[1].punkter, 30_000, true)).toBe(30_000)
  })

  it('lar løperen stå i ro til GPS-en kom i gang', () => {
    const s = løper('Kari', [0, 60, 120])
    const [sent] = fraStart([{ ...s, punkter: s.punkter.slice(20) }])
    expect(sent.punkter[0].t).toBe(0)
    expect(xVed(sent, 10)).toBeCloseTo(s.punkter[20].x)
    expect(xVed(sent, 60)).toBeCloseTo(100)
  })

  it('tar hele sporet når starten ikke er kjent, eller ligger etter sporet', () => {
    const uten = { ...løper('Per', [0, 60, 120]), passeringer: null }
    const feil = løper('Pål', [500, 560, 620])
    const bare = { ...feil, punkter: uten.punkter }
    expect(fraStart([uten, bare]).map((s) => s.punkter)).toEqual([uten.punkter, uten.punkter])
  })
})

describe('starten justert for én løper', () => {
  it('flytter bare starten når tidene er tatt av sporet, og aldri forbi neste post', () => {
    const s = løper('Kari', [0, 60, 120])
    expect(medJustertStart(s, 10_000).passeringer!.tider).toEqual([10_000, 60_000, 120_000])
    expect(medJustertStart(s, 90_000).passeringer!.tider).toEqual([59_000, 60_000, 120_000])
    expect(medJustertStart(s, 0)).toBe(s)
  })

  it('flytter alle brikketidene, for da er det klokka i GPS-en som går feil', () => {
    const s = løper('Kari', [0, 60, null, 180], { brikke: true })
    expect(medJustertStart(s, -5000).passeringer!.tider).toEqual([-5000, 55_000, null, 175_000])
  })

  it('klipper et spor uten tider til den nye starten, eller lar løperen vente før det', () => {
    const s = { ...løper('Per', [0, 60, 120]), passeringer: null }
    expect(medJustertStart(s, 20_000).punkter[0].t).toBe(20_000)
    const før = medJustertStart(s, -20_000)
    expect(før.punkter[0]).toMatchObject({ t: -20_000, x: 0 })
  })
})

describe('felles start fra hver post', () => {
  it('lar alle vente på den siste ved posten, og ta fatt på neste strekk samtidig', () => {
    const alle = [løper('Kari', [0, 60, 100, 200]), løper('Ola', [0, 90, 110, 190], { klokke: 7_000_000 })]
    expect(kanSamles(alle)).toBe(true)
    const [kari, ola] = samletVedPostene(alle)!
    // Strekkene varer 90, 40 og 100 sekunder: den tregeste på hvert.
    expect(tidslinje([kari, ola], true)).toEqual({ fra: 0, til: 230_000 })
    expect(xVed(kari, 60)).toBeCloseTo(100)
    expect(xVed(kari, 89)).toBeCloseTo(100)
    expect(xVed(ola, 90)).toBeCloseTo(100)
    expect(xVed(kari, 110)).toBeCloseTo(150)
    expect(xVed(ola, 110)).toBeCloseTo(200)
    expect(kari.pauser).toEqual([[60_000, 90_000]])
    // Ventingen teller ikke i løpstiden.
    expect(løpstid(kari.punkter, 80_000, true, kari.pauser)).toBe(60_000)
    expect(løpstid(kari.punkter, 230_000, true, kari.pauser)).toBe(200_000)
    expect(tidslinjestrekk(kari, true).map((s) => [s.navn, s.fra, s.til])).toEqual([
      ['Start → 31', 0, 90_000],
      ['31 → 32', 90_000, 130_000],
      ['32 → Mål', 130_000, 230_000],
    ])
  })

  it('samles ved postene gaflingene har felles, og ikke i greinene', () => {
    const a = løper('Kari', [0, 60, 120, 180, 240], { koder: ['31', '41', '32', 'Mål'] })
    const b = løper('Ola', [0, 50, 130, 200, 260], { koder: ['31', '42', '32', 'Mål'] })
    const [kari, ola] = samletVedPostene([a, b])!
    // Start–31 (60), 31–32 over hver sin grein (150) og 32–mål (60).
    expect(tidslinje([kari, ola], true).til).toBe(270_000)
    expect(kari.passeringer!.tider).toEqual([0, 60_000, 120_000, 180_000, 270_000])
    expect(ola.passeringer!.tider).toEqual([0, 50_000, 140_000, 210_000, 270_000])
  })

  it('gir en post uten tid en plass mellom naboene, og lar den som brøt, stå', () => {
    const alle = [
      løper('Kari', [0, 60, 120, 180]),
      løper('Ola', [0, 60, 120, 180]),
      løper('Uten 32', [0, 60, null, 200]),
      løper('Brøt', [0, 70, null, null], { koder: ['31', '32', 'Mål'] }),
    ]
    const ut = samletVedPostene(alle)!
    expect(ut).toHaveLength(4)
    const [kari, , uten, brøt] = ut
    expect(xVed(uten, 140)).toBeCloseTo(200)
    expect(kari.pauser![0]).toEqual([60_000, 70_000])
    expect(brøt.punkter.at(-1)!.t).toBe(70_000)
  })

  it('venter ikke på en som er skjult, og tar ikke med den som ikke har løypa', () => {
    const alle = [
      løper('Kari', [0, 60, 120, 180]),
      løper('Ola', [0, 60, 120, 180]),
      løper('Treg', [0, 600, 1200, 1800]),
      løper('Annen', [0, 60, 120], { koder: ['90', '91'] }),
      { ...løper('Uten tider', [0, 60, 120]), passeringer: null },
    ]
    const ut = samletVedPostene(alle, new Set(['Treg']))!
    expect(ut.map((s) => s.id)).toEqual(['Kari', 'Ola', 'Treg'])
    expect(ut[0].punkter.at(-1)!.t).toBe(180_000)
    expect(samletVedPostene(alle.slice(3))).toBeNull()
    expect(kanSamles(alle.slice(3))).toBe(false)
  })
})

describe('pausene der ingen løper', () => {
  it('finner pausen mellom dragene som er felles for alle', () => {
    const a = løper('Kari', [0, 60, 200], { drag: [[1, 120]] })
    const b = løper('Ola', [0, 80, 210], { drag: [[1, 130]] })
    expect(fellespauser([a, b], true)).toEqual([[80_000, 120_000]])
    // En som løper hele tiden, gir ingen pause.
    expect(fellespauser([a, b, løper('Per', [0, 100, 210])], true)).toEqual([])
  })

  it('finner tiden mellom løpere fra ulike dager, men bare med klokketid', () => {
    const alle = [løper('Kari', [0, 60]), løper('Ola', [0, 60], { klokke: 86_400_000 })]
    expect(fellespauser(alle, false)).toEqual([[60_000, 86_400_000]])
    expect(fellespauser(alle, true)).toEqual([])
  })

  it('går gjennom dem på noen sekunder', () => {
    const rammer: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => rammer.push(f))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const nå = vi.spyOn(performance, 'now').mockReturnValue(0)
    const klokke = new Avspillingsklokke()
    klokke.settGrenser(0, 1_000_000)
    klokke.pauser = [[100_000, 700_000]]
    klokke.fart = 10
    klokke.sett(100_000)
    klokke.spill()
    rammer.shift()!(1500)
    // Halve pausen på halvannet sekund.
    expect(klokke.t).toBe(400_000)
    rammer.shift()!(3100)
    expect(klokke.t).toBe(700_000)
    expect(klokke.pausenNå).toBeNull()
    rammer.shift()!(3200)
    expect(klokke.t).toBe(701_000)
    nå.mockRestore()
    vi.unstubAllGlobals()
  })
})

describe('strekktiden når løperne venter ved postene', () => {
  it('er uten ventingen', () => {
    const [kari] = samletVedPostene([løper('Kari', [0, 60, 100, 200]), løper('Ola', [0, 90, 110, 190])])!
    const tider = [0, 1, 2].map((i) => strekktid(kari, { løype: 'A', i }, null))
    expect(tider.map((t) => t![1] - t![0])).toEqual([60_000, 40_000, 100_000])
  })
})

describe('retningen løperen har', () => {
  it('følger sporet, også der løperen står stille', () => {
    const p = [0, 10, 20, 30].map((x, i) => ({ x, y: 0, t: i * 1000 }))
    const sving = [...p, { x: 30, y: 10, t: 4000 }, { x: 30, y: 10, t: 90_000 }, { x: 30, y: 20, t: 91_000 }]
    expect(retningVed(sving, 1500, 1)).toMatchObject({ dy: 0 })
    expect(retningVed(sving, 1500, 1)!.dx).toBeGreaterThan(0)
    const stille = retningVed(sving, 50_000, 1)!
    expect(stille.dx).toBeCloseTo(0)
    expect(stille.dy).toBeGreaterThan(0)
    expect(retningVed([p[0], { ...p[0], t: 5000 }], 1000, 1)).toBeNull()
  })
})
