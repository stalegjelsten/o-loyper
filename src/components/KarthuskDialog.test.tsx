import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Sidevalg } from '../lib/trykk/loypePdf'
import type { Utskriftsmotor } from '../lib/trykk/utskriftMotor'
import type { Control, EventData } from '../lib/types'
import { KarthuskDialog } from './KarthuskDialog'

vi.mock('../lib/eksport', () => ({ lastNedFil: vi.fn() }))

const post = (id: string, kind: Control['kind'], x: number, y: number): Control => ({ id, kind, x, y, descriptions: [] })
const EVENT: EventData = {
  title: 'Klubbtrening',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('s', 'start', 0, 0), post('a', 'normal', 30, 0), post('b', 'normal', 30, 40), post('m', 'finish', 10, 40)],
  courses: [{ id: '1', name: 'A', controlIds: ['s', 'a', 'b', 'm'], lengthM: 900 }],
}
const side: Sidevalg = {
  event: EVENT,
  løypeId: '1',
  paatrykk: { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret' },
  lilla: 'over',
}

function motor() {
  const bilde = { width: 10, height: 14, close: vi.fn() } as unknown as ImageBitmap
  return {
    forhåndsvisArk: vi.fn(async () => ({ bilde, område: { minX: 0, minY: 0, maxX: 210, maxY: 297 }, advarsler: [] })),
    lagPdf: vi.fn(async () => ({ pdf: new Uint8Array([1]), advarsler: [] })),
  } as unknown as Utskriftsmotor & { forhåndsvisArk: ReturnType<typeof vi.fn>; lagPdf: ReturnType<typeof vi.fn> }
}

afterEach(cleanup)

describe('KarthuskDialog', () => {
  it('viser hvor mange biter det blir, og lager PDF av én side per strekk', async () => {
    const m = motor()
    render(<KarthuskDialog motor={m} side={side} løypenavn="A" tittel="Klubbtrening" onLukk={() => {}} />)
    expect(screen.getByRole('status').textContent).toMatch(/3 biter på 70 × 74 mm i 1:10.000, på 1 ark/)
    expect(screen.getByRole('status').textContent).toContain('Alle strekkene får plass')
    await waitFor(() => expect(m.forhåndsvisArk).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Lag PDF' }))
    await waitFor(() => expect(m.lagPdf).toHaveBeenCalledTimes(1))
    const [sider, , ark] = m.lagPdf.mock.calls[0]!
    expect(sider).toHaveLength(3)
    expect(ark).toMatchObject({ bredde: 210, høyde: 297, kolonner: 3, rader: 4 })
  })

  it('sier fra når strekkene er for lange for bitene i en valgt målestokk', () => {
    render(<KarthuskDialog motor={motor()} side={side} løypenavn="A" tittel="Klubbtrening" onLukk={() => {}} />)
    fireEvent.change(screen.getByLabelText('Målestokk'), { target: { value: '4000' } })
    expect(screen.getByRole('status').textContent).toContain('For lange for biten: Start – 1, 1 – 2')
  })

  it('forklarer hvorfor en løype uten rekkefølge ikke kan deles opp', () => {
    render(
      <KarthuskDialog motor={motor()} side={{ ...side, løypeId: null }} løypenavn="Alle poster" tittel="T" onLukk={() => {}} />,
    )
    expect(screen.getByRole('status').textContent).toContain('ingen strekk å dele opp')
    expect(screen.queryByRole('button', { name: 'Lag PDF' })).toBeNull()
  })
})
