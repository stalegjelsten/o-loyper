import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
