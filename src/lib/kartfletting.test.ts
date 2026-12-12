import { describe, expect, it } from 'vitest'
import {
  endringerFra,
  flett,
  forhåndsvalg,
  kilderForFletting,
  likeObjekter,
  medIKartet,
} from './kartfletting'
import { LINJEOBJEKT, PUNKTOBJEKT, endringslogg, type Kartendringer, type Kartobjekt } from './kartobjekt'
import type { MapRevision } from './revisions'

const obj = (nøkkel: number, sym: number, ...xy: number[]): Kartobjekt => {
  const punkter = []
  for (let i = 0; i < xy.length; i += 2) punkter.push({ x: xy[i]!, y: xy[i + 1]!, xf: 0, yf: 0 })
  return { nøkkel, sym, type: punkter.length === 1 ? PUNKTOBJEKT : LINJEOBJEKT, ang: 0, punkter }
}

const rev = (id: string, n: number, endringer?: Kartendringer): MapRevision => ({
  id,
  eventId: 'e',
  n,
  fileName: 'kart.ocd',
  at: '2026-12-01T10:00:00Z',
  kind: 'kart',
  byteLength: 0,
  endringer,
})

const stein = obj(0, 206000, 100, 100)
const sti = obj(1, 506000, 0, 0, 1000, 0)
const myr = obj(2, 310000, 500, 500)

/** Det gamle kartet, slik det var da endringene ble gjort. */
const gammelt = [stein, sti, myr]
const fraGammelt = (n: number) => gammelt.find((o) => o.nøkkel === n)

/** Karttegnerens nye kart: samme objekter i en annen rekkefølge, og et nytt. */
const nytt = [obj(7, 101000, 9, 9), { ...myr, nøkkel: 10 }, { ...sti, nøkkel: 11 }, { ...stein, nøkkel: 12 }]
const symboler = new Set([101000, 206000, 310000, 506000, 507000])

const flyttetSti = { ...sti, punkter: sti.punkter.map((p) => ({ ...p, y: p.y + 50 })) }
const nyStein = obj(-1, 206000, 300, 300)

const v2 = rev(
  'v2',
  2,
  endringslogg(
    { nye: [nyStein], endret: { 1: flyttetSti }, slettet: [0] },
    'v1',
    fraGammelt,
  ),
)

describe('likeObjekter', () => {
  it('ser bort fra nøkkelen og små avrundinger', () => {
    expect(likeObjekter(sti, { ...sti, nøkkel: 99 })).toBe(true)
    expect(likeObjekter(sti, obj(5, 506000, 1, 0, 1000, 2))).toBe(true)
    expect(likeObjekter(sti, obj(5, 506000, 0, 0, 1000, 10))).toBe(false)
    expect(likeObjekter(sti, obj(5, 507000, 0, 0, 1000, 0))).toBe(false)
  })
})

