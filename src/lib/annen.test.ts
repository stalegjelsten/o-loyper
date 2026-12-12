import { describe, expect, it } from 'vitest'
import {
  KONTROLLTRINN,
  KRAV_VED_DELING,
  førUtført,
  gjortAv,
  kreverAnnen,
  sammePerson,
} from './annen'
import { STEG } from './status'
import type { ControlState, ControlStatus, Utført } from './types'

const KARI = 'Kari N.'
const OLA = 'Ola D.'

function status(
  state: ControlState,
  utført: Partial<Record<ControlState, Utført>> = {},
): ControlStatus {
  return { controlId: 'c1', state, utført }
}

function gjort(by: string, at = '2026-07-29T10:00:00.000Z'): Utført {
  return { by, at }
}

describe('kontrolltrinnene', () => {
  it('er merkekontroll og postkontroll, i stigens rekkefølge', () => {
    expect(KONTROLLTRINN).toEqual(['merke-kontrollert', 'kontrollert'])
  })

  it('krever begge når arrangementet deles', () => {
    expect(KRAV_VED_DELING).toEqual(KONTROLLTRINN)
  })
})

describe('gjortAv', () => {
  it('finner den som satte ut posten når kontrollen skal gjøres', () => {
    const s = status('utsatt', { utsatt: gjort(KARI) })
    expect(gjortAv('kontrollert', s)?.by).toBe(KARI)
  })

  it('finner den som merket når merkekontrollen skal gjøres', () => {
    const s = status('merket', { merket: gjort(OLA) })
    expect(gjortAv('merke-kontrollert', s)?.by).toBe(OLA)
  })

  it('svarer ingenting for trinn som ikke kontrollerer noe', () => {
    const s = status('utsatt', { utsatt: gjort(KARI) })
    for (const trinn of STEG.filter((t) => !KONTROLLTRINN.includes(t))) {
      expect(gjortAv(trinn, s)).toBeUndefined()
    }
  })

  it('svarer ingenting for en post fra før utført ble skrevet', () => {
    // Statusen kom fra en eldre utgave av appen, eller fra en telefon i laget
    // som ikke har oppdatert. Da skal appen tie, ikke gjette.
    expect(gjortAv('kontrollert', { controlId: 'c1', state: 'utsatt' })).toBe(
      undefined,
    )
  })
})

describe('kreverAnnen', () => {
  const krav: ControlState[] = ['kontrollert']

  it('stopper den som selv satte ut posten', () => {
    const s = status('utsatt', { utsatt: gjort(KARI) })
    expect(kreverAnnen('kontrollert', s, KARI, krav)?.by).toBe(KARI)
  })

  it('slipper en annen gjennom', () => {
    const s = status('utsatt', { utsatt: gjort(KARI) })
    expect(kreverAnnen('kontrollert', s, OLA, krav)).toBeNull()
  })

  it('slipper gjennom når arrangementet ikke krever det', () => {
    const s = status('utsatt', { utsatt: gjort(KARI) })
    expect(kreverAnnen('kontrollert', s, KARI, [])).toBeNull()
    expect(kreverAnnen('kontrollert', s, KARI, undefined)).toBeNull()
  })

  it('krever hvert trinn for seg', () => {
    const s = status('merket', { merket: gjort(KARI), utsatt: gjort(KARI) })
    // Bare postkontrollen er krevd; merkekontrollen går gjennom.
    expect(kreverAnnen('merke-kontrollert', s, KARI, krav)).toBeNull()
    expect(kreverAnnen('kontrollert', s, KARI, krav)?.by).toBe(KARI)
  })

  it('sier ingenting uten et navn å sammenlikne med', () => {
    const s = status('utsatt', { utsatt: gjort(KARI) })
    expect(kreverAnnen('kontrollert', s, undefined, krav)).toBeNull()
  })

  it('sier ingenting når utsettingen ikke er ført', () => {
    expect(kreverAnnen('kontrollert', status('utsatt'), KARI, krav)).toBeNull()
  })

  it('gir tidspunktet med, så påminnelsen kan si når det skjedde', () => {
    const s = status('utsatt', { utsatt: gjort(KARI, '2026-07-29T12:20:00Z') })
    expect(kreverAnnen('kontrollert', s, KARI, krav)?.at).toBe(
      '2026-07-29T12:20:00Z',
    )
  })
})

