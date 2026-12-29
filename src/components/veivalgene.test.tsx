// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flyttPost, settAvvist, settValg, startUtkast, type Løypeutkast } from '../lib/loypelegging'
import { legNøkkel } from '../lib/legs'
import type { Strekkoppgave } from '../lib/veivalg.worker'
import type { Veivalgsarbeider } from '../lib/veivalgArbeider'
import type { Control, EventData, Punkt, Veialternativ } from '../lib/types'
import type { Veivalgskart } from './veivalgHook'
import { useVeivalgene } from './veivalgene'

afterEach(cleanup)

const post = (id: string, x: number, y: number, kind: Control['kind'] = 'normal'): Control =>
  ({ id, kind, code: id, x, y, descriptions: [] }) as unknown as Control
const START: EventData = {
  title: 'T',
  mapScale: 4000,
  controls: [post('s', 0, 0, 'start'), post('31', 40, 0), post('32', 40, 40)],
  courses: [{ id: '1', name: 'A', controlIds: ['s', '31', '32'], lengthM: 0 }],
} as unknown as EventData

/** En arbeider som finner veien rett innom punktene, og foreslår én vei på hver side. */
function falskArbeider() {
  const veier = vi.fn(async (oppgaver: Strekkoppgave[], _h: unknown, _m: number, påVei: (id: string, vei: { punkter: Punkt[]; mm: number } | null) => void) => {
    for (const o of oppgaver) påVei(o.id, o.via!.some((p) => p.x > 90) ? null : { punkter: o.via!, mm: 1 })
  })
  const forslag = vi.fn(async (o: Strekkoppgave) =>
    [6, -8].map((h) => {
      const via = [{ x: (o.fra.punkt.x + o.til.punkt.x) / 2 + h, y: (o.fra.punkt.y + o.til.punkt.y) / 2 - h }]
      return { via, punkter: via, mm: 1 }
    }),
  )
  const stigning = vi.fn(async ({ rekker }: { rekker: number[][] }) => rekker.map(() => [{ opp: 7, ned: 2 }]))
  return { veier, forslag, stigning } as unknown as Veivalgsarbeider & { veier: typeof veier; forslag: typeof forslag; stigning: typeof stigning }
}

const KART: Veivalgskart = { merke: 'k1', hvorforIkke: null, projeksjon: { epsg: 25832, affin: [1, 0, 0, 1, 0, 0] } }
const PAR = [['s', '31'], ['31', '32']] as const
const FOKUS = new Set([legNøkkel('s', '31')])

function oppsett(start: Løypeutkast = startUtkast(START), felt: { kart?: Veivalgskart; foreslår?: boolean } = {}) {
  const arbeider = falskArbeider()
  const byttUt = vi.fn()
  const { result } = renderHook(() => {
    const [utkast, setUtkast] = useState(start)
    const [drar, setDrar] = useState(false)
    const veivalg = useVeivalgene({
      event: utkast.event,
      løype: utkast.event.courses[0]!,
      par: PAR,
      fokus: FOKUS,
      kart: felt.kart ?? KART,
      hentArbeider: () => arbeider,
      på: true,
      foreslår: felt.foreslår ?? true,
      drar,
      dras: null,
      auto: true,
      byttUt: (f) => {
        byttUt()
        setUtkast(f)
      },
    })
    return { veivalg, utkast, setUtkast, setDrar }
  })
  return { result, arbeider, byttUt }
}

