import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Avspilling } from './Avspilling'
import { Avspillingsklokke, type Avspillingsspor, type Avspillingsvalg, gliderFraFart } from '../lib/avspilling'

const spor: Avspillingsspor[] = [
  {
    id: 'a',
    navn: 'Kari Kartleser',
    farge: '#e6194b',
    punkter: [
      { x: 0, y: 0, t: 0 },
      { x: 10, y: 0, t: 60_000 },
    ],
  },
]

const medStrekk: Avspillingsspor[] = [
  {
    ...spor[0],
    passeringer: { løype: 'l1', løypenavn: 'Lang', koder: ['31', '32', 'Mål'], tider: [0, 20_000, 40_000, 60_000] },
  },
]

function vis(valg: Avspillingsvalg = { felles: true, hale: null }, liste = spor) {
  const klokke = new Avspillingsklokke()
  klokke.settGrenser(0, 60_000)
  const onValg = vi.fn()
  render(<Avspilling klokke={klokke} spor={liste} alleSpor={liste} vegvalg={[]} valg={valg} onValg={onValg} />)
  return { klokke, onValg }
}

describe('Avspilling', () => {
  beforeEach(() => {
    try {
      localStorage.clear()
    } catch {
      // Uten lagring i testmiljøet står linja åpen uansett.
    }
  })

  it('legger sammen valgene og løperne hver for seg, og spill og tidslinja står alltid', async () => {
    vis()
    expect(screen.getByText('Kari Kartleser')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Fart/ })).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Skjul valgene' }))
    expect(screen.queryByRole('button', { name: /^Fart/ })).toBeNull()
    expect(screen.getByText('Kari Kartleser')).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: /1 løper/ }))
    expect(screen.queryByText('Kari Kartleser')).toBeNull()
    expect(screen.getByRole('button', { name: 'Spill av' })).toBeTruthy()
    expect(screen.getByLabelText('Tid')).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Vis valgene' }))
    await userEvent.click(screen.getByRole('button', { name: /1 løper/ }))
    expect(screen.getByRole('button', { name: /^Fart/ })).toBeTruthy()
    expect(screen.getByText('Kari Kartleser')).toBeTruthy()
  })

  it('har det man ellers gjør med sporene i ruta med løperne, også strekk for strekk', async () => {
    const klokke = new Avspillingsklokke()
    klokke.settGrenser(0, 60_000)
    const ruta = (valg: Avspillingsvalg) => (
      <Avspilling
        klokke={klokke}
        spor={medStrekk}
        alleSpor={medStrekk}
        vegvalg={[]}
        valg={valg}
        onValg={vi.fn()}
        handlinger={<button>Velg og last opp spor</button>}
      />
    )
    const { rerender } = render(ruta({ felles: true, hale: null }))
    expect(within(screen.getByRole('region', { name: 'Løperne' })).getByText('Velg og last opp spor')).toBeTruthy()
    rerender(ruta({ felles: true, hale: null, strekk: { løype: 'l1', i: 0 } }))
    expect(within(screen.getByRole('region', { name: 'Strekktider' })).getByText('Velg og last opp spor')).toBeTruthy()
  })

  it('har bare det viktigste i linja: farten, felles start og modusen', async () => {
    const { klokke } = vis({ felles: true, hale: null }, medStrekk)
    expect(screen.queryByLabelText('Strekk')).toBeNull()
    expect(screen.queryByLabelText('Farge')).toBeNull()
    expect(screen.queryByLabelText('Spor bak')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Fart 10×' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Fart' }), {
      target: { value: String(gliderFraFart(15)) },
    })
    expect(klokke.fart).toBe(15)
    await userEvent.click(screen.getByRole('button', { name: '50×' }))
    expect(klokke.fart).toBe(50)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('slider', { name: 'Fart' })).toBeNull()
    await userEvent.keyboard('-')
    expect(klokke.fart).toBe(45)
    await userEvent.click(screen.getByRole('button', { name: 'Visning' }))
    expect(screen.getByLabelText('Spor bak')).toBeTruthy()
  })

  it('går til strekk for strekk fra linja', async () => {
    const { onValg } = vis({ felles: true, hale: null }, medStrekk)
    await userEvent.click(screen.getByRole('button', { name: 'Strekk for strekk' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ strekk: { løype: 'l1', i: 0 } }))
  })

  it('viser ett drag om gangen i en intervalløype, med tidene uten omveien', async () => {
    const intervall: Avspillingsspor[] = [
      { ...medStrekk[0], passeringer: { ...medStrekk[0].passeringer!, drag: [[2, 45_000]] } },
    ]
    const hele = vis({ felles: false, hale: null, følg: 'a' }, intervall)
    await userEvent.click(screen.getByRole('button', { name: 'Drag for drag' }))
    // Løperen som følges, følges videre: et drag er mange strekk.
    expect(hele.onValg).toHaveBeenLastCalledWith(
      expect.objectContaining({ drag: { løype: 'l1', nr: 0 }, strekk: null, følg: 'a' }),
    )
    cleanup()

    const { onValg } = vis({ felles: false, hale: null, drag: { løype: 'l1', nr: 0 } }, intervall)
    expect(screen.getByText('Drag 1 av 2')).toBeTruthy()
    expect(screen.getByText('Start → 32')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Dragtider/ })).toBeTruthy()
    expect(screen.queryByText('Omvei')).toBeNull()
    expect(screen.getByRole('button', { name: 'Egen start' }).hasAttribute('disabled')).toBe(true)
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ drag: { løype: 'l1', nr: 1 } }))
    await userEvent.click(screen.getByRole('button', { name: 'Hele løpet' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ drag: null, strekk: null }))
  })

  it('har ikke valget «Drag» når løypa ikke har noen', () => {
    vis({ felles: true, hale: null }, medStrekk)
    expect(screen.queryByRole('button', { name: 'Drag for drag' })).toBeNull()
  })

  it('bytter gafling i «Strekk for strekk»', async () => {
    const gaflinger = ['A', 'B'].map((kode, n) => ({
      ...medStrekk[0],
      id: kode,
      passeringer: { ...medStrekk[0].passeringer!, gafling: kode, løypenavn: `Lang ${kode}`, koder: [`3${n}`, '40', 'Mål'] },
    }))
    const { onValg } = vis({ felles: true, hale: null, strekk: { løype: 'l1_A', i: 1 } }, gaflinger)
    await userEvent.selectOptions(screen.getByLabelText('Løype i avspillingen'), 'l1_B')
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ strekk: { løype: 'l1_B', i: 1 } }))
  })

  it('blar mellom strekkene med pilene på skjermen og ← og →', async () => {
    const { onValg } = vis({ felles: true, hale: null, strekk: { løype: 'l1', i: 1 } }, medStrekk)
    expect(screen.getByText('31 → 32')).toBeTruthy()
    expect(screen.getByText(/Strekk 2 av 3/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Neste strekk' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ strekk: { løype: 'l1', i: 2 } }))
    await userEvent.keyboard('{ArrowLeft}')
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ strekk: { løype: 'l1', i: 0 } }))
    await userEvent.click(screen.getByRole('listitem', { name: /Strekk 3/ }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ strekk: { løype: 'l1', i: 2 } }))
    await userEvent.click(screen.getByRole('button', { name: 'Hele løpet' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ strekk: null }))
  })

  it('følger en løper med et trykk i lista, og slipper hen med et til', async () => {
    const { onValg } = vis()
    await userEvent.click(screen.getByRole('button', { name: /^Kari Kartleser/ }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ følg: 'a' }))
  })

  it('skjuler en løper i kartet med øyet, og tar hen fram igjen', async () => {
    const { onValg } = vis()
    await userEvent.click(screen.getByRole('button', { name: 'Skjul Kari Kartleser i kartet' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ skjult: ['a'] }))
  })

  it('viser felles start fra et punkt, og tar punktet bort med et trykk', async () => {
    const { onValg } = vis({ felles: false, hale: null, startpunkt: { x: 1, y: 2 } })
    await userEvent.click(screen.getByRole('button', { name: /Fellesstart fra punktet/ }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ startpunkt: null }))
  })

  it('velger egen start, felles start eller live i én veksler', async () => {
    const { onValg } = vis({ felles: true, hale: null })
    expect(screen.getByRole('button', { name: 'Fellesstart' }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Egen start' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ felles: false, live: false }))
    await userEvent.click(screen.getByRole('button', { name: 'Visning' }))
    const felt = screen.getByRole('textbox', { name: 'Spor bak, lengde' })
    await userEvent.type(felt, '1:30{Enter}')
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ hale: 90_000 }))
  })

  it('har én velger for sporet bak: «Alt», eller en lengde med − og +', async () => {
    const { onValg } = vis({ felles: true, hale: 45_000 })
    await userEvent.click(screen.getByRole('button', { name: 'Visning' }))
    const hale = screen.getByRole('group', { name: 'Spor bak' })
    expect(screen.getByRole('textbox', { name: 'Spor bak, lengde' })).toHaveProperty('value', '45 s')
    expect(screen.getByRole('button', { name: 'Hele sporet' }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Lengre spor bak, ett sekund' }), { button: 0, pointerId: 1 })
    fireEvent.pointerUp(screen.getByRole('button', { name: 'Lengre spor bak, ett sekund' }), { pointerId: 1 })
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ hale: 46_000 }))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Kortere spor bak, ett sekund' }), {
      button: 0,
      pointerId: 1,
      shiftKey: true,
    })
    fireEvent.pointerUp(screen.getByRole('button', { name: 'Kortere spor bak, ett sekund' }), { pointerId: 1 })
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ hale: 36_000 }))
    await userEvent.click(screen.getByRole('button', { name: 'Hele sporet' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ hale: null }))
    expect(hale.querySelectorAll('button')).toHaveLength(3)
  })

  it('støtter Live-modus, Oppdater uten kartinnlasting, og Kursen opp når en løper følges', async () => {
    const onOppdater = vi.fn()
    const onValg = vi.fn()
    const klokke = new Avspillingsklokke()
    klokke.settGrenser(0, 10_000)
    render(
      <Avspilling
        klokke={klokke}
        spor={spor}
        alleSpor={spor}
        vegvalg={[]}
        valg={{ felles: false, hale: null, følg: 'a', følgRetning: true }}
        onValg={onValg}
        onOppdater={onOppdater}
        kanLive
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Oppdater spor' }))
    expect(onOppdater).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Live' }))
    expect(onValg).toHaveBeenLastCalledWith(
      expect.objectContaining({ live: true, felles: false, strekk: null, startpunkt: null }),
    )

    await userEvent.click(screen.getByRole('button', { name: 'Kursen opp' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ følgRetning: false }))
  })
})

