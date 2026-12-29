import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ControlSheet, DescriptionGrid, type ControlSheetProps } from './ControlSheet'
import { byggKartindeks } from '../lib/kartgjenkjenning'
import { STEG, aktiveSteg } from '../lib/status'
import type { Annotation } from '../lib/annotations'
import type { Oppgave } from '../lib/oppgaver'
import type { Control, ControlStatus } from '../lib/types'

const POST: Control = {
  id: 'c1',
  kind: 'normal',
  code: '31',
  x: 100,
  y: 200,
  descriptions: [
    { box: 'D', ref: '2.4' },
    { box: 'G', ref: '12.1NE' },
  ],
}

/** Stigen slik den var før trinnene før utsettingen kom til. */
const KORT_STIGE = aktiveSteg(['kontrollert', 'prøveløpt'])

function lapp(over: Partial<Annotation> = {}): Annotation {
  return {
    id: 'a1',
    eventId: 'e1',
    geometry: { kind: 'lapp', at: { x: 100, y: 200 } },
    text: 'Stubben er råtnet bort',
    controlId: 'c1',
    at: '2026-06-12T14:22:00.000Z',
    by: 'Ståle G.',
    status: 'åpen',
    replies: [],
    ...over,
  }
}

function grunnprops(): ControlSheetProps {
  return {
    control: POST,
    status: undefined,
    steg: STEG,
    // Ingen oppgaver som standard: de aller fleste arrangementer har ingen, og
    // prøvene på stigen skal prøve stigen. Sjekklista har sine egne prøver.
    oppgaver: [],
    annotations: [],
    moved: false,
    moveMode: false,
    // Av som standard her, slik at prøvene på stigen prøver stigen. Streng
    // modus har sine egne prøver lenger nede.
    strengModus: false,
    // Kravet om en annen kontrollør er av som standard her, av samme grunn som
    // streng modus: prøvene på stigen skal prøve stigen. Kravet har sine egne
    // prøver lenger nede.
    kjenteNavn: [],
    onTildel: vi.fn(),
    annenKrav: {
      krav: [],
      signatur: 'Ståle G.',
      forbi: 0,
      onForbi: vi.fn(),
      onSlåAv: vi.fn(),
    },
    onToggleMove: vi.fn(),
    onResetPosition: vi.fn(),
    onResetDescriptions: vi.fn(),
    onSetState: vi.fn(),
    onEditDescriptions: vi.fn(),
    onEditCode: vi.fn(),
    onUtstyr: vi.fn(),
    onAvkryss: vi.fn(),
    onAvkryssAlle: vi.fn(),
    // Åpen her, slik den står på en bred skjerm: prøvene på beskrivelsen,
    // ansvaret og utstyret skal prøve dem, ikke folden. Den har sine egne.
    åpenMer: true,
    onNyLapp: vi.fn(),
    onOpenLapp: vi.fn(),
    onClose: vi.fn(),
  }
}

function oppsett(over: Partial<ControlSheetProps> = {}) {
  const props: ControlSheetProps = { ...grunnprops(), ...over }
  const { rerender } = render(<ControlSheet {...props} />)
  return {
    ...props,
    /** Samme panel, med en annen post under — slik det skjer i kartet. */
    byttPost: (control: Control) =>
      rerender(<ControlSheet {...props} control={control} />),
  }
}

describe('beskrivelse rettet i felt', () => {
  it('tilbakestiller en beskrivelse som er endret', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      status: {
        controlId: 'c1',
        state: 'planlagt',
        descriptions: [{ box: 'D', ref: '1.3' }],
      },
    })
    await bruker.click(
      screen.getByRole('button', { name: 'Tilbakestill beskrivelsen' }),
    )
    expect(props.onResetDescriptions).toHaveBeenCalled()
  })

  it('tilbyr ingen tilbakestilling når beskrivelsen er som i fila', () => {
    // Samme kolonner i en annen rekkefølge er ingen endring.
    oppsett({
      status: {
        controlId: 'c1',
        state: 'planlagt',
        descriptions: [
          { box: 'G', ref: '12.1NE' },
          { box: 'D', ref: '2.4' },
        ],
      },
    })
    expect(
      screen.queryByRole('button', { name: 'Tilbakestill beskrivelsen' }),
    ).not.toBeInTheDocument()
  })
})

describe('kolonnene i postbeskrivelsen', () => {
  it('navngir hver kolonne, ikke bare bokstaven', () => {
    oppsett()
    // Bokstaven alene sier ingenting for den som ikke kan beskrivelsesarket
    // utenat, så navnet skal stå der også.
    expect(screen.getByText('Objekt')).toBeInTheDocument()
    expect(screen.getByText('Plassering')).toBeInTheDocument()
    expect(screen.getByText('Utseende')).toBeInTheDocument()
  })

  it('gir hjelpemidler det fulle navnet på kolonnen', () => {
    oppsett()
    expect(
      screen.getByRole('button', { name: /Objektet, kolonne D/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Postenhetens plassering, kolonne G/ }),
    ).toBeInTheDocument()
  })

  it('sier fra når en kolonne er tom', () => {
    oppsett()
    expect(
      screen.getByRole('button', { name: /kolonne H, tom/ }),
    ).toBeInTheDocument()
  })
})

describe('statusen', () => {
  it('tilbyr det første trinnet når ingen har rørt posten', () => {
    oppsett()
    expect(
      screen.getByRole('button', { name: 'Merk som sjekket' }),
    ).toBeInTheDocument()
    // Ett trinn av gangen: det som ligger lenger fram står ikke som knapp.
    expect(
      screen.queryByRole('button', { name: 'Merk som kontrollert' }),
    ).not.toBeInTheDocument()
  })

  it('går rett til utsetting når trinnene før er slått av', () => {
    // Poenget med å kunne slå av trinn: den som setter ut skal ikke måtte
    // trykke seg forbi arbeid arrangementet ikke har.
    oppsett({ steg: KORT_STIGE })
    expect(
      screen.getByRole('button', { name: 'Merk som utsatt' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Merk som sjekket' }),
    ).not.toBeInTheDocument()
  })

  it('tilbyr neste trinn på stigen, ett av gangen', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ status: { controlId: 'c1', state: 'utsatt' } })

    const knapp = screen.getByRole('button', { name: 'Merk som kontrollert' })
    expect(
      screen.queryByRole('button', { name: 'Merk som prøveløpt' }),
    ).not.toBeInTheDocument()

    await bruker.click(knapp)
    expect(props.onSetState).toHaveBeenCalledWith('kontrollert')
  })

  it('lar en kontrollert post bli prøveløpt', () => {
    oppsett({ status: { controlId: 'c1', state: 'kontrollert' } })
    expect(
      screen.getByRole('button', { name: 'Merk som prøveløpt' }),
    ).toBeInTheDocument()
  })

  it('gir ikke det siste trinnet noen vei videre', () => {
    oppsett({ status: { controlId: 'c1', state: 'innhentet' } })
    expect(
      screen.queryByRole('button', { name: /^Merk som/ }),
    ).not.toBeInTheDocument()
  })

  it('angrer ett trinn, ikke hele utsettingen', async () => {
    // Den som har prøveløpt en post og ser at kontrollen ikke var gjort, skal
    // ikke måtte krysse av posten som utsatt på nytt for å rette det.
    const bruker = userEvent.setup()
    const props = oppsett({ status: { controlId: 'c1', state: 'prøveløpt' } })

    await bruker.click(screen.getByRole('button', { name: 'Angre prøveløping' }))
    expect(props.onSetState).toHaveBeenCalledWith('kontrollert')
  })

  it('hopper over trinn som er slått av, både fram og tilbake', async () => {
    // Merkinga er slått av, men posten står på den — den ble krysset av før
    // trinnet forsvant, eller den kom inn fra en i laget som har det på. Da må
    // det finnes en vei videre og en vei tilbake likevel.
    const bruker = userEvent.setup()
    const props = oppsett({
      steg: KORT_STIGE,
      status: { controlId: 'c1', state: 'merket' },
    })

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    expect(props.onSetState).toHaveBeenCalledWith('utsatt')

    await bruker.click(screen.getByRole('button', { name: 'Angre merking' }))
    expect(props.onSetState).toHaveBeenCalledWith('planlagt')
  })

  it('gjentar ikke statusen i tekst under stigen', () => {
    // Statusen står markert i stigen. Sto ordet også på linja under, leste man
    // det samme to ganger uten at den andre gangen la noe til — og har ingen
    // rørt posten, er det ingenting å fortelle om hvem eller når.
    oppsett()
    expect(screen.queryByText('Planlagt', { selector: 'p' })).toBeNull()
  })

  it('viser hvem som endret statusen sist, og når', () => {
    oppsett({
      status: {
        controlId: 'c1',
        state: 'kontrollert',
        at: '2026-06-12T14:22:00.000Z',
        by: 'Ståle G.',
      },
    })
    expect(screen.getByText(/^Sist endret/)).toHaveTextContent('av Ståle G.')
  })
})

