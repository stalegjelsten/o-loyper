import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mottakertreff } from '../lib/kartarkiv'
import { Kartmottakere } from './Kartmottakere'

const søk = vi.hoisted(() => vi.fn())
vi.mock('../lib/server', () => ({ søkKartmottakere: søk }))

const KARI: Mottakertreff = { brukerId: '1', navn: 'Kari' }
const PER: Mottakertreff = { eksternId: '9', navn: 'Per' }

function vis(utenOmriss = false) {
  const onGi = vi.fn()
  const onTa = vi.fn()
  render(
    <Kartmottakere
      config={{ url: '' }}
      mottakere={[KARI]}
      utenOmriss={utenOmriss}
      disabled={false}
      onGi={onGi}
      onTa={onTa}
    />,
  )
  return { onGi, onTa }
}

describe('Kartmottakere', () => {
  beforeEach(() => søk.mockReset())

  it('gir kartet til et treff som ikke alt har det, og tar det fra en som har', async () => {
    søk.mockResolvedValue([KARI, PER])
    const { onGi, onTa } = vis()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'er' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Gi kartet til Per' }))
    expect(onGi).toHaveBeenCalledWith(PER)
    expect(screen.queryByRole('button', { name: 'Gi kartet til Kari' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ta kartet fra Kari' }))
    expect(onTa).toHaveBeenCalledWith(KARI)
  })

  it('sier fra når ingen passer', async () => {
    søk.mockResolvedValue([])
    vis()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'xyz' } })
    await waitFor(() => expect(screen.getByText('Fant ingen med det navnet.')).toBeTruthy())
  })

  it('har ikke noe søk for et kart uten georeferering', () => {
    vis(true)
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})
