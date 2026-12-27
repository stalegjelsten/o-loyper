import { describe, expect, it } from 'vitest'
import {
  avrundetRektangel,
  beskrivelsesKolonnerFraBredde,
  bildehjørne,
  eksempelløper,
  ellipsePunkter,
  erstattTekstmakroer,
  fargeHex,
  flyttHvittFelt,
  hexTilFarge,
  hvitfeltRinger,
  hvittUtenfor,
  fjernPunkt,
  justerKropp,
  mellompunkter,
  målLinje,
  naboer,
  parallellLinje,
  settInnPunkt,
  snappBoks,
  tekstIKartet,
  kropphåndtakPunkt,
  nøkkelhull,
  objektfarge,
  rektangel,
  ALLE_POSTER,
  løypeplassering,
  løyperForNyttObjekt,
  objekterIVisningen,
  iKartvinduet,
  objekterIRamme,
  flyttILaget,
  tegnelag,
  tegnerekkefølge,
} from './layoutverktoy'
import type { Kartobjekt } from './types'

describe('layoutfarger', () => {
  it('leser Purple Pens navn og CMYK', () => {
    expect(objektfarge('black')).toBe('#000000')
    expect(objektfarge(undefined)).toBe('#b0009e')
    expect(objektfarge('0,1,1,0')).toBe('rgb(255, 0, 0)')
  })

  it('går fram og tilbake mellom fargevelger og CMYK', () => {
    expect(hexTilFarge('#ff0000')).toBe('0,1,1,0')
    expect(hexTilFarge('#000000')).toBe('black')
    expect(fargeHex(hexTilFarge('#0080ff'))).toBe('#0080ff')
    expect(fargeHex('purple')).toBe('#b0009e')
  })
})

describe('hvitt felt utenfor et område', () => {
  const indre = rektangel({ x: 10, y: 10 }, { x: 20, y: 20 })
  const ytre = { minX: 0, minY: 0, maxX: 100, maxY: 100 }

  it('lager én ring Purple Pen kan lagre, og finner hullet igjen', () => {
    const felt = hvittUtenfor(indre, ytre)
    const delt = nøkkelhull(felt)!
    expect(delt.indre).toHaveLength(4)
    expect(delt.ytre).toHaveLength(4)
    expect(hvitfeltRinger(felt)).toHaveLength(2)
    expect(hvitfeltRinger(felt)[0]).toEqual(delt.ytre)
  })

  it('lar en vanlig flate være én ring', () => {
    expect(nøkkelhull(indre)).toBeNull()
    expect(hvitfeltRinger(indre)).toEqual([indre])
  })

  it('går hver sin vei rundt, så bare mellomrommet fylles', () => {
    const { indre: i, ytre: y } = nøkkelhull(hvittUtenfor(indre, ytre))!
    const areal = (r: { x: number; y: number }[]) =>
      r.reduce((s, a, n) => {
        const b = r[(n + 1) % r.length]!
        return s + a.x * b.y - b.x * a.y
      }, 0)
    expect(Math.sign(areal(i))).toBe(-Math.sign(areal(y)))
  })

  it('flytter hullet og lar ytterkanten stå', () => {
    const flyttet = nøkkelhull(flyttHvittFelt(hvittUtenfor(indre, ytre), 5, 0))!
    expect(Math.min(...flyttet.indre.map((p) => p.x))).toBe(15)
    expect(Math.min(...flyttet.ytre.map((p) => p.x))).toBe(0)
  })
})

