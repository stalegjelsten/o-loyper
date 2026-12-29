import { describe, expect, it } from 'vitest'
import {
  Avspillingsklokke,
  type Avspillingsspor,
  type Avspillingsvalg,
  FARTSFARGER,
  dreieplan,
  dreiningVed,
  følgeutsnitt,
  vinkelsteg,
  fartForStrekk,
  fartFraGlider,
  FARTSHAKK,
  GLIDER_MAKS,
  gliderFraFart,
  fartsbiter,
  fartsskala,
  avspillingsklasser,
  avspillingsstartFraSøk,
  lesAvspillingsstart,
  egenKlasse,
  løypaIAvspillingen,
  løypaTil,
  sporIUtvalget,
  fellesstrekk,
  iStrekk,
  fraPunkt,
  iDrag,
  løypedrag,
  gjeldendeFarge,
  plassfarge,
  plassfarger,
  klassegruppe,
  kortnavn,
  kortnavnene,
  løypestrekk,
  medFart,
  stablLapper,
  haletekst,
  lesHale,
  stegHale,
  strekktabell,
  tidsmerker,
  utsnitt,
  vegvalg,
} from './avspilling'

/** Et spor rett østover, 1 mm og 10 m per sekund. */
function spor(id: string, start: number, sekunder: number, tider: (number | null)[]): Avspillingsspor {
  const punkter = Array.from({ length: sekunder + 1 }, (_, i) => ({ x: i, y: 0, t: start + i * 1000, m: i * 10 }))
  return {
    id,
    navn: id,
    farge: '#000',
    punkter,
    passeringer: {
      løype: 'A',
      løypenavn: 'Lang',
      koder: ['31', '32', 'Mål'],
      tider: tider.map((t) => (t === null ? null : start + t * 1000)),
    },
  }
}

describe('strekkanalysen', () => {
  it('kutter et spor til et strekk, med punkter lagt inn i endene', () => {
    const s = spor('Kari', 0, 10, [0, 2.5, 6, 10])
    const ut = utsnitt(s.punkter, 2500, 6000)
    expect(ut[0]).toEqual({ x: 2.5, y: 0, t: 2500, m: 25 })
    expect(ut.at(-1)).toEqual({ x: 6, y: 0, t: 6000, m: 60 })
    expect(ut.map((p) => p.t)).toEqual([2500, 3000, 4000, 5000, 6000])
  })

  it('gir strekkene i løypa med navn', () => {
    expect(løypestrekk([spor('Kari', 0, 10, [0, 2, 6, 10])])).toEqual([
      {
        løype: 'A',
        navn: 'Lang',
        strekk: [
          { i: 0, navn: 'Start → 31' },
          { i: 1, navn: '31 → 32' },
          { i: 2, navn: '32 → Mål' },
        ],
      },
    ])
  })

  it('rangerer løperne på strekket og hopper over den som mangler en post', () => {
    const alle = [
      spor('Kari', 0, 20, [0, 2, 6, 10]),
      spor('Ola', 100_000, 20, [0, 3, 9, 12]),
      spor('Per', 200_000, 20, [0, 2, null, 12]),
    ]
    const på = iStrekk(alle, { løype: 'A', i: 1 })
    expect(på.map((s) => s.id)).toEqual(['Kari', 'Ola'])
    const tabell = strekktabell(på)
    expect(tabell.map((r) => [r.navn, r.plass, r.tid, r.bak])).toEqual([
      ['Kari', 1, 4000, 0],
      ['Ola', 2, 6000, 2000],
    ])
    expect(tabell[0].lengde).toBe(40)
    expect(tabell[0].omvei).toBeCloseTo(0)
    // 4 s på 40 m: 100 s per km.
    expect(tabell[0].tempo).toBe(100)
  })

  it('tar med et spor som begynner litt etter starten', () => {
    // Starten er stemplet 5 s før det første punktet i sporet.
    const s = spor('Kari', 5000, 20, [-5, 2, 6, 10])
    const på = iStrekk([s], { løype: 'A', i: 0 })
    expect(på.map((x) => x.id)).toEqual(['Kari'])
    // Tiden på strekket er fra starten, ikke fra det første punktet.
    expect(på[0].punkter[0]).toMatchObject({ t: 0, x: 0 })
    expect(på[0].punkter.at(-1)!.t).toBe(7000)
    expect(strekktabell(på)[0].tid).toBe(7000)
  })

  it('slipper et spor som begynner langt etter starten', () => {
    const s = spor('Kari', 600_000, 20, [-600, 2, 6, 10])
    expect(iStrekk([s], { løype: 'A', i: 0 })).toEqual([])
  })

  it('tar ikke med et strekk der løperen tok andre poster imellom', () => {
    // Start, 31, 32 og mål, men 32 før 31.
    const s = spor('Kari', 0, 10, [0, 6, 2, 8])
    expect(iStrekk([s], { løype: 'A', i: 0 })).toEqual([])
    expect(iStrekk([s], { løype: 'A', i: 1 })).toEqual([])
    expect(iStrekk([s], { løype: 'A', i: 2 })).toEqual([])
  })
})

