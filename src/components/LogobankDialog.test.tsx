import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { LogobankDialog } from './LogobankDialog'
import { settKlubbensLogoer } from '../lib/klubbensLogoer'
import { settArrangørsystem } from '../lib/arrangorsystem'

const hentSponsorer = vi.hoisted(() => vi.fn())
vi.mock('../lib/server', async (original) => ({
  ...(await original<typeof import('../lib/server')>()),
  hentSponsorer,
}))

vi.mock('../lib/logobank', async (original) => ({
  ...(await original<typeof import('../lib/logobank')>()),
  hentLogobank: async () => [],
}))

const logo = (id: string, navn: string, slag: 'sponsor' | 'klubb' | 'annet') => ({
  id,
  navn,
  slag,
  format: 'png' as const,
  data: `iVBOR${id}`,
  forhold: 0.5,
  endret: 0,
})

describe('logobanken', () => {
  it('viser klubbens logoer gruppert etter slag, og legger ut den som velges', async () => {
    settKlubbensLogoer({ logoer: [logo('a', 'Banken', 'sponsor'), logo('b', 'Merket', 'klubb')], kanStyre: false })
    const onVelg = vi.fn()
    await act(async () => {
      render(<LogobankDialog objekter={[]} onVelg={onVelg} onLukk={() => undefined} />)
    })
    expect(screen.getByText('Klubbens logoer')).toBeTruthy()
    expect(screen.getByText('Sponsorer')).toBeTruthy()
    expect(screen.getByText('Klubben')).toBeTruthy()
    // Uten rett til å styre: ingen knapper for det.
    expect(screen.queryByText('Legg til for klubben …')).toBeNull()
    fireEvent.click(screen.getByTitle('Legg ut Banken'))
    expect(onVelg).toHaveBeenCalledWith(expect.objectContaining({ navn: 'Banken', format: 'png', data: 'iVBORa' }))
  })

  it('lar den som kan styre, legge til og endre', async () => {
    settKlubbensLogoer({ logoer: [logo('a', 'Banken', 'sponsor')], kanStyre: true })
    await act(async () => {
      render(
        <LogobankDialog
          objekter={[]}
          kobling={{ config: { url: '' }, kode: null }}
          onVelg={() => undefined}
          onLukk={() => undefined}
        />,
      )
    })
    expect(screen.getByText('Legg til for klubben …')).toBeTruthy()
    fireEvent.click(screen.getByText('Endre …'))
    expect(screen.getByDisplayValue('Banken')).toBeTruthy()
    expect(screen.getByText('Ta bort')).toBeTruthy()
  })

  it('viser alle klubbenes sponsorer når løpet ikke er koblet i arrangørsystemet', async () => {
    settKlubbensLogoer({ logoer: [], kanStyre: false })
    settArrangørsystem(true)
    const sponsor = (id: string, navn: string, klubb: string) => ({
      id, navn, klubb, hoved: false, aktiv: true, avtale: null, utløper: null, mimetype: 'image/png', data: 'QUJD',
    })
    hentSponsorer.mockImplementation(async (_config: unknown, kode: string | null) =>
      kode ? { feil: 'Ikke koblet.' } : { sponsorer: [sponsor('a', 'Banken', 'Heimby OK'), sponsor('b', 'Bakeriet', 'Nabo IL')] },
    )
    await act(async () => {
      render(
        <LogobankDialog
          objekter={[]}
          kobling={{ config: { url: '' }, kode: 'k1' }}
          onVelg={() => undefined}
          onLukk={() => undefined}
        />,
      )
    })
    expect(hentSponsorer.mock.calls.map((c) => c[1])).toEqual(['k1', null])
    expect(screen.getByText(/ikke koblet til et arrangement/)).toBeTruthy()
    expect(screen.getByText('Heimby OK')).toBeTruthy()
    expect(screen.getByText('Nabo IL')).toBeTruthy()
    expect(screen.getByText('Bakeriet')).toBeTruthy()
    settArrangørsystem(false)
  })
})
