import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RevisionDialog, type RevisionDialogProps } from './RevisionDialog'
import type { Feltendring } from '../lib/commit'
import type { CourseRevision } from '../lib/revisions'
import type { EventData } from '../lib/types'

const EVENT: EventData = {
  title: 'Sommercup',
  mapFile: 'heimby.ocd',
  mapScale: 10000,
  controls: [
    { id: '31', kind: 'normal', code: '31', x: 100, y: 100, descriptions: [] },
  ],
  courses: [],
}

const REV: CourseRevision = {
  id: 'r1',
  eventId: 'ev1',
  kind: 'løype',
  n: 2,
  fileName: 'sommercup.ppen',
  at: '2026-06-01T10:00:00.000Z',
  event: EVENT,
}

const FLYTTET: Feltendring = {
  controlId: '31',
  label: '31',
  arter: ['flyttet'],
  movedM: 42,
  by: 'Ståle G.',
}

const NY_KODE: Feltendring = {
  controlId: '32',
  label: '32',
  arter: ['kode'],
  fraKode: '33',
  tilKode: '32',
}

function oppsett(over: Partial<RevisionDialogProps> = {}) {
  const props: RevisionDialogProps = {
    revisions: [REV],
    current: REV,
    currentMapRevId: 'm1',
    naming: { title: 'Sommercup', eventDate: '2026-07-04' },
    // Løypefila til versjonen som gjelder ligger på enheten, som er det vanlige.
    // Uten den kan rettelsene ikke skrives inn i noe.
    downloadable: new Set<string>(['r1']),
    statuses: new Map(),
    edits: [],
    openAnnotations: [],
    onCommit: vi.fn().mockResolvedValue([]),
    onForkast: vi.fn(),
    onAddCourse: vi.fn().mockResolvedValue(undefined),
    onAddMap: vi.fn().mockResolvedValue(undefined),
    onActivate: vi.fn().mockResolvedValue(undefined),
    onDelete: vi.fn().mockResolvedValue(undefined),
    onDownload: vi.fn().mockResolvedValue(undefined),
    onSaveNaming: vi.fn().mockResolvedValue(undefined),
    onClose: vi.fn(),
    ...over,
  }
  render(<RevisionDialog {...props} />)
  return props
}

