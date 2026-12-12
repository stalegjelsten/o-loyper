import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { erVakt, useTilbakevakt } from './tilbakevakt'

/** Går ett steg tilbake og venter til nettleseren har meldt det. */
async function tilbake() {
  const meldt = new Promise((ok) => window.addEventListener('popstate', ok, { once: true }))
  await act(async () => {
    history.back()
    await meldt
  })
}

describe('useTilbakevakt', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/')
  })

  it('legger en vakt i historikken mens arrangementet er åpent', () => {
    const lengde = history.length
    renderHook(() => useTilbakevakt(true, vi.fn()))
    expect(erVakt(history.state)).toBe(true)
    expect(history.length).toBe(lengde + 1)
  })

  it('legger ingen vakt når ingenting er åpent', () => {
    renderHook(() => useTilbakevakt(false, vi.fn()))
    expect(erVakt(history.state)).toBe(false)
  })

  it('spør ved tilbake, og blir stående med vakta på plass', async () => {
    const onTilbake = vi.fn()
    renderHook(() => useTilbakevakt(true, onTilbake))
    await tilbake()
    expect(onTilbake).toHaveBeenCalledOnce()
    expect(erVakt(history.state)).toBe(true)

    // Et nytt tilbake spør igjen.
    await tilbake()
    expect(onTilbake).toHaveBeenCalledTimes(2)
  })

  it('tar vakta bort uten å spørre når brukeren går ut', async () => {
    const onTilbake = vi.fn()
    const { result } = renderHook(() => useTilbakevakt(true, onTilbake))
    const meldt = new Promise((ok) => window.addEventListener('popstate', ok, { once: true }))
    act(() => result.current())
    await meldt
    await waitFor(() => expect(erVakt(history.state)).toBe(false))
    expect(onTilbake).not.toHaveBeenCalled()
  })

  it('bruker vakta som står der etter en omlasting', () => {
    history.pushState({ løypeleggingVakt: true }, '')
    const lengde = history.length
    renderHook(() => useTilbakevakt(true, vi.fn()))
    expect(history.length).toBe(lengde)
  })

  it('spør ikke når arrangementet alt er lukket', async () => {
    const onTilbake = vi.fn()
    const { rerender } = renderHook(({ åpen }) => useTilbakevakt(åpen, onTilbake), {
      initialProps: { åpen: true },
    })
    rerender({ åpen: false })
    await tilbake()
    expect(onTilbake).not.toHaveBeenCalled()
  })
})
