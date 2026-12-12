import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { KlokkeDialog } from './KlokkeDialog'

type Props = Parameters<typeof KlokkeDialog>[0]

function oppsett(props: Partial<Props> = {}) {
  render(
    <KlokkeDialog
      onKobleKlokke={vi.fn()}
      onLastNed={vi.fn()}
      onClose={vi.fn()}
      {...props}
    />,
  )
}

describe('KlokkeDialog — kobling', () => {
  it('viser koden som skal tastes på klokka', async () => {
    const onKobleKlokke = vi.fn(async () => ({
      kode: '042917',
      utløper: '2026-07-02T10:10:00.000Z',
    }))
    oppsett({ onKobleKlokke })

    await userEvent.setup().click(screen.getByRole('button', { name: 'Koble klokke' }))
    expect(onKobleKlokke).toHaveBeenCalled()
    // I to grupper, og med den ledende nullen i behold.
    expect(await screen.findByText('042 917')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lag ny kode' })).toBeInTheDocument()
  })

  it('sier hvilken serveradresse klokka trenger', async () => {
    const onKobleKlokke = vi.fn(async () => ({ kode: '042917', utløper: '2026-07-02T10:10:00.000Z' }))
    oppsett({ onKobleKlokke, serveradresse: 'https://loyper.klubb.no' })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Koble klokke' }))
    expect(await screen.findByText('https://loyper.klubb.no')).toBeInTheDocument()
  })

  it('sier hvorfor når kartet ikke er georeferert', () => {
    oppsett({ kobleHinder: 'Kartet må være georeferert.' })
    expect(screen.getByText('Kartet må være georeferert.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Koble klokke' })).toBeDisabled()
  })

  it('lenker til delingen når arrangementet ikke er delt', async () => {
    const onÅpneDeling = vi.fn()
    oppsett({ kobleHinder: 'Arrangementet må deles først.', onÅpneDeling })
    expect(screen.queryByRole('button', { name: 'Koble klokke' })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Del med klubben' }))
    expect(onÅpneDeling).toHaveBeenCalled()
  })
})

describe('KlokkeDialog — kart', () => {
  it('laster ned kartet som KMZ og sier hvor mange fliser det ble', async () => {
    const onLastNed = vi.fn(async () => ({ fliser: 12, mpp: 1.5 }))
    oppsett({ onLastNed })

    expect(screen.getByText(/GARMIN\/CustomMaps/)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Last ned kart til klokka' }))
    expect(onLastNed).toHaveBeenCalled()
    expect(await screen.findByText(/12 fliser, 1,5 m per piksel/)).toBeInTheDocument()
  })

  it('sier hvorfor kartet ikke kan lages, og lar knappen stå av', () => {
    oppsett({ kartHinder: 'Kartet må være georeferert.' })
    expect(screen.getByText('Kartet må være georeferert.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Last ned kart til klokka' })).toBeDisabled()
  })

  it('viser feilen når tegningen ikke gikk', async () => {
    const onLastNed = vi.fn(async () => {
      throw new Error('Fant ikke kartfila.')
    })
    oppsett({ onLastNed })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Last ned kart til klokka' }))
    expect(await screen.findByText('Fant ikke kartfila.')).toBeInTheDocument()
  })
})
