import { describe, expect, it } from 'vitest'
import { flettStatus, sammeStatus, stempleEndring } from './statusflett'
import type { ControlStatus } from './types'

/**
 * En enhet som fører noe: statusen den hadde, endringen, og klokkeslettet.
 * Samme vei som `updateStatus` i App.tsx og `putStatus` i lib/db.ts går.
 */
function fører(
  før: ControlStatus | undefined,
  endring: Partial<ControlStatus>,
  kl: string,
  by: string,
): ControlStatus {
  const etter: ControlStatus = {
    ...(før ?? { controlId: '31', state: 'planlagt' }),
    ...endring,
    controlId: '31',
    at: `2026-08-21T${kl}:00.000Z`,
    by,
  }
  return stempleEndring(før, etter)
}

const utsatt = (kl: string, by = 'Kari N.') =>
  ({
    state: 'utsatt',
    utført: { utsatt: { by, at: `2026-08-21T${kl}:00.000Z` } },
  }) satisfies Partial<ControlStatus>

describe('en utsetting uten dekning mot en senere tildeling', () => {
  // Kari setter ut post 31 kl. 10:00 uten dekning. Ståle sitter hjemme og
  // tildeler kontrollen av den kl. 10:05, fra en kopi der den ikke er satt ut.
  const kari = fører(undefined, utsatt('10:00'), '10:00', 'Kari N.')
  const ståle = fører(undefined, { tildelt: { kontrollert: 'Per O.' } }, '10:05', 'Ståle G.')

  it('beholder begge deler når utsettingen kommer sist til serveren', () => {
    const flettet = flettStatus(ståle, kari)
    expect(flettet.state).toBe('utsatt')
    expect(flettet.utført?.utsatt?.by).toBe('Kari N.')
    expect(flettet.tildelt).toEqual({ kontrollert: 'Per O.' })
  })

  it('beholder begge deler når tildelingen kommer sist', () => {
    const flettet = flettStatus(kari, ståle)
    expect(flettet.state).toBe('utsatt')
    expect(flettet.tildelt).toEqual({ kontrollert: 'Per O.' })
  })

  it('gir samme svar uansett rekkefølge, og siste endring er tildelingen', () => {
    const a = flettStatus(ståle, kari)
    const b = flettStatus(kari, ståle)
    expect(sammeStatus(a, b)).toBe(true)
    expect(a.at).toBe('2026-08-21T10:05:00.000Z')
    expect(a.by).toBe('Ståle G.')
  })

  it('står seg når Ståle hadde en eldre status på posten fra før', () => {
    const fra = fører(undefined, { enheter: 2 }, '08:00', 'Ståle G.')
    const tildelt = fører(fra, { tildelt: { kontrollert: 'Per O.' } }, '10:05', 'Ståle G.')
    const flettet = flettStatus(tildelt, kari)
    expect(flettet.state).toBe('utsatt')
    expect(flettet.enheter).toBe(2)
    expect(flettet.tildelt).toEqual({ kontrollert: 'Per O.' })
  })

  it('er stabil: å flette det samme inn en gang til endrer ingenting', () => {
    const flettet = flettStatus(ståle, kari)
    expect(flettStatus(flettet, kari)).toBe(flettet)
    expect(flettStatus(flettet, ståle)).toBe(flettet)
  })

  it('lar enheten som fikk flettingen tilbake, bygge videre på den', () => {
    // Kari henter den flettede statusen og kontrollerer posten selv.
    const flettet = flettStatus(ståle, kari)
    const videre = fører(flettet, { state: 'kontrollert' }, '11:00', 'Kari N.')
    const hosServeren = flettStatus(flettet, videre)
    expect(hosServeren.state).toBe('kontrollert')
    expect(hosServeren.tildelt).toEqual({ kontrollert: 'Per O.' })
  })
})