describe('utsnittet som dras i hjørner og kanter', () => {
  const b = { minX: 0, minY: 0, maxX: 100, maxY: 50 }

  it('setter knottene i hjørnene og midt på kantene', () => {
    expect(kropphåndtakPunkt(b, 'nv')).toEqual({ x: 0, y: 50 })
    expect(kropphåndtakPunkt(b, 'sø')).toEqual({ x: 100, y: 0 })
    expect(kropphåndtakPunkt(b, 'n')).toEqual({ x: 50, y: 50 })
    expect(kropphåndtakPunkt(b, 'v')).toEqual({ x: 0, y: 25 })
  })

  it('en kant flytter bare sin egen akse', () => {
    expect(justerKropp(b, 'ø', { x: 120, y: 999 })).toEqual({ ...b, maxX: 120 })
    expect(justerKropp(b, 's', { x: 999, y: -10 })).toEqual({ ...b, minY: -10 })
  })

  it('et hjørne flytter begge', () => {
    expect(justerKropp(b, 'nv', { x: 10, y: 40 })).toEqual({ minX: 10, minY: 0, maxX: 100, maxY: 40 })
  })

  it('vrenges ikke når en kant dras forbi den andre', () => {
    expect(justerKropp(b, 'v', { x: 150, y: 0 }, 5)).toEqual({ ...b, minX: 95 })
    expect(justerKropp(b, 'n', { x: 0, y: -20 }, 5)).toEqual({ ...b, maxY: 5 })
  })
})

describe('bilder som dras i hjørnet', () => {
  // Et bilde 40 bredt og 20 høyt, med nedre venstre hjørne fast.
  const fast = { x: 0, y: 0 }
  const gammelt = { x: 40, y: 20 }

  it('beholder forholdet når pekeren dras bare bortover', () => {
    expect(bildehjørne(fast, gammelt, { x: 80, y: 20 })).toEqual({ x: 80, y: 40 })
  })

  it('følger den retningen pekeren er lengst unna i', () => {
    expect(bildehjørne(fast, gammelt, { x: 50, y: 60 })).toEqual({ x: 120, y: 60 })
    expect(bildehjørne(fast, gammelt, { x: 30, y: 5 })).toEqual({ x: 30, y: 15 })
  })

  it('går over til den andre sida når pekeren gjør det', () => {
    expect(bildehjørne(fast, gammelt, { x: -20, y: 5 })).toEqual({ x: -20, y: 10 })
  })

  it('lar et bilde uten bredde eller høyde følge pekeren', () => {
    expect(bildehjørne(fast, { x: 0, y: 20 }, { x: 7, y: 9 })).toEqual({ x: 7, y: 9 })
  })
})


describe('punktene i flater og linjer', () => {
  const firkant = rektangel({ x: 0, y: 0 }, { x: 10, y: 10 })

  it('gir et midtpunkt på hver kant, også den som lukker flaten', () => {
    const m = mellompunkter(firkant, true)
    expect(m).toHaveLength(4)
    expect(m[3]).toEqual({ etter: 3, punkt: { x: 0, y: 5 } })
    expect(mellompunkter(firkant, false)).toHaveLength(3)
  })

  it('setter inn et punkt etter det gitte', () => {
    const ny = settInnPunkt(firkant, 3, { x: -2, y: 5 })
    expect(ny).toHaveLength(5)
    expect(ny[4]).toEqual({ x: -2, y: 5 })
  })

  it('gir ingen knott på broen i et nøkkelhull, og lar det henge sammen', () => {
    const ytre = { minX: -100, minY: -100, maxX: 100, maxY: 100 }
    const felt = hvittUtenfor(firkant, ytre)
    const m = mellompunkter(felt, true)
    // Fire kanter i hullet og fire i ytterkanten, ingen over broen.
    expect(m).toHaveLength(8)
    for (const { etter, punkt } of m) {
      const delt = nøkkelhull(settInnPunkt(felt, etter, punkt))
      expect(delt).not.toBeNull()
    }
    const iHullet = m[0]!
    const delt = nøkkelhull(settInnPunkt(felt, iHullet.etter, iHullet.punkt))!
    expect(delt.indre).toHaveLength(5)
    expect(delt.ytre).toHaveLength(4)
  })

  it('tar bort et punkt bare når det er nok igjen', () => {
    const femkant = settInnPunkt(firkant, 0, { x: 5, y: -2 })
    expect(fjernPunkt(femkant, 1, true)).toEqual(firkant)
    expect(fjernPunkt(rektangel({ x: 0, y: 0 }, { x: 1, y: 1 }).slice(0, 3), 0, true)).toBeNull()
    expect(fjernPunkt([{ x: 0, y: 0 }, { x: 1, y: 1 }], 0, false)).toBeNull()
  })

  it('tar ikke bort broen i et nøkkelhull', () => {
    const felt = hvittUtenfor(settInnPunkt(firkant, 0, { x: 5, y: -2 }), {
      minX: -100, minY: -100, maxX: 100, maxY: 100,
    })
    expect(fjernPunkt(felt, 0, true)).toBeNull()
    const uten = fjernPunkt(felt, 1, true)
    expect(uten && nøkkelhull(uten)?.indre).toHaveLength(4)
  })

  it('finner naboene, rundt for en flate', () => {
    expect(naboer(firkant, 0, true)).toEqual([firkant[3], firkant[1]])
    expect(naboer(firkant, 0, false)).toEqual([firkant[1]])
  })
})

