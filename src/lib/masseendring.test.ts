import { describe, expect, it } from 'vitest'
import {
  angre,
  angrepunkt,
  kommetLenger,
  kvittering,
  masseendring,
  type Endringsgrunnlag,
  type Masseendring,
  type Postendring,
} from './masseendring'
import { STEG } from './status'
import type { ControlStatus } from './types'

const NÅ = '2026-08-22T10:00:00.000Z'
const FØR = '2026-08-21T10:00:00.000Z'

function kart(rader: ControlStatus[]): Map<string, ControlStatus> {
  return new Map(rader.map((r) => [r.controlId, r]))
}

function grunnlag(statuses: Map<string, ControlStatus>): Endringsgrunnlag {
  return { statuses, steg: STEG, oppgaver: [], signatur: 'Kari N.', nå: NÅ }
}

/** Skriver endringene som App gjør: patchen lagt oppå statusen. */
function skriv(statuses: Map<string, ControlStatus>, endringer: Postendring[]) {
  const ut = new Map(statuses)
  for (const { controlId, patch } of endringer) {
    ut.set(controlId, { controlId, state: 'planlagt', ...ut.get(controlId), ...patch })
  }
  return ut
}

describe('masseendring', () => {
  it('setter statusen, med hvem som gjorde den', () => {
    const [e] = masseendring(['a'], { slag: 'status', state: 'utsatt' }, grunnlag(new Map()))
    expect(e.patch.state).toBe('utsatt')
    expect(e.patch.utført?.utsatt).toEqual({ by: 'Kari N.', at: NÅ })
  })

  it('lar poster som alt står slik, være', () => {
    // Tre av tolv er satt ut av Per. De skal ikke få Karis signatur av at hun
    // setter resten.
    const statuses = kart([{ controlId: 'a', state: 'utsatt', by: 'Per', stativ: true, enheter: 2 }])
    const g = grunnlag(statuses)
    const ider = (e: Masseendring) => masseendring(['a', 'b'], e, g).map((x) => x.controlId)
    expect(ider({ slag: 'status', state: 'utsatt' })).toEqual(['b'])
    expect(ider({ slag: 'stativ', på: true })).toEqual(['b'])
    expect(ider({ slag: 'enheter', antall: 2 })).toEqual(['b'])
    // Én enhet er det en post uten svar har.
    expect(ider({ slag: 'enheter', antall: 1 })).toEqual(['a'])
    expect(ider({ slag: 'tildel', trinn: 'kontrollert' })).toEqual([])
  })

  it('merker et gjøremål som ordnet bare der taggen står', () => {
    const statuses = kart([
      { controlId: 'a', state: 'planlagt', tagger: { 'Trenger bukk': { by: 'Per', at: FØR } } },
      { controlId: 'b', state: 'planlagt' },
    ])
    const ut = masseendring(['a', 'b'], { slag: 'ordnet', navn: 'trenger bukk', på: true }, grunnlag(statuses))
    expect(ut).toEqual([
      {
        controlId: 'a',
        patch: { tagger: { 'Trenger bukk': { by: 'Per', at: FØR, ordnet: { by: 'Kari N.', at: NÅ } } } },
      },
    ])
  })

  it('husker trinnet posten sto på da den fikk et problem', () => {
    const statuses = kart([{ controlId: 'a', state: 'kontrollert' }])
    const [e] = masseendring(['a'], { slag: 'status', state: 'problem' }, grunnlag(statuses))
    expect(e.patch.førProblem).toBe('kontrollert')
  })

  it('finner postene som ville blitt tatt tilbake', () => {
    const statuses = kart([
      { controlId: 'a', state: 'kontrollert' },
      { controlId: 'b', state: 'utsatt' },
      { controlId: 'c', state: 'problem' },
    ])
    expect(kommetLenger(['a', 'b', 'c', 'd'], 'utsatt', statuses)).toEqual(['a'])
    expect(kommetLenger(['a', 'b', 'c', 'd'], 'problem', statuses)).toEqual([])
  })

  it('sier hva som ble gjort, og hvor mange som var slik fra før', () => {
    expect(kvittering({ slag: 'status', state: 'utsatt' }, 5, 8)).toBe('Satt til «Satt ut»: 5 poster (3 uendret).')
    expect(kvittering({ slag: 'tagg', navn: 'Må bygges', på: true }, 1, 1)).toBe('Tagget «Må bygges»: 1 post.')
    expect(kvittering({ slag: 'stativ', på: true }, 0, 4)).toMatch(/^Ingen endring/)
  })
})

describe('å angre en masseendring', () => {
  const før = kart([
    {
      controlId: 'a',
      state: 'kontrollert',
      utført: { utsatt: { by: 'Per', at: FØR }, kontrollert: { by: 'Ola', at: FØR } },
      tagger: { Meldepost: { by: 'Per', at: FØR } },
    },
  ])

  /** Gjør endringen, lar laget gjøre sitt, og angrer. */
  function runde(endring: Masseendring, imellom: (s: Map<string, ControlStatus>) => Map<string, ControlStatus> = (s) => s) {
    const endringer = masseendring(['a', 'b'], endring, grunnlag(før))
    const punkt = angrepunkt(endringer, før)
    const etter = imellom(skriv(før, endringer))
    return skriv(etter, angre(punkt, etter))
  }

  it('setter trinnet og hvem som gjorde det, tilbake', () => {
    const ut = runde({ slag: 'status', state: 'utsatt' })
    expect(ut.get('a')?.state).toBe('kontrollert')
    expect(ut.get('a')?.utført?.kontrollert?.by).toBe('Ola')
    expect(ut.get('b')?.state).toBe('planlagt')
    expect(ut.get('b')?.utført).toBeUndefined()
  })

  it('tar av taggen igjen og lar de andre stå', () => {
    const ut = runde({ slag: 'tagg', navn: 'Må bygges', på: true })
    expect(Object.keys(ut.get('a')!.tagger!)).toEqual(['Meldepost'])
    expect(ut.get('b')?.tagger).toBeUndefined()
  })

  it('rører ikke det laget har gjort i mellomtida', () => {
    // Ola har satt ut post b videre, og tagget a, mens angreknappen sto framme.
    const videre = runde({ slag: 'status', state: 'utsatt' }, (s) =>
      new Map(s).set('b', { controlId: 'b', state: 'kontrollert', by: 'Ola' }),
    )
    expect(videre.get('b')?.state).toBe('kontrollert')
    expect(videre.get('a')?.state).toBe('kontrollert')

    const tagget = runde({ slag: 'tagg', navn: 'Må bygges', på: true }, (s) =>
      new Map(s).set('a', {
        ...s.get('a')!,
        tagger: { ...s.get('a')!.tagger, 'Hardt underlag': { by: 'Ola', at: NÅ } },
      }),
    )
    expect(Object.keys(tagget.get('a')!.tagger!).sort()).toEqual(['Hardt underlag', 'Meldepost'])
  })
})
