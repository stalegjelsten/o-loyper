import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { NivaguideDialog } from './Nivaguide'
import { NOF_ARRANGØR_URL } from '../lib/loypeniva'

describe('NivaguideDialog', () => {
  it('åpner på nivået løypa er lagt for, og bytter nivå', async () => {
    render(<NivaguideDialog start="C" løypenavn="Bane 2" onLukk={() => {}} />)
    expect(screen.getByRole('heading', { level: 3 }).textContent).toContain('C — Avansert begynner')
    expect(screen.getByText(/nivået til Bane 2/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'C' }).getAttribute('aria-pressed')).toBe('true')

    await userEvent.click(screen.getByRole('button', { name: 'B' }))
    expect(screen.getByRole('heading', { level: 3 }).textContent).toContain('B — Den kompetente løperen')

    await userEvent.click(screen.getByRole('button', { name: 'For alle nivåer' }))
    expect(screen.getByRole('heading', { name: 'Parautøvere' })).toBeTruthy()
  })

  it('lenker til Orienteringsforbundet', () => {
    render(<NivaguideDialog onLukk={() => {}} />)
    const lenke = screen.getByRole('link', { name: /orientering\.no/ })
    expect(lenke.getAttribute('href')).toBe(NOF_ARRANGØR_URL)
    expect(lenke.getAttribute('target')).toBe('_blank')
  })
})