describe('useVeivalgene', () => {
  it('foreslår på alle strekkene, med lengde og stigning, uten å røre løypa', async () => {
    const { result, arbeider, byttUt } = oppsett()
    await waitFor(() => expect(result.current.veivalg.igjen).toBe(0))
    await waitFor(() => expect(result.current.veivalg.strekk[1]!.valg[1]!.stigning).toEqual({ opp: 7, ned: 2 }))
    const [første] = result.current.veivalg.strekk
    expect(første!.valg.map((v) => v.bokstav)).toEqual(['A', 'B'])
    expect(første!.valg[0]!.lengdeM).toBeCloseTo(4 * (Math.hypot(26, 6) + Math.hypot(14, 6)))
    expect(første!.foreslått).toBe(true)
    expect(arbeider.forslag).toHaveBeenCalledTimes(2)
    expect(byttUt).not.toHaveBeenCalled()
    expect(result.current.utkast.event.veivalg).toBeUndefined()
  })

  it('mens en post dras, regnes de samme veiene om; nye forslag kommer først når den slippes', async () => {
    const { result, arbeider } = oppsett()
    await waitFor(() => expect(result.current.veivalg.igjen).toBe(0))
    const før = result.current.veivalg.strekk[0]!.valg.map((v) => v.lengdeM)
    act(() => {
      result.current.setDrar(true)
      result.current.setUtkast((u) => flyttPost(u, '31', { x: 50, y: 0 }))
    })
    await waitFor(() => expect(result.current.veivalg.strekk[0]!.valg.every((v) => v.fersk)).toBe(true))
    const under = result.current.veivalg.strekk[0]!.valg.map((v) => v.lengdeM)
    under.forEach((m, i) => expect(m).toBeGreaterThan(før[i]! + 30))
    expect(arbeider.forslag).toHaveBeenCalledTimes(2)
    act(() => result.current.setDrar(false))
    await waitFor(() => expect(result.current.veivalg.igjen).toBe(0))
    expect(arbeider.forslag).toHaveBeenCalledTimes(4)
  })

  it('de som er lagret, får den nye veien i steget som alt er gjort, én gang', async () => {
    const via = [{ x: 20, y: 9 }]
    const valg: Veialternativ[] = [{ via, punkter: [{ x: 1, y: 1 }], grunnlag: '' }]
    const { result, arbeider, byttUt } = oppsett(settValg(startUtkast(START), '1', 's', '31', valg))
    const lagret = () => result.current.utkast.event.veivalg!.find((v) => v.toId === '31')!.valg![0]!
    await waitFor(() => expect(lagret().punkter).toEqual(via))
    expect(lagret().grunnlag).toMatch(/^k1-/)
    await waitFor(() => expect(result.current.veivalg.igjen).toBe(0))
    expect(byttUt).toHaveBeenCalledTimes(1)
    // Strekket som har sine egne, får ingen forslag.
    expect(arbeider.forslag).toHaveBeenCalledTimes(1)
  })

  it('et avvist forslag blir borte, også når posten flyttes, og de andre er fortsatt bare forslag', async () => {
    const { result, arbeider, byttUt } = oppsett()
    await waitFor(() => expect(result.current.veivalg.igjen).toBe(0))
    const [a, b] = result.current.veivalg.strekk[0]!.valg
    act(() => result.current.setUtkast((u) => settAvvist(u, '1', 's', '31', [{ via: a!.valg.via, punkter: a!.valg.punkter }])))
    const strekk = () => result.current.veivalg.strekk[0]!
    expect(strekk().valg.map((v) => v.valg.via)).toEqual([b!.valg.via])
    expect(strekk()).toMatchObject({ foreslått: true, avvist: [{ via: a!.valg.via }] })
    expect(arbeider.forslag).toHaveBeenCalledTimes(2)
    act(() => result.current.setUtkast((u) => flyttPost(u, '31', { x: 41, y: 0 })))
    await waitFor(() => expect(arbeider.forslag).toHaveBeenCalledTimes(4))
    await waitFor(() => expect(result.current.veivalg.igjen).toBe(0))
    expect(strekk().valg).toHaveLength(1)
    expect(strekk().valg[0]!.bane[1]!.y).toBeGreaterThan(0)
    // Tatt tilbake er det der med en gang.
    act(() => result.current.setUtkast((u) => settAvvist(u, '1', 's', '31', [])))
    expect(strekk().valg).toHaveLength(2)
    expect(byttUt).not.toHaveBeenCalled()
  })

  it('en vei kartet ikke viser, er rett mellom punktene og merket, og regnes ikke i ring', async () => {
    const valg: Veialternativ[] = [{ via: [{ x: 95, y: 0 }], punkter: [], grunnlag: '' }]
    const { result, arbeider, byttUt } = oppsett(settValg(startUtkast(START), '1', 's', '31', valg), { foreslår: false })
    await waitFor(() => expect(result.current.veivalg.strekk[0]!.valg[0]!.ulovlig).toBe(true))
    await act(() => new Promise((f) => setTimeout(f, 30)))
    expect(result.current.veivalg.strekk[0]!.valg[0]!.bane).toHaveLength(3)
    expect(arbeider.veier).toHaveBeenCalledTimes(1)
    expect(byttUt).not.toHaveBeenCalled()
  })

  it('et kart som er et bilde, spør aldri arbeideren', async () => {
    const valg: Veialternativ[] = [{ via: [{ x: 20, y: 5 }], punkter: [{ x: 20, y: 5 }], grunnlag: '', rett: true }]
    const { result, arbeider } = oppsett(settValg(startUtkast(START), '1', 's', '31', valg), {
      kart: { merke: 'k', hvorforIkke: 'Kartet er et bilde.', projeksjon: null },
    })
    await act(() => new Promise((f) => setTimeout(f, 20)))
    expect(result.current.veivalg.strekk[0]!.valg[0]!.lengdeM).toBeCloseTo(8 * Math.hypot(20, 5))
    expect(result.current.veivalg.igjen).toBe(0)
    expect(result.current.veivalg.høydefeil).toMatch(/ikke georeferert/)
    expect(arbeider.veier).not.toHaveBeenCalled()
    expect(arbeider.forslag).not.toHaveBeenCalled()
  })

  it('en feil stopper og sies fra om, til brukeren prøver igjen', async () => {
    const { result, arbeider } = oppsett()
    await waitFor(() => expect(result.current.veivalg.igjen).toBe(0))
    arbeider.veier.mockRejectedValueOnce(new Error('Kartet kunne ikke leses.'))
    act(() => result.current.setUtkast((u) => flyttPost(u, '31', { x: 44, y: 0 })))
    await waitFor(() => expect(result.current.veivalg.feil).toBe('Kartet kunne ikke leses.'))
    act(() => result.current.veivalg.prøvIgjen())
    await waitFor(() => expect(result.current.veivalg.strekk[0]!.valg.every((v) => v.fersk)).toBe(true))
    expect(result.current.veivalg.feil).toBeNull()
  })
})
