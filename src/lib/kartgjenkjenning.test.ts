import { describe, expect, it } from 'vitest'
import { describeControl } from './iof'
import { symbolSvg } from './iofSymbols'
import {
  byggKartindeks,
  erIsom2000,
  erLikBeskrivelse,
  foreslaBeskrivelse,
  indeksBuffere,
  klassifiserSymbol,
  retningFraVektor,
  type IndeksObjekt,
  type IndeksSymbol,
} from './kartgjenkjenning'
import type { OcadKoordinat } from './kartsymboler'

/** Bygger OCAD-koordinater (hundredels millimeter) fra punkter i millimeter. */
function mm(...punkter: [number, number][]): OcadKoordinat[] {
  return punkter.map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)])
}

/** Bygger en lukket sirkel i millimeter som OCAD-koordinater. */
function sirkelMm(cx: number, cy: number, r: number, steg = 24): OcadKoordinat[] {
  const pts: [number, number][] = []
  for (let i = 0; i <= steg; i++) {
    const a = (i / steg) * 2 * Math.PI
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return mm(...pts)
}

/** Bygger flate med hull (OCAD markerer første hullpunkt med yFlags & 0x02). */
function medHull(ytre: [number, number][], hull: [number, number][]): OcadKoordinat[] {
  const a = mm(...ytre)
  const b = mm(...hull)
  b[0]!.yFlags = 0x02
  return [...a, ...b]
}

const STANDARD_SYMBOLER: IndeksSymbol[] = [
  { symNum: 101000, type: 2, description: 'Høydekurve' },
  { symNum: 101100, type: 2, description: 'Skråningstagg' },
  { symNum: 101200, type: 2, description: 'Senkningskurve' },
  { symNum: 109000, type: 1, description: 'Liten kolle' },
  { symNum: 201000, type: 2, description: 'Stup' },
  { symNum: 204000, type: 1, description: 'Stein' },
  { symNum: 301000, type: 3, description: 'Vann' },
  { symNum: 304000, type: 2, description: 'Bekk' },
  { symNum: 308000, type: 3, description: 'Myr' },
  { symNum: 401000, type: 3, description: 'Åpent område' },
  { symNum: 405000, type: 3, description: 'Skog' },
  { symNum: 503000, type: 2, description: 'Vei' },
  { symNum: 505000, type: 2, description: 'Sti' },
  { symNum: 513000, type: 2, description: 'Steingjerde' },
  { symNum: 521000, type: 3, description: 'Bygning' },
  { symNum: 703000, type: 1, description: 'Post' },
]

describe('retningFraVektor', () => {
  it('oversetter kartvektorer (+x øst, +y nord) til åtte himmelretninger', () => {
    expect(retningFraVektor(0, 1)).toBe('N')
    expect(retningFraVektor(1, 1)).toBe('NE')
    expect(retningFraVektor(1, 0)).toBe('E')
    expect(retningFraVektor(1, -1)).toBe('SE')
    expect(retningFraVektor(0, -1)).toBe('S')
    expect(retningFraVektor(-1, -1)).toBe('SW')
    expect(retningFraVektor(-1, 0)).toBe('W')
    expect(retningFraVektor(-1, 1)).toBe('NW')
  })
})

describe('klassifiserSymbol og normgjenkjenning', () => {
  it('klassifiserer ISOM 2017-symboler også uten beskrivelse', () => {
    expect(klassifiserSymbol({ symNum: 204000, type: 1 })).toMatchObject({ iof: '2.4', rolle: 'punkt' })
    expect(klassifiserSymbol({ symNum: 109000, type: 1 })).toMatchObject({ iof: '1.10', rolle: 'punkt' })
    expect(klassifiserSymbol({ symNum: 112000, type: 1 })).toMatchObject({ iof: '1.14', rolle: 'punkt' })
    expect(klassifiserSymbol({ symNum: 201000, type: 2 })).toMatchObject({ iof: '2.1', rolle: 'linje' })
    expect(klassifiserSymbol({ symNum: 308000, type: 3 })).toMatchObject({ iof: '3.7', rolle: 'flate' })
    expect(klassifiserSymbol({ symNum: 505000, type: 2 })).toMatchObject({ iof: '5.2', rolle: 'linje' })
    expect(klassifiserSymbol({ symNum: 521000, type: 3 })).toMatchObject({ iof: '5.11', rolle: 'flate' })
    expect(klassifiserSymbol({ symNum: 101100, type: 2 })).toMatchObject({ rolle: 'skraningstagg' })
  })

  it('gir grop bare for U-symbolet og hull for V-symbolet', () => {
    const k = (symNum: number, description: string) =>
      klassifiserSymbol({ symNum, type: 1, description }, true)?.iof
    // Norsk ISOM 2000-mal (f.eks. Voie 2013): avlangt høydepunkt er ingen grop.
    expect(k(113000, 'Avl\uFFE5ng punkth\uFFF6jd')).toBe('1.10')
    expect(k(113000, 'Avlangt høydepunkt')).toBe('1.10')
    expect(k(109000, 'Høydepunkt / småkolle')).toBe('1.10')
    expect(k(115000, 'Liten naturlig grop')).toBe('1.13')
    expect(k(114000, 'Small depression')).toBe('1.13')
    expect(k(116000, 'Liten gravd grop')).toBe('1.14')
    expect(k(116000, 'Liten gr\uFFE4vd grop')).toBe('1.14')
    expect(k(115000, 'Pit')).toBe('1.14')
    expect(k(303000, 'Vannfylt grop')).toBe('1.14')
    expect(k(101003, 'Grop (minimum)')).toBe('1.12')
    expect(k(101002, 'Kolle (minimum)')).toBe('1.9')
  })

  it('hopper over hvit skog (405), tekniske symboler (6xx) og løypepåtrykk (7xx)', () => {
    expect(klassifiserSymbol({ symNum: 405000, type: 3, description: 'Skog' })).toBeNull()
    expect(klassifiserSymbol({ symNum: 601000, type: 2, description: 'Nordlinje' })).toBeNull()
    expect(klassifiserSymbol({ symNum: 703000, type: 1, description: 'Post' })).toBeNull()
  })

  it('skiller spesifikke navn fra bredere navn (f.eks. steingjerde vs stein)', () => {
    expect(klassifiserSymbol({ symNum: 513000, type: 2, description: 'Steingjerde' })).toMatchObject({
      iof: '5.8',
      rolle: 'linje',
    })
    expect(klassifiserSymbol({ symNum: 208000, type: 3, description: 'Blokkfelt' })).toMatchObject({
      iof: '2.5',
      rolle: 'flate',
    })
    expect(klassifiserSymbol({ symNum: 309000, type: 2, description: 'Smal myr' })).toMatchObject({
      iof: '3.6',
      rolle: 'linje',
    })
    expect(klassifiserSymbol({ symNum: 510001, type: 1, description: 'Kraftmast' })).toMatchObject({
      iof: '5.6',
      rolle: 'punkt',
    })
  })

  it('tar ikke prikkene i steinete grunn for steiner', () => {
    expect(klassifiserSymbol({ symNum: 210001, type: 1, description: 'Steinet grunn, enkeltsymbol' })).toBeNull()
    expect(klassifiserSymbol({ symNum: 210000, type: 3, description: 'Steinet grunn' })).toMatchObject({
      iof: '2.7',
      rolle: 'flate',
    })
  })

  it('kjenner igjen eldre ISOM 2000-symbolsett og bruker riktig nummerering', () => {
    const isom2000: IndeksSymbol[] = [
      { symNum: 104000, type: 2 },
      { symNum: 109000, type: 2 },
      { symNum: 111000, type: 1, description: 'Liten kolle' },
      { symNum: 113000, type: 1 },
      { symNum: 206000, type: 1 },
      { symNum: 519000, type: 2 },
      { symNum: 526000, type: 3 },
    ]
    expect(erIsom2000(isom2000)).toBe(true)
    expect(klassifiserSymbol({ symNum: 206000, type: 1 }, true)).toMatchObject({ iof: '2.4' })
    expect(klassifiserSymbol({ symNum: 526000, type: 3 }, true)).toMatchObject({ iof: '5.11' })
    expect(klassifiserSymbol({ symNum: 519000, type: 2 }, true)).toMatchObject({ iof: '5.8' })
    expect(klassifiserSymbol({ symNum: 104000, type: 2 }, true)).toMatchObject({
      rolle: 'skraningstagg',
    })
  })
})

describe('punktdetaljer', () => {
  it('foreslår ren stein når posten settes midt på steinen', () => {
    const indeks = byggKartindeks(
      [{ sym: 204000, objType: 1, coordinates: mm([50, 50]) }],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50.05, y: 50.05 })
    expect(forslag[0]?.entries).toEqual([{ box: 'D', ref: '2.4' }])
    expect(describeControl(forslag[0]!.entries)).toBe('Stein')
  })

  it('foreslår stein med side-retning når posten settes ved siden av steinen', () => {
    const indeks = byggKartindeks(
      [{ sym: 204000, objType: 1, coordinates: mm([50, 50]) }],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50.55, y: 50.55 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '2.4' },
      { box: 'G', ref: '12.1NE' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Stein, nordøstre side')
  })

  it('foreslår «mellom to steiner» når posten settes midt mellom to nære steiner', () => {
    const indeks = byggKartindeks(
      [
        { sym: 204000, objType: 1, coordinates: mm([50, 50]) },
        { sym: 204000, objType: 1, coordinates: mm([52, 50]) },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 51, y: 50 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '2.4' },
      { box: 'E', ref: '2.4' },
      { box: 'G', ref: '12.14' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Mellom to steiner')
  })

  it('foreslår kolonne C-retning når det står en lik detalj rett ved siden av', () => {
    const indeks = byggKartindeks(
      [
        { sym: 204000, objType: 1, coordinates: mm([50, 50]) },
        { sym: 204000, objType: 1, coordinates: mm([50, 52]) },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 50 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'C', ref: '0.1S' },
      { box: 'D', ref: '2.4' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Søndre, stein')
  })

  it('bruker bare kolonne C når den like detaljen står inne i postringen', () => {
    const indeks = byggKartindeks(
      [
        { sym: 204000, objType: 1, coordinates: mm([50, 50]) },
        { sym: 204000, objType: 1, coordinates: mm([50, 52.8]) },
      ],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 50 })[0]?.entries).toEqual([{ box: 'D', ref: '2.4' }])
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 50 }, 3, { ringRadius: 3 })[0]?.entries).toEqual([
      { box: 'C', ref: '0.1S' },
      { box: 'D', ref: '2.4' },
    ])
  })
})

