import { describe, expect, it } from 'vitest'
import { lesGpx, lesGpxPuls, type Pulspunkt, type Sporpunkt } from './sporfil'
import {
  flett,
  flettPuls,
  fraBase64,
  iTidsrekkefølge,
  kodKlokkebit,
  lesKlokkebit,
  lesLøpssporinfo,
  medPuls,
  pakk,
  pakkPuls,
  pakkUt,
  pakkUtPuls,
  type Passeringer,
  sporSomGpx,
  sporVed,
  tilBase64,
} from './lopsspor'
import { tidslinje, sporetVed } from './avspilling'

describe('pakket form', () => {
  it('gir de samme punktene tilbake, med full presisjon', () => {
    const punkter: Sporpunkt[] = [
      [58.1234567, 8.7654321, 1_780_000_000_000],
      [58.1234568, 8.7654311, 1_780_000_001_000],
      [-33.8688197, 151.2092955, 1_780_000_002_250],
      [0.0000001, -179.9999999, 1_780_000_000_500],
    ]
    expect(pakkUt(pakk(punkter))).toEqual(punkter)
  })

  it('tar lite plass for et spor med ett punkt i sekundet', () => {
    const punkter: Sporpunkt[] = Array.from({ length: 3600 }, (_, i) => [
      58.1 + i * 0.00003,
      8.0 + Math.sin(i / 50) * 0.0004,
      1_780_000_000_000 + i * 1000,
    ])
    const data = pakk(punkter)
    expect(data.length / punkter.length).toBeLessThan(9)
    expect(pakkUt(data)).toEqual(punkter.map(([a, b, t]) => [Math.round(a * 1e7) / 1e7, Math.round(b * 1e7) / 1e7, t]))
  })

  it('går gjennom base64 urørt, også store spor', () => {
    const data = new Uint8Array(100_000).map((_, i) => (i * 7) % 256)
    expect(fraBase64(tilBase64(data))).toEqual(data)
  })

  it('avviser noe som ikke er et pakket spor', () => {
    expect(() => pakkUt(new Uint8Array([9, 1]))).toThrow()
    expect(() => pakkUt(new Uint8Array([1, 5, 2]))).toThrow()
  })
})

describe('pulsen', () => {
  const t = Date.parse('2026-06-01T10:00:00Z')
  const puls: Pulspunkt[] = [
    [t, 121],
    [t + 1000, 120],
    [t + 60_000, 171],
  ]

  it('pakkes for seg, og kommer likt tilbake', () => {
    expect(pakkUtPuls(pakkPuls(puls))).toEqual(puls)
    expect(pakkUtPuls(pakkPuls([]))).toEqual([])
    expect(() => pakkUtPuls(new Uint8Array([9, 1]))).toThrow()
  })

  it('legges på punktene som er nærmest i tid, ikke på dem langt unna', () => {
    const punkter = [0, 400, 900, 30_000, 58_000].map((ms) => ({ x: 0, y: 0, t: t + ms }))
    expect(medPuls(punkter, puls).map((p) => p.p)).toEqual([121, 121, 120, undefined, 171])
    expect(medPuls(punkter, undefined)).toEqual(punkter)
    // Punktet mellom to får den som det siste av dem har.
    expect(sporVed(medPuls(punkter, puls), t + 700, null).at(-1)).toMatchObject({ p: 120 })
  })

  it('står i GPX-en bare når den er bedt om', () => {
    const punkter: Sporpunkt[] = [
      [58.1, 8.7, t],
      [58.2, 8.7, t + 500],
    ]
    expect(sporSomGpx('Kari', punkter)).not.toContain('gpxtpx')
    const med = sporSomGpx('Kari', punkter, puls)
    expect(lesGpxPuls(med)).toEqual([[t, 121]])
    expect(lesGpx(med)).toEqual(punkter)
  })
})

