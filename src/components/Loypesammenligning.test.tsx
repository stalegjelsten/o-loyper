import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Loypesammenligning, type Løypekilde } from './Loypesammenligning'
import type { Control, EventData } from '../lib/types'

const post = (id: string, x: number, y: number): Control => ({
  id,
  kind: 'normal',
  code: id,
  x,
  y,
  descriptions: [],
})

const ev = (controls: Control[], ids: string[]): EventData => ({
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls,
  courses: [{ id: '1', name: 'Lang', controlIds: ids, lengthM: 4000 }],
})

const kilder: Løypekilde[] = [
  { id: 'b', navn: 'Versjon 2', merknad: 'I bruk', event: ev([post('31', 10, 10), post('33', 30, 0)], ['31', '33']) },
  { id: 'a', navn: 'Versjon 1', event: ev([post('31', 0, 0), post('32', 20, 0)], ['31', '32']) },
]

describe('Loypesammenligning', () => {
  it('lister endringene mellom versjonene, og løypa kan velges', () => {
    render(<Loypesammenligning kilder={kilder} fra="a" til="b" onClose={vi.fn()} />)
    expect(screen.getByText('Flyttet')).toBeTruthy()
    expect(screen.getAllByText('32').length).toBeGreaterThan(0)
    expect(screen.getByText('Fjernet')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Løype'), { target: { value: 'e:1' } })
    expect(screen.getByText(/Versjon 2: 2 poster · 4,0 km/)).toBeTruthy()
  })

  it('bytter om på versjonene', () => {
    render(<Loypesammenligning kilder={kilder} fra="a" til="b" onClose={vi.fn()} />)
    expect(screen.getByText('Versjon 1 → Versjon 2')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Bytt om på versjonene'))
    expect(screen.getByText('Versjon 2 → Versjon 1')).toBeTruthy()
  })
})