describe('avrundetRektangel, ellipsePunkter, parallellLinje', () => {
  it('lager skarpt rektangel når radius er 0 og avrundet når radius > 0', () => {
    const skarp = avrundetRektangel(0, 0, 10, 10, 0)
    expect(skarp).toHaveLength(5)
    const rund = avrundetRektangel(0, 0, 10, 10, 2, 4)
    expect(rund.length).toBeGreaterThan(16)
    expect(rund[0]).toEqual(rund.at(-1))
    // Ingen punkter i den avrundede ramma når helt ut i hjørnet (0, 0)
    expect(rund.some((p) => p.x < 0.01 && p.y < 0.01)).toBe(false)
  })

  it('lager lukket ellipse og parallelle linjer', () => {
    const e = ellipsePunkter(5, 5, 4, 2, 32)
    expect(e).toHaveLength(33)
    expect(e[0]!.x).toBeCloseTo(9)
    expect(e[0]!.y).toBeCloseTo(5)
    const p = parallellLinje([{ x: 0, y: 0 }, { x: 10, y: 0 }], 1, false)
    expect(p[0]!.y).toBeCloseTo(1)
    expect(p[1]!.y).toBeCloseTo(1)
  })
})

describe('erstattTekstmakroer og målLinje', () => {
  it('erstatter Purple Pen-plassholdere og lar ukjente stå', () => {
    const event = {
      title: 'Klubbmesterskap',
      mapFile: 'kart.ocd',
      mapScale: 10000,
      controls: [],
      courses: [
        { id: '1', name: 'A-lang', controlIds: [], lengthM: 4250, climbM: 120, undertittel: 'H21, D21' },
      ],
    }
    const ut = erstattTekstmakroer(
      '$(EventTitle) · $(CourseName) ($(ClassList)) $(CourseLength) km / $(CourseClimb) m · $(PrintScale) $(Ukjent)',
      { event, løype: event.courses[0]!, utskriftsmålestokk: 7500 },
    )
    expect(ut).toBe('Klubbmesterskap · A-lang (H21, D21) 4,3 km / 120 m · 1:7\u00a0500 $(Ukjent)')
  })

  it('viser et navn i kartet bare når én variant vises, og ellers plassholderen svakt', () => {
    const event = { title: 'Heimby-cupen 3', mapFile: '', mapScale: 10000, controls: [], courses: [] }
    const løpere = [
      { id: 'a', navn: 'Kari', startnr: '1', gafling: 'AB' },
      { id: 'b', navn: 'Ola', startnr: '2', gafling: 'BA' },
    ]
    const vist = (tekst: string, variant: string | null, liste: typeof løpere | undefined = løpere) =>
      tekstIKartet(tekst, (t) =>
        erstattTekstmakroer(t, {
          event, løype: null, utskriftsmålestokk: 10000, variant, løper: eksempelløper(liste, variant),
        }),
      )
    expect(vist('$(BibNumber) $(Runner)', 'BA')).toEqual({ tekst: '2 Ola', svak: false })
    expect(vist('$(Runner)', 'BA', [])).toEqual({ tekst: 'Navn Navnesen', svak: false })
    // Alle gaflingene på ett kart: ingen løper, heller ikke den første i lista.
    expect(vist('$(BibNumber) $(Runner)', null)).toEqual({ tekst: '$(BibNumber) $(Runner)', svak: true })
    // Er det annen tekst ved siden av, står den som på arket.
    expect(vist('Løper: $(Runner)', null)).toEqual({ tekst: 'Løper:', svak: false })
    // En annen plassholder uten innhold er tom, som før.
    expect(vist('$(Variation)', null)).toEqual({ tekst: '', svak: false })
  })

  it('skriver løpsdatoen på norsk, og ingenting uten dato', () => {
    const event = { title: 'Heimby-cupen 3', mapFile: '', mapScale: 10000, controls: [], courses: [] }
    const tekst = '$(EventTitle) · $(EventDate) · $(PrintScale)'
    expect(erstattTekstmakroer(tekst, { event, løype: null, utskriftsmålestokk: 10000, løpsdato: '2026-12-12' })).toBe(
      'Heimby-cupen 3 · 12. desember 2026 · 1:10\u00a0000',
    )
    expect(erstattTekstmakroer(tekst, { event, løype: null, utskriftsmålestokk: 10000 })).toBe(
      'Heimby-cupen 3 · 1:10\u00a0000',
    )
  })

  it('måler avstand i meter og kompassretning fra kartnord', () => {
    const nord = målLinje([{ x: 0, y: 0 }, { x: 0, y: 10 }], 10000)!
    expect(nord).toEqual({ totalM: 100, sisteM: 100, grader: 0, retning: 'N' })
    const øst = målLinje([{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 20, y: 10 }], 10000)!
    expect(øst).toEqual({ totalM: 300, sisteM: 200, grader: 90, retning: 'Ø' })
  })

  it('deler postbeskrivelsen i 1, 2 eller 3 kolonner ut fra dratt bredde', () => {
    // 1 kolonne = 8 ruter (48 mm ved 6 mm rute), 2 = 16.5 (99 mm), 3 = 25 (150 mm)
    expect(beskrivelsesKolonnerFraBredde(50, 6, 8)).toBe(1)
    expect(beskrivelsesKolonnerFraBredde(90, 6, 8)).toBe(2)
    expect(beskrivelsesKolonnerFraBredde(145, 6, 8)).toBe(3)
    expect(beskrivelsesKolonnerFraBredde(300, 6, 8)).toBe(3)
  })
})

