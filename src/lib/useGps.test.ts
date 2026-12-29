import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGps } from './useGps'

describe('useGps', () => {
  const watchPosition = vi.fn((..._: Parameters<Geolocation['watchPosition']>) => 7)
  const clearWatch = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('navigator', { geolocation: { watchPosition, clearWatch } })
  })
  afterEach(() => {
    // Kroken slipper GPS-en når den tas ned, så det må skje mens den finnes.
    cleanup()
    vi.unstubAllGlobals()
  })

  it('spør ikke om posisjonen før GPS-en startes', () => {
    const { result } = renderHook(() => useGps())
    expect(watchPosition).not.toHaveBeenCalled()
    expect(result.current.gpsStartet).toBe(false)
    expect(result.current.gpsError).toBeNull()

    act(() => result.current.startGps())
    expect(watchPosition).toHaveBeenCalledTimes(1)
    expect(result.current.gpsStartet).toBe(true)
  })

  it('spør bare én gang, og slipper GPS-en når appen lukkes', () => {
    const { result, unmount } = renderHook(() => useGps())
    act(() => result.current.startGps())
    act(() => result.current.startGps())
    expect(watchPosition).toHaveBeenCalledTimes(1)

    unmount()
    expect(clearWatch).toHaveBeenCalledWith(7)
  })

  it('gir posisjonen når den kommer', () => {
    const { result } = renderHook(() => useGps())
    act(() => result.current.startGps())
    const pos = { coords: { latitude: 58.15, longitude: 8, accuracy: 5 } } as GeolocationPosition
    act(() => watchPosition.mock.calls[0][0](pos))
    expect(result.current.gps).toBe(pos)
    expect(result.current.gpsFersk).toBe(true)
  })
})
