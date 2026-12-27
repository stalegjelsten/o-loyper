import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { testveimotor } from '../test/veimotor'
import { LengdeOgStigning } from './LengdeOgStigning'
import type { Veivalgsmotor } from './veivalgHook'
import type { Løypeutkast } from '../lib/loypelegging'
import type { Strekkvei } from '../lib/veivalg'
import type { Løypestigning } from '../lib/veivalgsoppgaver'
import type { Control, Course, EventData } from '../lib/types'

afterEach(cleanup)

const post = (id: string, kind: Control['kind'], x: number, code?: string): Control => ({ id, kind, x, y: 0, descriptions: [], ...(code ? { code } : {}) })
const S = post('pp:1', 'start', 0)
const A = post('pp:2', 'normal', 100, '31')
const M = post('pp:3', 'finish', 200)

const grunnlag = 'nå'
const stigning: Løypestigning = {
  m: 43,
  strekk: [
    { fraId: S.id, tilId: A.id, langs: 'beste', lengdeM: 1000, opp: 30, ned: 2 },
    { fraId: A.id, tilId: M.id, langs: 'lovlig', lengdeM: 1000, opp: 13, ned: 40 },
  ],
  medVeivalg: 1,
  grunnlag,
}

function vis({ løype = {}, motor = {}, sprint = false, veivalg }: { løype?: Partial<Course>; motor?: Partial<Veivalgsmotor>; sprint?: boolean; veivalg?: EventData['veivalg'] } = {}) {
  const l: Course = { id: '1', name: 'A', controlIds: [S.id, A.id, M.id], lengthM: 2000, ...løype }
  const event = { title: 'T', mapFile: '', mapScale: 10000, controls: [S, A, M], courses: [l], ...(veivalg ? { veivalg } : {}) } as unknown as EventData
  const utkast = { event, sistePost: 3, sisteLøype: 1 } as Løypeutkast
  const gjør = vi.fn<(u: Løypeutkast) => void>()
  const m = testveimotor({
    strekk: [
      { fra: S, til: A, merket: false, status: 'fersk', grunnlag: 'k.1' },
      { fra: A, til: M, merket: false, status: 'fersk', grunnlag: 'k.2' },
    ],
    stigning: { siste: null, fersk: false, grunnlag, regner: false, feil: null, regn: vi.fn(async () => stigning) },
    ...motor,
  })
  const onVeivalg = vi.fn<() => void>()
  const onStrekk = vi.fn<(fraId: string, tilId: string) => void>()
  render(
    <LengdeOgStigning
      løype={l}
      utkast={utkast}
      gjør={gjør}
      motor={m}
      sprint={sprint}
      onVeivalg={onVeivalg}
      visVeivalg
      onVisVeivalg={() => undefined}
      visLovlig
      onVisLovlig={() => undefined}
      onStrekk={onStrekk}
    />,
  )
  return { gjør, motor: m, onVeivalg, onStrekk, løypa: () => gjør.mock.calls.at(-1)![0].event.courses[0]! }
}