/** Stigen ligger bak «Endre trinn»: til vanlig er trinnene bare en visning. */
async function åpneStigen() {
  await userEvent.setup().click(screen.getByRole('button', { name: 'Endre trinn' }))
  return screen.getByRole('group', { name: 'Framdrift' })
}

describe('stigen', () => {
  const stige = () => screen.getByRole('group', { name: 'Framdrift' })

  it('viser ikke trinnene som knapper før man ber om det', () => {
    // Åtte små knapper som hver hoppet rett til trinnet, var ett feiltrykk
    // med hanske unna en post som så utsatt ut.
    oppsett({ status: { controlId: 'c1', state: 'merket' } })
    expect(screen.queryByRole('group', { name: 'Framdrift' })).toBeNull()
    expect(screen.getByRole('img', { name: '2 av 7 trinn gjort' })).toBeInTheDocument()
    expect(screen.getByText('Merket')).toBeInTheDocument()
  })

  it('lukker stigen igjen når et trinn er valgt', async () => {
    const bruker = userEvent.setup()
    oppsett()
    await bruker.click(within(await åpneStigen()).getByRole('button', { name: 'Sjekket' }))
    expect(screen.queryByRole('group', { name: 'Framdrift' })).toBeNull()
  })

  it('viser bare trinnene arrangementet bruker', async () => {
    oppsett({ steg: KORT_STIGE })
    await åpneStigen()
    const knapper = within(stige())
      .getAllByRole('button')
      .map((b) => b.textContent)

    expect(knapper).toEqual([
      'Planlagt',
      'Satt ut',
      'Post kontrollert',
      'Prøveløpt',
    ])
  })

  it('markerer trinnet posten står på', async () => {
    oppsett({ status: { controlId: 'c1', state: 'merket' } })
    await åpneStigen()
    expect(within(stige()).getByRole('button', { name: 'Merket' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('lar flere trinn krysses av med ett trykk', async () => {
    // Den som har gjort både sjekk og merking i samme slengen skal slippe å
    // trykke seg gjennom trinnene ett etter ett for å si det.
    const bruker = userEvent.setup()
    const props = oppsett()

    await åpneStigen()
    await bruker.click(
      within(stige()).getByRole('button', { name: 'Merke kontrollert' }),
    )
    expect(props.onSetState).toHaveBeenCalledWith('merke-kontrollert')
  })
})

describe('ansvaret for et trinn', () => {
  const JENS = 'Jens H.'
  const KARI = 'Kari N.'

  const seksjon = () =>
    screen.getByText('Ansvar').closest('.tildeling') as HTMLElement

  it('sier at ingen har fått posten når ingen har det', () => {
    // Det vanlige, og det skal se helt greit ut: en post uten tildeling er en
    // post hvem som helst kan ta.
    oppsett()
    expect(
      screen.getByText(/Ingen har fått ansvar for denne posten/),
    ).toBeInTheDocument()
  })

  it('viser hvem som har hvilken oppgave, i bydeform', () => {
    oppsett({
      status: {
        controlId: 'c1',
        state: 'utsatt',
        tildelt: { prøveløpt: JENS, innhentet: KARI },
      },
    })
    // Statusen over står i fortid; en oppgave er ikke gjort ennå.
    expect(within(seksjon()).getByText('Prøveløp post')).toBeInTheDocument()
    expect(within(seksjon()).getByText('Ta inn post')).toBeInTheDocument()
    expect(within(seksjon()).getByText(JENS)).toBeInTheDocument()
    expect(within(seksjon()).getByText(KARI)).toBeInTheDocument()
  })

  it('merker det som er ditt', () => {
    oppsett({
      status: { controlId: 'c1', state: 'utsatt', tildelt: { prøveløpt: JENS } },
      annenKrav: {
        krav: [],
        signatur: JENS,
        forbi: 0,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
      },
    })
    expect(within(seksjon()).getByText('din')).toBeInTheDocument()
  })

  it('merker ikke et trinn du alt har gjort', () => {
    oppsett({
      status: {
        controlId: 'c1',
        state: 'prøveløpt',
        tildelt: { prøveløpt: JENS },
      },
      annenKrav: {
        krav: [],
        signatur: JENS,
        forbi: 0,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
      },
    })
    // Navnet står fortsatt — «hvem hadde ansvaret» overlever at arbeidet er
    // gjort — men det venter ikke lenger på deg.
    expect(within(seksjon()).getByText(JENS)).toBeInTheDocument()
    expect(within(seksjon()).queryByText('din')).not.toBeInTheDocument()
  })

  it('gir en oppgave til noen', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ kjenteNavn: [JENS, KARI] })

    await bruker.click(screen.getByRole('button', { name: 'Fordel' }))
    await bruker.selectOptions(screen.getByLabelText('Oppgave'), 'prøveløpt')
    await bruker.type(screen.getByLabelText('Hvem'), JENS)
    await bruker.click(screen.getByRole('button', { name: 'Gi' }))

    expect(props.onTildel).toHaveBeenCalledWith('prøveløpt', JENS)
  })

  it('lar deg ta posten selv med ett trykk', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      annenKrav: {
        krav: [],
        signatur: KARI,
        forbi: 0,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
      },
    })

    await bruker.click(screen.getByRole('button', { name: 'Fordel' }))
    await bruker.click(screen.getByRole('button', { name: 'Meg' }))
    await bruker.click(screen.getByRole('button', { name: 'Gi' }))

    expect(props.onTildel).toHaveBeenCalledWith(expect.any(String), KARI)
  })

  it('frigir en oppgave igjen', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      status: { controlId: 'c1', state: 'utsatt', tildelt: { prøveløpt: JENS } },
    })

    await bruker.click(
      screen.getByRole('button', { name: 'Fjern oppgaven «Prøveløp post»' }),
    )

    expect(props.onTildel).toHaveBeenCalledWith('prøveløpt', undefined)
  })

  it('gir ingenting bort på et tomt navn', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: 'Fordel' }))
    expect(screen.getByRole('button', { name: 'Gi' })).toBeDisabled()
    expect(props.onTildel).not.toHaveBeenCalled()
  })

  it('tilbyr bare oppgavene arrangementet har', async () => {
    const bruker = userEvent.setup()
    oppsett({ steg: KORT_STIGE })

    await bruker.click(screen.getByRole('button', { name: 'Fordel' }))
    const valg = within(screen.getByLabelText('Oppgave')).getAllByRole('option')
    // Planlagt er der posten står før noen har rørt den, ikke et stykke arbeid
    // å gi bort — det er løypeleggerens eget.
    expect(valg.map((o) => o.textContent)).not.toContain('Planlagt')
    expect(valg.map((o) => o.textContent)).not.toContain('Sett ut merkebånd')
  })
})

