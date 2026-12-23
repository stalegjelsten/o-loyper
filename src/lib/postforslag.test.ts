import { describe, expect, it } from 'vitest'
import { lesStemplinger, type Engangssporpunkt, type Stemplinger } from './engangsloype'
import { settBeskrivelse, startUtkast } from './loypelegging'
import { parsePpen } from './ppen'
import { leggPosterFraForslag, postforslag, postposisjon, type Kartforslag } from './postforslag'
import { byggUtkastPpen } from './utkast'

const T0 = Date.UTC(2019, 5, 1, 10, 0, 0)
const NORD = 0.00009 // omtrent ti meter

/**
 * Nordover i ti meter i sekundet, men stille i ti sekunder fra 120 s (ved
 * posten) og fra 300 s (ved en annen post).
 */
function sporMedStopp(): Engangssporpunkt[] {
  const spor: Engangssporpunkt[] = []
  let lat = 60
  for (let s = 0; s <= 600; s++) {
    const stille = (s > 120 && s <= 130) || (s > 300 && s <= 310)
    if (!stille && s > 0) lat += NORD
    spor.push([lat, 10, T0 + s * 1000])
  }
  return spor
}

const ved = (spor: Engangssporpunkt[], s: number) => ({ lat: spor[s]![0], lon: spor[s]![1] })

describe('postforslag', () => {
  it('legger posten der løperen sto stille like ved stemplingstiden', () => {
    const spor = sporMedStopp()
    // Brikka stemplet åtte sekunder etter at løperen stoppet: GPS-en hang etter.
    const p = postposisjon(spor, T0 + 133_000)!
    expect(p.lat).toBeCloseTo(spor[125]![0], 7)
    // Uten noe stopp i vinduet: punktet på stemplingstiden.
    expect(postposisjon(spor, T0 + 200_000)).toEqual(ved(spor, 200))
    // Start og mål står på merket.
    expect(postposisjon(spor, T0 + 133_000, false)!.lat).toBeCloseTo(spor[133]![0], 9)
    expect(postposisjon(spor, T0 + 700_000)).toBeNull()
  })

  it('legger målet på slutten av sporet når klokka ble stoppet på målstreken', () => {
    const spor = sporMedStopp()
    const slutt = ved(spor, 600)
    const stemplinger: Stemplinger = {
      klokkeavvik: 5,
      poster: [
        { art: 's', kode: '', t: T0 - 20_000 },
        { art: 'p', kode: '31', t: T0 + 610_000 },
        { art: 'm', kode: '', t: T0 + 610_000 },
      ],
    }
    // Med +5 s er målet 15 s etter sporet, og starten 15 s før det. En post så langt ute står ikke.
    const p = postforslag(spor, stemplinger, 5)
    expect(p.forslag.map((f) => f.art)).toEqual(['s', 'm'])
    expect(p.forslag[1]).toMatchObject(slutt)
    expect(p.forslag[0]).toMatchObject(ved(spor, 0))
    expect(p.utenfor).toBe(1)
    // Mer enn et halvt minutt etter: utenfor.
    expect(postforslag(spor, { klokkeavvik: 0, poster: [{ art: 'm', kode: '', t: T0 + 640_000 }] }, 0).utenfor).toBe(1)
  })

  it('står på merket når sporet er for glissent', () => {
    const glissent: Engangssporpunkt[] = [
      [60, 10, T0],
      [60.001, 10, T0 + 30_000],
      [60.002, 10, T0 + 60_000],
    ]
    expect(postposisjon(glissent, T0 + 15_000)!.lat).toBeCloseTo(60.0005, 9)
  })

  it('gir én post per kode, i stemplingsrekkefølgen, og teller dem utenfor sporet', () => {
    const spor = sporMedStopp()
    const stemplinger: Stemplinger = {
      klokkeavvik: -2,
      poster: [
        { art: 's', kode: '', t: T0 + 2_000 },
        { art: 'p', kode: '31', t: T0 + 127_000 },
        { art: 'p', kode: '032', t: T0 + 307_000 },
        // Innom 31 igjen: snittet av besøkene.
        { art: 'p', kode: '31', t: T0 + 450_000 },
        { art: 'p', kode: '33', t: T0 + 900_000 },
        { art: 'm', kode: '', t: T0 + 602_000 },
      ],
    }
    const p = postforslag(spor, stemplinger, -2)
    expect(p.forslag.map((f) => [f.art, f.kode, f.besøk])).toEqual([
      ['s', '', 1],
      ['p', '31', 2],
      ['p', '32', 1],
      ['m', '', 1],
    ])
    expect(p.rekkefølge).toEqual([0, 1, 2, 1, 3])
    expect(p.utenfor).toBe(1)
    expect(p.forslag[0]!.lat).toBeCloseTo(spor[0]![0], 9)
    const første = postposisjon(spor, T0 + 125_000)!.lat
    const andre = postposisjon(spor, T0 + 448_000)!.lat
    expect(p.forslag[1]!.lat).toBeCloseTo((første + andre) / 2, 9)
  })
})