describe('sammePerson', () => {
  it('finner posten som er satt ut og kontrollert av samme person', () => {
    const s = status('kontrollert', {
      utsatt: gjort(KARI),
      kontrollert: gjort(KARI),
    })
    expect(sammePerson(s)).toEqual(['kontrollert'])
  })

  it('sier ingenting når to ulike gjorde det', () => {
    const s = status('kontrollert', {
      utsatt: gjort(KARI),
      kontrollert: gjort(OLA),
    })
    expect(sammePerson(s)).toEqual([])
  })

  it('finner begge kontrolltrinnene', () => {
    const s = status('kontrollert', {
      merket: gjort(KARI),
      'merke-kontrollert': gjort(KARI),
      utsatt: gjort(KARI),
      kontrollert: gjort(KARI),
    })
    expect(sammePerson(s)).toEqual(['merke-kontrollert', 'kontrollert'])
  })

  it('sier ingenting når kontrollen ikke er gjort ennå', () => {
    expect(sammePerson(status('utsatt', { utsatt: gjort(KARI) }))).toEqual([])
  })

  it('regnes ut uansett hva arrangementet krever', () => {
    // Fakta om posten, ikke en regel: kravet kan slås på i ettertid, og da
    // skal man kunne se hva man faktisk hadde.
    const s = status('kontrollert', {
      utsatt: gjort(KARI),
      kontrollert: gjort(KARI),
    })
    expect(sammePerson(s)).toHaveLength(1)
  })
})

describe('førUtført', () => {
  const alle = STEG

  it('fører den som krysser av på trinnet', () => {
    const ut = førUtført(undefined, 'utsatt', alle, KARI, 'NÅ')
    expect(ut?.utsatt).toEqual({ by: KARI, at: 'NÅ' })
  })

  it('fyller trinnene som passeres i ett hopp', () => {
    // Stigen lar den som gjorde både sjekk og merking si det med ett trykk, og
    // da har hen gjort begge deler.
    const ut = førUtført(undefined, 'merket', alle, KARI, 'NÅ')
    expect(Object.keys(ut ?? {})).toEqual(['sjekket', 'merket'])
    expect(ut?.sjekket?.by).toBe(KARI)
  })

  it('rører ikke det andre alt har gjort', () => {
    const fra = status('utsatt', { utsatt: gjort(KARI) })
    const ut = førUtført(fra, 'kontrollert', alle, OLA, 'NÅ')
    expect(ut?.utsatt?.by).toBe(KARI)
    expect(ut?.kontrollert?.by).toBe(OLA)
  })

  it('rydder bort trinnet som angres', () => {
    const fra = status('kontrollert', {
      utsatt: gjort(KARI),
      kontrollert: gjort(OLA),
    })
    const ut = førUtført(fra, 'utsatt', alle, OLA, 'NÅ')
    expect(ut?.kontrollert).toBeUndefined()
    expect(ut?.utsatt?.by).toBe(KARI)
  })

  it('lar den som angrer og går fram igjen bli ført på nytt', () => {
    const fra = status('kontrollert', {
      utsatt: gjort(KARI),
      kontrollert: gjort(KARI),
    })
    const angret = førUtført(fra, 'utsatt', alle, OLA, 'NÅ')
    const igjen = førUtført(
      { ...fra, state: 'utsatt', utført: angret },
      'kontrollert',
      alle,
      OLA,
      'SENERE',
    )
    expect(igjen?.kontrollert).toEqual({ by: OLA, at: 'SENERE' })
  })

  it('tømmer alt når posten settes tilbake til planlagt', () => {
    const fra = status('utsatt', { sjekket: gjort(KARI), utsatt: gjort(KARI) })
    expect(førUtført(fra, 'planlagt', alle, OLA, 'NÅ')).toBeUndefined()
  })

  it('lar problem stå utenfor', () => {
    // En post kan ha et problem uten at arbeidet som er gjort blir ugjort.
    const fra = status('utsatt', { utsatt: gjort(KARI) })
    expect(førUtført(fra, 'problem', alle, OLA, 'NÅ')).toBe(fra.utført)
  })

  it('fører ikke trinn arrangementet har slått av', () => {
    const steg: ControlState[] = ['planlagt', 'sjekket', 'utsatt']
    const ut = førUtført(undefined, 'utsatt', steg, KARI, 'NÅ')
    expect(Object.keys(ut ?? {})).toEqual(['sjekket', 'utsatt'])
    expect(ut?.merket).toBeUndefined()
  })

  it('beholder en oppføring på et trinn som siden er slått av', () => {
    // Trinnet ble krysset av mens arrangementet hadde det. At noen skrudde det
    // av i etterkant, gjør ikke arbeidet ugjort.
    const fra = status('utsatt', { merket: gjort(KARI), utsatt: gjort(KARI) })
    const steg: ControlState[] = ['planlagt', 'utsatt', 'kontrollert']
    const ut = førUtført(fra, 'kontrollert', steg, OLA, 'NÅ')
    expect(ut?.merket?.by).toBe(KARI)
  })

  it('kan ikke føre noe uten et navn', () => {
    expect(førUtført(undefined, 'utsatt', alle, undefined, 'NÅ')).toBeUndefined()
  })
})