describe('endringer gjort i appen', () => {
  it('ber ikke om noe når alt står i løypa', () => {
    oppsett()
    expect(screen.queryByText('Endringer gjort i appen')).not.toBeInTheDocument()
  })

  it('viser hva som venter, og hvilket versjonsnummer det blir', () => {
    oppsett({ edits: [FLYTTET] })

    expect(screen.getByText('Endringer gjort i appen')).toBeInTheDocument()
    expect(screen.getByText(/Blir versjon 3 · 1 flyttet/)).toBeInTheDocument()
    expect(screen.getByText(/42 m/)).toBeInTheDocument()
  })

  it('foreslår en forklaring, som kan rettes', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ edits: [FLYTTET] })

    const felt = screen.getByRole('textbox', { name: 'Hva er endret?' })
    expect(felt).toHaveValue('Flyttet 31 etter befaring')

    await bruker.clear(felt)
    await bruker.type(felt, 'Flyttet 31 vekk fra stupet')
    await bruker.click(screen.getByRole('button', { name: 'Lag versjon 3' }))

    expect(props.onCommit).toHaveBeenCalledWith(
      new Set(['31']),
      'Flyttet 31 vekk fra stupet',
      false,
    )
  })

  it('spør ikke om kommentarer når ingen er uløste', () => {
    oppsett({ edits: [FLYTTET] })
    // Bare plukkeboksen for rettelsen, ingen boks om kommentarer.
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    expect(screen.getByRole('checkbox', { name: 'Ta med 31' })).toBeChecked()
  })

  it('forkaster en rettelse først når det er bekreftet', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ edits: [FLYTTET, NY_KODE] })

    await bruker.click(
      screen.getByRole('button', { name: 'Forkast rettelsen på 32' }),
    )
    expect(props.onForkast).not.toHaveBeenCalled()

    await bruker.click(screen.getByRole('button', { name: 'Avbryt' }))
    expect(props.onForkast).not.toHaveBeenCalled()

    await bruker.click(
      screen.getByRole('button', { name: 'Forkast rettelsen på 32' }),
    )
    await bruker.click(screen.getByRole('button', { name: 'Forkast rettelsen' }))
    expect(props.onForkast).toHaveBeenCalledWith('32')
  })

  it('tar bare med rettelsene som er plukket', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ edits: [FLYTTET, NY_KODE] })

    await bruker.click(screen.getByRole('checkbox', { name: 'Ta med 32' }))

    // Oppsummeringen og forklaringen følger utvalget, ikke alt som venter.
    expect(screen.getByText(/Blir versjon 3 · 1 flyttet$/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Hva er endret?' })).toHaveValue(
      'Flyttet 31 etter befaring',
    )

    await bruker.click(screen.getByRole('button', { name: 'Lag versjon 3' }))

    expect(props.onCommit).toHaveBeenCalledWith(
      new Set(['31']),
      'Flyttet 31 etter befaring',
      false,
    )
  })

  it('lager ingen versjon når alt er tatt vekk', async () => {
    const bruker = userEvent.setup()
    oppsett({ edits: [FLYTTET] })

    await bruker.click(screen.getByRole('checkbox', { name: 'Ta med 31' }))

    expect(screen.getByText('Ingen rettelser er plukket ut')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lag versjon 3' })).toBeDisabled()
  })

  it('kan ikke lage versjon uten løypefila å skrive den inn i', () => {
    // Arrangementer fra før originalfila ble tatt vare på, og gamle versjoner
    // der fila er ryddet bort. Da må løypefila lastes opp på nytt først.
    oppsett({ edits: [FLYTTET], downloadable: new Set<string>() })

    expect(screen.getByRole('button', { name: 'Lag versjon 3' })).toBeDisabled()
    expect(
      screen.getByText(/«sommercup\.ppen» ligger ikke på enheten/),
    ).toBeInTheDocument()
  })

  it('sier hva som ikke kom med i løypefila', async () => {
    const bruker = userEvent.setup()
    oppsett({
      edits: [FLYTTET],
      onCommit: vi
        .fn()
        .mockResolvedValue([
          'Post 31, kolonne D: symbolet finnes ikke i nummereringen Purple Pen bruker.',
        ]),
    })

    await bruker.click(screen.getByRole('button', { name: 'Lag versjon 3' }))

    expect(screen.getByText(/Dette kom ikke med i løypefila/)).toBeInTheDocument()
    expect(
      screen.getByText(/kolonne D: symbolet finnes ikke/),
    ).toBeInTheDocument()
  })

  it('kan lukke de uløste kommentarene sammen med versjonen', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      edits: [FLYTTET],
      openAnnotations: [
        {
          id: 'a1',
          eventId: 'ev1',
          geometry: { kind: 'lapp', at: { x: 1, y: 2 } },
          text: 'For tett her, flytt posten hit',
          at: '2026-06-02T10:00:00.000Z',
          status: 'åpen',
          replies: [],
        },
      ],
    })

    await bruker.click(
      screen.getByRole('checkbox', { name: /Merk 1 uløst kommentar som løst/ }),
    )
    await bruker.click(screen.getByRole('button', { name: 'Lag versjon 3' }))

    expect(props.onCommit).toHaveBeenCalledWith(
      new Set(['31']),
      'Flyttet 31 etter befaring',
      true,
    )
  })

  it('sier hvilken fil rettelsene skrives inn i, og ber om at den ses over', () => {
    // En versjon er alltid en fil. Skriver appen ikke i løypefila, blir
    // arrangementet delt i to: løypa appen viser, og fila kartene trykkes fra.
    //
    // Og fila patches — den bygges ikke opp på nytt. Appen kan si hva den fikk
    // skrevet, men ikke om resultatet ble slik løypeleggeren mente, så den ber om
    // at versjonen åpnes i programmet den hører til framfor å love at alt stemmer.
    oppsett({ edits: [FLYTTET] })
    expect(
      screen.getByText(/skrives inn i «sommercup\.ppen»/),
    ).toBeInTheDocument()
    expect(screen.getByText(/se over den i Purple Pen/)).toBeInTheDocument()
  })

  it('ber om at versjonen ses over i programmet etter at den er laget', async () => {
    // Kommer uansett om patchingen meldte merknader eller ikke: en versjon som
    // går rett til trykk uten at noen har åpnet den, er den ene feilen som ikke
    // oppdages før kartene ligger ferdige.
    const bruker = userEvent.setup()
    const props = oppsett({ edits: [FLYTTET] })
    vi.mocked(props.onCommit).mockResolvedValue([])

    await bruker.click(screen.getByRole('button', { name: 'Lag versjon 3' }))

    // Merknadslista er tom her: nettopp da ville appen ellers tiet, og en
    // patching som gikk gjennom er ikke det samme som en fil som er riktig.
    expect(
      await screen.findByText(/Åpne versjonen i Purple Pen og se over den/),
    ).toBeInTheDocument()
  })
})

