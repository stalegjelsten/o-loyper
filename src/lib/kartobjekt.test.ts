import { describe, expect, it } from 'vitest'
import {
  FLATEOBJEKT,
  LINJEOBJEKT,
  PUNKTOBJEKT,
  TOMT_UTKAST,
  angret,
  antallEndringer,
  avstandTil,
  endringslogg,
  gjeldende,
  gjort,
  gjortOm,
  erstattet,
  hullMed,
  medHull,
  medVinkel,
  objekterI,
  utenHull,
  vinkelI,
  klippFlate,
  klippLinje,
  kontrollarmer,
  låstVinkel,
  nærmesteSted,
  punktVed,
  punkthåndtak,
  rettvinkletPunkt,
  slåttSammen,
  snappPunkt,
  snudd,
  medBuer,
  medEndret,
  medFlyttetPunkt,
  medNytt,
  medNyttPunkt,
  nyHistorikk,
  objekterVed,
  polylinjer,
  utenObjekt,
  utenPunkt,
  type Kartobjekt,
  type Kartpunkt,
} from './kartobjekt'

const p = (x: number, y: number, xf = 0, yf = 0): Kartpunkt => ({ x, y, xf, yf })
const stein: Kartobjekt = { nøkkel: 0, sym: 204000, type: PUNKTOBJEKT, ang: 0, punkter: [p(100, 100)] }
const sti: Kartobjekt = {
  nøkkel: 1,
  sym: 506000,
  type: LINJEOBJEKT,
  ang: 0,
  punkter: [p(0, 0), p(1000, 0), p(1000, 1000)],
}
const myr: Kartobjekt = {
  nøkkel: 2,
  sym: 308000,
  type: FLATEOBJEKT,
  ang: 0,
  punkter: [p(0, 0), p(1000, 0), p(1000, 1000), p(0, 1000)],
}
const fila = new Map([stein, sti, myr].map((o) => [o.nøkkel, o]))
const fraFila = (n: number) => fila.get(n)

describe('kartutkastet', () => {
  it('holder nye, endrede og slettede objekter fra hverandre', () => {
    let u = utenObjekt(TOMT_UTKAST, 0)
    u = medEndret(u, { ...sti, sym: 505000 })
    const ny = medNytt(u, { sym: 204000, type: PUNKTOBJEKT, ang: 0, punkter: [p(5, 5)] })
    u = ny.utkast
    expect(ny.nøkkel).toBeLessThan(0)
    expect(antallEndringer(u)).toBe(3)
    expect(gjeldende(u, 0, fraFila)).toBeUndefined()
    expect(gjeldende(u, 1, fraFila)?.sym).toBe(505000)
    expect(gjeldende(u, 2, fraFila)).toBe(myr)
    expect(gjeldende(u, ny.nøkkel, fraFila)?.punkter).toEqual([p(5, 5)])
  })

  it('glemmer et nytt objekt som slettes igjen, og en endring i et objekt som slettes', () => {
    const ny = medNytt(TOMT_UTKAST, { sym: 1, type: PUNKTOBJEKT, ang: 0, punkter: [p(0, 0)] })
    expect(utenObjekt(ny.utkast, ny.nøkkel)).toEqual(TOMT_UTKAST)
    const u = utenObjekt(medEndret(TOMT_UTKAST, { ...sti, sym: 505000 }), 1)
    expect(u).toEqual({ nye: [], endret: {}, slettet: [1] })
  })

  it('lager en endringslogg med objektene slik de var', () => {
    let u = utenObjekt(TOMT_UTKAST, 0)
    u = medEndret(u, { ...sti, sym: 505000 })
    const logg = endringslogg(u, 'rev-1', fraFila)
    expect(logg.basis).toBe('rev-1')
    expect(logg.slettet).toEqual([stein])
    expect(logg.endret).toEqual([{ før: sti, etter: { ...sti, sym: 505000 } }])
  })
})

