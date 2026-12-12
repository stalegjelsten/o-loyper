import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { OppgaveSeksjon, type OppgaveSeksjonProps } from './OppgaveSeksjon'
import type { Oppgave } from '../lib/oppgaver'
import { STEG, aktiveSteg } from '../lib/status'

const BATTERI = 'Batterinivået på postenheten er lest av'

function oppgave(over: Partial<Oppgave> & { id: string }): Oppgave {
  return {
    eventId: 'ev1',
    trinn: 'kontrollert',
    tekst: BATTERI,
    n: 0,
    at: '2026-08-22T10:00:00.000Z',
    ...over,
  }
}

function oppsett(over: Partial<OppgaveSeksjonProps> = {}) {
  const props: OppgaveSeksjonProps = {
    oppgaver: [],
    steg: STEG,
    onNy: vi.fn(),
    onEndre: vi.fn(),
    onFjern: vi.fn(),
    ...over,
  }
  render(<OppgaveSeksjon {...props} />)
  return props
}

/** Bolken som hører til ett trinn, funnet på overskriften sin. */
function bolk(overskrift: string | RegExp) {
  return screen.getByRole('heading', { name: overskrift }).closest('li')!
}

describe('hvem oppgavene skrives til', () => {
  it('skriver trinnet som en person, ikke som en status', () => {
    // Det er lettere å komme på hva prøveløperen bør se etter enn hva som hører
    // hjemme under ordet «prøveløpt».
    oppsett()
    expect(screen.getByText('Kontrolløren skal')).toBeInTheDocument()
    expect(screen.getByText('Prøveløperen skal')).toBeInTheDocument()
  })

  it('spør ikke om planlagt, som ingen gjør noe med', () => {
    oppsett()
    expect(screen.queryByText(/Planlagt/)).not.toBeInTheDocument()
  })

  it('utelater trinn arrangementet ikke har', () => {
    oppsett({ steg: aktiveSteg(['kontrollert']) })
    expect(screen.getByText('Kontrolløren skal')).toBeInTheDocument()
    expect(screen.queryByText('Prøveløperen skal')).not.toBeInTheDocument()
  })

  it('viser likevel et avslått trinn som har oppgaver liggende', () => {
    // Var den usynlig, ville oppgaven ligget og ventet på dagen noen slår
    // trinnet på igjen.
    oppsett({
      steg: aktiveSteg([]),
      oppgaver: [oppgave({ id: 'a', trinn: 'prøveløpt' })],
    })
    expect(screen.getByText('Prøveløperen skal')).toBeInTheDocument()
    expect(
      screen.getByText(/Trinnet er slått av for dette arrangementet/),
    ).toBeInTheDocument()
  })
})

describe('å skrive en oppgave', () => {
  it('legger den til på trinnet den ble skrevet under', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    const kontroll = bolk('Kontrolløren skal')
    await bruker.click(
      within(kontroll).getByRole('button', { name: '+ Nytt sjekkpunkt' }),
    )
    await bruker.type(
      within(kontroll).getByRole('textbox', { name: 'Nytt sjekkpunkt' }),
      'Sjekk at bukken står stødig',
    )
    await bruker.click(within(kontroll).getByRole('button', { name: 'Legg til' }))

    expect(props.onNy).toHaveBeenCalledWith(
      'kontrollert',
      'Sjekk at bukken står stødig',
    )
  })

  it('legger ikke til en tom oppgave', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    const kontroll = bolk('Kontrolløren skal')
    await bruker.click(
      within(kontroll).getByRole('button', { name: '+ Nytt sjekkpunkt' }),
    )
    expect(
      within(kontroll).getByRole('button', { name: 'Legg til' }),
    ).toBeDisabled()

    await bruker.click(within(kontroll).getByRole('button', { name: 'Avbryt' }))
    expect(props.onNy).not.toHaveBeenCalled()
  })

  it('tilbyr det folk faktisk glemmer, så lista ikke starter tom', async () => {
    // Et tomt felt med en pluss-knapp er en liste ingen fyller ut.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(
      within(bolk('Kontrolløren skal')).getByRole('button', {
        name: `+ ${BATTERI}`,
      }),
    )
    expect(props.onNy).toHaveBeenCalledWith('kontrollert', BATTERI)
  })

  it('tilbyr ikke et forslag som alt står i lista', () => {
    // Et trykk på det samme forslaget ville gitt to like linjer å huke av.
    oppsett({ oppgaver: [oppgave({ id: 'a' })] })
    expect(
      screen.queryByRole('button', { name: `+ ${BATTERI}` }),
    ).not.toBeInTheDocument()
  })
})

