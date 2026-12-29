import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ControlList, type ControlListProps } from './ControlList'
import { STEG, aktiveSteg } from '../lib/status'
import type { Annotation } from '../lib/annotations'
import type { Control, ControlState, ControlStatus } from '../lib/types'

/** Stigen slik den var før trinnene før utsettingen kom til. */
const KORT_STIGE = aktiveSteg(['kontrollert', 'prøveløpt'])

const post = (id: string): Control => ({
  id,
  kind: 'normal',
  code: id,
  x: 100,
  y: 200,
  descriptions: [{ box: 'D', ref: '2.4' }],
})

function statuser(par: Record<string, ControlState>): Map<string, ControlStatus> {
  return new Map(
    Object.entries(par).map(([controlId, state]) => [
      controlId,
      { controlId, state },
    ]),
  )
}

function oppsett(over: Partial<ControlListProps> = {}) {
  const props: ControlListProps = {
    controls: [post('31'), post('32'), post('33')],
    statuses: new Map(),
    sequence: new Map(),
    steg: STEG,
    annotations: [],
    onSelect: vi.fn(),
    onTilpassSteg: vi.fn(),
    onOversikt: vi.fn(),
    ...over,
  }
  render(<ControlList {...props} />)
  return props
}

/** Linja i framdriften for ett trinn, lest som «nådd av totalt». */
function framdriftFor(navn: string): string {
  const merkelapp = screen.getByLabelText(new RegExp(`^${navn}: `))
  return merkelapp.getAttribute('aria-label') ?? ''
}

describe('postene som er dine', () => {
  const JENS = 'Jens H.'
  const KARI = 'Kari N.'

  /** Statuser med tildeling, som er det denne delen handler om. */
  function tildelte(
    par: Record<string, { state: ControlState; tildelt?: Partial<Record<ControlState, string>> }>,
  ): Map<string, ControlStatus> {
    return new Map(
      Object.entries(par).map(([controlId, v]) => [
        controlId,
        { controlId, state: v.state, tildelt: v.tildelt },
      ]),
    )
  }

  const mineKnapp = () => screen.queryByRole('button', { name: /^Mine \(/ })

  it('sier ingenting når ingenting er fordelt', () => {
    // Det vanlige. Et filter for null poster er en knapp som stiller et
    // spørsmål den vet svaret på.
    oppsett({ signatur: JENS })
    expect(mineKnapp()).not.toBeInTheDocument()
  })

  it('teller postene som venter på deg', () => {
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
        '32': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
        '33': { state: 'kontrollert', tildelt: { prøveløpt: KARI } },
      }),
    })
    expect(mineKnapp()).toHaveTextContent('Mine (2)')
  })

  it('teller ikke det du alt har gjort', () => {
    // Prøveløperen som har prøveløpt post 31 skal se én igjen, ikke to.
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'prøveløpt', tildelt: { prøveløpt: JENS } },
        '32': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
        '33': { state: 'kontrollert' },
      }),
    })
    expect(mineKnapp()).toHaveTextContent('Mine (1)')
  })

  it('merker raden med trinnet som er ditt', () => {
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
      }),
    })
    const rad = screen.getByRole('button', { name: /31/ })
    expect(within(rad).getByText('din')).toBeInTheDocument()
    expect(rad).toHaveTextContent('prøveløpt')
  })

  it('sier fra når trinnet ditt må vente på et annet', () => {
    // En prøveløper kan ikke prøveløpe en post ingen har satt ut. Uten dette
    // ville lista sett ut som en oppgaveliste over poster ingen kan gjøre noe
    // med ennå.
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'planlagt', tildelt: { prøveløpt: JENS } },
      }),
    })
    expect(screen.getByText(/venter på trinnet før/)).toBeInTheDocument()
  })

  it('sier ingenting om trinnet er klart når det er din tur', () => {
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
      }),
    })
    expect(screen.queryByText(/venter på trinnet før/)).not.toBeInTheDocument()
  })

  it('viser bare dine poster når du har fått noen', () => {
    // Den som er sendt ut med åtte poster, skal ikke lete dem fram blant
    // seksti. Filteret står på fra start.
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
        '32': { state: 'kontrollert', tildelt: { prøveløpt: KARI } },
        '33': { state: 'kontrollert' },
      }),
    })

    expect(mineKnapp()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Viser de 1 postene du har fått, av 3/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /31/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^32/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^33/ })).not.toBeInTheDocument()
  })

  it('viser alle postene når du ikke har fått noen', () => {
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '32': { state: 'kontrollert', tildelt: { prøveløpt: KARI } },
        '33': { state: 'kontrollert' },
      }),
    })
    expect(screen.getByRole('button', { name: /^32/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^33/ })).toBeInTheDocument()
  })

  it('lar deg se alle postene med ett trykk', async () => {
    const bruker = userEvent.setup()
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
        '33': { state: 'kontrollert' },
      }),
    })

    await bruker.click(screen.getByRole('button', { name: 'Vis alle' }))

    expect(mineKnapp()).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /^33/ })).toBeInTheDocument()
  })

  it('regner framdriften av det som vises', async () => {
    const bruker = userEvent.setup()
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
        '32': { state: 'planlagt' },
        '33': { state: 'planlagt' },
      }),
    })

    expect(framdriftFor('Satt ut')).toContain('1 av 1')
    await bruker.click(mineKnapp()!)
    expect(framdriftFor('Satt ut')).toContain('1 av 3')
  })

  it('slipper deg tilbake når den siste posten din er gjort', () => {
    // Filteret slår seg av av seg selv når det ikke er noe igjen. Ellers ville
    // prøveløperen sittet igjen med en tom liste og ingen åpenbar vei tilbake.
    oppsett({
      signatur: JENS,
      statuses: tildelte({
        '31': { state: 'prøveløpt', tildelt: { prøveløpt: JENS } },
      }),
    })
    expect(mineKnapp()).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /31/ })).toBeInTheDocument()
  })

  it('merker ingenting for den som ikke har fått noe', () => {
    oppsett({
      signatur: KARI,
      statuses: tildelte({
        '31': { state: 'kontrollert', tildelt: { prøveløpt: JENS } },
      }),
    })
    expect(mineKnapp()).not.toBeInTheDocument()
    expect(screen.queryByText('din')).not.toBeInTheDocument()
  })
})