describe('form', () => {
  it('tar med kontrollpunktene når et ankerpunkt på en kurve flyttes', () => {
    const kurve: Kartobjekt = {
      ...sti,
      punkter: [p(0, 0), p(10, 0, 1), p(20, 0, 2), p(30, 0), p(40, 0, 1), p(50, 0, 2), p(60, 0)],
    }
    const flyttet = medFlyttetPunkt(kurve, 3, 30, 100)
    expect(flyttet.punkter.map((q) => q.y)).toEqual([0, 0, 100, 100, 100, 0, 0])
  })

  it('setter inn et punkt på det nærmeste stykket, også det som lukker en flate', () => {
    expect(medNyttPunkt(sti, 1010, 500)?.indeks).toBe(2)
    const iFlata = medNyttPunkt(myr, -5, 500)
    expect(iFlata?.indeks).toBe(4)
    expect(iFlata?.objekt.punkter).toHaveLength(5)
  })

  it('fjerner et punkt, men ikke det siste en linje trenger', () => {
    expect(utenPunkt(sti, 1)?.punkter).toEqual([p(0, 0), p(1000, 1000)])
    expect(utenPunkt({ ...sti, punkter: sti.punkter.slice(0, 2) }, 0)).toBeNull()
  })
})

describe('treff', () => {
  it('måler null inne i en flate, og avstanden til en linje', () => {
    expect(avstandTil(myr, 500, 500)).toBe(0)
    expect(avstandTil(sti, 500, 30)).toBe(30)
    expect(avstandTil(stein, 100, 140)).toBe(40)
  })

  it('lar punkter og linjer gå foran flata de ligger i', () => {
    const treff = objekterVed([myr, sti, stein], 110, 20, 100)
    expect(treff.map((o) => o.nøkkel)).toEqual([1, 0, 2])
  })
})

describe('angre', () => {
  it('går fram og tilbake, og kaster gjør om-lista ved et nytt grep', () => {
    let h = gjort(gjort(nyHistorikk('a'), 'b'), 'c')
    h = angret(h)
    expect(h.nå).toBe('b')
    expect(gjortOm(h).nå).toBe('c')
    h = gjort(h, 'd')
    expect(gjortOm(h).nå).toBe('d')
    expect(angret(angret(angret(h))).nå).toBe('a')
  })
})

describe('medBuer', () => {
  /** Et punkt med buer på, og eventuelt et håndtak dratt ut fra det. */
  const t = (x: number, y: number, hx = 0, hy = 0, myk = true) => ({ x, y, myk, hx, hy })

  it('gir rette stykker når ingen punkter har håndtak', () => {
    expect(medBuer([t(0, 0), t(100, 0), t(100, 100)], false)).toEqual([
      p(0, 0),
      p(100, 0),
      p(100, 100),
    ])
  })

  it('setter kontrollpunktene i enden av håndtaket, og speilvendt før punktet', () => {
    const ut = medBuer([t(0, 0, 100, 0), t(300, 300, 100, 0), t(600, 0, 0, 0)], false)
    expect(ut.map((q) => q.xf)).toEqual([0, 1, 2, 0, 1, 2, 0])
    expect([ut[0], ut[3], ut[6]]).toEqual([p(0, 0), p(300, 300), p(600, 0)])
    expect(ut[1]).toEqual(p(100, 0, 1))
    // Gjennom midtpunktet går kurven glatt: håndtaket speiles.
    expect(ut[2]).toEqual(p(200, 300, 2))
    expect(ut[4]).toEqual(p(400, 300, 1))
    // Enden er et hjørne uten håndtak: kurven sikter en tredel mot nabopunktet.
    expect(ut[5]).toEqual(p(500, 100, 2))
  })

  it('tegner rett når buer er av, selv med håndtak', () => {
    const ut = medBuer([t(0, 0, 100, 0), t(300, 0, 0, 0, false), t(300, 300, 0, 100)], false)
    expect(ut.map((q) => q.xf)).toEqual([0, 0, 1, 2, 0])
    expect(ut[2]).toEqual(p(300, 100, 1))
  })

  it('lukker en flate med en kurve tilbake til start', () => {
    const ut = medBuer(
      [t(0, 0, 100, -100), t(300, 0, 100, 100), t(300, 300, -100, 100), t(0, 300, -100, -100)],
      true,
    )
    expect(ut).toHaveLength(13)
    expect(ut[12]).toEqual(ut[0])
    // Kurvene buler utenfor firkanten punktene står i.
    const flate: Kartobjekt = { nøkkel: -1, sym: 1, type: FLATEOBJEKT, ang: 0, punkter: ut }
    const ys = polylinjer(flate).flatMap((l) => l.y)
    expect(Math.min(...ys)).toBeLessThan(-20)
  })

  it('flytter begge endepunktene i en lukket kurveflate sammen', () => {
    const punkter = medBuer(
      [t(0, 0, 100, -100), t(300, 0, 100, 100), t(300, 300, -100, 100), t(0, 300, -100, -100)],
      true,
    )
    const flate: Kartobjekt = { nøkkel: -1, sym: 1, type: FLATEOBJEKT, ang: 0, punkter }
    const flyttet = medFlyttetPunkt(flate, 0, -50, -50)
    expect(flyttet.punkter[12]).toEqual(p(-50, -50))
    expect(flyttet.punkter[11]!.x).toBe(punkter[11]!.x - 50)
    expect(flyttet.punkter[1]!.x).toBe(punkter[1]!.x - 50)
  })
})

