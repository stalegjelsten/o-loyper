// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bokstav, type VistStrekk, type VistValg } from '../lib/veivalgsliste'
import type { Control } from '../lib/types'
import type { Veivalgene } from './veivalgene'
import { Lovliglinje, Veivalgslinje, Veivalgsliste } from './Veivalgspanel'

afterEach(cleanup)

const c = (code: string): Control => ({ id: code, kind: 'normal', code, x: 0, y: 0, descriptions: [] }) as unknown as Control
const valg = (i: number, lengdeM: number, felt: Partial<VistValg> = {}): VistValg => ({
  bokstav: bokstav(i),
  valg: { via: [], punkter: [], grunnlag: 'k.g' },
  bane: [],
  lengdeM,
  stigning: { opp: 6.4, ned: 0 },
  fersk: true,
  ulovlig: false,
  ...felt,
})
const strekk = (fra: string, til: string, v: VistValg[], felt: Partial<VistStrekk> = {}): VistStrekk => ({
  nøkkel: `${fra}-${til}`,
  fra: c(fra),
  til: c(til),
  luftM: 101,
  valg: v,
  beste: 0,
  grunnlag: 'k.g',
  foreslått: true,
  avvist: [],
  venter: false,
  ...felt,
})
const veivalg = (liste: VistStrekk[], felt: Partial<Veivalgene> = {}): Veivalgene => ({
  strekk: liste,
  igjen: 0,
  feil: null,
  høydefeil: null,
  kanHenteHøyder: true,
  prøvIgjen: vi.fn(),
  finn: vi.fn(),
  foreslå: vi.fn(),
  ...felt,
})