describe('kontrollen skal gjøres av en annen', () => {
  const KARI = 'Kari N.'
  const OLA = 'Ola D.'

  const dialog = () =>
    screen.getByRole('dialog', { name: 'Kontrollen skal gjøres av en annen' })
  const ingenDialog = () =>
    screen.queryByRole('dialog', {
      name: 'Kontrollen skal gjøres av en annen',
    })

  /**
   * En post som er satt ut, på et arrangement som vil ha en annen på
   * kontrollen. `av` er den som satte den ut; `du` er den som sitter med
   * telefonen nå.
   */
  function utsattAv(
    av: string,
    du: string,
    over: Partial<ControlSheetProps> = {},
  ) {
    return oppsett({
      steg: KORT_STIGE,
      status: {
        controlId: 'c1',
        state: 'utsatt',
        utført: { utsatt: { by: av, at: '2026-08-14T14:20:00.000Z' } },
      },
      ...over,
      annenKrav: {
        krav: ['kontrollert'],
        signatur: du,
        forbi: 0,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
        ...over.annenKrav,
      },
    })
  }

  it('sier fra under knappen før den trykkes', () => {
    // En knapp som ser vanlig ut og så protesterer, er en knapp man trykker to
    // ganger.
    utsattAv(KARI, KARI)
    expect(
      screen.getByText(/Kontrollen skal gjøres av en annen/),
    ).toBeInTheDocument()
  })

  it('sier når du gjorde arbeidet, ikke bare at du gjorde det', () => {
    // Et tidspunkt gjør beskjeden til en opplysning framfor en irettesettelse:
    // «du satte ut denne posten 14:20» er noe man kan ha glemt.
    utsattAv(KARI, KARI)
    expect(screen.getByText(/Du satte ut denne posten/)).toBeInTheDocument()
  })

  it('sier ingenting når en annen satte ut posten', () => {
    utsattAv(KARI, OLA)
    expect(
      screen.queryByText(/skal gjøres av en annen/),
    ).not.toBeInTheDocument()
  })

  it('sier ingenting når arrangementet ikke krever det', () => {
    utsattAv(KARI, KARI, {
      annenKrav: {
        krav: [],
        signatur: KARI,
        forbi: 0,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
      },
    })
    expect(
      screen.queryByText(/skal gjøres av en annen/),
    ).not.toBeInTheDocument()
  })

  it('sier ingenting om en post fra før appen førte hvem som gjorde hva', () => {
    // Statusen kom fra en eldre utgave, eller fra en telefon i laget som ikke
    // har oppdatert. Da skal appen tie framfor å gjette.
    oppsett({
      steg: KORT_STIGE,
      status: { controlId: 'c1', state: 'utsatt' },
      annenKrav: {
        krav: ['kontrollert'],
        signatur: KARI,
        forbi: 0,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
      },
    })
    expect(
      screen.queryByText(/skal gjøres av en annen/),
    ).not.toBeInTheDocument()
  })

  it('spør én gang før avkryssingen', async () => {
    const bruker = userEvent.setup()
    const props = utsattAv(KARI, KARI)

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )

    expect(props.onSetState).not.toHaveBeenCalled()
    expect(dialog()).toBeInTheDocument()
  })

  it('slipper alltid gjennom', async () => {
    // Aldri en sperre: en person alene i skogen skal ikke hindres av appen i å
    // skrive ned det hen faktisk har gjort.
    const bruker = userEvent.setup()
    const props = utsattAv(KARI, KARI)

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    await bruker.click(
      within(dialog()).getByRole('button', {
        name: 'Merk som kontrollert likevel',
      }),
    )

    expect(props.onSetState).toHaveBeenCalledWith('kontrollert')
    expect(props.annenKrav.onForbi).toHaveBeenCalled()
    expect(ingenDialog()).not.toBeInTheDocument()
  })

  it('krysser ikke av når man avbryter', async () => {
    const bruker = userEvent.setup()
    const props = utsattAv(KARI, KARI)

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    await bruker.click(within(dialog()).getByRole('button', { name: 'Avbryt' }))

    expect(props.onSetState).not.toHaveBeenCalled()
    expect(ingenDialog()).not.toBeInTheDocument()
  })

  it('spør også når kontrollen velges i stigen', async () => {
    // Den store knappen er ikke den eneste veien fram.
    const bruker = userEvent.setup()
    const props = utsattAv(KARI, KARI)

    await bruker.click(
      within(await åpneStigen()).getByRole(
        'button',
        { name: 'Post kontrollert' },
      ),
    )

    expect(props.onSetState).not.toHaveBeenCalled()
    expect(dialog()).toBeInTheDocument()
  })

  it('stopper ikke den som angrer sin egen kontroll', async () => {
    const bruker = userEvent.setup()
    const props = utsattAv(KARI, KARI, {
      status: {
        controlId: 'c1',
        state: 'kontrollert',
        utført: {
          utsatt: { by: KARI, at: '2026-08-14T14:20:00.000Z' },
          kontrollert: { by: KARI, at: '2026-08-14T15:00:00.000Z' },
        },
      },
    })

    await bruker.click(screen.getByRole('button', { name: 'Angre kontroll' }))

    expect(props.onSetState).toHaveBeenCalledWith('utsatt')
    expect(ingenDialog()).not.toBeInTheDocument()
  })

  it('spør om dette før den ber om koden', async () => {
    // Koden er beviset på at du står her. Det er lite vits i å taste den for en
    // kontroll som skulle vært en annens.
    const bruker = userEvent.setup()
    utsattAv(KARI, KARI, { strengModus: true })

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )

    expect(dialog()).toBeInTheDocument()
    expect(
      screen.queryByRole('dialog', { name: 'Tast postkoden' }),
    ).not.toBeInTheDocument()
  })

  it('ber om koden etterpå, når begge deler gjelder', async () => {
    const bruker = userEvent.setup()
    utsattAv(KARI, KARI, { strengModus: true })

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    await bruker.click(
      within(dialog()).getByRole('button', {
        name: 'Merk som kontrollert likevel',
      }),
    )

    expect(
      screen.getByRole('dialog', { name: 'Tast postkoden' }),
    ).toBeInTheDocument()
  })

  it('tilbyr ikke veien ut med én gang', async () => {
    const bruker = userEvent.setup()
    utsattAv(KARI, KARI)

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )

    expect(
      within(dialog()).queryByRole('button', {
        name: 'Vi er alene — slå av kravet',
      }),
    ).not.toBeInTheDocument()
  })

  it('tilbyr å slå kravet av etter andre gang', async () => {
    // To ganger er ikke en glipp — det er et lite løp der én person gjør alt —
    // og da skal appen gi seg framfor å spørre på hver eneste post.
    const bruker = userEvent.setup()
    const props = utsattAv(KARI, KARI, {
      annenKrav: {
        krav: ['kontrollert'],
        signatur: KARI,
        forbi: 2,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
      },
    })

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    await bruker.click(
      within(dialog()).getByRole('button', {
        name: 'Vi er alene — slå av kravet',
      }),
    )

    expect(props.annenKrav.onSlåAv).toHaveBeenCalledWith('kontrollert')
    // Og avkryssingen den som trykket ba om, går gjennom i samme håndgrep.
    expect(props.onSetState).toHaveBeenCalledWith('kontrollert')
  })
})