describe('postbeskrivelsen for «Alle poster»', () => {
  const obj = (id: string, art: Kartobjekt['art'], løyper?: string[]): Kartobjekt => ({
    id,
    art,
    punkter: [{ x: 0, y: 0 }],
    ...(løyper ? { løyper } : {}),
  })

  it('legges i «Alle poster» alene; annen layout derfra står overalt', () => {
    expect(løyperForNyttObjekt('beskrivelse', null)).toEqual([ALLE_POSTER])
    expect(løyperForNyttObjekt('tekst', null)).toBeUndefined()
    expect(løyperForNyttObjekt('beskrivelse', '3')).toEqual(['3'])
  })

  it('vises ikke i løypene', () => {
    const objekter = [obj('a', 'beskrivelse', [ALLE_POSTER]), obj('b', 'beskrivelse', ['3'])]
    expect(objekterIVisningen(objekter, '3').map((o) => o.id)).toEqual(['b'])
    expect(objekterIVisningen(objekter, null).map((o) => o.id)).toEqual(['a'])
  })

  it('tar plassen til en beskrivelse som står overalt, uten å ta den fra løypene', () => {
    const objekter = [
      obj('felles', 'beskrivelse'),
      obj('alle', 'beskrivelse', [ALLE_POSTER]),
      obj('tekst', 'tekst'),
    ]
    expect(objekterIVisningen(objekter, null).map((o) => o.id)).toEqual(['alle', 'tekst'])
    expect(objekterIVisningen(objekter, '3').map((o) => o.id)).toEqual(['felles', 'tekst'])
  })

  it('lar den felles beskrivelsen stå når visningen ikke har noen egen', () => {
    const objekter = [obj('felles', 'beskrivelse'), obj('tekst', 'tekst', [ALLE_POSTER])]
    expect(objekterIVisningen(objekter, null).map((o) => o.id)).toEqual(['felles', 'tekst'])
  })

  it('sier i panelet hvor objektet står', () => {
    expect(løypeplassering(undefined)).toBe('i alle løyper')
    expect(løypeplassering([ALLE_POSTER])).toBe('bare i Alle poster')
    expect(løypeplassering(['3'])).toBe('i 1 løype')
    expect(løypeplassering([ALLE_POSTER, '3', '4'])).toBe('i Alle poster og 2 løyper')
  })
})