describe('leggPosterFraForslag', () => {
  const tom = () => startUtkast(parsePpen(byggUtkastPpen('Engangsløype', { courses: [] })))
  const forslag: Kartforslag[] = [
    { art: 's', kode: '', x: 0, y: 0, besøk: 1 },
    { art: 'p', kode: '31', x: 10, y: 0, besøk: 2 },
    { art: 'p', kode: '32', x: 20, y: 5, besøk: 1 },
    { art: 'm', kode: '', x: 30, y: 0, besøk: 1 },
  ]
  const rekkefølge = [0, 1, 2, 1, 3]
  const koder = (u: ReturnType<typeof tom>, løypeId: string) => {
    const l = u.event.courses.find((c) => c.id === løypeId)!
    return l.controlIds.map((id) => {
      const c = u.event.controls.find((k) => k.id === id)!
      return c.kind === 'normal' ? c.code : c.kind
    })
  }

  it('setter postene i kartet og i en ny løype i stemplingsrekkefølgen', () => {
    const r = leggPosterFraForslag(tom(), forslag, rekkefølge, 'alle')
    expect(r.nye).toBe(4)
    expect(r.flyttet).toBe(0)
    expect(r.løypeId).not.toBeNull()
    expect(koder(r.utkast, r.løypeId!)).toEqual(['start', '31', '32', '31', 'finish'])
    expect(r.utkast.event.courses.find((c) => c.id === r.løypeId)!.name).toBe('Fra stemplingene')
  })

  it('flytter postene som finnes, og lar løypa stå, når forslagene legges på nytt', () => {
    const først = leggPosterFraForslag(tom(), forslag, rekkefølge, 'alle')
    const flyttet = forslag.map((f) => (f.kode === '32' ? { ...f, x: 25 } : f))
    const r = leggPosterFraForslag(først.utkast, flyttet, rekkefølge, først.løypeId)
    expect(r.nye).toBe(0)
    expect(r.flyttet).toBe(1)
    expect(r.løypeId).toBeNull()
    expect(r.utkast.event.controls).toHaveLength(4)
    expect(r.utkast.event.controls.find((c) => c.code === '32')!.x).toBe(25)
    expect(koder(r.utkast, først.løypeId!)).toEqual(['start', '31', '32', '31', 'finish'])
  })
})