describe('klipp og punktgrep', () => {
  /** En kvartsirkel-aktig kurve fra (0,0) til (900,900), og et rett stykke videre. */
  const bue: Kartobjekt = {
    ...sti,
    punkter: [p(0, 0), p(300, 0, 1), p(900, 600, 2), p(900, 900), p(900, 1500)],
  }
  const areal = (pk: Kartpunkt[]) =>
    Math.abs(pk.reduce((a, q, i) => a + q.x * pk[(i + 1) % pk.length]!.y - pk[(i + 1) % pk.length]!.x * q.y, 0)) / 2

  it('finner stedet på en kurve, og deler den uten å endre formen', () => {
    const sted = nærmesteSted(bue, 700, 200)!
    expect(sted.stykke.kurve).toBe(true)
    expect(sted.t).toBeGreaterThan(0.2)
    expect(sted.t).toBeLessThan(0.8)
    const delt = medNyttPunkt(bue, 700, 200)!
    expect(delt.indeks).toBe(3)
    expect(delt.objekt.punkter.map((q) => q.xf)).toEqual([0, 1, 2, 0, 1, 2, 0, 0])
    // Den delte kurven går der den gikk: samme rette stykker, innenfor avrunding.
    const før = polylinjer(bue)[0]!
    const etter = polylinjer(delt.objekt)[0]!
    for (let i = 0; i < etter.x.length; i++) {
      let d = Infinity
      for (let j = 1; j < før.x.length; j++) {
        const dx = før.x[j]! - før.x[j - 1]!
        const dy = før.y[j]! - før.y[j - 1]!
        const t = Math.max(0, Math.min(1, ((etter.x[i]! - før.x[j - 1]!) * dx + (etter.y[i]! - før.y[j - 1]!) * dy) / (dx * dx + dy * dy)))
        d = Math.min(d, Math.hypot(etter.x[i]! - før.x[j - 1]! - t * dx, etter.y[i]! - før.y[j - 1]! - t * dy))
      }
      expect(d).toBeLessThan(3)
    }
  })

  it('klipper en linje i to på et rett stykke', () => {
    const klipt = klippLinje(sti, 400, 12)!
    expect(klipt.første.nøkkel).toBe(sti.nøkkel)
    expect(klipt.første.punkter).toEqual([p(0, 0), p(400, 0)])
    expect(klipt.andre).toEqual({
      sym: sti.sym,
      type: LINJEOBJEKT,
      ang: 0,
      punkter: [p(400, 0), p(1000, 0), p(1000, 1000)],
    })
  })

  it('klipper i et punkt som finnes når trykket er nær nok, og ikke i enden', () => {
    const klipt = klippLinje(sti, 990, 8, 30)!
    expect(klipt.første.punkter).toEqual([p(0, 0), p(1000, 0)])
    expect(klipt.andre!.punkter).toEqual([p(1000, 0), p(1000, 1000)])
    expect(klippLinje(sti, 5, 0, 30)).toBeNull()
    expect(klippLinje(myr, 500, 0)).toBeNull()
  })

  it('klipper midt i en kurve, med hver sin halvdel', () => {
    const klipt = klippLinje(bue, 700, 200)!
    expect(klipt.første.punkter.map((q) => q.xf)).toEqual([0, 1, 2, 0])
    expect(klipt.andre!.punkter.map((q) => q.xf)).toEqual([0, 1, 2, 0, 0])
    expect(klipt.andre!.punkter[0]).toEqual(klipt.første.punkter[3])
  })

  it('åpner en lukket linje i stedet for å dele den', () => {
    const ring: Kartobjekt = { ...sti, punkter: [p(0, 0), p(100, 0), p(100, 100), p(0, 100), p(0, 0)] }
    const klipt = klippLinje(ring, 100, 100, 5)!
    expect(klipt.andre).toBeNull()
    expect(klipt.første.punkter).toEqual([p(100, 100), p(0, 100), p(0, 0), p(100, 0), p(100, 100)])
  })

  it('klipper en flate i to med et snitt tvers over', () => {
    const klipt = klippFlate(myr, { x: 400, y: -10 }, { x: 400, y: 1010 })
    if ('feil' in klipt) throw new Error(klipt.feil)
    expect(klipt.første.punkter).toEqual([p(400, 0), p(1000, 0), p(1000, 1000), p(400, 1000)])
    expect(klipt.andre.punkter).toEqual([p(400, 1000), p(0, 1000), p(0, 0), p(400, 0)])
    expect(areal(klipt.første.punkter) + areal(klipt.andre.punkter)).toBe(1000 * 1000)
  })

  it('klipper fra hjørne til hjørne, og over stykket som lukker flata', () => {
    const diagonal = klippFlate(myr, { x: 3, y: 3 }, { x: 995, y: 1002 }, 20)
    if ('feil' in diagonal) throw new Error(diagonal.feil)
    expect(diagonal.første.punkter).toEqual([p(0, 0), p(1000, 0), p(1000, 1000)])
    expect(diagonal.andre.punkter).toEqual([p(1000, 1000), p(0, 1000), p(0, 0)])
    const fraLukking = klippFlate(myr, { x: 0, y: 500 }, { x: 1000, y: 500 })
    if ('feil' in fraLukking) throw new Error(fraLukking.feil)
    expect(areal(fraLukking.første.punkter)).toBe(500 * 1000)
    expect(areal(fraLukking.andre.punkter)).toBe(500 * 1000)
  })

  it('lar hullene følge delen de ligger i', () => {
    const medHull: Kartobjekt = {
      ...myr,
      punkter: [...myr.punkter, p(100, 100, 0, 2), p(200, 100), p(200, 200), p(700, 700, 0, 2), p(800, 700), p(800, 800)],
    }
    const klipt = klippFlate(medHull, { x: 500, y: 0 }, { x: 500, y: 1000 })
    if ('feil' in klipt) throw new Error(klipt.feil)
    expect(klipt.første.punkter.slice(4)).toEqual([p(700, 700, 0, 2), p(800, 700), p(800, 800)])
    expect(klipt.andre.punkter.slice(4)).toEqual([p(100, 100, 0, 2), p(200, 100), p(200, 200)])
    // Et snitt gjennom et hull ville gitt noe annet enn det man ser.
    expect(klippFlate(medHull, { x: 150, y: 0 }, { x: 150, y: 1000 })).toHaveProperty('feil')
  })

  it('nekter et klipp som følger kanten eller går utenfor flata', () => {
    expect(klippFlate(myr, { x: 100, y: 0 }, { x: 600, y: 0 })).toHaveProperty('feil')
    expect(klippFlate(myr, { x: 100, y: 0 }, { x: 102, y: 0 }, 20)).toHaveProperty('feil')
    const vinkel: Kartobjekt = {
      ...myr,
      punkter: [p(0, 0), p(1000, 0), p(1000, 300), p(300, 300), p(300, 1000), p(0, 1000)],
    }
    expect(klippFlate(vinkel, { x: 1000, y: 200 }, { x: 200, y: 1000 })).toHaveProperty('feil')
  })

  it('klipper en flate som lukkes med en kurve', () => {
    const rund: Kartobjekt = {
      ...myr,
      punkter: medBuer(
        [
          { x: 0, y: 0, myk: true, hx: 300, hy: -300 },
          { x: 1000, y: 0, myk: true, hx: 300, hy: 300 },
          { x: 1000, y: 1000, myk: true, hx: -300, hy: 300 },
          { x: 0, y: 1000, myk: true, hx: -300, hy: -300 },
        ],
        true,
      ),
    }
    const klipt = klippFlate(rund, { x: 500, y: -200 }, { x: 500, y: 1200 })
    if ('feil' in klipt) throw new Error(klipt.feil)
    for (const del of [klipt.første.punkter, klipt.andre.punkter]) {
      expect(del[0]!.xf).toBe(0)
      expect(del[del.length - 1]!.xf).toBe(0)
      // Kurvene henger fortsatt sammen: to kontrollpunkter, så et anker.
      expect(del.map((q) => q.xf).join('')).toMatch(/^0(120)+$/)
    }
    expect(klipt.første.punkter.length + klipt.andre.punkter.length).toBe(rund.punkter.length - 1 + 2 * 3 + 2)
  })

  it('snur en linje, med kontrollpunktene i byttet rolle', () => {
    const s = snudd(bue)
    expect(s.punkter).toEqual([p(900, 1500), p(900, 900), p(900, 600, 1), p(300, 0, 2), p(0, 0)])
    expect(snudd(s)).toEqual(bue)
    expect(snudd(myr)).toBe(myr)
  })

  it('slår sammen to linjer i endene som ligger nærmest', () => {
    const videre: Kartobjekt = { ...sti, nøkkel: 7, punkter: [p(1500, 1500), p(1000, 1000)] }
    expect(slåttSammen(sti, videre)!.punkter).toEqual([p(0, 0), p(1000, 0), p(1000, 1000), p(1500, 1500)])
    const foran: Kartobjekt = { ...sti, nøkkel: 8, punkter: [p(-500, 0), p(-20, 0)] }
    const sammen = slåttSammen(sti, foran)!
    expect(sammen.nøkkel).toBe(sti.nøkkel)
    expect(sammen.punkter).toEqual([p(1000, 1000), p(1000, 0), p(0, 0), p(-20, 0), p(-500, 0)])
    expect(slåttSammen(sti, myr)).toBeNull()
  })

  it('griper et punkt i et objekt som ikke er valgt', () => {
    expect(punktVed([myr, sti, stein], 1004, 995, 30)).toMatchObject({ indeks: 2 })
    expect(punktVed([sti], 500, 0, 30)).toBeNull()
    // Kontrollpunkter gripes ikke uten at objektet er valgt.
    expect(punktVed([bue], 300, 0, 30)).toBeNull()
    expect(punktVed([stein], 130, 100, 10, () => 40)?.objekt).toBe(stein)
    // Punktet i linja går foran symbolet ved siden av.
    const nær: Kartobjekt = { ...sti, punkter: [p(120, 100), p(500, 100)] }
    expect(punktVed([stein, nær], 118, 100, 30, () => 40)?.objekt).toBe(nær)
  })
})

