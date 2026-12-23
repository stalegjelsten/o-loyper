import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Treningsbibliotek } from './Treningsbibliotek'
import type { Bibliotektrening } from '../lib/bibliotek'

const trening = (tittel: string, lagtUt: number, kode: string): Bibliotektrening => ({
  kode,
  tittel,
  beskrivelse: `Om ${tittel}`,
  lagtUt,
  hjelp: true,
  radius: 20,
  antall: 2,
  løyper: [
    { id: 'A', navn: 'Lang', lengde: 4200, poster: 12, ark: { bredde: 210, høyde: 297 } },
    { id: 'B', navn: 'Kort', lengde: 2100, poster: 7 },
  ],
})

describe('Treningsbiblioteket på startsida', () => {
  it('viser ingenting uten treninger', () => {
    const { container } = render(<Treningsbibliotek treninger={[]} serverUrl="https://x.no" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('viser koden, løypene og lenka til utskriften', () => {
    render(<Treningsbibliotek treninger={[trening('Kurver', 1, '123456')]} serverUrl="https://x.no/" />)
    expect(screen.getByRole('heading', { name: 'Treningsbiblioteket' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('Kurver'))
    expect(screen.getByLabelText('Koden er 123456')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Skriv ut/ })).toHaveAttribute('href', 'https://x.no/bibliotek/123456/A')
    expect(screen.getByText('Kartet er ikke tegnet ennå')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Resultater/ })).toHaveAttribute('href', 'https://x.no/lop/123456')
  })

  it('har søk når treningene er mange', () => {
    const mange = ['Kurver', 'Stier', 'Retning', 'Stup', 'Myr'].map((t, i) => trening(t, i, String(100000 + i)))
    render(<Treningsbibliotek treninger={mange} serverUrl="https://x.no" />)
    fireEvent.change(screen.getByLabelText('Søk i treningsbiblioteket'), { target: { value: 'stup' } })
    expect(screen.getByText('Stup')).toBeInTheDocument()
    expect(screen.queryByText('Kurver')).toBeNull()
  })
})