describe('oppsummeringen øverst', () => {
  it('teller det som er ute, og det som skranter', () => {
    oppsett({
      statuses: statuser({ '31': 'utsatt', '32': 'problem', '33': 'merket' }),
    })
    // Framdriften er den ene oppstillingen av tallene. Det som gjenstår leses
    // ut av samme linje: totalen står i brøken, og resten er det som ikke har
    // nådd trinnet.
    expect(framdriftFor('Satt ut')).toContain('1 av 3')
    expect(framdriftFor('Problem')).toContain('1 av 3')
  })

  it('lar problemlinja stå borte når ingen poster skranter', () => {
    // Problem er ikke et trinn på veien, og en linje som alltid står på null er
    // en linje man slutter å se.
    oppsett({ statuses: statuser({ '31': 'utsatt' }) })
    expect(screen.queryByLabelText(/^Problem: /)).toBeNull()
  })

  it('teller hvert trinn kumulativt', () => {
    // Den som er prøveløpt har åpenbart også vært satt ut. Spørsmålet er hvor
    // mye av arbeidet som er gjort, ikke hvor postene står i køen akkurat nå.
    oppsett({
      steg: KORT_STIGE,
      statuses: statuser({ '31': 'prøveløpt', '32': 'utsatt', '33': 'planlagt' }),
    })
    expect(framdriftFor('Satt ut')).toContain('2 av 3')
    expect(framdriftFor('Prøveløpt')).toContain('1 av 3')
  })

  it('viser bare trinnene arrangementet bruker', () => {
    oppsett({ steg: KORT_STIGE })
    expect(screen.queryByLabelText(/^Merket: /)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Satt ut: /)).toBeInTheDocument()
  })

  it('lar trinnene velges', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()
    await bruker.click(screen.getByRole('button', { name: 'Trinn og sjekklister' }))
    expect(props.onTilpassSteg).toHaveBeenCalled()
  })
})

describe('gruppene', () => {
  it('setter problem øverst, så stigen', () => {
    oppsett({
      steg: KORT_STIGE,
      statuses: statuser({ '31': 'utsatt', '32': 'problem', '33': 'planlagt' }),
    })
    const titler = screen
      .getAllByRole('heading')
      .map((h) => h.textContent)
      .filter((t) => t !== 'Framdrift')

    expect(titler).toEqual(['Problem (1)', 'Planlagt (1)', 'Satt ut (1)'])
  })

  it('viser poster som står på et trinn som er slått av', () => {
    // Ellers ville en post som ble krysset av rett før trinnet forsvant, blitt
    // borte fra lista uten at noen hadde gjort noe med den.
    oppsett({
      steg: KORT_STIGE,
      statuses: statuser({ '31': 'merket' }),
    })
    expect(
      screen.getByRole('heading', { name: 'Merket (1)' }),
    ).toBeInTheDocument()
  })
})

describe('det man må vite om posten før man går', () => {
  it('viser meldepost og det som ikke er ordnet, men ikke resten av taggene', () => {
    const f = { by: 'Kari N.', at: '2026-08-14T15:00:00.000Z' }
    const c = post('31')
    oppsett({
      controls: [c],
      statuses: new Map([
        [
          c.id,
          {
            controlId: c.id,
            state: 'planlagt',
            tagger: {
              Meldepost: f,
              'Hardt underlag': f,
              'Må bygges': f,
              'Trenger bukk': { ...f, ordnet: f },
            },
          },
        ],
      ]),
    })
    const rad = screen.getByRole('button', { name: /^31/ })
    expect(rad).toHaveTextContent('Meldepost · Må bygges')
    expect(rad).not.toHaveTextContent('Hardt underlag')
    expect(rad).not.toHaveTextContent('Trenger bukk')
  })
})