describe('hull, dreining og flervalg', () => {
  const hull = [p(200, 200), p(400, 200), p(400, 400), p(200, 400)]

  it('lager et hull inne i flata, og måler det som utenfor', () => {
    const med = medHull(myr, hull)
    if ('feil' in med) throw new Error(med.feil)
    expect(med.punkter).toHaveLength(8)
    expect(med.punkter.map((q) => q.yf)).toEqual([0, 0, 0, 0, 2, 0, 0, 0])
    expect(avstandTil(med, 300, 300)).toBe(100)
    expect(avstandTil(med, 100, 100)).toBe(0)
    expect(polylinjer(med)).toHaveLength(2)
  })

  it('nekter et hull som stikker ut av flata, ligger i et annet hull eller er for lite', () => {
    expect(medHull(myr, [p(900, 900), p(1100, 900), p(900, 1100)])).toHaveProperty('feil')
    expect(medHull(myr, hull.slice(0, 2))).toHaveProperty('feil')
    expect(medHull(sti, hull)).toHaveProperty('feil')
    const med = medHull(myr, hull) as Kartobjekt
    expect(medHull(med, [p(250, 250), p(350, 250), p(300, 350)])).toHaveProperty('feil')
    const to = medHull(med, [p(600, 600), p(800, 600), p(700, 800)])
    if ('feil' in to) throw new Error(to.feil)
    expect(to.punkter.filter((q) => q.yf & 2)).toHaveLength(2)
  })

  it('lager et hull med buer, lukket med startpunktet en gang til', () => {
    const rundt = medBuer(hull.map((q) => ({ x: q.x, y: q.y, myk: true, hx: 20, hy: 10 })), true)
    const med = medHull(myr, rundt)
    if ('feil' in med) throw new Error(med.feil)
    const ring = med.punkter.slice(4)
    expect(ring[0]!.yf).toBe(2)
    expect(ring.slice(1).every((q) => (q.yf & 2) === 0)).toBe(true)
    // Start og slutt på hullet er samme sted, og flyttes sammen.
    const flyttet = medFlyttetPunkt(med, 4, 210, 215)
    expect(flyttet.punkter[4]).toMatchObject({ x: 210, y: 215 })
    expect(flyttet.punkter[flyttet.punkter.length - 1]).toMatchObject({ x: 210, y: 215 })
    expect(flyttet.punkter.slice(0, 4)).toEqual(myr.punkter)
  })

  it('finner og fjerner hullet et punkt hører til', () => {
    const med = medHull(medHull(myr, hull) as Kartobjekt, [p(600, 600), p(800, 600), p(700, 800)]) as Kartobjekt
    expect(hullMed(med, 2)).toBeNull()
    expect(hullMed(med, 5)).toBe(1)
    expect(hullMed(med, 9)).toBe(2)
    expect(utenHull(med, 2)).toBeNull()
    const uten = utenHull(med, 5)!
    expect(uten.punkter).toEqual([...myr.punkter, p(600, 600, 0, 2), p(800, 600), p(700, 800)])
  })

  it('fjerner punkter i et hull ringvis, og hele hullet når det blir for lite', () => {
    const med = medHull(myr, hull) as Kartobjekt
    // Første punkt i hullet: det neste overtar merket.
    const uten = utenPunkt(med, 4)!
    expect(uten.punkter.slice(4)).toEqual([p(400, 200, 0, 2), p(400, 400), p(200, 400)])
    // Tre punkter igjen: fjernes ett til, går hele hullet.
    expect(utenPunkt(uten, 5)!.punkter).toEqual(myr.punkter)
    // Ytterkanten kan miste et punkt selv om hullet har få.
    expect(utenPunkt(uten, 0)!.punkter).toHaveLength(6)
    expect(utenPunkt({ ...myr, punkter: myr.punkter.slice(0, 3) }, 0)).toBeNull()
  })

  it('dreier et punktsymbol i tidels grader, innenfor en hel omdreining', () => {
    expect(medVinkel(stein, 45).ang).toBe(450)
    expect(medVinkel(stein, 12.5).ang).toBe(125)
    expect(medVinkel(stein, 360).ang).toBe(0)
    expect(medVinkel(stein, -90).ang).toBe(2700)
    expect(medVinkel(stein, 0)).toBe(stein)
    expect(medVinkel(stein, NaN)).toBe(stein)
    expect(vinkelI({ ...stein, ang: -900 })).toBe(270)
    expect(vinkelI({ ...stein, ang: 125 })).toBe(12.5)
  })

  it('velger objektene som ligger helt inne i en ramme', () => {
    const inni = objekterI([stein, sti, myr], { x: 1100, y: -50 }, { x: 50, y: 1100 })
    expect(inni.map((o) => o.nøkkel)).toEqual([0])
    const alt = objekterI([stein, sti, myr], { x: -1, y: -1 }, { x: 1001, y: 1001 })
    expect(alt.map((o) => o.nøkkel)).toEqual([0, 1, 2])
    expect(objekterI([stein], { x: 0, y: 0 }, { x: 50, y: 50 })).toEqual([])
  })

  it('bytter ut en tilstand i historikken uten et nytt angresteg', () => {
    let h = gjort(nyHistorikk(0), 1)
    h = erstattet(h, 2)
    h = erstattet(h, 3)
    expect(h.nå).toBe(3)
    expect(angret(h).nå).toBe(0)
  })
})

