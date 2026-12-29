import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Eksportpanel, type EksportpanelProps, type Eksportside } from './Eksportpanel'
import type { CourseRevision, MapRevision } from '../lib/revisions'
import type { EventData } from '../lib/types'

const post = (id: string, code: string) => ({
  id,
  kind: 'normal' as const,
  code,
  x: 100,
  y: 200,
  descriptions: [{ box: 'D' as const, ref: '1.3' }],
})

const EVENT: EventData = {
  title: 'Sommercup',
  mapFile: 'heimby.ocd',
  mapScale: 10000,
  controls: [post('c1', '31'), post('c2', '32')],
  courses: [
    { id: 'k1', name: 'A-løypa', controlIds: ['c1', 'c2'], lengthM: 4200 },
  ],
}

const LØYPEREV: CourseRevision = {
  id: 'r1',
  eventId: 'e1',
  kind: 'løype',
  n: 3,
  fileName: 'sommercup.ppen',
  at: '2026-08-01T10:00:00.000Z',
  event: EVENT,
}

const KARTREV: MapRevision = {
  id: 'r2',
  eventId: 'e1',
  kind: 'kart',
  n: 1,
  fileName: 'heimby.ocd',
  at: '2026-07-20T10:00:00.000Z',
  byteLength: 4096,
}

type Props = Omit<EksportpanelProps, 'side' | 'onSide'>

/** Siden ligger i App; her holdes den av testen. */
function MedSide({ start, ...props }: Props & { start: Eksportside | null }) {
  const [side, setSide] = useState(start)
  return <Eksportpanel {...props} side={side} onSide={setSide} />
}

/** `side` åpner eksporten på siden sin, uten den vises lista. */
function oppsett(over: Partial<Props> = {}, side: Eksportside | null = null) {
  const props: Props = {
    event: EVENT,
    statuses: new Map(),
    annotations: [],
    naming: { title: 'Sommercup', eventDate: '2026-08-14' },
    onEksportGpx: vi.fn(),
    gpxAntall: 2,
    gjeldendeFiler: [LØYPEREV, KARTREV],
    nedlastbare: new Set(['r1', 'r2']),
    onLastNedFil: vi.fn().mockResolvedValue(undefined),
    ...over,
  }
  render(<MedSide {...props} start={side} />)
  return props
}

const knapp = (navn: RegExp | string) => screen.getByRole('button', { name: navn })