describe('linjedetaljer', () => {
  it('kjenner igjen stikryss (10.1)', () => {
    const indeks = byggKartindeks(
      [
        { sym: 505000, objType: 2, coordinates: mm([40, 50], [60, 50]) },
        { sym: 505000, objType: 2, coordinates: mm([50, 40], [50, 60]) },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50.1, y: 50.0 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '5.2' },
      { box: 'E', ref: '5.2' },
      { box: 'F', ref: '10.1' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Sti/sti-kryss')
  })

  it('kjenner igjen vei/sti-møte (10.2) når stien slutter i veien', () => {
    const indeks = byggKartindeks(
      [
        { sym: 503000, objType: 2, coordinates: mm([40, 50], [60, 50]) },
        { sym: 505000, objType: 2, coordinates: mm([50, 50], [50, 60]) },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 50.1 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '5.1' },
      { box: 'E', ref: '5.2' },
      { box: 'F', ref: '10.2' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Vei/sti-møte')
  })

  it('kjenner igjen ende på steingjerde (12.7) med himmelretning', () => {
    const indeks = byggKartindeks(
      [{ sym: 513000, objType: 2, coordinates: mm([50, 60], [50, 50]) }],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 50 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '5.8' },
      { box: 'G', ref: '12.7S' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Steingjerde, søndre ende')
  })

  it('kjenner igjen skarp sving på sti (11.1) med riktig utvendig retning', () => {
    // Sti som kommer nordover opp til (50, 50) og svinger skarpt østover -> nordvestre sving.
    const indeks = byggKartindeks(
      [{ sym: 505000, objType: 2, coordinates: mm([50, 40], [50, 50], [60, 50]) }],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 50 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '5.2' },
      { box: 'F', ref: '11.1NW' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Sti, nordvestre sving')
  })

  it('kjenner igjen stup/skrent (2.1)', () => {
    const indeks = byggKartindeks(
      [{ sym: 201000, objType: 2, coordinates: mm([40, 50], [60, 50]) }],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 50.1 })
    expect(forslag[0]?.entries).toEqual([{ box: 'D', ref: '2.1' }])
  })

  it('gir et lite stup «ved foten» (12.11), og enden bare innenfor en femtedel av lengden', () => {
    const indeks = byggKartindeks(
      [{ sym: 201000, objType: 2, coordinates: mm([50, 50], [52, 50]) }],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50.6, y: 50.1 })[0]?.entries).toEqual([
      { box: 'D', ref: '2.1' },
      { box: 'G', ref: '12.11' },
    ])
    expect(foreslaBeskrivelse(indeks, { x: 50.2, y: 50.1 })[0]?.entries).toEqual([
      { box: 'D', ref: '2.1' },
      { box: 'G', ref: '12.7W' },
    ])
  })

  it('velger stupet posten står på framfor to høydepunkter et stykke unna', () => {
    const indeks = byggKartindeks(
      [
        { sym: 201000, objType: 2, coordinates: mm([49.9, 48.8], [49.9, 51.2]) },
        { sym: 109000, objType: 1, coordinates: mm([49, 50]) },
        { sym: 109000, objType: 1, coordinates: mm([51, 50]) },
      ],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 50 })[0]?.entries).toEqual([
      { box: 'D', ref: '2.1' },
      { box: 'G', ref: '12.11' },
    ])
  })
})

describe('flatedetaljer', () => {
  it('kjenner igjen østre kant av myr (12.2E)', () => {
    const indeks = byggKartindeks(
      [
        {
          sym: 308000,
          objType: 3,
          coordinates: mm([40, 40], [50, 40], [50, 60], [40, 60], [40, 40]),
        },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50.1, y: 50 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '3.7' },
      { box: 'G', ref: '12.2E' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Myr, østre kant')
  })

  it('kjenner igjen søndre spiss av myr (12.6S)', () => {
    // Smal spiss (< 65°) som peker rett sør ned til (50, 40).
    const indeks = byggKartindeks(
      [
        {
          sym: 308000,
          objType: 3,
          coordinates: mm([50, 40], [52, 50], [48, 50], [50, 40]),
        },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 40 })
    expect(forslag[0]?.entries).toEqual([
      { box: 'D', ref: '3.7' },
      { box: 'G', ref: '12.6S' },
    ])
    expect(describeControl(forslag[0]!.entries)).toBe('Myr, søndre spiss')
  })

  it('kjenner igjen utvendig hjørne på bygning (12.5NE) og innvendig hjørne i åpent felt (12.4NE)', () => {
    const byggIndeks = byggKartindeks(
      [
        {
          sym: 521000,
          objType: 3,
          coordinates: mm([40, 40], [50, 40], [50, 50], [40, 50], [40, 40]),
        },
      ],
      STANDARD_SYMBOLER,
    )
    const bygg = foreslaBeskrivelse(byggIndeks, { x: 50.1, y: 50.1 })
    expect(bygg[0]?.entries).toEqual([
      { box: 'D', ref: '5.11' },
      { box: 'G', ref: '12.5NE' },
    ])

    const feltIndeks = byggKartindeks(
      [
        {
          sym: 401000,
          objType: 3,
          coordinates: mm([40, 40], [50, 40], [50, 50], [40, 50], [40, 40]),
        },
      ],
      STANDARD_SYMBOLER,
    )
    const felt = foreslaBeskrivelse(feltIndeks, { x: 49.7, y: 49.7 })
    expect(felt[0]?.entries).toEqual([
      { box: 'D', ref: '4.1' },
      { box: 'G', ref: '12.4NE' },
    ])
  })

  it('kjenner igjen fast mark i myr (3.8) fra hull i myrflate', () => {
    const indeks = byggKartindeks(
      [
        {
          sym: 308000,
          objType: 3,
          coordinates: medHull(
            [
              [30, 30],
              [70, 30],
              [70, 70],
              [30, 70],
              [30, 30],
            ],
            [
              [49, 49],
              [51, 49],
              [51, 51],
              [49, 51],
              [49, 49],
            ],
          ),
        },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 50 })
    expect(forslag.some((f) => f.entries.some((e) => e.box === 'D' && e.ref === '3.8'))).toBe(true)
  })

  it('skiller liten lysning (4.4) og liten pytt (3.2) fra store flater', () => {
    const lysningIndeks = byggKartindeks(
      [{ sym: 401000, objType: 3, coordinates: sirkelMm(50, 50, 1.0) }],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(lysningIndeks, { x: 50, y: 50 })[0]?.entries).toEqual([
      { box: 'D', ref: '4.4' },
    ])

    const pyttIndeks = byggKartindeks(
      [{ sym: 301000, objType: 3, coordinates: sirkelMm(50, 50, 0.9) }],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(pyttIndeks, { x: 50, y: 50 })[0]?.entries).toEqual([
      { box: 'D', ref: '3.2' },
    ])
  })
})

describe('høydekurver', () => {
  it('kjenner igjen liten lukket kurve som kolle (1.9) og større lukket kurve som høydepunkt (1.10)', () => {
    const kolleIndeks = byggKartindeks(
      [{ sym: 101000, objType: 2, coordinates: sirkelMm(50, 50, 0.9) }],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(kolleIndeks, { x: 50, y: 50 })[0]?.entries).toEqual([
      { box: 'D', ref: '1.9' },
    ])

    const toppIndeks = byggKartindeks(
      [{ sym: 101000, objType: 2, coordinates: sirkelMm(50, 50, 2.5) }],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(toppIndeks, { x: 50, y: 50 })[0]?.entries).toEqual([
      { box: 'D', ref: '1.10' },
    ])
  })

  it('kjenner igjen lukket kurve med innovervendt skråningstagg som senkning (1.12)', () => {
    const indeks = byggKartindeks(
      [
        { sym: 101000, objType: 2, coordinates: sirkelMm(50, 50, 1.5) },
        // Skråningstagg fra kanten (51.5, 50) innover mot (50.9, 50).
        { sym: 101100, objType: 2, coordinates: mm([51.5, 50], [50.9, 50]) },
      ],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 50 })[0]?.entries).toEqual([
      { box: 'D', ref: '1.12' },
    ])
  })

  it('foreslår søkk (1.3) og rygg (1.2) ved tydelig kurvebue', () => {
    const indeks = byggKartindeks(
      [
        {
          sym: 101000,
          objType: 2,
          coordinates: mm([44, 46], [48, 48], [50, 52], [52, 48], [56, 46]),
        },
      ],
      STANDARD_SYMBOLER,
    )
    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 52 })
    expect(forslag.map((f) => f.entries)).toContainEqual([{ box: 'D', ref: '1.3' }])
    expect(forslag.map((f) => f.entries)).toContainEqual([{ box: 'D', ref: '1.2' }])
  })

  it('foreslår søkk (1.3) på hvitt kart mellom to kurver som buer ut samme vei', () => {
    const indeks = byggKartindeks(
      [
        { sym: 101000, objType: 2, coordinates: mm([46, 47.5], [50, 50.5], [54, 47.5]) },
        { sym: 101000, objType: 2, coordinates: mm([46, 49.5], [50, 52.5], [54, 49.5]) },
      ],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 51.5 })[0]?.entries).toEqual([{ box: 'D', ref: '1.3' }])
  })

  it('lar søkket gå foran en flate i det', () => {
    const indeks = byggKartindeks(
      [
        { sym: 101000, objType: 2, coordinates: mm([46, 47.5], [50, 50.5], [54, 47.5]) },
        { sym: 101000, objType: 2, coordinates: mm([46, 49.5], [50, 52.5], [54, 49.5]) },
        { sym: 401000, objType: 3, coordinates: mm([49.5, 51], [50.5, 51], [50.5, 52], [49.5, 52], [49.5, 51]) },
      ],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 51.5 })[0]?.entries).toEqual([{ box: 'D', ref: '1.3' }])
  })

  it('gir kolle (1.9) inne i en liten lukket kurve, foran søkk og flaten under', () => {
    const oval: [number, number][] = []
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * 2 * Math.PI
      oval.push([50 + 0.5 * Math.cos(a), 51.5 + 0.6 * Math.sin(a)])
    }
    const indeks = byggKartindeks(
      [
        // Kurvene rundt buer ut på hver sin side av kollen, som i et søkk.
        { sym: 101000, objType: 2, coordinates: mm([46, 47.5], [50, 50.5], [54, 47.5]) },
        { sym: 101000, objType: 2, coordinates: mm([46, 49.5], [50, 52.5], [54, 49.5]) },
        { sym: 101000, objType: 2, coordinates: mm(...oval) },
        { sym: 401000, objType: 3, coordinates: mm([49.7, 51], [50.3, 51], [50.3, 52], [49.7, 52], [49.7, 51]) },
      ],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 51.5 })[0]?.entries).toEqual([{ box: 'D', ref: '1.9' }])
  })

  it('gir rygg (1.2) når kurvene peker ned mot vann', () => {
    const indeks = byggKartindeks(
      [
        { sym: 101000, objType: 2, coordinates: mm([46, 47.5], [50, 50.5], [54, 47.5]) },
        { sym: 101000, objType: 2, coordinates: mm([46, 49.5], [50, 52.5], [54, 49.5]) },
        { sym: 301000, objType: 3, coordinates: mm([44, 55], [56, 55], [56, 60], [44, 60], [44, 55]) },
      ],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 50, y: 51.5 })[0]?.entries).toEqual([{ box: 'D', ref: '1.2' }])
  })
})

