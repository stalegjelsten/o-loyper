import { describe, expect, it } from 'vitest'
import {
  erKlarForOpprydding,
  filerÅRydde,
  type RyddbarRevisjon,
} from './opprydding'

const NÅ = new Date('2026-07-30T09:00:00.000Z')

const rev = (
  id: string,
  kind: RyddbarRevisjon['kind'],
  n: number,
  at = `2025-01-0${n}T10:00:00.000Z`,
): RyddbarRevisjon => ({ id, kind, n, at })

describe('erKlarForOpprydding', () => {
  it('rydder et løp som gikk for over et år siden', () => {
    expect(erKlarForOpprydding('2024-06-01', NÅ)).toBe(true)
  })

  it('tar med dagen det er presis ett år siden', () => {
    // «Minst 1 år» skal inkludere selve årsdagen, ikke først dagen etter.
    expect(erKlarForOpprydding('2025-07-30', NÅ)).toBe(true)
  })

  it('lar et løp som ikke er ett år gammelt være', () => {
    expect(erKlarForOpprydding('2025-07-31', NÅ)).toBe(false)
    expect(erKlarForOpprydding('2026-08-15', NÅ)).toBe(false)
  })

  it('lar filene stå når datoen ikke kan leses', () => {
    // Heller en fil for mye enn en sletting på feil grunnlag.
    for (const dato of ['', 'i fjor', '2025-13-01', '2025-7-3']) {
      expect(erKlarForOpprydding(dato, NÅ)).toBe(false)
    }
  })

  it('leser dato ut av et fullt tidsstempel også', () => {
    expect(erKlarForOpprydding('2024-06-01T12:00:00.000Z', NÅ)).toBe(true)
  })
})

describe('filerÅRydde', () => {
  const gammelt = { eventDate: '2024-06-01', courseRevId: 'l3', mapRevId: 'k2' }

  it('rører ingenting i et arrangement som ikke er gammelt nok', () => {
    const revisjoner = [rev('l1', 'løype', 1), rev('l2', 'løype', 2)]
    expect(
      filerÅRydde({ ...gammelt, eventDate: '2026-06-01' }, revisjoner, NÅ),
    ).toEqual([])
  })

  it('beholder nyeste løypefil og nyeste bakgrunnskart', () => {
    const revisjoner = [
      rev('l1', 'løype', 1),
      rev('l2', 'løype', 2),
      rev('l3', 'løype', 3),
      rev('k1', 'kart', 1),
      rev('k2', 'kart', 2),
    ]
    expect(filerÅRydde(gammelt, revisjoner, NÅ).sort()).toEqual([
      'k1',
      'l1',
      'l2',
    ])
  })

  it('beholder også versjonen som er i bruk, selv om den er eldre', () => {
    // Noen kan ha tatt et tidligere kart i bruk igjen. Slettes det, kan
    // arrangementet ikke åpnes i det hele tatt.
    const revisjoner = [
      rev('k1', 'kart', 1),
      rev('k2', 'kart', 2),
      rev('k3', 'kart', 3),
    ]
    expect(
      filerÅRydde({ eventDate: '2024-06-01', mapRevId: 'k1' }, revisjoner, NÅ),
    ).toEqual(['k2'])
  })

  it('teller versjonsnummeret, ikke tidspunktet', () => {
    // Klokka på enheten som lastet opp er ikke til å stole på; nummeret betyr
    // det samme for alle i laget.
    const revisjoner = [
      rev('l1', 'løype', 1, '2025-05-01T10:00:00.000Z'),
      rev('l2', 'løype', 2, '2020-01-01T10:00:00.000Z'),
    ]
    expect(filerÅRydde({ eventDate: '2024-06-01' }, revisjoner, NÅ)).toEqual([
      'l1',
    ])
  })

  it('skiller to med samme nummer på tidspunktet', () => {
    const revisjoner = [
      rev('a', 'kart', 1, '2025-01-01T10:00:00.000Z'),
      rev('b', 'kart', 1, '2025-02-01T10:00:00.000Z'),
    ]
    expect(filerÅRydde({ eventDate: '2024-06-01' }, revisjoner, NÅ)).toEqual([
      'a',
    ])
  })

  it('lar en art med bare én fil være i fred', () => {
    const revisjoner = [rev('l1', 'løype', 1), rev('k1', 'kart', 1)]
    expect(filerÅRydde({ eventDate: '2024-06-01' }, revisjoner, NÅ)).toEqual([])
  })

  it('tåler et arrangement uten filer i det hele tatt', () => {
    expect(filerÅRydde(gammelt, [], NÅ)).toEqual([])
  })
})
