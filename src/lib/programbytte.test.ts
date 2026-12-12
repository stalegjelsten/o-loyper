import { describe, expect, it } from 'vitest'
import { parseOcadCourses, type OcadFileLike, type ParameterString } from './ocadCourse'
import { parsePpen } from './ppen'
import { medFeltendringer } from './commit'
import { diffCourses, gjenkjenning, kobleOm } from './revisions'
import type { ControlStatus, EventData } from './types'

/**
 * Løypelegging som bytter program midt i.
 *
 * Første utkast lages i Purple Pen, og så må resten gjøres i OCAD — nytt kart,
 * en klubb som trykker fra OCAD, eller bare at den som overtar bruker det andre
 * programmet. Løypa er den samme, postene står der de sto, men hver eneste post
 * heter noe nytt: Purple Pen kjenner dem på sin interne id, OCAD på postkoden.
 *
 * Testene her holder fast at appen finner postene igjen likevel, og at den ikke
 * finner dem igjen når de faktisk *er* to forskjellige poster.
 */

// --- Den samme løypa, uttrykt i hvert sitt program -------------------------

const SYM_START = 701000
const SYM_CONTROL = 703000
const SYM_FINISH = 706000

/** Postene, i millimeter på kartet. Begge filene plasserer dem her. */
const STED = {
  start: { x: 100, y: 200 },
  p31: { x: 200, y: 200 },
  p32: { x: 200, y: 300 },
  mål: { x: 100, y: 300 },
}

function ppenFil(ekstra = ''): EventData {
  return parsePpen(`<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event id="1">
  <event id="2">
    <title>Sommercup</title>
    <map kind="OCAD" scale="10000">vestheiene.ocd</map>
  </event>
  <control id="10" kind="start"><location x="${STED.start.x}" y="${STED.start.y}"/><code>S1</code></control>
  <control id="11" kind="normal"><location x="${STED.p31.x}" y="${STED.p31.y}"/><code>31</code></control>
  <control id="12" kind="normal"><location x="${STED.p32.x}" y="${STED.p32.y}"/><code>32</code></control>
  <control id="13" kind="finish"><location x="${STED.mål.x}" y="${STED.mål.y}"/></control>
  ${ekstra}
  <course-control id="20" control="10"><next course-control="21"/></course-control>
  <course-control id="21" control="11"><next course-control="22"/></course-control>
  <course-control id="22" control="12"><next course-control="23"/></course-control>
  <course-control id="23" control="13"/>
  <course id="1"><name>H21</name><first course-control="20"/></course>
</course-scribe-event>`)
}

function postObjekt(
  felt: Record<string, string>,
  { x, y }: { x: number; y: number },
  sym = SYM_CONTROL,
) {
  const streng = ['', ...Object.entries(felt).map(([k, v]) => `${k}${v}`)].join('\t')
  // OCAD lagrer koordinater i hundredels millimeter.
  return { sym, objectString: streng, coordinates: [[x * 100, y * 100]] }
}

const ps = (first: string, pairs: [string, string][]): ParameterString => ({
  _first: first,
  _pairs: pairs.map(([code, value]) => ({ code, value })),
})

function ocadFil(over: Partial<OcadFileLike> = {}): EventData {
  const objekter = [
    postObjekt({ a: 'S1', Y: 's' }, STED.start, SYM_START),
    postObjekt({ a: '31', Y: 'c' }, STED.p31),
    postObjekt({ a: '32', Y: 'c' }, STED.p32),
    postObjekt({ a: 'M1', Y: 'f' }, STED.mål, SYM_FINISH),
  ]
  return parseOcadCourses({
    objects: objekter,
    parameterStrings: {
      '2': [
        ps('1', [
          ['s', 'S1'],
          ['c', '31'],
          ['c', '32'],
          ['f', 'M1'],
        ]),
      ],
      // Klassen er det som gir løypa navnet «H21» i en OCAD-fil.
      '3': [ps('H21', [['c', '1']])],
    },
    getCrs: () => ({ easting: 0, northing: 0, scale: 10000, code: null, name: null }),
    ...over,
  })
}

const status = (controlId: string, over: Partial<ControlStatus> = {}) =>
  [controlId, { controlId, state: 'utsatt' as const, ...over }] as const

// --- Testene ---------------------------------------------------------------

