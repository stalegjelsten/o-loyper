import { describe, expect, it } from 'vitest'
import {
  MAKS_ALDER_MS,
  Posisjonslager,
  SPOR_MAKS_MS,
  alderTekst,
  andres,
  dagensDato,
  delerIDag,
  tilMidnatt,
  erGyldigEnhet,
  lesKlokkespor,
  lesPosisjon,
  skalSende,
} from './posisjon'

describe('lesPosisjon', () => {
  it('tar imot en gyldig posisjon og vasker den', () => {
    expect(
      lesPosisjon({
        navn: '  Kari N. ',
        rolle: 'postutsetter',
        lat: 63.4,
        lon: 10.4,
        nøyaktighet: 7.6,
        ekstra: 'kastes',
      }),
    ).toEqual({
      navn: 'Kari N.',
      rolle: 'postutsetter',
      lat: 63.4,
      lon: 10.4,
      nøyaktighet: 8,
    })
  })

  it('dropper en ukjent rolle framfor å avvise posisjonen', () => {
    expect(lesPosisjon({ navn: 'K', rolle: 'sjef', lat: 1, lon: 1 })).toEqual({
      navn: 'K',
      lat: 1,
      lon: 1,
      nøyaktighet: 0,
    })
  })

  it('avviser det som ikke er en posisjon', () => {
    expect(lesPosisjon(null)).toBeNull()
    expect(lesPosisjon({ navn: '', lat: 1, lon: 1 })).toBeNull()
    expect(lesPosisjon({ navn: 'K', lat: 200, lon: 1 })).toBeNull()
    expect(lesPosisjon({ navn: 'K', lat: 1, lon: '1' })).toBeNull()
  })
})

describe('skalSende', () => {
  const her = { lat: 63.4, lon: 10.4 }
  it('sender første gang', () => {
    expect(skalSende(null, her, 0)).toBe(true)
  })
  it('sender ikke når du står stille', () => {
    expect(
      skalSende({ ...her, tid: 0 }, { lat: 63.40001, lon: 10.4 }, 10_000),
    ).toBe(false)
  })
  it('sender når du har gått et stykke', () => {
    expect(
      skalSende({ ...her, tid: 0 }, { lat: 63.4003, lon: 10.4 }, 10_000),
    ).toBe(true)
  })
  it('sender et livstegn i minuttet', () => {
    expect(skalSende({ ...her, tid: 0 }, her, 60_000)).toBe(true)
  })
})

describe('Posisjonslager', () => {
  const melding = { navn: 'Kari N.', lat: 1, lon: 2, nøyaktighet: 5 }

  it('holder én posisjon per enhet, med serverens tid', () => {
    const lager = new Posisjonslager()
    lager.sett('a', 'enhet-1', melding, 1000)
    lager.sett('a', 'enhet-1', { ...melding, lat: 3 }, 2000)
    expect(lager.hent('a', 2000)).toEqual([
      {
        ...melding,
        lat: 3,
        enhet: 'enhet-1',
        tid: new Date(2000).toISOString(),
      },
    ])
    expect(lager.hent('b', 2000)).toEqual([])
  })

  it('glemmer posisjoner som er for gamle', () => {
    const lager = new Posisjonslager()
    lager.sett('a', 'enhet-1', melding, 0)
    expect(lager.hent('a', MAKS_ALDER_MS)).toEqual([])
  })

  it('fjerner en enhet som slutter å dele', () => {
    const lager = new Posisjonslager()
    lager.sett('a', 'enhet-1', melding, 0)
    lager.fjern('a', 'enhet-1')
    expect(lager.hent('a', 0)).toEqual([])
  })
})

describe('visningen', () => {
  it('tar bort din egen og de gamle', () => {
    const p = (enhet: string, tid: number) => ({
      enhet,
      tid: new Date(tid).toISOString(),
      navn: enhet,
      lat: 0,
      lon: 0,
      nøyaktighet: 0,
    })
    const nå = MAKS_ALDER_MS + 1000
    expect(
      andres([p('meg', nå), p('du', nå), p('gammel', 0)], 'meg', nå).map(
        (x) => x.enhet,
      ),
    ).toEqual(['du'])
  })

  it('sier hvor gammel posisjonen er', () => {
    expect(alderTekst(new Date(0).toISOString(), 30_000)).toBe('nå')
    expect(alderTekst(new Date(0).toISOString(), 125_000)).toBe('2 min siden')
  })

  it('godtar uuid som enhet, ikke stier', () => {
    expect(erGyldigEnhet('3f2b9c1e-1111-4111-8111-111111111111')).toBe(true)
    expect(erGyldigEnhet('../../etc')).toBe(false)
  })
})