describe('punkthåndtak', () => {
  const kurve = Array.from({ length: 2000 }, (_, i) => ({ x: i * 10, y: 0, xf: 0, yf: 0 }))

  it('viser alle punktene i et kort objekt', () => {
    expect(punkthåndtak(kurve.slice(0, 5), null, 400)).toEqual([0, 1, 2, 3, 4])
  })

  it('viser punktene i synsfeltet på en lang høydekurve', () => {
    const vist = punkthåndtak(kurve, { minX: 1000, minY: -5, maxX: 1500, maxY: 5 }, 400)
    expect(vist).toHaveLength(51)
    expect(vist[0]).toBe(100)
  })

  it('viser bare det valgte når synsfeltet har for mange', () => {
    expect(punkthåndtak(kurve, null, 400)).toEqual([])
    expect(punkthåndtak(kurve, null, 400, 7)).toEqual([7])
  })

  it('tar med det valgte punktet selv utenfor synsfeltet', () => {
    expect(punkthåndtak(kurve, { minX: 0, minY: -5, maxX: 20, maxY: 5 }, 400, 1999)).toEqual([0, 1, 2, 1999])
  })
})

describe('90°-modus og vinkellås', () => {
  it('låser retningen til nærmeste 45°-steg', () => {
    expect(låstVinkel({ x: 0, y: 0 }, { x: 100, y: 12 }, 45)).toEqual({ x: 100, y: 0 })
    expect(låstVinkel({ x: 0, y: 0 }, { x: 10, y: 100 }, 45)).toEqual({ x: 0, y: 100 })
    expect(låstVinkel({ x: 0, y: 0 }, { x: 100, y: 90 }, 45)).toEqual({ x: 95, y: 95 })
  })

  it('lar første side i 90°-modus være fri, men låser den med Shift', () => {
    const fri = rettvinkletPunkt([{ x: 0, y: 0 }], { x: 100, y: 37 }, false, 0, false)
    expect(fri).toEqual({ x: 100, y: 37, vinkelrett: false })
    const medShift = rettvinkletPunkt([{ x: 0, y: 0 }], { x: 100, y: 12 }, false, 0, true)
    expect(medShift).toEqual({ x: 100, y: 0, vinkelrett: false })
  })

  it('låser neste stykke nøyaktig 90° på et skråstilt første stykke', () => {
    // Første vegg går 3-4-5 skrått: (0,0) → (300, 400).
    const r = rettvinkletPunkt(
      [
        { x: 0, y: 0 },
        { x: 300, y: 400 },
      ],
      { x: -100, y: 720 },
      false,
      0,
      false,
    )
    expect(r.vinkelrett).toBe(true)
    // Skalarproduktet med første vegg skal være ~0.
    const dot = 300 * (r.x - 300) + 400 * (r.y - 400)
    expect(Math.abs(dot)).toBeLessThanOrEqual(500)
  })

  it('sender ut hjelpelinje fra start og snapper siste hjørne på både flate og linje', () => {
    const hjørner = [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
      { x: 1000, y: 600 },
    ]
    // Underveis mot start-aksen: hjelpelinje sendes ut fra start uten å snappe ennå.
    const underveis = rettvinkletPunkt(hjørner, { x: 400, y: 590 }, false, 40, false)
    expect(underveis.x).toBe(400)
    expect(underveis.y).toBe(600)
    expect(underveis.hjelpelinje).toEqual({ fra: { x: 0, y: 0 }, til: { x: 0, y: 600 } })
    expect(underveis.lukkelinje).toBeUndefined()

    // Nær aksen til startpunktet: snapper inn på (0, 600) med lukkelinje.
    const r = rettvinkletPunkt(hjørner, { x: 15, y: 590 }, false, 40, false)
    expect(r.x).toBe(0)
    expect(r.y).toBe(600)
    expect(r.vinkelrett).toBe(true)
    expect(r.lukkelinje).toEqual({ fra: { x: 0, y: 600 }, til: { x: 0, y: 0 } })
  })
})

