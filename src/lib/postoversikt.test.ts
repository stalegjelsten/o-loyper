import { describe, expect, it } from 'vitest'
import { enheterPå, oppsummer, postoversikt, registersjekk } from './postoversikt'
import type { Annotation } from './annotations'
import type { ControlStatus, EventData } from './types'

const post = (id: string, code?: string, kind: 'normal' | 'start' = 'normal') => ({
  id,
  kind,
  code,
  x: 100,
  y: 200,
  descriptions: [{ box: 'D' as const, ref: '1.3' }],
})

function arrangement(over: Partial<EventData> = {}): EventData {
  return {
    title: 'Sommercup',
    mapFile: 'vestheiene.ocd',
    mapScale: 10000,
    controls: [post('c1', '31'), post('c2', '100'), post('c3', '32')],
    courses: [
      { id: 'k1', name: 'A-løypa', controlIds: ['c1', 'c2'], lengthM: 4200 },
      { id: 'k2', name: 'B-løypa', controlIds: ['c1', 'c3'], lengthM: 3100 },
    ],
    ...over,
  }
}

function statuser(rader: ControlStatus[]): Map<string, ControlStatus> {
  return new Map(rader.map((r) => [r.controlId, r]))
}

const lapp = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  eventId: 'ev1',
  geometry: { kind: 'lapp', at: { x: 0, y: 0 } },
  text: 'Stubben er råtnet bort',
  at: '2026-07-01T10:00:00.000Z',
  status: 'åpen',
  replies: [],
  ...over,
})

const bygg = (over: Partial<Parameters<typeof postoversikt>[0]> = {}) =>
  postoversikt({
    event: arrangement(),
    statuses: new Map(),
    annotations: [],
    ...over,
  })

describe('oversikten', () => {
  it('sorterer kodene som tall, ikke som ord', () => {
    // «31» skal komme før «100», og det gjør den ikke i en tekstsortering.
    expect(bygg().map((r) => r.kode)).toEqual(['31', '32', '100'])
  })

  it('setter poster uten egen kode til slutt', () => {
    // Start og mål har ingen kode å slå opp i — de får S1 og F1, se `kortKode`
    // i lib/control.ts — og lista er sortert for å slås opp i.
    const event = arrangement({
      controls: [post('s', undefined, 'start'), post('c1', '31')],
    })
    expect(bygg({ event }).map((r) => r.kode)).toEqual(['31', 'S1'])
  })

  it('sier hvilke løyper posten inngår i', () => {
    const rad = bygg().find((r) => r.kode === '31')!
    expect(rad.løyper).toEqual(['A-løypa', 'B-løypa'])
  })

  it('viser koden som gjelder nå, og hva løypefila sa', () => {
    // Koden i skogen er fasiten; løypefila sier hva som var planen.
    const rad = bygg({
      statuses: statuser([{ controlId: 'c1', state: 'utsatt', code: '77' }]),
    }).find((r) => r.controlId === 'c1')!

    expect(rad.kode).toBe('77')
    expect(rad.varKode).toBe('31')
  })

  it('merker koder som brukes av flere poster', () => {
    // To poster med samme kode er ikke en smakssak: løperen stempler den ene
    // og får den andre godkjent.
    const event = arrangement({
      controls: [post('c1', '31'), post('c2', '31'), post('c3', '32')],
    })
    const rader = bygg({ event })

    expect(rader.filter((r) => r.duplikat).map((r) => r.controlId)).toEqual([
      'c1',
      'c2',
    ])
    expect(oppsummer(rader).duplikater).toEqual(['31'])
  })

  it('oppdager duplikatet som oppstår av en kode endret i felt', () => {
    const rader = bygg({
      statuses: statuser([{ controlId: 'c3', state: 'utsatt', code: '31' }]),
    })
    expect(oppsummer(rader).duplikater).toEqual(['31'])
  })

  it('teller åpne kommentarer, men ikke notat og løste', () => {
    const rader = bygg({
      annotations: [
        lapp({ id: 'a1', controlId: 'c1' }),
        lapp({ id: 'a2', controlId: 'c1', status: 'løst' }),
        lapp({ id: 'a3', controlId: 'c1', type: 'notat', text: 'Hengt lavt' }),
      ],
    })
    const rad = rader.find((r) => r.controlId === 'c1')!

    expect(rad.åpne).toBe(1)
    expect(rad.notat).toEqual(['Hengt lavt'])
  })

  it('lar en post uten status stå som planlagt', () => {
    const rad = bygg()[0]
    expect(rad.state).toBe('planlagt')
    expect(rad.statusTekst).toBe('Planlagt')
  })

  it('tar med alle postene i arrangementet, også dem ingen løype bruker', () => {
    // Nettopp den posten er verdt å se: en kode som er i bruk i fila, men ikke
    // i noen løype, er som regel noe som er glemt.
    const event = arrangement({
      controls: [post('c1', '31'), post('ubrukt', '99')],
    })
    expect(bygg({ event }).map((r) => r.kode)).toContain('99')
  })
})