describe('det som står igjen etter «Lag versjon»', () => {
  it('lar oppfordringen stå når versjonen lastes ned', async () => {
    // «Åpne versjonen i programmet» er en oppfordring om å laste den ned, og
    // forsvant tidligere i det man gjorde nettopp det.
    const bruker = userEvent.setup()
    const props = oppsett({ edits: [FLYTTET] })
    vi.mocked(props.onCommit).mockResolvedValue(['Kolonne G på post 31 kom ikke med'])

    await bruker.click(screen.getByRole('button', { name: 'Lag versjon 3' }))
    expect(
      await screen.findByText(/Kolonne G på post 31 kom ikke med/),
    ).toBeInTheDocument()

    await bruker.click(screen.getAllByRole('button', { name: /Last ned/ })[0])

    expect(props.onDownload).toHaveBeenCalled()
    expect(screen.getByText(/Kolonne G på post 31 kom ikke med/)).toBeInTheDocument()
    expect(
      screen.getByText(/Åpne versjonen i Purple Pen og se over den/),
    ).toBeInTheDocument()
  })

  it('beholder utvalget og forklaringen når skrivingen feiler', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ edits: [FLYTTET, NY_KODE] })
    vi.mocked(props.onCommit).mockRejectedValue(new Error('Fila lot seg ikke skrive'))

    await bruker.click(screen.getByRole('checkbox', { name: 'Ta med 32' }))
    const felt = screen.getByRole('textbox', { name: 'Hva er endret?' })
    await bruker.clear(felt)
    await bruker.type(felt, 'Egen forklaring')
    await bruker.click(screen.getByRole('button', { name: 'Lag versjon 3' }))

    expect(await screen.findByText('Fila lot seg ikke skrive')).toBeInTheDocument()
    // Et nytt forsøk skal ikke begynne med alt huket på igjen.
    expect(screen.getByRole('checkbox', { name: 'Ta med 32' })).not.toBeChecked()
    expect(screen.getByRole('textbox', { name: 'Hva er endret?' })).toHaveValue(
      'Egen forklaring',
    )
  })
})

describe('versjonslista', () => {
  it('viser «Endret i appen» framfor et filnavn som ikke finnes', () => {
    const iApp: CourseRevision = {
      ...REV,
      id: 'r2',
      n: 3,
      source: 'app',
      at: '2026-06-03T10:00:00.000Z',
    }
    oppsett({ revisions: [REV, iApp], current: iApp })

    expect(screen.getByText(/Endret i appen/)).toBeInTheDocument()
  })
})

