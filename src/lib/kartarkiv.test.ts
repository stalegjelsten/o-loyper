import { describe, expect, it } from 'vitest'
import {
  annenKlubb,
  egetKlubbnavn,
  erEgenKlubb,
  nesteUnderTrykk,
  omrissAreal,
  arkivfelt,
  manglerMåMed,
  kartslag,
  kanVæreUtsnittAv,
  lesArkivnorm,
  lesMålestokk,
  normFraFil,
  normnavn,
  lesOmriss,
  medEtternavn,
  omrissTvil,
  ryddFilnavn,
  type Omriss,
} from './kartarkiv'
import { omrissFraUtstrekning } from './kartarkivOmriss'
import { mmToSynth, type MapCrs } from './geo'

const KOLSÅS: Omriss = [
  [10.48, 59.91],
  [10.52, 59.91],
  [10.52, 59.93],
  [10.48, 59.93],
]

describe('omrisset i kartarkivet', () => {
  it('godtar et kart på et par kilometer', () => {
    expect(omrissTvil(KOLSÅS)).toBeNull()
  })

  it('tviler på et kart over hele landsdelen eller uten utstrekning', () => {
    expect(omrissTvil([[5, 58], [12, 58], [12, 63], [5, 63]])).toMatch(/km over/)
    expect(omrissTvil([[10.5, 59.9], [10.5, 59.9], [10.5, 59.9]])).toMatch(/uten utstrekning/)
  })

  it('leser bare punkter som finnes på jorda', () => {
    expect(lesOmriss(KOLSÅS)).toEqual(KOLSÅS)
    expect(lesOmriss([[10, 59], [11, 59]])).toBeNull()
    expect(lesOmriss([[10, 59], [11, 99], [11, 60]])).toBeNull()
    expect(lesOmriss('tull')).toBeNull()
  })

  it('regnes av georefereringen i kartfila', () => {
    // UTM 32 ved Kolsås, 1:10 000: 200 mm på papiret er 2 km i terrenget.
    const crs: MapCrs = { easting: 580000, northing: 6642000, scale: 10000, code: 25832 }
    const [v, s] = mmToSynth(-100, -100, crs)
    const [ø, n] = mmToSynth(100, 100, crs)
    const omriss = omrissFraUtstrekning([v, s, ø, n], crs)!
    expect(omriss).toHaveLength(4)
    expect(omrissTvil(omriss)).toBeNull()
    for (const [lon, lat] of omriss) {
      expect(lon).toBeGreaterThan(10.3)
      expect(lon).toBeLessThan(10.6)
      expect(lat).toBeGreaterThan(59.88)
      expect(lat).toBeLessThan(59.94)
    }
  })

  it('har ikke noe omriss uten koordinatsystem', () => {
    const crs: MapCrs = { easting: 0, northing: 0, scale: 10000, code: null }
    expect(omrissFraUtstrekning([0, 0, 0.01, 0.01], crs)).toBeNull()
  })
})

describe('filnavn i kartarkivet', () => {
  it('beholder etternavnet når det nye mangler et', () => {
    expect(medEtternavn('Kolsås sør', 'kolsas.ocd')).toBe('Kolsås sør.ocd')
    expect(medEtternavn('kolsas.omap', 'kolsas.ocd')).toBe('kolsas.omap')
  })

  it('tar bort mapper og tegn som ikke hører hjemme i et filnavn', () => {
    expect(ryddFilnavn('../../etc/passwd')).toBe('passwd')
    expect(ryddFilnavn('a:b?.ocd')).toBe('ab.ocd')
    expect(ryddFilnavn('')).toBe('kart.ocd')
  })
})

describe('kanVæreUtsnittAv', () => {
  const kart = [
    { id: 'a', utsnittAv: null },
    { id: 'b', utsnittAv: 'a' },
    { id: 'c', utsnittAv: 'b' },
  ]
  it('godtar et annet kart i arkivet', () => {
    expect(kanVæreUtsnittAv('c', 'a', kart)).toBe(true)
    expect(kanVæreUtsnittAv(null, 'c', kart)).toBe(true)
  })
  it('avviser kartet selv, et ukjent kart og en ring', () => {
    expect(kanVæreUtsnittAv('a', 'a', kart)).toBe(false)
    expect(kanVæreUtsnittAv('a', 'x', kart)).toBe(false)
    expect(kanVæreUtsnittAv('a', 'c', kart)).toBe(false)
  })
})