describe('starten og strekkene på tidslinja', () => {
  const to = [
    medStrekk[0],
    { ...medStrekk[0], id: 'b', navn: 'Ola Nordmann', passeringer: { ...medStrekk[0].passeringer!, tider: [0, 25_000, 45_000, 58_000] } },
  ]

  it('gir felles start fra hver post når løperne har postene felles', async () => {
    const { onValg } = vis({ felles: true, hale: null }, to)
    await userEvent.click(screen.getByRole('button', { name: 'Fellesstart fra hver post' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ felles: true, samle: true }))
    cleanup()
    vis({ felles: true, hale: null }, medStrekk)
    expect(screen.queryByRole('button', { name: 'Fellesstart fra hver post' })).toBeNull()
  })

  it('viser strekkene under tidslinja, og går til det som trykkes på', async () => {
    const { onValg } = vis({ felles: true, hale: null, følg: 'a' }, to)
    const stripe = screen.getByRole('group', { name: 'Strekkene til Kari Kartleser på tidslinja' })
    expect(stripe.querySelectorAll('button')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Strekk 2: 31 → 32' }))
    expect(onValg).toHaveBeenLastCalledWith(expect.objectContaining({ strekk: { løype: 'l1', i: 1 } }))
  })

  it('justerer starten til løperen som følges', async () => {
    const klokke = new Avspillingsklokke()
    klokke.settGrenser(0, 60_000)
    const justertStart = { ms: { a: -5000 }, sett: vi.fn(), herfra: vi.fn() }
    render(
      <Avspilling
        klokke={klokke}
        spor={to}
        alleSpor={to}
        vegvalg={[]}
        valg={{ felles: true, hale: null, følg: 'a' }}
        onValg={() => {}}
        justertStart={justertStart}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Juster starten til Kari Kartleser' }))
    expect(screen.getByLabelText('Starten er flyttet').textContent).toBe('−5 s')
    await userEvent.click(screen.getByRole('button', { name: '+10 s' }))
    expect(justertStart.sett).toHaveBeenLastCalledWith('a', 5000)
    await userEvent.click(screen.getByRole('button', { name: 'Startet der hen er nå' }))
    expect(justertStart.herfra).toHaveBeenCalledWith('a')
    expect(screen.queryByRole('button', { name: 'Juster starten til Ola Nordmann' })).toBeNull()
  })
})

describe('skjulte løpere', () => {
  const alle: Avspillingsspor[] = [
    { ...medStrekk[0], id: 'a', navn: 'Kari Kartleser' },
    { ...medStrekk[0], id: 'b', navn: 'Ola Nordmann' },
    { ...medStrekk[0], id: 'c', navn: 'Per Post' },
  ]
  /** Som App: et spor som er skjult for alle, tas ut av `spor` og står i `skjulte`. */
  function Vert({ start }: { start?: Partial<Avspillingsvalg> }) {
    const [valg, setValg] = useState<Avspillingsvalg>({ felles: true, hale: null, ...start })
    const [skjulte, setSkjulte] = useState<string[]>([])
    const [klokke] = useState(() => {
      const k = new Avspillingsklokke()
      k.settGrenser(0, 60_000)
      return k
    })
    const spor = alle.filter((s) => !skjulte.includes(s.id))
    return (
      <Avspilling
        klokke={klokke}
        spor={spor}
        alleSpor={spor}
        vegvalg={[]}
        valg={valg}
        onValg={setValg}
        navngi={{
          kan: () => true,
          gi: async () => {},
          skjul: async (id, skjult) => setSkjulte((l) => (skjult ? [...l, id] : l.filter((x) => x !== id))),
          slett: async () => {},
          skjulte: alle.filter((s) => skjulte.includes(s.id)).map(({ id, navn }) => ({ id, navn })),
        }}
      />
    )
  }
  const skjulForAlle = async (navn: string) => {
    await userEvent.click(screen.getByRole('button', { name: `Endre navn, skjul eller slett sporet til ${navn}` }))
    await userEvent.click(screen.getByRole('button', { name: 'Skjul for alle' }))
  }

  it('lar den som er skjult for alle, stå åpent i ruta, og tar hen fram igjen', async () => {
    render(<Vert />)
    await skjulForAlle('Ola Nordmann')
    expect(screen.getByRole('button', { name: /2 løpere · 1 skjult/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Vis Ola Nordmann for alle igjen' })).toBeTruthy()
    // Også strekk for strekk, der lista over løperne er byttet ut med tidene.
    await userEvent.click(screen.getByRole('button', { name: 'Strekk for strekk' }))
    expect(screen.getByRole('button', { name: 'Vis Ola Nordmann for alle igjen' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Hele løpet' }))
    await userEvent.click(screen.getByRole('button', { name: 'Vis Ola Nordmann for alle igjen' }))
    expect(screen.getByRole('button', { name: /^3 løpere$/ })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Skjult for alle' })).toBeNull()
  })

  it('kan angres øverst i ruta med en gang', async () => {
    render(<Vert />)
    await skjulForAlle('Per Post')
    expect(screen.getByRole('status').textContent).toContain('Per Post er skjult for alle.')
    await userEvent.click(screen.getByRole('button', { name: 'Angre' }))
    expect(screen.getByRole('button', { name: /^3 løpere$/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Angre' })).toBeNull()
  })

  it('sier øverst at en løper er skjult, fra den første, og viser hen igjen med ett trykk', async () => {
    render(<Vert />)
    await userEvent.click(screen.getByRole('button', { name: 'Skjul Kari Kartleser i kartet' }))
    expect(screen.getByRole('button', { name: /3 løpere · 1 skjult/ })).toBeTruthy()
    expect(screen.getByText('Kari Kartleser er skjult i kartet')).toBeTruthy()
    // `.skjult` i styles.css er bare for skjermlesere: med den på raden var løperen borte på skjermen.
    const rad = screen.getByTitle('Vis løperen i kartet igjen').closest('li')!
    expect(rad.classList.contains('skjult')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Vis igjen' }))
    expect(screen.getByRole('button', { name: /^3 løpere$/ })).toBeTruthy()

    // Raden selv gjør det samme, og flere vises igjen samlet.
    await userEvent.click(screen.getByRole('button', { name: 'Skjul Kari Kartleser i kartet' }))
    await userEvent.click(screen.getByTitle('Vis løperen i kartet igjen'))
    expect(screen.queryByText(/er skjult i kartet/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Skjul Kari Kartleser i kartet' }))
    await userEvent.click(screen.getByRole('button', { name: 'Skjul Per Post i kartet' }))
    await userEvent.click(screen.getByRole('button', { name: 'Vis alle igjen' }))
    expect(screen.getByRole('button', { name: /^3 løpere$/ })).toBeTruthy()
  })

  it('viser den skjulte igjen også fra strekktidene', async () => {
    render(<Vert start={{ strekk: { løype: 'l1', i: 0 }, skjult: ['a'] }} />)
    expect(screen.getByText('Kari Kartleser er skjult i kartet')).toBeTruthy()
    const rad = screen.getByRole('rowheader', { name: /Kari Kartleser/ })
    expect(rad.classList.contains('skjult')).toBe(false)
    await userEvent.click(within(rad).getByRole('button', { name: 'Vis igjen' }))
    expect(screen.queryByText('Kari Kartleser er skjult i kartet')).toBeNull()
  })

  describe('3D', () => {
    const medKamera = (kan3D: boolean, kamera: 'oversikt' | '3d' = 'oversikt') => {
      const klokke = new Avspillingsklokke()
      klokke.settGrenser(0, 60_000)
      const onKamera = vi.fn()
      render(
        <Avspilling
          klokke={klokke}
          spor={spor}
          alleSpor={spor}
          vegvalg={[]}
          valg={{ felles: true, hale: null, følg: 'a' }}
          onValg={vi.fn()}
          kamera={{ kamera, slag: 'rolig', høyder: 1 }}
          onKamera={onKamera}
          kan3D={kan3D}
        />,
      )
      return onKamera
    }

    it('velges ved siden av «Bakfra», og høydene kan overdrives', async () => {
      const onKamera = medKamera(true)
      await userEvent.click(screen.getByRole('button', { name: '3D' }))
      expect(onKamera).toHaveBeenCalledWith({ kamera: '3d', slag: 'rolig', høyder: 1 })
      await userEvent.click(screen.getByRole('button', { name: 'Visning' }))
      await userEvent.selectOptions(screen.getByLabelText(/Høyder i 3D/), '1.5')
      expect(onKamera).toHaveBeenLastCalledWith({ kamera: 'oversikt', slag: 'rolig', høyder: 1.5 })
    })

    it('finnes ikke der kartet ikke har høyder: da er det «Bakfra»', async () => {
      medKamera(false, '3d')
      expect(screen.queryByRole('button', { name: '3D' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Bakfra' }).getAttribute('aria-pressed')).toBe('true')
      await userEvent.click(screen.getByRole('button', { name: 'Visning' }))
      expect(screen.queryByLabelText(/Høyder i 3D/)).toBeNull()
    })
  })

  describe('grafen med fart og puls', () => {
    beforeEach(() => localStorage.removeItem('avspilling.graf'))
    const løper = (id: string, navn: string, puls: boolean): Avspillingsspor => ({
      id,
      navn,
      farge: '#e6194b',
      punkter: Array.from({ length: 61 }, (_, i) => ({
        x: i,
        y: 0,
        t: i * 1000,
        m: i * 4,
        v: 4,
        ...(puls ? { p: 150 + (i % 10) } : {}),
      })),
    })
    const to = [løper('a', 'Kari', false), løper('b', 'Ola', true)]

    it('åpnes med G, viser løperen med puls, og huskes', async () => {
      vis(undefined, to)
      expect(screen.queryByRole('group', { name: /^Fart og puls for/ })).toBeNull()
      await userEvent.keyboard('g')
      const graf = screen.getByRole('group', { name: 'Fart og puls for Ola' })
      expect(within(graf).getByText('4:10')).toBeTruthy()
      expect(within(graf).getByText(/^Snitt 4:10 \/km · 15\d slag\/min \(høyest 159\)$/)).toBeTruthy()
      cleanup()
      vis(undefined, to)
      expect(screen.getByRole('group', { name: 'Fart og puls for Ola' })).toBeTruthy()
      await userEvent.click(screen.getByRole('button', { name: 'Graf med fart og puls', pressed: true, hidden: false }))
      expect(screen.queryByRole('group', { name: /^Fart og puls for/ })).toBeNull()
    })

    it('viser løperen kartet følger, og bytter den sammen med grafen', async () => {
      const { onValg } = vis({ felles: true, hale: null, følg: 'a' }, to)
      await userEvent.keyboard('g')
      const graf = screen.getByRole('group', { name: 'Fart og puls for Kari' })
      expect(within(graf).queryByText('slag/min')).toBeNull()
      await userEvent.selectOptions(within(graf).getByLabelText('Løperen i grafen'), 'b')
      expect(onValg).toHaveBeenCalledWith(expect.objectContaining({ følg: 'b' }))
    })

    it('flytter avspillingen dit den trykkes', async () => {
      const { klokke } = vis(undefined, to)
      await userEvent.keyboard('g')
      const svg = screen.getByRole('img', { name: /^Farten og pulsen til Ola/ })
      svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 320, height: 120, right: 320, bottom: 120, x: 0, y: 0, toJSON: () => '' })
      // Midt mellom margene: 30 px til venstre og 8 til høyre.
      fireEvent.pointerDown(svg, { button: 0, clientX: 171, pointerId: 1 })
      expect(klokke.t).toBeCloseTo(30_000, -2)
      fireEvent.pointerMove(svg, { clientX: 320, pointerId: 1 })
      expect(klokke.t).toBe(60_000)
    })
  })
})