describe('farge etter fart', () => {
  it('jevner farten ut over et vindu og farger tregt rødt og fort grønt', () => {
    // 60 s med 2 m/s, så 60 s med 5 m/s, rett østover, 1 mm per 10 m.
    let m = 0
    const punkter = Array.from({ length: 121 }, (_, i) => {
      if (i > 0) m += i <= 60 ? 2 : 5
      return { x: m / 10, y: 0, t: i * 1000, m }
    })
    const med = medFart(punkter)
    expect(med[20].v).toBeCloseTo(2)
    expect(med[100].v).toBeCloseTo(5)
    const skala = fartsskala(med)!
    expect(skala[0]).toBeCloseTo(2)
    expect(skala[1]).toBeCloseTo(5)
    const biter = fartsbiter(med, skala)
    expect(biter[0].farge).toBe(FARTSFARGER[0])
    expect(biter.at(-1)!.farge).toBe(FARTSFARGER[FARTSFARGER.length - 1])
    // Bitene henger sammen.
    for (let i = 1; i < biter.length; i++) {
      expect(biter[i].punkter[0]).toEqual(biter[i - 1].punkter.at(-1))
    }
  })

  it('lar sporet være uten meter', () => {
    const punkter = [{ x: 0, y: 0, t: 0 }, { x: 1, y: 0, t: 1000 }]
    expect(medFart(punkter)).toEqual(punkter)
    expect(fartsskala(punkter)).toBeNull()
  })
})

describe('vegvalg', () => {
  /** Et spor fra (0,0) til (100,0) gjennom et punkt, 1 mm = 10 m, 1 s per mm. */
  function vei(id: string, via: { x: number; y: number }, sekPerMm = 1): Avspillingsspor {
    const steder = [{ x: 0, y: 0 }, via, { x: 100, y: 0 }]
    const punkter: { x: number; y: number; t: number; m: number }[] = []
    let t = 0
    let m = 0
    for (let i = 1; i < steder.length; i++) {
      const a = steder[i - 1]
      const b = steder[i]
      const l = Math.hypot(b.x - a.x, b.y - a.y)
      const n = Math.ceil(l)
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const s = k / n
        if (k > 0) m += (l / n) * 10
        punkter.push({ x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s, t: t + l * s * sekPerMm * 1000, m })
      }
      t += l * sekPerMm * 1000
    }
    return { id, navn: id, farge: '#000', punkter }
  }

  it('grupperer like veier og skiller dem på hver sin side', () => {
    const grupper = vegvalg([
      vei('nord1', { x: 50, y: 40 }),
      vei('sør1', { x: 50, y: -40 }, 0.9),
      vei('nord2', { x: 52, y: 41 }, 1.1),
      vei('sør2', { x: 49, y: -38 }),
    ])
    expect(grupper.map((g) => g.ider)).toEqual([
      ['sør1', 'sør2'],
      ['nord1', 'nord2'],
    ])
    expect(grupper.map((g) => g.navn)).toEqual(['A', 'B'])
    expect(grupper[0].beste).toBeLessThan(grupper[1].beste)
  })

  it('holder alle i én gruppe når de løp samme vei', () => {
    expect(vegvalg([vei('a', { x: 50, y: 2 }), vei('b', { x: 50, y: -2 })])).toHaveLength(1)
  })
})