describe('løypas layout i et kartvindu', () => {
  const felt = (id: string, løyper?: string[], x = 0): Kartobjekt => ({
    id,
    art: 'whiteout',
    punkter: rektangel({ x, y: 0 }, { x: x + 100, y: 100 }),
    ...(løyper ? { løyper } : {}),
  })

  it('tar med postbeskrivelsen og hvite felt som dekker terreng, ikke resten', () => {
    const objekter: Kartobjekt[] = [
      felt('terreng', ['A']),
      felt('marg'),
      felt('annen', ['C'], 500),
      { id: 'ramme', art: 'ramme', punkter: rektangel({ x: 500, y: 0 }, { x: 600, y: 100 }), løyper: ['A'] },
      { id: 'beskr', art: 'beskrivelse', punkter: [{ x: 700, y: 0 }], løyper: ['A'] },
    ]
    expect(iKartvinduet(objekter, 'A').map((o) => o.id)).toEqual(['terreng', 'beskr'])
  })

  it('lar et hvitt felt som er bakgrunn for tekst, vike for oppsettet', () => {
    const objekter: Kartobjekt[] = [
      felt('bakgrunn', ['A']),
      { id: 'tekst', art: 'tekst', punkter: [{ x: 10, y: 10 }], løyper: ['A'] },
    ]
    expect(iKartvinduet(objekter, 'A')).toEqual([])
  })
})

describe('rammevalg av layout', () => {
  const tekst: Kartobjekt = { id: 't', art: 'tekst', punkter: [{ x: 10, y: 20 }, { x: 30, y: 10 }] }
  const linje: Kartobjekt = { id: 'l', art: 'linje', punkter: [{ x: 0, y: 0 }, { x: 50, y: 0 }] }
  const hull = hvittUtenfor(rektangel({ x: 60, y: 60 }, { x: 70, y: 70 }), { minX: -500, minY: -500, maxX: 500, maxY: 500 })
  const nøkkel: Kartobjekt = { id: 'h', art: 'whiteout', punkter: hull }
  const beskr: Kartobjekt = { id: 'b', art: 'beskrivelse', punkter: [{ x: 100, y: 100 }, { x: 105, y: 100 }] }

  it('tar med det som ligger helt inni, uansett hvilket hjørne draget begynner i', () => {
    expect(objekterIRamme([tekst, linje], { x: 40, y: 25 }, { x: 5, y: 5 })).toEqual(['t'])
    expect(objekterIRamme([tekst, linje], { x: -1, y: -1 }, { x: 51, y: 25 })).toEqual(['t', 'l'])
  })

  it('et nøkkelhull velges på hullet, ikke ytterkanten', () => {
    expect(objekterIRamme([nøkkel], { x: 55, y: 55 }, { x: 75, y: 75 })).toEqual(['h'])
    expect(objekterIRamme([nøkkel], { x: 65, y: 55 }, { x: 75, y: 75 })).toEqual([])
  })

  it('postbeskrivelsen regnes med hele arket når størrelsen er kjent', () => {
    const ark = () => ({ kolonner: 8, rader: 4 })
    // Arket går 40 mm mot øst og 20 mm mot sør fra øvre venstre hjørne.
    expect(objekterIRamme([beskr], { x: 99, y: 101 }, { x: 141, y: 79 }, ark)).toEqual(['b'])
    expect(objekterIRamme([beskr], { x: 99, y: 101 }, { x: 120, y: 79 }, ark)).toEqual([])
  })
})

