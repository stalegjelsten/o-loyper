import { describe, expect, it } from 'vitest'
import { byggerPå, likeObjekter } from './kartfletting'
import {
  FLATEOBJEKT,
  LINJEOBJEKT,
  PUNKTOBJEKT,
  TOMT_UTKAST,
  flyttet,
  harInnhold,
  medEndret,
  medNytt,
  utenObjekt,
  type Kartobjekt,
  type Kartutkast,
} from './kartobjekt'
import type { MapRevision } from './revisions'
import { flyttUtkast, kanBrukeMin, medKonfliktvalg } from './utkastflytting'

const obj = (nøkkel: number, sym: number, ...xy: number[]): Kartobjekt => {
  const punkter = []
  for (let i = 0; i < xy.length; i += 2) punkter.push({ x: xy[i]!, y: xy[i + 1]!, xf: 0, yf: 0 })
  return { nøkkel, sym, type: punkter.length === 1 ? PUNKTOBJEKT : LINJEOBJEKT, ang: 0, punkter }
}

const stein = obj(0, 206000, 100, 100)
const sti = obj(1, 506000, 0, 0, 1000, 0)
const myr = obj(2, 310000, 5000, 5000)
const kolle = obj(3, 112000, 9000, 9000)
const gammelt = [stein, sti, myr, kolle]
const symboler = new Set([112000, 206000, 310000, 506000])
const nyStein = { sym: 206000, type: PUNKTOBJEKT, ang: 0, punkter: [{ x: 300, y: 300, xf: 0, yf: 0 }] }

/** Kari laget kartversjonen av det samme kartet i appen: nøklene står. */
const flytt = (utkast: Kartutkast, nytt: Kartobjekt[], valg: Partial<Parameters<typeof flyttUtkast>[1]> = {}) =>
  flyttUtkast(utkast, { gammelt, nytt, symboler, sammeRekke: true, ...valg })

describe('flyttUtkast til en versjon laget i appen av den samme', () => {
  it('tar med det ingen andre har rørt', () => {
    let u = medEndret(TOMT_UTKAST, flyttet(sti, 0, 50))
    u = utenObjekt(u, stein.nøkkel)
    u = medNytt(u, nyStein).utkast
    const f = flytt(u, [stein, sti, flyttet(myr, 40, 0), kolle, obj(4, 206000, 7000, 7000)])
    expect(f).toMatchObject({ medfulgt: 3, finnes: 0 })
    expect(f.utkast.slettet).toEqual([0])
    expect(f.utkast.endret[1]).toEqual(flyttet(sti, 0, 50))
    expect(f.utkast.nye).toHaveLength(1)
    expect(f.utkast.konflikter).toBeUndefined()
  })

  it('gjør det begge har endret til en konflikt, med begge utgavene', () => {
    const f = flytt(medEndret(TOMT_UTKAST, flyttet(sti, 0, 50)), [stein, flyttet(sti, 30, 0), myr, kolle])
    expect(f.medfulgt).toBe(0)
    expect(f.utkast.endret).toEqual({})
    expect(f.utkast.konflikter).toMatchObject([
      { art: 'endret', grunn: 'endret', før: sti, min: flyttet(sti, 0, 50), deres: flyttet(sti, 30, 0) },
    ])
    expect(harInnhold(f.utkast)).toBe(true)
  })

  it('sier fra når den andre slettet det brukeren endret, og omvendt', () => {
    const endret = flytt(medEndret(TOMT_UTKAST, flyttet(sti, 0, 50)), [stein, myr, kolle])
    expect(endret.utkast.konflikter).toMatchObject([{ art: 'endret', grunn: 'slettet' }])
    expect(endret.utkast.konflikter![0]!.deres).toBeUndefined()

    const slettet = flytt(utenObjekt(TOMT_UTKAST, 1), [stein, flyttet(sti, 30, 0), myr, kolle])
    expect(slettet.utkast.slettet).toEqual([])
    expect(slettet.utkast.konflikter).toMatchObject([{ art: 'slettet', grunn: 'endret' }])
  })

  it('slipper det som alt står slik', () => {
    let u = medEndret(TOMT_UTKAST, flyttet(sti, 0, 50))
    u = utenObjekt(u, 0)
    u = medNytt(u, nyStein).utkast
    const f = flytt(u, [flyttet(sti, 0, 50), myr, kolle, { ...nyStein, nøkkel: 4 }])
    expect(f).toMatchObject({ medfulgt: 0, finnes: 3 })
    expect(harInnhold(f.utkast)).toBe(false)
  })
})