describe('fraPunkt', () => {
  const løper = (id: string, punkter: [number, number, number][]): Avspillingsspor => ({
    id,
    navn: id,
    farge: '#000',
    // Én millimeter er ti meter (1:10 000).
    punkter: punkter.map(([x, y, t], i) => ({ x, y, t, m: i === 0 ? 0 : Math.hypot(x - punkter[0][0], y - punkter[0][1]) * 10 })),
  })

  it('kutter sporene til der løperne var nærmest punktet, og tar bare med dem som var innom', () => {
    const a = løper('a', [[0, 0, 0], [10, 0, 10_000], [20, 0, 20_000], [30, 0, 30_000]])
    const b = løper('b', [[0, 50, 5_000], [10, 50, 15_000], [20, 50, 25_000]])
    const ut = fraPunkt([a, b], { x: 11, y: 1 })
    expect(ut.map((s) => s.id)).toEqual(['a'])
    expect(ut[0].punkter[0]).toMatchObject({ x: 10, t: 10_000 })
    expect(ut[0].punkter).toHaveLength(3)
  })

  it('tar med alle fra der de var nærmest når ingen var innom', () => {
    const b = løper('b', [[0, 50, 5_000], [10, 50, 15_000], [20, 50, 25_000]])
    expect(fraPunkt([b], { x: 11, y: 0 })[0].punkter[0].t).toBe(15_000)
  })
})

describe('kortnavn', () => {
  it('tar to bokstaver av fornavnet og to av etternavnet', () => {
    expect(kortnavn('Ola Nordmann')).toBe('OlNo')
    expect(kortnavn('anne marie ØSTBY')).toBe('AnØs')
    expect(kortnavn('Jan-Erik  Olsen ')).toBe('JaOl')
  })
  it('klarer seg med ett ord eller ingen', () => {
    expect(kortnavn('Løper')).toBe('Løp')
    expect(kortnavn('  ')).toBe('?')
  })
  it('gir like lapper et tall bak', () => {
    const k = kortnavnene([
      { id: 'a', navn: 'Ola Nordmann' },
      { id: 'b', navn: 'Kari Hansen' },
      { id: 'c', navn: 'Ole Nordby' },
    ])
    expect([...k.values()]).toEqual(['OlNo1', 'KaHa', 'OlNo2'])
  })
})

describe('klasser som slås sammen', () => {
  const løyper = new Map([
    ['H21', ['S', 'a', 'b', 'c', 'M']],
    ['D21', ['S', 'a', 'b', 'c', 'M']],
    ['H16', ['S', 'a', 'b', 'x', 'M']],
    ['D12', ['S2', 'y', 'M']],
  ])

  it('finner klassene med samme løype og med felles strekk', () => {
    expect([...klassegruppe(løyper, 'H21', 'klasse')!]).toEqual(['H21'])
    expect([...klassegruppe(løyper, 'H21', 'lik')!]).toEqual(['H21', 'D21'])
    expect([...klassegruppe(løyper, 'H21', 'felles')!]).toEqual(['H21', 'D21', 'H16'])
    expect(klassegruppe(løyper, 'H21', 'alle')).toBeNull()
    expect(fellesstrekk(løyper.get('H21')!, løyper.get('H16')!)).toBe(2)
  })

  it('kutter et strekk også i en annen løype som har det', () => {
    const kari = { ...spor('Kari', 0, 20, [0, 2, 6, 10]), poster: ['S', '31', '32', 'M'] }
    const ola = spor('Ola', 100_000, 20, [0, 1, 3, 7, 12])
    ola.passeringer = { løype: 'B', løypenavn: 'Kort', koder: ['40', '31', '32', 'Mål'], tider: [0, 1, 3, 7, 12].map((t) => 100_000 + t * 1000) }
    const olaMed = { ...ola, poster: ['S', '40', '31', '32', 'M'] }
    // Strekket 31–32 er nummer 2 hos Kari og nummer 3 hos Ola.
    const på = iStrekk([kari, olaMed], { løype: 'A', i: 1 })
    expect(på.map((s) => [s.id, s.punkter[0].t, s.punkter.at(-1)!.t])).toEqual([
      ['Kari', 2000, 6000],
      ['Ola', 103_000, 107_000],
    ])
    const strekk = løypestrekk([kari, olaMed])
    expect(strekk[0].strekk.map((s) => s.navn)).toEqual(['Start → 31 (1)', '31 → 32 (2)', '32 → Mål (2)'])
  })

  it('slår sammen like løyper i strekkvelgeren', () => {
    const a = { ...spor('Kari', 0, 20, [0, 2, 6, 10]), poster: ['S', '31', '32', 'M'] }
    const b = spor('Ola', 0, 20, [0, 2, 6, 10])
    b.passeringer = { ...b.passeringer!, løype: 'B', løypenavn: 'D21' }
    const strekk = løypestrekk([a, { ...b, poster: ['S', '31', '32', 'M'] }])
    expect(strekk.map((l) => l.navn)).toEqual(['Lang / D21'])
  })

  const klasser = avspillingsklasser([
    { id: 'A', name: 'Lang', klasser: ['H21', 'D21'] },
    { id: 'B', name: 'Kort', klasser: ['H12'] },
    { id: 'C', name: 'C' },
  ])

  it('lager én klasse per klasse i løypefila, og en løype uten flere som én', () => {
    expect(klasser.map((k) => [k.nøkkel, k.navn])).toEqual([
      ['A|H21', 'H21 (Lang)'],
      ['A|D21', 'D21 (Lang)'],
      ['B', 'H12 (Kort)'],
      ['C', 'C'],
    ])
  })

  it('fordeler sporene på klassene, og slår sammen løypa med «Samme løype»', () => {
    const med = (id: string, klasse?: string) => {
      const s = spor(id, 0, 10, [0, 2, 6, 10])
      return { ...s, passeringer: { ...s.passeringer!, ...(klasse ? { klasse } : {}) } }
    }
    const alle = [med('Ola', 'H21'), med('Kari', 'D21'), med('Per')]
    const løyper = new Map([['A', ['S', '31', '32', 'M']]])
    expect(sporIUtvalget(alle, klasser[0], løyper, 'klasse').map((s) => s.id)).toEqual(['Ola'])
    expect(sporIUtvalget(alle, klasser[1], løyper, 'lik').map((s) => s.id)).toEqual(['Ola', 'Kari', 'Per'])
  })

  it('kjenner igjen den innloggede på navnet', () => {
    const s = spor('Ola Nordmann', 0, 10, [0, 2, 6, 10])
    const h21 = { ...s, passeringer: { ...s.passeringer!, klasse: 'H21' } }
    expect(egenKlasse([h21], 'ola  nordmann', klasser)?.nøkkel).toBe('A|H21')
    expect(egenKlasse([{ ...h21, navn: 'Ola Jakob Nordmann' }], 'Ola Nordmann', klasser)?.nøkkel).toBe('A|H21')
    expect(egenKlasse([h21], 'Kari Nordmann', klasser)).toBeNull()
    expect(egenKlasse([h21], null, klasser)).toBeNull()
  })
})

