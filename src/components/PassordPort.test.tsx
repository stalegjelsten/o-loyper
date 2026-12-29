import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Økt, ServerConfig } from '../lib/server'

const server = vi.hoisted(() => ({
  lytter: null as ((fra: ServerConfig) => void) | null,
  hentØkt: vi.fn<(config: ServerConfig) => Promise<Økt | null>>(),
}))

vi.mock('../lib/server', () => ({
  hentØkt: server.hentØkt,
  loggInn: vi.fn(),
  loggInnMedPassnøkkel: vi.fn(),
  nårIkkeInnlogget: (lytter: (fra: ServerConfig) => void) => {
    server.lytter = lytter
    return () => {
      server.lytter = null
    }
  },
}))

const { PassordPort, NYTT_FORSØK_MS } = await import('./PassordDialog')

const CONFIG = { url: 'https://loyper.example' } as ServerConfig

const EVENTOR: Økt = {
  innlogget: false,
  bruker: null,
  passkey: false,
  lokale: false,
  egetPassord: false,
  superadmin: { kan: false, til: null },
  kartfiler: false,
  mcp: null,
  måter: [
    {
      id: 'eventor',
      navn: 'Eventor',
      hjelp: 'Logg inn med brukeren du har i Eventor.',
      felt: [
        { navn: 'brukernavn', etikett: 'Brukernavn i Eventor', type: 'text', autocomplete: 'username' },
        { navn: 'passord', etikett: 'Passord', type: 'password', autocomplete: 'current-password' },
      ],
    },
  ],
}

/** Serveren avviser enheten, slik en synkronisering ville fått beskjed om. */
const avvis = () => act(async () => server.lytter?.(CONFIG))

beforeEach(() => server.hentØkt.mockReset())
afterEach(() => vi.useRealTimers())

describe('PassordPort', () => {
  it('ber ikke om passordet når serveren ikke sier hvordan man logger inn', async () => {
    // Slik ble det på en vert med Eventor: serveren lå nede da enheten ble
    // avvist, og dialogen spurte om et felles passord som ikke fantes.
    server.hentØkt.mockResolvedValue(null)
    render(<PassordPort />)
    await avvis()

    expect(await screen.findByText(/serveren svarer ikke/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Passord')).toBeNull()
  })

  it('viser innloggingen verten har valgt når serveren svarer igjen', async () => {
    server.hentØkt.mockResolvedValueOnce(null).mockResolvedValue(EVENTOR)
    render(<PassordPort />)
    await avvis()

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Prøv igjen' }))
    expect(await screen.findByLabelText('Brukernavn i Eventor')).toBeInTheDocument()
  })

  it('prøver igjen av seg selv', async () => {
    vi.useFakeTimers()
    server.hentØkt.mockResolvedValueOnce(null).mockResolvedValue(EVENTOR)
    render(<PassordPort />)
    await avvis()
    expect(screen.getByText(/serveren svarer ikke/)).toBeInTheDocument()

    await act(async () => vi.advanceTimersByTime(NYTT_FORSØK_MS))
    expect(screen.getByLabelText('Brukernavn i Eventor')).toBeInTheDocument()
  })

  it('lukker seg når enheten viser seg å være innlogget likevel', async () => {
    server.hentØkt.mockResolvedValueOnce(null).mockResolvedValue({ ...EVENTOR, innlogget: true })
    render(<PassordPort />)
    await avvis()

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Prøv igjen' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('spør om passordet når serveren er fra før måtene fantes', async () => {
    server.hentØkt.mockResolvedValue({ ...EVENTOR, måter: [] })
    render(<PassordPort />)
    await avvis()

    expect(await screen.findByLabelText('Passord')).toBeInTheDocument()
  })
})