describe('normen til et kart i arkivet', () => {
  it('foreslår normen av målestokken og symbolnumrene', () => {
    expect(normFraFil(4000, false)).toBe('issprom2019')
    expect(normFraFil(5000, true)).toBe('issom2007')
    expect(normFraFil(15000, false)).toBe('isom2017')
    expect(normFraFil(10000, true)).toBe('isom2000')
    expect(normFraFil(7500, false)).toBe('isom2017')
    expect(normFraFil(6000, false)).toBeNull()
    expect(normFraFil(50000, false)).toBeNull()
    expect(normFraFil(null, false)).toBeNull()
  })

  it('finner slaget av normen, ellers av målestokken', () => {
    expect(kartslag({ norm: 'issom2007', målestokk: 15000 })).toBe('sprint')
    expect(kartslag({ norm: 'isskiom', målestokk: null })).toBe('annet')
    expect(kartslag({ norm: null, målestokk: 4000 })).toBe('sprint')
    expect(kartslag({ norm: null, målestokk: 10000 })).toBe('skog')
    expect(kartslag({ norm: null, målestokk: null })).toBe('annet')
  })

  it('leser bare normer og målestokker som finnes', () => {
    expect(lesArkivnorm('isom2017')).toBe('isom2017')
    expect(lesArkivnorm('isom1990')).toBeNull()
    expect(lesMålestokk('4000')).toBe(4000)
    expect(lesMålestokk(0)).toBeNull()
    expect(lesMålestokk('mye')).toBeNull()
  })

  it('skriver normen, eller teksten for en annen', () => {
    expect(normnavn({ norm: 'issprom2019', normAnnet: '' })).toBe('ISSprOM 2019-2')
    expect(normnavn({ norm: 'annet', normAnnet: 'Skolekart' })).toBe('Skolekart')
    expect(normnavn({ norm: 'annet', normAnnet: ' ' })).toBe('Annen norm')
    expect(normnavn({ norm: null, normAnnet: 'x' })).toBe('')
  })
})

describe('opplysningene om et kart i arkivet', () => {
  it('sier hva som må med og mangler', () => {
    const tomt = { navn: 'Kolsås', filnavn: 'kolsas.ocd', norm: null, kartinfo: null }
    expect(manglerMåMed(tomt)).toEqual(['Kartnorm', 'Karteier', 'Ekvidistanse', 'Utgitt år'])
    const fullt = {
      ...tomt,
      norm: 'isom2017' as const,
      kartinfo: { karteier: 'Bækkelagets SK', ekvidistanse: '5', utgitt: '2019' },
    }
    expect(manglerMåMed(fullt)).toEqual([])
    expect(arkivfelt(fullt).bør.filter((f) => !f.fylt).map((f) => f.navn)).toEqual([
      'Kartnavn',
      'Revidert år',
      'Hvem har laget kartet',
    ])
  })

  it('teller en linje om arbeidet bare med en person', () => {
    const med = (person?: string) =>
      arkivfelt({
        navn: 'K',
        filnavn: 'k.ocd',
        norm: null,
        kartinfo: { arbeid: [{ type: 'synfaring', år: '2019', person }] },
      }).bør[2]!.fylt
    expect(med()).toBe(false)
    expect(med('Kari Nordmann')).toBe(true)
  })
})

describe('overlappende kart i oversiktskartet', () => {
  it('et trykk velger det øverste, og nye trykk går ett lag ned og rundt', () => {
    expect(nesteUnderTrykk([], 'a')).toBeNull()
    expect(nesteUnderTrykk(['a', 'b', 'c'], null)).toBe('a')
    expect(nesteUnderTrykk(['a', 'b', 'c'], 'x')).toBe('a')
    expect(nesteUnderTrykk(['a', 'b', 'c'], 'a')).toBe('b')
    expect(nesteUnderTrykk(['a', 'b', 'c'], 'b')).toBe('c')
    expect(nesteUnderTrykk(['a', 'b', 'c'], 'c')).toBe('a')
  })

  it('et lite kart har mindre areal enn et stort', () => {
    const lite: [number, number][] = [[10, 60], [10.01, 60], [10.01, 60.01], [10, 60.01]]
    const stort: [number, number][] = [[10, 60], [10.1, 60], [10.1, 60.1], [10, 60.1]]
    expect(omrissAreal(lite)).toBeLessThan(omrissAreal(stort))
    expect(omrissAreal(stort) / omrissAreal(lite)).toBeCloseTo(100, 0)
  })
})

describe('annenKlubb', () => {
  it('gir karteieren bare for andre klubbers kart', () => {
    expect(annenKlubb({ annenEier: false, kartinfo: { karteier: 'Egen OK' } })).toBeNull()
    expect(annenKlubb({ annenEier: true, kartinfo: { karteier: ' IK Grane ' } })).toBe('IK Grane')
    expect(annenKlubb({ annenEier: true, kartinfo: null })).toBe('Annen klubb')
  })
})

describe('erEgenKlubb', () => {
  const profil = { navn: 'Heimby Orienteringsklubb', kortnavn: 'HOK' }
  it('kjenner igjen det fulle navnet, kortnavnet og «OK» for orienteringsklubb', () => {
    expect(erEgenKlubb('Heimby Orienteringsklubb', profil)).toBe(true)
    expect(erEgenKlubb(' heimby  ok ', profil)).toBe(true)
    expect(erEgenKlubb('HOK', profil)).toBe(true)
    expect(erEgenKlubb('IK Grane', profil)).toBe(false)
  })
  it('kan ikke si noe uten karteier eller profil', () => {
    expect(erEgenKlubb('', profil)).toBeNull()
    expect(erEgenKlubb('IK Grane', null)).toBeNull()
  })
  it('gir det fulle navnet, ellers kortnavnet', () => {
    expect(egetKlubbnavn(profil)).toBe('Heimby Orienteringsklubb')
    expect(egetKlubbnavn({ navn: null, kortnavn: 'HOK' })).toBe('HOK')
    expect(egetKlubbnavn(null)).toBeNull()
  })
})
