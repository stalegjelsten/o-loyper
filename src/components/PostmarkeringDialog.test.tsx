import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PostmarkeringDialog } from './PostmarkeringDialog'

describe('PostmarkeringDialog', () => {
  it('lagrer det som er valgt, og ikke før noe er endret', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<PostmarkeringDialog postmarkering="emitag" onSave={onSave} onClose={() => {}} />)
    expect(screen.getByRole('radio', { name: /emiTag/ })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Lagre' })).toBeDisabled()

    await userEvent.click(screen.getByRole('radio', { name: /Merkebånd/ }))
    expect(screen.getByText(/Streng modus er av/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Lagre' }))
    expect(onSave).toHaveBeenCalledWith('merkebånd')
  })

  it('foreslår systemet i klubbens postregister, og sier fra når valget er et annet', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <PostmarkeringDialog
        postmarkering={null}
        registersystem="emitag"
        onSave={onSave}
        onClose={() => {}}
      />,
    )
    expect(screen.getByRole('radio', { name: /emiTag/ })).toBeChecked()
    expect(screen.queryByText(/Klubbens postregister/)).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: /Emit \(EKT\)/ }))
    expect(screen.getByText(/Klubbens postregister for løpet er for emiTag/)).toBeInTheDocument()
  })

  it('er et spørsmål man kan vente med når løpet er nytt', async () => {
    const onClose = vi.fn()
    render(<PostmarkeringDialog nytt postmarkering={null} onSave={vi.fn()} onClose={onClose} />)
    expect(screen.getByRole('heading', { name: 'Hva står ute på postene?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ikke bestemt ennå' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('viser feilen når lagringen ikke går', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('Ingen plass på enheten.'))
    render(<PostmarkeringDialog postmarkering={null} onSave={onSave} onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'Lagre' })).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: /Ingenting i terrenget/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Lagre' }))
    expect(await screen.findByText('Ingen plass på enheten.')).toBeInTheDocument()
  })
})