describe('GPX', () => {
  it('leser fila den selv skriver, med alle desimalene', () => {
    const punkter: Sporpunkt[] = [
      [58.1234567, 8.7654321, Date.parse('2026-06-01T10:00:00Z')],
      [58.1234999, 8.7655, Date.parse('2026-06-01T10:00:01.500Z')],
    ]
    expect(lesGpx(sporSomGpx('Kari & «Ola»', punkter))).toEqual(punkter)
  })

  it('leser punkter med forstavelse og enkle anførselstegn', () => {
    const gpx = `<g:gpx xmlns:g="http://www.topografix.com/GPX/1/1"><g:trk><g:trkseg>
      <g:trkpt lon='8.5' lat='58.5'><g:ele>12</g:ele><g:time>2026-06-01T10:00:00Z</g:time></g:trkpt>
    </g:trkseg></g:trk></g:gpx>`
    expect(lesGpx(gpx)).toEqual([[58.5, 8.5, Date.parse('2026-06-01T10:00:00Z')]])
  })
})

describe('avspillingen', () => {
  const spor = [
    { x: 0, y: 0, t: 1000 },
    { x: 10, y: 0, t: 2000 },
    { x: 10, y: 10, t: 3000 },
  ]

  it('står der løperen var, og glir mellom punktene', () => {
    expect(sporVed(spor, 500, null)).toEqual([])
    expect(sporVed(spor, 1500, null)).toEqual([spor[0], { x: 5, y: 0, t: 1500 }])
    expect(sporVed(spor, 5000, null)).toEqual(spor)
  })

  it('viser bare halen bak løperen', () => {
    expect(sporVed(spor, 3000, 1000)).toEqual([spor[1], spor[2]])
  })

  it('korter halen jevnt inn, også mellom punktene', () => {
    expect(sporVed(spor, 2500, 1000)).toEqual([{ x: 5, y: 0, t: 1500 }, spor[1], { x: 10, y: 5, t: 2500 }])
    // Begge endene mellom de samme to punktene.
    expect(sporVed(spor, 1800, 500)).toEqual([{ x: 3, y: 0, t: 1300 }, { x: 8, y: 0, t: 1800 }])
  })

  it('lar ikke halen begynne i et hull i sporet', () => {
    const medHull = [
      { x: 0, y: 0, t: 0 },
      { x: 10, y: 0, t: 3_600_000 },
      { x: 20, y: 0, t: 3_601_000 },
    ]
    expect(sporVed(medHull, 3_601_000, 60_000)).toEqual([medHull[1], medHull[2]])
  })

  it('lar alle starte samtidig med felles start', () => {
    const a = { id: 'a', navn: 'A', farge: '#000', punkter: spor }
    const b = { id: 'b', navn: 'B', farge: '#000', punkter: spor.map((p) => ({ ...p, t: p.t + 60_000 })) }
    expect(tidslinje([a, b], false)).toEqual({ fra: 1000, til: 63_000 })
    expect(tidslinje([a, b], true)).toEqual({ fra: 0, til: 2000 })
    expect(sporetVed(b.punkter, 1000, { felles: true, hale: null }).at(-1)).toEqual({ x: 10, y: 0, t: 62_000 })
  })

  it('sorterer punktene på tid', () => {
    expect(iTidsrekkefølge([[1, 1, 3], [2, 2, 1], [3, 3, 2]])).toEqual([[2, 2, 1], [3, 3, 2], [1, 1, 3]])
  })
})