describe('flyttUtkast til en ny fil fra karttegneren', () => {
  /** De samme objektene på andre plasser, og et nytt på plassen til stien. */
  const nytt = [obj(1, 101000, 40000, 40000), { ...myr, nøkkel: 10 }, { ...sti, nøkkel: 11 }, { ...stein, nøkkel: 12 }]

  it('finner objektene på innholdet, ikke plassen', () => {
    let u = medEndret(TOMT_UTKAST, flyttet(sti, 0, 50))
    u = utenObjekt(u, stein.nøkkel)
    const f = flytt(u, nytt, { sammeRekke: false })
    expect(Object.keys(f.utkast.endret)).toEqual(['11'])
    expect(f.utkast.slettet).toEqual([12])
    expect(f.utkast.konflikter).toBeUndefined()
  })

  it('kjenner igjen et objekt karttegneren har endret', () => {
    const f = flytt(
      medEndret(TOMT_UTKAST, flyttet(sti, 0, 50)),
      nytt.map((o) => (o.nøkkel === 11 ? flyttet(o, 30, 0) : o)),
      { sammeRekke: false },
    )
    expect(f.utkast.konflikter).toMatchObject([{ grunn: 'endret', deres: { nøkkel: 11 } }])
  })

  it('skiller to like objekter fra hverandre', () => {
    const like = [obj(0, 206000, 10, 10), obj(1, 206000, 10, 10)]
    let u = utenObjekt(TOMT_UTKAST, 0)
    u = utenObjekt(u, 1)
    const f = flyttUtkast(u, {
      gammelt: like,
      nytt: [obj(7, 206000, 10, 10), obj(8, 206000, 10, 10)],
      symboler,
      sammeRekke: false,
    })
    expect([...f.utkast.slettet].sort()).toEqual([7, 8])
  })

  it('sier fra om et symbol som mangler', () => {
    const f = flytt(medNytt(TOMT_UTKAST, { ...nyStein, sym: 999000 }).utkast, nytt, { sammeRekke: false })
    expect(f.utkast.nye).toEqual([])
    expect(f.utkast.konflikter).toMatchObject([{ art: 'ny', grunn: 'symbol' }])
    expect(kanBrukeMin(f.utkast.konflikter![0]!)).toBe(false)
  })
})

describe('utkast som alt ligger på den nye versjonen', () => {
  it('legger det flyttede oppå, og sier fra når de er uenige', () => {
    let start = medNytt(TOMT_UTKAST, nyStein).utkast
    start = medEndret(start, flyttet(sti, 9, 9))
    let u = medNytt(TOMT_UTKAST, { ...nyStein, punkter: [{ x: 800, y: 800, xf: 0, yf: 0 }] }).utkast
    u = medEndret(u, flyttet(sti, 0, 50))
    const f = flytt(u, gammelt, { start })
    expect(f.utkast.nye.map((o) => o.nøkkel)).toEqual([start.nye[0]!.nøkkel, u.nye[0]!.nøkkel])
    expect(f.utkast.endret[1]).toEqual(flyttet(sti, 9, 9))
    expect(f.utkast.konflikter).toMatchObject([{ grunn: 'egen' }])
  })

  it('gir det samme når utkastet flyttes to ganger', () => {
    let u = medNytt(TOMT_UTKAST, nyStein).utkast
    u = medEndret(u, flyttet(sti, 0, 50))
    const én = flytt(u, gammelt).utkast
    const to = flytt(u, gammelt, { start: én })
    expect(to.finnes).toBe(2)
    expect(to.utkast).toEqual(én)
  })
})

