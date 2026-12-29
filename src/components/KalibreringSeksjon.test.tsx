import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { KalibreringSeksjon } from './KalibreringSeksjon'
import type { CalibrationPoint } from '../lib/types'

const vis = (
  points: CalibrationPoint[],
  kartDiagonalM: number | null,
  ekstra: Partial<Parameters<typeof KalibreringSeksjon>[0]> = {},
) =>
  render(
    <KalibreringSeksjon
      points={points}
      mapScale={10000}
      fromMap={null}
      usingManual={false}
      justering={undefined}
      avvik={null}
      kanJustere={false}
      gpsAccuracy={null}
      kartDiagonalM={kartDiagonalM}
      onStartPick={vi.fn()}
      onStartKartpick={vi.fn()}
      onStartJustering={vi.fn()}
      onFjernJustering={vi.fn()}
      onRemove={vi.fn()}
      onSave={vi.fn()}
      onClear={vi.fn()}
      {...ekstra}
    />,
  )

// To punkter om lag 120 m fra hverandre, og to om lag 1,2 km.
const tett: CalibrationPoint[] = [
  { x: 0, y: 0, lat: 58.18, lon: 7.91, kilde: 'kart' },
  { x: 12, y: 0, lat: 58.18, lon: 7.912, kilde: 'kart' },
]
const spredt: CalibrationPoint[] = [
  { x: 0, y: 0, lat: 58.18, lon: 7.91, kilde: 'kart' },
  { x: 120, y: 0, lat: 58.18, lon: 7.93, kilde: 'kart' },
]

describe('KalibreringSeksjon', () => {
  it('sier hvorfor posisjonen mangler framfor å vente på den', () => {
    vis([], 3000, { gpsFeil: 'Appen har ikke lov til å bruke posisjonen.' })
    expect(screen.getByText('Ingen GPS: Appen har ikke lov til å bruke posisjonen.')).toBeInTheDocument()
    expect(screen.queryByText('Venter på GPS-posisjon …')).not.toBeInTheDocument()
  })

  it('advarer når punktene ligger tett i forhold til kartet', () => {
    vis(tett, 3000)
    expect(screen.getByText(/Punktene ligger tett/)).toHaveTextContent(
      'Punktene ligger tett: 117 m mellom',
    )
  })

  it('er fornøyd når punktene er spredt over kartet', () => {
    vis(spredt, 3000)
    expect(screen.queryByText(/Punktene ligger tett/)).not.toBeInTheDocument()
  })

  it('sier ingenting når kartets størrelse er ukjent', () => {
    vis(tett, null)
    expect(screen.queryByText(/Punktene ligger tett/)).not.toBeInTheDocument()
  })

  describe('kartet oppå flyfoto', () => {
    it('forhåndsviser punktene som ikke er lagret', () => {
      const onVisOverlegg = vi.fn()
      vis(spredt, 3000, { ulagret: true, harGeoref: true, onVisOverlegg })
      fireEvent.click(screen.getByRole('button', { name: 'Se resultatet oppå flyfoto' }))
      expect(onVisOverlegg).toHaveBeenCalledWith(expect.objectContaining({ kind: 'kalibrering' }))
    })

    it('viser georefereringen som gjelder når ingenting er ulagret', () => {
      const onVisOverlegg = vi.fn()
      vis([], null, { harGeoref: true, onVisOverlegg })
      fireEvent.click(screen.getByRole('button', { name: 'Se kartet oppå flyfoto' }))
      expect(onVisOverlegg).toHaveBeenCalledWith(null)
    })

    it('har ingen knapp uten noe å legge kartet ut med', () => {
      vis([], null, { harGeoref: false, onVisOverlegg: vi.fn() })
      expect(screen.queryByRole('button', { name: /oppå flyfoto/ })).not.toBeInTheDocument()
    })
  })
})