describe('tegnerekkefølge', () => {
  const o = (id: string, art: Kartobjekt['art'], farge?: string, svg = false) =>
    ({
      id,
      art,
      punkter: [],
      ...(farge ? { farge } : {}),
      ...(art === 'bilde' ? { bilde: { format: svg ? 'svg' : 'png', data: '' } } : {}),
    }) as Kartobjekt

  it('legger lagene slik trykket gjør, med det øverste først', () => {
    const liste = [
      o('hvitt', 'whiteout'),
      o('beskr', 'beskrivelse'),
      o('lilla', 'tekst'),
      o('svart', 'tekst', 'black'),
      o('logo', 'bilde'),
      o('svg', 'bilde', undefined, true),
      o('rød', 'ramme', '0,1,1,0'),
      o('nedre', 'linje', 'lower-purple'),
    ]
    expect(tegnerekkefølge(liste).map((g) => [g.lag.nøkkel, g.objekter.map((x) => x.id)])).toEqual([
      ['beskrivelse', ['beskr']],
      ['svart', ['logo', 'svart']],
      ['svg', ['svg']],
      ['egen:0,1,1,0', ['rød']],
      ['lilla', ['lilla']],
      ['nedre-lilla', ['nedre']],
      ['hvitt', ['hvitt']],
    ])
    expect(tegnelag(o('x', 'tekst', '0,0,0,0')).navn).toBe('Hvit')
  })

  it('flytter forbi naboen i samme lag, og hopper over andre lag og ark', () => {
    const liste = [o('a', 'tekst', 'black'), o('l', 'tekst'), o('skjult', 'bilde'), o('b', 'bilde')]
    const synlige = new Set(['a', 'l', 'b'])
    expect(flyttILaget(liste, synlige, 'a', 'fram')!.map((x) => x.id)).toEqual(['l', 'skjult', 'b', 'a'])
    expect(flyttILaget(liste, synlige, 'b', 'bak')!.map((x) => x.id)).toEqual(['b', 'a', 'l', 'skjult'])
    expect(flyttILaget(liste, synlige, 'b', 'fram')).toBeNull()
    expect(flyttILaget(liste, synlige, 'l', 'fram')).toBeNull()
  })
})

describe('hvite felt på et dreid kart', () => {
  const firkant = (x: number, y: number) => [
    { x, y }, { x: x + 10, y }, { x: x + 10, y: y + 10 }, { x, y: y + 10 },
  ]
  it('følger kartet når de er tegnet selv, også i alle løyper og med alle poster', async () => {
    const { kartfaste } = await import('./layoutverktoy')
    const eget = { id: 'e', art: 'whiteout' as const, punkter: firkant(0, 0), nordlinjer: true }
    const mal = { id: 'm', art: 'whiteout' as const, punkter: firkant(50, 0) }
    // Rett kart: et hvitt felt i alle løyper står på arket, som før.
    expect(kartfaste([eget, mal], '1').size).toBe(0)
    for (const løype of ['1', null]) {
      const fast = kartfaste([eget, mal], løype, { dreid: true })
      expect(fast.has('e')).toBe(true)
      // Arkmalenes felt (uten nordlinjene) står fortsatt rett på arket.
      expect(fast.has('m')).toBe(false)
    }
  })

  it('står på arket når de er bakgrunn for annen layout', async () => {
    const { kartfaste } = await import('./layoutverktoy')
    const felt = { id: 'e', art: 'whiteout' as const, punkter: firkant(0, 0), nordlinjer: true }
    const tekst = { id: 't', art: 'tekst' as const, punkter: [{ x: 2, y: 2 }, { x: 8, y: 5 }] }
    expect(kartfaste([felt, tekst], null, { dreid: true }).has('e')).toBe(false)
  })
})

