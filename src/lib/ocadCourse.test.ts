import { describe, expect, it } from 'vitest'
import { dag2Ocad } from '../test/dag2Ocad'
import {
  er2004Nummerert,
  hasCourses,
  parseOcadCourses,
  type OcadFileLike,
  type ParameterString,
} from './ocadCourse'

const SYM_START = 701000
const SYM_CONTROL = 703000
const SYM_FINISH = 706000

/**
 * OCAD legger postbeskrivelsen i objektstrengen, med tabulator mellom feltene
 * og feltkoden som første tegn: `a31` er postkode 31, `d1.010` er kolonne D.
 */
function postObjekt(
  felt: Record<string, string>,
  x: number,
  y: number,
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

function fil(over: Partial<OcadFileLike> = {}): OcadFileLike {
  return {
    objects: [],
    parameterStrings: {},
    getCrs: () => ({ easting: 0, northing: 0, scale: 10000, code: null, name: null }),
    ...over,
  }
}

describe('postbeskrivelser fra OCAD', () => {
  const les = (felt: Record<string, string>) =>
    parseOcadCourses(
      fil({ objects: [postObjekt({ a: '31', Y: 'c', ...felt }, 100, 100)] }),
    ).controls[0].descriptions.map((d) => `${d.box}:${d.ref}`)

  it('fjerner utfyllingsnullene i symbolnummeret', () => {
    // Ledende null betyr «ingen retning»: de to siste sifrene er nummeret.
    expect(les({ d: '1.010' })).toEqual(['D:1.10'])
    expect(les({ d: '2.001' })).toEqual(['D:2.1'])
    expect(les({ f: '10.002' })).toEqual(['F:10.2'])
  })

  it('leser himmelretningen ut av de to siste sifrene', () => {
    // Første siffer er symbolnummeret, de to siste er retningskoden.
    expect(les({ g: '12.208' })).toEqual(['G:12.2NE'])
    expect(les({ g: '12.101' })).toEqual(['G:12.1N'])
    expect(les({ c: '0.203' })).toEqual(['C:0.2S'])
  })

  it('kjenner alle åtte retningskodene', () => {
    const forventet: Record<string, string> = {
      '01': 'N',
      '02': 'W',
      '03': 'S',
      '04': 'E',
      '05': 'NW',
      '06': 'SW',
      '07': 'SE',
      '08': 'NE',
    }
    for (const [kode, retning] of Object.entries(forventet)) {
      expect(les({ g: `12.1${kode}` })).toEqual([`G:12.1${retning}`])
    }
  })

  it('beholder symbolet når retningskoden er ukjent', () => {
    // Feil retning er verre enn ingen: symbolet er uansett riktig.
    expect(les({ g: '12.199' })).toEqual(['G:12.1'])
  })

  it('lar en kode som ikke har formen stå urørt', () => {
    expect(les({ d: 'noe' })).toEqual(['D:noe'])
  })

  it('leser kolonnene i normens rekkefølge', () => {
    expect(les({ c: '0.101', d: '2.004', e: '8.004', g: '12.008' })).toEqual([
      'C:0.1N',
      'D:2.4',
      'E:8.4',
      'G:12.8',
    ])
  })
})

describe('poster og løyper', () => {
  const objekter = [
    postObjekt({ a: 'S1', Y: 's' }, 0, 0, SYM_START),
    postObjekt({ a: '31', Y: 'c', d: '1.010' }, 300, 0),
    postObjekt({ a: '32', Y: 'c', d: '2.004' }, 300, 400),
    postObjekt({ a: 'M1', Y: 'f' }, 0, 400, SYM_FINISH),
  ]
  const løype = ps('1', [
    ['s', 'S1'],
    ['c', '31'],
    ['c', '32'],
    ['f', 'M1'],
  ])

  it('skiller start, poster og mål', () => {
    const ev = parseOcadCourses(fil({ objects: objekter }))
    expect(ev.controls.map((c) => c.kind)).toEqual([
      'start',
      'normal',
      'normal',
      'finish',
    ])
    // Start og mål har ingen postkode å vise for løperen.
    expect(ev.controls[0].code).toBeUndefined()
    expect(ev.controls[1].code).toBe('31')
  })

  it('regner om koordinatene fra hundredels millimeter', () => {
    const ev = parseOcadCourses(fil({ objects: objekter }))
    expect(ev.controls[1].x).toBe(300)
    expect(ev.controls[1].y).toBe(0)
  })

  it('leser løypa i den rekkefølgen den skal løpes', () => {
    const ev = parseOcadCourses(
      fil({ objects: objekter, parameterStrings: { '2': [løype] } }),
    )
    expect(ev.courses).toHaveLength(1)
    expect(ev.courses[0].controlIds).toEqual([
      'ocad:S1',
      'ocad:31',
      'ocad:32',
      'ocad:M1',
    ])
  })

  it('regner løypelengden i meter etter målestokken', () => {
    // Strekkene er 300, 400 og 300 mm. På 1:10 000 blir det 10 000 m.
    const ev = parseOcadCourses(
      fil({ objects: objekter, parameterStrings: { '2': [løype] } }),
    )
    expect(ev.courses[0].lengthM).toBe(10000)
  })

  it('måler langs strekkene, ikke i luftlinje fra start til mål', () => {
    const rett = ps('1', [['s', 'S1'], ['f', 'M1']])
    const ev = parseOcadCourses(
      fil({ objects: objekter, parameterStrings: { '2': [rett] } }),
    )
    // S1 (0,0) til M1 (0,400) er 400 mm, altså 4 000 m.
    expect(ev.courses[0].lengthM).toBe(4000)
  })

  it('hopper over postkoder som ikke finnes', () => {
    const medUkjent = ps('1', [
      ['s', 'S1'],
      ['c', 'finnes-ikke'],
      ['f', 'M1'],
    ])
    const ev = parseOcadCourses(
      fil({ objects: objekter, parameterStrings: { '2': [medUkjent] } }),
    )
    expect(ev.courses[0].controlIds).toEqual(['ocad:S1', 'ocad:M1'])
  })

  it('gir løypene navn fra klassene som bruker dem', () => {
    const ev = parseOcadCourses(
      fil({
        objects: objekter,
        parameterStrings: {
          '2': [ps('1', [['s', 'S1'], ['f', 'M1']])],
          '3': [ps('H21', [['c', '1']]), ps('D21', [['c', '1']])],
        },
      }),
    )
    // Flere klasser på samme løype settes sammen.
    expect(ev.courses[0].name).toBe('H21, D21')
    // Og står hver for seg, til arrangørsystemet.
    expect(ev.courses[0].klasser).toEqual(['H21', 'D21'])
  })

  it('sorterer løypene på løypas egen id, ikke på klassenavnet', () => {
    // Navnet er klassen løypa kjøres for. En sortering på det ville stokket
    // nedtrekket i appen etter første bokstav i «H21» og «D15-16» — en
    // rekkefølge ingen har bestemt. Id-en er den løypeleggeren selv la inn.
    const ev = parseOcadCourses(
      fil({
        objects: objekter,
        parameterStrings: {
          '2': [
            ps('2', [['s', 'S1'], ['f', 'M1']]),
            ps('1', [['s', 'S1'], ['f', 'M1']]),
          ],
          '3': [ps('Åpen 3', [['c', '2']]), ps('Blå', [['c', '1']])],
        },
      }),
    )
    expect(ev.courses.map((c) => c.name)).toEqual(['Blå', 'Åpen 3'])
  })

  it('teller id-ene som tall, så løype 10 kommer etter løype 9', () => {
    const ev = parseOcadCourses(
      fil({
        objects: objekter,
        parameterStrings: {
          '2': [
            ps('10', [['s', 'S1'], ['f', 'M1']]),
            ps('9', [['s', 'S1'], ['f', 'M1']]),
          ],
        },
      }),
    )
    expect(ev.courses.map((c) => c.id)).toEqual(['9', '10'])
  })

  it('henter arrangementsnavn og kartfil fra parameterstrengene', () => {
    const ev = parseOcadCourses(
      fil({
        objects: objekter,
        parameterStrings: {
          '1031': [ps('', [['e', 'Sørlandsgaloppen']])],
          '8': [ps('vestheiene.ocd', [])],
        },
      }),
    )
    expect(ev.title).toBe('Sørlandsgaloppen')
    expect(ev.mapFile).toBe('vestheiene.ocd')
  })

  it('tar med alle bakgrunnskartene løypefila viser til', () => {
    // OCAD tillater flere, og da er ikke det første nødvendigvis kartet
    // brukeren har — hen må få velge, og da må alle være lest.
    const ev = parseOcadCourses(
      fil({
        objects: objekter,
        parameterStrings: {
          '8': [
            ps('vestheiene.ocd', []),
            ps('vestheiene sprint.ocd', []),
            // Samme kart en gang til, som et eget utsnitt: ikke et nytt valg.
            ps('vestheiene.ocd', []),
          ],
        },
      }),
    )
    expect(ev.mapFiles).toEqual(['vestheiene.ocd', 'vestheiene sprint.ocd'])
    expect(ev.mapFile).toBe('vestheiene.ocd')
  })

  it('bruker et rimelig navn når fila ikke oppgir noe', () => {
    const ev = parseOcadCourses(fil({ objects: objekter }))
    expect(ev.title).toBe('OCAD-løyper')
    expect(ev.mapFile).toBe('')
    expect(ev.mapFiles).toEqual([])
  })

  it('tar målestokken fra kartets koordinatsystem', () => {
    const ev = parseOcadCourses(
      fil({
        objects: objekter,
        getCrs: () => ({ easting: 0, northing: 0, scale: 7500 }),
      }),
    )
    expect(ev.mapScale).toBe(7500)
  })
})

describe('strekk fra OCAD', () => {
  const SYM_FORBINDELSE = 705000
  const SYM_MERKET = 707000

  const objekter = [
    postObjekt({ a: 'S1', Y: 's' }, 0, 0, SYM_START),
    postObjekt({ a: '31', Y: 'c' }, 300, 0),
    postObjekt({ a: '32', Y: 'c' }, 300, 400),
    postObjekt({ a: 'M1', Y: 'f' }, 0, 400, SYM_FINISH),
  ]
  const løype = ps('1', [
    ['s', 'S1'],
    ['c', '31'],
    ['c', '32'],
    ['f', 'M1'],
  ])

  /** En linje slik OCAD lagrer den: ledetekst, så feltene, i hundredels mm. */
  const linje = (
    streng: string,
    punkter: [number, number][],
    sym = SYM_FORBINDELSE,
  ) => ({
    sym,
    objectString: streng,
    coordinates: punkter.map(([x, y]) => [x * 100, y * 100]),
  })

  /** Symboltabellen, der merket løype kjennes på csObjType 3. */
  const symboler = [
    { symNum: SYM_FORBINDELSE, csMode: 0, csObjType: 0 },
    { symNum: SYM_MERKET, csMode: 1, csObjType: 3 },
  ]

  it('leser knekkpunktene fra forbindelseslinja', () => {
    const ev = parseOcadCourses(
      fil({
        objects: [
          ...objekter,
          linje('1\tfS1\tt31', [
            [20, 5],
            [150, 90],
            [280, 5],
          ]),
        ],
        parameterStrings: { '2': [løype] },
      }),
    )
    expect(ev.legs).toHaveLength(1)
    expect(ev.legs![0]).toMatchObject({
      fromId: 'ocad:S1',
      toId: 'ocad:31',
      courseId: '1',
      merking: 'ingen',
    })
    // Endene er OCADs egen innkorting mot symbolene, og skal ikke bli knekk.
    expect(ev.legs![0].bends).toEqual([{ x: 150, y: 90 }])
  })

  it('holder forbindelseslinjer fra ulike løyper fra hverandre', () => {
    const ev = parseOcadCourses(
      fil({
        objects: [
          ...objekter,
          linje('1\tfS1\tt31', [
            [20, 5],
            [150, 90],
            [280, 5],
          ]),
          linje('2\tfS1\tt31', [
            [20, 5],
            [150, -90],
            [280, 5],
          ]),
        ],
        parameterStrings: { '2': [løype] },
      }),
    )
    expect(ev.legs!.map((l) => l.courseId)).toEqual(['1', '2'])
    expect(ev.legs![1].bends).toEqual([{ x: 150, y: -90 }])
  })

  it('kjenner igjen merket løype på symbolets rolle, ikke på nummeret', () => {
    const ev = parseOcadCourses(
      fil({
        objects: [...objekter, linje('1\tfS1\tt31', [[20, 0], [280, 0]], SYM_MERKET)],
        symbols: symboler,
        parameterStrings: { '2': [løype] },
      }),
    )
    expect(ev.legs![0].merking).toBe('hele')
  })

  it('kobler en fritegnet merket løype til strekket den går mellom', () => {
    // OCAD lar løypeleggeren tegne merkinga som en egen strek, uten postene i
    // objektstrengen. Da må endene fortelle hvilket strekk det er.
    const ev = parseOcadCourses(
      fil({
        objects: [
          ...objekter,
          linje('', [
            [2, 0],
            [150, 60],
            [298, 0],
          ], SYM_MERKET),
        ],
        symbols: symboler,
        parameterStrings: { '2': [løype] },
      }),
    )
    expect(ev.legs).toHaveLength(1)
    expect(ev.legs![0]).toMatchObject({
      fromId: 'ocad:S1',
      toId: 'ocad:31',
      merking: 'hele',
    })
    expect(ev.legs![0].bends).toEqual([{ x: 150, y: 60 }])
  })

  it('merker bare den delen av strekket snitslinga dekker', () => {
    const ev = parseOcadCourses(
      fil({
        objects: [
          ...objekter,
          linje('', [
            [2, 0],
            [120, 0],
          ], SYM_MERKET),
        ],
        symbols: symboler,
        parameterStrings: { '2': [løype] },
      }),
    )
    expect(ev.legs![0]).toMatchObject({
      fromId: 'ocad:S1',
      toId: 'ocad:31',
      merking: 'første-del',
    })
    expect(ev.legs![0].merkeSkille).toEqual({ x: 120, y: 0 })
  })

  it('lar en snitslet strek som ikke ender ved noen post være', () => {
    const ev = parseOcadCourses(
      fil({
        objects: [
          ...objekter,
          linje('', [
            [1000, 1000],
            [1100, 1100],
          ], SYM_MERKET),
        ],
        symbols: symboler,
        parameterStrings: { '2': [løype] },
      }),
    )
    expect(ev.legs).toHaveLength(0)
  })

  it('måler løypelengden om knekken', () => {
    const uten = parseOcadCourses(
      fil({ objects: objekter, parameterStrings: { '2': [løype] } }),
    )
    const med = parseOcadCourses(
      fil({
        objects: [
          ...objekter,
          linje('1\tfS1\tt31', [
            [20, 5],
            [150, 200],
            [280, 5],
          ]),
        ],
        parameterStrings: { '2': [løype] },
      }),
    )
    expect(med.courses[0].lengthM).toBeGreaterThan(uten.courses[0].lengthM)
  })
})

describe('hasCourses', () => {
  it('kjenner igjen en fil med løypeoppsett', () => {
    expect(hasCourses(fil({ objects: [postObjekt({ a: '31' }, 0, 0)] }))).toBe(true)
  })

  it('sier nei til et kart uten løyper', () => {
    const kartobjekter = [{ sym: 501000, coordinates: [[0, 0]] }]
    expect(hasCourses(fil({ objects: kartobjekter }))).toBe(false)
  })
})

describe('utskriftsmålestokk fra OCAD', () => {
  it('leses fra utskriftsparametrene (type 1026, felt a)', () => {
    const ev = parseOcadCourses(
      fil({
        objects: [postObjekt({ a: '31', Y: 'c' }, 100, 100)],
        // OCAD skriver målestokken med desimaler.
        parameterStrings: { '1026': [ps('', [['a', '7500.00']])] },
      }),
    )
    // Kartet er 1:10 000, men løypene trykkes i 1:7 500 — og det er
    // utskriftsmålestokken postringene skal måles opp etter.
    expect(ev.mapScale).toBe(10000)
    expect(ev.printScale).toBe(7500)
  })

  it('lar den stå tom når fila ikke har utskriftsparametre', () => {
    const ev = parseOcadCourses(
      fil({ objects: [postObjekt({ a: '31', Y: 'c' }, 100, 100)] }),
    )
    expect(ev.printScale).toBeUndefined()
  })

  it('overser en tom eller ugyldig målestokk', () => {
    const ev = parseOcadCourses(
      fil({
        objects: [postObjekt({ a: '31', Y: 'c' }, 100, 100)],
        parameterStrings: { '1026': [ps('', [['a', '0']])] },
      }),
    )
    expect(ev.printScale).toBeUndefined()
  })
})

describe('annet løypepåtrykk fra OCAD', () => {
  it('kjenner igjen symbolene på navnet, og leser vinkelen i tideler av grader', () => {
    const ev = parseOcadCourses(
      fil({
        symbols: [
          { symNum: 710100, type: 1, description: 'Crossing point' },
          { symNum: 709000, type: 3, description: 'Forbudt område' },
          { symNum: 705000, type: 2, description: 'Course line' },
        ],
        objects: [
          { sym: 710100, coordinates: [[8487, 351]], ang: -1406 },
          { sym: 709000, coordinates: [[0, 0], [1000, 0], [1000, 1000]] },
          { sym: 705000, coordinates: [[0, 0], [1000, 0]] },
        ],
      }),
    )
    expect(ev.symboler).toEqual([
      { art: 'kryssingspunkt', punkter: [{ x: 84.87, y: 3.51 }], vinkel: -140.6 },
      {
        art: 'forbudt-område',
        punkter: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
      },
    ])
  })
})

describe('den ekte løypefila fra Sørlandsgaloppen dag 2', () => {
  // Strengene i `dag2Ocad` er avskrift av fila, se src/test/dag2Ocad.ts.
  const ev = parseOcadCourses(dag2Ocad())
  const uten = (over: Partial<OcadFileLike>) => parseOcadCourses({ ...dag2Ocad(), ...over })

  it('leser alle løypene med poster i rekkefølge, uten den merkede delen som post', () => {
    expect(ev.courses).toHaveLength(18)
    const løype16 = ev.courses.find((c) => c.id === '16')!
    expect(løype16.controlIds).toEqual(
      ['S1', '51', '52', '57', '82', '81', '55', '56', '48', '166', '100', 'M1'].map(
        (k) => `ocad:${k}`,
      ),
    )
  })

  it('gir løypene navn fra klassene', () => {
    expect(ev.courses.find((c) => c.id === '1')!.name).toBe('H21')
    expect(ev.courses.find((c) => c.id === '3')!.klasser).toEqual(['H17-20', 'H 35'])
  })

  it('kaller ikke løypene «T1» når fila ikke har klasser', () => {
    // `mT1` er den merkede delen inn mot mål. Lest som løypenavn het alle
    // atten løypene «T1» i en fil uten klasser — en treningsfil, typisk — og
    // IOF-eksporten fikk atten like `Course/Name`.
    const utenKlasser = uten({
      parameterStrings: { ...dag2Ocad().parameterStrings, '3': [] },
    })
    expect(utenKlasser.courses.map((c) => c.name)).toEqual(
      Array.from({ length: 18 }, (_, i) => String(i + 1)),
    )
  })

  it('fester den merkede delen på strekket inn til mål, i hver løype', () => {
    // Merkeobjektet heter «20T1»: OCADs løpenummer og koden, ikke en løype.
    // Lest som løype-id passet det ingen, og fila ga ingen merkede strekk.
    const merkede = ev.legs!.filter((l) => l.merking !== 'ingen')
    expect(merkede).toHaveLength(18)
    for (const leg of merkede) {
      expect(leg).toMatchObject({ fromId: 'ocad:100', toId: 'ocad:M1', merking: 'hele' })
    }
    expect(merkede.map((l) => Number(l.courseId)).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 18 }, (_, i) => i + 1),
    )
  })

  it('merker bare løypene som viser til den merkede delen', () => {
    const fil = dag2Ocad()
    const løyper = fil.parameterStrings['2']!.map((l) =>
      l._first === '7' ? { ...l, _pairs: l._pairs!.filter((p) => p.code !== 'm') } : l,
    )
    const lest = uten({ parameterStrings: { ...fil.parameterStrings, '2': løyper } })
    const merkede = lest.legs!.filter((l) => l.merking !== 'ingen')
    expect(merkede).toHaveLength(17)
    expect(merkede.some((l) => l.courseId === '7')).toBe(false)
  })

  it('leser beskrivelsene som 2024-nummerering, uten å løfte dem fra 2004', () => {
    expect(er2004Nummerert(dag2Ocad())).toBe(false)
    const post = (kode: string) => ev.controls.find((c) => c.id === `ocad:${kode}`)!
    // g12.107 er «sørøstre side» i 2024, og skal stå som den er.
    expect(post('54').descriptions).toEqual([
      { box: 'D', ref: '1.10' },
      { box: 'G', ref: '12.1SE' },
    ])
    // g12.014 er «mellom».
    expect(ev.controls.some((c) => c.descriptions.some((d) => d.ref === '12.14'))).toBe(true)
  })

  it('tar tittel, kart og utskriftsmålestokk fra fila', () => {
    expect(ev.title).toBe('Mellomdistanse 4. juli')
    expect(ev.mapFiles).toEqual(['Hæstad Åmland Eidjord 2025 v012.ocd'])
    expect(ev.printScale).toBe(6000)
  })
})

