import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import {
  effektivNummereringsstil,
  erPoengløype,
  førsteNummer,
  nummerIListe,
  poengsum,
  postEtikettPåKart,
} from './etikett'
import { byggIofXml } from './iofXml'
import type { Paatrykk } from './kartnorm'
import { endreLøype, settPostPoeng, startUtkast } from './loypelegging'
import { delvisning } from './loypedeler'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { belastningsrapport, kvalitetskontroll, postmatrise } from './rapporter'
import { tegnLøype } from './trykk/loypeTegner'
import { Tegneliste } from './trykk/tegneliste'

const GRUNNFIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Poengløp</title>
    <map kind="OCAD" scale="10000">kart.ocd</map>
  </event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="20" y="0" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="3" kind="normal"><code>32</code><location x="22" y="1" /><description box="D" iof-2004-ref="2.1" /></control>
  <control id="4" kind="finish"><location x="40" y="0" /></control>
  <course id="1" kind="normal" order="1">
    <name>Poeng</name>
    <labels label-kind="sequence" />
    <first course-control="1" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="3"><next course-control="4" /></course-control>
  <course-control id="4" control="4" />
</course-scribe-event>`

const PAATRYKK: Paatrykk = {
  kartmålestokk: 10000,
  utskriftsmålestokk: 10000,
  modus: 'utskrift',
}

describe('nummereringsstiler (label-kind) og første postnummer', () => {
  it('formaterer alle seks Purple Pen-etikettstiler korrekt', () => {
    const post = { id: 'pp:2', kind: 'normal' as const, code: '31', x: 0, y: 0, descriptions: [] }
    const base = {
      id: '1',
      name: 'L',
      controlIds: ['pp:2'],
      lengthM: 0,
      art: 'poeng' as const,
      poeng: { 'pp:2': 20 },
    }
    expect(postEtikettPåKart(post, { ...base, nummereringsstil: 'sekvens' }, [3])).toBe('3')
    expect(postEtikettPåKart(post, { ...base, nummereringsstil: 'kode' }, [3])).toBe('31')
    expect(postEtikettPåKart(post, { ...base, nummereringsstil: 'sekvens-kode' }, [3])).toBe('3-31')
    expect(postEtikettPåKart(post, { ...base, nummereringsstil: 'sekvens-poeng' }, [3])).toBe('3(20)')
    expect(postEtikettPåKart(post, { ...base, nummereringsstil: 'kode-poeng' }, [3])).toBe('31(20)')
    expect(postEtikettPåKart(post, { ...base, nummereringsstil: 'poeng' }, [3])).toBe('20')
    expect(postEtikettPåKart(post, null)).toBe('31')
  })

  it('viser høyst to numre på en rad i postlista, ellers fra og til', () => {
    expect(nummerIListe(undefined)).toBe('')
    expect(nummerIListe([6])).toBe('6')
    expect(nummerIListe([6, 7])).toBe('6/7')
    expect(nummerIListe([3, 5, 7])).toBe('3–7')
  })

  it('starter postnummerering på egendefinert first-control-ordinal i kart og beskrivelse', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = endreLøype(u, '1', { nummereringsstil: 'sekvens-kode', førstePostnummer: 11 })
    const løype = u.event.courses[0]!
    expect(førsteNummer(løype)).toBe(11)
    expect(delvisning(u.event, løype, null).sekvens.get('pp:2')).toEqual([11])
    expect(delvisning(u.event, løype, null).sekvens.get('pp:3')).toEqual([12])

    const ark = beskrivelsesark(u.event, løype)
    expect(ark.svg).toContain('>11<')
    expect(ark.svg).toContain('>12<')

    const liste = new Tegneliste()
    tegnLøype(liste, [], { event: u.event, løype, paatrykk: PAATRYKK })
    const tekster = [...liste.lag.values()]
      .flat()
      .filter((p) => p.t === 'tekst')
      .flatMap((p) => p.linjer)
    expect(tekster).toContain('11-31')
    expect(tekster).toContain('12-32')

    const skrevet = skrivLøyperPpen(GRUNNFIL, u.event)
    expect(skrevet.text).toContain('label-kind="sequence-and-code"')
    expect(skrevet.text).toContain('first-control-ordinal="11"')
    const lest = parsePpen(skrevet.text).courses[0]!
    expect(lest.nummereringsstil).toBe('sekvens-kode')
    expect(lest.førstePostnummer).toBe(11)
  })
})

describe('poengløyper (Score-O)', () => {
  it('skriver og leser kind="score", points, label-kind og score-column i .ppen', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = endreLøype(u, '1', {
      art: 'poeng',
      nummereringsstil: 'kode-poeng',
      poengkolonne: 'A',
    })
    u = settPostPoeng(u, '1', 'pp:2', 20)
    u = settPostPoeng(u, '1', 'pp:3', 30)

    const løype = u.event.courses[0]!
    expect(erPoengløype(løype)).toBe(true)
    expect(løype.lengthM).toBe(0)
    expect(effektivNummereringsstil(løype)).toBe('kode-poeng')
    expect(poengsum(løype)).toBe(50)

    const skrevet = skrivLøyperPpen(GRUNNFIL, u.event)
    expect(skrevet.text).toContain('kind="score"')
    expect(skrevet.text).toContain('label-kind="code-and-score"')
    expect(skrevet.text).toContain('score-column="A"')
    expect(skrevet.text).toContain('points="20"')
    expect(skrevet.text).toContain('points="30"')

    const lest = parsePpen(skrevet.text)
    const lestLøype = lest.courses[0]!
    expect(lestLøype.art).toBe('poeng')
    expect(lestLøype.nummereringsstil).toBe('kode-poeng')
    expect(lestLøype.poengkolonne).toBe('A')
    expect(lestLøype.poeng).toEqual({ 'pp:2': 20, 'pp:3': 30 })
    expect(lestLøype.lengthM).toBe(0)
  })

  it('tegner poengløype uten strekk mellom poster, viser poengsum i beskrivelse og Score i IOF XML', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = endreLøype(u, '1', { art: 'poeng', nummereringsstil: 'kode-poeng', poengkolonne: 'H' })
    u = settPostPoeng(u, '1', 'pp:2', 10)
    u = settPostPoeng(u, '1', 'pp:3', 40)
    const løype = u.event.courses[0]!

    // Karttegning: etiketter har kode(poeng), og det tegnes ingen strekk mellom postene
    const liste = new Tegneliste()
    tegnLøype(liste, [], { event: u.event, løype, paatrykk: PAATRYKK })
    const tekster = [...liste.lag.values()]
      .flat()
      .filter((p) => p.t === 'tekst')
      .flatMap((p) => p.linjer)
    expect(tekster).toContain('31(10)')
    expect(tekster).toContain('32(40)')

    // Beskrivelsesark viser poengsum (50 p) i stedet for 0.0 km, og poeng per post
    const ark = beskrivelsesark(u.event, løype)
    expect(ark.svg).toContain('50 p')
    expect(ark.svg).toContain('>10<')
    expect(ark.svg).toContain('>40<')

    // IOF XML 3.0 har <Score> per post og ingen <Length> / <LegLength>
    const xml = byggIofXml(u.event, { navn: 'Poengløp' })
    expect(xml).toContain('<Score>10</Score>')
    expect(xml).toContain('<Score>40</Score>')
    expect(xml).not.toContain('<Length>')
    expect(xml).not.toContain('<LegLength>')

    // Rapporter hopper over strekksjekker (kort strekk) og faste strekk i belastning, men viser poeng i matrise
    const funn = kvalitetskontroll(u.event)
    expect(funn.some((f) => f.kategori === 'kort-strekk')).toBe(false)
    expect(belastningsrapport(u.event).strekk).toHaveLength(0)
    const mat = postmatrise(u.event)
    expect(mat.rader.find((r) => r.kode === '31')?.celler).toEqual(['10p'])
    expect(mat.rader.find((r) => r.kode === '32')?.celler).toEqual(['40p'])
  })
})
