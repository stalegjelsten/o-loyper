import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { taIBrukNyVersjon, tjener, update } = vi.hoisted(() => {
  const update = vi.fn(async () => {})
  return {
    update,
    taIBrukNyVersjon: vi.fn(),
    tjener: { controller: {}, register: vi.fn(async () => ({ installing: null, update })) },
  }
})
vi.mock('../lib/oppdatering', async (ekte) => ({
  ...(await ekte<typeof import('../lib/oppdatering')>()),
  tjenerINettleseren: () => tjener,
  taIBrukNyVersjon,
}))

import { BORTE_MS } from '../lib/oppdatering'
import { UpdatePrompt } from './UpdatePrompt'

let synlighet: DocumentVisibilityState = 'visible'
const sett = async (ny: DocumentVisibilityState) => {
  synlighet = ny
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => synlighet)
  synlighet = 'visible'
  update.mockClear()
  taIBrukNyVersjon.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('UpdatePrompt', () => {
  it('henter bare i bakgrunnen når appen har vært borte en kort stund', async () => {
    await act(async () => void render(<UpdatePrompt />))
    await sett('hidden')
    vi.setSystemTime(Date.now() + BORTE_MS - 1000)
    await sett('visible')
    expect(update).toHaveBeenCalledTimes(1)
    expect(taIBrukNyVersjon).not.toHaveBeenCalled()
  })

  it('tar i bruk en ny versjon etter en lang pause, og sier fra mens den hentes', async () => {
    let ferdig = (_lastes: boolean) => {}
    taIBrukNyVersjon.mockImplementation((_t, { henter }: { henter: () => void }) => {
      henter()
      return new Promise<boolean>((svar) => (ferdig = svar))
    })
    await act(async () => void render(<UpdatePrompt />))
    await sett('hidden')
    vi.setSystemTime(Date.now() + BORTE_MS)
    await sett('visible')
    expect(screen.getByRole('status')).toHaveTextContent('Henter ny versjon …')
    // Ble den ikke ferdig i tide, skal meldingen bort og appen brukes videre.
    await act(async () => ferdig(false))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
