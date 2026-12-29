import { describe, expect, it } from 'vitest'
import { løypestrekk, iStrekk, type Avspillingsspor } from './avspilling'
import { lagGafling, settInnIVariant, settKartbyttePåPost, startUtkast } from './loypelegging'
import {
  byggLøpsløype,
  dragliste,
  grunnløyper,
  lesLøpsløype,
  lesTildeling,
  type Løpsløype,
  type Løpsresultat,
  løypefelt,
  medFunnet,
  plassering,
  iSammeKlasse,
  rekkefølgeFor,
  resultatgrupper,
  sammenlign,
  utenPauser,
} from './klokkelop'
import {
  gaflingerILista,
  gaflingskoder,
  jevneGaflinger,
  listaAvTildelingen,
  løpsløyper,
  standardGaflinger,
  tildelingAvLista,
} from './klokkelopgafling'
import { parsePpen } from './ppen'
import type { Sporpunkt } from './sporfil'
import { lesSporet, stempleGafling } from './stempling'
import { strekkanalyse, strekkolonner } from './strekkanalyse'

// 1 m nord per 0,000009 grader, og 1 m øst per 0,000017 grader ved 58°.
const ved = (øst: number, nord: number): [number, number] => [58 + nord * 0.000009, 8 + øst * 0.000017]
const post = (kode: string, ø: number, n: number, art: 's' | 'p' | 'm' = 'p') =>
  [kode, ...ved(ø, n), art] as [string, number, number, 's' | 'p' | 'm']

/** To drag med gafling i hvert: 31 – 41|42 – 50 (nytt drag) – 51|52 – mål. */
const variant = (kode: string): Løpsløype => ({
  id: `3_${kode}`,
  navn: `Stafett ${kode}`,
  lengde: 1100 + (kode[0] === 'B' ? 40 : 0),
  gafling: { løype: '3', navn: 'Stafett', kode },
  drag: [2],
  poster: [
    post('S', 0, 0, 's'),
    post('31', 0, 300),
    kode[0] === 'A' ? post('41', -100, 500) : post('42', 100, 500),
    post('50', 0, 700),
    kode[1] === 'C' ? post('51', -100, 900) : post('52', 100, 900),
    post('M', 0, 1100, 'm'),
  ],
})
const alle = ['AC', 'AD', 'BC', 'BD'].map(variant)
const av = (kode: string) => alle.find((l) => l.gafling!.kode === kode)!

const resultat = (navn: string, kode: string, tider: (number | null)[], mer: Partial<Løpsresultat> = {}): Løpsresultat => ({
  id: navn,
  navn,
  ...løypefelt(av(kode)),
  start: 1_780_000_000,
  tider,
  manuelle: [],
  ferdig: true,
  oppdatert: 0,
  ...mer,
})

/** Sporet gjennom løypa i 4 m/s, med `pause` sekunder ved posten draget slutter på. */
function sporGjennom(l: Løpsløype, start: number, pause = 0): Sporpunkt[] {
  const ut: Sporpunkt[] = [[l.poster[0][1], l.poster[0][2], start * 1000]]
  let t = start * 1000
  for (let i = 1; i < l.poster.length; i++) {
    const [, a1, o1] = l.poster[i - 1]
    const [, a2, o2] = l.poster[i]
    const m = Math.hypot((a2 - a1) / 0.000009, (o2 - o1) / 0.000017)
    const n = Math.ceil(m / 4)
    for (let k = 1; k <= n; k++) ut.push([a1 + ((a2 - a1) * k) / n, o1 + ((o2 - o1) * k) / n, (t += 1000)])
    if (i === 3) for (let k = 0; k < pause; k++) ut.push([a2, o2, (t += 1000)])
  }
  return ut
}