describe('flett', () => {
  const endringer = endringerFra([v2])

  it('finner objektene igjen på innholdet i det nye kartet', () => {
    const alle = new Set(endringer.map((e) => e.id))
    const f = flett(endringer, nytt, symboler, alle)
    expect([...f.status.values()].every((s) => s.kind === 'klar')).toBe(true)
    expect(f.lagtInn).toBe(3)
    expect(f.utkast.slettet).toEqual([12])
    expect(f.utkast.endret[11]).toEqual({ ...flyttetSti, nøkkel: 11 })
    expect(f.utkast.nye).toHaveLength(1)
    expect(likeObjekter(f.utkast.nye[0]!, nyStein)).toBe(true)
  })

  it('legger bare inn det som er valgt', () => {
    const slett = endringer.find((e) => e.art === 'slettet')!
    const f = flett(endringer, nytt, symboler, new Set([slett.id]))
    expect(f.lagtInn).toBe(1)
    expect(f.utkast.slettet).toEqual([12])
    expect(f.utkast.nye).toEqual([])
  })

  it('kjenner igjen det karttegneren alt har gjort', () => {
    const rettet = [{ ...flyttetSti, nøkkel: 11 }, { ...nyStein, nøkkel: 20 }, { ...myr, nøkkel: 10 }]
    const alle = new Set(endringer.map((e) => e.id))
    const f = flett(endringer, rettet, symboler, alle)
    expect([...f.status.values()].map((s) => s.kind)).toEqual(['finnes', 'finnes', 'finnes'])
    expect(f.lagtInn).toBe(0)
  })

  it('melder konflikt når karttegneren har endret samme objekt', () => {
    const annenSti = obj(11, 506000, 0, 0, 1000, -300)
    const endret = endringer.find((e) => e.art === 'endret')!
    const f = flett(endringer, [annenSti, stein], symboler, new Set([endret.id]))
    expect(f.status.get(endret.id)?.kind).toBe('konflikt')
    expect(f.lagtInn).toBe(0)
  })

  it('melder konflikt når symbolet mangler i det nye kartet', () => {
    const ny = endringer.find((e) => e.art === 'ny')!
    const f = flett(endringer, nytt, new Set([506000]), new Set([ny.id]))
    expect(f.status.get(ny.id)).toMatchObject({ kind: 'konflikt' })
  })

  it('følger et objekt gjennom flere versjoner', () => {
    // v3 bygger på v2 og flytter steinen som ble tegnet der.
    const iV2 = { ...nyStein, nøkkel: 40 }
    const flyttet = { ...iV2, punkter: [{ x: 350, y: 350, xf: 0, yf: 0 }] }
    const v3 = rev('v3', 3, endringslogg({ nye: [], endret: { 40: flyttet }, slettet: [] }, 'v2', () => iV2))
    const alle = endringerFra([v2, v3])
    const valgt = new Set(alle.map((e) => e.id))
    const f = flett(alle, nytt, symboler, valgt)
    expect(f.lagtInn).toBe(4)
    expect(f.utkast.nye).toHaveLength(1)
    expect(f.utkast.nye[0]!.punkter[0]).toMatchObject({ x: 350, y: 350 })

    // Uten steinen fra v2 har flyttingen i v3 ingenting å flytte.
    const nyIV2 = alle.find((e) => e.art === 'ny')!
    valgt.delete(nyIV2.id)
    const uten = flett(alle, nytt, symboler, valgt)
    expect(uten.status.get(alle.at(-1)!.id)?.kind).toBe('konflikt')
  })

  it('bygger videre på utkastet som alt finnes', () => {
    const start = { nye: [], endret: {}, slettet: [7] }
    const f = flett(endringer, nytt, symboler, forhåndsvalg(endringer, nytt, symboler), start)
    expect(f.utkast.slettet).toEqual([7, 12])
  })
})

describe('endringerFra', () => {
  it('tar samme endring fra to versjoner med bare én gang', () => {
    const kopi = rev('v5', 5, { ...v2.endringer!, basis: 'v4' })
    expect(endringerFra([v2, kopi])).toHaveLength(3)
  })
})

describe('kilderForFletting', () => {
  const v1 = rev('v1', 1)
  const v3 = rev('v3', 3)

  it('foreslår redigerte versjoner som ikke er med i kartet', () => {
    expect(kilderForFletting([v1, v2, v3], 'v3').map((r) => r.id)).toEqual(['v2'])
  })

  it('regner med versjonene kartet bygger på', () => {
    expect(medIKartet([v1, v2], 'v2')).toEqual(new Set(['v2', 'v1']))
    expect(kilderForFletting([v1, v2], 'v2')).toEqual([])
  })

  it('foreslår ikke det som alt er flettet inn', () => {
    const v4 = rev('v4', 4, { basis: 'v3', nye: [], endret: [], slettet: [], overførtFra: ['v2'] })
    expect(kilderForFletting([v1, v2, v3, v4], 'v4')).toEqual([])
  })
})