describe('løypa kartet viser i avspillingen', () => {
  const løyper = [{ id: 'A' }, { id: 'B' }, { id: 'C' }]
  const løp = (id: string, løype: string, gafling?: string) => {
    const s = spor(id, 0, 10, [0, 2, 6, 10])
    return { ...s, passeringer: { ...s.passeringer!, løype, ...(gafling ? { gafling } : {}) } }
  }
  const alle = [løp('Ola', 'A', 'BA'), løp('Kari', 'A', 'AB'), løp('Per', 'B')]
  const valg: Avspillingsvalg = { felles: true, hale: null }

  it('er alle postene når løperne løp ulike løyper, og løypa når alle løp den samme', () => {
    expect(løypaIAvspillingen(løyper, valg, null, alle)).toBeNull()
    expect(løypaIAvspillingen(løyper, valg, null, alle.slice(0, 2))).toBe('A')
    expect(løypaIAvspillingen([{ id: 'A' }], null, null, [])).toBe('A')
    expect(løypaIAvspillingen(løyper, null, null, [])).toBeNull()
  })

  it('følger klassen, og løperen som følges, foran klassen', () => {
    expect(løypaIAvspillingen(løyper, valg, { løype: 'A' }, alle)).toBe('A')
    expect(løypaIAvspillingen(løyper, { ...valg, følg: 'Per' }, { løype: 'A' }, alle)).toBe('B')
    expect(løypaIAvspillingen(løyper, { ...valg, følg: 'Ola' }, null, alle)).toBe('A')
    // Et spor uten tider ved postene hører ikke til noen løype.
    const uten = [...alle, { ...spor('Nils', 0, 10, []), passeringer: null }]
    expect(løypaIAvspillingen(løyper, { ...valg, følg: 'Nils' }, { løype: 'C' }, uten)).toBe('C')
  })

  it('finner løypa til strekket også når det er i en gafling, og draget', () => {
    const strekk = { løype: løypaTil({ løype: 'A', gafling: 'BA' }), i: 1 }
    expect(løypaIAvspillingen(løyper, { ...valg, strekk, følg: 'Per' }, null, alle)).toBe('A')
    expect(løypaIAvspillingen(løyper, { ...valg, drag: { løype: 'C', nr: 0 } }, { løype: 'A' }, alle)).toBe('C')
  })

  it('viser løypa løperne i sammenligningen har felles', () => {
    const duell = (a: string, b: string) => ({ ...valg, panel: 'duell' as const, duell: [a, b] as const })
    expect(løypaIAvspillingen(løyper, duell('Ola', 'Kari'), null, alle)).toBe('A')
    expect(løypaIAvspillingen(løyper, duell('Ola', 'Per'), null, alle)).toBeNull()
  })

  it('ser bort fra en løype som ikke er i løypefila lenger', () => {
    expect(løypaIAvspillingen(løyper, { ...valg, følg: 'X' }, null, [løp('X', 'borte')])).toBeNull()
  })
})