describe('magnetisk snapping', () => {
  it('prioriterer startpunktet, deretter ankerpunkt og så kant', () => {
    const startTreff = snappPunkt([sti], 12, 8, 20, { start: { x: 0, y: 0 } })
    expect(startTreff).toEqual({ x: 0, y: 0, slag: 'start' })

    const punktTreff = snappPunkt([sti], 1008, 6, 20)
    expect(punktTreff).toEqual({ x: 1000, y: 0, slag: 'punkt' })

    const kantTreff = snappPunkt([sti], 500, 10, 20)
    expect(kantTreff).toEqual({ x: 500, y: 0, slag: 'kant' })
  })

  it('kan utelate punktet som dras så det ikke snapper til seg selv', () => {
    const ingen = snappPunkt([sti], 1002, 2, 20, { utelatt: { nøkkel: sti.nøkkel, punkt: 1 } })
    expect(ingen).toBeNull()
  })
})

describe('kontrollarmer på bézierkurver', () => {
  it('kobler hvert kontrollpunkt til riktig ankerpunkt og respekterer synlige', () => {
    const kurve: Kartobjekt = {
      ...sti,
      punkter: [p(0, 0), p(10, 20, 1), p(90, 20, 2), p(100, 0)],
    }
    const alle = kontrollarmer(kurve)
    expect(alle).toEqual([
      { anker: p(0, 0), kontroll: p(10, 20, 1) },
      { anker: p(100, 0), kontroll: p(90, 20, 2) },
    ])
    const bareEn = kontrollarmer(kurve, new Set([2]))
    expect(bareEn).toEqual([{ anker: p(100, 0), kontroll: p(90, 20, 2) }])
  })
})
