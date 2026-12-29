import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SporDialog, type SporDialogProps } from './SporDialog'
import type { Sporvalg } from '../lib/loggspor'

const FIL: Sporvalg = {
  enhet: 'fil:1',
  navn: 'Morgentur',
  farge: '#c62828',
  antall: 2,
  start: Date.UTC(2026, 11, 5, 8, 0),
  sist: Date.UTC(2026, 11, 5, 9, 15),
}

function oppsett(over: Partial<SporDialogProps> = {}) {
  const props: SporDialogProps = {
    spor: [FIL],
    viste: new Set(),
    delt: false,
    laster: false,
    erMitt: () => true,
    deler: false,
    onSlett: vi.fn(async () => {}),
    onLastOpp: vi.fn(async () => {}),
    // Innom post 31, langt fra post 32.
    punkterFor: () => [
      [60.0001, 10, FIL.start],
      [60.001, 10, FIL.sist],
    ],
    poster: [
      { id: 'a', navn: '31', lat: 60, lon: 10 },
      { id: 'b', navn: '32', lat: 60.01, lon: 10 },
    ],
    postutvalg: 'løype A',
    nå: FIL.sist,
    onEndre: vi.fn(),
    onClose: vi.fn(),
    ...over,
  }
  render(<SporDialog {...props} />)
  return props
}

describe('SporDialog', () => {
  it('viser en opplastet fil med dato og varighet, også uten deling', () => {
    oppsett()
    expect(screen.getByText(/ingen spor fra\s+klubben/)).toBeInTheDocument()
    expect(screen.getByText('Morgentur')).toBeInTheDocument()
    expect(screen.getByText(/1 t 15 min/)).toBeInTheDocument()
  })

  it('sjekker sporet mot postene, med bommene først', async () => {
    oppsett()
    await userEvent.click(screen.getByRole('button', { name: /Sjekk sporet til Morgentur/ }))
    expect(screen.getByText('Innom 1 av 2')).toBeInTheDocument()
    const rader = screen.getAllByRole('listitem')
    expect(within(rader[0]).getByText('32')).toBeInTheDocument()
    expect(within(rader[0]).getByLabelText('bom')).toBeInTheDocument()
    expect(within(rader[1]).getByText('11 m', { exact: false })).toBeInTheDocument()
    // Med 50 m er det fortsatt bare én: 32 er over en kilometer unna.
    await userEvent.selectOptions(screen.getByRole('combobox'), '50')
    expect(screen.getByText('Innom 1 av 2')).toBeInTheDocument()
  })

  it('slår alle sporene fra løpet av og på samlet, og spiller av fra Spor', async () => {
    const løp = ['1', '2'].map((n): Sporvalg => ({ ...FIL, enhet: `lop:${n}`, navn: `Løper ${n}` }))
    const onSpillAv = vi.fn()
    const p = oppsett({ spor: løp, viste: new Set(['lop:1']), delt: true, tilServeren: true, bareLøpet: true, onSpillAv })
    const alle = screen.getByLabelText('Alle de 2 sporene')
    expect(alle).not.toBeChecked()
    await userEvent.click(alle)
    expect(p.onEndre).toHaveBeenLastCalledWith(new Set(['lop:1', 'lop:2']))
    await userEvent.click(screen.getByRole('button', { name: 'Spill av' }))
    expect(onSpillAv).toHaveBeenCalled()
  })

  it('viser bare klubbens spor i Poster, og lenker til Spor for løpet', async () => {
    const onTilSpor = vi.fn()
    const lag: Sporvalg = { ...FIL, enhet: 'telefon-1', navn: 'Kari' }
    const løp: Sporvalg = { ...FIL, enhet: 'lop:1', navn: 'Ola i klokkeløpet' }
    oppsett({ spor: [lag, løp, FIL], delt: true, tilServeren: true, bareLagets: true, onTilSpor })
    expect(screen.getByText('Kari')).toBeInTheDocument()
    expect(screen.queryByText('Ola i klokkeløpet')).not.toBeInTheDocument()
    expect(screen.queryByText('Morgentur')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Last opp GPX/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Gå til Spor' }))
    expect(onTilSpor).toHaveBeenCalled()
  })

  it('sier fra når kartet ikke er kalibrert', async () => {
    oppsett({ poster: null })
    await userEvent.click(screen.getByRole('button', { name: /Sjekk sporet/ }))
    expect(screen.getByText(/ikke kalibrert/)).toBeInTheDocument()
  })

  it('sender valgte filer videre, og viser feilen den får tilbake', async () => {
    const onLastOpp = vi.fn(async () => {
      throw new Error('tur.txt: Bare GPX- og FIT-filer kan lastes opp.')
    })
    oppsett({ onLastOpp })
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    const fil = new File(['x'], 'tur.txt')
    await userEvent.upload(input, fil, { applyAccept: false })
    expect(onLastOpp).toHaveBeenCalledWith([fil])
    expect(await screen.findByRole('alert')).toHaveTextContent('Bare GPX- og FIT-filer')
  })

  it('sletter en fil etter bekreftelse', async () => {
    const props = oppsett()
    await userEvent.click(screen.getByRole('button', { name: 'Slett sporet Morgentur' }))
    expect(screen.getByText('Sporet slettes fra denne enheten.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Slett sporet' }))
    expect(props.onSlett).toHaveBeenCalledWith('fil:1')
  })
})