describe('varsel når løypefila kommer fra et annet program', () => {
  /** Den samme posten som i EVENT, men uttrykt som en Purple Pen-fil. */
  const PPEN_FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event id="1">
  <event id="2">
    <title>Sommercup</title>
    <map kind="OCAD" scale="10000">heimby.ocd</map>
  </event>
  <control id="11" kind="normal"><location x="100" y="100"/><code>31</code></control>
</course-scribe-event>`

  const lastOpp = async (innhold: string, navn: string) => {
    const fil = new File([innhold], navn, { type: 'text/xml' })
    await userEvent.upload(
      screen.getByLabelText('Last opp eller slipp ny løypefil (.ppen eller .ocd)'),
      fil,
    )
  }

  it('sier fra at postene finnes igjen på hvor de står', async () => {
    // Versjonen som gjelder er fra OCAD (id-en er postkoden), den nye fra
    // Purple Pen. Da heter hver post noe nytt, og det skal brukeren se før
    // «Ta i bruk» — ikke i skogen dagen etter.
    oppsett()
    await lastOpp(PPEN_FIL, 'sommercup.ppen')

    expect(
      await screen.findByText(/Fila er laget i Purple Pen/),
    ).toBeInTheDocument()
    expect(screen.getByText(/1 post er koblet om/)).toBeInTheDocument()
  })

  it('navngir postene med arbeid på seg som ikke er med videre', async () => {
    oppsett({
      statuses: new Map([
        ['31', { controlId: '31', state: 'utsatt' as const }],
      ]),
    })
    // Fila har posten et helt annet sted, så den gamle finnes ikke igjen.
    await lastOpp(
      PPEN_FIL.replace('x="100" y="100"', 'x="900" y="900"'),
      'sommercup.ppen',
    )

    expect(
      await screen.findByText(/finnes ikke i den nye løypa/),
    ).toBeInTheDocument()
  })
})

describe('nytt OCAD-kart uten koordinatsystem', () => {
  /** En minimal OCAD-fil med bare skalaparameteret, se ocadKoordinatsystem.test.ts. */
  function ocadMed(skala: string): File {
    const blokk = 64
    const pos = blokk + 4 + 256 * 16
    const bytes = new Uint8Array(pos + 160)
    const dv = new DataView(bytes.buffer)
    dv.setUint16(0, 0x0cad, true)
    dv.setInt16(4, 12, true)
    dv.setInt32(32, blokk, true)
    dv.setInt32(blokk + 4, pos, true)
    dv.setInt32(blokk + 8, 160, true)
    dv.setInt32(blokk + 12, 1039, true)
    bytes.set(new TextEncoder().encode(skala), pos)
    return new File([bytes], 'ytre torridal.ocd')
  }

  const UTEN = '\tm10000\tx435512\ty6450577\ta0\ti1000'
  const BILDEKART: RevisionDialogProps['bildekart'] = {
    georef: {
      kind: 'projeksjon',
      epsg: 25832,
      easting: 435512,
      northing: 6450577,
      scale: 10000,
      grivation: 0,
    },
    ramme: {
      easting: 435512,
      northing: 6450577,
      scale: 10000,
      code: 25832,
      name: 'ETRS89 / UTM zone 32N',
      grivation: 0,
    },
    omtrent: null,
    sisteVisning: null,
  }

  it('advarer, og setter koordinatsystemet inn i fila når origo stemmer', async () => {
    const props = oppsett({ bildekart: BILDEKART })
    await userEvent.upload(
      screen.getByLabelText(/Last opp eller slipp nytt bakgrunnskart/),
      ocadMed(UTEN),
    )

    expect(await screen.findByText('Kartfila mangler koordinatsystem.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ta i bruk med koordinatsystem' }))

    const [, buffer, note] = vi.mocked(props.onAddMap).mock.calls[0]
    expect(new TextDecoder().decode(buffer)).toContain('\ti8007')
    expect(note).toMatch(/arvet fra forrige kart/)
  })

  it('advarer ikke når kartet i bruk er kalibrert for hånd', async () => {
    oppsett({
      bildekart: {
        ...BILDEKART,
        georef: {
          kind: 'kalibrering',
          points: [],
        } as unknown as NonNullable<RevisionDialogProps['bildekart']>['georef'],
      },
    })
    await userEvent.upload(
      screen.getByLabelText(/Last opp eller slipp nytt bakgrunnskart/),
      ocadMed(UTEN),
    )

    expect(await screen.findByRole('button', { name: 'Ta i bruk' })).toBeInTheDocument()
    expect(screen.queryByText(/mangler koordinatsystem/)).not.toBeInTheDocument()
  })
})
