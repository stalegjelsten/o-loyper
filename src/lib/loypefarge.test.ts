import { describe, expect, it } from 'vitest'
import { LØYPEFARGER, løypecmyk, løypefargenavn, rensLøypefarge } from './loypefarge'
import { FARGE_LILLA, tegnLøype } from './trykk/loypeTegner'
import { Tegneliste, type Farge } from './trykk/tegneliste'
import type { EventData } from './types'

describe('fargen på løypetrykket', () => {
  it('tar imot CMYK i andeler, og avviser resten', () => {
    expect(løypecmyk('0.5,1,0,0')).toEqual([0.5, 1, 0, 0])
    for (const gal of [undefined, '', 'purple', '1,2,0,0', '0,0,0', '0,0,0,', '0,0,0,0.1']) expect(løypecmyk(gal)).toBeNull()
    for (const f of LØYPEFARGER) expect(rensLøypefarge(f.farge)).toBe(f.farge)
    expect(løypefargenavn('0,0.5,1,0')).toBe('CMYK 0/50/100/0')
  })

  it('går foran kartets egen lilla', () => {
    const event = { controls: [], courses: [], objekter: [], symboler: [] } as unknown as EventData
    const tegn = (løypefarge?: string) => {
      const farger: Farge[] = [{ nummer: 1, navn: 'Purple', cmyk: [0.2, 0.9, 0, 0], orden: 0 }]
      tegnLøype(new Tegneliste(), farger, {
        event,
        løype: null,
        paatrykk: { kartmålestokk: 15000, utskriftsmålestokk: 10000, modus: 'forstørret' },
        ...(løypefarge ? { løypefarge } : {}),
      })
      return farger.find((f) => f.nummer === FARGE_LILLA)!.cmyk
    }
    expect(tegn()).toEqual([0.2, 0.9, 0, 0])
    expect(tegn('0,1,0,0')).toEqual([0, 1, 0, 0])
  })
})
