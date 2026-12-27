import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ForlatDialog } from './ForlatDialog'

describe('ForlatDialog', () => {
  it('går ut bare når det bekreftes', async () => {
    const onBekreft = vi.fn()
    const onAvbryt = vi.fn()
    render(<ForlatDialog onBekreft={onBekreft} onAvbryt={onAvbryt} />)
    await userEvent.click(screen.getByRole('button', { name: 'Til arrangementslista' }))
    expect(onBekreft).toHaveBeenCalledOnce()
    expect(onAvbryt).not.toHaveBeenCalled()
  })

  it('lover bare å komme tilbake hit når arrangementet åpnes her igjen', () => {
    const { rerender } = render(<ForlatDialog onBekreft={vi.fn()} onAvbryt={vi.fn()} />)
    expect(screen.getByText(/du kommer tilbake hit/)).toBeInTheDocument()
    rerender(<ForlatDialog tilbakeHit={false} onBekreft={vi.fn()} onAvbryt={vi.fn()} />)
    expect(screen.getByText('Arbeidet ditt er lagret.')).toBeInTheDocument()
  })

  it('har fokus på «Bli her», så et Enter ikke sender brukeren ut', () => {
    render(<ForlatDialog onBekreft={vi.fn()} onAvbryt={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Bli her' })).toHaveFocus()
  })

  it('lukkes med Esc, og tastene når ikke redigererne under', () => {
    const onAvbryt = vi.fn()
    const under = vi.fn()
    window.addEventListener('keydown', under)
    render(<ForlatDialog onBekreft={vi.fn()} onAvbryt={onAvbryt} />)
    fireEvent.keyDown(window, { key: 'Backspace' })
    fireEvent.keyDown(window, { key: 'Escape' })
    window.removeEventListener('keydown', under)
    expect(onAvbryt).toHaveBeenCalledOnce()
    expect(under).not.toHaveBeenCalled()
  })
})
