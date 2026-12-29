import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Avspilling, dekketAvAvspillingen } from './Avspilling'
import { Avspillingsklokke, type Avspillingsspor, type Avspillingsvalg } from '../lib/avspilling'

const løper = (id: string, navn: string): Avspillingsspor => ({
  id,
  navn,
  farge: '#0072ce',
  punkter: [0, 20_000, 40_000, 60_000].map((t, i) => ({ x: i * 10, y: 0, t })),
  passeringer: { løype: 'l1', løypenavn: 'Lang', koder: ['31', '32', 'Mål'], tider: [0, 20_000, 40_000, 60_000] },
})
const spor = [løper('a', 'Kari Kartleser'), løper('b', 'Ola Nordmann')]

function vis(start: Partial<Avspillingsvalg> = {}) {
  const klokke = new Avspillingsklokke()
  klokke.settGrenser(0, 60_000)
  klokke.sett(25_000)
  const onSkala = vi.fn()
  function Vert() {
    const [valg, setValg] = useState<Avspillingsvalg>({ felles: true, hale: null, ...start })
    return (
      <div className="kartflate">
        <div className="kart" data-testid="kart" />
        <Avspilling
          klokke={klokke}
          spor={spor}
          alleSpor={spor}
          vegvalg={[]}
          valg={valg}
          onValg={setValg}
          tv={{ tittel: 'Vårløpet', undertittel: 'Lang', onTilpass: () => {}, onSkala }}
        />
      </div>
    )
  }
  render(<Vert />)
  return { klokke, onSkala }
}

const tv = () => document.documentElement.dataset.tv

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
  Reflect.deleteProperty(navigator, 'wakeLock')
})

describe('TV-visningen', () => {
  it('viser løpet, løperne, strekket og klokka, i fullskjerm og med skjermen våken', async () => {
    const full = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(document.documentElement, 'requestFullscreen', { value: full, configurable: true })
    const release = vi.fn().mockResolvedValue(undefined)
    const request = vi.fn().mockResolvedValue({ release, addEventListener: () => {} })
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    vis()
    await userEvent.click(screen.getByRole('button', { name: 'TV-visning' }))
    expect(full).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledWith('screen')
    expect(tv()).toBe('våken')
    const stripe = document.querySelector('.tv-stripe')!
    expect(stripe.textContent).toBe('VårløpetLangKari KartleserOla Nordmann31 → 320:25/ 1:00')
    // Linja er bare innom, så kartet regner ikke med den.
    expect(dekketAvAvspillingen()).toEqual({ bunn: 0, høyre: 0, topp: 0 })

    await userEvent.click(screen.getByRole('button', { name: 'Avslutt TV-visningen' }))
    expect(tv()).toBeUndefined()
    expect(release).toHaveBeenCalled()
  })

  it('åpnes med T, også uten fullskjerm, og lukkes med Escape uten å slippe løperen', async () => {
    vis({ følg: 'a' })
    await userEvent.keyboard('t')
    expect(tv()).toBe('våken')
    await userEvent.keyboard('{Escape}')
    expect(tv()).toBeUndefined()
    expect(screen.getByRole('group', { name: 'Kartet følger Kari Kartleser' })).toBeTruthy()
  })

  it('starter og stopper med et trykk i kartet, men ikke med et drag', async () => {
    const { klokke } = vis()
    await userEvent.keyboard('t')
    const kart = screen.getByTestId('kart')
    fireEvent.pointerDown(kart, { clientX: 100, clientY: 100 })
    fireEvent.click(kart, { clientX: 100, clientY: 100 })
    expect(klokke.spiller).toBe(true)
    fireEvent.pointerDown(kart, { clientX: 100, clientY: 100 })
    fireEvent.click(kart, { clientX: 160, clientY: 100 })
    expect(klokke.spiller).toBe(true)
    klokke.pause()
  })

  it('tar bort knappene når ingen rører skjermen, og fingeren som vekker dem, trykker ikke', () => {
    vi.useFakeTimers()
    const { klokke } = vis()
    fireEvent.keyDown(document.body, { key: 't' })
    // Stoppet: åtte sekunder, så man rekker å finne spill-knappen.
    act(() => vi.advanceTimersByTime(5000))
    expect(tv()).toBe('våken')
    act(() => vi.advanceTimersByTime(4000))
    expect(tv()).toBe('hvile')
    const kart = screen.getByTestId('kart')
    fireEvent.pointerDown(kart, { clientX: 50, clientY: 50, pointerType: 'touch' })
    fireEvent.click(kart, { clientX: 50, clientY: 50 })
    expect(tv()).toBe('våken')
    expect(klokke.spiller).toBe(false)
  })
})

describe('linja for løperen som følges', () => {
  it('velger kameraet, og slipper løperen', async () => {
    const klokke = new Avspillingsklokke()
    klokke.settGrenser(0, 60_000)
    const onKamera = vi.fn()
    const onValg = vi.fn()
    const valg: Avspillingsvalg = { felles: true, hale: null, følg: 'b' }
    render(
      <Avspilling klokke={klokke} spor={spor} alleSpor={spor} vegvalg={[]} valg={valg} onValg={onValg} onKamera={onKamera} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Bakfra' }))
    expect(onKamera).toHaveBeenLastCalledWith({ kamera: 'bakfra', slag: 'rolig', høyder: 1 })
    await userEvent.click(screen.getByRole('button', { name: 'Visning' }))
    await userEvent.selectOptions(screen.getByLabelText(/Kamera bakfra/), 'levende')
    expect(onKamera).toHaveBeenLastCalledWith({ kamera: 'oversikt', slag: 'levende', høyder: 1 })
    await userEvent.click(screen.getByRole('button', { name: 'Slutt å følge' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ følg: null }))
  })
})