describe('bitene fra klokka', () => {
  it('leser det klokka koder, med hull og store hopp', () => {
    const punkter: Sporpunkt[] = [
      [58.123456, 8.654321, 1_780_000_000_000],
      [58.123499, 8.654301, 1_780_000_001_000],
      [58.1, 8.7, 1_780_000_900_000],
      [-33.868819, 151.209295, 1_780_000_901_000],
    ]
    expect(lesKlokkebit(kodKlokkebit(3, punkter))).toEqual({ n: 3, punkter })
  })

  it('leser pulsen klokka koder, og tar sporet uten når den er ødelagt', () => {
    const t = 1_780_000_000_000
    const punkter: Sporpunkt[] = [[58, 8, t], [58.000001, 8, t + 11_000]]
    const puls: Pulspunkt[] = [[t, 121], [t + 6000, 119], [t + 11_000, 140]]
    const bit = kodKlokkebit(1, punkter, puls)
    // Den samme fasiten som i klokke/source/LopssporTest.mc.
    expect(bit.h).toBe('AyHMDKqB')
    expect(lesKlokkebit(bit)).toEqual({ n: 1, punkter, puls })
    // En bit uten puls er som før.
    expect(kodKlokkebit(1, punkter)).not.toHaveProperty('h')
    // Klokka kaster en bit som avvises, så en puls som ikke kan leses, koster ikke sporet.
    for (const h of ['!', 'AyHM', 'y', 7, null]) {
      expect(lesKlokkebit({ ...bit, h })).toEqual({ n: 1, punkter })
    }
    // En feilmåling er ikke med, men de etter den står.
    const feil = kodKlokkebit(1, punkter, [[t, 0], [t + 6000, 119]])
    expect(lesKlokkebit(feil)?.puls).toEqual([[t + 6000, 119]])
  })

  it('avviser en bit som er avkuttet eller har ukjente tegn', () => {
    const bit = kodKlokkebit(0, [[1, 1, 1000], [1.000001, 1, 2000]]) as { d: string }
    expect(lesKlokkebit({ ...bit, d: bit.d.slice(0, -1) })).toBeNull()
    expect(lesKlokkebit({ ...bit, d: bit.d + 'g' })).toBeNull()
    expect(lesKlokkebit({ ...bit, d: '!' })).toBeNull()
    expect(lesKlokkebit({ ...bit, n: -1 })).toBeNull()
  })

  it('fletter på tid uten å ta et punkt to ganger', () => {
    expect(flett([[1, 1, 1], [3, 3, 3]], [[2, 2, 2], [3, 9, 3]])).toEqual([[1, 1, 1], [2, 2, 2], [3, 3, 3]])
    expect(flettPuls([[1, 120], [3, 122]], [[2, 121], [3, 99]])).toEqual([[1, 120], [2, 121], [3, 122]])
  })
})

describe('sporlista fra serveren', () => {
  const info = { id: 'a', navn: 'Kari', kilde: 'klokke', start: 0, slutt: 9, antall: 3, opprettet: 1 }
  // `Required`: et nytt felt i `Passeringer` må inn her, og dermed i leseren.
  const passeringer: Required<Passeringer> = {
    løype: '3',
    løypenavn: 'Intervall B',
    gafling: 'B',
    klasse: 'D21',
    koder: ['31', '50', '32', 'Mål'],
    tider: [1000, 61_000, 121_000, 301_000, null],
    drag: [[2, 211_000]],
    kilde: 'brikke',
    navn: 'Kari Nordmann',
  }
  const lest = (p: unknown) => lesLøpssporinfo({ ...info, passeringer: p })?.passeringer

  it('beholder alt serveren sier om passeringene, også dragene og at det er brikketider', () => {
    expect(lest(JSON.parse(JSON.stringify(passeringer)))).toEqual(passeringer)
    expect(lest({ ...passeringer, drag: [[2, null]] })?.drag).toEqual([[2, null]])
  })

  it('hopper over drag som ikke kan stemme', () => {
    // Starten, målet, utenfor løypa og rot.
    expect(lest({ ...passeringer, drag: [[0, 5], [4, 5], [9, 5], ['2', 5], 'x'] })).not.toHaveProperty('drag')
    expect(lest({ ...passeringer, drag: 'x', kilde: 'annet' })).not.toHaveProperty('kilde')
  })
})
