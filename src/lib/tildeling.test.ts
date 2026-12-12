import { describe, expect, it } from 'vitest'
import {
  erMin,
  fordelingPerPerson,
  kjenteNavn,
  klarForMeg,
  medTildeling,
  mineTrinn,
  mittNesteTrinn,
  tildeltTil,
} from './tildeling'
import { STEG, aktiveSteg } from './status'
import type { Annotation } from './annotations'
import type { ControlState, ControlStatus } from './types'

const JENS = 'Jens H.'
const KARI = 'Kari N.'

function status(
  state: ControlState,
  tildelt: Partial<Record<ControlState, string>> = {},
): ControlStatus {
  return { controlId: 'c1', state, tildelt }
}

describe('tildeltTil', () => {
  it('svarer med den som har ansvaret for trinnet', () => {
    expect(tildeltTil(status('utsatt', { prøveløpt: JENS }), 'prøveløpt')).toBe(
      JENS,
    )
  })

  it('svarer ingenting når ingen har fått trinnet', () => {
    // Det vanlige: de fleste løp fordeler ingenting, og en post uten tildeling
    // er en post hvem som helst kan ta.
    expect(tildeltTil(status('utsatt'), 'prøveløpt')).toBeUndefined()
    expect(tildeltTil(undefined, 'prøveløpt')).toBeUndefined()
  })
})

describe('medTildeling', () => {
  it('gir et trinn til noen', () => {
    expect(medTildeling(undefined, 'prøveløpt', JENS)).toEqual({
      prøveløpt: JENS,
    })
  })

  it('lar de andre trinnene stå', () => {
    const fra = status('planlagt', { utsatt: KARI })
    expect(medTildeling(fra, 'prøveløpt', JENS)).toEqual({
      utsatt: KARI,
      prøveløpt: JENS,
    })
  })

  it('bytter ut den som hadde trinnet', () => {
    const fra = status('planlagt', { prøveløpt: KARI })
    expect(medTildeling(fra, 'prøveløpt', JENS)).toEqual({ prøveløpt: JENS })
  })

  it('frigir trinnet igjen', () => {
    const fra = status('planlagt', { utsatt: KARI, prøveløpt: JENS })
    expect(medTildeling(fra, 'prøveløpt', undefined)).toEqual({ utsatt: KARI })
  })

  it('lar ikke et tomt felt bli liggende', () => {
    // En status uten tildelinger skal ikke bære et tomt objekt rundt til
    // resten av laget.
    const fra = status('planlagt', { prøveløpt: JENS })
    expect(medTildeling(fra, 'prøveløpt', undefined)).toBeUndefined()
  })

  it('rører ikke statusen den fikk', () => {
    const fra = status('planlagt', { utsatt: KARI })
    medTildeling(fra, 'prøveløpt', JENS)
    expect(fra.tildelt).toEqual({ utsatt: KARI })
  })
})

describe('mineTrinn', () => {
  it('finner trinnet du er tildelt', () => {
    const s = status('utsatt', { prøveløpt: JENS })
    expect(mineTrinn(s, JENS, STEG)).toEqual(['prøveløpt'])
  })

  it('gir ingenting til en annen', () => {
    const s = status('utsatt', { prøveløpt: JENS })
    expect(mineTrinn(s, KARI, STEG)).toEqual([])
  })

  it('slutter å telle trinnet når det er gjort', () => {
    // Prøveløperen som har prøveløpt post 31, skal se sju igjen — ikke åtte.
    const s = status('prøveløpt', { prøveløpt: JENS })
    expect(mineTrinn(s, JENS, STEG)).toEqual([])
  })

  it('beholder tildelingen i dataene etter at trinnet er gjort', () => {
    // «Hvem hadde ansvaret» er et spørsmål som overlever at arbeidet er utført.
    const s = status('prøveløpt', { prøveløpt: JENS })
    expect(tildeltTil(s, 'prøveløpt')).toBe(JENS)
  })

  it('teller flere trinn på samme post', () => {
    const s = status('planlagt', { utsatt: JENS, innhentet: JENS })
    expect(mineTrinn(s, JENS, STEG)).toEqual(['utsatt', 'innhentet'])
  })

  it('følger arrangementets egen stige', () => {
    // Et trinn som er slått av kan ingen gjøre, og skal ikke stå igjen som noe
    // som venter på deg.
    const s = status('utsatt', { prøveløpt: JENS })
    const uten = aktiveSteg(['sjekket'])
    expect(mineTrinn(s, JENS, uten)).toEqual([])
  })

  it('lar alt gjenstå på en post med problem', () => {
    // En post som må ordnes er ikke ferdig med noe, og den som har den skal
    // fortsatt se den.
    const s = status('problem', { utsatt: JENS })
    expect(mineTrinn(s, JENS, STEG)).toEqual(['utsatt'])
  })

  it('gir ingenting uten et navn', () => {
    const s = status('utsatt', { prøveløpt: JENS })
    expect(mineTrinn(s, undefined, STEG)).toEqual([])
  })
})

describe('erMin', () => {
  it('er sann når noe venter på deg', () => {
    expect(erMin(status('utsatt', { prøveløpt: JENS }), JENS, STEG)).toBe(true)
  })

  it('er usann for en post ingen har fått', () => {
    expect(erMin(status('utsatt'), JENS, STEG)).toBe(false)
  })

  it('er usann når alt ditt er gjort', () => {
    expect(erMin(status('prøveløpt', { prøveløpt: JENS }), JENS, STEG)).toBe(
      false,
    )
  })
})

