import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PassordDialog } from './PassordDialog'

const oppsett = (
  onLoggInn: (svar: Record<string, string>) => Promise<void> = vi.fn(async () => {}),
) => {
  const onClose = vi.fn()
  render(<PassordDialog onLoggInn={onLoggInn} onClose={onClose} />)
  return { onLoggInn, onClose, bruker: userEvent.setup() }
}

const felt = () => screen.getByLabelText('Passord')
const loggInn = () => screen.getByRole('button', { name: 'Logg inn' })

describe('PassordDialog', () => {
  it('spør bare om passord — det finnes ikke noe brukernavn', () => {
    oppsett()
    expect(screen.queryAllByRole('textbox', { hidden: true })).toHaveLength(0)
    expect(felt()).toHaveAttribute('type', 'password')
    // Passordforvalteren skal kjenne igjen feltet og tilby det den har lagret.
    expect(felt()).toHaveAttribute('autocomplete', 'current-password')
  })

  it('venter med å sende til det står noe i feltet', async () => {
    const { bruker } = oppsett()
    expect(loggInn()).toBeDisabled()

    await bruker.type(felt(), 'x')
    expect(loggInn()).toBeEnabled()
  })

  it('sender passordet slik det ble skrevet', async () => {
    const send = vi.fn(async () => {})
    const { bruker } = oppsett(send)

    await bruker.type(felt(), 'heimby1973heimby')
    await bruker.click(loggInn())
    expect(send).toHaveBeenCalledWith({ måte: 'passord', passord: 'heimby1973heimby' })
  })

  it('sender også på Enter, uten å måtte treffe knappen', async () => {
    const send = vi.fn(async () => {})
    const { bruker } = oppsett(send)

    await bruker.type(felt(), 'hemmelig{Enter}')
    expect(send).toHaveBeenCalledWith({ måte: 'passord', passord: 'hemmelig' })
  })

  it('viser feilen fra serveren og tømmer feltet', async () => {
    const send = vi.fn(async () => {
      throw new Error('Feil passord.')
    })
    const { bruker } = oppsett(send)

    await bruker.type(felt(), 'feil{Enter}')
    expect(await screen.findByText('Feil passord.')).toBeInTheDocument()
    // Tømt, så neste forsøk ikke blir en rettelse av det forrige på måfå.
    expect(felt()).toHaveValue('')
  })

  it('lar deg legge dialogen bort', async () => {
    // Appen virker uten server, og en avvist synkronisering skal ikke låse
    // kartet for den som står ute i skogen.
    const { onClose, bruker } = oppsett()
    await bruker.click(screen.getByRole('button', { name: 'Ikke nå' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('spør om brukernavn og passord når verten har valgt Eventor', async () => {
    const send = vi.fn(async () => {
      throw new Error('Feil brukernavn eller passord.')
    })
    const onClose = vi.fn()
    render(
      <PassordDialog
        onLoggInn={send}
        onClose={onClose}
        måter={[
          {
            id: 'eventor',
            navn: 'Eventor',
            hjelp: 'Logg inn med brukeren du har i Eventor.',
            felt: [
              { navn: 'brukernavn', etikett: 'Brukernavn i Eventor', type: 'text', autocomplete: 'username' },
              { navn: 'passord', etikett: 'Passord', type: 'password', autocomplete: 'current-password' },
            ],
          },
        ]}
      />,
    )
    const bruker = userEvent.setup()

    await bruker.type(screen.getByLabelText('Brukernavn i Eventor'), 'kari')
    // Begge feltene må være fylt ut.
    expect(loggInn()).toBeDisabled()
    await bruker.type(felt(), 'hemmelig{Enter}')
    expect(send).toHaveBeenCalledWith({ måte: 'eventor', brukernavn: 'kari', passord: 'hemmelig' })

    // Passordet tømmes etter en feil, brukernavnet står.
    expect(await screen.findByText('Feil brukernavn eller passord.')).toBeInTheDocument()
    expect(felt()).toHaveValue('')
    expect(screen.getByLabelText('Brukernavn i Eventor')).toHaveValue('kari')
  })
})
