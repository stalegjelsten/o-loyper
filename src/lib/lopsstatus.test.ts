import { describe, expect, it } from 'vitest'
import { løpsstatus, statuslinje } from './lopsstatus'
import { STEG } from './status'
import type { ControlState } from './types'

const st = (controlId: string, state: ControlState, førProblem?: ControlState) => ({
  controlId,
  state,
  ...(førProblem ? { førProblem } : {}),
})

const UTEN_INNHENTING = STEG.filter((s) => s !== 'innhentet')

describe('løpsstatus', () => {
  it('teller satt ut, ute, hentet inn og problem', () => {
    const s = løpsstatus(
      [
        st('a', 'utsatt'),
        st('b', 'prøveløpt'),
        st('c', 'innhentet'),
        st('d', 'problem', 'utsatt'),
        st('e', 'problem', 'merket'),
        st('f', 'merket'),
      ],
      10,
      STEG,
    )
    expect(s).toEqual({
      total: 10,
      utsatt: 3,
      ute: 3,
      innhentet: 1,
      problem: 2,
      medInnhenting: true,
    })
  })

  it('holder tallene innenfor postene løpet har', () => {
    const s = løpsstatus([st('a', 'utsatt'), st('b', 'utsatt'), st('c', 'utsatt')], 2, STEG)
    expect(s?.utsatt).toBe(2)
    expect(s?.ute).toBe(2)
  })

  it('teller bare postene i løypefila når id-ene er gitt', () => {
    // Statuser under id-ene fra før `pp:` ligger igjen ved siden av de nye.
    const s = løpsstatus(
      [st('pp:1', 'innhentet'), st('pp:2', 'innhentet'), st('2', 'utsatt'), st('3', 'merket')],
      ['pp:1', 'pp:2'],
      STEG,
    )
    expect(s).toMatchObject({ total: 2, utsatt: 2, ute: 0, innhentet: 2 })
    expect(statuslinje(s!, '2026-07-28', '2026-12-13')?.tekst).toBe('Alt hentet inn')
  })

  it('gir ingenting for et løp uten poster', () => {
    expect(løpsstatus([], 0, STEG)).toBeNull()
  })
})

describe('statuslinje', () => {
  const iDag = '2026-12-13'

  it('viser utsettingen før løpet', () => {
    const s = løpsstatus([st('a', 'utsatt'), st('b', 'kontrollert')], 8, STEG)!
    expect(statuslinje(s, '2026-12-20', iDag)).toEqual({
      tekst: '2 av 8 satt ut',
      tone: 'nøytral',
      andel: 0.25,
    })
  })

  it('advarer når løpet er i morgen og ikke alt er satt ut', () => {
    const s = løpsstatus([st('a', 'utsatt')], 8, STEG)!
    expect(statuslinje(s, '2026-12-14', iDag)?.tone).toBe('advarsel')
  })

  it('sier at alt er satt ut', () => {
    const s = løpsstatus([st('a', 'utsatt'), st('b', 'utsatt')], 2, STEG)!
    expect(statuslinje(s, '2026-12-13', iDag)).toEqual({ tekst: 'Alle 2 satt ut', tone: 'ok' })
  })

  it('viser poster som står ute etter løpet', () => {
    const s = løpsstatus([st('a', 'utsatt'), st('b', 'innhentet')], 2, STEG)!
    expect(statuslinje(s, '2026-12-10', iDag)).toEqual({ tekst: '1 post står ute', tone: 'fare' })
  })

  it('viser det som står ute når innhentingen er i gang på løpsdagen', () => {
    const s = løpsstatus([st('a', 'utsatt'), st('b', 'innhentet'), st('c', 'utsatt')], 3, STEG)!
    expect(statuslinje(s, iDag, iDag)).toEqual({ tekst: '2 poster står ute', tone: 'advarsel' })
  })

  it('sier at alt er hentet inn', () => {
    const s = løpsstatus([st('a', 'innhentet'), st('b', 'innhentet')], 2, STEG)!
    expect(statuslinje(s, '2026-12-01', iDag)).toEqual({ tekst: 'Alt hentet inn', tone: 'ok' })
  })

  it('sier ingenting om et tidligere løp uten «Hentet inn»', () => {
    const s = løpsstatus([st('a', 'utsatt')], 2, UTEN_INNHENTING)!
    expect(statuslinje(s, '2026-12-01', iDag)).toBeNull()
  })

  it('sier ingenting om et tidligere løp der ingenting ble satt ut', () => {
    const s = løpsstatus([], 5, STEG)!
    expect(statuslinje(s, '2026-12-01', iDag)).toBeNull()
  })

  it('tar med poster med problem', () => {
    const s = løpsstatus([st('a', 'utsatt'), st('b', 'problem', 'merket')], 4, STEG)!
    expect(statuslinje(s, '2027-01-10', iDag)?.problem).toBe('1 med problem')
  })

  it('regner et løp uten dato som kommende', () => {
    const s = løpsstatus([], 3, STEG)!
    expect(statuslinje(s, '', iDag)).toMatchObject({
      tekst: 'Ingen poster satt ut ennå',
      tone: 'nøytral',
    })
  })
})
