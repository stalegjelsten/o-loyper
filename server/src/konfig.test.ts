import { describe, expect, it } from 'vitest'
import { LEVETID_DAGER } from '../../src/lib/lopsspor.ts'
import { EVENTOR_URL } from './eventor.ts'
import { Konfigfeil, lesKonfig } from './konfig.ts'

describe('lesKonfig', () => {
  it('gir standardene med bare et passord', () => {
    const { konfig, advarsler } = lesKonfig({ APP_PASSORD: 'hemmelig' })
    expect(advarsler).toEqual([])
    expect(konfig).toMatchObject({
      port: 8080,
      dataDir: './data',
      klubbprofil: './data/klubbprofil',
      klientDir: './dist',
      serverUrl: undefined,
      måter: ['passord'],
      appPassord: 'hemmelig',
      varsel: undefined,
      eventorInnlogging: undefined,
      eventorApi: undefined,
      instansnavn: undefined,
      sporLevetidDager: LEVETID_DAGER,
      arrangørsystem: false,
      personvernAnsvarlig: undefined,
      personvernKontakt: undefined,
      mcp: false,
    })
  })

  it('MCP trenger en måte som gir brukere, og SERVER_URL', () => {
    expect(() => lesKonfig({ APP_PASSORD: 'x', MCP: 'på' })).toThrow(/gir brukere/)
    expect(() => lesKonfig({ INNLOGGING: 'lokal', MCP: 'på' })).toThrow(/SERVER_URL/)
    expect(() => lesKonfig({ INNLOGGING: 'lokal', MCP: 'kanskje' })).toThrow(Konfigfeil)
    const { konfig } = lesKonfig({ INNLOGGING: 'lokal', MCP: 'på', SERVER_URL: 'https://loyper.example.no' })
    expect(konfig.mcp).toBe(true)
  })

  it('stanser uten passord når innloggingen er passord', () => {
    expect(() => lesKonfig({})).toThrow(Konfigfeil)
    expect(() => lesKonfig({ APP_PASSORD: '   ' })).toThrow(/APP_PASSORD/)
  })

  it('trenger ikke passord med lokale brukere', () => {
    expect(lesKonfig({ INNLOGGING: 'lokal' }).konfig.måter).toEqual(['lokal'])
  })

  it('stanser med en innloggingsmåte den ikke kjenner', () => {
    expect(() => lesKonfig({ INNLOGGING: 'facebook' })).toThrow(Konfigfeil)
  })

  it('stanser med en for kort tjenestenøkkel', () => {
    expect(() => lesKonfig({ APP_PASSORD: 'x', TJENESTE_NOKKEL: 'kort' })).toThrow(/24 tegn/)
  })

  it('passkey trenger en måte som gir brukere, og SERVER_URL', () => {
    expect(() => lesKonfig({ INNLOGGING: 'passord,passkey', APP_PASSORD: 'x' })).toThrow(/gir brukere/)
    expect(() => lesKonfig({ INNLOGGING: 'lokal,passkey' })).toThrow(/SERVER_URL/)
    const { konfig } = lesKonfig({ INNLOGGING: 'lokal,passkey', SERVER_URL: 'https://loyper.example.no/' })
    expect(konfig.serverUrl).toBe('https://loyper.example.no')
  })

  it('eventor som innlogging trenger nøkkel og klubb', () => {
    expect(() => lesKonfig({ INNLOGGING: 'eventor' })).toThrow(/EVENTOR_API_KEY/)
    const { konfig } = lesKonfig({
      INNLOGGING: 'eventor',
      EVENTOR_API_KEY: 'nøkkel',
      EVENTOR_ORGANISATION_ID: '42',
    })
    expect(konfig.eventorInnlogging).toMatchObject({ nøkkel: 'nøkkel', organisasjonId: '42', url: EVENTOR_URL })
    expect(konfig.eventorApi).toEqual({ nøkkel: 'nøkkel', url: EVENTOR_URL })
  })

  it('tar en annen Eventor-adresse uten skråstrek på slutten', () => {
    const { konfig } = lesKonfig({ APP_PASSORD: 'x', EVENTOR_API_KEY: 'n', EVENTOR_URL: 'https://eventor.orientering.se/' })
    expect(konfig.eventorApi).toEqual({ nøkkel: 'n', url: 'https://eventor.orientering.se' })
  })

  it('advarer om adresser som ikke er adresser, uten å stanse', () => {
    const { konfig, advarsler } = lesKonfig({
      APP_PASSORD: 'x',
      SERVER_URL: 'loyper.example.no',
      VARSEL_URL: 'ftp://x',
    })
    expect(konfig.serverUrl).toBeUndefined()
    expect(konfig.varsel).toBeUndefined()
    expect(advarsler).toHaveLength(2)
  })

  it('tar med hemmeligheten til varselet', () => {
    const { konfig } = lesKonfig({ APP_PASSORD: 'x', VARSEL_URL: 'https://arrangor.example/api/ping', VARSEL_HEMMELIGHET: 's' })
    expect(konfig.varsel).toEqual({ url: 'https://arrangor.example/api/ping', hemmelighet: 's' })
  })

  it('leser levetiden til sporene, og advarer om en rar verdi', () => {
    expect(lesKonfig({ APP_PASSORD: 'x', SPOR_LEVETID_DAGER: '30.7' }).konfig.sporLevetidDager).toBe(30)
    const { konfig, advarsler } = lesKonfig({ APP_PASSORD: 'x', SPOR_LEVETID_DAGER: '0' })
    expect(konfig.sporLevetidDager).toBe(LEVETID_DAGER)
    expect(advarsler).toHaveLength(1)
  })

  it('Arrangørsystemet er av til den slås på', () => {
    expect(lesKonfig({ APP_PASSORD: 'x', ARRANGORSYSTEM: 'på' }).konfig.arrangørsystem).toBe(true)
    expect(lesKonfig({ APP_PASSORD: 'x', ARRANGORSYSTEM: 'Ja' }).konfig.arrangørsystem).toBe(true)
    expect(lesKonfig({ APP_PASSORD: 'x', ARRANGORSYSTEM: 'av' }).konfig.arrangørsystem).toBe(false)
    expect(() => lesKonfig({ APP_PASSORD: 'x', ARRANGORSYSTEM: 'kanskje' })).toThrow(/ARRANGORSYSTEM/)
  })

  it('advarer når varslene til arrangørsystemet er satt opp, men koblingen er av', () => {
    const miljø = { APP_PASSORD: 'x', VARSEL_URL: 'https://arrangor.example/ping', VARSEL_HEMMELIGHET: 's' }
    expect(lesKonfig(miljø).advarsler.join()).toMatch(/ARRANGORSYSTEM er av/)
    expect(lesKonfig({ ...miljø, ARRANGORSYSTEM: 'på' }).advarsler).toEqual([])
  })

  it('stanser med en port som ikke er en port', () => {
    expect(() => lesKonfig({ APP_PASSORD: 'x', PORT: 'åtti' })).toThrow(/PORT/)
    expect(lesKonfig({ APP_PASSORD: 'x', PORT: '3000' }).konfig.port).toBe(3000)
  })

  it('leser og validerer ANTALL_PROXIER', () => {
    expect(lesKonfig({ APP_PASSORD: 'x' }).konfig.antallProxier).toBe(1)
    expect(lesKonfig({ APP_PASSORD: 'x', ANTALL_PROXIER: '0' }).konfig.antallProxier).toBe(0)
    expect(lesKonfig({ APP_PASSORD: 'x', ANTALL_PROXIER: '2' }).konfig.antallProxier).toBe(2)
    expect(() => lesKonfig({ APP_PASSORD: 'x', ANTALL_PROXIER: '-1' })).toThrow(/ANTALL_PROXIER/)
    expect(() => lesKonfig({ APP_PASSORD: 'x', ANTALL_PROXIER: 'mange' })).toThrow(/ANTALL_PROXIER/)
  })
})
