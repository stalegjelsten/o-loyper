import { afterEach, describe, expect, it, vi } from 'vitest'
import { hentMinTilgang, hentStandardServer, sammeOpprinnelse } from './server'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Svarer som serveren gjør, med JSON og 200. */
function svar(kropp: unknown, status = 200): Response {
  return new Response(JSON.stringify(kropp), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('hentStandardServer', () => {
  it('bruker adressen serveren oppgir', async () => {
    const hent = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      svar({ serverUrl: 'https://loyper.klubb.no' }),
    )

    expect(await hentStandardServer()).toEqual({
      url: 'https://loyper.klubb.no',
    })
    // Spørres på egen opprinnelse: det er den eneste adressen vi kjenner før
    // serveren har fortalt hvor den bor.
    expect(hent.mock.calls[0]?.[0]).toBe(`${location.origin}/api/konfig`)
  })

  it('kutter skråstrek på slutten', async () => {
    // Ellers ble adressen `https://…//api/helse`, som noen proxyer avviser.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      svar({ serverUrl: 'https://loyper.klubb.no/' }),
    )
    expect(await hentStandardServer()).toEqual({
      url: 'https://loyper.klubb.no',
    })
  })

  it('gir null når serveren ikke oppgir noen adresse', async () => {
    // Da faller appen tilbake på `sammeOpprinnelse`, som før.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(svar({ serverUrl: null }))
    expect(await hentStandardServer()).toBeNull()
  })

  it('gir null uten dekning', async () => {
    // Appen skal starte i skogen like godt som hjemme.
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    expect(await hentStandardServer()).toBeNull()
  })

  it('gir null når en statisk vert svarer med app-skallet sitt', async () => {
    // Den vanlige fellen: 200 og HTML på en adresse som ikke finnes. Den skal
    // ikke bli en adresse appen prøver å bruke.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<!doctype html><title>O-løyper</title>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    )
    expect(await hentStandardServer()).toBeNull()
  })
})

describe('sammeOpprinnelse', () => {
  it('er adressen appen ble hentet fra', () => {
    expect(sammeOpprinnelse()).toEqual({ url: location.origin })
  })
})

describe('tidsavbrudd i serverkall', () => {
  it('avbryter hengende fetch-kall etter tidsfristen', async () => {
    vi.useFakeTimers()
    try {
      vi.spyOn(globalThis, 'fetch').mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
          }),
      )
      const kallPromise = hentMinTilgang({ url: 'https://loyper.klubb.no' }, 'ABCD-1234')
      const resultat = expect(kallPromise).rejects.toThrow(/Fikk ikke kontakt med serveren/)
      await vi.advanceTimersByTimeAsync(31_000)
      await resultat
    } finally {
      vi.useRealTimers()
    }
  })
})