describe('avspillingen av et strekk', () => {
  it('velger en fart så det lengste strekket tar minst et halvt minutt', () => {
    expect(fartForStrekk(60_000)).toBe(1)
    expect(fartForStrekk(3 * 60_000)).toBe(5)
    expect(fartForStrekk(10 * 60_000)).toBe(10)
    expect(fartForStrekk(5_000)).toBe(1)
  })

  it('går fra glideren til farten og tilbake, og drar seg mot hakkene', () => {
    expect(gliderFraFart(1)).toBe(0)
    expect(fartFraGlider(GLIDER_MAKS)).toBe(50)
    for (const h of FARTSHAKK) expect(fartFraGlider(gliderFraFart(h))).toBe(h)
    expect(fartFraGlider(gliderFraFart(10) + 5)).toBe(10)
    expect(fartFraGlider(gliderFraFart(15))).toBe(15)
    expect(fartFraGlider(gliderFraFart(3))).toBe(3)
    expect(gliderFraFart(120)).toBe(GLIDER_MAKS)
  })
})

describe('navnelappene', () => {
  it('stabler lapper som ligger oppå hverandre, og lar de andre stå', () => {
    const b = (id: string, x: number, y: number) => ({ id, x, y, bredde: 30, høyde: 16 })
    const dy = stablLapper([b('a', 100, 100), b('b', 102, 101), b('c', 101, 100), b('d', 300, 100)])
    expect(dy.get('a')).toBe(0)
    expect(dy.get('d')).toBe(0)
    const ys = ['a', 'b', 'c'].map((id) => 100 + dy.get(id)! + (id === 'b' ? 1 : 0)).sort((x, y) => x - y)
    expect(ys[1] - ys[0]).toBeGreaterThanOrEqual(16)
    expect(ys[2] - ys[1]).toBeGreaterThanOrEqual(16)
  })

  it('holder rekkefølgen i stabelen når løperne står samlet og sporene skjelver', () => {
    const b = (id: string, x: number, y: number) => ({ id, x, y, bredde: 30, høyde: 16 })
    let forrige: string[] = []
    const plasser: string[] = []
    // To løpere ved felles start: hvem som står øverst, bytter med støyen.
    for (const [ya, yb] of [[100, 101], [101, 100], [100, 102], [103, 100], [100, 100]]) {
      const dy = stablLapper([b('a', 100, ya), b('b', 100, yb)], forrige)
      forrige = [...dy.keys()]
      plasser.push(forrige.join())
    }
    expect(new Set(plasser)).toEqual(new Set(['a,b']))
    // Er den ene kommet mer enn en lapp over, bytter de.
    const dy = stablLapper([b('a', 100, 100), b('b', 100, 80)], forrige)
    expect([...dy.keys()]).toEqual(['b', 'a'])
  })
})

