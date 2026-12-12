import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ModulerDialog } from './ModulerDialog'

describe('ModulerDialog', () => {
  it('lagrer modulene som er valgt', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <ModulerDialog
        moduler={['poster', 'løyper']}
        onSave={onSave}
        onGjørOmTilLøp={() => {}}
        onClose={() => {}}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /^Spesialkart/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Lagre' }))
    expect(onSave).toHaveBeenCalledWith(['poster', 'løyper', 'spesialkart'])
  })

  it('et løp må ha Postutsetting eller Løypelegging', async () => {
    render(
      <ModulerDialog
        moduler={['poster']}
        onSave={vi.fn()}
        onGjørOmTilLøp={() => {}}
        onClose={() => {}}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /^Postutsetting/ }))
    expect(screen.getByText(/Et løp må ha/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lagre' })).toBeDisabled()
  })

  it('et kart uten løp får ikke Poster og Løyper uten dato', () => {
    render(
      <ModulerDialog
        moduler={['kart']}
        kartprosjekt
        onSave={vi.fn()}
        onGjørOmTilLøp={() => {}}
        onClose={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: /^Løypelegging/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Postutsetting/ })).toBeDisabled()
  })
})
