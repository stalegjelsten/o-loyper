import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import type { Paatrykk } from './kartnorm'
import { erstattTekstmakroer, iVisningen } from './layoutverktoy'
import {
  dupliserLøype,
  fjernFraLøype,
  flyttILøype,
  leggTilObjekt,
  leggTilPost,
  objekterFor,
  settDelUtskrift,
  settDelValg,
  settInnILøype,
  settKartbyttePåPost,
  settKartutdelingPlass,
  settKartutdelingPåStrekk,
  slettPost,
  startUtkast,
  velgDel,
} from './loypelegging'
import {
  delvisning,
  effektivtStrekk,
  harKartvending,
  kartutdelingerPåStrekk,
  løypedeler,
  løypeStrekkGeometri,
  midtpunktPåStrekk,
  utskriftForDel,
} from './loypedeler'
import { ringSvg, strekkuttKartMm } from './postsymbol'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { FARGE_LILLA_OVRE, tegnLøype } from './trykk/loypeTegner'
import { Tegneliste, type Farge } from './trykk/tegneliste'
import { pdfFilnavn, standardvalg, utskriftsoppsett } from './trykk/utskriftsvalg'

const PAATRYKK: Paatrykk = {
  kartmålestokk: 10000,
  utskriftsmålestokk: 10000,
  modus: 'utskrift',
}

const GRUNNFIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Langdistanse</title>
    <map kind="OCAD" scale="10000">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="20" y="0" /></control>
  <control id="3" kind="normal"><code>32</code><location x="40" y="0" /></control>
  <control id="4" kind="normal"><code>33</code><location x="60" y="20" /></control>
  <control id="5" kind="normal"><code>34</code><location x="80" y="20" /></control>
  <control id="6" kind="finish"><location x="100" y="20" /><description box="all" iof-2004-ref="14.3" /></control>
  <course id="1" kind="normal" order="1">
    <name>Lang</name>
    <labels label-kind="sequence" />
    <first course-control="1" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="3"><next course-control="4" /></course-control>
  <course-control id="4" control="4"><next course-control="5" /></course-control>
  <course-control id="5" control="5"><next course-control="6" /></course-control>
  <course-control id="6" control="6" />