describe('mittNesteTrinn og klarForMeg', () => {
  it('tar det første av dine trinn i stigens rekkefølge', () => {
    const s = status('planlagt', { innhentet: JENS, utsatt: JENS })
    expect(mittNesteTrinn(s, JENS, STEG)).toBe('utsatt')
  })

  it('er klart når det er postens neste trinn', () => {
    const s = status('kontrollert', { prøveløpt: JENS })
    expect(klarForMeg(s, JENS, STEG)).toBe(true)
  })

  it('er ikke klart når noe annet må skje først', () => {
    // En prøveløper kan ikke prøveløpe en post ingen har satt ut. Uten skillet
    // ville «mine poster» sendt folk ut til poster ingen kan gjøre noe med.
    const s = status('planlagt', { prøveløpt: JENS })
    expect(klarForMeg(s, JENS, STEG)).toBe(false)
    expect(erMin(s, JENS, STEG)).toBe(true)
  })

  it('er ikke klart når ingenting er ditt', () => {
    expect(klarForMeg(status('utsatt'), JENS, STEG)).toBe(false)
  })
})

describe('kjenteNavn', () => {
  const lapp = (by: string): Annotation => ({
    id: 'a1',
    eventId: 'ev1',
    geometry: { kind: 'lapp', at: { x: 0, y: 0 } },
    text: 'Stubben er råtnet bort',
    at: '2026-07-01T10:00:00.000Z',
    by,
    status: 'åpen',
    replies: [],
  })

  it('samler dem som har gjort noe', () => {
    const navn = kjenteNavn({
      statuses: [
        { controlId: 'c1', state: 'utsatt', by: KARI },
        {
          controlId: 'c2',
          state: 'utsatt',
          utført: { utsatt: { by: JENS, at: 'NÅ' } },
        },
      ],
    })
    expect(navn).toEqual([JENS, KARI])
  })

  it('tar med dem som er tildelt noe, også før de har gjort det', () => {
    // En prøveløper som får postene sine før hen har åpnet appen, skal ikke
    // måtte tastes inn på nytt for hver post.
    const navn = kjenteNavn({
      statuses: [{ controlId: 'c1', state: 'utsatt', tildelt: { prøveløpt: JENS } }],
    })
    expect(navn).toEqual([JENS])
  })

  it('tar med dem som har skrevet en kommentar eller svart på en', () => {
    const navn = kjenteNavn({
      statuses: [],
      annotations: [
        { ...lapp(KARI), replies: [{ by: JENS, at: 'NÅ', text: 'Ordnet' }] },
      ],
    })
    expect(navn).toEqual([JENS, KARI])
  })

  it('har alltid deg selv med', () => {
    // Du har kanskje ikke gjort noe ennå, men du er utvilsomt en som kan få en
    // post.
    expect(kjenteNavn({ statuses: [], signatur: JENS })).toEqual([JENS])
  })

  it('nevner ingen to ganger', () => {
    const navn = kjenteNavn({
      statuses: [
        { controlId: 'c1', state: 'utsatt', by: JENS },
        { controlId: 'c2', state: 'utsatt', by: JENS },
      ],
      signatur: JENS,
    })
    expect(navn).toEqual([JENS])
  })

  it('sorterer norsk', () => {
    const navn = kjenteNavn({
      statuses: [
        { controlId: 'c1', state: 'utsatt', by: 'Åse T.' },
        { controlId: 'c2', state: 'utsatt', by: 'Bo K.' },
      ],
    })
    expect(navn).toEqual(['Bo K.', 'Åse T.'])
  })
})

describe('fordelingPerPerson', () => {
  const st = (
    controlId: string,
    state: ControlState,
    tildelt: Partial<Record<ControlState, string>>,
  ): ControlStatus => ({ controlId, state, tildelt })

  it('samler tildelingene per navn og trinn, med det som gjenstår', () => {
    const fordeling = fordelingPerPerson(
      [
        st('a', 'planlagt', { utsatt: KARI, prøveløpt: JENS }),
        st('b', 'utsatt', { utsatt: KARI }),
        st('c', 'planlagt', { utsatt: KARI }),
      ],
      STEG,
    )
    expect(fordeling.map((p) => p.navn)).toEqual([JENS, KARI])
    expect(fordeling[1].trinn).toEqual([{ trinn: 'utsatt', antall: 3, igjen: 2 }])
    expect(fordeling[1].poster).toEqual(['a', 'b', 'c'])
    expect(fordeling[0].trinn).toEqual([{ trinn: 'prøveløpt', antall: 1, igjen: 1 }])
  })

  it('teller ikke trinn arrangementet har slått av', () => {
    const fordeling = fordelingPerPerson(
      [st('a', 'planlagt', { merket: KARI })],
      STEG.filter((s) => s !== 'merket'),
    )
    expect(fordeling).toEqual([])
  })

  it('holder seg til postene som vises', () => {
    const fordeling = fordelingPerPerson(
      [st('a', 'planlagt', { utsatt: KARI }), st('b', 'planlagt', { utsatt: JENS })],
      STEG,
      new Set(['a']),
    )
    expect(fordeling.map((p) => p.navn)).toEqual([KARI])
  })
})