describe('farge etter tiden på strekket', () => {
  it('gir den raskeste grønt og den tregeste rødt, og like tider lik farge', () => {
    const a = spor('a', 0, 30, [0, 10, 30])
    const b = spor('b', 0, 30, [0, 10, 25])
    const c = spor('c', 0, 30, [0, 10, 20])
    const d = spor('d', 0, 30, [0, 10, 25])
    const farger = plassfarger(iStrekk([a, b, c, d], { løype: 'A', i: 1 }))
    expect(farger.get('c')).toBe(FARTSFARGER[FARTSFARGER.length - 1])
    expect(farger.get('a')).toBe(FARTSFARGER[0])
    expect(farger.get('b')).toBe(farger.get('d'))
    expect(plassfarge(0.5)).toBe(FARTSFARGER[3])
  })

  it('farger strekket etter tiden når ikke noe annet er valgt, og hele løpet etter løperen', () => {
    const strekk = { løype: 'A', i: 0 }
    expect(gjeldendeFarge({ strekk })).toBe('plass')
    expect(gjeldendeFarge({ strekk, farge: 'løper' })).toBe('løper')
    expect(gjeldendeFarge({ strekk: null, farge: 'plass' })).toBe('løper')
    expect(gjeldendeFarge({ strekk: null, farge: 'fart' })).toBe('fart')
  })

  it('planlegger dreiningen over flere strekk, og dreier bare der løypa snur', () => {
    const t0 = 1_780_000_000_000
    // Nord 100 mm, en kort stubb øst 10 mm, nord 80 mm, så sør 120 mm.
    const hjørner = [
      { x: 0, y: 0 },
      { x: 0, y: 100 },
      { x: 10, y: 100 },
      { x: 10, y: 180 },
      { x: 10, y: 60 },
    ]
    const punkter: { x: number; y: number; t: number }[] = []
    const tider: number[] = []
    let t = t0
    for (let i = 0; i + 1 < hjørner.length; i++) {
      tider.push(t)
      const a = hjørner[i]
      const b = hjørner[i + 1]
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y)))
      for (let k = 0; k < n; k++) {
        punkter.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, t })
        t += 1000
      }
    }
    punkter.push({ ...hjørner[hjørner.length - 1], t })
    tider.push(t)
    const passeringer = { løype: 'A', løypenavn: 'A', koder: ['31', '32', '33', 'Mål'], tider }
    const plan = dreieplan({ punkter, passeringer })
    // De tre første strekkene holder én retning, nordover; det siste snur.
    expect(plan).toHaveLength(2)
    expect(plan[0].fra).toBe(t0)
    expect(plan[0].dy).toBeGreaterThan(0)
    expect(Math.abs(plan[0].dx)).toBeLessThan(plan[0].dy * 0.2)
    expect(plan[1].fra).toBe(tider[3])
    expect(plan[1].dy).toBeLessThan(0)
    expect(dreiningVed(plan, tider[2] + 5000)?.i).toBe(0)
    expect(dreiningVed(plan, tider[3] + 1)?.i).toBe(1)
  })

  it('deler et spor uten passeringer i minutter og holder én retning når det går rett', () => {
    const t0 = 1_780_000_000_000
    const punkter = Array.from({ length: 600 }, (_, i) => ({ x: Math.sin(i / 7) * 2, y: i * 0.5, t: t0 + i * 1000 }))
    const plan = dreieplan({ punkter })
    expect(plan).toHaveLength(1)
    expect(dreieplan({ punkter: punkter.slice(0, 1) })).toEqual([])
  })

  it('zoomer til hele strekket, og tar med strekk som står i samme område', () => {
    const t0 = 1_780_000_000_000
    // Nord 30 mm, nord 30 mm, så et langt strekk nord på 300 mm.
    const punkter = Array.from({ length: 361 }, (_, i) => ({ x: 0, y: i, t: t0 + i * 1000 }))
    const tider = [t0, t0 + 30_000, t0 + 60_000, t0 + 360_000]
    const spor = { punkter, passeringer: { løype: 'A', løypenavn: 'A', koder: ['1', '2', 'Mål'], tider } }
    const opp = { x: 0, y: 1 }
    const oppsett = { marg: 0, minHøydeMm: 10 }
    // De to korte strekkene står sammen; det lange zoomer for mye ut.
    const u = følgeutsnitt(spor, t0, Infinity, opp, 600, 600, oppsett)
    expect(u.til).toBe(t0 + 60_000)
    expect(u.pxPerMm).toBeCloseTo(10, 5)
    expect(u.midt.y).toBeCloseTo(30, 5)
    // Det lange strekket får et eget utsnitt, zoomet ut så hele synes.
    const lang = følgeutsnitt(spor, t0 + 60_000, Infinity, opp, 600, 600, oppsett)
    expect(lang.til).toBe(Infinity)
    expect(lang.pxPerMm).toBeCloseTo(2, 5)
    expect(lang.midt.y).toBeCloseTo(210, 5)
    // Et kort strekk zoomes ikke lenger inn enn `minHøydeMm`, og står nederst.
    const kort = følgeutsnitt(spor, t0, t0 + 10_000, opp, 600, 600, { marg: 0, minHøydeMm: 100 })
    expect(kort.pxPerMm).toBeCloseTo(6, 5)
    expect(kort.midt.y).toBeCloseTo(25, 5)
  })

  it('finner korteste vei mellom to vinkler over 0°/360°', () => {
    expect(vinkelsteg(350, 10)).toBeCloseTo(20, 5)
    expect(vinkelsteg(10, 350)).toBeCloseTo(-20, 5)
  })

  it('holder sanntidsklokke i 1× fart med 1 min forsinkelse og følger når nye grenser kommer', () => {
    const klokke = new Avspillingsklokke()
    const t0 = 1_780_000_000_000
    klokke.settGrenser(t0, t0 + 180_000)
    klokke.settLive(true)
    expect(klokke.live).toBe(true)
    expect(klokke.fart).toBe(1)
    expect(klokke.spiller).toBe(true)
    expect(klokke.t).toBe(t0 + 120_000)

    // Ny bit ankommer 15 s senere: klokka utvider grensen uten å stoppe.
    klokke.settGrenser(t0, t0 + 195_000)
    expect(klokke.til).toBe(t0 + 195_000)
    expect(klokke.spiller).toBe(true)
    klokke.stopp()
  })
})

