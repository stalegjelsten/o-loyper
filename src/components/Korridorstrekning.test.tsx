import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Korridorstrekning } from './Korridorstrekning'

afterEach(cleanup)

const poster = ['Start', '1', '2', '3', 'Mål'].map((navn) => ({ id: `id-${navn}`, navn }))
/** En vanlig løype: videre til hver av postene etter. */
const videre = (i: number) => poster.slice(i + 1).map((_, j) => poster.slice(i, i + j + 2).map((c) => c.id))

describe('Korridorstrekning', () => {
  it('lager en korridor med postene underveis inni', () => {
    const onLag = vi.fn()
    render(<Korridorstrekning poster={poster} videre={videre} onLag={onLag} />)
    fireEvent.change(screen.getByLabelText('Korridoren går fra'), { target: { value: '1' } })
    const til = screen.getByLabelText('Korridoren går til')
    expect([...til.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['2', '3', 'Mål'])
    // Uten noe annet valg er det ett strekk.
    fireEvent.click(screen.getByRole('button', { name: 'Lag korridor' }))
    expect(onLag).toHaveBeenLastCalledWith(['id-1', 'id-2'])
    fireEvent.change(til, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lag korridor' }))
    expect(onLag).toHaveBeenLastCalledWith(['id-1', 'id-2', 'id-3'])
  })

  it('kan ikke begynne i målet', () => {
    render(<Korridorstrekning poster={poster} videre={videre} onLag={() => {}} />)
    const fra = screen.getByLabelText('Korridoren går fra')
    expect([...fra.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Start', '1', '2', '3'])
  })

  it('viser ingenting uten strekk', () => {
    const { container } = render(<Korridorstrekning poster={poster.slice(0, 1)} videre={() => []} onLag={() => {}} />)
    expect(container.textContent).toBe('')
  })
})