describe('kartrettinger og konflikter', () => {
  const u: Kartutkast = {
    ...medEndret(medEndret(TOMT_UTKAST, flyttet(sti, 0, 50)), flyttet(myr, 5, 5)),
    rettinger: [{ id: 'r1', kommentar: 'Stien går lenger nord', nøkler: [1, 2] }],
  }
  const nytt = [{ ...stein, nøkkel: 20 }, { ...flyttet(sti, 30, 0), nøkkel: 21 }, { ...myr, nøkkel: 22 }]
  const f = flytt(u, nytt, { sammeRekke: false })

  it('flytter kommentaren med objektene som fulgte med', () => {
    expect(f.utkast.rettinger).toEqual([{ id: 'r1', kommentar: 'Stien går lenger nord', nøkler: [22] }])
    expect(f.utkast.konflikter).toMatchObject([{ retting: 'r1' }])
  })

  it('legger brukerens utgave på den andres når den velges', () => {
    const valgt = medKonfliktvalg(f.utkast, f.utkast.konflikter![0]!.id, 'min')
    expect(valgt.konflikter).toBeUndefined()
    expect(likeObjekter(valgt.endret[21]!, flyttet(sti, 0, 50))).toBe(true)
    expect(valgt.rettinger![0]!.nøkler).toEqual([22, 21])
  })

  it('lar den andres stå ellers', () => {
    const valgt = medKonfliktvalg(f.utkast, f.utkast.konflikter![0]!.id, 'deres')
    expect(valgt.konflikter).toBeUndefined()
    expect(valgt.endret[21]).toBeUndefined()
  })

  it('tegner et objekt som er slettet i den nye versjonen, på nytt', () => {
    const borte = flytt(medEndret(TOMT_UTKAST, flyttet(sti, 0, 50)), [stein])
    const valgt = medKonfliktvalg(borte.utkast, borte.utkast.konflikter![0]!.id, 'min')
    expect(valgt.nye).toHaveLength(1)
    expect(likeObjekter(valgt.nye[0]!, flyttet(sti, 0, 50))).toBe(true)
  })

  it('tar med en konflikt som ikke er avgjort, til neste versjon', () => {
    const videre = flyttUtkast(f.utkast, {
      gammelt: nytt,
      nytt: nytt.map((o) => (o.nøkkel === 21 ? flyttet(o, 7, 7) : o)),
      symboler,
      sammeRekke: true,
    })
    expect(videre.utkast.konflikter).toMatchObject([
      { id: f.utkast.konflikter![0]!.id, min: flyttet(sti, 0, 50), deres: { nøkkel: 21 } },
    ])
    expect(videre.utkast.konflikter![0]!.deres).toEqual(flyttet(nytt[1]!, 7, 7))
  })

  it('kan ikke tegne en tekst på nytt, siden ordene ikke er med', () => {
    expect(kanBrukeMin({ id: 'k', art: 'endret', grunn: 'slettet', min: { ...sti, type: 4 } })).toBe(false)
    expect(kanBrukeMin({ id: 'k', art: 'endret', grunn: 'slettet', min: { ...sti, type: FLATEOBJEKT } })).toBe(true)
    // Er plassen i fila kjent, står ordene der fortsatt.
    expect(kanBrukeMin({ id: 'k', art: 'endret', grunn: 'slettet', min: { ...sti, type: 4 }, nøkkel: 1 })).toBe(true)
  })
})

describe('byggerPå', () => {
  const rev = (id: string, basis?: string) =>
    ({ id, kind: 'kart', ...(basis ? { endringer: { basis, nye: [], endret: [], slettet: [] } } : {}) }) as unknown as MapRevision
  const alle = [rev('v1'), rev('v2', 'v1'), rev('v3', 'v2'), rev('v4'), rev('v2b', 'v1')]

  it('følger kartversjonene laget i appen bakover', () => {
    expect(byggerPå(alle, 'v3', 'v1')).toBe(true)
    expect(byggerPå(alle, 'v4', 'v1')).toBe(false)
    expect(byggerPå(alle, 'v2b', 'v2')).toBe(false)
  })
})
