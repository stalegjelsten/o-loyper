import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sidevalg } from './loypePdf'
import { workerMotor, type Forespørsel, type Svar } from './utskriftMotor'

/** Hva hver ny arbeider gjør med det den blir spurt om. Den siste gjelder også dem etter. */
type Oppførsel = (f: Exclude<Forespørsel, { t: 'kart' }>, arbeider: Testarbeider) => void

let oppførsler: Oppførsel[] = []
let arbeidere: Testarbeider[] = []

class Testarbeider {
  onmessage: ((ev: { data: Svar }) => void) | null = null
  onerror: ((ev: { message: string }) => void) | null = null
  onmessageerror: (() => void) | null = null
  kart = 0
  avsluttet = false
  #gjør: Oppførsel

  constructor() {
    this.#gjør = oppførsler[Math.min(arbeidere.length, oppførsler.length - 1)]!
    arbeidere.push(this)
  }

  postMessage(f: Forespørsel) {
    if (f.t === 'kart') this.kart++
    else queueMicrotask(() => !this.avsluttet && this.#gjør(f, this))
  }

  terminate() {
    this.avsluttet = true
  }
}

const tegner: Oppførsel = (f, a) =>
  a.onmessage?.({ data: { t: 'forhånd', id: f.id, ok: true, bilde: {} as ImageBitmap, advarsler: [] } })
const feiler =
  (feil: string): Oppførsel =>
  (f, a) =>
    a.onmessage?.({ data: { t: 'forhånd', id: f.id, ok: false, feil } })
const svarerIkke: Oppførsel = () => {}

const SIDE = {} as Sidevalg
const OMRÅDE = { minX: 0, minY: 0, maxX: 10, maxY: 10 }
const kart = () => vi.fn(async () => new ArrayBuffer(8))

/** Utfallet av et løfte, så et avslag ikke står uhåndtert mens klokka går. */
const utfall = (p: Promise<unknown>) =>
  p.then(
    () => 'tegnet',
    (e: Error) => e.message,
  )

describe('workerMotor', () => {
  beforeEach(() => {
    arbeidere = []
    vi.useFakeTimers()
    vi.stubGlobal('Worker', Testarbeider)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('prøver på nytt i en ny arbeider, med kartet lest på nytt, når tegningen feiler', async () => {
    oppførsler = [feiler('Kartet er ikke lest inn.'), tegner]
    const hentKart = kart()
    const motor = workerMotor(hentKart, undefined, null, { nyttForsøk: true })
    const r = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.runAllTimersAsync()
    expect(await r).toBe('tegnet')
    expect(hentKart).toHaveBeenCalledTimes(2)
    expect(arbeidere.map((a) => [a.kart, a.avsluttet])).toEqual([
      [1, true],
      [1, false],
    ])
  })

  it('gir feilen fra seg når det andre forsøket også feiler', async () => {
    oppførsler = [feiler('første'), feiler('andre')]
    const motor = workerMotor(kart(), undefined, null, { nyttForsøk: true })
    const r = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.runAllTimersAsync()
    expect(await r).toBe('andre')
    expect(arbeidere).toHaveLength(2)
  })

  it('henter kartet på nytt når det ikke lot seg lese', async () => {
    oppførsler = [tegner]
    const hentKart = kart()
    hentKart.mockRejectedValueOnce(new Error('Connection to Indexed Database server lost.'))
    const motor = workerMotor(hentKart, undefined, null, { nyttForsøk: true })
    const r = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.runAllTimersAsync()
    expect(await r).toBe('tegnet')
    expect(hentKart).toHaveBeenCalledTimes(2)
  })

  it('bytter arbeideren én gang når flere feiler samtidig', async () => {
    oppførsler = [tegner]
    const hentKart = kart()
    hentKart.mockRejectedValue(new Error('Fant ikke kartfila.'))
    const motor = workerMotor(hentKart, undefined, null, { nyttForsøk: true })
    const r = Promise.all([1, 2, 3].map(() => utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))))
    await vi.runAllTimersAsync()
    expect(await r).toEqual(['Fant ikke kartfila.', 'Fant ikke kartfila.', 'Fant ikke kartfila.'])
    expect(arbeidere).toHaveLength(2)
  })

  it('tar med det andre som ventet, over i den nye arbeideren', async () => {
    // Den første svarer aldri på den ene, og stopper på den andre.
    oppførsler = [(f, a) => f.id === 2 && a.onmessage?.({ data: { t: 'forhånd', id: 2, ok: false, feil: 'tomt for minne' } }), tegner]
    const motor = workerMotor(kart(), undefined, null, { nyttForsøk: true })
    const r = Promise.all([utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100)), utfall(motor.forhåndsvis(SIDE, OMRÅDE, 200))])
    await vi.runAllTimersAsync()
    expect(await r).toEqual(['tegnet', 'tegnet'])
    expect(arbeidere).toHaveLength(2)
  })

  it('kommer seg igjen etter to feil, når noe nytt skal tegnes', async () => {
    oppførsler = [(_, a) => a.onerror?.({ message: 'stoppet' }), (_, a) => a.onerror?.({ message: 'stoppet igjen' }), tegner]
    const motor = workerMotor(kart(), undefined, null, { nyttForsøk: true })
    const første = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.runAllTimersAsync()
    expect(await første).toBe('stoppet igjen')
    const andre = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.runAllTimersAsync()
    expect(await andre).toBe('tegnet')
  })

  it('starter ingen ny arbeider når utskriften lukkes', async () => {
    oppførsler = [svarerIkke]
    const motor = workerMotor(kart(), undefined, null, { nyttForsøk: true })
    const r = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.advanceTimersByTimeAsync(10)
    motor.avslutt()
    await vi.runAllTimersAsync()
    expect(await r).toBe('Utskriften ble lukket.')
    expect(arbeidere).toHaveLength(1)
  })

  it('starter ingen ny arbeider når utskriften lukkes i pausen før det nye forsøket', async () => {
    oppførsler = [feiler('første'), tegner]
    const motor = workerMotor(kart(), undefined, null, { nyttForsøk: true })
    const r = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.advanceTimersByTimeAsync(10)
    motor.avslutt()
    await vi.runAllTimersAsync()
    expect(await r).toBe('Utskriften ble lukket.')
    expect(arbeidere).toHaveLength(1)
  })

  it('prøver ikke på nytt uten at det er bedt om', async () => {
    oppførsler = [feiler('første'), tegner]
    const motor = workerMotor(kart())
    const r = utfall(motor.forhåndsvis(SIDE, OMRÅDE, 100))
    await vi.runAllTimersAsync()
    expect(await r).toBe('første')
    expect(arbeidere).toHaveLength(1)
  })
})
