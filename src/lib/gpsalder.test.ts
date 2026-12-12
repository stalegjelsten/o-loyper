import { describe, expect, it } from 'vitest'
import { GPS_MAKS_ALDER_MS, erFersk, ferskI, gpsFeiltekst } from './gpsalder'

describe('alderen på GPS-posisjonen', () => {
  const mottatt = 1_000_000

  it('regner en posisjon som fersk i 30 sekunder', () => {
    expect(GPS_MAKS_ALDER_MS).toBe(30_000)
    expect(erFersk(mottatt, mottatt)).toBe(true)
    expect(erFersk(mottatt, mottatt + 30_000)).toBe(true)
    expect(erFersk(mottatt, mottatt + 30_001)).toBe(false)
  })

  it('regner ingen posisjon som gammel', () => {
    expect(erFersk(0, 5)).toBe(false)
  })

  it('sier hvor lenge posisjonen holder, og aldri mindre enn null', () => {
    expect(ferskI(mottatt, mottatt + 10_000)).toBe(20_000)
    expect(ferskI(mottatt, mottatt + 90_000)).toBe(0)
  })
})

describe('feil fra posisjonstjenesten', () => {
  it('oversetter kodene framfor å vise nettleserens engelske tekst', () => {
    expect(gpsFeiltekst({ code: 1, message: 'User denied Geolocation' })).toContain('ikke lov')
    expect(gpsFeiltekst({ code: 2, message: 'Position unavailable' })).toContain('ikke tilgjengelig')
    expect(gpsFeiltekst({ code: 3, message: 'Timeout expired' })).toContain('i tide')
  })

  it('faller tilbake på meldingen for en kode den ikke kjenner', () => {
    expect(gpsFeiltekst({ code: 9, message: 'Noe annet' })).toBe('Noe annet')
  })
})
