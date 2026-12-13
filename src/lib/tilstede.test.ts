import { describe, expect, it } from 'vitest'
import {
  HUSK_MS,
  INNE_MS,
  iVeienFor,
  iVeienTekst,
  lesTilstede,
  REDIGERER_MS,
  tilstedelinjer,
  Tilstedelager,
  type Tilstedemelding,
} from './tilstede'

const melding = (m: Partial<Tilstedemelding> = {}): Tilstedemelding => ({
  navn: 'Kari',
  område: 'løyper',
  inne: true,
  ulagretKart: 0,
  ulagretLøyper: false,
  usendt: 0,
  ...m,
})

describe('lesTilstede', () => {
  it('vasker det som kommer inn', () => {
    expect(
      lesTilstede({
        navn: '  Ola  ',
        område: 'tull',
        inne: 'ja',
        ulagretKart: -3,
        ulagretLøyper: 1,
        usendt: 2.4,
        endret: { i: 'annet', forMs: 5 },
      }),
    ).toEqual({ navn: 'Ola', inne: false, ulagretKart: 0, ulagretLøyper: false, usendt: 2 })
    expect(lesTilstede(null)).toBeNull()
    expect(lesTilstede({ inne: true })).toBeNull()
  })

  it('tar med området og grepet', () => {
    expect(lesTilstede(melding({ område: 'kart', endret: { i: 'kart', forMs: 10 } }))).toMatchObject({
      område: 'kart',
      endret: { i: 'kart', forMs: 10 },
    })
  })
})

describe('Tilstedelager', () => {
  it('gir de andre, ikke den som spør', () => {
    const lager = new Tilstedelager()
    lager.sett('a', 'enhet-1111', melding({ navn: 'Kari' }), 0)
    lager.sett('a', 'enhet-2222', melding({ navn: 'Ola' }), 0)
    lager.sett('b', 'enhet-3333', melding({ navn: 'Per' }), 0)
    expect(lager.hent('a', 1000, 'enhet-1111').map((t) => t.navn)).toEqual(['Ola'])
  })

  it('glemmer den som ikke har sendt på en stund', () => {
    const lager = new Tilstedelager()
    lager.sett('a', 'enhet-1111', melding(), 0)
    expect(lager.hent('a', INNE_MS - 1)).toHaveLength(1)
    expect(lager.hent('a', INNE_MS)).toHaveLength(0)
  })

  it('tar den som går uten noe ulagret, bort med en gang', () => {
    const lager = new Tilstedelager()
    lager.sett('a', 'enhet-1111', melding(), 0)
    lager.sett('a', 'enhet-1111', melding({ inne: false }), 10)
    expect(lager.hent('a', 20)).toHaveLength(0)
  })

  it('holder på den som gikk fra noe ulagret', () => {
    const lager = new Tilstedelager()
    lager.sett('a', 'enhet-1111', melding({ inne: false, ulagretLøyper: true, område: undefined }), 0)
    const [t] = lager.hent('a', INNE_MS * 10)
    expect(t).toMatchObject({ inne: false, ulagretLøyper: true })
    expect(t!.område).toBeUndefined()
    expect(lager.hent('a', HUSK_MS)).toHaveLength(0)
  })

  it('sier «redigerer» bare en stund etter grepet', () => {
    const lager = new Tilstedelager()
    lager.sett('a', 'enhet-1111', melding({ endret: { i: 'løyper', forMs: 1000 } }), 10_000)
    expect(lager.hent('a', 10_000)[0]!.redigerer).toBe('løyper')
    // Et livstegn uten grep beholder det forrige.
    lager.sett('a', 'enhet-1111', melding(), 20_000)
    expect(lager.hent('a', 20_000)[0]!.redigerer).toBe('løyper')
    lager.sett('a', 'enhet-1111', melding(), 9000 + REDIGERER_MS)
    expect(lager.hent('a', 9000 + REDIGERER_MS)[0]!.redigerer).toBeUndefined()
  })

  it('setter dem som er inne, først', () => {
    const lager = new Tilstedelager()
    lager.sett('a', 'enhet-1111', melding({ navn: 'Anne', inne: false, usendt: 2 }), 0)
    lager.sett('a', 'enhet-2222', melding({ navn: 'Ola' }), 0)
    expect(lager.hent('a', 10).map((t) => t.navn)).toEqual(['Ola', 'Anne'])
  })
})

describe('tekstene', () => {
  const lager = new Tilstedelager()
  lager.sett('a', 'enhet-1111', melding({ navn: 'Kari', ulagretKart: 3, endret: { i: 'kart', forMs: 0 } }), 0)
  lager.sett('a', 'enhet-2222', melding({ navn: 'Ola', område: 'felt', usendt: 1 }), 0)
  const andre = lager.hent('a', 0)

  it('beskriver hver', () => {
    expect(tilstedelinjer(andre[0]!)).toEqual(['Redigerer kartet nå', 'Har 3 ulagrede kartendringer'])
    expect(tilstedelinjer(andre[1]!)).toEqual(['I Poster', '1 endring ikke sendt'])
  })

  it('varsler bare i området det gjelder', () => {
    expect(iVeienFor(andre, 'kart').map((t) => t.navn)).toEqual(['Kari'])
    expect(iVeienFor(andre, 'løyper')).toEqual([])
    expect(iVeienFor(andre, 'felt')).toEqual([])
    expect(iVeienTekst(andre, 'kart')).toMatch(/^Kari endrer kartet nå\./)
    expect(iVeienTekst(andre, 'layout')).toBeNull()
  })
})
