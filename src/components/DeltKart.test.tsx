import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DeltKart, DeltMapView } from './DeltKart'
import type { MapViewProps } from './MapView'

/** Hvor mange kart som er bygget og kastet, og det siste kartet i bruk. */
const kart = vi.hoisted(() => ({ bygget: 0, kastet: 0, borte: false, sist: null as unknown }))

vi.mock('./MapView', () => ({
  MapView: ({ mapData, onKart, startUtsnitt }: MapViewProps) => {
    useEffect(() => {
      kart.bygget++
      const map = {
        doubleClickZoom: { enable: vi.fn() },
        keyboard: { enable: vi.fn() },
        getCanvas: () => ({ getContext: () => ({ isContextLost: () => kart.borte }) }),
      }
      kart.sist = map
      onKart?.(map as never)
      return () => {
        kart.kastet++
        onKart?.(null)
      }
      // Som i det ekte kartet: det bygges bare når kartfila byttes.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mapData])
    return <div data-testid="kart" data-fil={String(mapData)} data-start={startUtsnitt?.zoom} />
  },
}))

const egenskaper = (fil: string, mer: Partial<MapViewProps> = {}) =>
  ({ mapData: fil, paatrykk: {}, ...mer }) as unknown as MapViewProps

function Faner({
  fane,
  fil = 'hele',
  på = true,
  hold = 'v1',
  onKart,
}: {
  fane: 'poster' | 'løyper' | 'liste'
  fil?: string
  på?: boolean
  hold?: string | null
  onKart?: MapViewProps['onKart']
}) {
  return (
    <DeltKart på={på} hold={hold}>
      {fane === 'poster' && (
        <section aria-label="Poster">
          <DeltMapView {...egenskaper(fil)} />
        </section>
      )}
      {fane === 'løyper' && (
        <section aria-label="Løyper">
          <DeltMapView {...egenskaper(fil, { onKart })} />
        </section>
      )}
    </DeltKart>
  )
}

describe('ett kart mellom fanene på en telefon', () => {
  beforeEach(() => {
    kart.bygget = 0
    kart.kastet = 0
    kart.borte = false
  })

  it('flytter kartet til den nye fanen uten å bygge det på nytt', () => {
    const { rerender } = render(<Faner fane="poster" />)
    const el = screen.getByTestId('kart')
    expect(screen.getByLabelText('Poster')).toContainElement(el)

    const onKart = vi.fn()
    rerender(<Faner fane="løyper" onKart={onKart} />)
    expect(screen.getByTestId('kart')).toBe(el)
    expect(screen.getByLabelText('Løyper')).toContainElement(el)
    // Løypeleggeren får kartet som alt finnes.
    expect(onKart).toHaveBeenCalledWith(kart.sist)
    expect(kart).toMatchObject({ bygget: 1, kastet: 0 })
  })

  it('beholder kartet mens lista vises', () => {
    const { rerender } = render(<Faner fane="poster" />)
    rerender(<Faner fane="liste" />)
    expect(screen.queryByTestId('kart')).toBeNull()
    rerender(<Faner fane="poster" />)
    expect(screen.getByTestId('kart')).toBeInTheDocument()
    expect(kart).toMatchObject({ bygget: 1, kastet: 0 })
  })

  it('kaster kartet som ikke er framme, når noe annet trenger minnet', () => {
    const { rerender } = render(<Faner fane="poster" />)
    rerender(<Faner fane="liste" hold={null} />)
    expect(kart).toMatchObject({ bygget: 1, kastet: 1 })
    rerender(<Faner fane="poster" />)
    expect(kart.bygget).toBe(2)
  })

  it('bygger kartet på nytt når kartfila er en annen', () => {
    const { rerender } = render(<Faner fane="poster" fil="biten" />)
    rerender(<Faner fane="løyper" fil="hele" />)
    expect(screen.getByTestId('kart')).toHaveAttribute('data-fil', 'hele')
    expect(kart).toMatchObject({ bygget: 2, kastet: 1 })
  })

  it('bygger kartet på nytt ved et bytte når telefonen har tatt grafikken fra det', () => {
    const { rerender } = render(<Faner fane="poster" />)
    kart.borte = true
    act(() => rerender(<Faner fane="løyper" />))
    expect(kart).toMatchObject({ bygget: 2, kastet: 1 })
  })

  it('gir hver fane sitt eget kart på bred skjerm', () => {
    const { rerender } = render(<Faner fane="poster" på={false} />)
    rerender(<Faner fane="løyper" på={false} />)
    expect(kart).toMatchObject({ bygget: 2, kastet: 1 })
    expect(document.querySelector('.kartvert')).toBeNull()
  })
})