describe('lappene på en rad', () => {
  const lapp = (over: Partial<Annotation> = {}): Annotation => ({
    id: 'a1',
    eventId: 'ev1',
    geometry: { kind: 'lapp', at: { x: 100, y: 200 } },
    text: 'Stubben er råtnet bort',
    controlId: '31',
    at: '2026-07-01T10:00:00.000Z',
    status: 'åpen',
    replies: [],
    ...over,
  })

  const rad = (kode: string) =>
    screen.getByRole('button', { name: new RegExp(`^${kode}`) })

  it('teller åpne kommentarer, så det ses hvor noe henger', () => {
    oppsett({ annotations: [lapp(), lapp({ id: 'a2' })] })
    expect(rad('31')).toHaveTextContent('2 åpne kommentarer')
  })

  it('teller ikke løste kommentarer', () => {
    oppsett({ annotations: [lapp({ status: 'løst' })] })
    expect(rad('31')).not.toHaveTextContent('kommentar')
  })

  it('viser notatet selv, ikke bare at det finnes', () => {
    // Det er gjerne nettopp notatet man trenger å vite før man går.
    oppsett({
      annotations: [lapp({ type: 'notat', text: 'Hengt litt lavt' })],
    })
    expect(rad('31')).toHaveTextContent('Hengt litt lavt')
  })
})

describe('valg av post', () => {
  /** Første rad i gruppa for poster ingen har rørt. */
  const førstePost = () =>
    within(
      screen.getByRole('heading', { name: /^Planlagt/ }).parentElement!,
    ).getAllByRole('button')[0]

  it('melder fra om posten som trykkes', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()
    await bruker.click(førstePost())
    expect(props.onSelect).toHaveBeenCalledWith('31')
  })
})

/** Postkodene slik de står i lista, ovenfra og ned. */
const kodeneILista = () =>
  screen
    .getAllByRole('button')
    .map((b) => b.querySelector('.kode')?.textContent)
    .filter((k): k is string => Boolean(k))

describe('rekkefølgen i lista', () => {
  it('setter nærmeste post først når gps-en har fiks', () => {
    const avstand: Record<string, number> = { '31': 800, '32': 90, '33': 400 }
    oppsett({
      controls: [post('31'), post('32'), post('33')],
      distanceTo: (c) => avstand[c.id],
    })
    expect(kodeneILista()).toEqual(['32', '33', '31'])
  })

  it('sorterer innenfor hver statusgruppe, ikke på tvers av dem', () => {
    // Spørsmålet i skogen er hvilken av dem som gjenstår som er nærmest — en
    // post man satte ut for en time siden skal ikke legge seg øverst fordi man
    // tilfeldigvis går forbi den.
    const avstand: Record<string, number> = { '31': 800, '32': 90, '33': 400 }
    oppsett({
      controls: [post('31'), post('32'), post('33')],
      statuses: new Map([
        ['32', { controlId: '32', state: 'utsatt' as const }],
      ]),
      distanceTo: (c) => avstand[c.id],
    })
    // Ikke satt ut først (33 nærmere enn 31), så den utsatte.
    expect(kodeneILista()).toEqual(['33', '31', '32'])
  })

  it('beholder løypas rekkefølge uten gps', () => {
    oppsett({ controls: [post('33'), post('31'), post('32')] })
    expect(kodeneILista()).toEqual(['33', '31', '32'])
  })
})

describe('eksport', () => {
  it('tilbyr ingen nedlasting i lista', () => {
    // Eksportene ligger samlet i eksportpanelet, se Eksportpanel. En knapp
    // her i tillegg ville gjort det uklart om de to gjorde det samme.
    oppsett()
    expect(screen.queryByRole('button', { name: /GPX/ })).toBeNull()
  })

  it('lar brukeren velge rollen sin rett i lista', async () => {
    const onVelgRolle = vi.fn()
    oppsett({ onVelgRolle })
    await userEvent.selectOptions(screen.getByLabelText('Rollen din i klubben'), 'merker')
    expect(onVelgRolle).toHaveBeenCalledWith('merker')
  })

  it('tar bort rollen med «Ingen rolle»', async () => {
    const onVelgRolle = vi.fn()
    oppsett({ onVelgRolle, rolle: 'merker' })
    await userEvent.selectOptions(screen.getByLabelText('Rollen din i klubben'), '')
    expect(onVelgRolle).toHaveBeenCalledWith(undefined)
  })
})

describe('løpenumrene', () => {
  it('viser alle numrene når gaflingene har ulikt', () => {
    oppsett({
      sequence: new Map([
        ['31', [1]],
        ['32', [3, 4]],
        ['33', [2, 3, 4, 5]],
      ]),
    })
    expect(screen.getByText('1. post')).toBeInTheDocument()
    expect(screen.getByText('3/4. post')).toBeInTheDocument()
    expect(screen.getByText('2–5. post')).toBeInTheDocument()
  })
})