describe('tidsmerker', () => {
  // Rett østover, 1 mm per sekund, fra t = 1000.
  const punkter = Array.from({ length: 61 }, (_, i) => ({ x: i, y: 0, t: 1000 + i * 1000 }))

  it('gir et sted hvert 15. sekund fra starten av sporet', () => {
    expect(tidsmerker(punkter, 1000, 1000, 61_000).map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 15, y: 0 },
      { x: 30, y: 0 },
      { x: 45, y: 0 },
      { x: 60, y: 0 },
    ])
  })

  it('står fast når bare en del av sporet tegnes', () => {
    expect(tidsmerker(punkter.slice(20, 40), 1000, 21_000, 40_000)).toMatchObject([{ x: 30, y: 0 }])
  })

  it('gir retningen sporet går, over noen sekunder hver vei', () => {
    // Østover, så nordover etter 30 s.
    const sving = Array.from({ length: 61 }, (_, i) => ({
      x: Math.min(i, 30),
      y: Math.max(0, i - 30),
      t: i * 1000,
    }))
    const [femten, tretti, førtifem] = tidsmerker(sving, 0, 0, 60_000)
    expect(femten).toMatchObject({ dx: 10, dy: 0 })
    expect(tretti).toMatchObject({ dx: 5, dy: 5 })
    expect(førtifem).toMatchObject({ dx: 0, dy: 10 })
  })

  it('hopper over et hull i sporet', () => {
    const hull = [
      { x: 0, y: 0, t: 0 },
      { x: 10, y: 0, t: 10_000 },
      { x: 100, y: 0, t: 100_000 },
    ]
    expect(tidsmerker(hull, 0, 0, 100_000)).toEqual([])
  })
})

describe('halelengden skrevet inn', () => {
  it('leser sekunder, minutter og timer', () => {
    expect(lesHale('45')).toBe(45_000)
    expect(lesHale('45 s')).toBe(45_000)
    expect(lesHale('1:30')).toBe(90_000)
    expect(lesHale('2 min')).toBe(120_000)
    expect(lesHale('2m')).toBe(120_000)
    expect(lesHale('1,5 min')).toBe(90_000)
    expect(lesHale('1:02:00')).toBe(3_720_000)
    expect(lesHale('')).toBeNull()
    expect(lesHale('Alt')).toBeNull()
  })
  it('avviser det som ikke kan leses', () => {
    expect(lesHale('abc')).toBeUndefined()
    expect(lesHale('1:75')).toBeUndefined()
    expect(lesHale('0')).toBeUndefined()
    expect(lesHale('48 t')).toBeUndefined()
  })
  it('skriver lengden tilbake, så den kan leses igjen', () => {
    for (const ms of [5_000, 45_000, 90_000, 3_720_000]) expect(lesHale(haletekst(ms))).toBe(ms)
    expect(haletekst(null)).toBe('')
    expect(haletekst(90_000)).toBe('1:30')
  })
})

describe('halen ett sekund om gangen', () => {
  it('går ett sekund opp og ned, aldri under ett sekund', () => {
    expect(stegHale(45_000, 1)).toBe(46_000)
    expect(stegHale(45_000, -1)).toBe(44_000)
    expect(stegHale(1_000, -1)).toBe(1_000)
    expect(stegHale(null, 1)).toBe(61_000)
    expect(stegHale(45_400, 1)).toBe(46_000)
  })
  it('går ti sekunder med Shift', () => {
    expect(stegHale(45_000, 1, true)).toBe(55_000)
    expect(stegHale(45_000, -1, true)).toBe(35_000)
    expect(stegHale(5_000, -1, true)).toBe(1_000)
    expect(stegHale(null, -1, true)).toBe(50_000)
  })
})

