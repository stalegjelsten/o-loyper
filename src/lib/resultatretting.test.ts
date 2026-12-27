import { describe, expect, it } from 'vitest'
import { type Løpsløype, type Løpsresultat, poengFor, resultatstatus, sammenlign, sluttid } from './klokkelop'
import { iLøype, lesResultatendring, lesTid, medRettelse, posterettelse } from './resultatretting'

const post = (kode: string, n: number, art: 's' | 'p' | 'm' = 'p') =>
  [kode, 58 + n / 1000, 8, art] as [string, number, number, 's' | 'p' | 'm']
const lang: Løpsløype = {
  id: 'L',
  navn: 'Lang',
  lengde: 3000,
  poster: [post('S', 0, 's'), post('31', 1), post('32', 2), post('33', 3), post('M', 4, 'm')],
}
const kort: Løpsløype = {
  id: 'K',
  navn: 'Kort',
  lengde: 2000,
  klasser: ['D21', 'H21'],
  poster: [post('S', 0, 's'), post('31', 1), post('33', 3), post('41', 5), post('M', 4, 'm')],
}
const r = (tider: (number | null)[], mer: Partial<Løpsresultat> = {}): Løpsresultat => ({
  id: 'kari',
  navn: 'Kari',
  løype: 'L',
  løypenavn: 'Lang',
  start: 1,
  tider,
  manuelle: [],
  ferdig: true,
  oppdatert: 0,
  ...mer,
})

describe('resultatet ført i en annen løype', () => {
  it('beholder tidene ved postene løypene har felles, med merkene', () => {
    const ut = iLøype(r([100, 200, 300, 400], { manuelle: [2], hjelp: [1, 2] }), lang, kort)
    expect(ut).toMatchObject({
      løype: 'K',
      løypenavn: 'Kort',
      tider: [100, 300, null, 400],
      manuelle: [1],
      hjelp: [1],
      valgtLøype: 'Lang',
    })
    expect(ut.klasse).toBeUndefined()
  })

  it('fører ikke en post i omvendt rekkefølge, bortsett fra i en poengløype', () => {
    const snudd: Løpsløype = { ...lang, id: 'N', poster: [lang.poster[0], lang.poster[2], lang.poster[1], lang.poster[4]] }
    expect(iLøype(r([100, 200, 300, 400]), lang, snudd).tider).toEqual([200, null, 400])
    const poeng = { ...snudd, poeng: { verdier: [1, 1, 0], makstid: 600, trekk: 1, grense: null } }
    expect(iLøype(r([100, 200, 300, 400]), lang, poeng).tider).toEqual([200, 100, 400])
  })
})

describe('postene verten har rettet', () => {
  const mangler = r([100, null, 300, 400], { fraSpor: [2] })

  it('lagrer bare det som er annerledes', () => {
    expect(posterettelse(mangler, [100, null, 300, 400], [])).toBeUndefined()
    expect(posterettelse(mangler, [100, 190, 310, 400], [])).toEqual({ løype: 'L', tider: [[1, 190], [2, 310]], godkjent: [] })
    // Målet kan ikke godkjennes uten tid, og en post med tid trenger det ikke.
    expect(posterettelse(mangler, [100, null, 300, null], [1, 2, 3])).toEqual({ løype: 'L', tider: [[3, null]], godkjent: [1] })
  })

  it('gir plass når posten er godkjent uten tid, men ingen strekktid der', () => {
    const ut = medRettelse(mangler, { poster: { løype: 'L', tider: [], godkjent: [1] } })
    expect(resultatstatus(mangler)).toBe('mangler')
    expect(resultatstatus(ut)).toBe('ok')
    expect(sluttid(ut)).toBe(400)
    expect(sammenlign([ut])[0].strekk.map((s) => s.tid)).toEqual([100, null, null, 100])
    expect(ut).toMatchObject({ godkjent: [1], rettelse: true, fraSpor: [2] })
  })

  it('merker tidene verten har satt, og tar løperen i mål med en tid der', () => {
    const ute = r([100, 200, 300, null], { ferdig: false, manuelle: [1] })
    const ut = medRettelse(ute, { poster: { løype: 'L', tider: [[1, 210], [3, 420]], godkjent: [] } })
    expect(ut).toMatchObject({ tider: [100, 210, 300, 420], rettet: [1, 3], manuelle: [], ferdig: true })
    expect(resultatstatus(ut)).toBe('ok')
  })

  it('gjelder bare i løypa de ble satt i', () => {
    const ut = medRettelse(mangler, { klasse: 'H21', poster: { løype: 'K', tider: [[1, 5]], godkjent: [] } })
    expect(ut.tider).toEqual(mangler.tider)
    expect(ut.klasse).toBe('H21')
    expect(medRettelse({ ...mangler, klasse: 'H21' }, { klasse: null }).klasse).toBeUndefined()
  })

  it('gir poengene for en post godkjent i en poengløype', () => {
    const poeng = { poster: lang.poster, poeng: { verdier: [1, 2, 4, 0], makstid: 600, trekk: 1, grense: null } }
    expect(poengFor(mangler, poeng).sum).toBe(5)
    expect(poengFor({ ...mangler, godkjent: [1] }, poeng)).toMatchObject({ sum: 7, antall: 3, tid: 400 })
  })
})

describe('det dialogen sender', () => {
  it('leser gyldige endringer og avviser resten', () => {
    expect(lesResultatendring({ navn: ' Kari  Nordmann ', klasse: null, tider: [1.4, null], godkjent: [1] })).toEqual({
      navn: 'Kari Nordmann',
      klasse: null,
      tider: [1, null],
      godkjent: [1],
    })
    for (const rå of [null, {}, { navn: ' ' }, { tider: ['1:00'] }, { tider: [-1] }, { godkjent: ['1'] }, { løype: 3 }]) {
      expect(lesResultatendring(rå)).toBeNull()
    }
  })

  it('leser tiden slik den skrives', () => {
    expect(['12:34', '1:02:03', '75:00', '12.34', ' ', '12', '1:75', '1:99:00'].map(lesTid)).toEqual([
      754, 3723, 4500, 754, null, undefined, undefined, undefined,
    ])
  })
})
