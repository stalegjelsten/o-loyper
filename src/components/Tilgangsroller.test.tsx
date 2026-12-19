import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ArrangementerDialog } from './ArrangementerDialog'
import { BrukereDialog } from './BrukereDialog'
import { Tilgangsforesporsler } from './Tilgangsforesporsler'

/** Serveren svarer med `svar(sti, valg)` for hvert kall, og husker kallene. */
function server(svar: (sti: string, valg?: RequestInit) => unknown) {
  const kall = vi.fn((adresse: unknown, valg?: RequestInit) =>
    Promise.resolve(
      new Response(JSON.stringify(svar(new URL(String(adresse)).pathname, valg)), { status: 200 }),
    ),
  )
  vi.stubGlobal('fetch', kall)
  return kall
}

const config = { url: 'http://localhost:3000' }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('BrukereDialog', () => {
  const rad = (id: string, navn: string, rolle: string, fraKilde = 'medlem') => ({
    id,
    navn,
    kilde: 'eventor',
    brukernavn: null,
    rolle,
    fraKilde,
    kartarkiv: false,
    kartfiler: true,
    sistInne: 1,
  })
  const liste = {
    brukere: [
      rad('1', 'Kari Bruker', 'medlem'),
      rad('2', 'Ola Eventoradmin', 'admin', 'admin'),
      rad('3', 'Siri Sjef', 'superadmin', 'superadmin'),
    ],
    invitasjoner: [],
    lokale: false,
    medlemsliste: true,
  }

  it('lar rollen og kartarkivet endres, men ikke for superadministratoren', async () => {
    const kall = server(() => liste)
    render(<BrukereDialog config={config} megId="2" onClose={() => undefined} />)

    // Bare den vanlige brukeren har en rolle som kan velges.
    expect(await screen.findByLabelText('Rollen til Kari Bruker')).toBeTruthy()
    expect(screen.queryByLabelText('Rollen til Siri Sjef')).toBeNull()
    expect(screen.queryByLabelText('Rollen til Ola Eventoradmin')).toBeNull()
    expect(screen.getByText('Superadministrator')).toBeTruthy()
    expect(screen.getByText(/fra Eventor/)).toBeTruthy()
    // Uten egne brukere på serveren finnes ingen invitasjoner.
    expect(screen.queryByText('Inviter en bruker')).toBeNull()

    const velg = (navn: string) =>
      screen.getByLabelText(`Kartarkivet for ${navn}`) as HTMLSelectElement
    expect(
      ['Kari Bruker', 'Ola Eventoradmin', 'Siri Sjef'].map((n) => [velg(n).value, velg(n).disabled]),
    ).toEqual([
      ['ingen', false],
      ['last-ned', true],
      ['last-ned', true],
    ])
    const sendt = (kropp: unknown) =>
      kall.mock.calls.some(
        ([adresse, valg]) =>
          String(adresse).endsWith('/api/brukere/1') &&
          valg?.method === 'PUT' &&
          valg.body === JSON.stringify(kropp),
      )
    // «Bruke» gir kartarkivet uten kartfilene.
    fireEvent.change(velg('Kari Bruker'), { target: { value: 'bruk' } })
    await waitFor(() => expect(sendt({ kartarkiv: true, kartfiler: false })).toBe(true))
    fireEvent.change(velg('Kari Bruker'), { target: { value: 'last-ned' } })
    await waitFor(() => expect(sendt({ kartarkiv: true, kartfiler: true })).toBe(true))
  })
})

describe('ArrangementerDialog', () => {
  it('viser hvem som har tilgang, og sender en forespørsel', async () => {
    const arrangement = {
      id: 'a1',
      title: 'Sommercup',
      eventDate: '2026-07-01',
      updatedAt: '',
      folk: [{ brukerId: '9', navn: 'Lise Løypelegger', nivå: 'eier' }],
      nivå: null,
      bedt: false,
    }
    const slettet = {
      id: 'a2',
      title: 'Gammelt løp',
      eventDate: '2026-05-01',
      slettet: Date.UTC(2026, 11, 1),
      slettetAv: 'Anne Admin',
      slettes: Date.UTC(2026, 11, 31),
    }
    const kall = server((sti, valg) => ({
      arrangementer: [{ ...arrangement, bedt: valg?.method === 'POST' && !sti.endsWith('gjenopprett') }],
      papirkurv: sti.endsWith('gjenopprett') ? [] : [slettet],
      arrangørsystem: true,
    }))
    render(<ArrangementerDialog config={config} onClose={() => undefined} />)

    expect(await screen.findByText('Sommercup')).toBeTruthy()
    expect(screen.getByText(/Lise Løypelegger \(eier\)/)).toBeTruthy()
    fireEvent.click(screen.getByText('Be om tilgang'))
    fireEvent.change(screen.getByLabelText(/Melding til eierne/), { target: { value: 'Kartet' } })
    fireEvent.click(screen.getByText('Send forespørselen'))

    expect(await screen.findByText(/Venter på svar/)).toBeTruthy()
    expect(
      kall.mock.calls.some(
        ([adresse, valg]) =>
          String(adresse).endsWith('/api/arrangementer/a1/foresporsel') &&
          valg?.body === JSON.stringify({ melding: 'Kartet' }),
      ),
    ).toBe(true)

    // Papirkurven står nederst, og det som ligger der, kan gjenopprettes.
    expect(screen.getByText('Gammelt løp')).toBeTruthy()
    expect(screen.getByText(/av Anne Admin/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Gjenopprett Gammelt løp'))
    await waitFor(() => expect(screen.queryByText('Gammelt løp')).toBeNull())
    expect(
      kall.mock.calls.some(
        ([adresse, valg]) =>
          String(adresse).endsWith('/api/arrangementer/a2/gjenopprett') && valg?.method === 'POST',
      ),
    ).toBe(true)
  })
})

describe('Tilgangsforesporsler', () => {
  const forespørsel = {
    shareCode: 'ABCD-EFGH',
    title: 'Sommercup',
    eventDate: '2026-07-01',
    brukerId: '7',
    navn: 'Anne Admin',
    melding: 'Skal sjekke kartet',
    opprettet: 1,
  }

  it('spør eieren, og gir tilgangen med nivået som er valgt', async () => {
    const kall = server((_sti, valg) => ({
      forespørsler: valg?.method === 'POST' ? [] : [forespørsel],
    }))
    render(<Tilgangsforesporsler />)

    expect(await screen.findByText('Anne Admin')).toBeTruthy()
    expect(screen.getByText('Skal sjekke kartet')).toBeTruthy()
    fireEvent.click(screen.getByText('Gi tilgang'))

    await waitFor(() => expect(screen.queryByText('Anne Admin')).toBeNull())
    expect(
      kall.mock.calls.some(
        ([adresse, valg]) =>
          String(adresse).endsWith('/api/events/ABCD-EFGH/tilgangsforesporsler/7') &&
          valg?.body === JSON.stringify({ nivå: 'innsyn' }),
      ),
    ).toBe(true)
  })

  it('viser ingenting uten forespørsler, og lar «Senere» utsette', async () => {
    server(() => ({ forespørsler: [forespørsel] }))
    render(<Tilgangsforesporsler />)
    fireEvent.click(await screen.findByText('Senere'))
    expect(screen.queryByText('Anne Admin')).toBeNull()
  })
})