describe('postbeskrivelsene', () => {
  const tom = () => startUtkast(parsePpen(byggUtkastPpen('Engangsløype', { courses: [] })))
  const høyde = [{ box: 'D' as const, ref: '1.13' }]
  const stein = [
    { box: 'D' as const, ref: '4.1' },
    { box: 'G' as const, ref: '11.1N' },
  ]

  it('leser beskrivelsen i en stempling og tar bort det som ikke er kjent', () => {
    const st = lesStemplinger({
      klokkeavvik: 0,
      poster: [
        { kode: '', art: 's', t: T0 },
        { kode: '31', art: 'p', t: T0 + 1000, beskrivelse: [{ box: 'D', ref: '1.13' }, { box: 'E', ref: '99.9' }, { box: 'D', ref: '4.1' }, { box: 'Q', ref: '1.1' }] },
        // Uten kolonne D: ingen beskrivelse.
        { kode: '32', art: 'p', t: T0 + 2000, beskrivelse: [{ box: 'G', ref: '11.1' }] },
        { kode: '33', art: 'p', t: T0 + 3000, beskrivelse: 'høyde' },
      ],
    })!
    expect(st.poster[1]!.beskrivelse).toEqual(høyde)
    expect(st.poster[2]!.beskrivelse).toBeUndefined()
    expect(st.poster[3]!.beskrivelse).toBeUndefined()
  })

  it('bruker beskrivelsen fra løpet, ellers den fra kartet, og lar løypeleggerens stå', () => {
    const forslag: Kartforslag[] = [
      { art: 's', kode: '', x: 0, y: 0, besøk: 1 },
      { art: 'p', kode: '31', x: 10, y: 0, besøk: 1, beskrivelse: høyde },
      { art: 'p', kode: '32', x: 20, y: 0, besøk: 1 },
      { art: 'm', kode: '', x: 30, y: 0, besøk: 1 },
    ]
    const kart = () => stein
    const r = leggPosterFraForslag(tom(), forslag, [0, 1, 2, 3], 'alle', kart)
    const besk = (u: typeof r.utkast, kode: string) => u.event.controls.find((c) => c.code === kode)!.descriptions
    expect(r.fraLøpet).toBe(1)
    expect(besk(r.utkast, '31')).toEqual(høyde)
    expect(besk(r.utkast, '32')).toEqual(stein)
    expect(r.utkast.event.controls.find((c) => c.kind === 'start')!.descriptions).not.toEqual(stein)

    // Løypeleggeren retter 32; et nytt trykk skriver ikke over det.
    const id32 = r.utkast.event.controls.find((c) => c.code === '32')!.id
    const rettet = settBeskrivelse(r.utkast, id32, høyde)
    const igjen = leggPosterFraForslag(rettet, forslag, [0, 1, 2, 3], r.løypeId, kart)
    expect(besk(igjen.utkast, '32')).toEqual(høyde)
  })

  it('flytter posten med beskrivelse fra løpet til detaljen, og teller dem', () => {
    const forslag: Kartforslag[] = [
      { art: 'p', kode: '31', x: 10, y: 0, besøk: 1, beskrivelse: høyde },
      { art: 'p', kode: '32', x: 20, y: 0, besøk: 1 },
    ]
    const sett: string[] = []
    const r = leggPosterFraForslag(tom(), forslag, [0, 1], 'alle', undefined, ([p], b) => {
      sett.push(`${p!.x}:${b[0]!.ref}`)
      return { x: p!.x + 0.5, y: 1 }
    })
    const c = (kode: string) => r.utkast.event.controls.find((k) => k.code === kode)!
    expect(sett).toEqual(['10:1.13'])
    expect(r.påDetaljen).toBe(1)
    expect([c('31').x, c('31').y]).toEqual([10.5, 1])
    expect([c('32').x, c('32').y]).toEqual([20, 0])
  })

  it('tar beskrivelsen med fra stemplingen til forslaget', () => {
    const spor = sporMedStopp()
    const p = postforslag(
      spor,
      {
        klokkeavvik: 0,
        poster: [
          { art: 'p', kode: '31', t: T0 + 100_000 },
          { art: 'p', kode: '31', t: T0 + 200_000, beskrivelse: høyde },
        ],
      },
      0,
    )
    expect(p.forslag).toHaveLength(1)
    expect(p.forslag[0]!.beskrivelse).toEqual(høyde)
    // Merkene for begge besøkene følger med, til søket etter detaljen.
    expect(p.forslag[0]!.merker).toHaveLength(2)
  })
})