describe('drag for drag', () => {
  /** To drag: til 32 etter 20 s, pause til `gikk`, og i mål til slutt. */
  const intervall = (id: string, start: number, gikk: number | null, mål: number | null, gafling?: string): Avspillingsspor => {
    const s = spor(id, start, 100, [0, 10, 20, mål])
    return {
      ...s,
      passeringer: {
        ...s.passeringer!,
        løypenavn: gafling ? `Lang ${gafling}` : 'Lang',
        ...(gafling ? { gafling } : {}),
        drag: [[2, gikk === null ? null : start + gikk * 1000]],
      },
    }
  }
  const kari = intervall('Kari', 0, 50, 80)
  const ola = intervall('Ola', 500_000, 70, 95)

  it('kutter sporene til draget, uten pausen, så alle kan starte samtidig', () => {
    const første = iDrag([kari, ola], { løype: 'A', nr: 0 })
    expect(første.map((s) => [s.punkter[0].t, s.punkter.at(-1)!.t])).toEqual([[0, 20_000], [500_000, 520_000]])
    const andre = iDrag([kari, ola], { løype: 'A', nr: 1 })
    expect(andre.map((s) => [s.punkter[0].t, s.punkter.at(-1)!.t])).toEqual([[50_000, 80_000], [570_000, 595_000]])
    expect(strekktabell(andre).map((r) => [r.navn, r.tid])).toEqual([['Ola', 25_000], ['Kari', 30_000]])
  })

  it('tar ikke med den som mangler en av endene, en annen løype eller et drag som ikke finnes', () => {
    const uten = intervall('Per', 0, null, 80)
    const brøt = intervall('Ida', 0, 50, null)
    expect(iDrag([uten, brøt], { løype: 'A', nr: 1 })).toEqual([])
    expect(iDrag([uten, brøt], { løype: 'A', nr: 0 })).toHaveLength(2)
    expect(iDrag([kari], { løype: 'B', nr: 0 })).toEqual([])
    expect(iDrag([kari], { løype: 'A', nr: 2 })).toEqual([])
    expect(iDrag([spor('Uten', 0, 100, [0, 10, 20, 80])], { løype: 'A', nr: 0 })).toEqual([])
  })

  it('gir intervalløypene én gang, også når løperne har hver sin gafling', () => {
    const liste = [spor('Uten', 0, 100, [0, 10, 20, 80]), intervall('Kari', 0, 50, 80, 'AC'), intervall('Ola', 0, 60, 90, 'BD')]
    expect(løypedrag(liste)).toEqual([{ løype: 'A', navn: 'Lang', drag: ['Start → 32', '32 → Mål'] }])
    expect(løypedrag([liste[0]])).toEqual([])
  })

  it('tar pausen ut av strekket etter den, og viser det ikke når den ikke er kjent', () => {
    const [kuttet] = iStrekk([kari], { løype: 'A', i: 2 })
    expect([kuttet.punkter[0].t, kuttet.punkter.at(-1)!.t]).toEqual([50_000, 80_000])
    expect(iStrekk([intervall('Per', 0, null, 80)], { løype: 'A', i: 2 })).toEqual([])
  })

  it('farger løperne hver for seg, eller etter tiden på draget', () => {
    const drag = { løype: 'A', nr: 0 }
    expect(gjeldendeFarge({ drag })).toBe('løper')
    expect(gjeldendeFarge({ drag, farge: 'plass' })).toBe('plass')
    expect(gjeldendeFarge({ farge: 'plass' })).toBe('løper')
  })
})

describe('strekket eller draget resultatsida åpner', () => {
  it('leses av adressen', () => {
    expect(avspillingsstartFraSøk('?loype=3_AC&strekk=2')).toEqual({ strekk: { løype: '3_AC', i: 2 }, drag: null })
    expect(avspillingsstartFraSøk('?loype=3&drag=0')).toEqual({ strekk: null, drag: { løype: '3', nr: 0 } })
    for (const søk of ['', '?loype=3', '?drag=1', '?loype=3&drag=', '?loype=3&drag=-1', '?loype=3&drag=x', '?loype=3&strekk=1.5']) {
      expect(avspillingsstartFraSøk(søk)).toEqual({ strekk: null, drag: null })
    }
  })

  it('og av meldingen fra resultatsida i appen', () => {
    expect(lesAvspillingsstart({ type: 'lop-kart', strekk: null, drag: { løype: '3', nr: 1 } })).toEqual({
      strekk: null,
      drag: { løype: '3', nr: 1 },
    })
    expect(lesAvspillingsstart({ strekk: { løype: 3, i: 1 }, drag: 'x' })).toEqual({ strekk: null, drag: null })
    expect(lesAvspillingsstart(null)).toEqual({ strekk: null, drag: null })
  })
})
