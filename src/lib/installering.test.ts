import { describe, expect, it } from 'vitest'
import { AVVIST_I_MS, erIos, installslag } from './installering'

const grunn = { somApp: false, berøring: true, ios: false, harHendelse: false, avvist: null, nå: 1e12 }

describe('installslag', () => {
  it('gir knappen når nettleseren kan installere', () => {
    expect(installslag({ ...grunn, harHendelse: true })).toBe('knapp')
  })

  it('gir veien gjennom Del-knappen på iPhone', () => {
    expect(installslag({ ...grunn, ios: true })).toBe('ios')
  })

  it('foreslår ingenting uten hendelse utenfor iOS', () => {
    expect(installslag(grunn)).toBeNull()
  })

  it('foreslår ingenting når appen alt er installert', () => {
    expect(installslag({ ...grunn, harHendelse: true, somApp: true })).toBeNull()
  })

  it('foreslår ingenting uten berøring (en datamaskin)', () => {
    expect(installslag({ ...grunn, harHendelse: true, berøring: false })).toBeNull()
  })

  it('holder seg borte en stund etter «Ikke nå», og kommer igjen etterpå', () => {
    const avvist = grunn.nå - 1000
    expect(installslag({ ...grunn, harHendelse: true, avvist })).toBeNull()
    expect(installslag({ ...grunn, harHendelse: true, avvist: grunn.nå - AVVIST_I_MS - 1 })).toBe('knapp')
  })
})

describe('erIos', () => {
  it('kjenner iPhone og iPad som sier at den er en Mac', () => {
    expect(erIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true)
    expect(erIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(erIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(erIos('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5)).toBe(false)
  })
})