beforeEach(() => {
  // Valgene huskes på enheten, og skal ikke følge med til neste test.
  localStorage.clear()
  // jsdom har ingen nedlastingsmappe, og `click()` på en lenke med `download`
  // ville forsøkt å navigere. Det er selve blob-en og filnavnet som er verdt å
  // sjekke, og de går gjennom disse to.
  URL.createObjectURL = vi.fn(() => 'blob:test')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

describe('eksportpanelet', () => {
  it('samler alle eksportene på ett sted', () => {
    oppsett()
    expect(knapp(/GPX/)).toBeEnabled()
    expect(knapp(/CSV/)).toBeEnabled()
    expect(knapp(/PDF/)).toBeEnabled()
    // Løypefila og kartfila, med versjonsnummeret på hver.
    expect(screen.getByText('Løypefil v3')).toBeInTheDocument()
    expect(screen.getByText('Bakgrunnskart v1')).toBeInTheDocument()
  })

  it('sier hvorfor gpx ikke kan lastes ned uten kalibrering', () => {
    // Uten georeferering finnes det ingen posisjoner å skrive i fila, og en
    // knapp som bare ikke gjorde noe ville sett ut som en feil.
    oppsett({ onEksportGpx: undefined })
    expect(knapp(/GPX/)).toBeDisabled()
    expect(screen.getByText(/kalibreres/)).toBeInTheDocument()
  })

  it('sier hvilken løype gpx-fila gjelder', () => {
    // Fila følger løypevalget i toppbaren, og den som tror han får hele
    // arrangementet skal se noe annet før han går ut med klokka.
    oppsett({ løypenavn: 'A-løypa', gpxAntall: 2 })
    expect(screen.getByText(/løypa A-løypa, 2 poster/)).toBeInTheDocument()
  })

  it('laster ned regnearket under et filnavn som sorterer seg selv', async () => {
    const lenker: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      lenker.push(this.download)
    })

    oppsett()
    await userEvent.click(knapp(/CSV/))
    expect(lenker).toEqual(['2026-08-14 Sommercup postoversikt.csv'])
  })

  it('laster ned løypene som IOF XML, navngitt etter versjonen', async () => {
    const lenker: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      lenker.push(this.download)
    })

    oppsett()
    await userEvent.click(knapp(/Last ned løypene som IOF XML/))
    expect(lenker).toEqual(['2026-08-14 Sommercup løyper v03.xml'])

    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob
    const xml = await blob.text()
    expect(xml).toContain('<CourseData')
    expect(xml).toContain('<Name>A-løypa</Name>')
  })

  it('sier fra når feltrettelser ikke er med i IOF XML-fila', () => {
    // Fila er versjonen som er i bruk. En kode rettet i skogen står ikke i den
    // før den er skrevet inn i en versjon, og det skal ikke komme som en
    // overraskelse hos tidtakeren.
    oppsett({
      statuses: new Map([
        ['c1', { controlId: 'c1', state: 'utsatt' as const, code: '131' }],
      ]),
    })
    expect(screen.getByText(/1 post med rettelser/)).toBeInTheDocument()
  })

  it('henter gjeldende løypefil slik den ble lastet opp', async () => {
    const { onLastNedFil } = oppsett()
    await userEvent.click(knapp(/Last ned løypefil v3/))
    expect(onLastNedFil).toHaveBeenCalledWith('r1')
  })

  it('lar være å tilby en fil som ikke ligger på enheten', () => {
    // Arrangementer fra før originalfilene ble tatt vare på har ingenting å gi
    // tilbake. Da er det bedre å si det enn å feile når knappen trykkes.
    oppsett({ nedlastbare: new Set(['r2']) })
    expect(
      screen.getByText('Fila ligger ikke på denne enheten.'),
    ).toBeInTheDocument()
    expect(knapp(/Last ned løypefil v3/)).toBeDisabled()
  })

  it('viser feilen framfor å svelge den når nedlastingen ryker', async () => {
    oppsett({
      onLastNedFil: vi
        .fn()
        .mockRejectedValue(
          new Error('Denne versjonen har ingen fil å laste ned.'),
        ),
    })
    await userEvent.click(knapp(/Last ned løypefil v3/))
    await waitFor(() =>
      expect(
        screen.getByText('Denne versjonen har ingen fil å laste ned.'),
      ).toBeInTheDocument(),
    )
  })
})

describe('kartet som bilde', () => {
  it('ber om formatet og oppløsningen som er valgt, og sier hva det ble', async () => {
    const onKartbilde = vi.fn().mockResolvedValue({ bredde: 4000, høyde: 3000, dpi: 300, epsg: 25832 })
    oppsett({ onKartbilde }, 'kartbilde')
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'jpeg')
    await userEvent.selectOptions(screen.getByLabelText('Oppløsning'), '300')
    await userEvent.click(knapp('Last ned bildet'))
    expect(onKartbilde).toHaveBeenCalledWith({ format: 'jpeg', dpi: 300, somZip: true, relieff: null })
    await waitFor(() => expect(screen.getByText(/4000 × 3000 piksler/)).toBeInTheDocument())
  })

  it('kan laste ned filene hver for seg', async () => {
    const onKartbilde = vi.fn().mockResolvedValue({ bredde: 100, høyde: 100, dpi: 150, epsg: 25832 })
    oppsett({ onKartbilde }, 'kartbilde')
    await userEvent.selectOptions(screen.getByLabelText('Pakking'), 'filer')
    await userEvent.click(knapp('Last ned bildet'))
    expect(onKartbilde).toHaveBeenCalledWith({ format: 'png', dpi: 150, somZip: false, relieff: null })
  })

  it('er stengt når kartet ikke er georeferert', () => {
    oppsett()
    expect(knapp('Kartet som georeferert bilde')).toBeDisabled()
    expect(screen.getByText(/må være georeferert i UTM/)).toBeInTheDocument()
  })
})

