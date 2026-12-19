import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EksportDialog, type EksportDialogProps } from './EksportDialog'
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
  mapFile: 'vestheiene.ocd',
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
  fileName: 'vestheiene.ocd',
  at: '2026-07-20T10:00:00.000Z',
  byteLength: 4096,
}

function oppsett(over: Partial<EksportDialogProps> = {}) {
  const props: EksportDialogProps = {
    event: EVENT,
    statuses: new Map(),
    annotations: [],
    naming: { title: 'Sommercup', eventDate: '2026-08-14' },
    onEksportGpx: vi.fn(),
    gpxAntall: 2,
    gjeldendeFiler: [LØYPEREV, KARTREV],
    nedlastbare: new Set(['r1', 'r2']),
    onLastNedFil: vi.fn().mockResolvedValue(undefined),
    onClose: vi.fn(),
    ...over,
  }
  render(<EksportDialog {...props} />)
  return props
}

const knapp = (navn: RegExp) => screen.getByRole('button', { name: navn })

beforeEach(() => {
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
    await userEvent.click(knapp(/IOF XML/))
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
    oppsett({ onKartbilde })
    await userEvent.selectOptions(screen.getByLabelText('Bildeformat'), 'jpeg')
    await userEvent.selectOptions(screen.getByLabelText('Oppløsning'), '300')
    await userEvent.click(knapp(/Last ned bilde/))
    expect(onKartbilde).toHaveBeenCalledWith('jpeg', 300, true)
    await waitFor(() => expect(screen.getByText(/4000 × 3000 piksler/)).toBeInTheDocument())
  })

  it('kan laste ned filene hver for seg', async () => {
    const onKartbilde = vi.fn().mockResolvedValue({ bredde: 100, høyde: 100, dpi: 150, epsg: 25832 })
    oppsett({ onKartbilde })
    await userEvent.selectOptions(screen.getByLabelText('Pakking'), 'filer')
    await userEvent.click(knapp(/Last ned bilde/))
    expect(onKartbilde).toHaveBeenCalledWith('png', 150, false)
  })

  it('er stengt når kartet ikke er georeferert', () => {
    oppsett()
    expect(knapp(/Last ned bilde/)).toBeDisabled()
  })
})

describe('til Livelox', () => {
  it('lager filene og sier hvor mange løyper det ble', async () => {
    const onLivelox = vi.fn().mockResolvedValue({ løyper: 3, advarsler: [] })
    oppsett({ onLivelox, tilWgs84: () => ({ lat: 60, lon: 10 }) })
    expect(screen.getByText(/postene GPS-posisjon, så alt legger seg på plass/)).toBeInTheDocument()
    await userEvent.click(knapp(/Last ned til Livelox/))
    expect(onLivelox).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByText(/3 løyper lastet ned/)).toBeInTheDocument())
  })

  it('sier fra når kartet ikke er georeferert', () => {
    oppsett({ onLivelox: vi.fn() })
    expect(screen.getByText(/kartet og postene må legges på plass der/)).toBeInTheDocument()
  })
})
