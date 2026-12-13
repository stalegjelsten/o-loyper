import { describe, expect, it } from 'vitest'
import { resultatsignatur, TID_HODE } from './brikketider.ts'
import { KLUBBNIVÅ, lagSponsorhenter } from './sponsorer.ts'
import { SIGNATUR_HODE } from './varsel.ts'

describe('sponsorene fra arrangørsystemet', () => {
  it('henter dem signert ved siden av pinget, hovedsponsorene først og uten dem uten logo', async () => {
    const kall: { url: string; hoder: Record<string, string> }[] = []
    const hent = lagSponsorhenter({
      arrangør: { varselUrl: 'http://k/api/loypelegging/varsel', hemmelighet: 'h' },
      nå: () => 42,
      fetch: (async (url: URL, init: RequestInit) => {
        kall.push({ url: String(url), hoder: init.headers as Record<string, string> })
        if (!String(url).endsWith('/ev-1')) return Response.json({ feil: 'Ikke koblet.' }, { status: 404 })
        return Response.json({
          sponsorer: [
            { id: 'a', navn: 'Bakeriet', klubb: 'Heimby OK', niva: 'andre', aktiv: true, avtale: null, utloper: null, logo: { mimetype: 'image/png', data: 'QUJD' } },
            { id: 'b', navn: 'Banken', niva: 'hoved', aktiv: true, avtale: '3 år', utloper: '2027-06-30', logo: { mimetype: 'image/webp', data: 'REVG' } },
            { id: 'c', navn: 'Uten logo', niva: 'hoved', aktiv: true, avtale: null, utloper: null, logo: null },
          ],
        })
      }) as unknown as typeof fetch,
    })!
    const svar = await hent('ev-1')
    expect(kall[0]!.url).toBe('http://k/api/loypelegging/sponsorer/ev-1')
    expect(kall[0]!.hoder[SIGNATUR_HODE]).toBe(resultatsignatur('h', 'ev-1', 42))
    expect(kall[0]!.hoder[TID_HODE]).toBe('42')
    expect(svar).toEqual({
      sponsorer: [
        { id: 'b', navn: 'Banken', klubb: null, hoved: true, aktiv: true, avtale: '3 år', utløper: '2027-06-30', mimetype: 'image/webp', data: 'REVG' },
        { id: 'a', navn: 'Bakeriet', klubb: 'Heimby OK', hoved: false, aktiv: true, avtale: null, utløper: null, mimetype: 'image/png', data: 'QUJD' },
      ],
    })
    expect(await hent('ev-2')).toEqual({ feil: 'Ikke koblet.' })
    expect(lagSponsorhenter({})).toBeUndefined()
  })

  it('henter alle klubbenes sponsorer uten løp, signert over den faste teksten', async () => {
    const kall: { url: string; hoder: Record<string, string> }[] = []
    const hent = lagSponsorhenter({
      arrangør: { varselUrl: 'http://k/api/loypelegging/ping', hemmelighet: 'h' },
      nå: () => 7,
      fetch: (async (url: URL, init: RequestInit) => {
        kall.push({ url: String(url), hoder: init.headers as Record<string, string> })
        return Response.json({ sponsorer: [] })
      }) as unknown as typeof fetch,
    })!
    expect(await hent(null)).toEqual({ sponsorer: [] })
    expect(kall[0]!.url).toBe('http://k/api/loypelegging/sponsorer')
    expect(kall[0]!.hoder[SIGNATUR_HODE]).toBe(resultatsignatur('h', KLUBBNIVÅ, 7))
  })
})