describe('bytte fra Purple Pen til OCAD', () => {
  it('gir postene ulike id-er i de to filene', () => {
    // Utgangspunktet: uten prefikset ville Purple Pens interne id 31 og
    // OCADs postkode 31 vært samme streng.
    expect(ppenFil().controls.map((c) => c.id)).toEqual([
      'pp:10',
      'pp:11',
      'pp:12',
      'pp:13',
    ])
    expect(ocadFil().controls.map((c) => c.id)).toEqual([
      'ocad:S1',
      'ocad:31',
      'ocad:32',
      'ocad:M1',
    ])
  })

  it('finner hver post igjen der den står i terrenget', () => {
    const { flyttet, forsvunnet } = kobleOm(ppenFil(), ocadFil())

    expect(Object.fromEntries(flyttet)).toEqual({
      'pp:10': 'ocad:S1',
      'pp:11': 'ocad:31',
      'pp:12': 'ocad:32',
      'pp:13': 'ocad:M1',
    })
    expect(forsvunnet).toEqual([])
  })

  it('kobler ikke Purple Pen-id 31 til OCAD-kode 31 når det er to poster', () => {
    // Dette er feilen prefikset finnes for. Posten med intern id 31 i Purple
    // Pen har koden 45 og står et helt annet sted; uten prefikset ville
    // avkryssingene på den hoppet over på OCAD-posten som heter 31.
    const medKollisjon = ppenFil(
      '<control id="31" kind="normal"><location x="900" y="900"/><code>45</code></control>',
    )
    const { flyttet, forsvunnet } = kobleOm(medKollisjon, ocadFil())

    expect(flyttet.get('pp:31')).toBeUndefined()
    expect(forsvunnet.map((c) => c.code)).toEqual(['45'])
  })

  it('sier fra om programbyttet før versjonen tas i bruk', () => {
    const g = gjenkjenning(ppenFil(), ocadFil(), new Map())

    expect(g.formatbytte).toEqual({ fra: 'ppen', til: 'ocad' })
    expect(g.omkoblet).toBe(4)
    expect(g.mister).toEqual([])
  })

  it('navngir postene med feltarbeid som ikke er med videre', () => {
    const før = ppenFil(
      '<control id="31" kind="normal"><location x="900" y="900"/><code>45</code></control>',
    )
    const statuses = new Map([status('pp:31', { state: 'utsatt' })])
    const g = gjenkjenning(før, ocadFil(), statuses)

    expect(g.mister.map((c) => c.code)).toEqual(['45'])
  })

  it('teller ikke en post ingen har rørt som tap', () => {
    // Posten forsvinner, men det er ingenting å miste på den.
    const før = ppenFil(
      '<control id="31" kind="normal"><location x="900" y="900"/><code>45</code></control>',
    )
    const urørt = new Map([status('pp:31', { state: 'planlagt' })])

    expect(gjenkjenning(før, ocadFil(), urørt).mister).toEqual([])
  })

  it('kjenner igjen løypa på klassene når id-en ikke følger med', () => {
    // Purple Pen kaller løypa «1» etter rekkefølgen, OCAD etter hodet i
    // parameterstrengen. Navnet — klassen — er det eneste som er igjen, og uten
    // det ville hver løype sett ut som at den var borte og en ny var kommet.
    const { courses } = diffCourses(ppenFil(), ocadFil())
    expect(courses.map((c) => c.kind)).toEqual([])
  })
})

describe('ny versjon fra samme program', () => {
  it('kobler ingenting om når id-ene er de samme', () => {
    const { flyttet, forsvunnet } = kobleOm(ppenFil(), ppenFil())
    expect(flyttet.size).toBe(0)
    expect(forsvunnet).toEqual([])
  })

  it('melder ikke programbytte', () => {
    expect(gjenkjenning(ppenFil(), ppenFil(), new Map()).formatbytte).toBeUndefined()
  })
})

describe('post som får ny kode i OCAD', () => {
  /**
   * I OCAD er postkoden alt posten har å hete seg, så en kode rettet i felt gir
   * posten et nytt navn i fila. Feltarbeidet henger på det navnet, og må flytte
   * med — ellers ville akkurat den posten mistet avkryssingene sine av at noen
   * rettet enhetstallet.
   *
   * Postene pares mot løypa slik vi ventet at fila skulle bli, ikke mot den som
   * gjaldt før rettelsene. Forskjellen er hele poenget: en post kan være både
   * flyttet og omkodet i samme slengen, og da ligger den for langt unna sitt
   * gamle sted til å kjennes igjen på posisjon.
   */
  const gammel: EventData = {
    title: 'Sommercup',
    mapFile: 'vestheiene.ocd',
    mapScale: 10000,
    controls: [
      {
        id: 'ocad:31',
        kind: 'normal',
        code: '31',
        x: 100,
        y: 100,
        descriptions: [],
      },
    ],
    courses: [],
  }

  /** Fila etter skrivingen: posten heter 45 og står der den ble dratt. */
  const fraFil = (over: Partial<EventData['controls'][number]> = {}): EventData => ({
    ...gammel,
    controls: [{ ...gammel.controls[0], id: 'ocad:45', code: '45', ...over }],
  })

  const status = (over: Partial<ControlStatus> = {}) =>
    new Map([
      [
        'ocad:31',
        { controlId: 'ocad:31', state: 'utsatt' as const, code: '45', ...over },
      ],
    ])

  it('kobler feltarbeidet over på den nye koden', () => {
    const forventet = medFeltendringer(gammel, status())
    const { flyttet } = kobleOm(forventet, fraFil())

    expect(Object.fromEntries(flyttet)).toEqual({ 'ocad:31': 'ocad:45' })
  })

  it('finner posten selv når den er flyttet langt i samme slengen', () => {
    // 50 mm på 1:10 000 er 500 meter — langt utenfor grensen to naboposter
    // kjennes igjen på. Mot forventningen er avstanden likevel null.
    const flyttetLangt = status({ adjusted: { x: 150, y: 150 } })
    const forventet = medFeltendringer(gammel, flyttetLangt)
    const fil = fraFil({ x: 150, y: 150 })

    expect(Object.fromEntries(kobleOm(forventet, fil).flyttet)).toEqual({
      'ocad:31': 'ocad:45',
    })
    // Mot løypa som gjaldt før rettelsene ville den vært ugjenkjennelig, og
    // avkryssingene hadde blitt liggende igjen på et navn ingen løype bruker.
    expect(kobleOm(gammel, fil).flyttet.size).toBe(0)
  })

  it('kobler ingenting om når fila ikke kunne ta den nye koden', () => {
    // Koden ble avvist — for mange tegn, eller opptatt av en post som beholder
    // den. Fila står med 31, og da skal feltarbeidet bli stående der også.
    const forventet = medFeltendringer(gammel, status())
    const uendretFil: EventData = { ...gammel }

    expect(kobleOm(forventet, uendretFil).flyttet.size).toBe(0)
  })
})
