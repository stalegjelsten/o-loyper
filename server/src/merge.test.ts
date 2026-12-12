import { describe, expect, it } from 'vitest'
import type { Annotation } from '../../src/lib/annotations.ts'
import type { Oppgave } from '../../src/lib/oppgaver.ts'
import type { ControlStatus } from '../../src/lib/types.ts'
import {
  flettAnnotasjon,
  flettOppgave,
  flettStatus,
  flettSvar,
  skalErstatte,
} from './merge.ts'
import { stempleEndring } from '../../src/lib/statusflett.ts'

const status = (at: string, state: ControlStatus['state']): ControlStatus => ({
  controlId: '31',
  state,
  at,
})

describe('nyeste endring vinner', () => {
  it('tar imot en nyere endring', () => {
    expect(skalErstatte({ at: '2026-07-01T10:00:00Z' }, { at: '2026-07-01T12:00:00Z' })).toBe(true)
  })

  it('avviser en eldre endring', () => {
    // Kjernen i modellen: en telefon som endelig får dekning skal ikke kunne
    // trekke tilbake noe en annen har gjort i mellomtiden.
    expect(skalErstatte({ at: '2026-07-01T12:00:00Z' }, { at: '2026-07-01T06:00:00Z' })).toBe(false)
  })

  it('beholder det vi har ved likt tidspunkt', () => {
    const t = '2026-07-01T10:00:00Z'
    expect(skalErstatte({ at: t }, { at: t })).toBe(false)
  })

  it('tar imot alt når vi ikke har noe fra før', () => {
    expect(skalErstatte(undefined, { at: '2026-07-01T10:00:00Z' })).toBe(true)
  })

  it('avviser en endring uten tidspunkt når vi har en med', () => {
    // Uten tidspunkt kan vi ikke vise at den er nyere, og da skal den ikke inn.
    expect(skalErstatte({ at: '2026-07-01T10:00:00Z' }, {})).toBe(false)
  })

  it('lar en endring uten tidspunkt vinne over en annen uten', () => {
    expect(skalErstatte({}, { at: '2026-07-01T10:00:00Z' })).toBe(true)
  })
})

describe('fletting av status', () => {
  it('gir den nyeste tilbake', () => {
    const gammel = status('2026-07-01T10:00:00Z', 'utsatt')
    const ny = status('2026-07-01T12:00:00Z', 'kontrollert')
    expect(flettStatus(gammel, ny).state).toBe('kontrollert')
    expect(flettStatus(ny, gammel).state).toBe('kontrollert')
  })

  it('lar ikke en senere tildeling slette en utsetting gjort uten dekning', () => {
    // Kari setter ut kl. 10:00 uten dekning. Ståle tildeler kontrollen 10:05,
    // fra en kopi der posten ikke er satt ut, og når serveren først.
    const kari = stempleEndring(undefined, {
      controlId: '31',
      state: 'utsatt',
      utført: { utsatt: { by: 'Kari N.', at: '2026-07-01T10:00:00.000Z' } },
      at: '2026-07-01T10:00:00.000Z',
      by: 'Kari N.',
    })
    const ståle = stempleEndring(undefined, {
      controlId: '31',
      state: 'planlagt',
      tildelt: { kontrollert: 'Per O.' },
      at: '2026-07-01T10:05:00.000Z',
      by: 'Ståle G.',
    })

    for (const flettet of [flettStatus(ståle, kari), flettStatus(kari, ståle)]) {
      expect(flettet.state).toBe('utsatt')
      expect(flettet.utført?.utsatt?.by).toBe('Kari N.')
      expect(flettet.tildelt).toEqual({ kontrollert: 'Per O.' })
    }
  })
})

const kommentar = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  eventId: 'ev1',
  geometry: { kind: 'lapp', at: { x: 10, y: 20 } },
  text: 'For tett her',
  at: '2026-07-01T10:00:00.000Z',
  status: 'åpen',
  replies: [],
  ...over,
})

