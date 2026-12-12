import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Kartsymboler } from './Kartsymboler'

const symboler = [
  { nummer: '101.0', navn: 'Høydekurve', type: 2, strek: 0.21 },
  { nummer: '202.0', navn: 'Skrent', type: 2, strek: 0.38, tagg: 0.62 },
]

describe('Kartsymboler', () => {
  it('viser og tar imot målene ved normens målestokk i et forstørret kart', () => {
    const onEndre = vi.fn()
    render(<Kartsymboler symboler={symboler} justering={{ '202.0': { tagg: 0.495, strek: 0.27 } }} onEndre={onEndre} />)
    const tagg = screen.getByLabelText(/Lengden på taggene for 202.0 Skrent/) as HTMLInputElement
    expect(tagg.value).toBe('0.33')
    expect((screen.getByLabelText(/Strekbredde for 202.0 Skrent/) as HTMLInputElement).value).toBe('0.18')
    fireEvent.change(tagg, { target: { value: '0.3' } })
    expect(onEndre).toHaveBeenLastCalledWith({ '202.0': { tagg: 0.45, strek: 0.27 } })
  })
})