describe('delingen varer ut dagen', () => {
  const kveld = new Date(2026, 10, 18, 23, 59)
  const natt = new Date(2026, 10, 19, 0, 1)

  it('gjelder dagen den ble slått på', () => {
    expect(dagensDato(kveld)).toBe('2026-11-18')
    expect(delerIDag('2026-11-18', kveld)).toBe(true)
  })

  it('er av etter midnatt', () => {
    expect(delerIDag('2026-11-18', natt)).toBe(false)
  })

  it('regner true fra en eldre utgave som av', () => {
    expect(delerIDag(true, kveld)).toBe(false)
    expect(delerIDag(undefined, kveld)).toBe(false)
  })

  it('vet hvor lenge det er til midnatt', () => {
    expect(tilMidnatt(kveld)).toBe(60_000)
  })
})

describe('loggspor', () => {
  const melding = (lat: number, lon: number) => ({
    navn: 'Kari',
    lat,
    lon,
    nøyaktighet: 5,
  })

  it('samler punktene en enhet deler, og hopper over det som er støy', () => {
    const lager = new Posisjonslager()
    lager.sett('a', 'e1', melding(63.4, 10.4), 1000)
    // Et par meter unna: bare tiden flyttes.
    lager.sett('a', 'e1', melding(63.40001, 10.4), 2000)
    lager.sett('a', 'e1', melding(63.401, 10.4), 3000)
    const [spor] = lager.hentSpor('a', 3000)
    expect(spor.enhet).toBe('e1')
    expect(spor.punkter).toEqual([
      [63.4, 10.4, 2000],
      [63.401, 10.4, 3000],
    ])
  })

  it('beholder sporet når posisjonen fjernes, og glemmer gamle punkter', () => {
    const lager = new Posisjonslager()
    lager.sett('a', 'e1', melding(63.4, 10.4), 0)
    lager.sett('a', 'e1', melding(63.41, 10.4), SPOR_MAKS_MS / 2)
    lager.fjern('a', 'e1')
    expect(lager.hent('a', SPOR_MAKS_MS / 2)).toEqual([])
    expect(lager.hentSpor('a', SPOR_MAKS_MS + 1)[0].punkter).toHaveLength(1)
    expect(lager.hentSpor('a', SPOR_MAKS_MS * 2)).toEqual([])
  })

  it('sletter sporet til én enhet, og lar de andre stå', () => {
    const lager = new Posisjonslager()
    lager.sett('a', 'e1', melding(63.4, 10.4), 0)
    lager.sett('a', 'e2', melding(63.4, 10.4), 0)
    lager.fjernSpor('a', 'e1')
    expect(lager.hentSpor('a', 0).map((s) => s.enhet)).toEqual(['e2'])
    // Posisjonen er noe annet, og står til den fjernes for seg.
    expect(lager.hent('a', 0)).toHaveLength(2)
  })

  it('tar imot oppsamlede punkter, og hopper over dem som ikke er nyere', () => {
    const lager = new Posisjonslager()
    lager.leggTilSpor('a', 'k', { navn: 'Kari' }, [
      [63.4, 10.4, 1000],
      [63.401, 10.4, 2000],
    ])
    lager.leggTilSpor('a', 'k', { navn: 'Kari' }, [
      [63.401, 10.4, 2000],
      [63.402, 10.4, 3000],
    ])
    // Posisjonen nå, uten å bli et punkt til i sporet.
    lager.sett('a', 'k', melding(63.5, 10.4), 3000, false)
    expect(lager.hentSpor('a', 3000)[0].punkter.map((p) => p[2])).toEqual([
      1000, 2000, 3000,
    ])
    expect(lager.hent('a', 3000)).toHaveLength(1)
  })

  it('holder arrangementene fra hverandre', () => {
    const lager = new Posisjonslager()
    lager.sett('a', 'e1', melding(63.4, 10.4), 0)
    expect(lager.hentSpor('b', 0)).toEqual([])
  })
})

describe('lesKlokkespor', () => {
  it('regner sekundene om til tid, og sorterer eldste først', () => {
    expect(lesKlokkespor('5,63.40001,10.40002;12,63.4,10.4', 100_000)).toEqual([
      [63.4, 10.4, 88_000],
      [63.40001, 10.40002, 95_000],
    ])
  })

  it('hopper over punkter som ikke kan leses', () => {
    expect(lesKlokkespor('x;5,200,1;-1,1,1;3,1,1;', 10_000)).toEqual([[1, 1, 7_000]])
    expect(lesKlokkespor(null, 0)).toEqual([])
    expect(lesKlokkespor('', 0)).toEqual([])
  })
})
