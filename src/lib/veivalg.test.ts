import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import { medFeltendringer } from './commit'
import { alleVarianter } from './gafling'
import { silArrangement, silPpen } from './gjestelenke'
import { byggIofXml } from './iofXml'
import { byggLøpsløype } from './klokkelop'
import { kuttoversikt } from './kutting'
import { erstattTekstmakroer } from './layoutverktoy'
import {
  endreLøype,
  erEndret,
  fjernLovligVei,
  flyttPost,
  lagGafling,
  leggTilSymbol,
  nyLøype,
  settBesteVei,
  settKartbyttePåPost,
  settLovligeVeier,
  settMerking,
  slettPost,
  startUtkast,
  type Løypeutkast,
} from './loypelegging'
import { strekkmerking } from './merking'
import { dragILøypa, løypedeler } from './loypedeler'
import { hvorforIkkeOcad9 } from './ocadSkrivbar'
import { purplePenIder } from './ocadKonvertering'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { løypeoversikt } from './rapporter'
import {
  besteFraAttributt,
  besteTilAttributt,
  grovere,
  kartmerke,
  lovligeStrekk,
  lovligFraAttributt,
  lovligTilAttributt,
  løypehindre,
  postside,
  ryddVeivalg,
  stigningsbane,
  stigningsgrunnlag,
  stigningskilde,
  strekklengder,
} from './veivalg'
import { løypestigning, stigningsoppsett, veioppgaver } from './veivalgsoppgaver'
import type { ControlStatus, Punkt } from './types'

/**
 * Start (0,0) → 31 (10,0) → 32 (10,10) → 33 (0,10) → mål (0,20), i 1:10 000:
 * fire strekk på 100 m. Løype B går start → 32 → mål, 141 m på hvert strekk.
 */
const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="10000">Kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="10" kind="start"><location x="0" y="0" /></control>
  <control id="11" kind="normal"><code>31</code><location x="10" y="0" /></control>
  <control id="12" kind="normal"><code>32</code><location x="10" y="10" /></control>
  <control id="13" kind="normal"><code>33</code><location x="0" y="10" /></control>
  <control id="14" kind="finish"><location x="0" y="20" /></control>
  <course id="1" kind="normal" order="1">
    <name>A</name>
    <first course-control="20" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course id="2" kind="normal" order="2">
    <name>B</name>
    <first course-control="30" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="20" control="10"><next course-control="21" /></course-control>
  <course-control id="21" control="11"><next course-control="22" /></course-control>
  <course-control id="22" control="12"><next course-control="23" /></course-control>
  <course-control id="23" control="13"><next course-control="24" /></course-control>
  <course-control id="24" control="14" />
  <course-control id="30" control="10"><next course-control="31" /></course-control>
  <course-control id="31" control="12"><next course-control="32" /></course-control>
  <course-control id="32" control="14" />