describe('streng modus', () => {
  const dialog = () => screen.getByRole('dialog', { name: 'Tast postkoden' })

  /** Taster en kode på sifferpanelet og trykker OK. */
  async function tast(bruker: ReturnType<typeof userEvent.setup>, kode: string) {
    for (const siffer of kode) {
      await bruker.click(screen.getByRole('button', { name: siffer }))
    }
    await bruker.click(screen.getByRole('button', { name: 'OK' }))
  }

  /** Streng modus, og en stige der utsetting er første trinn. */
  function strengt(over: Partial<ControlSheetProps> = {}) {
    return oppsett({ strengModus: true, steg: KORT_STIGE, ...over })
  }

  it('ber om koden framfor å krysse av med én gang', async () => {
    const bruker = userEvent.setup()
    const props = strengt()

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))

    expect(props.onSetState).not.toHaveBeenCalled()
    expect(dialog()).toBeInTheDocument()
  })

  it('viser ikke koden mens den skal tastes', async () => {
    const bruker = userEvent.setup()
    strengt()
    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))

    // Hele poenget: en sjekk man kan lese svaret på er ingen sjekk. Panelet
    // under dekkes av dialogen, og dialogen selv sier ingenting om koden.
    expect(within(dialog()).queryByText('31')).not.toBeInTheDocument()
  })

  it('krysser av når koden stemmer', async () => {
    const bruker = userEvent.setup()
    const props = strengt()

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    await tast(bruker, '31')

    expect(props.onSetState).toHaveBeenCalledWith('utsatt', undefined)
    expect(
      screen.queryByRole('dialog', { name: 'Tast postkoden' }),
    ).not.toBeInTheDocument()
  })

  it('krever koden også ved kontroll', async () => {
    const bruker = userEvent.setup()
    const props = strengt({ status: { controlId: 'c1', state: 'utsatt' } })

    await bruker.click(screen.getByRole('button', { name: 'Merk som kontrollert' }))
    expect(props.onSetState).not.toHaveBeenCalled()

    await tast(bruker, '31')
    expect(props.onSetState).toHaveBeenCalledWith('kontrollert', undefined)
  })

  it('krever ingen kode av trinnene før utsettingen', async () => {
    // Enheten henger ikke der ennå, så det finnes ingen kode å taste. Et krav
    // vi ikke kan oppfylle ville bare stengt trinnene ute.
    const bruker = userEvent.setup()
    const props = oppsett({ strengModus: true })

    await bruker.click(screen.getByRole('button', { name: 'Merk som sjekket' }))
    expect(props.onSetState).toHaveBeenCalledWith('sjekket')
  })

  it('avviser feil kode uten å røpe den riktige', async () => {
    const bruker = userEvent.setup()
    const props = strengt()

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    await tast(bruker, '13')

    expect(props.onSetState).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('«13» er ikke koden')
    expect(within(dialog()).queryByText('31')).not.toBeInTheDocument()
  })

  it('lar den som står ved posten rette koden enheten faktisk har', async () => {
    // Løypefila tar ikke alltid rett, og da er det koden i skogen som gjelder.
    // Statusen og koden må settes i én oppdatering, ellers visker den ene ut
    // den andre.
    const bruker = userEvent.setup()
    const props = strengt()

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    await tast(bruker, '13')
    await bruker.click(screen.getByRole('button', { name: /Enheten har «13»/ }))

    expect(props.onSetState).toHaveBeenCalledWith('utsatt', '13')
  })

  it('gir et vanlig felt når koden har bokstaver', async () => {
    const bruker = userEvent.setup()
    const props = strengt({ control: { ...POST, code: '31A' } })

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    // Et sifferpanel ville gjort bokstavkoder umulige å krysse av.
    await bruker.type(
      screen.getByRole('textbox', { name: 'Koden på enheten' }),
      '31a',
    )
    await bruker.click(screen.getByRole('button', { name: 'OK' }))

    expect(props.onSetState).toHaveBeenCalledWith('utsatt', undefined)
  })

  it('krever ingen kode av poster som ikke har en', async () => {
    // Start, mål og passeringspunkter har ingen kode på enheten å taste.
    const bruker = userEvent.setup()
    const props = strengt({ control: { ...POST, kind: 'start', code: undefined } })

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    expect(props.onSetState).toHaveBeenCalledWith('utsatt')
  })

  it('lar prøveløping gå rett gjennom', async () => {
    // Prøveløperen har funnet posten fra løypa, og har alt bevist det som er å
    // bevise.
    const bruker = userEvent.setup()
    const props = strengt({ status: { controlId: 'c1', state: 'kontrollert' } })

    await bruker.click(screen.getByRole('button', { name: 'Merk som prøveløpt' }))
    expect(props.onSetState).toHaveBeenCalledWith('prøveløpt')
  })

  it('stenger ikke angring og problem bak koden', async () => {
    // Det ville vært bakvendt å kreve at man står ved posten for å ta tilbake
    // en avkryssing eller si fra om at noe er galt.
    const bruker = userEvent.setup()
    const props = strengt({ status: { controlId: 'c1', state: 'kontrollert' } })

    await bruker.click(screen.getByRole('button', { name: 'Angre kontroll' }))
    expect(props.onSetState).toHaveBeenCalledWith('utsatt')

    await bruker.click(screen.getByRole('button', { name: 'Problem' }))
    await bruker.click(screen.getByRole('button', { name: 'Meld problem' }))
    expect(props.onSetState).toHaveBeenCalledWith('problem')
  })

  it('krever ingen kode for å gå ned et trinn i stigen', async () => {
    // Å ta tilbake en avkryssing bekrefter ingenting, og skal derfor gå like
    // greit fra stigen som fra angreknappen.
    const bruker = userEvent.setup()
    const props = strengt({ status: { controlId: 'c1', state: 'kontrollert' } })

    await bruker.click(
      within(await åpneStigen()).getByRole(
        'button',
        { name: 'Satt ut' },
      ),
    )
    expect(props.onSetState).toHaveBeenCalledWith('utsatt')
  })

  it('lar avkryssingen være når kodesjekken avbrytes', async () => {
    const bruker = userEvent.setup()
    const props = strengt()

    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    await bruker.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(props.onSetState).not.toHaveBeenCalled()
    // Koden er framme igjen med én gang dialogen er borte.
    expect(screen.getByText('31')).toBeInTheDocument()
  })
})

describe('utstyret posten trenger', () => {
  const teller = () => screen.getByRole('group', { name: 'Stemplingsenheter' })

  it('teller ikke enheter når posten er et merkebånd, og har ikke utstyr når ingenting står ute', () => {
    oppsett({ postmarkering: 'merkebånd' })
    expect(screen.queryByText('Stemplingsenheter')).toBeNull()
    expect(screen.getByText('Trenger stativ eller fot')).toBeInTheDocument()
    cleanup()
    oppsett({ postmarkering: 'ingen' })
    expect(screen.queryByText('Trenger stativ eller fot')).toBeNull()
  })

  it('regner én stemplingsenhet når ingen har sagt noe annet', () => {
    // Det aller vanligste, og derfor det som skal stå der uten at noen gjør noe.
    oppsett()
    expect(teller()).toHaveTextContent('1')
  })

  it('teller opp og ned', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(
      screen.getByRole('button', { name: 'Flere stemplingsenheter' }),
    )
    expect(props.onUtstyr).toHaveBeenCalledWith({ enheter: 2 })

    await bruker.click(
      screen.getByRole('button', { name: 'Færre stemplingsenheter' }),
    )
    expect(props.onUtstyr).toHaveBeenCalledWith({ enheter: 0 })
  })

  it('stopper på null framfor å gå i minus', () => {
    oppsett({ status: { controlId: 'c1', state: 'planlagt', enheter: 0 } })

    expect(
      screen.getByRole('button', { name: 'Færre stemplingsenheter' }),
    ).toBeDisabled()
  })

  it('krysser av for stativ eller fot', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(
      screen.getByRole('checkbox', { name: /stativ eller fot/ }),
    )
    expect(props.onUtstyr).toHaveBeenCalledWith({ stativ: true })
  })
})

describe('kommentarer og notat', () => {
  it('skriver en kommentar på posten', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: '+ Kommentar' }))
    await bruker.type(
      screen.getByRole('textbox', { name: 'Ny kommentar' }),
      'Stubben er råtnet bort',
    )
    await bruker.click(screen.getByRole('button', { name: 'Lagre' }))

    expect(props.onNyLapp).toHaveBeenCalledWith(
      'kommentar',
      'Stubben er råtnet bort',
    )
  })

  it('skriver et notat på posten', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: '+ Notat' }))
    await bruker.type(
      screen.getByRole('textbox', { name: 'Nytt notat' }),
      'Hengt litt lavt',
    )
    await bruker.click(screen.getByRole('button', { name: 'Lagre' }))

    expect(props.onNyLapp).toHaveBeenCalledWith('notat', 'Hengt litt lavt')
  })

  it('lagrer ikke en tom lapp', async () => {
    // En lapp uten tekst er bare en flekk i kartet ingen tør fjerne.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: '+ Notat' }))
    expect(screen.getByRole('button', { name: 'Lagre' })).toBeDisabled()

    await bruker.click(screen.getByRole('button', { name: 'Avbryt' }))
    expect(props.onNyLapp).not.toHaveBeenCalled()
  })

  it('viser postens lapper, og skiller kommentar fra notat', () => {
    oppsett({
      annotations: [
        lapp(),
        lapp({ id: 'a2', type: 'notat', text: 'Hengt litt lavt' }),
      ],
    })

    expect(screen.getByText('Stubben er råtnet bort')).toBeInTheDocument()
    expect(screen.getByText(/^Kommentar ·/)).toBeInTheDocument()
    expect(screen.getByText(/^Notat ·/)).toBeInTheDocument()
  })

  it('åpner en lapp som trykkes', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ annotations: [lapp()] })

    await bruker.click(
      screen.getByRole('button', { name: /Stubben er råtnet bort/ }),
    )
    expect(props.onOpenLapp).toHaveBeenCalledWith('a1')
  })
})