describe('2004- og 2024-nummerering', () => {
  const post = (felt: Record<string, string>) =>
    parseOcadCourses(
      fil({
        objects: [
          postObjekt({ a: 'S1', Y: 's' }, 0, 0, SYM_START),
          postObjekt({ a: '31', Y: 'c', ...felt }, 300, 0),
          postObjekt({ a: '32', Y: 'c', d: '5.023' }, 300, 400),
        ],
        parameterStrings: { '2': [ps('1', [['s', 'S1'], ['c', '31'], ['c', '32']])] },
      }),
    ).controls

  it('lar forbudt område og jernbane stå i en fil som følger 2024', () => {
    // Uten løftet fra 2004 ville d5.023 blitt 5.21, «passasje gjennom bygning».
    const [, p31, p32] = post({ d: '5.024', g: '12.107' })
    expect(p31!.descriptions).toEqual([
      { box: 'D', ref: '5.24' },
      { box: 'G', ref: '12.1SE' },
    ])
    expect(p32!.descriptions).toEqual([{ box: 'D', ref: '5.23' }])
  })

  it('løfter hele fila når en post har plasseringen i gruppe 11', () => {
    // g11.x finnes bare i 2004-normen, så fila er nummerert etter den — også
    // postene som ikke selv bruker kolonne G.
    const [, p31, p32] = post({ g: '11.103' })
    expect(p31!.descriptions).toEqual([{ box: 'G', ref: '12.1S' }])
    expect(p32!.descriptions).toEqual([{ box: 'D', ref: '5.21' }])
  })

  it('regner en fil uten kolonne G og H som 2024', () => {
    const [, , p32] = post({ d: '1.010' })
    expect(p32!.descriptions).toEqual([{ box: 'D', ref: '5.23' }])
  })
})

