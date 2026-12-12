import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Planvarsel } from './Planvarsel'
import type { Course } from '../lib/types'

const PLAN = {
  courses: [
    { name: 'Løype 1', classes: ['H 21-', 'H 17-20'] },
    { name: 'Løype 2', classes: ['D 21-'] },
  ],
}

const løype = (name: string, klasser?: string[]): Course => ({
  id: name,
  name,
  controlIds: [],
  lengthM: 0,
  klasser,
})

describe('Planvarsel', () => {
  it('er taus når fila stemmer med planen, og uten plan', () => {
    const { container, rerender } = render(
      <Planvarsel plan={PLAN} løyper={[løype('1', ['H21', 'H17-20']), løype('2', ['D21'])]} />,
    )
    expect(container).toBeEmptyDOMElement()
    rerender(<Planvarsel plan={null} løyper={[løype('1', ['X'])]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('nevner klassene og sier hvor planen endres', () => {
    render(<Planvarsel plan={PLAN} løyper={[løype('1', ['H21']), løype('2', ['D21', 'H17-20'])]} />)
    expect(screen.getByText('Løypefila stemmer ikke med klasseplanen')).toBeInTheDocument()
    expect(
      screen.getByText(
        'H 17-20 går «2» sammen med D21 i løypefila, men «Løype 1» sammen med H 21- i klasseplanen.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(/arrangørsystemet under Løyper → Klasser/)).toBeInTheDocument()
  })

  it('gir bare den milde merknaden når klassene ikke er fylt ut', () => {
    render(<Planvarsel plan={PLAN} løyper={[løype('Løype 1'), løype('Løype 2')]} />)
    expect(screen.queryByText('Løypefila stemmer ikke med klasseplanen')).toBeNull()
    expect(screen.getByText(/har ingen klasser i løypefila/)).toBeInTheDocument()
  })
})