describe('lengden', () => {
  it('en sprintløype fra før valget får et tilbud, og ingenting endres før det tas', async () => {
    const { gjør, løypa } = vis({ sprint: true })
    expect(gjør).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Mål langs korteste lovlige vei' }))
    expect(løypa().lengdemåling).toBe('lovlig')
  })

  it('i skogen er det ikke noe tilbud', () => {
    vis()
    expect(screen.queryByRole('button', { name: 'Mål langs korteste lovlige vei' })).toBeNull()
  })

  it('et nytt kart må løypeleggeren svare på', async () => {
    const strekk: Strekkvei[] = [{ fra: S, til: A, merket: false, status: 'kart', grunnlag: 'k.1' }]
    const { motor } = vis({ løype: { lengdemåling: 'lovlig' }, motor: { strekk, trengerSvar: true } })
    expect(screen.getByText(/Kartet er byttet/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Mål på nytt' }))
    expect(motor.regnPåNytt).toHaveBeenCalled()
  })

  it('sier hvilke strekk som ikke har noen lovlig vei', () => {
    const strekk: Strekkvei[] = [
      { fra: S, til: A, merket: false, status: 'fersk', grunnlag: 'k.1', vei: { punkter: [], grunnlag: 'k.1', ingen: true } },
    ]
    vis({ løype: { lengdemåling: 'lovlig' }, motor: { strekk } })
    expect(screen.getByText(/Fant ingen lovlig vei Start–31/)).toBeTruthy()
  })

  it('viser hva lengden er satt sammen av, og veien i kartet', async () => {
    // Start–31 går 100 + 100 + 100 mm utenom noe; 31–mål er rett fram. I 1:10 000.
    const { onStrekk } = vis({
      løype: { lengdemåling: 'lovlig', lengthM: 4000 },
      veivalg: [
        { fromId: S.id, toId: A.id, lovlig: { punkter: [{ x: 0, y: 100 }, { x: 100, y: 100 }], grunnlag: 'k.1' } },
        { fromId: A.id, toId: M.id, lovlig: { punkter: [], grunnlag: 'k.2' } },
      ],
    })
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Vis korteste vei i kartet' }).checked).toBe(true)
    await userEvent.click(screen.getByText('Per strekk: luftlinje 2000 m, korteste vei 4000 m'))
    const rader = screen.getAllByRole('row').map((r) => [...r.children].map((c) => c.textContent))
    expect(rader).toEqual([
      ['Strekk', 'Luftlinje', 'Korteste vei', 'Omvei'],
      ['Start–31', '1000 m', '3000 m', '+200 %'],
      ['31–Mål', '1000 m', '1000 m', 'rett fram'],
      ['Til sammen', '2000 m', '4000 m', '+100 %'],
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Start–31' }))
    expect(onStrekk).toHaveBeenCalledWith(S.id, A.id)
  })

  it('langs strekene er det ingen vei å vise', () => {
    vis()
    expect(screen.queryByText(/korteste vei/i)).toBeNull()
  })

  it('et kart som er et bilde, kan ikke velges', () => {
    vis({ sprint: true, motor: { hvorforIkke: 'Kartet er et bilde.' } })
    expect(screen.getByText('Kartet er et bilde.')).toBeTruthy()
    expect(screen.getByRole<HTMLOptionElement>('option', { name: 'Korteste lovlige vei' }).disabled).toBe(true)
  })
})

describe('stigningen', () => {
  it('regnes ut når brukeren ber om det, og rundes til nærmeste 5', async () => {
    const { løypa } = vis()
    await userEvent.click(screen.getByRole('button', { name: 'Regn ut' }))
    expect(løypa()).toMatchObject({ climbM: 45, regnetStigning: { m: 43, grunnlag } })
  })

  it('et tall som er skrevet, står til brukeren velger det regnede', async () => {
    const { gjør, løypa } = vis({
      løype: { climbM: 60 },
      motor: { stigning: { siste: stigning, fersk: true, grunnlag, regner: false, feil: null, regn: vi.fn(async () => stigning) } },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Regn på nytt' }))
    expect(gjør).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Bruk 45 m' }))
    expect(løypa().climbM).toBe(45)
  })

  it('sier hvor mange strekk som mangler veivalg, og viser prosenten', async () => {
    const { onVeivalg } = vis({
      løype: { climbM: 45, regnetStigning: { m: 43, grunnlag } },
      motor: { stigning: { siste: stigning, fersk: true, grunnlag, regner: false, feil: null, regn: vi.fn(async () => stigning) } },
    })
    expect(screen.getByText('2,3 %')).toBeTruthy()
    expect(screen.getByText(/1 av 2 strekk har ikke et tegnet veivalg/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Tegn veivalgene' }))
    expect(onVeivalg).toHaveBeenCalled()
  })

  it('sier fra når løypa er endret siden, og hvorfor det ikke gikk', () => {
    vis({
      løype: { climbM: 45, regnetStigning: { m: 43, grunnlag: 'før' } },
      motor: { stigning: { siste: null, fersk: false, grunnlag, regner: false, feil: 'Kartet er ikke georeferert.', regn: vi.fn(async () => null) } },
    })
    expect(screen.getByText(/er endret siden stigningen ble regnet/)).toBeTruthy()
    expect(screen.getByText('Kartet er ikke georeferert.')).toBeTruthy()
  })
})
