import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Utskriftsmodus, type UtskriftsmodusProps } from './Utskriftsmodus'
import type { Utskriftsmotor } from '../lib/trykk/utskriftMotor'
import type { Paatrykk } from '../lib/kartnorm'
import type { Utskriftsutgaver } from '../lib/trykk/utgaver'
import type { Control, EventData } from '../lib/types'

const lastNedFil = vi.hoisted(() => vi.fn())
vi.mock('../lib/eksport', async (original) => ({
  ...(await original<typeof import('../lib/eksport')>()),
  lastNedFil,
}))

const post = (id: string, kind: Control['kind'], x: number, y: number): Control => ({
  id,
  kind,
  x,
  y,
  descriptions: [],
})

const EVENT: EventData = {
  title: 'Høstløp',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('s', 'start', 0, 0), post('a', 'normal', 100, 60), post('m', 'finish', 50, 20)],
  courses: [
    { id: '1', name: 'A lang', controlIds: ['s', 'a', 'm'], lengthM: 2000 },
    {
      id: '2',
      name: 'C',
      controlIds: ['s', 'm'],
      lengthM: 500,
      utskrift: {
        // 105 × 148,5 mm i kartet er et A4-ark i dobbel størrelse.
        område: { minX: -20, minY: -10, maxX: 85, maxY: 138.5 },
        ark: { bredde: 210, høyde: 297 },
        målestokk: 5000,
      },
    },
  ],
}

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }

type Motor = Utskriftsmotor & {
  forhåndsvis: ReturnType<typeof vi.fn>
  lagPdf: ReturnType<typeof vi.fn>
}

function lagMotor(advarsler: string[][] = []): Motor {
  return {
    forhåndsvis: vi.fn(async (_side, område) => ({
      bilde: { width: 10, height: 10 } as ImageBitmap,
      område,
      advarsler: [],
    })),
    lagPdf: vi.fn(async (sider: unknown[]) => ({
      pdf: new Uint8Array([1, 2, 3]),
      advarsler: advarsler.length > 0 ? advarsler : sider.map(() => []),
    })),
    klokkebilder: vi.fn(),
    klokkefliser: vi.fn(),
    garminkart: vi.fn(),
    overlegg: vi.fn(),
    avslutt: vi.fn(),
  }
}

function lagProps(over: Partial<UtskriftsmodusProps> = {}, motor = lagMotor()) {
  const props: UtskriftsmodusProps = {
    tittel: 'Høstløp',
    event: EVENT,
    løypeId: '1',
    paatrykk: PAATRYKK,
    hentKart: vi.fn(async () => new ArrayBuffer(8)),
    lagMotor: () => motor,
    onLukk: vi.fn(),
    ...over,
  }
  return { props, motor }
}

function vis(over: Partial<UtskriftsmodusProps> = {}, motor = lagMotor()) {
  const r = lagProps(over, motor)
  render(<Utskriftsmodus {...r.props} />)
  åpneValg()
  return r
}

/** På en telefon (`panelUnder`) står valgene bak «Valg», så arket får plassen. */
function åpneValg() {
  const valg = screen.queryByRole('button', { name: 'Valg' })
  if (valg) fireEvent.click(valg)
}

/** Statusteksten under arkvalgene. */
const arkstatus = () => screen.getByText(/^Arket blir|Det er ingen poster å skrive ut\.$/)

