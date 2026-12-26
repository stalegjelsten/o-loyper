import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HENT_MS,
  klarTilStart,
  lastPåNyttVedBytte,
  seEtterOppdatering,
  SJEKK_MS,
  type Tjener,
} from './oppdatering'

/** En service worker som går gjennom tilstandene når testen sier det. */
class Arbeider extends EventTarget {
  state: ServiceWorkerState = 'installing'
  postMessage = vi.fn()
  til(state: ServiceWorkerState) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

/** `navigator.serviceWorker` med én registrering. */
function lagTjener({ harKontroller = true } = {}) {
  const registrering = {
    installing: null as Arbeider | null,
    waiting: null as Arbeider | null,
    update: vi.fn(async () => {}),
  }
  const mål = new EventTarget()
  const tjener = Object.assign(mål, {
    controller: harKontroller ? {} : null,
    getRegistration: vi.fn(async () => registrering),
    register: vi.fn(),
  })
  return {
    registrering,
    tjener: tjener as unknown as Tjener,
    bytt: () => mål.dispatchEvent(new Event('controllerchange')),
  }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('klarTilStart', () => {
  it('starter med en gang uten service worker, og første gang appen åpnes', async () => {
    expect(await klarTilStart(null, vi.fn(), true)).toBe(true)
    const { tjener } = lagTjener({ harKontroller: false })
    expect(await klarTilStart(tjener, vi.fn(), true)).toBe(true)
    expect(tjener.getRegistration).not.toHaveBeenCalled()
  })

  it('starter når det ikke finnes noe nytt, uten å si at noe hentes', async () => {
    const { tjener, registrering } = lagTjener()
    const henter = vi.fn()
    expect(await klarTilStart(tjener, henter, true)).toBe(true)
    expect(registrering.update).toHaveBeenCalledTimes(1)
    expect(henter).not.toHaveBeenCalled()
  })

  it('holder appen igjen til den nye versjonen har tatt over', async () => {
    const { tjener, registrering, bytt } = lagTjener()
    const ny = new Arbeider()
    registrering.update.mockImplementation(async () => void (registrering.installing = ny))
    const henter = vi.fn()
    const svar = vi.fn()
    void klarTilStart(tjener, henter, true).then(svar)

    await vi.advanceTimersByTimeAsync(3000)
    expect(henter).toHaveBeenCalledTimes(1)
    expect(ny.postMessage).not.toHaveBeenCalled()
    expect(svar).not.toHaveBeenCalled()

    ny.til('installed')
    expect(ny.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    bytt()
    await vi.advanceTimersByTimeAsync(0)
    expect(svar).toHaveBeenCalledWith(false)
  })

  it('tar i bruk en versjon som ble hentet sist, også uten dekning', async () => {
    const { tjener, registrering, bytt } = lagTjener()
    const ny = new Arbeider()
    ny.state = 'installed'
    registrering.waiting = ny
    const svar = klarTilStart(tjener, vi.fn(), false)
    await vi.advanceTimersByTimeAsync(0)
    expect(registrering.update).not.toHaveBeenCalled()
    expect(ny.postMessage).toHaveBeenCalledTimes(1)
    bytt()
    expect(await svar).toBe(false)
  })

  it('venter ikke lenge på et svar som ikke kommer', async () => {
    const { tjener, registrering } = lagTjener()
    registrering.update.mockImplementation(() => new Promise(() => {}))
    const svar = klarTilStart(tjener, vi.fn(), true)
    await vi.advanceTimersByTimeAsync(SJEKK_MS)
    expect(await svar).toBe(true)
  })

  it('starter når oppslaget avvises, og når den nye ikke lar seg installere', async () => {
    const { tjener, registrering } = lagTjener()
    registrering.update.mockRejectedValueOnce(new TypeError('ingen dekning'))
    expect(await klarTilStart(tjener, vi.fn(), true)).toBe(true)

    const ny = new Arbeider()
    registrering.installing = ny
    const svar = klarTilStart(tjener, vi.fn(), true)
    await vi.advanceTimersByTimeAsync(0)
    ny.til('redundant')
    expect(await svar).toBe(true)
  })

  it('starter når nedlastingen drøyer, og lar versjonen vente til neste gang', async () => {
    const { tjener, registrering } = lagTjener()
    const ny = new Arbeider()
    registrering.installing = ny
    const svar = klarTilStart(tjener, vi.fn(), true)
    await vi.advanceTimersByTimeAsync(HENT_MS)
    expect(await svar).toBe(true)
    // Blir den ferdig mens appen er i bruk, skal den ikke ta over.
    ny.til('installed')
    expect(ny.postMessage).not.toHaveBeenCalled()
  })
})

describe('lastPåNyttVedBytte', () => {
  it('laster på nytt én gang når en ny service worker tar over', () => {
    const { tjener, bytt } = lagTjener()
    const last = vi.fn()
    lastPåNyttVedBytte(tjener, last)
    bytt()
    bytt()
    expect(last).toHaveBeenCalledTimes(1)
  })

  it('laster ikke på nytt når den aller første tar over, men når den neste gjør det', () => {
    const { tjener, bytt } = lagTjener({ harKontroller: false })
    const last = vi.fn()
    lastPåNyttVedBytte(tjener, last)
    bytt()
    expect(last).not.toHaveBeenCalled()
    bytt()
    expect(last).toHaveBeenCalledTimes(1)
  })
})

describe('seEtterOppdatering', () => {
  it('sier om enheten har service worker, og om det finnes noe nytt', async () => {
    expect(await seEtterOppdatering(vi.fn(), null)).toBe('uten')
    const { tjener, registrering, bytt } = lagTjener()
    expect(await seEtterOppdatering(vi.fn(), tjener)).toBe('ingen')

    const ny = new Arbeider()
    ny.state = 'installed'
    registrering.waiting = ny
    const henter = vi.fn()
    const svar = seEtterOppdatering(henter, tjener)
    await vi.advanceTimersByTimeAsync(0)
    expect(henter).toHaveBeenCalled()
    bytt()
    expect(await svar).toBe('ny')
  })

  it('kaster uten dekning, så knappen kan si fra', async () => {
    const { tjener, registrering } = lagTjener()
    registrering.update.mockRejectedValueOnce(new TypeError('ingen dekning'))
    await expect(seEtterOppdatering(vi.fn(), tjener)).rejects.toThrow('ingen dekning')
  })
})