describe('korridor i layouten', () => {
  it('ligger på kartet i alle løypene den står i, og tegnes med de hvite feltene', async () => {
    const { kartfaste, tegnelag } = await import('./layoutverktoy')
    const k = { id: '9', art: 'korridor' as const, punkter: [{ x: 0, y: 0 }, { x: 10, y: 0 }] }
    expect(kartfaste([k], '1').has('9')).toBe(true)
    expect(kartfaste([k], null).has('9')).toBe(true)
    expect(tegnelag(k).nøkkel).toBe('hvitt')
  })

  it('forlenger punkter og bredder fra starten eller slutten', async () => {
    const { forlengPunkter, forlengBredder } = await import('./layoutverktoy')
    const p = [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    const nye = [{ x: 20, y: 0 }, { x: 30, y: 0 }]
    expect(forlengPunkter(p, 'slutt', nye)).toEqual([
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 30, y: 0 },
    ])
    expect(forlengPunkter(p, 'start', [{ x: -10, y: 0 }, { x: -20, y: 0 }])).toEqual([
      { x: -20, y: 0 }, { x: -10, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 },
    ])
    expect(forlengBredder([4, 6], 'slutt', 2, 6)).toEqual([4, 6, 6, 6])
    expect(forlengBredder([4, 6], 'start', 2, 4)).toEqual([4, 4, 4, 6])
  })

  it('deler en polylinje i to ved et indre punkt og finner nærmeste punkt/kant', async () => {
    const { delPunkter, delBredder, nærmestePunkt, nærmesteKant } = await import('./layoutverktoy')
    const p = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }]
    expect(delPunkter(p, 0)).toBeNull()
    expect(delPunkter(p, 2)).toBeNull()
    expect(delPunkter(p, 1)).toEqual([
      [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      [{ x: 10, y: 0 }, { x: 20, y: 0 }],
    ])
    expect(delBredder([3, 5, 7], 1)).toEqual([[3, 5], [5, 7]])
    expect(nærmestePunkt(p, { x: 9.8, y: 0.1 }, 1)).toBe(1)
    expect(nærmestePunkt(p, { x: 5, y: 5 }, 1)).toBeNull()
    const kant = nærmesteKant(p, { x: 15, y: 2 }, false)
    expect(kant).toEqual({ etter: 1, punkt: { x: 15, y: 0 }, avstand: 2 })
  })
})

describe('snappBoks', () => {
  const ark = { minX: 0, minY: 0, maxX: 200, maxY: 100 }
  it('legger venstre kant på kanten av arket når den er nær nok', () => {
    const r = snappBoks({ minX: 1.5, minY: 40, maxX: 21.5, maxY: 50 }, [ark], 2)
    expect(r.dx).toBeCloseTo(-1.5)
    expect(r.dy).toBe(0)
    expect(r.linjer).toContainEqual({ a: { x: 0, y: 0 }, b: { x: 0, y: 100 } })
  })
  it('retter inn midten mot midten av et annet objekt', () => {
    const annen = { minX: 80, minY: 10, maxX: 120, maxY: 20 }
    const r = snappBoks({ minX: 91, minY: 60, maxX: 111, maxY: 70 }, [annen], 2)
    expect(r.dx).toBeCloseTo(-1)
    expect(r.linjer).toContainEqual({ a: { x: 100, y: 10 }, b: { x: 100, y: 70 } })
  })
  it('lar boksen stå når ingenting er nær nok', () => {
    const r = snappBoks({ minX: 30, minY: 30, maxX: 40, maxY: 40 }, [ark], 2)
    expect(r).toEqual({ dx: 0, dy: 0, linjer: [] })
  })
  it('velger det nærmeste på hver akse for seg', () => {
    const a = { minX: 50, minY: 0, maxX: 60, maxY: 5 }
    const b = { minX: 51.5, minY: 80, maxX: 80, maxY: 90 }
    const r = snappBoks({ minX: 51, minY: 81, maxX: 61, maxY: 89 }, [a, b], 2)
    expect(r.dx).toBeCloseTo(0.5)
    // Midten står alt likt med midten av b.
    expect(r.dy).toBe(0)
  })
})