describe('postkoden', () => {
  it('kan endres, og lagrer den nye koden', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: /Endre postkode/ }))
    const felt = screen.getByRole('textbox', { name: 'Postkode' })
    expect(felt).toHaveValue('31')

    await bruker.clear(felt)
    await bruker.type(felt, '77')
    await bruker.click(screen.getByRole('button', { name: 'Lagre' }))

    expect(props.onEditCode).toHaveBeenCalledWith('77')
  })

  it('viser den endrede koden, og hva løypefila sa', () => {
    const status: ControlStatus = {
      controlId: 'c1',
      state: 'utsatt',
      code: '77',
    }
    oppsett({ status })

    expect(screen.getByText('77')).toBeInTheDocument()
    expect(screen.getByText('var 31')).toBeInTheDocument()
  })

  it('tolker en tom kode som «bruk løypefila»', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      status: { controlId: 'c1', state: 'utsatt', code: '77' },
    })

    await bruker.click(screen.getByRole('button', { name: /Endre postkode/ }))
    await bruker.clear(screen.getByRole('textbox', { name: 'Postkode' }))
    await bruker.click(screen.getByRole('button', { name: 'Lagre' }))

    expect(props.onEditCode).toHaveBeenCalledWith(undefined)
  })

  it('lagrer ingen overstyring når koden settes tilbake til filas egen', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      status: { controlId: 'c1', state: 'utsatt', code: '77' },
    })

    await bruker.click(screen.getByRole('button', { name: /Endre postkode/ }))
    const felt = screen.getByRole('textbox', { name: 'Postkode' })
    await bruker.clear(felt)
    await bruker.type(felt, '31')
    await bruker.click(screen.getByRole('button', { name: 'Lagre' }))

    expect(props.onEditCode).toHaveBeenCalledWith(undefined)
  })

  it('kan tilbakestilles direkte når koden alt er endret', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      status: { controlId: 'c1', state: 'utsatt', code: '77' },
    })

    await bruker.click(screen.getByRole('button', { name: /Endre postkode/ }))
    await bruker.click(screen.getByRole('button', { name: 'Tilbakestill' }))

    expect(props.onEditCode).toHaveBeenCalledWith(undefined)
  })

  it('lar koden stå urørt når redigeringen avbrytes', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: /Endre postkode/ }))
    await bruker.type(screen.getByRole('textbox', { name: 'Postkode' }), '9')
    await bruker.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(props.onEditCode).not.toHaveBeenCalled()
    expect(screen.getByText('31')).toBeInTheDocument()
  })

  it('viser rollen framfor en kode når posten er start eller mål', () => {
    oppsett({
      control: { ...POST, kind: 'start', code: undefined },
    })
    expect(
      screen.getByRole('button', { name: /Endre postkode/ }),
    ).toHaveTextContent('Start')
  })
})

describe('sjekklista for trinnet som står for tur', () => {
  const KARI = 'Kari N.'
  const BATTERI = 'Batterinivået på postenheten er lest av'
  const FLAGG = 'Postflagget henger godt'
  const HAKE = { by: KARI, at: '2026-08-22T10:00:00.000Z' }

  function oppgave(over: Partial<Oppgave> & { id: string }): Oppgave {
    return {
      eventId: 'e1',
      trinn: 'kontrollert',
      tekst: BATTERI,
      n: 0,
      at: '2026-08-22T10:00:00.000Z',
      ...over,
    }
  }

  /** En post som er satt ut, på et arrangement med oppgaver til kontrolløren. */
  function medOppgaver(
    oppgaver: Oppgave[],
    status: ControlStatus = { controlId: 'c1', state: 'utsatt' },
  ) {
    return oppsett({ steg: KORT_STIGE, oppgaver, status })
  }

  it('viser oppgavene til den som skal gjøre neste trinn', () => {
    medOppgaver([oppgave({ id: 'a' }), oppgave({ id: 'b', n: 1, tekst: FLAGG })])

    expect(screen.getByText('Før posten er kontrollert')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: BATTERI })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: FLAGG })).toBeInTheDocument()
  })

  it('viser ingen sjekkliste når arrangementet ikke har oppgaver', () => {
    // De aller fleste arrangementer har ingen, og da skal panelet se ut som før.
    oppsett()
    expect(screen.queryByText(/^Før posten er/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('checkbox', { name: /Batterinivået/ }),
    ).not.toBeInTheDocument()
  })

  it('huker av med én gang det trykkes', async () => {
    // Et hakk som ventet på en Lagre-knapp ville vært borte når telefonen kom
    // opp av lomma igjen.
    const bruker = userEvent.setup()
    const props = medOppgaver([oppgave({ id: 'a' })])

    await bruker.click(screen.getByRole('checkbox', { name: BATTERI }))
    expect(props.onAvkryss).toHaveBeenCalledWith('a', true)
  })

  it('huker av igjen når hakket trykkes bort', async () => {
    const bruker = userEvent.setup()
    const props = medOppgaver([oppgave({ id: 'a' })], {
      controlId: 'c1',
      state: 'utsatt',
      avkrysset: { a: HAKE },
    })

    await bruker.click(
      screen.getByRole('checkbox', { name: new RegExp(BATTERI) }),
    )
    expect(props.onAvkryss).toHaveBeenCalledWith('a', false)
  })

  it('sier hvem som huket av', () => {
    // «Hvem så på dette» er hele spørsmålet en kontrollrunde hviler på.
    medOppgaver([oppgave({ id: 'a' })], {
      controlId: 'c1',
      state: 'utsatt',
      avkrysset: { a: HAKE },
    })
    expect(screen.getByText(`Huket av ${KARI}`)).toBeInTheDocument()
  })

  it('sier under knappen hvor mye som står igjen', () => {
    // En knapp som ser vanlig ut og så protesterer, er en knapp man trykker to
    // ganger.
    medOppgaver([oppgave({ id: 'a' }), oppgave({ id: 'b', n: 1, tekst: FLAGG })])
    expect(screen.getByText(/2 sjekkpunkter er ikke huket av/)).toBeInTheDocument()
  })

  it('sier ingenting under knappen når alt er huket av', () => {
    medOppgaver([oppgave({ id: 'a' })], {
      controlId: 'c1',
      state: 'utsatt',
      avkrysset: { a: HAKE },
    })
    expect(screen.queryByText(/ikke huket av/)).not.toBeInTheDocument()
  })

  it('spør før avkryssingen når noe står igjen', async () => {
    const bruker = userEvent.setup()
    const props = medOppgaver([oppgave({ id: 'a' })])

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )

    expect(
      screen.getByRole('dialog', { name: 'Sjekkpunkter som ikke er huket av' }),
    ).toBeInTheDocument()
    expect(props.onSetState).not.toHaveBeenCalled()
  })

  it('lar oppgaven hukes av i selve spørsmålet', async () => {
    // Den som står ved posten har som regel gjort tingene, men ikke huket av.
    // Da er ett trykk her det riktige svaret, ikke en tur tilbake til panelet.
    const bruker = userEvent.setup()
    const props = medOppgaver([oppgave({ id: 'a' })])

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    const dialog = screen.getByRole('dialog', {
      name: 'Sjekkpunkter som ikke er huket av',
    })
    await bruker.click(within(dialog).getByRole('checkbox', { name: BATTERI }))

    expect(props.onAvkryss).toHaveBeenCalledWith('a', true)
  })

  it('slipper alltid gjennom', async () => {
    // En sperre ville stoppet den som ikke *kan* gjøre oppgaven — batterileseren
    // ligger hjemme — fra å skrive ned det hen faktisk har gjort.
    const bruker = userEvent.setup()
    const props = medOppgaver([oppgave({ id: 'a' })])

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert likevel' }),
    )

    expect(props.onSetState).toHaveBeenCalledWith('kontrollert')
  })

  it('krysser ikke av når man avbryter', async () => {
    const bruker = userEvent.setup()
    const props = medOppgaver([oppgave({ id: 'a' })])

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    await bruker.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(props.onSetState).not.toHaveBeenCalled()
  })

  it('spør ikke når alt er huket av', async () => {
    const bruker = userEvent.setup()
    const props = medOppgaver([oppgave({ id: 'a' })], {
      controlId: 'c1',
      state: 'utsatt',
      avkrysset: { a: HAKE },
    })

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    expect(props.onSetState).toHaveBeenCalledWith('kontrollert')
  })

  it('spør ikke på vei tilbake', async () => {
    // Å ta tilbake en avkryssing bekrefter ingenting, og den som ser at
    // kontrollen ikke var gjort skal ikke måtte svare på en sjekkliste.
    const bruker = userEvent.setup()
    const props = oppsett({
      steg: KORT_STIGE,
      oppgaver: [oppgave({ id: 'a', trinn: 'utsatt' })],
      status: { controlId: 'c1', state: 'kontrollert' },
    })

    await bruker.click(screen.getByRole('button', { name: 'Angre kontroll' }))
    expect(props.onSetState).toHaveBeenCalledWith('utsatt')
  })

  it('spør om kontrolløren først, og om oppgavene etterpå', async () => {
    // Spørsmålet om du i det hele tatt bør gjøre dette kommer før spørsmålet om
    // hva du gjorde mens du var her.
    const bruker = userEvent.setup()
    oppsett({
      steg: KORT_STIGE,
      oppgaver: [oppgave({ id: 'a' })],
      status: {
        controlId: 'c1',
        state: 'utsatt',
        utført: { utsatt: { by: KARI, at: '2026-08-14T14:20:00.000Z' } },
      },
      annenKrav: {
        krav: ['kontrollert'],
        signatur: KARI,
        forbi: 0,
        onForbi: vi.fn(),
        onSlåAv: vi.fn(),
      },
    })

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    expect(
      screen.getByRole('dialog', { name: 'Kontrollen skal gjøres av en annen' }),
    ).toBeInTheDocument()

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert likevel' }),
    )
    expect(
      screen.getByRole('dialog', { name: 'Sjekkpunkter som ikke er huket av' }),
    ).toBeInTheDocument()
  })

  it('ber om koden etter sjekklista, når begge deler gjelder', async () => {
    // Det du skulle gjøre mens du står her kommer før beviset på at du står
    // her: det er lite vits i å taste koden for en kontroll som ikke er gjort.
    const bruker = userEvent.setup()
    oppsett({
      steg: KORT_STIGE,
      oppgaver: [oppgave({ id: 'a' })],
      status: { controlId: 'c1', state: 'utsatt' },
      strengModus: true,
    })

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert' }),
    )
    expect(
      screen.getByRole('dialog', { name: 'Sjekkpunkter som ikke er huket av' }),
    ).toBeInTheDocument()

    await bruker.click(
      screen.getByRole('button', { name: 'Merk som kontrollert likevel' }),
    )
    expect(screen.getByRole('dialog', { name: /kode/i })).toBeInTheDocument()
  })
})

