import { describe, expect, it } from 'vitest'
import { søkSymboler } from './symbolsok'

const refs = (box: Parameters<typeof søkSymboler>[0], q: string) =>
  søkSymboler(box, q).map((t) => t.ref)

describe('søkSymboler', () => {
  it('gir alle symbolene i kolonnen når søket er tomt', () => {
    expect(refs('D', '').length).toBeGreaterThan(40)
    expect(refs('D', '   ')).toEqual(refs('D', ''))
  })

  it('finner stupet både som «stup» og «skrent»', () => {
    expect(refs('D', 'stup')[0]).toBe('2.1')
    expect(refs('D', 'skrent')[0]).toBe('2.1')
    // Jordskrenten passer også, men etter stupet.
    expect(refs('D', 'skrent')).toContain('1.4')
  })

  it('sier hvilket annet navn som ga treffet', () => {
    expect(søkSymboler('D', 'skrent')[0]).toEqual({ ref: '2.1', via: 'skrent' })
    expect(søkSymboler('D', 'stup')[0]).toEqual({ ref: '2.1', via: undefined })
  })

  it('finner på begynnelsen av navnet uansett store bokstaver', () => {
    expect(refs('D', 'STEIN')[0]).toBe('2.4')
  })

  it('finner på koden, men ikke midt i en annen kode', () => {
    expect(refs('D', '2.1')).toEqual(['2.1', '2.10'])
    expect(refs('G', '2.1')).toEqual([])
  })

  it('søker bare i kolonnen den gjelder', () => {
    expect(refs('H', 'stup')).toEqual([])
    expect(refs('H', 'vann')).toEqual(['13.2'])
  })

  it('finner retningssymboler i kolonne G på ubestemt form', () => {
    expect(refs('G', 'side')[0]).toBe('12.1')
  })
})
