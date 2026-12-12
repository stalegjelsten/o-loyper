import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HjelpDialog, Omvisning } from './Hjelp'
import { HJELPEOMRÅDER, SKJERMHJELP, VEILEDNINGER } from '../lib/hjelp'
import { settArrangørsystem } from '../lib/arrangorsystem'

describe('veiledningene', () => {
  it('har unike id-er og hører til et kjent område', () => {
    const ider = VEILEDNINGER.map((v) => v.id)
    expect(new Set(ider).size).toBe(ider.length)
    const områder = new Set(HJELPEOMRÅDER.map((o) => o.id))
    for (const v of VEILEDNINGER) expect(områder.has(v.område)).toBe(true)
  })

  it('peker bare på gyldige CSS-velgere', () => {
    for (const v of VEILEDNINGER)
      for (const s of v.steg)
        if (s.mål) expect(() => document.querySelector(s.mål!), s.mål).not.toThrow()
  })
})

describe('skjermhjelpen', () => {
  it('har hjelp for hvert skjermbilde, og peker bare på veiledninger som finnes', () => {
    const ider = new Set(VEILEDNINGER.map((v) => v.id))
    for (const o of HJELPEOMRÅDER) {
      if (o.id === 'arrangement') continue
      const h = SKJERMHJELP[o.id]
      expect(h, o.id).toBeDefined()
      expect(h.kan.length, o.id).toBeGreaterThan(0)
      for (const id of h.veiledninger) expect(ider.has(id), id).toBe(true)
    }
  })
})

describe('HjelpDialog', () => {
  it('viser først hva man kan gjøre i skjermbildet', async () => {
    const onVis = vi.fn()
    render(<HjelpDialog område="løyper" onVis={onVis} onLukk={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Hjelp: Løyper' })).toBeInTheDocument()
    expect(screen.getByText('Sette ut poster, start og mål')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Vis meg: legg løypene' }))
    expect(onVis).toHaveBeenCalledWith(expect.objectContaining({ id: 'legg-løyper' }))
  })

  it('lar veiledningen leses der den ikke kan vises i appen', async () => {
    render(<HjelpDialog område="start" onLukk={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Les: bli med på et arrangement noen har delt' }))
    expect(
      screen.getByRole('heading', { name: 'Bli med på et arrangement noen har delt' }),
    ).toBeInTheDocument()
  })

  it('åpner en veiledning og kan vise den i appen', async () => {
    const onVis = vi.fn()
    render(<HjelpDialog område="løyper" onVis={onVis} onLukk={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /Legg løypene/ }))
    expect(screen.getByRole('heading', { name: 'Legg løypene' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Vis meg i appen' }))
    expect(onVis).toHaveBeenCalledWith(expect.objectContaining({ id: 'legg-løyper' }))
  })

  it('viser ikke omvisningen der det ikke er noe å peke på', () => {
    render(<HjelpDialog start="nytt-arrangement" onLukk={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Start et nytt arrangement' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Vis meg i appen' })).not.toBeInTheDocument()
  })
})

describe('det som hører til arrangørsystemet', () => {
  afterEach(() => settArrangørsystem(false))

  it('står ikke i hjelpen uten koblingen', () => {
    render(<HjelpDialog område="løyper" onLukk={vi.fn()} />)
    expect(screen.queryByText('Bruke kodene til enhetene klubben har')).not.toBeInTheDocument()
  })

  it('står der når serveren er koblet til arrangørsystemet', () => {
    settArrangørsystem(true)
    render(<HjelpDialog område="løyper" onLukk={vi.fn()} />)
    expect(screen.getByText('Bruke kodene til enhetene klubben har')).toBeInTheDocument()
  })

  it('tar også steget ut av veiledningen', () => {
    render(<HjelpDialog start="klasser-og-kontroll" onLukk={vi.fn()} />)
    expect(screen.queryByRole('heading', { name: 'Klasseplanen fra arrangørsystemet' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Klasser' })).toBeInTheDocument()
  })
})

describe('Omvisning', () => {
  it('går steg for steg og avslutter på det siste', async () => {
    const onFerdig = vi.fn()
    const v = VEILEDNINGER.find((x) => x.id === 'deling')!
    render(<Omvisning veiledning={v} onFerdig={onFerdig} />)
    expect(screen.getByText(`${v.tittel} · 1 av ${v.steg.length}`)).toBeInTheDocument()
    for (let i = 1; i < v.steg.length; i++)
      await userEvent.click(screen.getByRole('button', { name: 'Neste' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ferdig' }))
    expect(onFerdig).toHaveBeenCalled()
  })
})
