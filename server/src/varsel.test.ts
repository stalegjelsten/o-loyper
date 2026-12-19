// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  GJENOPPRETTET_HENDELSE,
  lagArrangementsvarsler,
  lagStatusvarsler,
  lagVarsler,
  normaliserVarselUrl,
  signer,
  SIGNATUR_HODE,
  SLETTET_HENDELSE,
} from './varsel.ts'

const VARSEL = {
  eventId: '11111111-1111-4111-8111-111111111111',
  revisjonId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  versjon: 3,
}
const nå = () => new Date('2026-07-20T10:00:00.000Z')

/** En mottaker som husker det den fikk, og svarer med statusen den får oppgitt. */
function mottaker(status = 200) {
  const kall: { url: string; init: RequestInit }[] = []
  const falsk = (async (url: string, init: RequestInit) => {
    kall.push({ url, init })
    return new Response(null, { status })
  }) as unknown as typeof fetch
  return { kall, falsk }
}

afterEach(() => vi.restoreAllMocks())

describe('ping om ny løypeversjon', () => {
  it('sender arrangementet og versjonen, men hverken løyper eller nøkkel', async () => {
    const { kall, falsk } = mottaker()
    await lagVarsler({ url: 'https://arrangor.example/ping', fetch: falsk, nå })(VARSEL)

    expect(kall).toHaveLength(1)
    expect(kall[0].url).toBe('https://arrangor.example/ping')
    expect(kall[0].init.method).toBe('POST')
    expect(JSON.parse(kall[0].init.body as string)).toEqual({
      hendelse: 'ny-loypeversjon',
      ...VARSEL,
      tidspunkt: '2026-07-20T10:00:00.000Z',
    })
  })

  it('signerer kroppen slik den ble sendt, når hemmeligheten er satt', async () => {
    const { kall, falsk } = mottaker()
    await lagVarsler({
      url: 'https://arrangor.example/ping',
      hemmelighet: 'delt',
      fetch: falsk,
      nå,
    })(VARSEL)

    const hoder = kall[0].init.headers as Record<string, string>
    expect(hoder[SIGNATUR_HODE]).toBe(signer(kall[0].init.body as string, 'delt'))
    expect(hoder[SIGNATUR_HODE]).toMatch(/^sha256=[0-9a-f]{64}$/)
  })

  it('sender usignert uten hemmelighet', async () => {
    const { kall, falsk } = mottaker()
    await lagVarsler({ url: 'https://arrangor.example/ping', fetch: falsk, nå })(VARSEL)
    expect(kall[0].init.headers).not.toHaveProperty(SIGNATUR_HODE)
  })

  it('kaster ikke når mottakeren er nede eller svarer med feil', async () => {
    const logg = vi.spyOn(console, 'error').mockImplementation(() => {})
    const nede = (async () => {
      throw new Error('ECONNREFUSED')
    }) as unknown as typeof fetch

    await expect(
      lagVarsler({ url: 'https://arrangor.example/ping', fetch: nede, nå })(VARSEL),
    ).resolves.toBeUndefined()
    await expect(
      lagVarsler({ url: 'https://arrangor.example/ping', fetch: mottaker(500).falsk, nå })(
        VARSEL,
      ),
    ).resolves.toBeUndefined()
    expect(logg).toHaveBeenCalledTimes(2)
  })
})

describe('ping om et slettet arrangement', () => {
  it('sier fra om slettingen og gjenopprettingen, signert og bare med id-en', async () => {
    const { kall, falsk } = mottaker()
    const varsle = lagArrangementsvarsler({
      url: 'https://arrangor.example/ping',
      hemmelighet: 'hemmelig',
      fetch: falsk,
      nå,
    })
    await varsle('slettet', VARSEL.eventId)
    await varsle('gjenopprettet', VARSEL.eventId)

    const kropper = kall.map((k) => JSON.parse(k.init.body as string))
    expect(kropper.map((k) => [k.hendelse, k.eventId])).toEqual([
      [SLETTET_HENDELSE, VARSEL.eventId],
      [GJENOPPRETTET_HENDELSE, VARSEL.eventId],
    ])
    expect(Object.keys(kropper[0]).sort()).toEqual(['eventId', 'hendelse', 'tidspunkt'])
    const hoder = kall[0].init.headers as Record<string, string>
    expect(hoder[SIGNATUR_HODE]).toBe(signer(kall[0].init.body as string, 'hemmelig'))
  })
})

describe('ping om poststatus', () => {
  const ANNET = '22222222-2222-4222-8222-222222222222'

  afterEach(() => vi.useRealTimers())

  it('samler alt som føres innenfor ventetiden i ett ping per arrangement', async () => {
    vi.useFakeTimers()
    const { kall, falsk } = mottaker()
    const varsle = lagStatusvarsler({
      url: 'https://arrangor.example/ping',
      hemmelighet: 'delt',
      fetch: falsk,
      nå,
      ventMs: 5_000,
    })

    varsle(VARSEL.eventId)
    varsle(VARSEL.eventId)
    varsle(ANNET)
    await vi.advanceTimersByTimeAsync(4_999)
    expect(kall).toHaveLength(0)

    varsle(VARSEL.eventId)
    await vi.advanceTimersByTimeAsync(1)
    expect(kall).toHaveLength(2)
    expect(JSON.parse(kall[0].init.body as string)).toEqual({
      hendelse: 'poststatus',
      eventId: VARSEL.eventId,
      tidspunkt: '2026-07-20T10:00:00.000Z',
    })
    expect(JSON.parse(kall[1].init.body as string).eventId).toBe(ANNET)
    const hoder = kall[0].init.headers as Record<string, string>
    expect(hoder['x-loypelegging-hendelse']).toBe('poststatus')
    expect(hoder[SIGNATUR_HODE]).toBe(signer(kall[0].init.body as string, 'delt'))
  })

  it('pinger på nytt for det som føres etter at pinget er sendt', async () => {
    vi.useFakeTimers()
    const { kall, falsk } = mottaker()
    const varsle = lagStatusvarsler({ url: 'https://arrangor.example/ping', fetch: falsk, nå, ventMs: 5_000 })

    varsle(VARSEL.eventId)
    await vi.advanceTimersByTimeAsync(5_000)
    varsle(VARSEL.eventId)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(kall).toHaveLength(2)
  })
})

describe('adressen pinget sendes til', () => {
  it('beholder stien, som er der mottakeren lytter', () => {
    expect(normaliserVarselUrl(' https://arrangor.example/api/ping ')).toBe(
      'https://arrangor.example/api/ping',
    )
  })

  it('forkaster det som ikke er en http-adresse', () => {
    expect(normaliserVarselUrl('')).toBeUndefined()
    expect(normaliserVarselUrl('arrangor.example/ping')).toBeUndefined()
    expect(normaliserVarselUrl('ftp://arrangor.example/ping')).toBeUndefined()
  })
})