describe('bildene med høyderelieff', () => {
  const lager = new Map<string, string>()
  beforeEach(() => {
    lager.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => lager.get(k) ?? null,
      setItem: (k: string, v: string) => void lager.set(k, v),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('lager løypene som bilder med kartet under og relieff, og husker valget for seg', async () => {
    const onLøypebilder = vi.fn().mockResolvedValue({ bilder: 2, advarsler: [] })
    oppsett({ onLøypebilder, kanRelieff: true, georeferert: true }, 'løypebilder')
    expect(screen.getByText(/Bildene har plasseringen i seg, og world-fil og .prj/)).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'jpeg')
    await userEvent.selectOptions(screen.getByLabelText('Høyderelieff'), 'sterk')
    await userEvent.click(knapp(/Last ned bildene/))
    expect(onLøypebilder).toHaveBeenCalledWith({
      format: 'jpeg',
      dpi: 300,
      relieff: 'sterk',
      // Uten nordlinjer og postbeskrivelse til de krysses av.
      utenNordlinjer: true,
      utenBeskrivelse: true,
      egetUtsnitt: false,
      medUtenLøype: false,
      gaflinger: null,
    })
    expect(lager.get('loypebilder.relieff')).toBe('sterk')
    expect(lager.get('livelox.relieff')).toBeUndefined()
    await waitFor(() => expect(screen.getByText(/2 bilder lastet ned/)).toBeInTheDocument())
  })

  it('spør hvordan de gaflede løypene skal bli bilder', async () => {
    const onLøypebilder = vi.fn().mockResolvedValue({ bilder: 5, advarsler: [] })
    oppsett({ onLøypebilder, gaflinger: { alle: 16, valgte: 4 } }, 'løypebilder')
    // Kartet med alle gaflingene er med til det krysses bort.
    expect(screen.getByLabelText('Også alle gaflingene på ett kart')).toBeChecked()
    await userEvent.click(screen.getByLabelText('Også kartet uten løype'))
    await userEvent.click(knapp(/Last ned bildene/))
    expect(onLøypebilder).toHaveBeenLastCalledWith(expect.objectContaining({
      medUtenLøype: true,
      gaflinger: { slag: 'tonet', medSamlet: true, bareValgte: true },
    }))
    await userEvent.click(screen.getByLabelText(/Bare de 4 av 16/))
    await userEvent.click(screen.getByLabelText('Også alle gaflingene på ett kart'))
    await userEvent.selectOptions(screen.getByLabelText('Bilder av gaflingene'), 'hver')
    await userEvent.click(knapp(/Last ned bildene/))
    expect(onLøypebilder).toHaveBeenLastCalledWith(expect.objectContaining({
      gaflinger: { slag: 'hver', medSamlet: false, bareValgte: false },
    }))
  })

  it('gir hele kartet høyderelieff når det er valgt', async () => {
    const onKartbilde = vi.fn().mockResolvedValue({ bredde: 100, høyde: 100, dpi: 150, epsg: 25832, advarsler: [] })
    oppsett({ onKartbilde, kanRelieff: true }, 'kartbilde')
    await userEvent.selectOptions(screen.getByLabelText('Høyderelieff'), 'svak')
    await userEvent.click(knapp('Last ned bildet'))
    expect(onKartbilde).toHaveBeenCalledWith({ format: 'png', dpi: 150, somZip: true, relieff: 'svak' })
  })

  it('har ikke høyderelieff når kartet ikke er i UTM', () => {
    oppsett({ onLøypebilder: vi.fn(), onKartbilde: vi.fn() }, 'løypebilder')
    expect(screen.queryByLabelText(/Høyderelieff/)).toBeNull()
    expect(screen.getByText(/bildene får ingen world-fil/)).toBeInTheDocument()
  })
})

describe('til Livelox', () => {
  const STANDARD = {
    relieff: null,
    utenNordlinjer: true,
    utenLayout: false,
    anbefaltOppløsning: false,
    løypetrykk: 'svg',
    dekning: { strek: 'blandet', numre: 1 },
    nummerkant: true,
    løypefil: 'iof',
  }
  const lager = new Map<string, string>()
  beforeEach(() => {
    lager.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => lager.get(k) ?? null,
      setItem: (k: string, v: string) => void lager.set(k, v),
    })
  })
  afterEach(() => vi.unstubAllGlobals())
  const åpneAvansert = () => userEvent.click(knapp(/Avanserte innstillinger/))

  it('viser bare utsnittet og høyderelieffet til vanlig', async () => {
    const utsnitt = {
      valg: { valgt: { ark: '' }, eget: null },
      ark: [{ nøkkel: '', navn: 'Alle poster' }],
      onVelg: vi.fn(),
      onEndre: vi.fn(),
      endrer: false,
      størrelse: null,
    }
    oppsett({ onLivelox: vi.fn(), kanRelieff: true, utsnitt }, 'livelox')
    expect(screen.getAllByRole('combobox')).toEqual([screen.getByLabelText('Utsnitt'), screen.getByLabelText('Høyderelieff')])
    expect(screen.queryByRole('checkbox')).toBeNull()
    await åpneAvansert()
    expect(screen.getByLabelText('Ringer og streker')).toHaveValue('blandet')
    expect(screen.getByLabelText('Postnumre')).toHaveValue('100')
    expect(screen.getByLabelText('Hvit kant på postnumrene')).toBeChecked()
  })

  it('sier hvor mange avanserte valg som er endret, og går tilbake til standard', async () => {
    lager.set('livelox.loypetrykk', '"pdf"')
    lager.set('livelox.nordlinjer', 'true')
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 1, advarsler: [] })
    oppsett({ onLivelox }, 'livelox')
    expect(knapp(/Avanserte innstillinger/)).toHaveTextContent('2 endret')
    await åpneAvansert()
    await userEvent.click(knapp('Tilbake til standard'))
    expect(screen.queryByRole('button', { name: 'Tilbake til standard' })).toBeNull()
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledWith(STANDARD)
  })

  it('lager filene og sier hvor mange løyper det ble', async () => {
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 3, advarsler: [] })
    oppsett({ onLivelox, tilWgs84: () => ({ lat: 60, lon: 10 }) }, 'livelox')
    expect(screen.getByText(/Kartet er georeferert, så alt legger seg på plass/)).toBeInTheDocument()
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByText(/3 løyper lastet ned/)).toBeInTheDocument())
  })

  it('tilbyr høyderelieff når kartet er i UTM, og husker valget', async () => {
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 1, advarsler: [] })
    oppsett({ onLivelox, kanRelieff: true }, 'livelox')
    await userEvent.selectOptions(screen.getByLabelText('Høyderelieff'), 'middels')
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledWith({ ...STANDARD, relieff: 'middels' })
    expect(lager.get('livelox.relieff')).toBe('middels')
  })

  it('har ikke høyderelieff uten georeferering i UTM', async () => {
    lager.set('livelox.relieff', 'sterk')
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 1, advarsler: [] })
    oppsett({ onLivelox }, 'livelox')
    expect(screen.queryByLabelText('Høyderelieff')).toBeNull()
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledWith(STANDARD)
  })

  it('lar kartet følge et ark eller et eget utsnitt, og husker nordlinjene', async () => {
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 1, advarsler: [] })
    const onVelg = vi.fn()
    const utsnitt = {
      valg: { valgt: { ark: '' }, eget: null },
      ark: [{ nøkkel: '', navn: 'Alle poster' }, { nøkkel: '1', navn: 'Lang' }],
      onVelg,
      onEndre: vi.fn(),
      endrer: false,
      størrelse: null,
    }
    oppsett({ onLivelox, utsnitt }, 'livelox')
    const velger = screen.getByLabelText('Utsnitt')
    await userEvent.selectOptions(velger, 'Arket til Lang')
    expect(onVelg).toHaveBeenLastCalledWith({ ark: '1' })
    await userEvent.selectOptions(velger, 'Eget utsnitt')
    expect(onVelg).toHaveBeenLastCalledWith('eget')
    await åpneAvansert()
    await userEvent.click(screen.getByLabelText('Nordlinjer'))
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledWith({ ...STANDARD, utenNordlinjer: false })
    expect(lager.get('livelox.nordlinjer')).toBe('true')
  })

  it('lar brukeren velge løypetrykk, løypefil og oppløsning, og husker det', async () => {
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 1, advarsler: [] })
    oppsett({ onLivelox }, 'livelox')
    await åpneAvansert()
    await userEvent.selectOptions(screen.getByLabelText('Løypetrykk'), 'pdf')
    await userEvent.selectOptions(screen.getByLabelText('Poster'), 'ppen')
    await userEvent.selectOptions(screen.getByLabelText('Oppløsning'), 'anbefalt')
    await userEvent.click(screen.getByLabelText('Ramme og tittel på kartet'))
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledWith({
      ...STANDARD, løypetrykk: 'pdf', løypefil: 'ppen', anbefaltOppløsning: true, utenLayout: true,
    })
    expect(lager.get('livelox.loypefil')).toBe('"ppen"')
  })

  it('lar strekene, numrene og kanten endres hver for seg, og husker det', async () => {
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 1, advarsler: [] })
    oppsett({ onLivelox }, 'livelox')
    await åpneAvansert()
    await userEvent.selectOptions(screen.getByLabelText('Ringer og streker'), '70 %')
    await userEvent.selectOptions(screen.getByLabelText('Postnumre'), 'Blandet (multiply)')
    await userEvent.click(screen.getByLabelText('Hvit kant på postnumrene'))
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledWith({ ...STANDARD, dekning: { strek: 0.7, numre: 'blandet' }, nummerkant: false })
    expect(lager.get('livelox.trykk.strek')).toBe('"70"')
    expect(lager.get('livelox.trykk.kant')).toBe('false')
    await userEvent.selectOptions(screen.getByLabelText('Løypetrykk'), 'uten')
    expect(screen.queryByLabelText('Postnumre')).toBeNull()
  })

  it('sier fra når kartet ikke er georeferert', () => {
    oppsett({ onLivelox: vi.fn() }, 'livelox')
    expect(screen.getByText(/kartet og postene må legges på plass der/)).toBeInTheDocument()
  })
})

