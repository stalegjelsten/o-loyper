import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { NORGE, OMTRENTZOOM } from '../lib/bakgrunnskart'
import { kobleMidtknappPan, useHoppTilPosisjon } from './editorHooks'

function falskKart() {
  const el = document.createElement('div')
  document.body.append(el)
  const panBy = vi.fn()
  const map = { getContainer: () => el, panBy } as unknown as MapLibreMap
  return { el, map, panBy }
}

describe('kobleMidtknappPan', () => {
  it('panorerer ved midtknapp-drag med musehendelser (uten pointermove)', () => {
    const { el, map, panBy } = falskKart()
    const frigi = kobleMidtknappPan(map)

    const ned = new MouseEvent('mousedown', { button: 1, clientX: 100, clientY: 200, bubbles: true, cancelable: true })
    el.dispatchEvent(ned)
    expect(ned.defaultPrevented).toBe(true)
    expect(el.classList.contains('midt-panorerer')).toBe(true)

    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 130, clientY: 180, cancelable: true }))
    expect(panBy).toHaveBeenCalledWith([-30, 20], { animate: false })

    window.dispatchEvent(new MouseEvent('mouseup', { button: 1 }))
    expect(el.classList.contains('midt-panorerer')).toBe(false)

    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 200 }))
    expect(panBy).toHaveBeenCalledTimes(1)

    frigi()
    el.remove()
  })

  it('panorerer ikke dobbelt når både pointermove og mousemove fyres for samme sted', () => {
    const { el, map, panBy } = falskKart()
    const frigi = kobleMidtknappPan(map)

    el.dispatchEvent(new MouseEvent('mousedown', { button: 1, clientX: 50, clientY: 50, bubbles: true, cancelable: true }))
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 70, clientY: 60, cancelable: true }))
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 70, clientY: 60, cancelable: true }))
    expect(panBy).toHaveBeenCalledTimes(1)
    expect(panBy).toHaveBeenCalledWith([-20, -10], { animate: false })

    window.dispatchEvent(new MouseEvent('mouseup', { button: 1 }))
    frigi()
    el.remove()
  })

  it('lar venstreklikk være i fred', () => {
    const { el, map, panBy } = falskKart()
    const frigi = kobleMidtknappPan(map)

    el.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 10, clientY: 10, bubbles: true }))
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 40, clientY: 40 }))
    expect(panBy).not.toHaveBeenCalled()

    frigi()
    el.remove()
  })
})

describe('useHoppTilPosisjon', () => {
  const her = { lat: 58.15, lon: 8 }
  const kartVed = (lat: number, lon: number, zoom: number) => {
    const jumpTo = vi.fn()
    const map = { getCenter: () => ({ lat, lng: lon }), getZoom: () => zoom, jumpTo }
    return { kart: { current: map as unknown as MapLibreMap }, jumpTo }
  }

  it('flytter kartet dit når posisjonen kommer', () => {
    const { kart, jumpTo } = kartVed(NORGE.lat, NORGE.lon, NORGE.zoom)
    const { rerender } = renderHook(
      ({ pos }: { pos: { lat: number; lon: number } | null }) => useHoppTilPosisjon(kart, NORGE, pos),
      { initialProps: { pos: null as { lat: number; lon: number } | null } },
    )
    expect(jumpTo).not.toHaveBeenCalled()
    rerender({ pos: her })
    expect(jumpTo).toHaveBeenCalledWith({ center: [8, 58.15], zoom: OMTRENTZOOM })
  })

  it('lar kartet stå når brukeren har begynt å lete', () => {
    const { kart, jumpTo } = kartVed(60, 10, 9)
    renderHook(() => useHoppTilPosisjon(kart, NORGE, her))
    expect(jumpTo).not.toHaveBeenCalled()
  })
})
