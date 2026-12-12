import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { KartoppsettDialog } from './KartoppsettDialog'

const RAMME = { ark: { minX: 0, minY: 0, maxX: 210, maxY: 297 }, tilKartMm: 1 }

describe('KartoppsettDialog', () => {
  it('legger et oppsett fra biblioteket på kartet', async () => {
    const onBruk = vi.fn()
    const onLukk = vi.fn()
    render(<KartoppsettDialog løypenavn="Lang" ramme={RAMME} objekter={[]} onBruk={onBruk} onLukk={onLukk} />)
    await userEvent.click(screen.getByRole('button', { name: /Sprint/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Legg på kartet' }))
    expect(onBruk).toHaveBeenCalledWith(
      expect.objectContaining({ navn: 'Sprint' }),
      { alle: false, erstatt: false },
    )
    expect(onLukk).toHaveBeenCalled()
  })

  it('leser inn limt JSON og viser feil', async () => {
    render(<KartoppsettDialog løypenavn={null} ramme={RAMME} objekter={[]} onBruk={vi.fn()} onLukk={vi.fn()} />)
    await userEvent.click(screen.getByText(/Lim inn JSON/))
    const felt = screen.getByLabelText('Arkmal som JSON')
    await userEvent.click(felt)
    await userEvent.paste('{"objekter": []')
    await userEvent.click(screen.getByRole('button', { name: 'Les inn' }))
    expect(screen.getByRole('alert')).toHaveTextContent('JSON')
  })
})