describe('lista og sidene', () => {
  it('åpner en eksport med valg på sin egen side, og går tilbake til raden', async () => {
    oppsett({ onLivelox: vi.fn(), onLøypebilder: vi.fn() })
    // Valgene står ikke i lista: den skal være lett å lese.
    expect(screen.queryByRole('combobox')).toBeNull()
    await userEvent.click(knapp('Til Livelox'))
    expect(screen.getByRole('heading', { name: 'Til Livelox' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: /GPX/ })).toBeNull()
    await userEvent.click(knapp('Alle eksportene'))
    expect(knapp('Til Livelox')).toHaveFocus()
  })

  it('viser svaret ved raden når brukeren har gått tilbake mens filene lages', async () => {
    let ferdig = (_: { løyper: number; advarsler: string[] }) => {}
    const onLivelox = vi.fn(() => new Promise<{ løyper: number; advarsler: string[] }>((r) => { ferdig = r }))
    oppsett({ onLivelox }, 'livelox')
    await userEvent.click(knapp('Last ned til Livelox'))
    await userEvent.click(knapp('Alle eksportene'))
    expect(screen.getByText('Lager filene …')).toBeInTheDocument()
    ferdig({ løyper: 2, advarsler: [] })
    expect(await screen.findByText(/2 løyper lastet ned/)).toBeInTheDocument()
  })

  it('har bare kartet og filene for et kart uten løp', () => {
    oppsett({ bareKart: true, onKartbilde: vi.fn(), onSomOcad: vi.fn() })
    expect(screen.queryByText('Postene')).toBeNull()
    expect(screen.queryByText('Løypene')).toBeNull()
    expect(knapp('Kartet som georeferert bilde')).toBeEnabled()
    expect(knapp(/Last ned bakgrunnskart v1/)).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Løypene som OCAD-løypefil' })).toBeNull()
  })

  it('sier fra om en OCAD-fil appen har skrevet i', () => {
    oppsett({ gjeldendeFiler: [LØYPEREV, { ...KARTREV, endringer: { objekter: [], basis: 'r0' } } as unknown as MapRevision] })
    expect(screen.getByRole('note')).toHaveTextContent('ikke bruk den som ny originalfil')
  })
})