describe('stemplingsenheter', () => {
  it('regner én enhet når ingen har sagt noe annet', () => {
    expect(enheterPå(undefined)).toBe(1)
    expect(enheterPå({ controlId: 'c1', state: 'planlagt' })).toBe(1)
    expect(bygg()[0].enheter).toBe(1)
  })

  it('lar antallet overstyres, også til null', () => {
    expect(enheterPå({ controlId: 'c1', state: 'planlagt', enheter: 0 })).toBe(0)
    expect(enheterPå({ controlId: 'c1', state: 'planlagt', enheter: 3 })).toBe(3)
  })
})

describe('poster uten to par øyne', () => {
  const KARI = 'Kari N.'
  const OLA = 'Ola D.'

  const kontrollert = (
    id: string,
    satteUt: string,
    kontrollerte: string,
  ): ControlStatus => ({
    controlId: id,
    state: 'kontrollert',
    utført: {
      utsatt: { by: satteUt, at: '2026-08-14T14:20:00.000Z' },
      kontrollert: { by: kontrollerte, at: '2026-08-14T15:00:00.000Z' },
    },
  })

  it('merker raden der samme person både satte ut og kontrollerte', () => {
    const rader = bygg({ statuses: statuser([kontrollert('c1', KARI, KARI)]) })
    expect(rader.find((r) => r.kode === '31')?.sammePerson).toEqual([
      'kontrollert',
    ])
  })

  it('lar raden være når to ulike gjorde det', () => {
    const rader = bygg({ statuses: statuser([kontrollert('c1', KARI, OLA)]) })
    expect(rader.find((r) => r.kode === '31')?.sammePerson).toEqual([])
  })

  it('teller poster, ikke trinn', () => {
    // En post der samme person gjorde alt, er én slik post — ikke to.
    const rader = bygg({
      statuses: statuser([
        {
          controlId: 'c1',
          state: 'kontrollert',
          utført: {
            merket: { by: KARI, at: '2026-08-14T09:00:00.000Z' },
            'merke-kontrollert': { by: KARI, at: '2026-08-14T10:00:00.000Z' },
            utsatt: { by: KARI, at: '2026-08-14T14:20:00.000Z' },
            kontrollert: { by: KARI, at: '2026-08-14T15:00:00.000Z' },
          },
        },
        kontrollert('c2', KARI, OLA),
      ]),
    })

    expect(oppsummer(rader).sammePerson).toBe(1)
  })

  it('teller null når ingen poster er kontrollert ennå', () => {
    const rader = bygg({
      statuses: statuser([{ controlId: 'c1', state: 'utsatt' }]),
    })
    expect(oppsummer(rader).sammePerson).toBe(0)
  })
})

describe('oppsummeringen', () => {
  it('legger sammen det bilen skal ha med', () => {
    const rader = bygg({
      statuses: statuser([
        { controlId: 'c1', state: 'utsatt', enheter: 2, stativ: true },
        { controlId: 'c2', state: 'kontrollert' },
        { controlId: 'c3', state: 'problem', enheter: 0 },
      ]),
    })

    expect(oppsummer(rader)).toMatchObject({
      poster: 3,
      // 2 + 1 (standarden) + 0
      enheter: 3,
      stativ: 1,
      utsatt: 2,
    })
  })

  it('teller ikke en post med problem som satt ut', () => {
    const rader = bygg({
      statuses: statuser([{ controlId: 'c1', state: 'problem' }]),
    })
    expect(oppsummer(rader).utsatt).toBe(0)
  })
})

describe('postregisteret', () => {
  const register = {
    system: 'emitag' as const,
    units: [{ code: '31' }, { code: '32', avvik: 'Sprukket display' }, { code: '40' }],
  }
  const event = arrangement({
    controls: [post('s', undefined, 'start'), post('c1', '031'), post('c2', '100'), post('c3', '32')],
  })

  it('merker radene med avvik og koder utenfor registeret, men ikke start', () => {
    const rader = postoversikt({ event, statuses: new Map(), annotations: [], register })
    expect(rader.map((r) => [r.kode, r.register])).toEqual([
      ['031', undefined],
      ['32', 'avvik'],
      ['100', 'ukjent'],
      ['S1', undefined],
    ])
  })

  it('bruker koden fra felt, og foreslår de ledige', () => {
    // Enheten med avvik er byttet ut i skogen med en som er i orden.
    const sjekk = registersjekk(register, event.controls, statuser([{ controlId: 'c3', state: 'utsatt', code: '40' }]))
    expect(sjekk.avvik).toEqual([])
    expect(sjekk.ukjente).toEqual(['100'])
    expect(sjekk.ledige).toEqual([])
  })

  it('sier ingenting uten register', () => {
    expect(bygg().every((r) => r.register === undefined)).toBe(true)
  })
})