describe('Veivalgsliste', () => {
  it('viser bokstav, lengde, stigning og hvor mye lengre hvert veivalg er', () => {
    const onVelg = vi.fn()
    const s = strekk('37', '38', [valg(0, 252.2), valg(1, 279)])
    render(<Veivalgsliste veivalg={veivalg([s, strekk('38', '39', [])])} valgt={{ nøkkel: '37-38', plass: 1 }} onVelg={onVelg} onTaBort={vi.fn()} hvorforIkke={null} />)
    const b = screen.getByRole('button', { name: /279 m/ })
    expect(b.textContent).toBe('B279 m ↑6 +27')
    expect(b.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /252 m/ }).textContent).toBe('A252 m ↑6')
    fireEvent.click(screen.getByRole('button', { name: /252 m/ }))
    expect(onVelg).toHaveBeenCalledWith(s, 0)
    fireEvent.click(screen.getByRole('button', { name: /37–38.*luftlinje/ }))
    expect(onVelg).toHaveBeenLastCalledWith(s, null)
    expect(screen.getByText('Ingen veivalg')).toBeTruthy()
  })

  it('krysset tar bort akkurat det veivalget, uten å velge det', () => {
    const [onVelg, onTaBort] = [vi.fn(), vi.fn()]
    const s = strekk('37', '38', [valg(0, 252), valg(1, 279)], { avvist: [{ via: [], punkter: [] }] })
    render(<Veivalgsliste veivalg={veivalg([s])} valgt={null} onVelg={onVelg} onTaBort={onTaBort} hvorforIkke={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ta bort veivalg B på 37–38' }))
    expect(onTaBort).toHaveBeenCalledWith(s, 1)
    expect(onVelg).not.toHaveBeenCalled()
    expect(screen.getByText(/1 avvist/)).toBeTruthy()
  })

  it('forslagene kan beholdes når alle er funnet', () => {
    const onBehold = vi.fn()
    const s = strekk('37', '38', [valg(0, 100)])
    const { rerender } = render(<Veivalgsliste veivalg={veivalg([s], { igjen: 1 })} valgt={null} onVelg={vi.fn()} onTaBort={vi.fn()} hvorforIkke={null} onBehold={onBehold} />)
    expect(screen.getByRole('status').textContent).toMatch(/Finner veivalg: 0 av 1/)
    expect(screen.queryByRole('button', { name: /Behold/ })).toBeNull()
    rerender(<Veivalgsliste veivalg={veivalg([s])} valgt={null} onVelg={vi.fn()} onTaBort={vi.fn()} hvorforIkke={null} onBehold={onBehold} />)
    fireEvent.click(screen.getByRole('button', { name: /Behold/ }))
    expect(onBehold).toHaveBeenCalled()
    rerender(<Veivalgsliste veivalg={veivalg([{ ...s, foreslått: false }])} valgt={null} onVelg={vi.fn()} onTaBort={vi.fn()} hvorforIkke={null} onBehold={onBehold} />)
    expect(screen.queryByRole('button', { name: /Behold/ })).toBeNull()
  })

  it('sier hvorfor stigningen mangler, og lar deg prøve igjen bare når det hjelper', () => {
    const s = strekk('37', '38', [valg(0, 100, { stigning: null })])
    const { rerender } = render(<Veivalgsliste veivalg={veivalg([s], { høydefeil: 'Er du på nett?' })} valgt={null} onVelg={vi.fn()} onTaBort={vi.fn()} hvorforIkke={null} />)
    expect(screen.getByRole('button', { name: 'Prøv igjen' })).toBeTruthy()
    rerender(<Veivalgsliste veivalg={veivalg([s], { høydefeil: 'Ikke georeferert.', kanHenteHøyder: false })} valgt={null} onVelg={vi.fn()} onTaBort={vi.fn()} hvorforIkke={null} />)
    expect(screen.getByText(/Ikke georeferert/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Prøv igjen' })).toBeNull()
  })
})

describe('Veivalgslinje', () => {
  const linje = (plass: number | null, felt: Partial<Parameters<typeof Veivalgslinje>[0]> = {}) => {
    const p = {
      strekk: strekk('37', '38', [valg(0, 100), valg(1, 110, { ulovlig: true })]),
      plass,
      onPlass: vi.fn(),
      onForrige: vi.fn(),
      onNeste: vi.fn(),
      onBest: vi.fn(),
      onRett: vi.fn(),
      onTaBort: vi.fn(),
      onHentTilbake: vi.fn(),
      jobber: false,
      ...felt,
    }
    return { p, vis: render(<Veivalgslinje {...p} />) }
  }

  it('har grepene for veivalget som er valgt, og bare da', () => {
    const { vis } = linje(null)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Best' }).disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Rett mellom punktene' }).disabled).toBe(true)
    vis.unmount()
    const { p } = linje(1)
    fireEvent.click(screen.getByRole('button', { name: 'Best' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rett mellom punktene' }))
    expect(p.onBest).toHaveBeenCalledTimes(1)
    expect(p.onRett).toHaveBeenCalledTimes(1)
    // Et trykk på det som er valgt, slipper det.
    const gruppe = within(screen.getByRole('group', { name: 'Veivalgene på strekket' }))
    fireEvent.click(gruppe.getByRole('button', { name: /110 m/ }))
    expect(p.onPlass).toHaveBeenCalledWith(null)
    expect(gruppe.getByText(/ulovlig\?/)).toBeTruthy()
  })

  it('har de samme knappene i samme rekkefølge uansett strekk, så ingen av dem flytter seg', () => {
    const knapper = (felt: Parameters<typeof linje>[1], plass: number | null = null) => {
      const { vis } = linje(plass, { onForeslå: vi.fn(), ...felt })
      const bunn = vis.container.querySelector<HTMLElement>('.veivalg-bunn')!
      const navn = within(bunn).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
      vis.unmount()
      return navn
    }
    const mange = strekk('37', '38', [0, 1, 2, 3].map((i) => valg(i, 100 + i)), { foreslått: false })
    const faste = ['Forrige strekk', 'Neste strekk', 'Best', 'Rett mellom punktene', 'Foreslå på nytt']
    expect(knapper({ strekk: null })).toEqual(faste)
    expect(knapper({ strekk: strekk('37', '38', []) })).toEqual(faste)
    expect(knapper({ strekk: mange })).toEqual(faste)
    expect(knapper({ strekk: mange }, 2)).toEqual(faste)
    // Det eneste som kommer til, står bakerst.
    expect(knapper({ strekk: { ...mange, avvist: [{ via: [], punkter: [] }] } })).toEqual([...faste, 'Hent tilbake 1 avvist'])
  })

  it('«Foreslå på nytt» er for et strekk der veivalgene er lagret', () => {
    const foreslå = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Foreslå på nytt' }).disabled
    const { vis } = linje(null, { onForeslå: vi.fn() })
    expect(foreslå()).toBe(true)
    vis.unmount()
    linje(null, { onForeslå: vi.fn(), strekk: strekk('37', '38', [valg(0, 100)], { foreslått: false }) })
    expect(foreslå()).toBe(false)
  })

  it('krysset virker uten at noe er valgt, og de avviste kan hentes tilbake', () => {
    const { p, vis } = linje(null)
    fireEvent.click(screen.getByRole('button', { name: 'Ta bort veivalg A på 37–38' }))
    expect(p.onTaBort).toHaveBeenCalledWith(0)
    expect(screen.queryByRole('button', { name: /Hent tilbake/ })).toBeNull()
    vis.unmount()
    const to = linje(null, { strekk: strekk('37', '38', [], { avvist: [{ via: [], punkter: [] }, { via: [], punkter: [] }] }) })
    fireEvent.click(screen.getByRole('button', { name: 'Hent tilbake 2 avviste' }))
    expect(to.p.onHentTilbake).toHaveBeenCalled()
  })
})

describe('Lovliglinje', () => {
  it('har de samme knappene enten veien er appens eller tegnet for hånd', () => {
    const p = { navn: '37–38', luftM: 100, lovligM: 120, harVei: true, tegner: false, onForrige: vi.fn(), onNeste: vi.fn(), onTegn: vi.fn(), onAppens: vi.fn() }
    const { rerender } = render(<Lovliglinje {...p} egen={false} />)
    const appens = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Bruk appens vei' }).disabled
    expect(appens()).toBe(true)
    expect(screen.getByRole('status').textContent).toBe('lovlig 120 m · luftlinje 100 m')
    rerender(<Lovliglinje {...p} egen />)
    expect(appens()).toBe(false)
  })
})