describe('gaflingene som løyper i løpet', () => {
  it('leses og skrives likt, med løypa de er varianter av og dragene', () => {
    expect(lesLøpsløype(JSON.parse(JSON.stringify(av('AC'))))).toEqual({
      ...av('AC'),
      poster: av('AC').poster.map(([k, a, o, art]) => [k, expect.closeTo(a, 4), expect.closeTo(o, 4), art]),
    })
    expect(grunnløyper(alle)).toMatchObject([{ id: '3', navn: 'Stafett', varianter: alle }])
  })

  it('bygges av en gaflet løype i løypefila, én per kode, med dragene på plass', () => {
    const { event } = utkast()
    const løype = event.courses[0]
    const koder = gaflingskoder(event, løype)
    expect(koder).toEqual(['A', 'B'])
    const bygget = løpsløyper(event, løype, koder, (l) =>
      byggLøpsløype(l, event.controls, new Map(), (x, y) => ({ lat: 58 + y / 1e4, lon: 8 + x / 1e4 })),
    )
    expect(bygget.map((l) => [l.navn, l.gafling?.kode, l.poster.map((p) => p[0])])).toEqual([
      ['Lang A', 'A', ['S1', '31', '41', '32', '33', 'F1']],
      ['Lang B', 'B', ['S1', '31', '42', '32', '33', 'F1']],
    ])
    expect(bygget.map((l) => l.drag)).toEqual([[2], [2]])
    expect(standardGaflinger(event, løype)).toEqual(['A', 'B'])
    expect(standardGaflinger(event, løype, ['B'])).toEqual(['B'])
    // Løperlista går foran: løperne der har de kartene.
    expect(standardGaflinger(event, løype, ['A', 'B'], ['A'])).toEqual(['A'])
    expect(standardGaflinger(event, løype, ['B'], ['A'])).toEqual(['A', 'B'])
    expect(jevneGaflinger(event, løype, 1)).toHaveLength(1)
  })
})

const PPEN = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1"><title>Prøve</title><map kind="OCAD" scale="10000">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" /></event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="20" y="0" /></control>
  <control id="3" kind="normal"><code>32</code><location x="60" y="0" /></control>
  <control id="4" kind="normal"><code>33</code><location x="100" y="0" /></control>
  <control id="5" kind="finish"><location x="120" y="0" /></control>
  <control id="6" kind="normal"><code>41</code><location x="40" y="20" /></control>
  <control id="7" kind="normal"><code>42</code><location x="40" y="-30" /></control>
  <course id="1" kind="normal" order="1"><name>Lang</name><first course-control="1" /><options print-scale="10000" description-kind="symbols" /></course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="3"><next course-control="4" /></course-control>
  <course-control id="4" control="4"><next course-control="5" /></course-control>
  <course-control id="5" control="5" />