describe('sjekkpunkter etter slag post og «Alt sjekket»', () => {
  function oppgave(over: Partial<Oppgave> & { id: string }): Oppgave {
    return {
      eventId: 'e1',
      trinn: 'kontrollert',
      tekst: 'Batteriet er lest av',
      n: 0,
      at: '2026-08-22T10:00:00.000Z',
      ...over,
    }
  }
  const UTSATT: ControlStatus = { controlId: 'c1', state: 'utsatt' }

  it('huker av alt som står igjen med ett trykk', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      steg: KORT_STIGE,
      status: {
        ...UTSATT,
        avkrysset: { a: { by: 'Kari N.', at: '2026-08-22T10:00:00.000Z' } },
      },
      oppgaver: [
        oppgave({ id: 'a' }),
        oppgave({ id: 'b', n: 1, tekst: 'Flagget henger' }),
        oppgave({ id: 'c', n: 2, tekst: 'Bukken står stødig' }),
      ],
    })

    await bruker.click(screen.getByRole('button', { name: 'Alt sjekket' }))
    expect(props.onAvkryssAlle).toHaveBeenCalledWith(['b', 'c'])
  })

  it('tilbyr ikke «Alt sjekket» for ett punkt alene', () => {
    oppsett({ steg: KORT_STIGE, status: UTSATT, oppgaver: [oppgave({ id: 'a' })] })
    expect(screen.queryByRole('button', { name: 'Alt sjekket' })).toBeNull()
  })

  it('viser i framknappen hvor mange som står igjen', () => {
    oppsett({
      steg: KORT_STIGE,
      status: UTSATT,
      oppgaver: [oppgave({ id: 'a' }), oppgave({ id: 'b', n: 1, tekst: 'Flagget henger' })],
    })
    expect(screen.getByRole('button', { name: 'Merk som kontrollert' })).toHaveTextContent(
      '2 igjen',
    )
  })

  it('spør ikke start om det som bare gjelder poster', () => {
    oppsett({
      control: { ...POST, kind: 'start', code: undefined },
      steg: KORT_STIGE,
      status: UTSATT,
      oppgaver: [
        oppgave({ id: 'a', tekst: 'Bukken står stødig', gjelder: 'post' }),
        oppgave({ id: 'b', n: 1, tekst: 'Startenheten er nullstilt', gjelder: 'start' }),
        oppgave({ id: 'c', n: 2, tekst: 'Flagget henger' }),
      ],
    })
    expect(screen.queryByLabelText('Bukken står stødig')).toBeNull()
    expect(screen.getByLabelText('Startenheten er nullstilt')).toBeInTheDocument()
    expect(screen.getByLabelText('Flagget henger')).toBeInTheDocument()
  })
})

describe('problem', () => {
  it('spør hva som er galt, og skriver det som en kommentar på posten', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: 'Problem' }))
    expect(props.onSetState).not.toHaveBeenCalled()
    await bruker.type(screen.getByLabelText('Hva er galt?'), 'Stubben er borte')
    await bruker.click(screen.getByRole('button', { name: 'Meld problem' }))

    expect(props.onSetState).toHaveBeenCalledWith('problem')
    expect(props.onNyLapp).toHaveBeenCalledWith('kommentar', 'Stubben er borte')
  })

  it('melder problemet uten tekst også', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()
    await bruker.click(screen.getByRole('button', { name: 'Problem' }))
    await bruker.click(screen.getByRole('button', { name: 'Meld problem' }))
    expect(props.onSetState).toHaveBeenCalledWith('problem')
    expect(props.onNyLapp).not.toHaveBeenCalled()
  })

  it('sender posten tilbake dit den sto når problemet er ordnet', async () => {
    // Før gikk den til planlagt, og en post som var satt ut og kontrollert,
    // mistet framdriften sin fordi flagget hang skjevt.
    const bruker = userEvent.setup()
    const props = oppsett({
      status: { controlId: 'c1', state: 'problem', førProblem: 'kontrollert' },
    })
    await bruker.click(screen.getByRole('button', { name: 'Fjern problem' }))
    expect(props.onSetState).toHaveBeenCalledWith('kontrollert')
  })

  it('leser trinnet av det som er ført som gjort, for et problem fra før', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      status: {
        controlId: 'c1',
        state: 'problem',
        utført: { utsatt: { by: 'Kari N.', at: '2026-08-22T10:00:00.000Z' } },
      },
    })
    await bruker.click(screen.getByRole('button', { name: 'Fjern problem' }))
    expect(props.onSetState).toHaveBeenCalledWith('utsatt')
  })
})