</course-scribe-event>
`
const A = '1'
const B = '2'
const [START, P31, P32, P33, MÅL] = ['pp:10', 'pp:11', 'pp:12', 'pp:13', 'pp:14'] as const
const start = () => startUtkast(parsePpen(FIL))
const løype = (u: Løypeutkast, id: string = A) => u.event.courses.find((l) => l.id === id)!
/** Strekket 31 → 32 lagt om (22, 5): to stykker på 13 mm, 260 m i stedet for 100. */
const OMVEI: Punkt[] = [{ x: 22, y: 5 }]
const vei = (fraId: string, tilId: string, punkter: Punkt[] | null, grunnlag = 'k.g') => ({
  fraId,
  tilId,
  vei: punkter && { punkter },
  grunnlag,
})
const lovlig = (u: Løypeutkast, id = A) => endreLøype(u, id, { lengdemåling: 'lovlig' })
const medOmvei = () => settLovligeVeier(lovlig(start()), A, [vei(P31, P32, OMVEI)])

describe('lengden langs korteste lovlige vei', () => {
  it('gjelder bare løyper som er satt til det', () => {
    const u = settLovligeVeier(start(), A, [vei(P31, P32, OMVEI)])
    expect(løype(u).lengthM).toBe(400)
    expect(løype(lovlig(u)).lengthM).toBe(560)
    expect(løype(endreLøype(lovlig(u), A, { lengdemåling: 'luftlinje' })).lengthM).toBe(400)
    // Uten noe som er regnet, er det luftlinja.
    expect(løype(lovlig(start())).lengthM).toBe(400)
  })

  it('et strekk uten lovlig vei måles rett fram, og et merket langs merkingen', () => {
    const uten = settLovligeVeier(lovlig(start()), A, [vei(P31, P32, null)])
    expect(løype(uten).lengthM).toBe(400)
    const merket = settMerking(medOmvei(), P31, P32, 'hele')
    expect(løype(merket).lengthM).toBe(400)
  })

  it('en post som flyttes, tar med seg enden av veien', () => {
    const u = flyttPost(medOmvei(), P31, { x: 10, y: -1 })
    const ventet = Math.hypot(10, 1) + Math.hypot(12, 6) + 13 + 10 + 10
    expect(løype(u).lengthM).toBe(Math.round(ventet * 10))
  })

  it('er den samme overalt der lengden brukes', () => {
    const u = medOmvei()
    const { event } = u
    const l = løype(u)
    expect(l.lengthM).toBe(560)
    expect(JSON.stringify(beskrivelsesark(event, l))).toContain('0,6 km')
    expect(erstattTekstmakroer('$(CourseLength)', { event, løype: l, utskriftsmålestokk: 10000 })).toMatch(/^0,6/)
    const xml = byggIofXml(event, { navn: 'Testløp' })
    expect(xml).toContain('<Length>560</Length>')
    expect(xml.match(/<LegLength>(\d+)<\/LegLength>/g)).toContain('<LegLength>260</LegLength>')
    expect(byggLøpsløype(l, event.controls, new Map(), () => ({ lat: 58, lon: 8 }))!.lengde).toBe(560)
    expect(løypeoversikt(event).rader.find((r) => r.løypeId === A)).toMatchObject({ lengdeM: 560, lengsteStrekkM: 260 })
    // Avstanden på raden for et umerket strekk følger målingen.
    const c = (id: string) => event.controls.find((k) => k.id === id)!
    expect(strekkmerking(event, c(P31), c(P32), A).lengdeM).toBeCloseTo(260)
    // Dragene og delene.
    const drag = settKartbyttePåPost(u, A, 2, { aktiv: true, drag: 'tekst' })
    expect(dragILøypa(drag.event, løype(drag)).map((d) => d.lengdeM)).toEqual([360, 200])
    expect(løypedeler(drag.event, løype(drag)).map((d) => d.lengdeM)).toEqual([360, 200])
    // En kutting fra 31 til 33 sparer det lange strekket.
    const kutt = leggTilSymbol(u, { art: 'kutt', punkter: [{ x: 10, y: 0 }, { x: 0, y: 10 }], løyper: [A] }).utkast
    const k = kuttoversikt(kutt.event, løype(kutt))
    expect(k.helM).toBe(560)
    expect(k.grupper[0]!.lengdeM).toBe(560 - 360 + 141)
    // En post flyttet i felt.
    const felt = medFeltendringer(event, new Map([[MÅL, { controlId: MÅL, state: 'utsatt', adjusted: { x: 0, y: 25 } } as unknown as ControlStatus]]))
    expect(felt.courses[0]!.lengthM).toBe(610)
  })

  it('gjelder variantene i en gaflet løype', () => {
    const u = lagGafling(medOmvei(), A, 1, 'gafling', 2)
    const v = alleVarianter(u.event, løype(u))
    expect(v.length).toBeGreaterThan(1)
    const gjennom = v.filter((x) => x.controlIds.join().includes(`${P31},${P32}`))
    expect(gjennom.length).toBeGreaterThan(0)
    expect(gjennom.every((x) => x.lengdeM === 560)).toBe(true)
    // Variantene huskes; en ny vei må gi nye lengder.
    const ny = settLovligeVeier(u, A, [vei(P31, P32, [])])
    expect(alleVarianter(ny.event, løype(ny)).find((x) => x.kode === gjennom[0]!.kode)!.lengdeM).toBe(400)
  })

  it('en ny løype får målemåten den blir bedt om, og en som finnes, er urørt', () => {
    const { utkast, id } = nyLøype(start(), 'C', 'lovlig')
    expect(løype(utkast, id).lengdemåling).toBe('lovlig')
    expect(løype(utkast).lengdemåling).toBeUndefined()
  })
})

describe('strekkene lengden er summen av', () => {
  it('summerer til lengden, og sier hva hvert strekk er målt langs', () => {
    const u = medOmvei()
    const l = strekklengder(u.event, løype(u))
    expect(Math.round(l.reduce((sum, s) => sum + s.måltM, 0))).toBe(løype(u).lengthM)
    expect(l).toHaveLength(løype(u).controlIds.length - 1)
    expect(l.filter((s) => s.slag === 'omvei').every((s) => s.måltM > s.luftM)).toBe(true)
    expect(l.some((s) => s.slag === 'omvei')).toBe(true)
    expect(l.filter((s) => s.slag === 'mangler').every((s) => s.måltM === s.luftM)).toBe(true)
  })

  it('har hvert strekk én gang i en gaflet løype, og merkede strekk for seg', () => {
    const g = lagGafling(medOmvei(), A, 1, 'gafling', 2)
    const par = strekklengder(g.event, løype(g)).map((s) => `${s.fra.id}>${s.til.id}`)
    expect(new Set(par).size).toBe(par.length)
    const m = settMerking(medOmvei(), P31, P32, 'hele')
    expect(strekklengder(m.event, løype(m)).find((s) => s.fra.id === P31 && s.til.id === P32)).toMatchObject({ slag: 'merket' })
  })
})

describe('når en lovlig vei må regnes på nytt', () => {
  const status = (u: Løypeutkast, kart = 'k', id = A) => lovligeStrekk(u.event, løype(u, id), kart).map((s) => s.status)
  const regnet = (u: Løypeutkast, id = A, kart = 'k') =>
    settLovligeVeier(
      u,
      id,
      lovligeStrekk(u.event, løype(u, id), kart).map((s) => vei(s.fra.id, s.til.id, [], s.grunnlag)),
    )

  it('når posten, påtrykket eller merkingen er endret, men ikke de andre strekkene', () => {
    expect(status(start())).toEqual(['mangler', 'mangler', 'mangler', 'mangler'])
    const u = regnet(start())
    expect(status(u)).toEqual(['fersk', 'fersk', 'fersk', 'fersk'])
    expect(status(flyttPost(u, P31, { x: 11, y: 0 }))).toEqual(['endret', 'endret', 'fersk', 'fersk'])
    expect(status(settMerking(u, P32, P33, 'hele'))).toEqual(['fersk', 'fersk', 'fersk', 'fersk'])
    const langtUnna = leggTilSymbol(u, { art: 'forbudt-område', punkter: [{ x: 200, y: 200 }, { x: 210, y: 200 }, { x: 210, y: 210 }] })
    expect(status(langtUnna.utkast)).toEqual(['fersk', 'fersk', 'fersk', 'fersk'])
    const nær = leggTilSymbol(u, { art: 'forbudt-område', punkter: [{ x: 4, y: -1 }, { x: 6, y: -1 }, { x: 5, y: 1 }] })
    expect(new Set(status(nær.utkast))).toEqual(new Set(['endret']))
    // Drikkeposten er ikke et hinder.
    expect(status(leggTilSymbol(u, { art: 'drikke', punkter: [{ x: 5, y: 0 }] }).utkast)).toEqual(status(u))
  })

  it('et nytt kart er sitt eget tilfelle', () => {
    expect(new Set(status(regnet(start()), 'et-annet'))).toEqual(new Set(['kart']))
  })

  it('strekket deles av løypene, også motsatt vei, men ikke når løypa har egne forbud', () => {
    const u = regnet(start())
    const { utkast, id } = nyLøype(u, 'Tilbake')
    const event = { ...utkast.event, courses: utkast.event.courses.map((l) => (l.id === id ? { ...l, controlIds: [P32, P31] } : l)) }
    expect(lovligeStrekk(event, event.courses.find((l) => l.id === id)!, 'k')[0]!.status).toBe('fersk')

    const eget = leggTilSymbol(u, { art: 'forbudt-område', punkter: [{ x: 4, y: 4 }, { x: 6, y: 4 }, { x: 5, y: 6 }], løyper: [B] }).utkast
    expect(new Set(status(eget))).toEqual(new Set(['fersk']))
    expect(new Set(status(eget, 'k', B))).toEqual(new Set(['mangler']))
    const begge = settLovligeVeier(lovlig(eget, B), B, [vei(START, P32, [{ x: 0, y: 10 }])])
    expect(begge.event.veivalg!.filter((v) => v.courseId === B)).toHaveLength(1)
    expect(løype(begge, B).lengthM).toBe(200 + 141)
  })

  it('den lovlige veien kan tas bort, så den regnes igjen', () => {
    const u = fjernLovligVei(medOmvei(), A, P31, P32)
    expect(løype(u).lengthM).toBe(400)
    expect(u.event.veivalg).toBeUndefined()
  })
})

describe('veivalgene i løypefila', () => {
  const skrevet = (u: Løypeutkast, fil = FIL) => skrivLøyperPpen(fil, u.event)

  it('beste veivalg, lovlig vei, målemåten og stigningen overlever lagring', () => {
    let u = medOmvei()
    u = settBesteVei(u, START, P31, [{ x: 5, y: 3.127 }])
    u = settBesteVei(u, P32, P33, [])
    u = settLovligeVeier(u, A, [vei(P33, MÅL, null, 'k.n')])
    u = endreLøype(u, A, { regnetStigning: { m: 43, grunnlag: 'abc' } })
    const { text, event } = skrevet(u)
    expect(text).toContain('layout-best-route="5,3.13"')
    expect(text).toContain('layout-length="legal"')
    expect(text).toContain('climb="45"')
    const lest = parsePpen(text)
    expect(erEndret(lest, u.event)).toBe(false)
    expect(erEndret(event, lest)).toBe(false)
    expect(lest.courses[0]).toMatchObject({ lengthM: 560, lengdemåling: 'lovlig', climbM: 45, regnetStigning: { m: 43, grunnlag: 'abc' } })
    expect(lest.courses[1]!.lengdemåling).toBeUndefined()
    // De rette strekkene har fortsatt ingen knekk.
    expect(lest.legs).toEqual([])
    expect(lest.veivalg!.find((v) => v.fromId === P33)!.lovlig).toEqual({ punkter: [], grunnlag: 'k.n', ingen: true })
  })

  it('tas bort igjen, og <leg> med det når det var alt som sto der', () => {
    const { text } = skrevet(settBesteVei(start(), START, P31, [{ x: 5, y: 3 }]))
    expect(text).toContain('<leg')
    const u = settBesteVei(startUtkast(parsePpen(text)), START, P31, null)
    expect(skrevet(u, text).text).not.toContain('<leg')
  })

  it('står ved siden av knekk og merking på det samme strekket', () => {
    const { text } = skrevet(settMerking(medOmvei(), P31, P32, 'hele'))
    const lest = parsePpen(text)
    expect(lest.legs).toHaveLength(1)
    expect(lest.veivalg).toHaveLength(1)
    expect(text.match(/<leg /g)).toHaveLength(1)
  })

  it('et strekk ingen løype går lenger, er ikke med i fila', () => {
    const u = medOmvei()
    const event = { ...u.event, courses: [{ ...løype(u), controlIds: [START, P32] }] }
    expect(ryddVeivalg(event).veivalg).toBeUndefined()
    expect(ryddVeivalg(u.event)).toBe(u.event)
    expect(slettPost(u, P32).event.veivalg).toEqual([])
  })

  it('tallene i stigningen: skrevet for hånd går foran det regnede', () => {
    const u = endreLøype(start(), A, { regnetStigning: { m: 43, grunnlag: 'abc' } })
    expect(stigningskilde(løype(u))).toBe('regnet')
    const hånd = endreLøype(u, A, { climbM: 60 })
    expect(løype(hånd)).toMatchObject({ climbM: 60 })
    expect(løype(hånd).regnetStigning).toBeUndefined()
    // Endret i Purple Pen, med merket fra appen stående.
    const lest = parsePpen(skrevet(u).text.replace('climb="45"', 'climb="70"'))
    expect(stigningskilde(lest.courses[0]!)).toBe('skrevet')
    expect(stigningskilde(lest.courses[1]!)).toBeNull()
  })

  it('attributtene leses som de skrives, og tåler rot', () => {
    expect(besteFraAttributt(besteTilAttributt([{ x: 1.234, y: -5 }]))).toEqual([{ x: 1.23, y: -5 }])
    expect(besteFraAttributt(besteTilAttributt([]))).toEqual([])
    expect(besteFraAttributt(null)).toBeUndefined()
    expect(besteFraAttributt('1,2 tull')).toBeUndefined()
    const veier = [
      { vei: { punkter: [], grunnlag: 'k.1', ingen: true as const } },
      { courseId: '3', vei: { punkter: [{ x: 1, y: 2 }], grunnlag: 'k.2', egen: true as const } },
    ]
    expect(lovligFraAttributt(lovligTilAttributt(veier))).toEqual(veier)
    expect(lovligFraAttributt('tull;;1:2')).toEqual([])
  })

  it('en gjest får bare veivalgene i løypene sine', () => {
    let u = settLovligeVeier(lovlig(start()), A, [vei(P31, P32, OMVEI)])
    u = settLovligeVeier(u, B, [vei(START, P32, [{ x: 3, y: 3 }])])
    const { text, event } = skrevet(u)
    const bareB = silArrangement(event, new Set([B]))
    expect(bareB.veivalg!.map((v) => [v.fromId, v.toId])).toEqual([[START, P32]])
    expect(silPpen(text, new Set([B]))).not.toContain('22,5')
  })
})

describe('OCAD-løypefiler', () => {
  it('veivalg og målemåten gjør om til Purple Pen; et regnet tall for stigningen gjør det ikke', () => {
    const før = start().event
    expect(hvorforIkkeOcad9(før, settBesteVei(start(), START, P31, []).event)).toMatch(/veivalgene/)
    expect(hvorforIkkeOcad9(før, lovlig(start()).event)).toMatch(/løypa A/)
    expect(hvorforIkkeOcad9(før, endreLøype(start(), A, { regnetStigning: { m: 20, grunnlag: 'x' } }).event)).toBeNull()
  })

  it('id-ene følger med når fila gjøres om', () => {
    const { event, nyId } = purplePenIder(medOmvei().event)
    expect(event.veivalg![0]).toMatchObject({ fromId: nyId.get(P31), toId: nyId.get(P32) })
    expect(event.courses[0]!.lengdemåling).toBe('lovlig')
  })
})

describe('stigningen langs beste veivalg', () => {
  it('veivalget går foran den lovlige veien, som går foran streken', () => {
    let u = medOmvei()
    const bane = (x: Løypeutkast) => {
      const b = stigningsbane(x.event, løype(x))
      const c = (id: string) => x.event.controls.find((k) => k.id === id)!
      return b(c(P31), c(P32))
    }
    expect(bane(u)).toMatchObject({ langs: 'lovlig', bane: [{ x: 10, y: 0 }, ...OMVEI, { x: 10, y: 10 }] })
    expect(bane(settMerking(u, P31, P32, 'hele')).langs).toBe('merket')
    u = settBesteVei(u, P31, P32, [{ x: 14, y: 5 }])
    expect(bane(u)).toMatchObject({ langs: 'beste', bane: [{ x: 10, y: 0 }, { x: 14, y: 5 }, { x: 10, y: 10 }] })
    expect(bane(start()).langs).toBe('rett')
  })

  it('veivalget gjelder strekket løpt andre veien til det får sitt eget', () => {
    let u = settBesteVei(start(), P32, P31, [{ x: 14, y: 5 }, { x: 13, y: 2 }])
    const beste = () => {
      const c = (id: string) => u.event.controls.find((k) => k.id === id)!
      return stigningsbane(u.event, løype(u))(c(P31), c(P32)).bane.slice(1, -1)
    }
    expect(beste()).toEqual([{ x: 13, y: 2 }, { x: 14, y: 5 }])
    u = settBesteVei(u, P31, P32, null)
    expect(beste()).toEqual([])
    expect(u.event.veivalg).toBeUndefined()
  })

  it('merket er det samme om den lovlige veien er regnet eller ikke, og endres med veivalget', () => {
    const merke = (u: Løypeutkast, georef = 'g') => stigningsgrunnlag(u.event, løype(u), 'k', georef)
    const u = start()
    expect(merke(settLovligeVeier(u, A, [vei(P31, P32, OMVEI)]))).toBe(merke(u))
    expect(merke(settBesteVei(u, P31, P32, OMVEI))).not.toBe(merke(u))
    expect(merke(flyttPost(u, P31, { x: 10, y: 1 }))).not.toBe(merke(u))
    expect(merke(u, 'en annen')).not.toBe(merke(u))
  })

  it('oppgaven og svaret: summen for løypa, og hvor mange strekk som har veivalg', () => {
    const u = settBesteVei(start(), START, P31, [])
    const oppsett = stigningsoppsett(u.event, løype(u))
    expect(oppsett.par).toHaveLength(4)
    expect(oppsett.rekker).toEqual([[0, 1, 2, 3]])
    const s = løypestigning(oppsett, [[{ opp: 10.4, ned: 0 }, { opp: 0, ned: 3 }, { opp: 5, ned: 1 }, { opp: 0, ned: 0 }]], 10000, 'x')
    expect(s).toMatchObject({ m: 15, medVeivalg: 1 })
    expect(s.spenn).toBeUndefined()
    expect(s.strekk[0]).toEqual({ fraId: START, tilId: P31, langs: 'beste', lengdeM: 100, opp: 10, ned: 0 })

    const g = lagGafling(start(), A, 1, 'gafling', 2)
    const go = stigningsoppsett(g.event, løype(g))
    const sum = løypestigning(go, go.rekker.map((r, i) => r.map(() => ({ opp: i + 1, ned: 0 }))), 10000, 'x')
    expect(sum.spenn!.maks).toBeGreaterThan(sum.spenn!.min)
  })
})

describe('forslaget til veivalg', () => {
  it('har færre punkter enn den lovlige veien, og ligger tett på den', () => {
    const bane = [{ x: 0, y: 0 }, { x: 5, y: 0.1 }, { x: 10, y: 0 }, { x: 10.1, y: 0.1 }, { x: 10, y: 10 }]
    expect(grovere(bane)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }])
    expect(grovere(bane, 0.01).length).toBeGreaterThan(3)
    expect(grovere([{ x: 1, y: 1 }, { x: 2, y: 2 }])).toHaveLength(2)
  })
})

describe('det arbeideren får', () => {
  it('påtrykket i løypa, med åpningen på langs av kryssingspunktet', () => {
    let u = leggTilSymbol(start(), { art: 'forbudt-grense', punkter: [{ x: 0, y: 5 }, { x: 20, y: 5 }] }).utkast
    u = leggTilSymbol(u, { art: 'kryssingspunkt', punkter: [{ x: 5, y: 5 }], vinkel: 0 }).utkast
    u = leggTilSymbol(u, { art: 'stengt-område', punkter: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], løyper: [B] }).utkast
    const h = løypehindre(u.event, løype(u))
    expect(h.grenser).toHaveLength(1)
    expect(h.flater).toHaveLength(0)
    expect(h.kryssinger).toEqual([{ punkt: { x: 5, y: 5 }, vinkel: 90 }])
    expect(løypehindre(u.event, løype(u, B)).flater).toHaveLength(1)
  })

  it('den merkede delen av et strekk ligger fast', () => {
    const u = settMerking(start(), P31, P32, 'første-del', { x: 10, y: 4 })
    const oppgaver = veioppgaver(u.event, løype(u), lovligeStrekk(u.event, løype(u), 'k'))
    expect(oppgaver).toHaveLength(4)
    expect(oppgaver[1]!.merket).toEqual({ ende: 'fra', bane: [{ x: 10, y: 0 }, { x: 10, y: 4 }] })
    const hel = settMerking(start(), P31, P32, 'hele')
    expect(veioppgaver(hel.event, løype(hel), lovligeStrekk(hel.event, løype(hel), 'k'))).toHaveLength(3)
  })

  it('sida av detaljen leses av kolonne G', () => {
    const post = (ref: string) => ({ descriptions: [{ box: 'G' as const, ref }] })
    expect(postside(post('12.1N'))).toEqual({ x: 0, y: 1 })
    expect(postside(post('12.5SW'))).toEqual({ x: -1, y: -1 })
    // Et innvendig hjørne peker inn i bygningen, og løperen står på den andre siden.
    expect(postside(post('12.4SW'))).toEqual({ x: 1, y: 1 })
    expect(postside(post('12.4N'))).toEqual({ x: 0, y: -1 })
    expect(postside(post('12.14'))).toBeUndefined()
    expect(postside({ descriptions: [] })).toBeUndefined()
  })
})

describe('merket for kartet', () => {
  it('skiller to versjoner med samme filstørrelse, og tåler formatet i .ppen', () => {
    const a = kartmerke({ id: 'a1', byteLength: 1000 })
    expect(kartmerke({ id: 'a1', byteLength: 1000 })).toBe(a)
    expect(kartmerke({ id: 'b2', byteLength: 1000 })).not.toBe(a)
    expect(a).toMatch(/^[a-z0-9]+$/)
  })
})