</course-scribe-event>`

function utkast() {
  let u = startUtkast(parsePpen(PPEN))
  const id = u.event.courses[0].id
  u = lagGafling(u, id, 1, 'gafling')
  u = settInnIVariant(u, id, 'A', 'pp:6', 1)
  u = settInnIVariant(u, id, 'B', 'pp:7', 1)
  return settKartbyttePåPost(u, id, 3, { aktiv: true, drag: 'tekst' }, 'A')
}

describe('resultatene på tvers av gaflingene', () => {
  const kari = resultat('Kari', 'AC', [75, 131, 187, 300, 356])
  const ola = resultat('Ola', 'BD', [80, 140, 190, 290, 350])
  const per = resultat('Per', 'AD', [70, 140, 200, 310, 380])
  /** De samme gaflingene, uten nytt drag underveis. */
  const uavbrutt = alle.map((l) => ({ ...l, drag: undefined }))
  const tabell = sammenlign([kari, ola, per], null, uavbrutt)

  it('samler gaflingene i én klasse, og rangerer på sluttiden', () => {
    const [gruppe, ...flere] = resultatgrupper(alle, [kari, ola, per])
    expect(flere).toEqual([])
    expect(gruppe).toMatchObject({ navn: 'Stafett', varianter: alle })
    expect(gruppe.resultater).toHaveLength(3)
    expect(tabell.map((s) => [s.resultat.navn, s.plass])).toEqual([['Ola', 1], ['Kari', 2], ['Per', 3]])
    expect(plassering(iSammeKlasse([kari, ola, per], per), 'Per')).toEqual({ plass: 3, av: 3, bak: 30 })
  })

  it('sammenligner et strekk bare med dem som løp det samme', () => {
    const [o, k, p] = tabell
    // 31 → 41 løp Kari og Per; Ola løp 31 → 42 alene.
    expect(k.strekk[1]).toMatchObject({ tid: 56, plass: 1, bak: 0 })
    expect(p.strekk[1]).toMatchObject({ tid: 70, plass: 2, bak: 14 })
    expect(o.strekk[1]).toMatchObject({ tid: 60, plass: 1, bak: 0 })
    // Strekket til 31 er felles for alle.
    expect(tabell.map((s) => s.strekk[0].plass)).toEqual([3, 2, 1])
  })

  it('regner idealtiden på løperens egne strekk, og plassen underveis ved felles poster', () => {
    expect(strekkolonner(alle)).toEqual([
      { sammePost: true, felles: true },
      { sammePost: false, felles: false },
      { sammePost: true, felles: false },
      { sammePost: false, felles: false },
      { sammePost: true, felles: false },
    ])
    const a = strekkanalyse(tabell, 1100, uavbrutt)
    expect(a.beste).toEqual([70, null, null, null, null])
    const [o, k] = a.rader
    expect(o.ideal).toEqual([70, 130, 180, 280, 340])
    expect(k.ideal[1]).toBe(126)
    expect(o.plassUnderveis).toEqual([3, null, 2, null, 1])
    expect(o.perKm).toBeCloseTo(350 / 1.14)
  })

  it('gir tiden på hvert drag uten pausen, på tvers av gaflingene', () => {
    const med = [
      { ...kari, avgang: [[2, 247]] as [number, number][] },
      { ...ola, avgang: [[2, 220]] as [number, number][] },
      { ...per, avgang: [] },
    ]
    const drag = dragliste(med, alle)!
    expect(drag.map((d) => [d.resultat.navn, d.sum, d.plass, d.drag.map((x) => x.tid)])).toEqual([
      ['Kari', 296, 1, [187, 109]],
      ['Ola', 320, 2, [190, 130]],
      ['Per', null, null, [200, null]],
    ])
    // Tidene ellers er også uten pausen, og strekket etter en ukjent pause har ingen tid.
    const uten = sammenlign(med, null, alle)
    expect(uten.map((s) => [s.resultat.navn, s.tid])).toEqual([['Kari', 296], ['Ola', 320], ['Per', 380]])
    expect(uten[0].strekk[3].tid).toBe(53)
    expect(uten[2].strekk[3].tid).toBeNull()
    expect(utenPauser(utenPauser(med[0]))).toEqual(utenPauser(med[0]))
    expect(dragliste([kari], [{ ...av('AC'), drag: undefined }])).toBeNull()
  })
})

describe('sporet i en gaflet løype', () => {
  const start = 1_780_000_000

  it('finner gaflingen løperen løp, når en annen ble valgt på klokka', () => {
    // Valgte AC på klokka, men løp BD: klokka stemplet bare 31 og målet.
    const funn = lesSporet(av('AC'), alle, 20, sporGjennom(av('BD'), start), {
      start,
      tider: [75, null, null, null, 300],
      manuelle: [],
    })
    expect(funn.løype).toMatchObject({ id: '3_BD', gafling: { kode: 'BD' } })
    const r = medFunnet(resultat('Kari', 'AC', [75, null, null, null, 300], { hjelp: [1] }), funn)
    expect(r).toMatchObject({ løype: '3_BD', gafling: { løype: '3', kode: 'BD' }, valgtGafling: 'AC', fraSpor: [0, 1, 2, 3, 4] })
    expect(r.tider.every((t) => t !== null)).toBe(true)
    // Hjelpen kan ha gjeldt hvilket som helst av strekkene.
    expect(r.hjelp).toEqual([0, 1, 2, 3, 4])
  })

  it('bytter ikke gafling når løperen bare hoppet over en post', () => {
    const uten: Løpsløype = { ...av('AC'), poster: av('AC').poster.filter((p) => p[0] !== '51') }
    const funn = lesSporet(av('AC'), alle, 20, sporGjennom(uten, start), { start, tider: [75, 131, 187, null, 290], manuelle: [] })
    expect(funn.løype).toBeUndefined()
    expect(funn.tider).toEqual([])
  })

  it('leser når det neste draget begynte, etter pausen', () => {
    const spor = sporGjennom(av('AC'), start, 120)
    const funn = lesSporet(av('AC'), alle, 20, spor, { start, tider: [75, 131, 187, 370, 425], manuelle: [] })
    const [[plass, avgang]] = funn.avgang!
    expect(plass).toBe(2)
    // Framme ved 50 etter 187 s, og 120 s der før neste drag.
    expect(avgang).toBeGreaterThan(305)
    expect(avgang).toBeLessThan(313)
  })

  it('finner gaflingen til et spor som lastes opp', () => {
    const treff = stempleGafling(alle, 20, sporGjennom(av('BC'), start))!
    expect(treff.løype.id).toBe('3_BC')
    expect(treff.stempling.avgang).toHaveLength(1)
  })
})

describe('gaflinger tildelt på forhånd', () => {
  it('tar løperne med navn og gafling fra løperlista, og gjør tildelingen om til en liste igjen', () => {
    const liste = [
      { id: 'a', navn: 'Kari Nordmann', startnr: '7', lag: 'Heimby 1', etappe: 2, gafling: 'BC' },
      { id: 'b', navn: 'Ola', gafling: 'XX' },
      { id: 'c', navn: '', startnr: '8', gafling: 'AC' },
      { id: 'd', navn: 'Per' },
    ]
    expect(gaflingerILista(liste)).toEqual(['BC', 'XX', 'AC'])
    const tildelt = tildelingAvLista(liste, alle)
    expect(tildelt).toEqual([{ navn: 'Kari Nordmann', startnr: '7', lag: 'Heimby 1', etappe: 2, løype: '3_BC' }])
    // Serveren beholder det samme.
    expect(lesTildeling(tildelt, alle)).toEqual(tildelt)
    expect(listaAvTildelingen(tildelt, alle)).toEqual([{ ...liste[0], id: 't:kari nordmann' }])
  })

  it('tar bare løyper løpet har, og én gafling per løper', () => {
    expect(
      lesTildeling(
        [
          { navn: 'Kari', løype: '3_AC' },
          { navn: 'kari ', løype: '3_BD' },
          { navn: 'Ola', løype: 'ukjent' },
        ],
        alle,
      ),
    ).toEqual([{ navn: 'kari', løype: '3_BD' }])
    expect(lesTildeling('alle', alle)).toBeNull()
  })

  it('setter gaflingen til løperen først på klokka', () => {
    const løp = { løyper: alle, tildeling: [{ navn: 'Kari Nordmann', løype: '3_BC' }] }
    expect(rekkefølgeFor(løp, 'kari  nordmann')).toEqual({ mine: 1, liste: [2, 0, 1, 3] })
    expect(rekkefølgeFor(løp, 'Løper')).toBeNull()
  })
})

describe('gaflinger i avspillingen', () => {
  const spor = (id: string, gafling: string, poster: string[]): Avspillingsspor => ({
    id,
    navn: id,
    farge: '#000',
    poster,
    punkter: [0, 100, 200, 300].map((t) => ({ x: t, y: 0, t })),
    passeringer: {
      løype: '3',
      løypenavn: `Stafett ${gafling}`,
      gafling,
      koder: ['31', gafling === 'A' ? '41' : '42', 'Mål'],
      tider: [0, 100, 200, 300],
    },
  })
  const a = spor('a', 'A', ['s', 'p31', 'p41', 'm'])
  const b = spor('b', 'B', ['s', 'p31', 'p42', 'm'])

  it('holder strekkene i hver gafling fra hverandre, og kjenner igjen de felles', () => {
    expect(løypestrekk([a, b]).map((l) => l.løype)).toEqual(['3_A', '3_B'])
    expect(iStrekk([a, b], { løype: '3_A', i: 0 }).map((s) => s.id)).toEqual(['a', 'b'])
    expect(iStrekk([a, b], { løype: '3_A', i: 1 }).map((s) => s.id)).toEqual(['a'])
  })
})