describe('felt for felt', () => {
  it('lar det nyeste av samme felt vinne', () => {
    const kari = fører(undefined, utsatt('10:00'), '10:00', 'Kari N.')
    const per = fører(undefined, { state: 'problem' }, '10:30', 'Per O.')
    expect(flettStatus(kari, per).state).toBe('problem')
    expect(flettStatus(per, kari).state).toBe('problem')
  })

  it('holder trinnet og hvem som tok posten dit sammen', () => {
    // En angret utsetting er nyere enn utsettingen: da skal ikke oppføringen
    // i `utført` bli hengende igjen fra den andre utgaven.
    const satt = fører(undefined, utsatt('10:00'), '10:00', 'Kari N.')
    const angret = fører(satt, { state: 'planlagt', utført: undefined }, '10:10', 'Kari N.')
    const flettet = flettStatus(satt, angret)
    expect(flettet.state).toBe('planlagt')
    expect(flettet.utført).toBeUndefined()
    expect(flettStatus(angret, satt).state).toBe('planlagt')
  })

  it('lar to som huker av hver sin oppgave beholde begge hakkene', () => {
    const hakk = (by: string, kl: string) => ({ by, at: `2026-08-21T${kl}:00.000Z` })
    const kari = fører(undefined, { avkrysset: { batteri: hakk('Kari N.', '10:00') } }, '10:00', 'Kari N.')
    const per = fører(undefined, { avkrysset: { kode: hakk('Per O.', '10:02') } }, '10:02', 'Per O.')
    expect(Object.keys(flettStatus(kari, per).avkrysset ?? {}).sort()).toEqual(['batteri', 'kode'])
  })

  it('lar to som tagger samme post beholde begge taggene', () => {
    const hakk = (by: string, kl: string) => ({ by, at: `2026-08-21T${kl}:00.000Z` })
    const kari = fører(undefined, { tagger: { Meldepost: hakk('Kari N.', '10:00') } }, '10:00', 'Kari N.')
    const per = fører(undefined, { tagger: { 'Hardt underlag': hakk('Per O.', '10:02') } }, '10:02', 'Per O.')
    expect(Object.keys(flettStatus(kari, per).tagger ?? {}).sort()).toEqual([
      'Hardt underlag',
      'Meldepost',
    ])
  })

  it('lar en fjernet tildeling stå seg mot den eldre tildelingen', () => {
    const tildelt = fører(undefined, { tildelt: { utsatt: 'Kari N.', kontrollert: 'Per O.' } }, '09:00', 'Ståle G.')
    const fjernet = fører(tildelt, { tildelt: { utsatt: 'Kari N.' } }, '09:30', 'Ståle G.')
    expect(flettStatus(tildelt, fjernet).tildelt).toEqual({ utsatt: 'Kari N.' })
    expect(flettStatus(fjernet, tildelt).tildelt).toEqual({ utsatt: 'Kari N.' })
  })

  it('tar ikke bort en tildeling fordi den andre aldri har hatt den', () => {
    // Kari fører senere enn tildelingen, men har aldri sett den. At den
    // mangler hos henne, er ikke en sletting.
    const tildelt = fører(undefined, { tildelt: { kontrollert: 'Per O.' } }, '09:00', 'Ståle G.')
    const kari = fører(undefined, utsatt('10:00'), '10:00', 'Kari N.')
    expect(flettStatus(tildelt, kari).tildelt).toEqual({ kontrollert: 'Per O.' })
    expect(flettStatus(kari, tildelt).tildelt).toEqual({ kontrollert: 'Per O.' })
  })

  it('fletter rettet kode og flyttet ring uavhengig av trinnet', () => {
    const kari = fører(undefined, { code: '45', adjusted: { x: 1, y: 2 } }, '10:00', 'Kari N.')
    const per = fører(undefined, utsatt('10:05', 'Per O.'), '10:05', 'Per O.')
    const flettet = flettStatus(kari, per)
    expect(flettet).toMatchObject({ code: '45', adjusted: { x: 1, y: 2 }, state: 'utsatt' })
  })

  it('lar den som retter noe hen har sett vinne, også med klokka bak', () => {
    // Per sin telefon står et døgn fram. Kari ser det han førte og retter det.
    const per = stempleEndring(undefined, {
      controlId: '31',
      state: 'problem',
      at: '2026-08-22T10:00:00.000Z',
      by: 'Per O.',
    })
    const kari = fører(per, { state: 'utsatt' }, '10:30', 'Kari N.')
    expect(flettStatus(per, kari).state).toBe('utsatt')
  })
})

describe('telefoner som ikke kjenner tidspunktene per felt', () => {
  const gammel = (kl: string, over: Partial<ControlStatus>): ControlStatus => ({
    controlId: '31',
    state: 'planlagt',
    at: `2026-08-21T${kl}:00.000Z`,
    ...over,
  })

  it('fletter to statuser uten tidspunkt per felt som før: nyeste vinner helt', () => {
    const a = gammel('10:00', { state: 'utsatt' })
    const b = gammel('12:00', { state: 'kontrollert' })
    expect(flettStatus(a, b)).toBe(b)
    expect(flettStatus(b, a)).toBe(b)
  })

  it('stoler ikke på tidspunkter som har vært innom en gammel app', () => {
    // Den gamle appen henter en stemplet status, endrer trinnet og sender
    // den videre med ny `at` — og med `endret` slik det sto.
    const stemplet = flettStatus(
      fører(undefined, { tildelt: { kontrollert: 'Per O.' } }, '10:05', 'Ståle G.'),
      fører(undefined, utsatt('10:00'), '10:00', 'Kari N.'),
    )
    const fraGammelApp: ControlStatus = {
      ...stemplet,
      state: 'kontrollert',
      at: '2026-08-21T11:00:00.000Z',
      by: 'Per O.',
    }
    expect(flettStatus(stemplet, fraGammelApp).state).toBe('kontrollert')
  })

  it('avviser en status uten tidspunkt når vi har en med', () => {
    const vår = gammel('10:00', { state: 'utsatt' })
    expect(flettStatus(vår, { controlId: '31', state: 'planlagt' })).toBe(vår)
  })
})

describe('stempling av en endring', () => {
  it('merker bare det som faktisk er endret', () => {
    const første = fører(undefined, utsatt('10:00'), '10:00', 'Kari N.')
    const andre = fører(første, { enheter: 2 }, '10:20', 'Kari N.')
    // Trinnet beholder tidspunktet fra da det ble satt.
    expect(andre.endret).toEqual({ state: '2026-08-21T10:00:00.000Z' })
    expect(andre.stemplet).toBe(andre.at)
  })

  it('regner en post uten status som planlagt, og aldri endret', () => {
    const tildelt = fører(undefined, { tildelt: { utsatt: 'Kari N.' } }, '09:00', 'Ståle G.')
    expect(tildelt.endret).toEqual({ state: '' })
  })
})