describe('indeks, grensetilfeller og IOF-gyldighet', () => {
  it('returnerer tom liste uten indeks eller langt unna detaljer', () => {
    expect(foreslaBeskrivelse(undefined, { x: 0, y: 0 })).toEqual([])
    const indeks = byggKartindeks(
      [{ sym: 204000, objType: 1, coordinates: mm([10, 10]) }],
      STANDARD_SYMBOLER,
    )
    expect(foreslaBeskrivelse(indeks, { x: 200, y: 200 })).toEqual([])
  })

  it('leverer bare gyldige IOF 2024-koder med SVG og lesbar tekst, og maks 3 forslag', () => {
    const objekter: IndeksObjekt[] = [
      { sym: 204000, objType: 1, coordinates: mm([50.2, 50.1]) },
      { sym: 505000, objType: 2, coordinates: mm([40, 50], [60, 50]) },
      { sym: 503000, objType: 2, coordinates: mm([50, 40], [50, 60]) },
      { sym: 308000, objType: 3, coordinates: sirkelMm(51, 50, 2.0) },
    ]
    const indeks = byggKartindeks(objekter, STANDARD_SYMBOLER)!
    expect(indeksBuffere(indeks).length).toBeGreaterThan(0)

    const forslag = foreslaBeskrivelse(indeks, { x: 50, y: 50 })
    expect(forslag.length).toBeGreaterThan(0)
    expect(forslag.length).toBeLessThanOrEqual(3)

    for (const f of forslag) {
      expect(describeControl(f.entries)).not.toBe('Ingen beskrivelse')
      for (const e of f.entries) {
        expect(symbolSvg(e.box, e.ref)).not.toBeNull()
      }
    }
  })

  it('sammenlikner postbeskrivelser uavhengig av kolonnerekkefølge', () => {
    expect(
      erLikBeskrivelse(
        [
          { box: 'G', ref: '12.1NE' },
          { box: 'D', ref: '2.4' },
        ],
        [
          { box: 'D', ref: '2.4' },
          { box: 'G', ref: '12.1NE' },
        ],
      ),
    ).toBe(true)
  })
})