describe('å endre en oppgave som står der', () => {
  it('skriver den om på stedet', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ oppgaver: [oppgave({ id: 'a', tekst: 'Sjekk flagg' })] })

    await bruker.click(
      screen.getByRole('button', { name: 'Endre sjekkpunktet «Sjekk flagg»' }),
    )
    const felt = screen.getByRole('textbox', { name: 'Teksten på sjekkpunktet' })
    await bruker.clear(felt)
    await bruker.type(felt, 'Sjekk flagg og snor')
    await bruker.click(screen.getByRole('button', { name: 'Lagre' }))

    expect(props.onEndre).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a' }),
      'Sjekk flagg og snor',
    )
  })

  it('lar teksten stå urørt når redigeringen avbrytes', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ oppgaver: [oppgave({ id: 'a', tekst: 'Sjekk flagg' })] })

    await bruker.click(
      screen.getByRole('button', { name: 'Endre sjekkpunktet «Sjekk flagg»' }),
    )
    await bruker.type(
      screen.getByRole('textbox', { name: 'Teksten på sjekkpunktet' }),
      ' og snor',
    )
    await bruker.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(props.onEndre).not.toHaveBeenCalled()
    expect(screen.getByText('Sjekk flagg')).toBeInTheDocument()
  })

  it('sier hvem som skrev den, så klubben ser hvor lista kommer fra', () => {
    oppsett({ oppgaver: [oppgave({ id: 'a', by: 'Ståle G.' })] })
    expect(screen.getByText('Skrevet av Ståle G.')).toBeInTheDocument()
  })

  it('fjerner den som blir bedt om det', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ oppgaver: [oppgave({ id: 'a', tekst: 'Sjekk flagg' })] })

    await bruker.click(
      screen.getByRole('button', { name: 'Fjern sjekkpunktet «Sjekk flagg»' }),
    )
    expect(props.onFjern).toHaveBeenCalledWith('a')
  })
})

describe('rekkefølgen i lista', () => {
  it('følger den de er satt opp i, ikke den de kom inn i', () => {
    // En sjekkliste som stokker om på seg selv mellom to poster, er en liste
    // man begynner å lese på nytt hver gang.
    oppsett({
      oppgaver: [
        oppgave({ id: 'b', n: 1, tekst: 'Andre' }),
        oppgave({ id: 'a', n: 0, tekst: 'Første' }),
      ],
    })

    const rader = within(bolk('Kontrolløren skal')).getAllByRole('button', {
      name: /^Endre sjekkpunktet/,
    })
    expect(rader.map((r) => r.textContent)).toEqual(['Første', 'Andre'])
  })
})

describe('hvilke poster et sjekkpunkt gjelder', () => {
  it('avgrenser et punkt til start, og tilbake til alle', async () => {
    const bruker = userEvent.setup()
    const o = oppgave({ id: 'a', gjelder: 'post' })
    const onGjelder = vi.fn()
    oppsett({ oppgaver: [o], onGjelder })

    const valg = screen.getByRole('combobox', { name: /Gjelder for sjekkpunktet/ })
    expect(valg).toHaveValue('post')
    await bruker.selectOptions(valg, 'Start')
    expect(onGjelder).toHaveBeenCalledWith(o, { gjelder: 'start' })
    await bruker.selectOptions(valg, 'Alle')
    expect(onGjelder).toHaveBeenCalledWith(o, {})
  })

  it('avgrenser et punkt til postene med en tagg, også en ny', async () => {
    const bruker = userEvent.setup()
    const o = oppgave({ id: 'a' })
    const onGjelder = vi.fn()
    oppsett({ oppgaver: [o], onGjelder, kjenteTagger: ['Meldepost', 'Hardt underlag'] })

    const valg = screen.getByRole('combobox', { name: /Gjelder for sjekkpunktet/ })
    await bruker.selectOptions(valg, 'Hardt underlag')
    expect(onGjelder).toHaveBeenCalledWith(o, { tagg: 'Hardt underlag' })
    await bruker.selectOptions(valg, 'Ny tagg …')
    await bruker.type(screen.getByLabelText('Navnet på den nye taggen'), 'Trenger stige{Enter}')
    expect(onGjelder).toHaveBeenCalledWith(o, { tagg: 'Trenger stige' })
  })

  it('viser den valgte taggen, og holder punktene for enkeltposter utenfor', () => {
    oppsett({
      oppgaver: [
        oppgave({ id: 'a', tagg: 'meldepost' }),
        oppgave({ id: 'b', tekst: 'Bare post 31', post: 'c31' }),
      ],
      onGjelder: vi.fn(),
      kjenteTagger: ['Meldepost'],
    })
    expect(screen.getByRole('combobox', { name: /Gjelder for sjekkpunktet/ })).toHaveValue(
      'tagg:Meldepost',
    )
    expect(screen.queryByText('Bare post 31')).toBeNull()
    expect(screen.getByText(/1 sjekkpunkt gjelder en enkelt post/)).toBeTruthy()
  })
})
