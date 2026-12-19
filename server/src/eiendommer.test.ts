import { describe, expect, it } from 'vitest'
import { Eiendomshenter } from './eiendommer.ts'
import { FRILUFTSLIV, GML, SKYTEFELT } from '../../src/test/grunneiere.ts'

const KART: [number, number][] = [
  [10.485, 59.905],
  [10.55, 59.905],
  [10.55, 59.93],
  [10.485, 59.93],
]

describe('Eiendomshenter', () => {
  it('spør Kartverket om rektangelet rundt kartet, og holder svaret', async () => {
    const adresser: string[] = []
    const henter = new Eiendomshenter({
      fetch: (async (url: string) => {
        adresser.push(url)
        if (url.includes('miljodirektoratet')) return new Response(JSON.stringify(FRILUFTSLIV))
        if (url.includes('skyteogovingsfelt')) return new Response(SKYTEFELT)
        return new Response(GML)
      }) as typeof fetch,
    })
    const svar = await henter.hent(KART)
    expect(svar.eiendommer.map((e) => e.nøkkel)).toEqual(['3201-44/3/0/0'])
    expect(svar.avkortet).toBe(false)
    // Skytefeltet ligger utenfor kartet; friluftslivsområdet merker eiendommen.
    expect(svar.områder.map((o) => o.navn)).toEqual(['Haugenmarka'])
    expect(svar.eiendommer[0].offentlig).toEqual([{ slag: 'friluftsliv', navn: 'Haugenmarka' }])
    expect(svar.områdefeil).toEqual([])
    const q = new URL(adresser.find((a) => a.includes('teig'))!).searchParams
    expect(q.get('typeNames')).toBe('app:Teig')
    expect(q.get('bbox')).toBe('59.905,10.485,59.93,10.55,urn:ogc:def:crs:EPSG::4326')
    await henter.hent(KART)
    expect(adresser).toHaveLength(3)
  })

  it('gir eiendommene uten merker når et kartlag ikke svarer, og holder ikke svaret', async () => {
    let ganger = 0
    const henter = new Eiendomshenter({
      fetch: (async (url: string) => {
        ganger++
        if (url.includes('miljodirektoratet')) return new Response('nede', { status: 503 })
        if (url.includes('skyteogovingsfelt')) return new Response(SKYTEFELT)
        return new Response(GML)
      }) as typeof fetch,
    })
    const svar = await henter.hent(KART)
    expect(svar.områdefeil).toEqual(['Statlig sikra friluftslivsområder'])
    expect(svar.eiendommer[0].offentlig).toBeUndefined()
    await henter.hent(KART)
    expect(ganger).toBe(6)
  })

  it('feiler når Kartverket svarer med en feil', async () => {
    const henter = new Eiendomshenter({
      fetch: (async () => new Response('<ows:ExceptionReport/>')) as unknown as typeof fetch,
    })
    await expect(henter.hent(KART)).rejects.toThrow(/avviste/)
  })
})
