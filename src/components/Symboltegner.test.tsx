import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Kartsymbol } from '../lib/trykk/symboljustering'
import { Symboltegner } from './Symboltegner'

const stein: Kartsymbol = {
  nummer: '206.0',
  navn: 'Stein',
  type: 1,
  deler: { symbol: [{ slag: 'prikk', farge: 1, diameter: 0.4, punkter: [[0, 0]] }] },
}
const farger = [
  { nummer: 1, navn: 'Svart', cmyk: [0, 0, 0, 100] as [number, number, number, number], orden: 0 },
  { nummer: 2, navn: 'Brun', cmyk: [0, 56, 100, 18] as [number, number, number, number], orden: 1 },
]

describe('Symboltegner', () => {
  it('endrer et element og gir bare tegningen som er ulik kartfila', () => {
    const onBruk = vi.fn()
    render(<Symboltegner symbol={stein} tegning={undefined} farger={farger} onBruk={onBruk} onLukk={() => {}} />)
    expect(screen.getByRole('button', { name: 'Bruk' })).toHaveProperty('disabled', true)
    fireEvent.click(screen.getByRole('button', { name: /Prikk, ⌀ 0,4 mm/ }))
    fireEvent.change(screen.getByLabelText('Diameter, millimeter'), { target: { value: '0.6' } })
    fireEvent.change(screen.getByDisplayValue('Svart'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Bruk' }))
    expect(onBruk).toHaveBeenCalledWith({ symbol: [{ slag: 'prikk', farge: 2, diameter: 0.6, punkter: [[0, 0]] }] })
  })

  it('angrer, sletter og går tilbake til kartfila', () => {
    const onBruk = vi.fn()
    render(<Symboltegner symbol={stein} tegning={undefined} farger={farger} onBruk={onBruk} onLukk={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /Prikk, ⌀/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Dupliser' }))
    expect(screen.getAllByRole('button', { name: /Prikk, ⌀/ })).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Angre' }))
    expect(screen.getAllByRole('button', { name: /Prikk, ⌀/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Prikk, ⌀/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Slett' }))
    expect(screen.getByText(/Ingen elementer/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Bruk' }))
    expect(onBruk).toHaveBeenLastCalledWith({ symbol: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Som i kartfila' }))
    expect(screen.getAllByRole('button', { name: /Prikk, ⌀/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Bruk' })).toHaveProperty('disabled', true)
  })
})