describe('kvitteringen og neste post', () => {
  it('kvitterer for avkryssingen og tilbyr den nærmeste som venter på det samme', async () => {
    const bruker = userEvent.setup()
    const finnNeste = vi.fn(() => ({ id: 'c7', kode: '34', avstand: 180 }))
    const onGåTil = vi.fn()
    const props: Partial<ControlSheetProps> = { steg: KORT_STIGE, finnNeste, onGåTil }
    const { rerender } = render(
      <ControlSheet {...grunnprops()} {...props} />,
    )
    await bruker.click(screen.getByRole('button', { name: 'Merk som utsatt' }))
    // Statusen kommer tilbake fra appen, slik den gjør i kartet.
    rerender(
      <ControlSheet
        {...grunnprops()}
        {...props}
        status={{ controlId: 'c1', state: 'utsatt' }}
      />,
    )

    expect(screen.getByRole('status')).toHaveTextContent('Satt ut')
    expect(finnNeste).toHaveBeenCalledWith('utsatt')
    await bruker.click(screen.getByRole('button', { name: 'Neste: 34 · 180 m' }))
    expect(onGåTil).toHaveBeenCalledWith('c7')
  })

  it('kvitterer ikke for en angring', async () => {
    const bruker = userEvent.setup()
    const { rerender } = render(
      <ControlSheet {...grunnprops()} status={{ controlId: 'c1', state: 'utsatt' }} />,
    )
    await bruker.click(screen.getByRole('button', { name: 'Angre utsetting' }))
    rerender(<ControlSheet {...grunnprops()} status={{ controlId: 'c1', state: 'merke-kontrollert' }} />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('viser avstanden til posten', () => {
    oppsett({ avstand: 42 })
    expect(screen.getByText('42 m unna')).toBeInTheDocument()
  })
})

describe('mer om posten', () => {
  it('holder beskrivelsen, ringen, ansvaret og utstyret bak «Mer om posten»', async () => {
    const bruker = userEvent.setup()
    oppsett({ åpenMer: false })

    expect(screen.queryByRole('button', { name: 'Flytt ring' })).toBeNull()
    expect(screen.queryByText('Stemplingsenheter')).toBeNull()
    // Avkryssingen står framme uansett.
    expect(screen.getByRole('button', { name: 'Merk som sjekket' })).toBeInTheDocument()

    await bruker.click(screen.getByRole('button', { name: /Mer om posten/ }))
    expect(screen.getByRole('button', { name: 'Flytt ring' })).toBeInTheDocument()
    expect(screen.getByText('Stemplingsenheter')).toBeInTheDocument()
  })

  it('viser ansvaret framme når noen har fått posten', () => {
    oppsett({
      åpenMer: false,
      status: { controlId: 'c1', state: 'planlagt', tildelt: { utsatt: 'Jens H.' } },
    })
    expect(screen.getByText('Jens H.')).toBeInTheDocument()
  })
})

describe('utkast når en annen post velges', () => {
  const ANNEN: Control = { ...POST, id: 'c2', code: '45' }

  it('tar ikke en halvskrevet kode med over på den nye posten', async () => {
    const user = userEvent.setup()
    const { byttPost, onEditCode } = oppsett()

    await user.click(screen.getByRole('button', { name: /Endre postkode/ }))
    expect(screen.getByRole('textbox', { name: 'Postkode' })).toHaveValue('31')

    // En ring til trykkes i kartet. Skjemaet sto tidligere åpent med «31», og
    // «Lagre» satte den koden på post 45.
    byttPost(ANNEN)

    expect(screen.queryByRole('textbox', { name: 'Postkode' })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Endre postkode, nå 45' }),
    ).toBeInTheDocument()
    expect(onEditCode).not.toHaveBeenCalled()
  })

  it('viser bare den nye postens beskrivelse', () => {
    // Delene som nullstilles har hver sin nøkkel. Med samme nøkkel på søsken
    // ble den forrige postens beskrivelse stående ved siden av den nye.
    const feil = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { byttPost } = oppsett()
    byttPost({ ...ANNEN, descriptions: [{ box: 'D', ref: '1.3' }] })

    expect(screen.getAllByRole('button', { name: /Objektet, kolonne D/ })).toHaveLength(1)
    expect(
      screen.getByRole('button', { name: 'Objektet, kolonne D: 1.3' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^\+ Kommentar/ })).toHaveLength(1)
    // React sier fra om like nøkler på konsollen, ikke ved å kaste.
    expect(feil).not.toHaveBeenCalled()
    feil.mockRestore()
  })
})

describe('forslag til postbeskrivelse fra kartet', () => {
  const KARTINDEKS = byggKartindeks(
    [
      { sym: 204000, objType: 1, coordinates: [[9945, 19945]] },
      {
        sym: 505000,
        objType: 2,
        coordinates: [
          [14000, 25000],
          [16000, 25000],
        ],
      },
      {
        sym: 505000,
        objType: 2,
        coordinates: [
          [15000, 24000],
          [15000, 26000],
        ],
      },
    ],
    [
      { symNum: 204000, type: 1, description: 'Stein' },
      { symNum: 505000, type: 2, description: 'Sti' },
    ],
  )

  it('viser forslag fra kartet, markerer gjeldende og lar brukeren velge med ett trykk', async () => {
    const user = userEvent.setup()
    const { onEditDescriptions } = oppsett({ kartindeks: KARTINDEKS })

    const gruppe = screen.getByRole('group', { name: 'Forslag fra kartet' })
    const steinSide = within(gruppe).getByRole('button', {
      name: 'Stein, nordøstre side',
    })
    const renStein = within(gruppe).getByRole('button', { name: 'Stein' })

    expect(steinSide).toHaveAttribute('aria-pressed', 'true')
    expect(renStein).toHaveAttribute('aria-pressed', 'false')

    await user.click(renStein)
    expect(onEditDescriptions).toHaveBeenCalledWith([{ box: 'D', ref: '2.4' }])
  })

  it('følger postens flyttede posisjon når ringen er flyttet i felt', () => {
    oppsett({
      kartindeks: KARTINDEKS,
      status: {
        controlId: POST.id,
        state: 'planlagt',
        adjusted: { x: 150, y: 250 },
      },
      moved: true,
    })

    const gruppe = screen.getByRole('group', { name: 'Forslag fra kartet' })
    expect(
      within(gruppe).getByRole('button', { name: 'Sti/sti-kryss' }),
    ).toBeInTheDocument()
  })

  it('viser ingen forslag for start/mål eller når kartindeks mangler', () => {
    oppsett({
      kartindeks: KARTINDEKS,
      control: { ...POST, kind: 'start', descriptions: [] },
    })
    expect(screen.queryByRole('group', { name: 'Forslag fra kartet' })).toBeNull()
  })

  it('åpner kolonne med C–H, tømmer med Shift+C–H, velger forslag med 1–3 og bytter post med P/N', async () => {
    const user = userEvent.setup()
    const onByttPost = vi.fn()
    const { onEditDescriptions, onClose } = oppsett({
      kartindeks: KARTINDEKS,
      onByttPost,
    })

    // Talltast 2 velger forslag nr. 2 («Stein»).
    await user.keyboard('2')
    expect(onEditDescriptions).toHaveBeenCalledWith([{ box: 'D', ref: '2.4' }])

    // Shift+G tømmer kolonne G direkte.
    vi.mocked(onEditDescriptions).mockClear()
    await user.keyboard('{Shift>}G{/Shift}')
    expect(onEditDescriptions).toHaveBeenCalledWith([{ box: 'D', ref: '2.4' }])

    // D åpner symbolvelgeren for kolonne D, og Escape lukker bare velgeren — ikke panelet.
    await user.keyboard('d')
    expect(
      screen.getByRole('dialog', { name: 'Velg symbol for kolonne D' }),
    ).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(
      screen.queryByRole('dialog', { name: 'Velg symbol for kolonne D' }),
    ).toBeNull()
    expect(onClose).not.toHaveBeenCalled()

    // N og P bytter til neste/forrige post.
    await user.keyboard('n')
    expect(onByttPost).toHaveBeenLastCalledWith(1)
    await user.keyboard('p')
    expect(onByttPost).toHaveBeenLastCalledWith(-1)

    // Escape lukker postpanelet når ingen underdialog er åpen.
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('utløser ikke hurtigtaster mens brukeren skriver i et skrivefelt', async () => {
    const user = userEvent.setup()
    const { onEditDescriptions } = oppsett({ kartindeks: KARTINDEKS })

    await user.click(screen.getByRole('button', { name: /Endre postkode/ }))
    const felt = screen.getByRole('textbox', { name: 'Postkode' })
    await user.type(felt, '2d')

    expect(
      screen.queryByRole('dialog', { name: 'Velg symbol for kolonne D' }),
    ).toBeNull()
    expect(onEditDescriptions).not.toHaveBeenCalled()
  })
})

describe('postbeskrivelsen i løypeleggeren', () => {
  it('åpner kolonne med Shift+C–H, men lar C–H alene og Shift+G være', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <DescriptionGrid
        descriptions={[{ box: 'D', ref: '2.4' }]}
        hurtigtaster="skift"
        onChange={onChange}
      />,
    )

    // Bokstavene alene er løypeleggerens verktøy.
    await user.keyboard('d')
    expect(screen.queryByRole('dialog', { name: 'Velg symbol for kolonne D' })).toBeNull()

    // Shift+D åpner kolonnen, og tømmer den ikke.
    await user.keyboard('{Shift>}D{/Shift}')
    expect(screen.getByRole('dialog', { name: 'Velg symbol for kolonne D' })).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('gjør ingenting uten hurtigtaster', async () => {
    const user = userEvent.setup()
    render(<DescriptionGrid descriptions={[]} onChange={vi.fn()} />)
    await user.keyboard('{Shift>}D{/Shift}')
    expect(screen.queryByRole('dialog', { name: 'Velg symbol for kolonne D' })).toBeNull()
  })
})

describe('innsyn', () => {
  it('viser posten og lappene, men tilbyr ikke å føre noe', async () => {
    const props = oppsett({ bareLes: true, annotations: [lapp()] })

    expect(screen.getByText(/Du har innsyn/)).toBeInTheDocument()
    // Koden står der, men er ikke en knapp for å endre den.
    expect(screen.getByText('31')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Endre postkode/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Flytt ring' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Kommentar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Notat' })).not.toBeInTheDocument()

    // Statusknappene vises, men er slått av.
    const problem = screen.getByRole('button', { name: 'Problem' })
    expect(problem).toBeDisabled()
    await userEvent.click(problem)
    expect(props.onSetState).not.toHaveBeenCalled()

    // Det som alt er skrevet, kan fortsatt åpnes og leses.
    await userEvent.click(screen.getByRole('button', { name: /Stubben er råtnet bort/ }))
    expect(props.onOpenLapp).toHaveBeenCalledWith('a1')
  })

  it('er som før for den som kan føre', () => {
    oppsett()
    expect(screen.queryByText(/Du har innsyn/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Endre postkode/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: '+ Kommentar' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Problem' })).toBeEnabled()
  })
})

describe('tagger og sjekkpunkter per post', () => {
  const sjekk = (over: Partial<Oppgave> & { id: string; tekst: string }): Oppgave => ({
    eventId: 'e1',
    trinn: 'utsatt',
    n: 0,
    at: '2026-06-12T14:22:00.000Z',
    ...over,
  })

  it('merker et gjøremål som ordnet rett ved taggen, og lager nye', async () => {
    const onTagg = vi.fn()
    const onOrdnet = vi.fn()
    oppsett({
      status: {
        controlId: 'c1',
        state: 'planlagt',
        tagger: { 'Må bygges': { by: 'Kari N.', at: '2026-06-12T14:22:00.000Z' } },
      },
      gjøremål: [{ navn: 'Må bygges' }],
      onTagg,
      onOrdnet,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Må bygges: gjenstår' }))
    expect(onOrdnet).toHaveBeenCalledWith('Må bygges', true)

    await userEvent.click(screen.getByRole('button', { name: '+ Ny tagg' }))
    await userEvent.type(screen.getByLabelText('Navnet på den nye taggen'), 'Må lånes strøm')
    await userEvent.click(screen.getByLabelText('Må ordnes før løpet'))
    await userEvent.click(screen.getByRole('button', { name: 'Legg til' }))
    expect(onTagg).toHaveBeenCalledWith('Må lånes strøm', true, true)
  })

  it('viser taggene øverst, og setter dem på og av under «Mer om posten»', async () => {
    const onTagg = vi.fn()
    oppsett({
      status: {
        controlId: 'c1',
        state: 'planlagt',
        tagger: { Meldepost: { by: 'Kari N.', at: '2026-06-12T14:22:00.000Z' } },
      },
      kjenteTagger: ['Meldepost', 'Hardt underlag'],
      onTagg,
    })
    expect(within(screen.getByRole('list', { name: 'Tagger' })).getByText('Meldepost')).toBeTruthy()
    const gruppe = screen.getByRole('group', { name: 'Tagger på posten' })
    await userEvent.click(within(gruppe).getByRole('button', { name: 'Hardt underlag' }))
    expect(onTagg).toHaveBeenCalledWith('Hardt underlag', true)
    await userEvent.click(within(gruppe).getByRole('button', { name: 'Meldepost' }))
    expect(onTagg).toHaveBeenCalledWith('Meldepost', false)
    await userEvent.click(within(gruppe).getByRole('button', { name: '+ Ny tagg' }))
    await userEvent.type(screen.getByLabelText('Navnet på den nye taggen'), 'Stripses til gjerde{Enter}')
    expect(onTagg).toHaveBeenCalledWith('Stripses til gjerde', true)
  })

  it('viser sjekkpunktene for taggene posten har og for posten selv, ikke andres', () => {
    oppsett({
      status: {
        controlId: 'c1',
        state: 'merke-kontrollert',
        tagger: { 'Hardt underlag': { by: 'Kari N.', at: '2026-06-12T14:22:00.000Z' } },
      },
      oppgaver: [
        sjekk({ id: 'a', tekst: 'Postflagget henger godt' }),
        sjekk({ id: 'h', tekst: 'Bruk bormaskin til bukken', tagg: 'hardt underlag' }),
        sjekk({ id: 'v', tekst: 'Postvakten har fått radio', tagg: 'Postvakt' }),
        sjekk({ id: 'e', tekst: 'Flagget på nordsida av steinen', post: 'c1' }),
        sjekk({ id: 'x', tekst: 'Gjelder en annen post', post: 'c2' }),
      ],
    })
    const liste = document.querySelector('.panel .sjekkliste') as HTMLElement
    expect(within(liste).getByText('Postflagget henger godt')).toBeTruthy()
    expect(within(liste).getByText('Bruk bormaskin til bukken')).toBeTruthy()
    expect(within(liste).getByText('Flagget på nordsida av steinen')).toBeTruthy()
    expect(within(liste).queryByText('Postvakten har fått radio')).toBeNull()
    expect(within(liste).queryByText('Gjelder en annen post')).toBeNull()
  })

  it('legger til et sjekkpunkt for bare denne posten', async () => {
    const onNyttSjekkpunkt = vi.fn()
    oppsett({ steg: KORT_STIGE, onNyttSjekkpunkt, onFjernSjekkpunkt: vi.fn() })
    await userEvent.click(screen.getByRole('button', { name: '+ Sjekkpunkt for denne posten' }))
    await userEvent.type(screen.getByLabelText('Nytt sjekkpunkt'), 'Ta med stige')
    await userEvent.click(screen.getByRole('button', { name: 'Legg til' }))
    expect(onNyttSjekkpunkt).toHaveBeenCalledWith('utsatt', 'Ta med stige')
  })
})