describe('merket del av løypa, vist til fra løypestrengen', () => {
  const SYM_MERKET = 707000
  const poster = [
    postObjekt({ a: 'S1', Y: 's' }, 0, 0, SYM_START),
    postObjekt({ a: '31', Y: 'c' }, 300, 0),
    postObjekt({ a: 'M1', Y: 'f' }, 300, 400, SYM_FINISH),
  ]
  const merke = (punkter: [number, number][]) => ({
    sym: SYM_MERKET,
    objectString: '20T1\tYm\taT1',
    coordinates: punkter.map(([x, y]) => [x * 100, y * 100]),
  })
  const les = (punkter: [number, number][], ekstra: OcadFileLike['objects'] = []) =>
    parseOcadCourses(
      fil({
        objects: [...poster, merke(punkter), ...ekstra],
        parameterStrings: {
          '2': [ps('1', [['s', 'S1'], ['c', '31'], ['m', 'T1'], ['f', 'M1']])],
        },
      }),
    )

  it('kjenner igjen merkeobjektet på Ym, uten symboltabell', () => {
    const ev = les([
      [300, 5],
      [300, 395],
    ])
    expect(ev.legs).toEqual([
      { fromId: 'ocad:31', toId: 'ocad:M1', courseId: '1', bends: [], merking: 'hele' },
    ])
  })

  it('merker bare innløpet når linja begynner ute på strekket', () => {
    const ev = les([
      [300, 250],
      [300, 395],
    ])
    expect(ev.legs![0]).toMatchObject({
      fromId: 'ocad:31',
      toId: 'ocad:M1',
      merking: 'siste-del',
      merkeSkille: { x: 300, y: 250 },
    })
  })

  it('holder seg til strekket løypa peker ut, selv om linja ligger nær en annen post', () => {
    // Linja begynner ved start, men løypa sier at den ligger mellom 31 og mål.
    const ev = les([
      [2, 2],
      [300, 395],
    ])
    expect(ev.legs![0]).toMatchObject({ fromId: 'ocad:31', toId: 'ocad:M1' })
  })

  it('beholder knekkene på forbindelseslinja når hele strekket er merket', () => {
    const ev = les(
      [
        [300, 5],
        [300, 395],
      ],
      [
        {
          sym: 705000,
          objectString: '1\tf31\ttM1',
          coordinates: [
            [30000, 500],
            [35000, 20000],
            [30000, 39500],
          ],
        },
      ],
    )
    expect(ev.legs).toEqual([
      {
        fromId: 'ocad:31',
        toId: 'ocad:M1',
        courseId: '1',
        bends: [{ x: 350, y: 200 }],
        merking: 'hele',
      },
    ])
  })
})
