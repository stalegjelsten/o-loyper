// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'

afterEach(() => {
  cleanup()
})

describe('Dialog', () => {
  it('setter role="dialog" og aria-modal="true", og flytter og gjenoppretter fokus', () => {
    function Test() {
      const [åpen, setÅpen] = useState(false)
      return (
        <div>
          <button onClick={() => setÅpen(true)}>Åpne</button>
          {åpen && (
            <Dialog label="Eksempel" onClose={() => setÅpen(false)}>
              <button>Første</button>
              <button onClick={() => setÅpen(false)}>Lukk</button>
            </Dialog>
          )}
        </div>
      )
    }

    render(<Test />)
    const åpne = screen.getByRole('button', { name: 'Åpne' })
    åpne.focus()
    fireEvent.click(åpne)

    const dialog = screen.getByRole('dialog', { name: 'Eksempel' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Første' }))

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(åpne)
  })

  it('fanger Tab og Shift+Tab inne i dialogen', () => {
    render(
      <Dialog label="Felle" onClose={() => {}}>
        <button>En</button>
        <button>To</button>
      </Dialog>,
    )
    const en = screen.getByRole('button', { name: 'En' })
    const to = screen.getByRole('button', { name: 'To' })

    expect(document.activeElement).toBe(en)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(to)

    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(en)
  })

  it('lar Escape bare lukke øverste dialog når dialoger er stablet', () => {
    const lukkYtre = vi.fn()
    const lukkIndre = vi.fn()

    render(
      <Dialog label="Ytre" onClose={lukkYtre}>
        <button>Ytre knapp</button>
        <Dialog label="Indre" onClose={lukkIndre}>
          <button>Indre knapp</button>
        </Dialog>
      </Dialog>,
    )

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(lukkIndre).toHaveBeenCalledTimes(1)
    expect(lukkYtre).not.toHaveBeenCalled()
  })

  it('lukker ikke på Escape når lukkPåEscape eller lukkPåBakgrunn er false', () => {
    const lukk = vi.fn()
    const { rerender } = render(
      <Dialog label="Skjema" onClose={lukk} lukkPåEscape={false}>
        <button>Lagre</button>
      </Dialog>,
    )
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(lukk).not.toHaveBeenCalled()

    rerender(
      <Dialog label="Skjema" onClose={lukk} lukkPåBakgrunn={false}>
        <button>Lagre</button>
      </Dialog>,
    )
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(lukk).not.toHaveBeenCalled()
  })

  it('tar bare fokus ut av et skrivefelt på Escape i stedet for å lukke dialogen', () => {
    const lukk = vi.fn()
    render(
      <Dialog label="Søk" onClose={lukk}>
        <input aria-label="Søkefelt" />
        <button>Lukk</button>
      </Dialog>,
    )
    const felt = screen.getByLabelText('Søkefelt')
    felt.focus()
    expect(document.activeElement).toBe(felt)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(lukk).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(felt)

    // Neste Escape (når fokus ikke er i skrivefeltet) lukker.
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(lukk).toHaveBeenCalledTimes(1)
  })
})