</course-scribe-event>`

describe('løypedeler og delvisning', () => {
  it('gir én del for en løype uten kartbytte', () => {
    const ev = parsePpen(GRUNNFIL)
    const løype = ev.courses[0]!
    const deler = løypedeler(ev, løype)
    expect(deler).toHaveLength(1)
    expect(deler[0]).toMatchObject({
      del: 0,
      antall: 1,
      førstePostnummer: 1,
      starterPåKartbyttePost: false,
    })
  })

  it('deler løypa ved kartbytte på vanlig post og fortsetter postnummereringen', () => {
    const start = startUtkast(parsePpen(GRUNNFIL))
    const u = settKartbyttePåPost(start, '1', 2, { aktiv: true, vending: true })
    const løype = u.event.courses[0]!

    expect(harKartvending(løype)).toBe(true)

    const deler = løypedeler(u.event, løype)
    expect(deler).toHaveLength(2)
    expect(deler[0]).toMatchObject({
      del: 0,
      antall: 2,
      controlIds: ['pp:1', 'pp:2', 'pp:3'],
      førstePostnummer: 1,
      starterPåKartbyttePost: false,
      slutterMedKartbytte: { påVanligPost: true, vending: true },
    })
    expect(deler[1]).toMatchObject({
      del: 1,
      antall: 2,
      controlIds: ['pp:3', 'pp:4', 'pp:5', 'pp:6'],
      førstePostnummer: 3,
      starterPåKartbyttePost: true,
    })

    const del1 = delvisning(u.event, løype, 0)
    expect(del1.kartbytteStartId).toBeNull()
    expect(del1.sekvens.get('pp:2')).toEqual([1])
    expect(del1.sekvens.get('pp:3')).toEqual([2])

    const del2 = delvisning(u.event, løype, 1)
    expect(del2.kartbytteStartId).toBe('pp:3')
    expect(del2.sekvens.has('pp:3')).toBe(false)
    expect(del2.sekvens.get('pp:4')).toEqual([3])
    expect(del2.sekvens.get('pp:5')).toEqual([4])
  })

  it('deler løypa ved eget kartbyttepunkt (map-exchange)', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    const ny = leggTilPost(u, 'map-exchange', { x: 50, y: 10 })
    u = settInnILøype(ny.utkast, '1', ny.id, 3)
    const løype = u.event.courses[0]!
    const deler = løypedeler(u.event, løype)

    expect(deler).toHaveLength(2)
    expect(deler[0]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', ny.id])
    expect(deler[0]!.slutterMedKartbytte).toEqual({ påVanligPost: false, vending: false })
    expect(deler[1]!.controlIds).toEqual([ny.id, 'pp:4', 'pp:5', 'pp:6'])
    expect(deler[1]!.starterPåKartbyttePost).toBe(false)
    expect(deler[1]!.førstePostnummer).toBe(3)
  })

  it('tar med ekstraMål på Del 1 når visMål er aktivert i delValg', () => {
    let u = settKartbyttePåPost(startUtkast(parsePpen(GRUNNFIL)), '1', 2, { aktiv: true })
    u = settDelValg(u, '1', 0, { visMål: true })
    const løype = u.event.courses[0]!
    expect(delvisning(u.event, løype, 0).ekstraMål?.id).toBe('pp:6')
    expect(delvisning(u.event, løype, 1).ekstraMål).toBeUndefined()
  })
})

describe('ppen-roundtrip for kartbytte, kartutdeling og deler', () => {
  it('skriver og leser map-exchange, map-flip, part-options, part print-area og delspesifikke objekter', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = settKartbyttePåPost(u, '1', 2, { aktiv: true, vending: true })
    u = settDelValg(u, '1', 0, { visMål: true })
    u = settDelUtskrift(u, '1', 0, {
      område: { minX: -10, minY: -20, maxX: 60, maxY: 30 },
      ark: { bredde: 297, høyde: 210 },
    })
    u = settDelUtskrift(u, '1', 1, {
      område: { minX: 30, minY: -10, maxX: 120, maxY: 40 },
      ark: { bredde: 297, høyde: 210 },
    })
    const b1 = leggTilObjekt(u, {
      art: 'beskrivelse',
      punkter: [{ x: 0, y: 25 }, { x: 6, y: 25 }],
      løyper: ['1'],
      deler: { '1': [0] },
    })
    u = b1.utkast

    const skrevet = skrivLøyperPpen(GRUNNFIL, u.event)
    expect(skrevet.text).toContain('map-exchange="true"')
    expect(skrevet.text).toContain('map-flip="true"')
    expect(skrevet.text).toContain('<part-options part="0" show-finish="true" />')
    expect(skrevet.text).toContain('part="0"')
    expect(skrevet.text).toContain('part="1"')

    const lest = parsePpen(skrevet.text)
    const løype = lest.courses[0]!
    expect(løype.kartbytter).toEqual([{ plass: 2, vending: true }])
    expect(løype.delValg).toEqual({ 0: { visMål: true } })
    expect(løype.delUtskrift?.[0]?.område).toEqual({ minX: -10, minY: -20, maxX: 60, maxY: 30 })
    expect(løype.delUtskrift?.[1]?.område).toEqual({ minX: 30, minY: -10, maxX: 120, maxY: 40 })
    expect(lest.objekter?.[0]?.deler).toEqual({ '1': [0] })
    expect(objekterFor(lest, '1', 0)).toHaveLength(1)
    expect(objekterFor(lest, '1', 1)).toHaveLength(0)
  })

  it('skriver og leser kartutdeling (map-issue + map-issue-location) og map-issue-middle på strekk', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    const ku = leggTilPost(u, 'map-issue', { x: -15, y: 0 })
    u = settInnILøype(ku.utkast, '1', ku.id)
    expect(u.event.courses[0]!.controlIds[0]).toBe(ku.id)
    expect(u.event.courses[0]!.controlIds[1]).toBe('pp:1')

    u = settKartutdelingPlass(u, ku.id, 'midt')
    const midt = midtpunktPåStrekk(u.event, ku.id, 'pp:1', '1')!
    expect(midt).toEqual({ x: -7.5, y: 0 })
    u = settKartutdelingPåStrekk(u, ku.id, 'pp:1', midt)

    const skrevet = skrivLøyperPpen(GRUNNFIL, u.event)
    expect(skrevet.text).toContain('kind="map-issue"')
    expect(skrevet.text).toContain('map-issue-location="middle"')
    expect(skrevet.text).toContain('kind="map-issue-middle"')

    const lest = parsePpen(skrevet.text)
    const lestKu = lest.controls.find((c) => c.kind === 'map-issue')!
    expect(lestKu.kartutdelingPlass).toBe('midt')
    const lestLeg = lest.legs?.find((l) => l.fromId === lestKu.id && l.toId === 'pp:1')
    expect(lestLeg?.kartutdelingPunkt).toEqual({ x: -7.5, y: 0 })
    expect(lestLeg?.merking).toBe('ingen')
  })
})

describe('indekshåndtering for kartbytter og delvalg ved redigering', () => {
  it('justerer kartbytte-indeks når poster settes inn, flyttes, fjernes og slettes', () => {
    let u = settKartbyttePåPost(startUtkast(parsePpen(GRUNNFIL)), '1', 2, { aktiv: true })
    // Sett inn kartutdeling før start -> alle indekser forskyves +1
    const ku = leggTilPost(u, 'map-issue', { x: -10, y: 0 })
    u = settInnILøype(ku.utkast, '1', ku.id)
    expect(u.event.courses[0]!.kartbytter).toEqual([{ plass: 3 }])

    // Flytt bytteposten ett steg fram (indeks 3 -> 4)
    u = flyttILøype(u, '1', 3, 1)
    expect(u.event.courses[0]!.kartbytter).toEqual([{ plass: 4 }])

    // Fjern posten foran (indeks 2) -> bytteposten rykker til indeks 3
    u = fjernFraLøype(u, '1', 2)
    expect(u.event.courses[0]!.kartbytter).toEqual([{ plass: 3 }])

    // Dupliser løypa -> kartbyttet følger med til kopien
    const kopi = dupliserLøype(u, '1')!
    expect(kopi.utkast.event.courses[1]!.kartbytter).toEqual([{ plass: 3 }])

    // Slett selve bytteposten -> kartbyttet ryddes bort
    const byttePostId = u.event.courses[0]!.controlIds[3]!
    u = slettPost(u, byttePostId)
    expect(u.event.courses[0]!.kartbytter).toBeUndefined()
  })

  it('velgDel veksler enkeltvise deler og nullstiller når alle deler er valgt', () => {
    expect(velgDel(undefined, '1', 2, 1, false)).toEqual({ '1': [0] })
    expect(velgDel({ '1': [0] }, '1', 2, 1, true)).toBeUndefined()
    // Siste gjenværende del kan ikke slås av
    expect(velgDel({ '1': [0] }, '1', 2, 0, false)).toEqual({ '1': [0] })
    expect(iVisningen(['1'], '1', 0, { '1': [0] })).toBe(true)
    expect(iVisningen(['1'], '1', 1, { '1': [0] })).toBe(false)
  })
})

describe('postbeskrivelse, tegning og utskrift for flerdelte løyper', () => {
  it('bygger postbeskrivelse per del med kartvending og fortløpende nummerering', () => {
    const u = settKartbyttePåPost(startUtkast(parsePpen(GRUNNFIL)), '1', 2, {
      aktiv: true,
      vending: true,
    })
    const løype = u.event.courses[0]!

    const ark1 = beskrivelsesark(u.event, løype, 1, { del: 0 })
    expect(ark1.svg).toContain('Lang (1/2)')
    // Symbolmodus tegner IOF 2024-symbolet 15.6 (kartark + vendepil), mens tekstmodus viser teksten.
    expect(ark1.svg).toContain('<rect x="330" y="16" width="140" height="68"')
    const ark1Tekst = beskrivelsesark(u.event, løype, 1, { del: 0, modus: 'tekst' })
    expect(ark1Tekst.svg).toContain('Snu kartet (kartvending)')
    expect(ark1.svg).toContain('>31<')
    expect(ark1.svg).toContain('>32<')
    expect(ark1.svg).not.toContain('>33<')

    const ark2 = beskrivelsesark(u.event, løype, 1, { del: 1 })
    expect(ark2.svg).toContain('Lang (2/2)')
    expect(ark2.svg).toContain('>33<')
    expect(ark2.svg).toContain('>34<')
    expect(ark2.svg).toContain('>3<')
    expect(ark2.svg).toContain('>4<')
    expect(ark2.svg).not.toContain('>31<')
  })

  it('tegner trekant i ring, kartutdeling midt på strekk og $(CoursePart) i loypeTegner', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    const ku = leggTilPost(u, 'map-issue', { x: -10, y: 0 })
    u = settInnILøype(ku.utkast, '1', ku.id)
    u = settKartutdelingPlass(u, ku.id, 'midt')
    u = settKartutdelingPåStrekk(u, ku.id, 'pp:1', { x: -5, y: 0 })
    u = settKartbyttePåPost(u, '1', 3, { aktiv: true })
    u = leggTilObjekt(u, {
      art: 'tekst',
      tekst: '$(CourseName) $(CoursePart)',
      punkter: [{ x: 0, y: 30 }, { x: 40, y: 20 }],
      løyper: ['1'],
    }).utkast

    const løype = u.event.courses[0]!
    expect(
      erstattTekstmakroer('$(CourseName) – $(CoursePart)', {
        event: u.event,
        løype,
        utskriftsmålestokk: 10000,
        del: 0,
        antallDeler: 2,
      }),
    ).toBe('Lang – Del 1 av 2')

    // Effektivt strekk fra map-issue til start er alltid merket, og har 0 kutt i starten
    const startPost = u.event.controls.find((c) => c.id === 'pp:1')!
    const kuPost = u.event.controls.find((c) => c.id === ku.id)!
    expect(effektivtStrekk(kuPost, startPost)?.merking).toBe('hele')
    expect(strekkuttKartMm('map-issue', PAATRYKK)).toBe(0)

    const merker = kartutdelingerPåStrekk(
      [kuPost, startPost],
      new Map((u.event.legs ?? []).map((l) => [`${l.fromId}\0${l.toId}`, l])),
    )
    expect(merker).toHaveLength(1)
    expect(merker[0]!.punkt).toEqual({ x: -5, y: 0 })
    expect(merker[0]!.vinkel).toBeCloseTo(90, 5)

    // Tegn Del 1 og Del 2 i vektor-PDF-tegneren
    const liste1 = new Tegneliste()
    const farger1: Farge[] = []
    tegnLøype(liste1, farger1, { event: u.event, løype, del: 0, paatrykk: PAATRYKK })
    // Øvre lilla inneholder både stiplet merking og kartutdeling-streken + tekstobjektet
    expect((liste1.lag.get(FARGE_LILLA_OVRE) ?? []).length).toBeGreaterThan(0)

    const liste2 = new Tegneliste()
    const farger2: Farge[] = []
    tegnLøype(liste2, farger2, { event: u.event, løype, del: 1, paatrykk: PAATRYKK })
    const tekster2 = [...liste2.lag.values()]
      .flat()
      .filter((p) => p.t === 'tekst')
      .flatMap((p) => p.linjer)
    expect(tekster2).toContain('Lang Del 2 av 2')

    // Postsymbol for kartbytteStart tegner både ring og innskrevet trekant
    const svg = ringSvg({
      kind: 'normal',
      label: '',
      labelVinkel: 45,
      color: '#b0009e',
      selected: false,
      draggable: false,
      ferdig: false,
      kartbytteStart: true,
      px: 40,
    })
    expect(svg).toContain('<circle')
    expect(svg).toContain('<polygon')
  })

  it('beregner eget utsnitt og filnavn per del i utskriftsvalg', () => {
    let u = settKartbyttePåPost(startUtkast(parsePpen(GRUNNFIL)), '1', 2, { aktiv: true })
    u = settDelUtskrift(u, '1', 1, {
      område: { minX: 30, minY: -5, maxX: 110, maxY: 35 },
      ark: { bredde: 297, høyde: 210 },
    })
    expect(utskriftForDel(u.event, '1', 1)?.område?.minX).toBe(30)
    const valg2 = standardvalg(u.event, '1', PAATRYKK, 1)
    expect(valg2.papir).toBe('fil')
    expect(valg2.del).toBe(1)
    const oppsett2 = utskriftsoppsett(u.event, valg2, PAATRYKK)
    expect(oppsett2.passer).toBe(true)
    expect(pdfFilnavn('Løp', u.event, valg2)).toBe('Løp Lang – Del 2 1-10000.pdf')
  })

  it('løypeStrekkGeometri tar med knekkretninger og alle passeringer for nummerplassering', () => {
    const poster = [
      { id: 's', code: 'S', kind: 'start' as const, x: 0, y: 0, descriptions: [] },
      { id: 'a', code: '31', kind: 'normal' as const, x: 30, y: 0, descriptions: [] },
      { id: 'b', code: '32', kind: 'normal' as const, x: 30, y: 30, descriptions: [] },
      { id: 'a', code: '31', kind: 'normal' as const, x: 30, y: 0, descriptions: [] },
      { id: 'm', code: 'M', kind: 'finish' as const, x: 60, y: 0, descriptions: [] },
    ]
    const legs = new Map([
      ['s\0a', { fromId: 's', toId: 'a', bends: [{ x: 15, y: 12 }], merking: 'ingen' as const }],
    ])
    const geo = løypeStrekkGeometri(poster, legs, () => 3)
    // Inn mot post a fra start går strekket via knekkpunktet (15, 12), ikke direkte fra (0, 0).
    expect(geo.naboer.get('a')).toEqual([
      { x: 15, y: 12 },
      { x: 30, y: 30 },
      { x: 30, y: 30 },
      { x: 60, y: 0 },
    ])
    // Strekket s->a er delt i to stykker ved knekket: første stykke hører bare til s, andre bare til a.
    expect(geo.strekk[0]).toMatchObject({ fraId: 's', til: { x: 15, y: 12 } })
    expect(geo.strekk[0]!.tilId).toBeUndefined()
    expect(geo.strekk[1]).toMatchObject({ fra: { x: 15, y: 12 }, tilId: 'a' })
    expect(geo.strekk[1]!.fraId).toBeUndefined()
  })
})
