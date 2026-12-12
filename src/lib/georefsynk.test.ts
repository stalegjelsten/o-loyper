import { describe, expect, it } from 'vitest'
import { lesDeltGeoref, velgGeorefsynk, type DeltGeoref } from './georefsynk'
import type { Georef } from './types'

const projeksjon: Georef = {
  kind: 'projeksjon',
  epsg: 32632,
  easting: 435512,
  northing: 6450577,
  scale: 10000,
  grivation: 0.93,
}

const T1 = '2026-12-05T15:00:00.000Z'
const T2 = '2026-12-05T16:00:00.000Z'
const NÅ = '2026-12-05T17:00:00.000Z'
const fjern = (at: string): DeltGeoref => ({ georef: projeksjon, at })

describe('velgGeorefsynk', () => {
  it('sender en endring som er nyere enn serverens', () => {
    expect(velgGeorefsynk({ endret: T2, usendt: true }, true, fjern(T1), NÅ)).toEqual({
      t: 'send',
      at: T2,
    })
    expect(velgGeorefsynk({ endret: T2, usendt: true }, true, null, NÅ)).toEqual({
      t: 'send',
      at: T2,
    })
  })

  it('tar serverens når den er nyere enn en usendt endring her', () => {
    expect(velgGeorefsynk({ endret: T1, usendt: true }, true, fjern(T2), NÅ)).toEqual({
      t: 'hent',
      delt: fjern(T2),
    })
  })

  it('henter en nyere fra serveren', () => {
    expect(velgGeorefsynk({ endret: T1, usendt: false }, true, fjern(T2), NÅ).t).toBe('hent')
    // Enheten har aldri hatt noen egen: serverens gjelder.
    expect(velgGeorefsynk(undefined, false, fjern(T1), NÅ).t).toBe('hent')
  })

  it('gjør ingenting når begge har den samme', () => {
    expect(velgGeorefsynk({ endret: T1, usendt: false }, true, fjern(T1), NÅ).t).toBe('ingenting')
    expect(velgGeorefsynk(undefined, false, null, NÅ).t).toBe('ingenting')
  })

  it('sender en georeferering fra før delingen bare når serveren ikke har noen', () => {
    expect(velgGeorefsynk(undefined, true, null, NÅ)).toEqual({ t: 'send', at: NÅ })
    expect(velgGeorefsynk(undefined, true, fjern(T1), NÅ).t).toBe('hent')
  })
})

describe('lesDeltGeoref', () => {
  it('godtar en projeksjon med justering, og en nullstilling', () => {
    const justert = {
      ...projeksjon,
      easting: 435527,
      justering: {
        ankre: [{ x: 1, y: 2, lat: 58.18, lon: 7.91 }],
        basis: projeksjon,
        avvikM: 0,
      },
    }
    expect(lesDeltGeoref({ georef: justert, at: T1 })).toEqual({ georef: justert, at: T1 })
    expect(lesDeltGeoref({ georef: null, at: T1 })).toEqual({ georef: null, at: T1 })
  })

  it('avviser det som ikke henger sammen', () => {
    expect(lesDeltGeoref(null)).toBeNull()
    expect(lesDeltGeoref({ georef: projeksjon })).toBeNull()
    expect(lesDeltGeoref({ georef: { ...projeksjon, epsg: 'utm' }, at: T1 })).toBeNull()
    expect(lesDeltGeoref({ georef: { kind: 'kalibrering', points: [], a: 1, b: 0, tx: 0, ty: 0 }, at: T1 })).toBeNull()
    expect(
      lesDeltGeoref({ georef: { ...projeksjon, justering: { ankre: [], basis: { kind: 'x' } } }, at: T1 }),
    ).toBeNull()
  })
})