describe('fletting av kommentarer', () => {
  it('tar teksten fra den nyeste utgaven', () => {
    const flettet = flettAnnotasjon(
      kommentar({ text: 'gammel', at: '2026-07-01T10:00:00.000Z' }),
      kommentar({ text: 'ny', at: '2026-07-01T12:00:00.000Z' }),
    )
    expect(flettet.text).toBe('ny')
    expect(flettet.at).toBe('2026-07-01T12:00:00.000Z')
  })

  it('lar en eldre utgave ikke overskrive teksten', () => {
    const flettet = flettAnnotasjon(
      kommentar({ text: 'gjeldende', at: '2026-07-01T12:00:00.000Z' }),
      kommentar({ text: 'utdatert', at: '2026-07-01T06:00:00.000Z' }),
    )
    expect(flettet.text).toBe('gjeldende')
    // Tidspunktet skal fortsatt være det nyeste av de to.
    expect(flettet.at).toBe('2026-07-01T12:00:00.000Z')
  })

  it('beholder svar fra begge sider', () => {
    // To personer kan ha svart uavhengig mens begge var uten dekning. Med ren
    // nyeste-vinner ville det ene svaret forsvunnet.
    const a = kommentar({
      replies: [{ text: 'Enig', by: 'Ståle G.', at: '2026-07-01T11:00:00.000Z' }],
    })
    const b = kommentar({
      at: '2026-07-01T12:00:00.000Z',
      replies: [{ text: 'Flyttet den', by: 'Kari B.', at: '2026-07-01T11:30:00.000Z' }],
    })

    const flettet = flettAnnotasjon(a, b)
    expect(flettet.replies.map((r) => r.text)).toEqual(['Enig', 'Flyttet den'])
  })

  it('sorterer svarene kronologisk', () => {
    const a = kommentar({ replies: [{ text: 'sist', at: '2026-07-02T00:00:00.000Z' }] })
    const b = kommentar({ replies: [{ text: 'først', at: '2026-07-01T00:00:00.000Z' }] })
    expect(flettAnnotasjon(a, b).replies.map((r) => r.text)).toEqual([
      'først',
      'sist',
    ])
  })

  it('teller ikke samme svar to ganger', () => {
    // Køen sendes på nytt når nettet faller ut midt i — bedre dobbelt enn tapt,
    // men da må serveren kjenne igjen det den har sett før.
    const svar = { text: 'Enig', by: 'Ståle G.', at: '2026-07-01T11:00:00.000Z' }
    const flettet = flettAnnotasjon(
      kommentar({ replies: [svar] }),
      kommentar({ replies: [svar] }),
    )
    expect(flettet.replies).toHaveLength(1)
  })

  it('lar en sletting stå seg mot en senere redigering', () => {
    // Ellers ville et svar kunnet vekke opp en slettet kommentar, og sletting
    // vært ubrukelig.
    const slettet = kommentar({
      deletedAt: '2026-07-01T10:00:00.000Z',
      at: '2026-07-01T10:00:00.000Z',
    })
    const redigert = kommentar({ text: 'endret', at: '2026-07-01T14:00:00.000Z' })

    expect(flettAnnotasjon(slettet, redigert).deletedAt).toBe(
      '2026-07-01T10:00:00.000Z',
    )
    expect(flettAnnotasjon(redigert, slettet).deletedAt).toBe(
      '2026-07-01T10:00:00.000Z',
    )
  })

  it('lar id og arrangement aldri komme fra motparten', () => {
    const flettet = flettAnnotasjon(
      kommentar({ id: 'riktig', eventId: 'ev1' }),
      kommentar({
        id: 'feil',
        eventId: 'ev2',
        at: '2026-07-01T20:00:00.000Z',
      }),
    )
    expect(flettet.id).toBe('riktig')
    expect(flettet.eventId).toBe('ev1')
  })

  it('tar imot en ukjent kommentar som den er', () => {
    const ny = kommentar()
    expect(flettAnnotasjon(undefined, ny)).toEqual(ny)
  })
})

