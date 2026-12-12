import { describe, expect, it } from 'vitest'
import { lesTrinnoppsett, sammeTrinnoppsett } from './trinnoppsett'

describe('trinnoppsettet laget deler', () => {
  it('ordner trinnene som stigen, og tar alltid med de faste', () => {
    expect(
      lesTrinnoppsett({ steg: ['prøveløpt', 'kontrollert'], kontrollAvAnnen: ['kontrollert'] }),
    ).toEqual({
      steg: ['planlagt', 'utsatt', 'kontrollert', 'prøveløpt'],
      kontrollAvAnnen: ['kontrollert'],
      streng: false,
    })
  })

  it('lar ikke et trinn som er slått av, kreve noe av noen', () => {
    expect(
      lesTrinnoppsett({ steg: ['kontrollert'], kontrollAvAnnen: ['merke-kontrollert'] })!
        .kontrollAvAnnen,
    ).toEqual([])
  })

  it('tar vare på kravet om streng modus for alle', () => {
    expect(lesTrinnoppsett({ steg: [], streng: true })!.streng).toBe(true)
  })

  it('leser null som at ingen har sendt noe', () => {
    expect(lesTrinnoppsett(null)).toBeNull()
  })

  it('avviser ukjente trinn og feil form', () => {
    expect(() => lesTrinnoppsett({ steg: ['tidtaking'] })).toThrow(/Ukjent trinn/)
    expect(() => lesTrinnoppsett({ steg: 'utsatt' })).toThrow()
    expect(() => lesTrinnoppsett(['utsatt'])).toThrow()
    expect(() => lesTrinnoppsett({ steg: [], streng: 'ja' })).toThrow()
  })

  it('sammenlikner to oppsett', () => {
    const a = lesTrinnoppsett({ steg: ['kontrollert'] })
    expect(sammeTrinnoppsett(a, lesTrinnoppsett({ steg: ['kontrollert'] }))).toBe(true)
    expect(sammeTrinnoppsett(a, lesTrinnoppsett({ steg: ['kontrollert'], streng: true }))).toBe(false)
    expect(sammeTrinnoppsett(a, null)).toBe(false)
    expect(sammeTrinnoppsett(null, undefined)).toBe(true)
  })
})
