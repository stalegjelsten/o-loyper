import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ArrangementDialog } from './ArrangementDialog'

describe('ArrangementDialog', () => {
  it('lagrer serien, vasket, og foreslår seriene som finnes', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <ArrangementDialog
        title="Tirsdag 3"
        eventDate="2027-03-16"
        serier={['KM-helga', 'Tirsdagstreninger']}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )
    const felt = screen.getByLabelText('Serie (valgfritt)')
    expect(document.querySelectorAll('#arr-serier option')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Lagre' })).toBeDisabled()
    await userEvent.type(felt, '  Tirsdagstreninger ')
    await userEvent.click(screen.getByRole('button', { name: 'Lagre' }))
    expect(onSave).toHaveBeenCalledWith('Tirsdag 3', '2027-03-16', 'Tirsdagstreninger')
  })

  it('tar serien bort når feltet tømmes', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <ArrangementDialog
        title="Tirsdag 3"
        eventDate="2027-03-16"
        serie="Tirsdagstreninger"
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )
    await userEvent.clear(screen.getByLabelText('Serie (valgfritt)'))
    await userEvent.click(screen.getByRole('button', { name: 'Lagre' }))
    expect(onSave).toHaveBeenCalledWith('Tirsdag 3', '2027-03-16', null)
  })
})