/** Lagring i minnet: Node har sin egen localStorage, som ikke virker uten fil. */
function minnelager(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

beforeEach(() => {
  lastNedFil.mockClear()
  // jsdom har ikke lerret; forhåndsvisningen tegnes bare ikke.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('localStorage', minnelager())
  // Bolkene er sammenlagt til de åpnes; testene arbeider med dem åpne.
  for (const bolk of ['plassering', 'trykk']) localStorage.setItem(`loypelegging.foldet.utskrift.${bolk}`, '1')
})

describe('Utskriftsmodus', () => {
  it('viser valget av løyper per ark, og legger plassering og trykk sammen', async () => {
    for (const bolk of ['plassering', 'trykk']) localStorage.removeItem(`loypelegging.foldet.utskrift.${bolk}`)
    vis()
    expect(screen.getByRole('radio', { name: 'Én løype' })).toBeChecked()
    expect(screen.queryByRole('radiogroup', { name: 'Ruter på arket' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Trykk/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('viser avstanden mellom nordlinjene og sier fra når den er tettere enn normen', async () => {
    const motor = lagMotor()
    // 30 mm i et 1:10 000-kart: 300 m, som ISOM vil ha.
    motor.nordlinjeavstand = vi.fn(async () => 30)
    vis({}, motor)
    await userEvent.click(screen.getByRole('button', { name: /^Nordlinjer/ }))
    await screen.findByText(/Hver 300 m i terrenget/)
    expect(screen.queryByText(/enn normen/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /2× så tett/ }))
    expect(await screen.findByText(/Tettere enn normen: ISOM 2017-2 sier 300 m/)).toBeInTheDocument()
    expect(screen.getByText(/Hver 150 m i terrenget/)).toBeInTheDocument()
  })

  it('åpner med løypa som er valgt, og sier at den får plass', () => {
    vis()
    expect(screen.getByRole('heading', { name: 'Ark og målestokk · A lang' })).toBeInTheDocument()
    expect(screen.getByLabelText('Ta med A lang')).toBeChecked()
    expect(screen.getByLabelText('Ta med C')).not.toBeChecked()
    expect(screen.getByLabelText('Målestokk')).toHaveValue('10000')
    expect(screen.getByLabelText('Ark')).toHaveValue('a4-liggende')
    expect(arkstatus()).toHaveTextContent('Arket blir 297 × 210 mm. Løypa får plass.')
  })

  it('tegner forhåndsvisningen av arket med kartet rundt', async () => {
    const { motor } = vis()
    await waitFor(() => expect(motor.forhåndsvis).toHaveBeenCalled())
    const [side, område, piksler] = motor.forhåndsvis.mock.calls.at(-1)!
    // A4 liggende i 1:10 000 på et kart i 1:10 000, midt over løypa.
    expect(side).toMatchObject({
      løypeId: '1',
      utsnitt: { minX: 50 - 148.5, maxX: 50 + 148.5, minY: 30 - 105, maxY: 30 + 105 },
      papir: { bredde: 297, høyde: 210 },
    })
    // Området rundt er større enn arket.
    expect(område.minX).toBeLessThan(50 - 148.5)
    expect(område.maxY).toBeGreaterThan(30 + 105)
    expect(piksler).toBeGreaterThanOrEqual(1024)
  })

  it('advarer når løypa ikke får plass i målestokken som er valgt', async () => {
    vis()
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '3000')
    expect(arkstatus()).toHaveTextContent(/Løypa er 333 × 200 mm i 1:3.000, og det er plass til 287 × 200 mm på arket/)
    await userEvent.selectOptions(screen.getByLabelText('Ark'), 'a3-liggende')
    expect(arkstatus()).toHaveTextContent('Løypa får plass.')
  })

  it('viser løypas eget oppsett fra løypefila når en annen løype velges', async () => {
    vis()
    expect(screen.queryByRole('option', { name: 'Det lagrede utsnittet' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^C/ }))
    expect(screen.getByLabelText('Ark')).toHaveValue('fil')
    expect(screen.getByLabelText('Målestokk')).toHaveValue('5000')
    expect(arkstatus()).toHaveTextContent('Arket blir 210 × 297 mm. Løypa får plass.')
  })

  it('lar krysset følge med når bare én løype er krysset av', async () => {
    vis()
    await userEvent.click(screen.getByRole('button', { name: /^C/ }))
    expect(screen.getByLabelText('Ta med C')).toBeChecked()
    expect(screen.getByLabelText('Ta med A lang')).not.toBeChecked()
    await userEvent.click(screen.getByLabelText('Ta med A lang'))
    await userEvent.click(screen.getByRole('button', { name: /^Alle poster/ }))
    expect(screen.getByLabelText('Ta med C')).toBeChecked()
    expect(screen.getByLabelText('Ta med Alle poster')).not.toBeChecked()
  })

  it('flytter kartet under arket med knappene, og husker det', async () => {
    const onHusk = vi.fn()
    const { motor } = vis({ onHusk })
    // Kartet til venstre: arket står ti millimeter lenger til høyre i kartet.
    await userEvent.click(screen.getByRole('button', { name: 'Flytt kartet til venstre' }))
    expect(onHusk).toHaveBeenLastCalledWith({
      '1': expect.objectContaining({ midt: { x: 60, y: 30 }, målestokk: 10000 }),
    })
    expect(screen.getByRole('button', { name: /^A lang/ })).toHaveTextContent('flyttet')
    await waitFor(() =>
      expect(motor.forhåndsvis.mock.calls.at(-1)![0].utsnitt.minX).toBeCloseTo(60 - 148.5),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Tilbake til midten' }))
    expect(screen.getByRole('button', { name: /^A lang/ })).not.toHaveTextContent('flyttet')
  })

  it('flytter kartet, løypa og layouten sammen på arket med «Alt»', async () => {
    const onHusk = vi.fn()
    vis({ onHusk })
    await userEvent.click(screen.getByRole('radio', { name: 'Alt' }))
    await userEvent.click(screen.getByRole('button', { name: 'Flytt alt til venstre' }))
    // Arket står lenger til høyre i kartet, og layouten ti millimeter lenger
    // til venstre på arket — den ligger der den lå i kartet.
    expect(onHusk).toHaveBeenLastCalledWith({
      '1': expect.objectContaining({ midt: { x: 60, y: 30 }, layoutFlytt: { x: -10, y: 0 } }),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Layouten tilbake på arket' }))
    expect(onHusk).toHaveBeenLastCalledWith({
      '1': expect.objectContaining({ midt: { x: 60, y: 30 }, layoutFlytt: { x: 0, y: 0 } }),
    })
    await userEvent.click(screen.getByRole('radio', { name: 'Bare kartet' }))
  })

  describe('utgaver og utskriftsinnstillinger', () => {
    type Utgaver = import('../lib/trykk/utgaver').Utskriftsutgaver
    const sist = (onUtgaver: ReturnType<typeof vi.fn>) => onUtgaver.mock.calls.at(-1)![0] as Utgaver
    const nyUtgave = async (navn: string, knapp = 'Ny utgave av A lang …') => {
      await userEvent.click(screen.getByRole('button', { name: knapp }))
      const felt = screen.getByLabelText(/^Navn på den nye utgaven/)
      await userEvent.clear(felt)
      await userEvent.type(felt, navn)
      await userEvent.click(screen.getByRole('button', { name: 'Lag utgaven' }))
    }
    const lagreInnstillinger = async (navn: string) => {
      await userEvent.click(screen.getByRole('button', { name: 'Lagre som nye …' }))
      const felt = screen.getByLabelText('Navn på de nye innstillingene')
      await userEvent.clear(felt)
      await userEvent.type(felt, navn)
      await userEvent.click(screen.getByRole('button', { name: 'Lagre innstillingene' }))
    }

    it('vises ikke uten et sted å lagre dem', () => {
      vis()
      expect(screen.queryByLabelText('Lagrede innstillinger')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Ny utgave/ })).not.toBeInTheDocument()
    })

    it('skjuler treningskart til brukeren ber om dem', async () => {
      const onTreningskart = vi.fn()
      vis({ onTreningskart })
      expect(screen.queryByRole('group', { name: 'Maskering' })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: /^Treningskart/, expanded: false }))
      expect(onTreningskart).toHaveBeenCalledWith(true)
    })

    it('viser treningskart når de er slått på', () => {
      vis({ onTreningskart: vi.fn(), treningskart: true })
      expect(screen.getByRole('heading', { name: 'Treningskart' })).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Maskering' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Treningskart', expanded: true })).toBeInTheDocument()
    })

    it('velger maskering med knapper, og går tilbake til vanlig kart', async () => {
      const onTreningskart = vi.fn()
      const onKorridor = vi.fn()
      vis({ onTreningskart, treningskart: true, onKorridor })
      expect(screen.getByRole('button', { name: 'Ingen' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByRole('button', { name: 'Tilbake til vanlig kart' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Golf' }))
      expect(screen.getByRole('button', { name: 'Golf' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByLabelText('Radius rundt posten')).toBeInTheDocument()
      // Et treningskart som er satt opp, kan ikke skjules.
      expect(screen.queryByRole('button', { name: 'Treningskart' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Tegn korridor …' }))
      expect(onKorridor).toHaveBeenCalled()

      await userEvent.click(screen.getByRole('button', { name: 'Tilbake til vanlig kart' }))
      expect(screen.getByRole('button', { name: 'Ingen' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByLabelText('Radius rundt posten')).not.toBeInTheDocument()
    })

    it('begynner med løypene, uten en egen bolk for oppsett øverst', () => {
      vis({ onUtgaver: vi.fn() })
      const overskrifter = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
      expect(overskrifter).toEqual([
        'Løyper',
        'Løyper per ark',
        'Ark og målestokk · A lang',
        'Plassering · A lang',
        'Trykk',
        'Treningskart',
        'Nordlinjer',
        'Fil',
      ])
      const ark = screen.getByLabelText('Ark')
      const målestokk = screen.getByLabelText('Målestokk')
      expect(ark.compareDocumentPosition(målestokk) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('lager en utgave av løypa med egen målestokk, og skriver ut begge i samme PDF', async () => {
      const onUtgaver = vi.fn()
      const onHusk = vi.fn()
      const { motor } = vis({ onUtgaver, onHusk })
      await nyUtgave('1:7 500')
      // Utgaven er åpen og krysset av ved siden av løypa.
      expect(screen.getByRole('heading', { name: 'Ark og målestokk · A lang · 1:7 500' })).toBeInTheDocument()
      expect(screen.getByLabelText('Ta med A lang')).toBeChecked()
      expect(screen.getByLabelText('Ta med A lang · 1:7 500')).toBeChecked()

      await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
      const u = sist(onUtgaver).utgaver['1']!
      expect(u.map((x) => x.navn)).toEqual(['1:7 500'])
      expect(u[0]!.valg.målestokk).toBe(7500)
      // Løypa selv er som før, og ingenting om den er husket på nytt.
      expect(onHusk).not.toHaveBeenCalled()
      await userEvent.click(screen.getByRole('button', { name: /^A lang\s*1:10/ }))
      expect(screen.getByLabelText('Målestokk')).toHaveValue('10000')

      await userEvent.click(screen.getAllByRole('button', { name: /^Lag PDF/ })[0]!)
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalled())
      const sider = motor.lagPdf.mock.calls.at(-1)![0] as { løypeId: string; paatrykk: Paatrykk }[]
      expect(sider.map((s) => [s.løypeId, s.paatrykk.utskriftsmålestokk])).toEqual([
        ['1', 10000],
        ['1', 7500],
      ])
    })

    it('lar en utgave ha et ark for seg, uten arket i løypefila', async () => {
      const onUtgaver = vi.fn()
      const onLagreUtsnitt = vi.fn()
      vis({ løypeId: '2', onUtgaver, onLagreUtsnitt })
      expect(screen.getByLabelText('Ark')).toHaveValue('fil')
      await nyUtgave('Stort', 'Ny utgave av C …')
      // Arket fra fila blir et vanlig ark på samme sted.
      const valg = sist(onUtgaver).utgaver['2']![0]!.valg
      expect(valg.papir).toBe('a4-stående')
      expect(valg.midt!.x).toBeCloseTo(32.5)
      expect(valg.midt!.y).toBeCloseTo(64.25)
      expect([...(screen.getByLabelText('Ark') as HTMLSelectElement).options].map((o) => o.value)).not.toContain('fil')
      expect(screen.queryByRole('button', { name: 'Lagre arket i løypefila' })).not.toBeInTheDocument()
      await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '4000')
      expect(onLagreUtsnitt).not.toHaveBeenCalled()
    })

    it('lager en utgave for hver avkryssede løype, og krysser dem av samlet', async () => {
      const onUtgaver = vi.fn()
      vis({ onUtgaver })
      await userEvent.click(screen.getByLabelText('Ta med C'))
      await nyUtgave('Trening', '… av de avkryssede (2)')
      const alle = sist(onUtgaver).utgaver
      expect(Object.keys(alle).sort()).toEqual(['1', '2'])
      expect(alle['1']![0]!.id).toBe(alle['2']![0]!.id)

      await userEvent.click(screen.getByRole('button', { name: 'Alle «Trening»' }))
      expect(screen.getByLabelText('Ta med A lang')).not.toBeChecked()
      expect(screen.getByLabelText('Ta med A lang · Trening')).toBeChecked()
      expect(screen.getByLabelText('Ta med C · Trening')).toBeChecked()
    })

    it('gir en utgave nytt navn og sletter den', async () => {
      const onUtgaver = vi.fn()
      vis({ onUtgaver })
      await nyUtgave('Utkast')
      await userEvent.click(screen.getByRole('button', { name: 'Gi nytt navn …' }))
      const felt = screen.getByLabelText('Nytt navn på utgaven')
      await userEvent.clear(felt)
      await userEvent.type(felt, 'Veteran')
      await userEvent.click(screen.getByRole('button', { name: 'Gi navn' }))
      expect(sist(onUtgaver).utgaver['1']!.map((u) => u.navn)).toEqual(['Veteran'])

      vi.spyOn(window, 'confirm').mockReturnValue(true)
      await userEvent.click(screen.getByRole('button', { name: 'Slett utgaven' }))
      expect(sist(onUtgaver).utgaver).toEqual({})
      expect(screen.getByRole('heading', { name: 'Ark og målestokk · A lang' })).toBeInTheDocument()
      expect(screen.getByLabelText('Ta med A lang')).toBeChecked()
    })

    it('lagrer innstillingene bare når brukeren ber om det', async () => {
      const onUtgaver = vi.fn()
      vis({ onUtgaver })
      await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
      await lagreInnstillinger('Vanlig')
      expect(screen.getByLabelText('Lagrede innstillinger')).toHaveDisplayValue('Vanlig')
      expect(screen.queryByRole('button', { name: 'Oppdater «Vanlig»' })).not.toBeInTheDocument()

      await userEvent.selectOptions(screen.getByLabelText('Strektykkelse'), '1.1')
      // Det som endres, gjelder utskriften og huskes — men ikke i de lagrede innstillingene.
      await waitFor(() => expect(sist(onUtgaver).trykk!.strek).toBe(1.1))
      expect(sist(onUtgaver).innstillinger[0]!.strek).toBeNull()
      expect(screen.getByText(/Endret siden «Vanlig» ble lagret/)).toBeInTheDocument()

      await lagreInnstillinger('Tynne')
      expect(sist(onUtgaver).innstillinger.map((i) => [i.navn, i.strek])).toEqual([
        ['Vanlig', null],
        ['Tynne', 1.1],
      ])
      await userEvent.selectOptions(screen.getByLabelText('Lagrede innstillinger'), 'Vanlig')
      expect(screen.getByLabelText('Strektykkelse')).toHaveValue('')
      await userEvent.selectOptions(screen.getByLabelText('Strektykkelse'), '1')
      await userEvent.click(screen.getByRole('button', { name: 'Oppdater «Vanlig»' }))
      expect(sist(onUtgaver).innstillinger.map((i) => [i.navn, i.strek])).toEqual([
        ['Vanlig', 1],
        ['Tynne', 1.1],
      ])
    })

    it('tegner en utgave med innstillingene den har valgt, uten å endre de andre løypene', async () => {
      const onUtgaver = vi.fn()
      const onPåtrykk = vi.fn()
      const { motor } = vis({
        onUtgaver,
        onPåtrykk,
        påtrykk: { felles: { modus: 'kart' } },
        utgaver: {
          utgaver: {
            '1': [{ id: 'u1', navn: '1:7 500', valg: { løypeId: '1', målestokk: 7500, papir: 'a4-liggende', lilla: 'under' } }],
          },
          innstillinger: [
            {
              id: 'i1',
              navn: 'Tynne',
              lilla: 'over',
              strek: 1.1,
              grupper: ['hoydekurver' as never],
              paatrykk: { felles: { modus: 'forstørret' } },
            },
          ],
        },
      })
      await userEvent.click(screen.getByLabelText('Ta med A lang · 1:7 500'))
      await userEvent.click(screen.getByRole('button', { name: /^1:7 500/ }))
      await userEvent.selectOptions(screen.getByLabelText('1:7 500 tegnes med'), 'i1')
      expect(sist(onUtgaver).utgaver['1']![0]!.innstilling).toBe('i1')
      // Trykket kan ikke endres for en utgave som følger lagrede innstillinger.
      expect(screen.getByLabelText('Løypepåtrykket')).toBeDisabled()
      expect(screen.getByLabelText('Løypepåtrykket')).toHaveValue('over')
      // Påtrykket på arrangementet røres ikke.
      expect(onPåtrykk).not.toHaveBeenCalled()

      await userEvent.click(screen.getAllByRole('button', { name: /^Lag PDF/ })[0]!)
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalled())
      const sider = motor.lagPdf.mock.calls.at(-1)![0] as {
        lilla: string
        paatrykk: Paatrykk
        tynning?: { strekforstørrelse: number }
      }[]
      expect(sider.map((s) => [s.lilla, s.paatrykk.modus, s.tynning?.strekforstørrelse])).toEqual([
        ['under', 'kart', undefined],
        ['over', 'forstørret', 1.1],
      ])
    })

    it('setter kartpåtrykket når innstillinger tas i bruk for alle løypene', async () => {
      const onUtgaver = vi.fn()
      const onPåtrykk = vi.fn()
      const { props } = lagProps({
        onUtgaver,
        onPåtrykk,
        påtrykk: { felles: { modus: 'kart' } },
        utgaver: {
          utgaver: {},
          innstillinger: [
            { id: 'i1', navn: 'Sprintnorm', lilla: 'under', strek: null, grupper: [], paatrykk: { felles: { modus: 'forstørret' } } },
          ],
        },
      })
      const { rerender } = render(<Utskriftsmodus {...props} />)
      await userEvent.selectOptions(screen.getByLabelText('Lagrede innstillinger'), 'Sprintnorm')
      expect(onPåtrykk).toHaveBeenCalledWith({ felles: { modus: 'forstørret' } })
      // Til arrangementet har fått det nye påtrykket, ser ingenting endret ut.
      expect(screen.queryByRole('button', { name: 'Oppdater «Sprintnorm»' })).not.toBeInTheDocument()
      rerender(<Utskriftsmodus {...props} påtrykk={{ felles: { modus: 'forstørret' } }} />)
      expect(screen.queryByRole('button', { name: 'Oppdater «Sprintnorm»' })).not.toBeInTheDocument()
      // Et påtrykk som endres i Kartpåtrykk etterpå, lagres ikke av seg selv.
      rerender(<Utskriftsmodus {...props} påtrykk={{ felles: { modus: 'forstørret', strekluft: 0.3 } }} />)
      expect(screen.getByRole('button', { name: 'Oppdater «Sprintnorm»' })).toBeInTheDocument()
      expect(sist(onUtgaver).innstillinger[0]!.paatrykk).toEqual({ felles: { modus: 'forstørret' } })
    })

    it('tar inn utgaver laget har laget eller slettet, mens utskriften står åpen', async () => {
      const onUtgaver = vi.fn()
      const { props } = lagProps({ onUtgaver, utgaver: { utgaver: {}, innstillinger: [] } })
      const { rerender } = render(<Utskriftsmodus {...props} />)
      expect(screen.queryByLabelText('Ta med A lang · Fra klubben')).not.toBeInTheDocument()
      const fraLaget = {
        utgaver: {
          '1': [{ id: 'ua', navn: 'Fra klubben', valg: { løypeId: '1', målestokk: 7500, papir: 'a4-liggende' as const, lilla: 'under' as const } }],
        },
        innstillinger: [],
      }
      rerender(<Utskriftsmodus {...props} utgaver={fraLaget} />)
      expect(screen.getByLabelText('Ta med A lang · Fra klubben')).toBeInTheDocument()
      // Det som kom fra laget, sendes ikke tilbake.
      expect(onUtgaver).not.toHaveBeenCalled()

      // Utgaven som står åpen, slettes av en annen: da vises løypa igjen.
      await userEvent.click(screen.getByRole('button', { name: /^Fra klubben/ }))
      expect(screen.getByRole('heading', { name: 'Ark og målestokk · A lang · Fra klubben' })).toBeInTheDocument()
      rerender(<Utskriftsmodus {...props} utgaver={{ utgaver: {}, innstillinger: [] }} />)
      expect(screen.getByRole('heading', { name: 'Ark og målestokk · A lang' })).toBeInTheDocument()
    })

    it('gjør de gamle utskriftsoppsettene om til utgaver og innstillinger', () => {
      localStorage.setItem('loypelegging.strekvalg', JSON.stringify({ strek: 1, grupper: ['hoydekurver'] }))
      const onUtgaver = vi.fn()
      const felles = { lilla: 'under' as const, grupper: [], samle: null }
      vis({
        onUtgaver,
        profiler: {
          aktiv: 'p1',
          liste: [
            { ...felles, id: 'p1', navn: 'Elite', strek: null, løyper: { '1': { målestokk: 10000, papir: 'a4-liggende' } } },
            { ...felles, id: 'p2', navn: 'Veteran', strek: 1.1, løyper: { '1': { målestokk: 7500, papir: 'a4-liggende' } } },
          ],
        },
      })
      // Oppsettet som var i bruk, er det som står; det andre er en utgave.
      expect(screen.getByLabelText('Lagrede innstillinger')).toHaveDisplayValue('Elite')
      expect(screen.getByLabelText('Strektykkelse')).toHaveValue('')
      expect(screen.getByLabelText('Ta med A lang · Veteran')).not.toBeChecked()
      const lagret = sist(onUtgaver)
      expect(lagret.innstillinger.map((i) => i.navn)).toEqual(['Elite', 'Veteran'])
      expect(lagret.utgaver['1']).toEqual([
        { id: 'up2', navn: 'Veteran', innstilling: 'p2', valg: expect.objectContaining({ målestokk: 7500, papir: 'a4-liggende' }) },
      ])
    })

    it('har en knapp til Kartpåtrykk under Trykk', async () => {
      const onKartpåtrykk = vi.fn()
      vis({ onKartpåtrykk })
      await userEvent.click(screen.getByRole('button', { name: 'Kartpåtrykk …' }))
      expect(onKartpåtrykk).toHaveBeenCalled()
    })

    it('gir innstillingene nytt navn og sletter dem, uten å røre trykket', async () => {
      const onUtgaver = vi.fn()
      vis({ onUtgaver })
      await lagreInnstillinger('Elite')
      await userEvent.click(screen.getByRole('button', { name: 'Gi nytt navn …' }))
      const felt = screen.getByLabelText('Nytt navn på «Elite»')
      await userEvent.clear(felt)
      await userEvent.type(felt, 'H21')
      await userEvent.click(screen.getByRole('button', { name: 'Gi navn' }))
      expect(sist(onUtgaver).innstillinger.map((p) => p.navn)).toEqual(['H21'])

      vi.spyOn(window, 'confirm').mockReturnValue(true)
      await userEvent.click(screen.getByRole('button', { name: 'Slett' }))
      expect(sist(onUtgaver).innstillinger).toEqual([])
      expect(screen.getByLabelText('Lagrede innstillinger')).toHaveDisplayValue('Ikke lagret')
    })
  })

  describe('ved siden av kartet i Layout', () => {
    it('står i ruta uten å dekke appen, og lar Esc være redigererens', () => {
      const { props } = vis({ innebygd: true, panelUnder: true })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'Forhåndsvisning av utskriften' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Ark og målestokk · A lang' })).toBeInTheDocument()
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(props.onLukk).not.toHaveBeenCalled()
    })

    it('tegner valgene der løypeleggeren ber om det', () => {
      const mål = document.createElement('div')
      document.body.append(mål)
      vis({ innebygd: true, panelMål: mål })
      expect(mål).toHaveTextContent('Ark og målestokk · A lang')
      mål.remove()
    })

    it('har «Lag PDF» i en linje som står fast nederst i spalta', async () => {
      const mål = document.createElement('div')
      const knapper = document.createElement('div')
      document.body.append(mål, knapper)
      const { motor } = vis({ innebygd: true, panelMål: mål, knappMål: knapper })
      // Knappen står i linja nederst i spalta, ikke i panelet.
      expect(knapper).toHaveTextContent('Lag PDF av A lang')
      expect(mål).not.toHaveTextContent('Lag PDF av A lang')
      fireEvent.click(screen.getByRole('button', { name: 'Lag PDF av A lang' }))
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalled())
      mål.remove()
      knapper.remove()
    })

    it('legger trykket i venstre rute, og viser bare hva det står på i spalta', async () => {
      const panel = document.createElement('div')
      const linje = document.createElement('div')
      const flate = document.createElement('div')
      document.body.append(panel, linje, flate)
      const onArbeidsvisning = vi.fn()
      const props = {
        innebygd: true,
        panelMål: panel,
        arbeidslinjeMål: linje,
        arbeidsMål: flate,
        onArbeidsvisning,
      }
      const { props: alle } = lagProps(props)
      const { rerender } = render(<Utskriftsmodus {...alle} />)
      // Layout: trykket står ikke i spalta, bare en rad som åpner det til venstre.
      expect(within(panel).queryByRole('heading', { name: 'Trykk' })).not.toBeInTheDocument()
      expect(panel).toHaveTextContent('Trykk og kartinnhold')
      await userEvent.click(within(linje).getByRole('button', { name: 'Trykk' }))
      expect(onArbeidsvisning).toHaveBeenCalledWith('trykk')
      rerender(<Utskriftsmodus {...alle} arbeidsvisning="trykk" />)
      expect(within(flate).getByRole('heading', { name: 'Trykk' })).toBeInTheDocument()
      expect(within(panel).queryByRole('heading', { name: 'Trykk' })).not.toBeInTheDocument()
      expect(within(linje).getByRole('button', { name: 'Trykk' })).toHaveAttribute('aria-pressed', 'true')
      panel.remove()
      linje.remove()
      flate.remove()
    })

    it('viser kartpåtrykket ved siden av trykket i venstre rute, uten knappen til dialogen', () => {
      const panel = document.createElement('div')
      const linje = document.createElement('div')
      const flate = document.createElement('div')
      document.body.append(panel, linje, flate)
      const onKartpåtrykk = vi.fn()
      const { props: alle } = lagProps({
        innebygd: true,
        panelMål: panel,
        arbeidslinjeMål: linje,
        arbeidsMål: flate,
        onArbeidsvisning: vi.fn(),
        arbeidsvisning: 'trykk',
        onKartpåtrykk,
        kartpåtrykk: <p>påtrykksvalgene</p>,
      })
      render(<Utskriftsmodus {...alle} />)
      const bolk = within(flate).getByRole('region', { name: 'Kartpåtrykk' })
      expect(bolk).toHaveTextContent('påtrykksvalgene')
      expect(within(flate).getByRole('heading', { name: 'Trykk' })).toBeInTheDocument()
      expect(within(flate).queryByRole('button', { name: 'Kartpåtrykk …' })).not.toBeInTheDocument()
      panel.remove()
      linje.remove()
      flate.remove()
    })

    it('har «Lag PDF» framme på en telefon, med valgene bak «Valg»', async () => {
      vis({ innebygd: true, panelUnder: true })
      const linje = screen.getByRole('button', { name: 'Lag PDF av A lang' }).parentElement!
      expect(linje).toHaveClass('utskrift-pdflinje')
      expect(linje.parentElement).toHaveClass('utskrift-bunnlinje')
      // `vis` har åpnet valgene. Lukket har arket plassen, og PDF-en kan fortsatt lages.
      expect(screen.getByLabelText('Ta med C')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Lukk' }))
      expect(screen.queryByLabelText('Ta med C')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Lag PDF av A lang' })).toBeEnabled()
    })

    it('husker at kartfargene er foldet ut', async () => {
      localStorage.setItem('loypelegging.foldet.utskrift.kartfarger', '1')
      const motor = lagMotor()
      motor.kartfarger = vi.fn(async () => [
        { nummer: 3, navn: 'Gul', cmyk: [0, 27, 79, 0] as [number, number, number, number], orden: 1 },
      ])
      vis({ innebygd: true, panelUnder: true }, motor)
      expect(await screen.findByLabelText('Styrke for Gul')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Kartets farger \(1\)/ })).toHaveAttribute('aria-expanded', 'true')
    })

    it('følger løypa som velges i Layout', () => {
      const { props } = lagProps({ innebygd: true, panelUnder: true })
      const { rerender } = render(<Utskriftsmodus {...props} />)
      åpneValg()
      rerender(<Utskriftsmodus {...props} løypeId="2" />)
      expect(screen.getByRole('heading', { name: 'Ark og målestokk · C' })).toBeInTheDocument()
      expect(screen.getByLabelText('Ta med C')).toBeChecked()
      expect(screen.getByLabelText('Ta med A lang')).not.toBeChecked()
    })

    it('beholder avkryssingen når løypa som velges i Layout alt er krysset av', async () => {
      const { props } = lagProps({ innebygd: true, panelUnder: true })
      const { rerender } = render(<Utskriftsmodus {...props} />)
      åpneValg()
      await userEvent.click(screen.getByLabelText('Ta med C'))
      rerender(<Utskriftsmodus {...props} løypeId="2" />)
      expect(screen.getByLabelText('Ta med C')).toBeChecked()
      expect(screen.getByLabelText('Ta med A lang')).toBeChecked()
    })

    it('tegner ikke når den er lagt sammen, men har valgene framme', async () => {
      const mål = document.createElement('div')
      document.body.append(mål)
      const onVis = vi.fn()
      const { motor } = vis({ innebygd: true, panelMål: mål, sammen: true, onVis })
      expect(mål).toHaveTextContent('Ark og målestokk · A lang')
      await userEvent.click(screen.getByRole('button', { name: 'Vis forhåndsvisningen' }))
      expect(onVis).toHaveBeenCalled()
      await new Promise((r) => setTimeout(r, 300))
      expect(motor.forhåndsvis).not.toHaveBeenCalled()
      mål.remove()
    })

    it('velger løypa i Layout også når den velges her', async () => {
      const onVelgLøype = vi.fn()
      vis({ innebygd: true, panelUnder: true, onVelgLøype })
      await userEvent.click(screen.getByRole('button', { name: /^C/ }))
      expect(onVelgLøype).toHaveBeenCalledWith('2', null, null)
      await userEvent.click(screen.getByRole('button', { name: /^Alle poster/ }))
      expect(onVelgLøype).toHaveBeenLastCalledWith(null, null, null)
    })

    it('flytter arket i løypefila, ikke bare i nettleseren', async () => {
      const onLagreUtsnitt = vi.fn()
      const onHusk = vi.fn()
      vis({ innebygd: true, panelUnder: true, onLagreUtsnitt, onHusk })
      await userEvent.click(screen.getByRole('button', { name: 'Flytt kartet til venstre' }))
      expect(onLagreUtsnitt).toHaveBeenCalledWith([
        expect.objectContaining({
          løypeId: '1',
          utskrift: expect.objectContaining({
            område: { minX: 60 - 148.5, minY: 30 - 105, maxX: 60 + 148.5, maxY: 30 + 105 },
          }),
          lagtVed: { x: 50, y: 30 },
        }),
      ])
      expect(onHusk).toHaveBeenLastCalledWith({
        '1': expect.objectContaining({ papir: 'fil', midt: undefined }),
      })
    })
  })

  it('zoomer hele arket med hjulet, og med knip', () => {
    vis()
    const flate = screen.getByLabelText('Forhåndsvisning')
    const tilpass = () => screen.getByRole('button', { name: 'Tilpass til vinduet' })
    expect(tilpass()).toHaveTextContent('100 %')
    fireEvent.wheel(flate, { deltaY: -100 })
    expect(tilpass()).toHaveTextContent('122 %')
    // Knip på styreflata.
    fireEvent.wheel(flate, { deltaY: 100, ctrlKey: true })
    expect(tilpass()).toHaveTextContent('100 %')
  })

  it('flytter visningen med hånda, og kartet med flytteverktøyet', async () => {
    const onHusk = vi.fn()
    vis({ onHusk })
    const flate = screen.getByLabelText('Forhåndsvisning')
    const scene = flate.querySelector('.utskrift-scene')!
    const dra = () => {
      fireEvent.pointerDown(scene, { button: 0, clientX: 100, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(scene, { clientX: 160, clientY: 100, pointerId: 1 })
      fireEvent.pointerUp(scene, { clientX: 160, clientY: 100, pointerId: 1 })
    }
    await userEvent.click(screen.getByRole('radio', { name: 'Panorer' }))
    expect(screen.getByRole('radio', { name: 'Panorer' })).toBeChecked()
    dra()
    expect(onHusk).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('radio', { name: 'Flytt kartet' }))
    dra()
    expect(onHusk).toHaveBeenLastCalledWith({ '1': expect.objectContaining({ midt: expect.anything() }) })
    // «Flytt alt» er det samme som «Alt» i panelet.
    await userEvent.click(screen.getByRole('radio', { name: 'Flytt alt' }))
    expect(screen.getByRole('radio', { name: 'Alt' })).toBeChecked()
  })

  it('åpner med hånda, og mellomrom gir hånda mens det holdes inne', async () => {
    const onHusk = vi.fn()
    vis({ onHusk })
    expect(screen.getByRole('radio', { name: 'Panorer' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Flytt kartet' }))
    const flate = screen.getByLabelText('Forhåndsvisning')
    const scene = flate.querySelector('.utskrift-scene')!
    const dra = () => {
      fireEvent.pointerDown(scene, { button: 0, clientX: 100, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(scene, { clientX: 160, clientY: 100, pointerId: 1 })
      fireEvent.pointerUp(scene, { clientX: 160, clientY: 100, pointerId: 1 })
    }
    // Uten pekeren over forhåndsvisningen er mellomrom i fred.
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    expect(flate).not.toHaveClass('hånd')
    fireEvent.keyUp(window, { code: 'Space', key: ' ' })
    fireEvent.pointerEnter(flate)
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    expect(flate).toHaveClass('hånd')
    dra()
    expect(onHusk).not.toHaveBeenCalled()
    fireEvent.keyUp(window, { code: 'Space', key: ' ' })
    expect(flate).not.toHaveClass('hånd')
    expect(screen.getByRole('radio', { name: 'Flytt kartet' })).toBeChecked()
    dra()
    expect(onHusk).toHaveBeenCalled()
  })

  it('åpner med valgene den husket fra sist', () => {
    vis({
      løypeId: '2',
      husket: { '2': { løypeId: '2', målestokk: 7500, papir: 'a3-stående', lilla: 'over' } },
    })
    expect(screen.getByLabelText('Målestokk')).toHaveValue('7500')
    expect(screen.getByLabelText('Ark')).toHaveValue('a3-stående')
    expect(screen.getByLabelText('Løypepåtrykket')).toHaveValue('over')
  })

  it('lagrer arket i løypefila når det kan, og kan fjerne et lagret utsnitt', async () => {
    const onLagreUtsnitt = vi.fn()
    vis({ onLagreUtsnitt })
    // Ikke noe lagret utsnitt i A lang, så ingenting å fjerne.
    expect(screen.queryByRole('button', { name: 'Fjern det lagrede utsnittet' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Lagre arket i løypefila' }))
    expect(onLagreUtsnitt).toHaveBeenCalledWith([
      {
        løypeId: '1',
        utskrift: {
          område: { minX: 50 - 148.5, minY: 30 - 105, maxX: 50 + 148.5, maxY: 30 + 105 },
          ark: { bredde: 297, høyde: 210 },
          målestokk: 10000,
        },
      },
    ])

    await userEvent.click(screen.getByRole('button', { name: /^C/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Fjern det lagrede utsnittet' }))
    expect(onLagreUtsnitt).toHaveBeenLastCalledWith([{ løypeId: '2', utskrift: { målestokk: 5000 } }])
  })

  it('lagrer arkene til alle avkryssede løyper på én gang', async () => {
    const onLagreUtsnitt = vi.fn()
    vis({ onLagreUtsnitt })
    expect(screen.queryByRole('button', { name: /Lagre arkene til alle/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.click(screen.getByRole('button', { name: 'Samme ark og plassering på alle' }))
    await userEvent.click(screen.getByRole('button', { name: 'Lagre arkene til alle avkryssede (2)' }))
    expect(onLagreUtsnitt).toHaveBeenCalledTimes(1)
    const [utsnitt] = onLagreUtsnitt.mock.calls[0]!
    expect(utsnitt.map((u: { løypeId: string }) => u.løypeId)).toEqual(['1', '2'])
    // C står på det samme arket som A lang, der den får plass.
    expect(utsnitt[1].utskrift).toEqual(utsnitt[0].utskrift)
  })

  it('tilbyr ikke å lagre i løypefila der det ikke går', () => {
    vis()
    expect(screen.queryByRole('button', { name: 'Lagre arket i løypefila' })).not.toBeInTheDocument()
  })

  it('lager PNG med world-fil i stedet for PDF når det er valgt', async () => {
    const motor = lagMotor()
    const arkbilder = vi.fn(async () => ({
      bilder: [{ data: new Uint8Array([1]), bredde: 100, høyde: 80, dpi: 300, kart: { minX: 0, maxY: 100, skala: 10 } }],
      advarsler: [[]],
    }))
    motor.arkbilder = arkbilder
    vis(
      {
        georef: { kind: 'projeksjon', epsg: 25832, easting: 600000, northing: 6640000, scale: 10000, grivation: 0 },
      },
      motor,
    )
    await userEvent.click(screen.getByRole('radio', { name: 'PNG' }))
    await userEvent.click(screen.getByRole('button', { name: 'Lag PNG' }))
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(3), { timeout: 3000 })
    expect(motor.lagPdf).not.toHaveBeenCalled()
    expect(arkbilder).toHaveBeenCalledWith([expect.objectContaining({ løypeId: '1' })], 'png', 300)
    expect(lastNedFil.mock.calls.map((k) => k[1])).toEqual([
      'Høstløp A lang 1-10000.png',
      'Høstløp A lang 1-10000.pgw',
      'Høstløp A lang 1-10000.prj',
    ])
    expect(localStorage.getItem('loypelegging.filformat')).toBe('png')
  })

  it('lager PDF-en med valgene, laster den ned og viser advarslene', async () => {
    const motor = lagMotor([['Tekst i skrifta Roboto er satt i Helvetica']])
    vis({}, motor)
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    await userEvent.selectOptions(screen.getByLabelText('Løypepåtrykket'), 'blandet')
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))

    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    expect(motor.lagPdf).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          løypeId: '1',
          lilla: 'blandet',
          paatrykk: { kartmålestokk: 10000, utskriftsmålestokk: 7500, modus: 'kart' },
          papir: { bredde: 297, høyde: 210 },
        }),
      ],
      'Høstløp',
    )
    const [blob, navn] = lastNedFil.mock.calls[0]!
    expect((blob as Blob).type).toBe('application/pdf')
    expect(navn).toBe('Høstløp A lang 1-7500.pdf')
    expect(screen.getByText('Lastet ned Høstløp A lang 1-7500.pdf')).toBeInTheDocument()
    expect(screen.getByText('Tekst i skrifta Roboto er satt i Helvetica')).toBeInTheDocument()
  })

  it('lager én PDF med en side per løype, hver med sitt oppsett', async () => {
    const { motor } = vis()
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))

    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    expect(motor.lagPdf).toHaveBeenCalledTimes(1)
    const [sider] = motor.lagPdf.mock.calls[0]!
    expect(sider).toHaveLength(2)
    expect(sider[0]).toMatchObject({ løypeId: '1', paatrykk: { utskriftsmålestokk: 10000 } })
    expect(sider[1]).toMatchObject({
      løypeId: '2',
      paatrykk: { utskriftsmålestokk: 5000 },
      papir: { bredde: 210, høyde: 297 },
    })
    expect(lastNedFil.mock.calls[0]![1]).toBe('Høstløp 2 løyper.pdf')
  })

  it('kan lage en PDF per løype', async () => {
    const { motor } = vis()
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.click(screen.getByLabelText('En PDF per løype'))
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))

    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(2))
    expect(motor.lagPdf).toHaveBeenCalledTimes(2)
    expect(lastNedFil.mock.calls.map((k) => k[1])).toEqual(['Høstløp A lang 1-10000.pdf', 'Høstløp C 1-5000.pdf'])
  })

  it('bruker målestokken og arket på alle løypene som er krysset av', async () => {
    const { motor } = vis()
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    await userEvent.selectOptions(screen.getByLabelText('Ark'), 'a3-stående')
    await userEvent.click(screen.getByRole('button', { name: 'Samme ark og plassering på alle' }))
    expect(screen.getByRole('button', { name: /^C/ })).toHaveTextContent(/1:7.500 · A3 stående/)
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))
    await waitFor(() => expect(lastNedFil).toHaveBeenCalled())
    const [sider] = motor.lagPdf.mock.calls[0]!
    expect(sider[1]).toMatchObject({ paatrykk: { utskriftsmålestokk: 7500 }, papir: { bredde: 297, høyde: 420 } })
  })

  it('tilbyr tynnere streker når kartet forstørres, og sender dem med', async () => {
    const { motor } = vis({ paatrykk: { ...PAATRYKK, kartmålestokk: 15000 } })
    // 1:15 000 i 1:15 000 er ingen forstørrelse: bare tynnere enn tegnet.
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '15000')
    expect(screen.getByRole('option', { name: /80 % — tynnere enn tegnet/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /100 % — som tegnet/ })).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    expect(screen.getByLabelText('Strektykkelse')).toHaveValue('')
    await userEvent.selectOptions(screen.getByLabelText('Strektykkelse'), '1.5')
    expect(screen.getByRole('option', { name: /150 % — som i 1:10.000/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /110 %/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /100 % — som tegnet i 1:15.000/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /80 % — tynnere enn tegnet/ })).toBeInTheDocument()
    expect(screen.getByLabelText(/Høydekurver/)).toBeChecked()
    expect(screen.getByLabelText(/Stier/)).not.toBeChecked()
    await userEvent.click(screen.getByLabelText(/Stier/))
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))

    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    expect(motor.lagPdf.mock.calls[0]![0][0]).toMatchObject({
      tynning: { strekforstørrelse: 1.5, grupper: ['terreng', 'vegetasjon', 'vann', 'menneskeskapt'] },
    })
  })

  it('lar hver strekgruppe få sin egen tykkelse med en glider', async () => {
    const { motor } = vis({ paatrykk: { ...PAATRYKK, kartmålestokk: 15000 } })
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    await userEvent.selectOptions(screen.getByLabelText('Strektykkelse'), '1.5')
    // Gliderne står på den felles tykkelsen, og bare for gruppene som tynnes.
    expect(screen.getByLabelText('Strektykkelse 1xx')).toHaveValue('1.5')
    expect(screen.queryByLabelText('Strektykkelse 5xx')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Strektykkelse 1xx'), { target: { value: '1.25' } })
    fireEvent.change(screen.getByLabelText('Strektykkelse 3xx'), { target: { value: '1.75' } })
    expect(screen.getByLabelText('Strektykkelse 1xx')).toHaveValue('1.25')

    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    expect(motor.lagPdf.mock.calls[0]![0][0]).toMatchObject({
      tynning: { strekforstørrelse: 1.5, perGruppe: { terreng: 1.25, vann: 1.75 } },
    })
    expect(JSON.parse(localStorage.getItem('loypelegging.strekvalg')!).perGruppe).toEqual({ terreng: 1.25, vann: 1.75 })

    // En ny felles tykkelse setter alle gruppene likt igjen.
    await userEvent.selectOptions(screen.getByLabelText('Strektykkelse'), '1.25')
    expect(screen.getByLabelText('Strektykkelse 3xx')).toHaveValue('1.25')
  })

  it('husker strektykkelsen og gruppene til neste gang utskriften åpnes', async () => {
    const paatrykk = { ...PAATRYKK, kartmålestokk: 15000 }
    const { unmount } = render(<Utskriftsmodus {...lagProps({ paatrykk }).props} />)
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    await userEvent.selectOptions(screen.getByLabelText('Strektykkelse'), '1.75')
    await userEvent.click(screen.getByLabelText(/Vegetasjonsgrenser/))
    unmount()

    const { props, motor } = lagProps({ paatrykk, løypeId: null })
    render(<Utskriftsmodus {...props} />)
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    expect(screen.getByLabelText('Strektykkelse')).toHaveValue('1.75')
    expect(screen.getByLabelText(/Vegetasjonsgrenser/)).not.toBeChecked()
    expect(screen.getByLabelText(/Høydekurver/)).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    expect(motor.lagPdf.mock.calls[0]![0][0]).toMatchObject({
      tynning: { strekforstørrelse: 1.75, grupper: ['terreng', 'vann'] },
    })
  })

  it('lar én løype få sin egen strektykkelse, uten å endre de andre', async () => {
    const onHusk = vi.fn()
    const { motor } = vis({ paatrykk: { ...PAATRYKK, kartmålestokk: 15000 }, onHusk })
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    expect(screen.getByLabelText('Gjelder')).toHaveValue('alle')
    await userEvent.selectOptions(screen.getByLabelText('Gjelder'), 'løype')
    await userEvent.selectOptions(screen.getByLabelText('Strektykkelse'), '1.5')

    // Løypa har det for seg selv; det felles valget er urørt.
    expect(onHusk).toHaveBeenLastCalledWith(
      expect.objectContaining({
        '1': expect.objectContaining({
          trykk: { lilla: 'under', strek: 1.5, grupper: ['terreng', 'vegetasjon', 'vann'] },
        }),
      }),
    )
    expect(localStorage.getItem('loypelegging.strekvalg')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    expect(motor.lagPdf.mock.calls[0]![0][0]).toMatchObject({
      tynning: { strekforstørrelse: 1.5 },
    })

    // Tilbake til alle løypene: løypa følger det felles igjen.
    await userEvent.selectOptions(screen.getByLabelText('Gjelder'), 'alle')
    expect(screen.getByLabelText('Strektykkelse')).toHaveValue('')
    expect(onHusk.mock.lastCall![0]['1'].trykk).toBeUndefined()
  })

  it('tåler et ødelagt lagret strekvalg', async () => {
    localStorage.setItem('loypelegging.strekvalg', '{ikke json')
    vis({ paatrykk: { ...PAATRYKK, kartmålestokk: 15000 } })
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    expect(screen.getByLabelText('Strektykkelse')).toHaveValue('')
  })

  it('tilbyr ikke tynnere streker for bildekart', async () => {
    vis({
      paatrykk: { ...PAATRYKK, kartmålestokk: 15000 },
      raster: {} as UtskriftsmodusProps['raster'],
    })
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    expect(screen.queryByLabelText('Strektykkelse')).not.toBeInTheDocument()
  })

  it('viser feilen når PDF-en ikke lar seg lage, og lar brukeren prøve igjen', async () => {
    const motor = lagMotor()
    motor.lagPdf.mockRejectedValueOnce(new Error('Fant ikke kartfila for arrangementet.'))
    vis({}, motor)
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))
    expect(await screen.findByText('Fant ikke kartfila for arrangementet.')).toBeInTheDocument()
    expect(lastNedFil).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Lag PDF' })).toBeEnabled()
  })

  it('viser feilen når forhåndsvisningen ikke lar seg tegne', async () => {
    const motor = lagMotor()
    motor.forhåndsvis.mockRejectedValue(new Error('Nettleseren kan ikke vise forhåndsvisningen.'))
    vis({}, motor)
    expect(await screen.findByRole('alert')).toHaveTextContent('Nettleseren kan ikke vise forhåndsvisningen.')
  })

  it('kan ikke lage PDF uten poster', async () => {
    vis({ event: { ...EVENT, controls: [], courses: [] }, løypeId: null })
    expect(arkstatus()).toHaveTextContent('Det er ingen poster å skrive ut.')
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))
    expect(screen.getByText('Ingen poster å skrive ut i Kartet.')).toBeInTheDocument()
    expect(lastNedFil).not.toHaveBeenCalled()
  })

  it('skriver ut kartet uten poster når hele kartet er utsnittet (kart uten løp)', async () => {
    const event = {
      ...EVENT,
      controls: [],
      courses: [],
      utskrift: { område: { minX: -200, minY: -150, maxX: 200, maxY: 150 } },
    }
    vis({ event, løypeId: null })
    expect(arkstatus()).not.toHaveTextContent('Det er ingen poster å skrive ut.')
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
  })

  it('legger to løyper på samme ark, hver i sitt A5-felt', async () => {
    localStorage.removeItem('loypelegging.samleark')
    const { motor } = vis()
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.click(screen.getByRole('radio', { name: 'Flere, i ruter' }))
    // Arkvalget for løypa viker for feltet.
    expect(screen.queryByLabelText('Ark')).not.toBeInTheDocument()
    expect(screen.getByText(/^Ruta blir 149 × 210 mm/)).toBeInTheDocument()
    expect(screen.getByText(/2 løyper på 1 ark/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    const [sider, , ark] = motor.lagPdf.mock.calls[0]!
    expect(ark).toEqual({ bredde: 297, høyde: 210, kolonner: 2, rader: 1 })
    expect(sider).toHaveLength(2)
    for (const side of sider) expect(side.papir).toEqual({ bredde: 148.5, høyde: 210 })
    expect(lastNedFil.mock.calls[0]![1]).toBe('Høstløp 2 løyper.pdf')

    // Liggende felt snur arket.
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Rutene står' })).getByRole('radio', { name: 'Liggende' }))
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))
    await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(2))
    expect(motor.lagPdf.mock.calls[1]![2]).toEqual({ bredde: 210, høyde: 297, kolonner: 1, rader: 2 })
    localStorage.removeItem('loypelegging.samleark')
  })

  it('skriver ut en intervalløype hel, eller med hvert drag i sin rute', async () => {
    localStorage.removeItem('loypelegging.samleark')
    const event: EventData = {
      ...EVENT,
      controls: [...EVENT.controls, post('b', 'normal', 40, 50)],
      courses: [
        { id: '1', name: 'A lang', controlIds: ['s', 'a', 'b', 'm'], lengthM: 2000, kartbytter: [{ plass: 1, drag: 'kartbytte' }, { plass: 2, drag: 'kartbytte' }] },
      ],
    }
    const { motor } = vis({ event })
    expect(screen.getByLabelText('Ta med A lang')).toBeChecked()
    expect(screen.queryByLabelText('Ta med A lang – Drag 2')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: 'Hvert drag for seg' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Flere, i ruter' }))
    await userEvent.click(screen.getByRole('radio', { name: '4 ruter' }))
    expect(screen.getByLabelText('Ta med A lang')).not.toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (3)' }))
    await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
    const [sider, , ark] = motor.lagPdf.mock.calls[0]!
    expect(ark).toMatchObject({ kolonner: 2, rader: 2 })
    expect(sider.map((s: { del?: number }) => s.del)).toEqual([0, 1, 2])

    await userEvent.click(screen.getByRole('radio', { name: 'Alle dragene på ett kart' }))
    expect(screen.getByLabelText('Ta med A lang')).toBeChecked()
    expect(screen.getByRole('button', { name: 'Lag PDF' })).toBeInTheDocument()
    localStorage.removeItem('loypelegging.samleark')
  })

  it('skriver ut variantene av en gaflet intervalløype hele, eller med hvert drag for seg', async () => {
    localStorage.removeItem('loypelegging.samleark')
    const g = { type: 'gafling' as const, sluttLedd: '4', greiner: ['2', '5'] }
    const drag = { kartbytte: true, drag: 'kartbytte' as const }
    const event: EventData = {
      ...EVENT,
      controls: [...EVENT.controls, post('b', 'normal', 40, 50), post('c', 'normal', 30, 50), post('d', 'normal', 35, 60)],
      courses: [
        {
          id: '1',
          name: 'A lang',
          controlIds: ['s', 'a', 'c', 'b', 'm'],
          lengthM: 2000,
          kartbytter: [{ plass: 1, drag: 'kartbytte' }, { plass: 3, drag: 'kartbytte' }],
          førsteLedd: '1',
          ledd: [
            { id: '1', postId: 's', neste: '2' },
            { id: '2', postId: 'a', neste: '3', gafling: g, ...drag },
            { id: '3', postId: 'c', neste: '4' },
            { id: '5', postId: 'a', neste: '6', gafling: g, ...drag },
            { id: '6', postId: 'd', neste: '4' },
            { id: '4', postId: 'b', neste: '7', ...drag },
            { id: '7', postId: 'm' },
          ],
        },
      ],
    }
    const { motor } = vis({ event, onUtgaver: vi.fn() })
    await userEvent.click(screen.getByRole('button', { name: 'Alle løyper' }))
    expect(screen.getByRole('button', { name: 'Lag PDF (2)' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Hvert drag for seg' }))
    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (6)' }))
    await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
    expect(
      motor.lagPdf.mock.calls[0]![0].map((s: { del?: number; variant?: string }) => `${s.variant}${s.del}`),
    ).toEqual(['A0', 'A1', 'A2', 'B0', 'B1', 'B2'])
    // På to sider: begge variantene får den samme fordelingen, til en av dem endres for seg.
    await userEvent.click(screen.getByRole('radio', { name: 'Dragene fordelt på sider' }))
    const lag = async () => {
      motor.lagPdf.mockClear()
      await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (4)' }))
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
      return motor.lagPdf.mock.calls[0]![0].map((s: { del?: number[]; variant?: string }) => `${s.variant}:${s.del}`)
    }
    expect(await lag()).toEqual(['A:0,1', 'A:2', 'B:0,1', 'B:2'])
    await userEvent.click(screen.getByLabelText('Likt for alle variantene'))
    await userEvent.click(screen.getByRole('radio', { name: 'Drag 2 på side 2' }))
    expect(await lag()).toEqual(['A:0', 'A:1,2', 'B:0,1', 'B:2'])
    await userEvent.click(screen.getByRole('radio', { name: 'Alle dragene på ett kart' }))
    expect(screen.getByRole('button', { name: 'Lag PDF (2)' })).toBeInTheDocument()
  })

  it('henger ikke med hundrevis av varianter med drag', async () => {
    localStorage.removeItem('loypelegging.samleark')
    // Fem gaflinger med tre greiner gir 243 varianter, og nesten 3000 valg med dragene.
    const drag = { kartbytte: true, drag: 'kartbytte' as const }
    const controls = [post('s', 'start', 0, 0), post('m', 'finish', 60, 0)]
    const ledd: NonNullable<EventData['courses'][number]['ledd']> = [{ id: 's', postId: 's', neste: '0a' }]
    for (let g = 0; g < 5; g++) {
      controls.push(post(`f${g}`, 'normal', 5 + g * 10, 0), post(`t${g}`, 'normal', 10 + g * 10, 0))
      const gafling = { type: 'gafling' as const, sluttLedd: `${g}m`, greiner: ['a', 'b', 'c'].map((x) => g + x) }
      for (const x of ['a', 'b', 'c']) {
        controls.push(post(`p${g}${x}`, 'normal', 7 + g * 10, x.charCodeAt(0) - 98))
        ledd.push({ id: g + x, postId: `f${g}`, neste: `${g}${x}p`, gafling, ...drag })
        ledd.push({ id: `${g}${x}p`, postId: `p${g}${x}`, neste: `${g}m` })
      }
      ledd.push({ id: `${g}m`, postId: `t${g}`, neste: g < 4 ? `${g + 1}a` : 'm', ...drag })
    }
    ledd.push({ id: 'm', postId: 'm' })
    const event: EventData = {
      ...EVENT,
      controls,
      courses: [{ id: '1', name: 'Lang', controlIds: ['s', 'f0', 'm'], lengthM: 2000, førsteLedd: 's', ledd }],
    }
    vis({ event, løypeId: '1', onUtgaver: vi.fn() })
    fireEvent.click(screen.getByText('Alle løyper', { selector: 'button' }))
    expect(screen.getByText('Lag PDF (243)')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Ta med Lang ADGJM'))
    expect(screen.getByText('Lag PDF (242)')).toBeInTheDocument()
  })

  describe('gaflede løyper i lista', () => {
    /** Tre gaflinger etter hverandre med to greiner: åtte varianter, ACE til BDF. */
    function gafletEvent(drag?: 'kartbytte'): EventData {
      const bytte = drag ? { kartbytte: true, drag } : {}
      const controls = [post('s', 'start', 0, 0), post('m', 'finish', 60, 0)]
      const ledd: NonNullable<EventData['courses'][number]['ledd']> = [{ id: 's', postId: 's', neste: '0a' }]
      for (let g = 0; g < 3; g++) {
        controls.push({ ...post(`f${g}`, 'normal', 5 + g * 10, 0), code: `${31 + g}` }, post(`t${g}`, 'normal', 10 + g * 10, 0))
        const gafling = { type: 'gafling' as const, sluttLedd: `${g}m`, greiner: [`${g}a`, `${g}b`] }
        for (const x of ['a', 'b']) {
          controls.push(post(`p${g}${x}`, 'normal', 7 + g * 10, x === 'a' ? 3 : -3))
          ledd.push({ id: g + x, postId: `f${g}`, neste: `${g}${x}p`, gafling, ...(g === 1 ? bytte : {}) })
          ledd.push({ id: `${g}${x}p`, postId: `p${g}${x}`, neste: `${g}m` })
        }
        ledd.push({ id: `${g}m`, postId: `t${g}`, neste: g < 2 ? `${g + 1}a` : 'm' })
      }
      ledd.push({ id: 'm', postId: 'm' })
      return {
        ...EVENT,
        controls,
        courses: [
          { id: '1', name: 'Lang', controlIds: ['s', 'f0', 'm'], lengthM: 2000, førsteLedd: 's', ledd },
          { id: '2', name: 'Kort', controlIds: ['s', 'm'], lengthM: 500 },
        ],
      }
    }
    const valgte = () =>
      within(screen.getByRole('list', { name: 'Variantene av Lang' }))
        .getAllByRole<HTMLInputElement>('checkbox')
        .filter((x) => x.checked)
        .map((x) => x.getAttribute('aria-label')!.replace('Ta med Lang ', ''))
    const grein = (bokstav: string, post: string) => screen.getByRole('button', { name: `Grein ${bokstav} fra ${post}` })

    it('står som én rad, som er åpen for løypa som vises', async () => {
      vis({ event: gafletEvent(), løypeId: '2' })
      const rad = screen.getByRole('button', { name: /^Lang/ })
      expect(rad).toHaveTextContent('0 av 8 varianter')
      expect(rad).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByLabelText('Ta med Lang ACE')).not.toBeInTheDocument()

      await userEvent.click(rad)
      expect(screen.getByLabelText('Ta med Lang ACE')).not.toBeChecked()
      await userEvent.click(screen.getByLabelText('Ta med alle variantene av Lang'))
      expect(rad).toHaveTextContent('Alle 8 varianter')
      expect(screen.getByRole('button', { name: 'Lag PDF (9)' })).toBeInTheDocument()
      // Oversikten krysses aldri av uten at brukeren ber om det.
      expect(screen.getByLabelText('Ta med Lang – alle gaflinger')).not.toBeChecked()
    })

    it('velger variantene etter greinene de løper', async () => {
      const { motor } = vis({ event: gafletEvent() })
      expect(valgte()).toHaveLength(8)
      await userEvent.click(grein('B', '31'))
      await userEvent.click(grein('D', '32'))
      expect(valgte()).toEqual(['ACE', 'ACF'])
      expect(grein('B', '31')).toHaveAttribute('aria-pressed', 'false')
      expect(grein('A', '31')).toHaveAttribute('aria-pressed', 'true')
      const kryss = screen.getByLabelText<HTMLInputElement>('Ta med alle variantene av Lang')
      expect(kryss.indeterminate).toBe(true)
      await userEvent.click(grein('B', '31'))
      expect(valgte()).toEqual(['ACE', 'ACF', 'BCE', 'BCF'])
      await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (4)' }))
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
      expect(motor.lagPdf.mock.calls[0]![0].map((s: { variant?: string }) => s.variant)).toEqual(['ACE', 'ACF', 'BCE', 'BCF'])
    })

    it('viser veien til løperlista der PDF-en til løperne kommer, og øverst i gruppa', async () => {
      const onLøperliste = vi.fn()
      vis({ event: gafletEvent(), onLøperliste })
      const knapper = screen.getAllByRole('button', { name: 'Legg inn løpere …' })
      expect(knapper).toHaveLength(2)
      const rutenett = screen.getByRole('list', { name: 'Variantene av Lang' })
      expect(knapper[0]!.compareDocumentPosition(rutenett) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      for (const k of knapper) await userEvent.click(k)
      expect(onLøperliste.mock.calls).toEqual([['1'], ['1']])
      // Rutene er så brede som koden trenger.
      expect(rutenett.style.getPropertyValue('--kodelengde')).toBe('3')
    })

    it('lager ett kart til hver løper i løperlista, i den rekkefølgen de står', async () => {
      const onLøperliste = vi.fn()
      const kari = { id: 'a', navn: 'Kari', startnr: '1', gafling: 'BDE' }
      const { motor } = vis({
        event: gafletEvent(),
        onLøperliste,
        løperlister: {
          '1': [kari, { id: 'b', navn: 'Ola', gafling: 'ACE' }, { id: 'c', navn: 'Per', gafling: 'BDE' }, { id: 'd', navn: 'Siv' }],
        },
      })
      await userEvent.click(screen.getByRole('button', { name: '4 løpere …' }))
      expect(onLøperliste).toHaveBeenCalledWith('1')
      expect(screen.getByText(/Navnet står ikke på arket ennå/)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Lag PDF til løperne (3)' }))
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
      const sider = motor.lagPdf.mock.calls[0]![0] as { variant?: string; løper?: { navn: string } }[]
      expect(sider.map((s) => [s.variant, s.løper?.navn])).toEqual([['BDE', 'Kari'], ['ACE', 'Ola'], ['BDE', 'Per']])
    })

    it('viser og skriver ut variantene uten navnet på noen løper', async () => {
      const alle = ['ACE', 'ACF', 'ADE', 'ADF', 'BCE', 'BCF', 'BDE', 'BDF']
      const { motor } = vis({
        event: gafletEvent(),
        variant: 'BDE',
        onLøperliste: vi.fn(),
        løperlister: { '1': alle.map((gafling) => ({ id: gafling, navn: `Løper ${gafling}`, gafling })) },
      })
      await waitFor(() => expect(motor.forhåndsvis).toHaveBeenCalled())
      const [vist] = motor.forhåndsvis.mock.calls.at(-1)!
      expect(vist.variant).toBe('BDE')
      expect(vist.løper).toBeUndefined()
      await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (8)' }))
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
      const sider = motor.lagPdf.mock.calls[0]![0] as { variant?: string; løper?: unknown }[]
      expect(sider.map((s) => s.variant)).toEqual(alle)
      expect(sider.every((s) => s.løper === undefined)).toBe(true)
    })

    it('velger ingen, noen få for hånd, og et jevnt utvalg', async () => {
      vis({ event: gafletEvent() })
      await userEvent.click(screen.getByRole('button', { name: 'Ingen varianter' }))
      expect(valgte()).toEqual([])
      await userEvent.click(screen.getByLabelText('Ta med Lang BDE'))
      expect(valgte()).toEqual(['BDE'])
      // To er nok til at alle greinene er med, og står i feltet.
      const antall = screen.getByLabelText('Jevnt utvalg på')
      expect(antall).toHaveValue(2)
      await userEvent.click(screen.getByRole('button', { name: 'Velg' }))
      expect([...valgte().join('')].sort().join('')).toBe('ABCDEF')
      await userEvent.click(screen.getByLabelText('Vis bare de 2 som er valgt'))
      expect(within(screen.getByRole('list', { name: 'Variantene av Lang' })).getAllByRole('checkbox')).toHaveLength(2)
      await userEvent.clear(antall)
      await userEvent.type(antall, '9')
      expect(screen.getByRole('button', { name: 'Velg' })).toBeDisabled()
      await userEvent.click(screen.getByRole('button', { name: 'Alle 8' }))
      expect(valgte()).toHaveLength(8)
    })

    it('gir en ny variant de samme dragene som de andre har', async () => {
      const { motor } = vis({ event: gafletEvent('kartbytte'), onUtgaver: vi.fn() })
      await userEvent.click(screen.getByRole('radio', { name: 'Hvert drag for seg' }))
      expect(screen.getByRole('button', { name: 'Lag PDF (16)' })).toBeInTheDocument()
      // Bare det andre draget, for alle variantene samlet.
      await userEvent.click(screen.getByLabelText('Ta med Drag 1 av variantene som er valgt'))
      expect(screen.getByLabelText('Ta med Drag 2 av variantene som er valgt')).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Lag PDF (8)' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Ingen varianter' }))
      await userEvent.click(screen.getByLabelText('Ta med Lang ADF'))
      await userEvent.click(screen.getByLabelText('Ta med Lang BCE'))
      await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))
      await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
      expect(
        motor.lagPdf.mock.calls[0]![0].map((s: { del?: number; variant?: string }) => `${s.variant}${s.del}`),
      ).toEqual(['ADF1', 'BCE1'])
    })

    it('husker variantene når utskriften åpnes igjen, og når en annen variant vises', async () => {
      const event = gafletEvent()
      const panelMål = document.body.appendChild(document.createElement('div'))
      const { props } = lagProps({ event, arrangementId: 'e1', innebygd: true, panelMål })
      const { rerender, unmount } = render(<Utskriftsmodus {...props} variant="ACE" />)
      await userEvent.click(grein('B', '31'))
      expect(valgte()).toHaveLength(4)
      // Varianten byttes i kartet ved siden av: valget står.
      rerender(<Utskriftsmodus {...props} variant="BDF" />)
      expect(valgte()).toHaveLength(4)
      // En annen løype og tilbake.
      rerender(<Utskriftsmodus {...props} løypeId="2" />)
      expect(screen.getByLabelText('Ta med Kort')).toBeChecked()
      rerender(<Utskriftsmodus {...props} løypeId="1" />)
      expect(valgte()).toEqual(['ACE', 'ACF', 'ADE', 'ADF'])
      unmount()

      render(<Utskriftsmodus {...props} />)
      expect(valgte()).toEqual(['ACE', 'ACF', 'ADE', 'ADF'])
      // Alle igjen er utgangspunktet, og huskes ikke.
      await userEvent.click(screen.getByRole('button', { name: 'Alle 8' }))
      expect(localStorage.getItem('utskriftsvarianter:e1')).toBeNull()
      panelMål.remove()
    })

    it('viser en variant når koden trykkes på, uten å endre det som er krysset av', async () => {
      const onVelgLøype = vi.fn()
      const panelMål = document.body.appendChild(document.createElement('div'))
      const { props } = lagProps({ event: gafletEvent(), innebygd: true, panelMål, onVelgLøype })
      render(<Utskriftsmodus {...props} />)
      await userEvent.click(screen.getByRole('button', { name: /^BCF/ }))
      expect(onVelgLøype).toHaveBeenCalledWith('1', 'BCF', null)
      expect(valgte()).toHaveLength(8)
      panelMål.remove()
    })
  })

  it('fordeler dragene på to sider, og husker det som utgaver av løypa', async () => {
    localStorage.removeItem('loypelegging.samleark')
    const event: EventData = {
      ...EVENT,
      controls: [...EVENT.controls, post('b', 'normal', 40, 50), post('c', 'normal', 30, 50)],
      courses: [
        {
          id: '1',
          name: 'A lang',
          controlIds: ['s', 'a', 'b', 'c', 'm'],
          lengthM: 2000,
          kartbytter: [1, 2, 3].map((plass) => ({ plass, drag: 'kartbytte' as const })),
        },
      ],
    }
    const onUtgaver = vi.fn()
    const { motor } = vis({ event, onUtgaver })
    await userEvent.click(screen.getByRole('radio', { name: 'Dragene fordelt på sider' }))
    const siste = () =>
      (onUtgaver.mock.calls.at(-1)![0] as Utskriftsutgaver).utgaver['1']!.map((u) => [u.id, u.navn, u.valg.del])
    expect(siste()).toEqual([
      ['uside1', 'Side 1 · drag 1–2', [0, 1]],
      ['uside2', 'Side 2 · drag 3–4', [2, 3]],
    ])
    expect(screen.getByLabelText('Ta med A lang')).not.toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'Drag 2 på side 2' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Drag 4 er ikke med' }))
    expect(siste().map((u) => u[2])).toEqual([[0], [1, 2]])
    expect(screen.getByText(/Drag 4 står ikke på noen side/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))
    await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
    expect(motor.lagPdf.mock.calls[0]![0].map((s: { del?: number[] }) => s.del)).toEqual([[0], [1, 2]])

    // Hele løypa på ett kart igjen; fordelingen står til neste gang.
    await userEvent.click(screen.getByRole('radio', { name: 'Alle dragene på ett kart' }))
    expect(screen.getByLabelText('Ta med A lang')).toBeChecked()
    expect(screen.queryByLabelText(/Side 1/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Dragene fordelt på sider' }))
    expect(siste().map((u) => u[2])).toEqual([[0], [1, 2]])
  })

  it('husker feltet bare for en løype som står i et felt, så løypeleggeren tegner riktig ark', async () => {
    localStorage.removeItem('loypelegging.samleark')
    const onHusk = vi.fn()
    vis({ onHusk })
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.click(screen.getByRole('radio', { name: 'Flere, i ruter' }))
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '7500')
    expect(onHusk.mock.lastCall![0]['1'].felt).toEqual({ bredde: 148.5, høyde: 210 })

    // Med eget ark står løypa på arket sitt, og feltet huskes ikke lenger.
    await userEvent.click(screen.getByText('Gi noen av løypene et eget ark'))
    const eget = within(screen.getByText('Gi noen av løypene et eget ark').closest('details')!)
    await userEvent.click(eget.getByLabelText('A lang'))
    expect(onHusk.mock.lastCall![0]['1']).toMatchObject({ egetArk: true })
    expect(onHusk.mock.lastCall![0]['1'].felt).toBeUndefined()

    // Uten felles ark heller ikke.
    await userEvent.click(eget.getByLabelText('A lang'))
    expect(onHusk.mock.lastCall![0]['1'].felt).toEqual({ bredde: 148.5, høyde: 210 })
    await userEvent.click(screen.getByRole('radio', { name: 'Én løype' }))
    await waitFor(() => expect(onHusk.mock.lastCall![0]['1'].felt).toBeUndefined())
    localStorage.removeItem('loypelegging.samleark')
  })

  it('viser hele det felles arket med begge løypene, og et trykk på et felt åpner løypa der', async () => {
    localStorage.removeItem('loypelegging.samleark')
    const motor = lagMotor() as Motor & { forhåndsvisArk: ReturnType<typeof vi.fn> }
    motor.forhåndsvisArk = vi.fn(async (_sider, ark) => ({
      bilde: { width: 10, height: 10 } as ImageBitmap,
      område: { minX: 0, minY: 0, maxX: ark.bredde, maxY: ark.høyde },
      advarsler: [],
    }))
    vis({}, motor)
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.click(screen.getByRole('radio', { name: 'Flere, i ruter' }))
    await waitFor(() => expect(motor.forhåndsvisArk).toHaveBeenCalled())
    const [sider, ark] = motor.forhåndsvisArk.mock.calls.at(-1)!
    expect(ark).toEqual({ bredde: 297, høyde: 210, kolonner: 2, rader: 1 })
    expect(sider.map((s: { løypeId: string }) => s.løypeId)).toEqual(['1', '2'])
    expect(screen.getByRole('radio', { name: 'Hele arket' })).toBeChecked()

    // Med «Flytt kartet» dras kartet i et felt rett på arket, som står.
    await userEvent.click(screen.getByRole('radio', { name: 'Flytt kartet' }))
    expect(screen.getByRole('radio', { name: 'Hele arket' })).toBeChecked()
    const før = motor.forhåndsvisArk.mock.calls.at(-1)![0][1].utsnitt
    const felt = screen.getByRole('button', { name: 'Vis C' })
    fireEvent.pointerDown(felt, { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(felt, { clientX: 140, clientY: 100 })
    fireEvent.pointerUp(felt, { clientX: 140, clientY: 100 })
    expect(screen.getByRole('button', { name: 'Vis C' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(motor.forhåndsvisArk.mock.calls.at(-1)![0][1].utsnitt.minX).toBeLessThan(før.minX))
    await userEvent.click(screen.getByRole('radio', { name: 'Panorer' }))

    // Valget ved siden av viser feltet til løypa alene, og hele arket igjen.
    const visvalg = within(screen.getByRole('radiogroup', { name: 'Vis i forhåndsvisningen' }))
    await userEvent.click(visvalg.getByRole('radio', { name: 'C' }))
    expect(visvalg.getByRole('radio', { name: 'Hele arket' })).not.toBeChecked()
    expect(screen.queryByRole('button', { name: 'Vis C' })).not.toBeInTheDocument()
    await userEvent.click(visvalg.getByRole('radio', { name: 'Hele arket' }))
    expect(screen.getByRole('button', { name: 'Vis C' })).toHaveAttribute('aria-pressed', 'true')
    localStorage.removeItem('loypelegging.samleark')
  })

  it('foreslår målestokken som får løypa inn i feltet, og setter den for bare den løypa', async () => {
    localStorage.removeItem('loypelegging.samleark')
    const { motor } = vis()
    await userEvent.click(screen.getByLabelText('Ta med C'))
    await userEvent.click(screen.getByRole('radio', { name: 'Flere, i ruter' }))
    // 100 × 60 mm i kartet blir 200 mm bredt i 1:5 000: for bredt for A5.
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '5000')
    expect(screen.getByText(/^Ruta blir/)).toHaveTextContent('det er plass til')
    await userEvent.click(screen.getByRole('button', { name: /^Bruk 1:7.500 — den største som får plass$/ }))
    expect(screen.getByLabelText('Målestokk')).toHaveValue('7500')
    expect(screen.getByText(/^Ruta blir/)).toHaveTextContent('Løypa får plass.')

    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))
    await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
    const [sider] = motor.lagPdf.mock.calls[0]!
    expect(sider[0].paatrykk.utskriftsmålestokk).toBe(7500)
    // C har sin egen målestokk fra løypefila.
    expect(sider[1].paatrykk.utskriftsmålestokk).toBe(5000)
    localStorage.removeItem('loypelegging.samleark')
  })

  it('tar en målestokk skrevet inn for hånd, for bare den løypa', async () => {
    const { motor } = vis()
    await userEvent.click(screen.getByLabelText('Ta med C'))
    expect(screen.queryByLabelText('Egen målestokk, 1:')).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), 'egen')
    const felt = screen.getByLabelText('Egen målestokk, 1:')
    await userEvent.clear(felt)
    expect(screen.getByText('Skriv et helt tall mellom 500 og 100000.')).toBeInTheDocument()
    await userEvent.type(felt, '6500')
    expect(felt).toHaveValue('6500')
    expect(screen.getByLabelText('Målestokk')).toHaveValue('egen')

    await userEvent.click(screen.getByRole('button', { name: 'Lag PDF (2)' }))
    await waitFor(() => expect(motor.lagPdf).toHaveBeenCalledTimes(1))
    const [sider] = motor.lagPdf.mock.calls[0]!
    expect(sider[0].paatrykk.utskriftsmålestokk).toBe(6500)
    expect(sider[1].paatrykk.utskriftsmålestokk).toBe(5000)

    // Tilbake til en målestokk fra lista skjuler feltet igjen.
    await userEvent.selectOptions(screen.getByLabelText('Målestokk'), '10000')
    expect(screen.queryByLabelText('Egen målestokk, 1:')).not.toBeInTheDocument()
  })

  it('lukkes med Esc, og stopper motoren', async () => {
    const { props, motor } = lagProps()
    const { unmount } = render(<Utskriftsmodus {...props} />)
    await userEvent.keyboard('{Escape}')
    expect(props.onLukk).toHaveBeenCalled()
    unmount()
    expect(motor.avslutt).toHaveBeenCalled()
  })

  it('lar kartets farger dempes og endres, og sender dem til tegningen og arrangementet', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const motor = lagMotor()
      motor.kartfarger = vi.fn(async () => [
        { nummer: 3, navn: 'Gul', cmyk: [0, 27, 79, 0] as [number, number, number, number], orden: 1 },
        { nummer: 5, navn: 'Grønn', cmyk: [46, 0, 55, 0] as [number, number, number, number], orden: 2 },
      ])
      const onFargejustering = vi.fn()
      vis({ onFargejustering, fargejustering: { '5': { styrke: 0.6 } } }, motor)
      // Fargelista er lagt sammen til den åpnes, med antall og hva som er justert.
      const fold = await screen.findByRole('button', { name: /Kartets farger \(2\)/ })
      expect(fold).toHaveAttribute('aria-expanded', 'false')
      expect(fold).toHaveTextContent('1 justert')
      expect(screen.queryByLabelText('Styrke for Gul')).toBeNull()
      fireEvent.click(fold)
      expect(localStorage.getItem('loypelegging.foldet.utskrift.kartfarger')).toBe('1')
      const gul = await screen.findByLabelText('Styrke for Gul')
      expect(screen.getByLabelText('Styrke for Grønn')).toHaveValue('60')
      fireEvent.change(gul, { target: { value: '50' } })
      await waitFor(() =>
        expect(motor.forhåndsvis.mock.calls.at(-1)![0].fargejustering).toEqual({
          '3': { styrke: 0.5 },
          '5': { styrke: 0.6 },
        }),
      )
      await vi.advanceTimersByTimeAsync(600)
      const sist = () => onFargejustering.mock.calls.at(-1)!
      expect(sist()[0]).toEqual({ '3': { styrke: 0.5 }, '5': { styrke: 0.6 } })
      // Fargene fra før stod ikke i noe oppsett; endringen blir et eget.
      expect(sist()[1]).toEqual([
        expect.objectContaining({ navn: 'Egendefinert', kilde: 'egen', justering: sist()[0] }),
      ])
      expect(screen.getByRole('combobox', { name: 'Farger' })).toHaveDisplayValue('Egendefinert')

      // Trykk på fargen for å endre hva den består av. Det valgte egne oppsettet endres.
      fireEvent.click(screen.getByRole('button', { name: 'Gul' }))
      fireEvent.change(screen.getByLabelText('Svart i Gul, prosent'), { target: { value: '10' } })
      await vi.advanceTimersByTimeAsync(600)
      const endret = { '3': { styrke: 0.5, cmyk: [0, 27, 79, 10] }, '5': { styrke: 0.6 } }
      expect(sist()[0]).toEqual(endret)
      expect(sist()[1]).toEqual([expect.objectContaining({ navn: 'Egendefinert', justering: endret })])

      // Tilbake til kartfilas farger, og så til det egne oppsettet igjen.
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Farger' }), 'Kartfilas farger (OCAD)')
      await vi.advanceTimersByTimeAsync(600)
      expect(sist()[0]).toBeUndefined()
      expect(sist()[1]).toHaveLength(1)
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Farger' }), 'Egendefinert')
      await vi.advanceTimersByTimeAsync(600)
      expect(sist()[0]).toEqual(endret)
    } finally {
      vi.useRealTimers()
    }
  })
})
