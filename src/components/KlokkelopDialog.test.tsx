import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KlokkeløpMedResultater } from '../lib/server'
import { KlokkelopDialog } from './KlokkelopDialog'

const hentKlokkeløp = vi.fn()
const hentKlokkekartmerke = vi.fn()
vi.mock('../lib/server', async (original) => ({
  ...(await original<typeof import('../lib/server')>()),
  hentKlokkeløp: (...a: unknown[]) => hentKlokkeløp(...a),
  hentKlokkekartmerke: (...a: unknown[]) => hentKlokkekartmerke(...a),
  hentArrangørløp: () => Promise.resolve(null),
}))

const løp = (endring: Partial<KlokkeløpMedResultater> = {}): KlokkeløpMedResultater => ({
  id: 'l1',
  kode: '123456',
  tittel: 'Trening',
  radius: 20,
  løyper: [],
  opprettet: 0,
  utløper: Date.now() + 86_400_000,
  hjelp: true,
  resultater: [],
  ...endring,
})

const vis = (onTrengerKart: () => void) =>
  render(
    <KlokkelopDialog
      config={{ url: 'https://eksempel.no' } as never}
      kode="kode"
      tittel="Trening"
      løyper={[]}
      lagLøype={() => null}
      onTrengerKart={onTrengerKart}
      onClose={() => {}}
    />,
  )

afterEach(() => vi.clearAllMocks())

describe('kartet til klokkene', () => {
  it('ber appen tegne kartet når løperne kan se det, og sier om det er klart', async () => {
    hentKlokkeløp.mockResolvedValue([løp()])
    hentKlokkekartmerke.mockResolvedValue({ v: null, stor: false, fv: null })
    const trenger = vi.fn()
    vis(trenger)
    expect(await screen.findByText(/ikke lastet opp ennå/)).toBeTruthy()
    expect(trenger).toHaveBeenCalled()
  })

  it('melder at kartet er klart', async () => {
    hentKlokkeløp.mockResolvedValue([løp()])
    hentKlokkekartmerke.mockResolvedValue({ v: 'a', stor: true, fv: 'b' })
    vis(vi.fn())
    expect(await screen.findByText(/Kartet er klart til klokkene/)).toBeTruthy()
  })

  it('trenger ikke kartet uten hjelp i løpet, eller når koden er gått ut', async () => {
    hentKlokkeløp.mockResolvedValue([løp({ hjelp: false }), løp({ id: 'l2', utløper: 1 })])
    const trenger = vi.fn()
    vis(trenger)
    await waitFor(() => expect(screen.getAllByText('Trening').length).toBe(2))
    expect(trenger).not.toHaveBeenCalled()
    expect(hentKlokkekartmerke).not.toHaveBeenCalled()
  })
})
