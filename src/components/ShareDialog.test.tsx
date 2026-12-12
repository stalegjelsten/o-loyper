import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ShareDialog, type ShareDialogProps } from './ShareDialog'

function oppsett(over: Partial<ShareDialogProps> = {}) {
  const props: ShareDialogProps = {
    eventTitle: 'Sommercup 4',
    config: null,
    sync: { phase: 'klar', pending: 0 },
    onSaveConfig: vi.fn(async () => {}),
    onDel: vi.fn(async () => 'ABCD-EFGH'),
    onBliMed: vi.fn(async () => {}),
    onKobleFra: vi.fn(async () => {}),
    onSyncNow: vi.fn(),
    onClose: vi.fn(),
    ...over,
  }
  render(<ShareDialog {...props} />)
  return props
}

describe('deling uten lagret serveradresse', () => {
  it('lar arrangementet deles når appen har en adresse å falle tilbake på', async () => {
    // Det vanlige oppsettet: serveren serverer appen, og ingen har skrevet inn
    // noe. Før ble både «Del» og «Bli med» borte til adressen var lagret.
    const props = oppsett({ standard: { url: 'https://kart.example.no' } })

    expect(screen.queryByText(/trenger appen adressen til en server/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bli med' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Del «Sommercup 4»' }))
    expect(props.onDel).toHaveBeenCalled()
  })

  it('lager delelenka fra adressen appen faller tilbake på', async () => {
    // `setup` legger inn en utklippstavle testen kan lese fra.
    const bruker = userEvent.setup()
    oppsett({ shareCode: 'ABCD-EFGH', standard: { url: 'https://kart.example.no' } })

    await bruker.click(screen.getByRole('button', { name: 'Kopier delelenke' }))
    expect(await navigator.clipboard.readText()).toContain('https://kart.example.no')
  })

  it('ber om adressen når appen ikke har noen i det hele tatt', () => {
    oppsett()

    expect(screen.getByText(/trenger appen adressen til en server/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Del «/ })).not.toBeInTheDocument()
  })
})

describe('lagring på serveren uten deling', () => {
  it('tilbyr å lagre uten å dele når serveren kjenner brukerne', async () => {
    const onLagre = vi.fn(async () => 'ABCD-EFGH')
    const props = oppsett({
      standard: { url: 'https://kart.example.no' },
      brukerstyrt: true,
      onLagre,
    })

    await userEvent.setup().click(screen.getByRole('button', { name: 'Lagre på serveren' }))
    expect(onLagre).toHaveBeenCalled()
    expect(props.onDel).not.toHaveBeenCalled()
    expect(props.onSyncNow).toHaveBeenCalled()
  })

  it('viser ikke valget med det felles passordet', () => {
    oppsett({ standard: { url: 'https://kart.example.no' }, onLagre: vi.fn(async () => 'X') })
    expect(screen.queryByRole('button', { name: 'Lagre på serveren' })).not.toBeInTheDocument()
  })
})
