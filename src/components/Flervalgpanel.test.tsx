import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Flervalgpanel } from './Loypelegger'

describe('Flervalgpanel', () => {
  const vis = (velgFlere = false) => {
    const fn = { onVelgFlere: vi.fn(), onSlett: vi.fn(), onLukk: vi.fn() }
    render(<Flervalgpanel antall={3} arter={['2 × tekst', 'ramme']} velgFlere={velgFlere} {...fn} />)
    return fn
  }

  it('viser hvor mange og hva som er valgt', () => {
    vis()
    expect(screen.getByText('3 objekter valgt')).toBeInTheDocument()
    expect(screen.getByText('2 × tekst, ramme')).toBeInTheDocument()
  })

  it('sletter, fjerner valget og slår «Velg flere» av og på', async () => {
    const fn = vis(true)
    expect(screen.getByRole('button', { name: 'Velg flere' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Velg flere' }))
    expect(fn.onVelgFlere).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Fjern valg' }))
    expect(fn.onLukk).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Slett 3' }))
    expect(fn.onSlett).toHaveBeenCalled()
  })
})
