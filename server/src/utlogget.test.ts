import type { IncomingMessage } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { erServiceWorkerOppslag, UTLOGGET_SERVICE_WORKER } from './utlogget.ts'

const oppslag = (url: string, hoder: Record<string, string> = {}, method = 'GET') =>
  ({ url, method, headers: hoder }) as unknown as IncomingMessage

describe('erServiceWorkerOppslag', () => {
  it('kjenner igjen nettleseren som henter service workeren', () => {
    expect(erServiceWorkerOppslag(oppslag('/sw.js', { 'service-worker': 'script' }))).toBe(true)
    expect(erServiceWorkerOppslag(oppslag('/sw.js?v=2', { 'service-worker': 'script' }))).toBe(true)
  })

  it('slipper ikke ut noe annet', () => {
    // Uten hodet er det noen som åpner fila selv, ikke nettleserens oppslag.
    expect(erServiceWorkerOppslag(oppslag('/sw.js'))).toBe(false)
    expect(erServiceWorkerOppslag(oppslag('/assets/index.js', { 'service-worker': 'script' }))).toBe(false)
    expect(erServiceWorkerOppslag(oppslag('/', { 'service-worker': 'script' }))).toBe(false)
    expect(erServiceWorkerOppslag(oppslag('/sw.js', { 'service-worker': 'script' }, 'POST'))).toBe(false)
  })
})

describe('UTLOGGET_SERVICE_WORKER', () => {
  /** Kjører skriptet i et lite, falskt service worker-miljø. */
  async function kjør() {
    const lyttere: Record<string, (h: any) => void> = {}
    const hendelser: string[] = []
    const cacher = new Set(['workbox-precache-v2-https://x/', 'annet'])
    const klient = { url: 'https://x/', navigate: vi.fn(() => hendelser.push('navigate')) }
    const self = {
      addEventListener: (navn: string, f: (h: any) => void) => (lyttere[navn] = f),
      skipWaiting: vi.fn(),
      clients: {
        claim: vi.fn(async () => void hendelser.push('claim')),
        matchAll: vi.fn(async () => [klient]),
      },
      registration: { unregister: vi.fn(async () => void hendelser.push('unregister')) },
    }
    const caches = {
      keys: async () => [...cacher],
      delete: async (navn: string) => cacher.delete(navn),
    }
    new Function('self', 'caches', UTLOGGET_SERVICE_WORKER)(self, caches)

    lyttere.install({})
    let venter: Promise<unknown> = Promise.resolve()
    lyttere.activate({ waitUntil: (p: Promise<unknown>) => (venter = p) })
    await venter
    return { self, cacher, klient, hendelser }
  }

  it('tar ned app-skallet og åpner sida på nytt fra serveren', async () => {
    const { self, cacher, klient, hendelser } = await kjør()
    expect(self.skipWaiting).toHaveBeenCalled()
    // Bare app-skallet: noe annet appen måtte ha lagret, får stå.
    expect([...cacher]).toEqual(['annet'])
    expect(klient.navigate).toHaveBeenCalledWith('https://x/')
    // Sidene må styres av denne før de kan sendes videre.
    expect(hendelser).toEqual(['claim', 'unregister', 'navigate'])
  })

  it('har ingen fetch-lytter, så alt går rett til serveren', async () => {
    const lyttere: string[] = []
    new Function('self', 'caches', UTLOGGET_SERVICE_WORKER)(
      { addEventListener: (navn: string) => lyttere.push(navn) },
      {},
    )
    expect(lyttere).not.toContain('fetch')
  })
})
