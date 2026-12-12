import { act, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMellomrom, useVåkenSkjerm } from './skjerm'

describe('useMellomrom', () => {
  it('er sann mens mellomrom holdes inne over elementet', () => {
    const over = { current: false }
    const { result } = renderHook(() => useMellomrom(over))
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    expect(result.current).toBe(false)
    fireEvent.keyUp(window, { code: 'Space', key: ' ' })

    over.current = true
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    expect(result.current).toBe(true)
    fireEvent.keyUp(window, { code: 'Space', key: ' ' })
    expect(result.current).toBe(false)
  })

  it('lar mellomrom i et felt være i fred, og slipper når vinduet mister fokus', () => {
    const over = { current: true }
    const { result } = renderHook(() => useMellomrom(over))
    const felt = document.createElement('input')
    document.body.append(felt)
    fireEvent.keyDown(felt, { code: 'Space', key: ' ' })
    expect(result.current).toBe(false)
    felt.remove()
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    expect(result.current).toBe(true)
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(result.current).toBe(false)
  })

  it('gjør ingenting når det er skrudd av', () => {
    const { result } = renderHook(() => useMellomrom({ current: true }, false))
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    expect(result.current).toBe(false)
  })

  it('panorerer selv om en knapp i verktøyraden beholdt fokus', () => {
    const over = { current: true }
    const { result } = renderHook(() => useMellomrom(over))
    const knapp = document.createElement('button')
    document.body.append(knapp)
    fireEvent.keyDown(knapp, { code: 'Space', key: ' ' })
    expect(result.current).toBe(true)
    fireEvent.keyUp(knapp, { code: 'Space', key: ' ' })
    expect(result.current).toBe(false)
    knapp.remove()
  })
})

describe('useVåkenSkjerm', () => {
  function medWakeLock() {
    const låser: { sluppet: boolean; lyttere: (() => void)[] }[] = []
    const request = vi.fn(async () => {
      const lås = { sluppet: false, lyttere: [] as (() => void)[] }
      låser.push(lås)
      return {
        release: async () => {
          lås.sluppet = true
          lås.lyttere.forEach((l) => l())
        },
        addEventListener: (_: string, l: () => void) => lås.lyttere.push(l),
      }
    })
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    return { request, låser }
  }

  afterEach(() => {
    delete (navigator as { wakeLock?: unknown }).wakeLock
  })

  it('tar låsen når den slås på, og slipper den når den slås av', async () => {
    const { request, låser } = medWakeLock()
    const { rerender } = renderHook(({ på }) => useVåkenSkjerm(på), {
      initialProps: { på: false },
    })
    expect(request).not.toHaveBeenCalled()

    rerender({ på: true })
    await act(async () => {})
    expect(request).toHaveBeenCalledWith('screen')
    expect(låser[0].sluppet).toBe(false)

    rerender({ på: false })
    await act(async () => {})
    expect(låser[0].sluppet).toBe(true)
  })

  it('tar låsen på nytt når appen kommer fram etter at systemet slapp den', async () => {
    const { request, låser } = medWakeLock()
    renderHook(() => useVåkenSkjerm(true))
    await act(async () => {})
    expect(request).toHaveBeenCalledTimes(1)

    // Systemet slipper låsen når appen legges bort.
    låser[0].lyttere.forEach((l) => l())
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('gjør ingenting uten Wake Lock i nettleseren', () => {
    expect(() => renderHook(() => useVåkenSkjerm(true))).not.toThrow()
  })
})
