import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

// Løypefila leses av `readCourseFile`, som drar med seg hele OCAD-parseren.
// Importskjermen skal bare vise fram det parseren fant, så her mates den rett.
vi.mock('../lib/courseFile', () => ({ readCourseFile: vi.fn() }))

import { readCourseFile } from '../lib/courseFile'
import { ImportView, type ImportViewProps } from './ImportView'
import type { EventData } from '../lib/types'
import type { StoredEvent } from '../lib/db'

/**
 * Veien inn for den som har fått en delelenke.
 *
 * Nettopp denne brukeren har aldri åpnet appen før og har ingen filer å velge,
 * så feltet må ta imot det hen faktisk har i utklippstavla — og det er like
 * gjerne hele lenka som nøkkelen alene.
 */
function oppsett(over: Partial<ImportViewProps> = {}) {
  const props: ImportViewProps = {
    existing: [],
    person: { firstName: 'Ståle', lastName: 'Gjelsten' },
    onEditName: vi.fn(),
    onOpen: vi.fn(),
    onDelete: vi.fn(),
    onImport: vi.fn(),
    onBliMed: vi.fn().mockResolvedValue(undefined),
    ...over,
  }
  render(<ImportView {...props} />)
  return props
}

const NØKKEL = 'K7QM2-ZBXR9-TFNP3-AWC4D'

/** En løypefil som viser til bakgrunnskartene `kart`. */
function løypefil(kart: string[]): EventData {
  return {
    title: 'Heimby-løpet',
    mapFile: kart[0] ?? '',
    mapFiles: kart,
    mapScale: 10000,
    controls: [],
    courses: [],
  }
}

/** En fil som består OCAD-sjekken: de to første bytene er 0x0CAD. */
function ocadFil(navn: string): File {
  return new File([new Uint8Array([0xad, 0x0c, 0, 0])], navn)
}

function lagretLøp(over: Partial<StoredEvent> = {}): StoredEvent {
  return {
    id: 'lop-1',
    title: 'Sommercup 4',
    eventDate: '2027-06-15',
    courseRevId: 'c1',
    mapRevId: 'm1',
    controlCount: 18,
    createdAt: '2027-06-01T10:00:00.000Z',
    updatedAt: '2027-06-01T10:00:00.000Z',
    ...over,
  }
}

const MODULKNAPPER = [
  /^Kartendringer/,
  /^Postutsetting og løypekontroll/,
  /^Løypelegging/,
  /^Spesialkart/,
]

/** Lar akkurat disse modulene stå valgt, og går videre til skjemaet. */
async function velgModuler(...navn: RegExp[]) {
  const nytt = screen.queryByRole('button', { name: /^Nytt$/ })
  if (nytt) await userEvent.click(nytt)
  for (const n of MODULKNAPPER) {
    const knapp = screen.getByRole('button', { name: n })
    const skal = navn.some((m) => m.source === n.source)
    if ((knapp.getAttribute('aria-pressed') === 'true') !== skal) await userEvent.click(knapp)
  }
  await userEvent.click(screen.getByRole('button', { name: /^Fortsett/ }))
}

async function åpneNyttLøp() {
  await velgModuler(/^Løypelegging/, /^Postutsetting og løypekontroll/)
}

async function åpneBliMed() {
  const knapp =
    screen.queryByRole('button', { name: /Bli med i et løp/ }) ??
    screen.getByRole('button', { name: /^Bli med$/ })
  await userEvent.click(knapp)
}

async function velgLøypefil(kart: string[]) {
  vi.mocked(readCourseFile).mockResolvedValue({
    event: løypefil(kart),
    buffer: new ArrayBuffer(0),
  })
  await userEvent.upload(
    screen.getByLabelText(/Trykk eller slipp løypefila her/),
    new File(['<CourseFile/>'], 'løyper.ppen'),
  )
}

/**
 * Løypefiler fra OCAD kan vise til flere bakgrunnskart. Appen lagrer ett, og
 * det er ikke gitt at det er det første i fila — sprintkartet og påtrykksarket
 * står der på like fot med skogskartet.
 */