describe('fletting av svar', () => {
  it('skiller svar med samme tekst fra ulike personer', () => {
    const flettet = flettSvar(
      [{ text: 'Enig', by: 'Ståle G.', at: '2026-07-01T11:00:00.000Z' }],
      [{ text: 'Enig', by: 'Kari B.', at: '2026-07-01T11:00:00.000Z' }],
    )
    expect(flettet).toHaveLength(2)
  })

  it('tåler tomme lister', () => {
    expect(flettSvar([], [])).toEqual([])
  })
})

describe('fletting av oppgaver', () => {
  const oppgave = (over: Partial<Oppgave> = {}): Oppgave => ({
    id: 'o1',
    eventId: 'ev1',
    trinn: 'kontrollert',
    tekst: 'Les av batterinivået',
    n: 0,
    at: '2026-08-22T10:00:00.000Z',
    ...over,
  })

  it('tar teksten fra den nyeste utgaven', () => {
    const flettet = flettOppgave(
      oppgave({ tekst: 'gammel' }),
      oppgave({ tekst: 'ny', at: '2026-08-22T12:00:00.000Z' }),
    )
    expect(flettet.tekst).toBe('ny')
    expect(flettet.at).toBe('2026-08-22T12:00:00.000Z')
  })

  it('lar en eldre utgave ikke overskrive teksten', () => {
    const flettet = flettOppgave(
      oppgave({ tekst: 'gjeldende', at: '2026-08-22T12:00:00.000Z' }),
      oppgave({ tekst: 'utdatert', at: '2026-08-22T06:00:00.000Z' }),
    )
    expect(flettet.tekst).toBe('gjeldende')
    expect(flettet.at).toBe('2026-08-22T12:00:00.000Z')
  })

  it('lar en fjerning stå seg mot en senere endring', () => {
    // Uten dette ville en oppgave laget droppet dukket opp igjen fra en telefon
    // som hadde vært offline — og da må alle huke den av på hver post om igjen.
    const flettet = flettOppgave(
      oppgave({ deletedAt: '2026-08-22T11:00:00.000Z' }),
      oppgave({ tekst: 'skrevet om', at: '2026-08-22T13:00:00.000Z' }),
    )
    expect(flettet.deletedAt).toBe('2026-08-22T11:00:00.000Z')
  })

  it('sprer en fjerning som kom inn etterpå', () => {
    const flettet = flettOppgave(
      oppgave(),
      oppgave({
        deletedAt: '2026-08-22T13:00:00.000Z',
        at: '2026-08-22T13:00:00.000Z',
      }),
    )
    expect(flettet.deletedAt).toBe('2026-08-22T13:00:00.000Z')
  })

  it('tar den nye rett inn når vi ikke har den fra før', () => {
    expect(flettOppgave(undefined, oppgave()).tekst).toBe('Les av batterinivået')
  })

  it('lar ikke identiteten komme fra en fletting', () => {
    const flettet = flettOppgave(
      oppgave(),
      oppgave({ id: 'noe-annet', eventId: 'ev2', at: '2026-08-22T14:00:00.000Z' }),
    )
    expect(flettet.id).toBe('o1')
    expect(flettet.eventId).toBe('ev1')
  })
})

describe('fletting av vedlegg', () => {
  const bilde = (id: string) => ({ id, art: 'bilde' as const, type: 'image/jpeg', at: '2026-07-01T11:00:00.000Z' })

  it('beholder bilder lagt ved fra begge sider, også når den andre er eldre', () => {
    const flettet = flettAnnotasjon(
      kommentar({ at: '2026-07-01T12:00:00.000Z', vedlegg: [bilde('a')] }),
      kommentar({ at: '2026-07-01T10:00:00.000Z', vedlegg: [bilde('b')] }),
    )
    expect(flettet.vedlegg?.map((v) => v.id).sort()).toEqual(['a', 'b'])
  })

  it('legger ikke til en tom liste på kommentarer uten vedlegg', () => {
    expect('vedlegg' in flettAnnotasjon(kommentar(), kommentar())).toBe(false)
  })
})