describe('flere bakgrunnskart i løypefila', () => {
  it('lar deg velge hvilket av dem du laster opp', async () => {
    oppsett()
    await åpneNyttLøp()
    await velgLøypefil(['skogen.ocd', 'sprinten.ocd'])

    const skogen = await screen.findByRole('button', { name: 'skogen.ocd' })
    const sprinten = screen.getByRole('button', { name: 'sprinten.ocd' })
    // Det første i fila er forslaget, slik appen alltid har gjettet.
    expect(skogen).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(sprinten)
    expect(sprinten).toHaveAttribute('aria-pressed', 'true')
    expect(skogen).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(/Løypefila bruker «sprinten.ocd»/)).toBeInTheDocument()
  })

  it('spør ikke når løypefila bare viser til ett kart', async () => {
    oppsett()
    await åpneNyttLøp()
    await velgLøypefil(['skogen.ocd'])

    expect(await screen.findByText(/Løypefila bruker «skogen.ocd»/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Hvilket/ })).not.toBeInTheDocument()
  })

  it('godtar hvilket som helst av kartene uten å advare', async () => {
    oppsett()
    await åpneNyttLøp()
    await velgLøypefil(['skogen.ocd', 'sprinten.ocd'])
    await userEvent.upload(
      await screen.findByLabelText(/Trykk eller slipp kartet her/),
      ocadFil('sprinten.ocd'),
    )

    expect(screen.queryByText(/Sjekk at du valgte riktig kart/)).not.toBeInTheDocument()
    // Filen forteller selv hvilket av kartene det er — da er valget tatt.
    expect(screen.getByRole('button', { name: 'sprinten.ocd' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('sier fra når kartet ikke er noen av dem', async () => {
    oppsett()
    await åpneNyttLøp()
    await velgLøypefil(['skogen.ocd', 'sprinten.ocd'])
    await userEvent.upload(
      await screen.findByLabelText(/Trykk eller slipp kartet her/),
      ocadFil('et-annet.ocd'),
    )

    expect(
      await screen.findByText(
        'Løypefila viser til «skogen.ocd» og «sprinten.ocd». Sjekk at du valgte riktig kart.',
      ),
    ).toBeInTheDocument()
  })
})

describe('bli med på et delt arrangement', () => {
  it('tar imot en hel delelenke', async () => {
    const props = oppsett()
    await åpneBliMed()
    const dialog = screen.getByRole('dialog', { name: /Bli med på et delt arrangement/ })
    await userEvent.type(
      within(dialog).getByLabelText('Delingsnøkkel eller lenke'),
      `https://xn--lypelegging-54a.example.no/#/del/${NØKKEL}`,
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bli med' }))

    expect(props.onBliMed).toHaveBeenCalledWith(NØKKEL, expect.any(Function))
  })

  it('tar imot nøkkelen tastet uten bindestreker', async () => {
    const props = oppsett()
    await åpneBliMed()
    const dialog = screen.getByRole('dialog', { name: /Bli med på et delt arrangement/ })
    await userEvent.type(
      within(dialog).getByLabelText('Delingsnøkkel eller lenke'),
      'k7qm2zbxr9tfnp3awc4d',
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bli med' }))

    expect(props.onBliMed).toHaveBeenCalledWith(NØKKEL, expect.any(Function))
  })

  it('sier fra uten å spørre serveren når det ikke er en nøkkel', async () => {
    const props = oppsett()
    await åpneBliMed()
    const dialog = screen.getByRole('dialog', { name: /Bli med på et delt arrangement/ })
    await userEvent.type(
      within(dialog).getByLabelText('Delingsnøkkel eller lenke'),
      'ikke en nøkkel',
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bli med' }))

    expect(props.onBliMed).not.toHaveBeenCalled()
    expect(
      within(dialog).getByText(/ser ikke ut som en delingsnøkkel/),
    ).toBeInTheDocument()
  })

  it('viser hva som skjer mens kartet lastes ned', async () => {
    // Nedlastingen tar et minutt på et stort kart. Uten framdrift ser appen ut
    // til å ha hengt seg, og folk trykker på nytt.
    oppsett({
      onBliMed: vi.fn(async (_nøkkel, meld) => {
        meld({ steg: 'Laster ned kartet …', andel: 0.42 })
        await new Promise((r) => setTimeout(r, 50))
      }),
    })
    await åpneBliMed()
    const dialog = screen.getByRole('dialog', { name: /Bli med på et delt arrangement/ })
    await userEvent.type(
      within(dialog).getByLabelText('Delingsnøkkel eller lenke'),
      NØKKEL,
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bli med' }))

    expect(await within(dialog).findByText(/Laster ned kartet … 42 %/)).toBeInTheDocument()
  })

  it('viser feilen fra serveren framfor å bli stående og henge', async () => {
    oppsett({
      onBliMed: vi.fn().mockRejectedValue(new Error('Fant ingen arrangement med den nøkkelen.')),
    })
    await åpneBliMed()
    const dialog = screen.getByRole('dialog', { name: /Bli med på et delt arrangement/ })
    await userEvent.type(
      within(dialog).getByLabelText('Delingsnøkkel eller lenke'),
      NØKKEL,
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bli med' }))

    expect(
      await within(dialog).findByText('Fant ingen arrangement med den nøkkelen.'),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Bli med' })).toBeEnabled()
  })
})

/**
 * Det vanlige er å legge løypene i appen. Da skal kartet, navnet og datoen
 * være nok, og løypefila et valg man kan åpne — ikke et felt man må forbi.
 */
describe('nytt arrangement uten løypefil', () => {
  it('åpner arrangementet med bare kartet', async () => {
    const props = oppsett()
    await åpneNyttLøp()
    await userEvent.upload(
      screen.getByLabelText(/Trykk eller slipp kartet her/),
      ocadFil('skogen.ocd'),
    )
    await userEvent.type(screen.getByLabelText('Navn på løpet'), 'Kveldsløp')
    await userEvent.type(screen.getByLabelText('Dato for løpet'), '2027-05-12')
    const åpne = screen.getByRole('button', { name: 'Åpne arrangementet' })
    expect(åpne).toBeEnabled()
    await userEvent.click(åpne)
    expect(props.onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Kveldsløp',
        mapName: 'skogen.ocd',
        courseName: 'Kveldsløp.ppen',
        åpneVeiviser: false,
      }),
    )
  })

  it('starter oppsettveiviseren fra primærknappen', async () => {
    const props = oppsett()
    await åpneNyttLøp()
    await userEvent.upload(
      screen.getByLabelText(/Trykk eller slipp kartet her/),
      ocadFil('skogen.ocd'),
    )
    await userEvent.type(screen.getByLabelText('Navn på løpet'), 'Sommercup')
    await userEvent.type(screen.getByLabelText('Dato for løpet'), '2027-06-15')
    const veiviser = screen.getByRole('button', { name: 'Start oppsettveiviser' })
    expect(veiviser).toBeEnabled()
    await userEvent.click(veiviser)
    expect(props.onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Sommercup',
        mapName: 'skogen.ocd',
        åpneVeiviser: true,
      }),
    )
  })

  it('tar imot OpenOrienteering Mapper-kart (.omap/.xmap) og avviser gammelt binærformat', async () => {
    const props = oppsett()
    await åpneNyttLøp()
    const gammel = new File([new Uint8Array([0x4f, 0x4d, 0x41, 0x50, 0x1d, 0, 0, 0])], 'gammel.omap')
    await userEvent.upload(screen.getByLabelText(/Trykk eller slipp kartet her/), gammel)
    expect(screen.getByText(/gammelt binært OpenOrienteering Mapper-format/i)).toBeInTheDocument()

    const xml = `<?xml version="1.0" encoding="UTF-8"?><map xmlns="http://openorienteering.org/apps/mapper/xml/v2" version="9"><georeferencing scale="10000"><projected_crs id="Local"/></georeferencing><colors count="0"/><symbols count="0"/><parts count="0"/></map>`
    const omap = new File([new TextEncoder().encode(xml)], 'skogen.omap')
    await userEvent.upload(screen.getByLabelText(/Trykk eller slipp kartet her/), omap)
    await userEvent.type(screen.getByLabelText('Navn på løpet'), 'OOMapper-løp')
    await userEvent.type(screen.getByLabelText('Dato for løpet'), '2027-05-13')
    await userEvent.click(screen.getByRole('button', { name: 'Åpne arrangementet' }))
    expect(props.onImport).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'OOMapper-løp', mapName: 'skogen.omap' }),
    )
  })

  it('forklarer hva appen er for den som kommer første gang', () => {
    const onHjelp = vi.fn()
    oppsett({ onHjelp })
    expect(
      screen.getByRole('heading', { name: /orienteringsløyper/ }),
    ).toBeInTheDocument()
  })

  it('åpner «Bli med»-dialogen med fokus i nøkkelfeltet', async () => {
    oppsett()
    await userEvent.click(screen.getByRole('button', { name: /Bli med i et løp/ }))
    const felt = screen.getByLabelText('Delingsnøkkel eller lenke')
    expect(felt).toBeInTheDocument()
    expect(document.activeElement).toBe(felt)
  })

  it('lenker til veiledningen for å komme i gang', async () => {
    const onHjelp = vi.fn()
    oppsett({ onHjelp })
    await userEvent.click(screen.getByRole('button', { name: 'Slik kommer du i gang' }))
    expect(onHjelp).toHaveBeenCalledWith('nytt-arrangement')
  })
})

describe('arbeidsbordet for tilbakevendende brukere', () => {
  it('viser arrangementene på serveren i den samme lista, og henter dem ved trykk', () => {
    oppsett({
      innlogget: true,
      existing: [lagretLøp({ eventDate: '2027-06-15' })],
      påServeren: [
        {
          id: 'fjernt',
          shareCode: NØKKEL,
          title: 'Nattcup',
          eventDate: '2027-06-20',
          updatedAt: '2027-01-01T00:00:00.000Z',
          nivå: 'felt',
          delt: true,
          trening: true,
        },
      ],
    })
    expect(screen.queryByRole('heading', { name: 'På serveren' })).not.toBeInTheDocument()
    const kommende = screen.getByRole('heading', { name: 'Kommende' })
      .nextElementSibling as HTMLElement
    const titler = within(kommende)
      .getAllByRole('button')
      .map((b) => b.textContent ?? '')
    expect(titler[0]).toMatch(/Sommercup 4/)
    expect(titler.some((t) => /Nattcup/.test(t) && /trening/.test(t))).toBe(true)
  })

  it('siler på løp og treninger, og søker i navnet', async () => {
    oppsett({
      existing: [
        lagretLøp({ id: 'a', title: 'Sommercup 4', eventDate: '2027-06-15' }),
        lagretLøp({ id: 'b', title: 'Tirsdagstrening', eventDate: '2027-06-16', steg: ['planlagt', 'utsatt', 'innhentet'] }),
        lagretLøp({ id: 'c', title: 'Kurvetrening', eventDate: '2027-06-23', steg: ['planlagt', 'utsatt', 'innhentet'] }),
        lagretLøp({ id: 'd', title: 'KM sprint', eventDate: '2025-09-01' }),
        lagretLøp({ id: 'e', title: 'Kolsås', eventDate: '', kartprosjekt: true }),
      ],
    })
    await userEvent.click(screen.getByRole('button', { name: /^Treninger/ }))
    expect(screen.getByText('Tirsdagstrening')).toBeInTheDocument()
    expect(screen.getByText('Kurvetrening')).toBeInTheDocument()
    expect(screen.queryByText('Sommercup 4')).not.toBeInTheDocument()
    expect(screen.queryByText('Kolsås')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^Alle/ }))
    await userEvent.type(screen.getByLabelText('Søk i arrangementene'), 'sprint 2025')
    expect(screen.getByText('KM sprint')).toBeInTheDocument()
    expect(screen.queryByText('Tirsdagstrening')).not.toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('Søk i arrangementene'))
    await userEvent.type(screen.getByLabelText('Søk i arrangementene'), 'finnes ikke')
    expect(screen.getByText('Ingen arrangementer passer «finnes ikke».')).toBeInTheDocument()
  })

  it('samler en serie til ett kort, som legger arrangementene ut når det trykkes på', async () => {
    const props = oppsett({
      existing: [
        lagretLøp({ id: 'a', title: 'Tirsdag 1', eventDate: '2027-03-02', serie: 'Tirsdagstreninger' }),
        lagretLøp({ id: 'b', title: 'Tirsdag 2', eventDate: '2027-03-09', serie: 'Tirsdagstreninger' }),
        lagretLøp({ id: 'c', title: 'Sommercup 4', eventDate: '2027-06-15' }),
      ],
    })
    const serie = screen.getByRole('button', { name: /^Tirsdagstreninger/ })
    expect(serie).toHaveAttribute('aria-expanded', 'false')
    expect(serie).toHaveTextContent('2 arrangementer')
    expect(screen.queryByText('Tirsdag 1')).not.toBeInTheDocument()

    await userEvent.click(serie)
    const gruppe = screen.getByRole('group', { name: 'Tirsdagstreninger' })
    await userEvent.click(within(gruppe).getByRole('button', { name: /^Tirsdag 2/ }))
    expect(props.onOpen).toHaveBeenCalledWith('b')
  })

  it('deler mange tidligere løp per år, med det nyeste åpent', () => {
    const år = (n: number, y: number) =>
      lagretLøp({ id: `${y}-${n}`, title: `Løp ${y}-${n}`, eventDate: `${y}-0${n}-01` })
    oppsett({ existing: [år(1, 2024), år(2, 2024), år(3, 2024), år(4, 2024), år(1, 2025), år(2, 2025), år(3, 2025)] })
    const årene = document.querySelectorAll('details.start-ar')
    expect([...årene].map((d) => d.querySelector('summary')?.textContent)).toEqual(['20253', '20244'])
    expect((årene[0] as HTMLDetailsElement).open).toBe(true)
    expect((årene[1] as HTMLDetailsElement).open).toBe(false)
  })

  it('deler opp i kommende og tidligere løp, og åpner ved klikk', async () => {
    const props = oppsett({
      existing: [
        lagretLøp({ id: 'gammelt', title: 'Høstløpet', eventDate: '2023-09-10', controlCount: 12 }),
        lagretLøp({ id: 'nytt', title: 'Vårløpet', eventDate: '2028-05-14', controlCount: 22, shareCode: 'ABC' }),
      ],
      innlogget: true,
    })

    expect(screen.getByRole('heading', { name: 'Kommende' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tidligere' })).toBeInTheDocument()
    // Med få arrangementer står verken valget eller søket.
    expect(screen.queryByLabelText('Søk i arrangementene')).not.toBeInTheDocument()
    expect(screen.getByText('På serveren')).toBeInTheDocument()
    expect(screen.getByText('Bare her')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^Vårløpet/ }))
    expect(props.onOpen).toHaveBeenCalledWith('nytt')
  })

  it('åpner Nytt løp automatisk når en kartfil slippes på vinduet', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><map xmlns="http://openorienteering.org/apps/mapper/xml/v2" version="9"><georeferencing scale="10000"><projected_crs id="Local"/></georeferencing><colors count="0"/><symbols count="0"/><parts count="0"/></map>`
    const omap = new File([new TextEncoder().encode(xml)], 'nytt-kart.omap')
    oppsett({
      existing: [lagretLøp()],
      slipp: { id: 1, filer: [omap] },
    })

    expect(await screen.findByRole('dialog', { name: 'Nytt løp' })).toBeInTheDocument()
    expect(await screen.findByText('nytt-kart.omap')).toBeInTheDocument()
  })

  it('viser hvor langt utsettingen er kommet, og hva som står ute etter løpet', async () => {
    oppsett({
      existing: [
        lagretLøp({ id: 'kommer', title: 'Kommer', eventDate: '2099-06-15', controlCount: 4 }),
        lagretLøp({ id: 'vart', title: 'Har vært', eventDate: '2000-06-15', controlCount: 3 }),
        lagretLøp({ id: 'kart', title: 'Bare kart', eventDate: '', kartprosjekt: true }),
      ],
      hentStatuser: vi.fn(async (id: string) =>
        id === 'kommer'
          ? [{ controlId: 'a', state: 'utsatt' as const }]
          : [
              { controlId: 'a', state: 'utsatt' as const },
              { controlId: 'b', state: 'innhentet' as const },
            ],
      ),
    })

    expect(await screen.findByText('1 av 4 satt ut')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Satt ut' })).toHaveAttribute(
      'aria-valuenow',
      '25',
    )
    expect(await screen.findByText('1 post står ute')).toBeInTheDocument()
  })

  it('henter nyere statuser fra serveren for et delt løp', async () => {
    // Enheten så sist at posten var satt ut; laget har hentet den inn siden.
    let statuser: { controlId: string; state: 'utsatt' | 'innhentet' }[] = [
      { controlId: 'a', state: 'utsatt' },
    ]
    const oppdaterStatuser = vi.fn(async () => {
      statuser = [{ controlId: 'a', state: 'innhentet' }]
      return true
    })
    oppsett({
      existing: [
        lagretLøp({ eventDate: '2000-06-15', controlCount: 1, shareCode: NØKKEL }),
        lagretLøp({ id: 'lokalt', title: 'Bare her', eventDate: '2000-06-16', controlCount: 1 }),
      ],
      hentStatuser: vi.fn(async () => statuser),
      oppdaterStatuser,
    })

    expect(await screen.findByText('Alt hentet inn')).toBeInTheDocument()
    // Et løp som ikke er delt, har ingenting å hente.
    expect(oppdaterStatuser).toHaveBeenCalledTimes(1)
  })

  it('viser statuslinja på kortene fra serveren', () => {
    oppsett({
      innlogget: true,
      påServeren: [
        {
          id: 'fjernt',
          shareCode: NØKKEL,
          title: 'Nattcup',
          eventDate: '2000-01-01',
          updatedAt: '2000-01-01T00:00:00.000Z',
          nivå: 'felt',
          delt: true,
          status: {
            total: 10,
            utsatt: 10,
            ute: 3,
            innhentet: 7,
            problem: 0,
            medInnhenting: true,
          },
        },
      ],
    })

    expect(screen.getByText('3 poster står ute')).toBeInTheDocument()
  })

  it('åpner opplastingsdialogen direkte for et ventende arrangement fra arrangørsystemet', () => {
    oppsett({
      venter: {
        id: 'ev-venter',
        nøkkel: NØKKEL,
        title: 'Klubbmesterskap',
        eventDate: '2027-09-02',
      },
    })

    expect(
      screen.getByRole('dialog', { name: /Last opp kartet til «Klubbmesterskap»/ }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Navn på løpet')).toHaveValue('Klubbmesterskap')
  })

  it('lar brukeren se og endre navnet fra profilknappen øverst', async () => {
    const props = oppsett({
      existing: [lagretLøp()],
      person: { firstName: 'Ståle', lastName: 'Gjelsten', rolle: 'løypelegger' },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Navnet ditt' }))
    expect(props.onEditName).toHaveBeenCalled()
  })
})

/**
 * Et kartbilde med world-fil ved siden av seg vet selv hvor det ligger, så
 * steget der brukeren peker ut kartet i et flyfoto hoppes over.
 */
describe('kartbilde med world-fil', () => {
  /** Et «PNG-bilde»: bare signaturen, størrelsen kommer fra `createImageBitmap`. */
  function pngFil(navn: string): File {
    return new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], navn)
  }
  const WORLD = '0.5\n0\n0\n-0.5\n598000.25\n6643999.75\n'
  const PRJ33 =
    'PROJCS["ETRS89 / UTM zone 33N",GEOGCS["ETRS89"],PROJECTION["Transverse_Mercator"],AUTHORITY["EPSG","25833"]]'

  async function fyllUt(filer: File[], over: Partial<ImportViewProps> = {}) {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 4000, height: 3000, close: () => {} }),
    )
    const props = oppsett(over)
    await åpneNyttLøp()
    await userEvent.upload(screen.getByLabelText(/Trykk eller slipp kartet her/), filer)
    await userEvent.type(await screen.findByLabelText(/Kartets målestokk/), '10000')
    await userEvent.type(screen.getByLabelText('Navn på løpet'), 'Skolekart')
    await userEvent.type(screen.getByLabelText('Dato for løpet'), '2027-05-12')
    return props
  }

  it('plasserer kartet med world-fila og .prj uten å spørre', async () => {
    const props = await fyllUt([
      pngFil('skolen.png'),
      new File([WORLD], 'skolen.pgw'),
      new File([PRJ33], 'skolen.prj'),
    ])
    expect(screen.getByText(/ETRS89 \/ UTM sone 33N/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Koordinatsystemet i world-fila')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Åpne arrangementet' }))
    const felt = vi.mocked(props.onImport).mock.calls[0][0]
    expect(felt.mapName).toBe('skolen.png')
    expect(felt.raster?.ramme.code).toBe(25833)
    expect(felt.raster?.ramme.easting).toBeCloseTo(598000, 6)
    expect(felt.raster?.ramme.northing).toBeCloseTo(6642500, 6)
    expect(felt.raster?.hjørner[1].x).toBeCloseTo(200, 6)
    vi.unstubAllGlobals()
  })

  it('lar brukeren velge UTM-sone når .prj-fila mangler', async () => {
    const props = await fyllUt([pngFil('skolen.png'), new File([WORLD], 'skolen.pgw')])
    const valg = screen.getByLabelText('Koordinatsystemet i world-fila')
    expect(valg).toHaveValue('25832')
    await userEvent.selectOptions(valg, '25833')
    // Primærknappen georefererer ikke lenger; den starter veiviseren.
    expect(screen.queryByRole('button', { name: /Georeferer/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start oppsettveiviser' }))
    const felt = vi.mocked(props.onImport).mock.calls[0][0]
    expect(felt.raster?.ramme.code).toBe(25833)
    expect(felt.åpneVeiviser).toBe(true)
    vi.unstubAllGlobals()
  })

  it('spør om posisjonen bare når UTM-sona må gjettes', async () => {
    const utenPrj = vi.fn()
    await fyllUt([pngFil('skolen.png'), new File([WORLD], 'skolen.pgw')], { onTrengerPosisjon: utenPrj })
    expect(utenPrj).toHaveBeenCalled()
    cleanup()

    const medPrj = vi.fn()
    await fyllUt(
      [pngFil('skolen.png'), new File([WORLD], 'skolen.pgw'), new File([PRJ33], 'skolen.prj')],
      { onTrengerPosisjon: medPrj },
    )
    expect(medPrj).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('bruker ikke en world-fil med et annet navn enn bildet', async () => {
    await fyllUt([pngFil('skolen.png'), new File([WORLD], 'annet.pgw')])
    expect(screen.getByText(/«annet\.pgw» har et annet navn enn bildet/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Georeferer og fortsett oppsett' })).toBeEnabled()
    vi.unstubAllGlobals()
  })

  it('sier fra om en world-fil som ikke er i meter', async () => {
    await fyllUt([
      pngFil('skolen.png'),
      new File(['0.00001\n0\n0\n-0.00001\n10.7\n59.9\n'], 'skolen.pgw'),
    ])
    expect(screen.getByText(/ikke i meter/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Åpne arrangementet' })).toBeDisabled()
    vi.unstubAllGlobals()
  })
})

/**
 * Den som bare vil rette, georeferere eller sammenligne et kart, skal slippe å
 * finne på et løp og en dato for det.
 */
describe('kart uten løp', () => {
  it('lager et kart uten dato og uten veiviser', async () => {
    const props = oppsett({ existing: [lagretLøp()] })
    await velgModuler(/^Kartendringer/)
    expect(screen.queryByLabelText('Dato for løpet')).not.toBeInTheDocument()
    await userEvent.upload(
      screen.getByLabelText(/Trykk eller slipp kartet her/),
      ocadFil('skogen.ocd'),
    )
    await userEvent.type(screen.getByLabelText('Navn på kartet'), 'Kolsås')
    await userEvent.click(screen.getByRole('button', { name: 'Åpne kartet' }))
    expect(props.onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Kolsås',
        eventDate: '',
        mapName: 'skogen.ocd',
        åpneVeiviser: false,
        kartprosjekt: true,
      }),
    )
  })

  it('står for seg på startsida', () => {
    oppsett({
      existing: [
        lagretLøp(),
        lagretLøp({ id: 'k', title: 'Kolsås', eventDate: '', kartprosjekt: true, updatedAt: '2026-12-01' }),
      ],
    })
    const kart = screen.getByRole('heading', { name: 'Kart uten løp' })
    // Kortet etter overskriften er kartet, ikke løpet.
    const kort = kart.nextElementSibling as HTMLElement
    expect(within(kort).getByText('Kolsås')).toBeInTheDocument()
    expect(within(kort).queryByText('Sommercup 4')).not.toBeInTheDocument()
  })
})

/**
 * Startsida spør hvilke moduler brukeren trenger, og skjemaet møter hen etter
 * svaret. Modulene følger med til arrangementet.
 */
describe('modulene', () => {
  it('viser de fire modulene første gang, alle valgt utenom Spesialkart', () => {
    oppsett()
    expect(screen.getByRole('heading', { name: 'Hva trenger du?' })).toBeInTheDocument()
    for (const n of MODULKNAPPER) {
      expect(screen.getByRole('button', { name: n })).toHaveAttribute(
        'aria-pressed',
        String(!n.source.includes('Spesialkart')),
      )
    }
    expect(screen.getByRole('button', { name: /^Fortsett/ })).toBeEnabled()
  })

  it('et trykk tar modulen ut, et til tar den med igjen', async () => {
    oppsett()
    const løyper = screen.getByRole('button', { name: /^Løypelegging/ })
    await userEvent.click(løyper)
    expect(løyper).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(løyper)
    expect(løyper).toHaveAttribute('aria-pressed', 'true')
  })

  it('kan ikke fortsette uten noen moduler', async () => {
    oppsett()
    for (const knapp of screen.getAllByRole('button', { pressed: true })) await userEvent.click(knapp)
    expect(screen.getByRole('button', { name: /^Fortsett/ })).toBeDisabled()
  })

  it('åpner løypefila for den som bare skal sette ut postene', async () => {
    oppsett()
    await velgModuler(/^Postutsetting og løypekontroll/)
    expect(screen.getByRole('dialog', { name: 'Nytt løp' })).toBeInTheDocument()
    expect(screen.getByText('Løypefila fra Purple Pen eller OCAD')).toBeVisible()
    expect(screen.getByLabelText(/Trykk eller slipp løypefila her/)).toBeVisible()
  })

  it('lagrer modulene på løpet', async () => {
    const props = oppsett()
    await velgModuler(/^Løypelegging/, /^Spesialkart/)
    await userEvent.upload(
      screen.getByLabelText(/Trykk eller slipp kartet her/),
      ocadFil('skogen.ocd'),
    )
    await userEvent.type(screen.getByLabelText('Navn på løpet'), 'Trening')
    await userEvent.type(screen.getByLabelText('Dato for løpet'), '2027-01-10')
    await userEvent.click(screen.getByRole('button', { name: 'Åpne arrangementet' }))
    expect(props.onImport).toHaveBeenCalledWith(
      expect.objectContaining({ moduler: ['løyper', 'spesialkart'] }),
    )
  })

  it('spør bak «Nytt» når brukeren alt har løp', async () => {
    oppsett({ existing: [lagretLøp()] })
    expect(screen.queryByRole('button', { name: /^Løypelegging/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Nytt$/ }))
    expect(screen.getByRole('dialog', { name: 'Hva trenger du?' })).toBeInTheDocument()
  })
})
