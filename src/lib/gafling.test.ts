import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import {
  alleVarianter,
  alleVarianterVisning,
  greinBokstaver,
  harGafling,
  stafettFordeling,
  variantLøype,
} from './gafling'
import { byggIofXml } from './iofXml'
import type { Paatrykk } from './kartnorm'
import {
  bruk,
  fjernFraVariant,
  gjentaplasser,
  fjernGafling,
  lagGafling,
  leggTilGrein,
  leggTilObjekt,
  leggTilPost,
  settInnIVariant,
  settSkjulVarianterPåKart,
  settStafett,
  slettPost,
  startUtkast,
  taMedIgjen,
} from './loypelegging'
import { parsePpen, skrivLøyperPpen, usedControls } from './ppen'
import { tegnLøype } from './trykk/loypeTegner'
import { Tegneliste, type Farge } from './trykk/tegneliste'

const PAATRYKK: Paatrykk = {
  kartmålestokk: 10000,
  utskriftsmålestokk: 10000,
  modus: 'utskrift',
}

const GRUNNFIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Stafett-NM</title>
    <map kind="OCAD" scale="10000">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="20" y="0" /></control>
  <control id="3" kind="normal"><code>32</code><location x="60" y="0" /></control>
  <control id="4" kind="normal"><code>33</code><location x="100" y="0" /></control>
  <control id="5" kind="finish"><location x="120" y="0" /><description box="all" iof-2004-ref="14.3" /></control>
  <control id="6" kind="normal"><code>41</code><location x="40" y="20" /></control>
  <control id="7" kind="normal"><code>42</code><location x="40" y="-30" /></control>
  <control id="8" kind="normal"><code>43</code><location x="40" y="40" /></control>
  <control id="9" kind="normal"><code>51</code><location x="60" y="25" /></control>
  <control id="10" kind="normal"><code>52</code><location x="80" y="-25" /></control>
  <course id="1" kind="normal" order="1">
    <name>H21</name>
    <secondary-title>H21</secondary-title>
    <labels label-kind="sequence" />
    <first course-control="1" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="3"><next course-control="4" /></course-control>
  <course-control id="4" control="4"><next course-control="5" /></course-control>
  <course-control id="5" control="5" />
</course-scribe-event>`

describe('gafling (fork) og sommerfugl (loop)', () => {
  it('oppretter 2- og 3-greins gafling, legger poster på hver grein og beregner varianter', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    // Gafling fra post 31 (indeks 1) til post 32 (indeks 2)
    u = lagGafling(u, '1', 1, 'gafling', 2)
    expect(harGafling(u.event.courses[0])).toBe(true)

    // Sett inn 41 (pp:6) på grein A og 42 (pp:7) på grein B
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)

    const løype = u.event.courses[0]!
    const varianter = alleVarianter(u.event, løype)
    expect(varianter.map((v) => v.kode)).toEqual(['A', 'B'])
    expect(varianter[0]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:6', 'pp:3', 'pp:4', 'pp:5'])
    expect(varianter[1]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:7', 'pp:3', 'pp:4', 'pp:5'])
    // Grein B er lenger (y = -30 vs y = 20)
    expect(varianter[1]!.lengdeM).toBeGreaterThan(varianter[0]!.lengdeM)

    // Legg til en tredje grein C og sett inn 43 (pp:8)
    const splitId = løype.ledd!.find((l) => l.gafling)!.id
    u = leggTilGrein(u, '1', splitId)
    u = settInnIVariant(u, '1', 'C', 'pp:8', 1)
    const tre = alleVarianter(u.event, u.event.courses[0]!)
    expect(tre.map((v) => v.kode)).toEqual(['A', 'B', 'C'])
    expect(tre[2]!.controlIds).toContain('pp:8')

    // Alle greinpostene regnes som i bruk
    const brukt = bruk(u.event)
    expect(brukt.get('pp:6')).toBe(1)
    expect(brukt.get('pp:7')).toBe(1)
    expect(brukt.get('pp:8')).toBe(1)
    expect(usedControls(u.event).map((c) => c.id)).toEqual(
      expect.arrayContaining(['pp:6', 'pp:7', 'pp:8']),
    )

    // «Alle varianter»-visningen samler alle strekk fra alle greiner
    const alle = alleVarianterVisning(u.event, u.event.courses[0]!)
    expect(alle.strekkPar).toEqual(
      expect.arrayContaining([
        { fromId: 'pp:2', toId: 'pp:6' },
        { fromId: 'pp:2', toId: 'pp:7' },
        { fromId: 'pp:2', toId: 'pp:8' },
      ]),
    )
  })

  it('oppretter sommerfugl (2 sløyfer) som gir variantene AB og BA og kan fjernes rent', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    // Sommerfugl forankret på post 32 (indeks 2)
    u = lagGafling(u, '1', 2, 'sløyfe', 2)
    const etterSløyfe = u.event.courses[0]!
    expect(alleVarianter(u.event, etterSløyfe).map((v) => v.kode)).toEqual(['AB', 'BA'])

    // I variant AB er indeks 2 inngang til sløyfe A, indeks 3 er inngang til sløyfe B
    u = settInnIVariant(u, '1', 'AB', 'pp:9', 2)
    // Etter at pp:9 er lagt i sløyfe A, ligger inngang til sløyfe B på indeks 4 i AB
    u = settInnIVariant(u, '1', 'AB', 'pp:10', 4)

    const varianter = alleVarianter(u.event, u.event.courses[0]!)
    expect(varianter.map((v) => v.kode)).toEqual(['AB', 'BA'])
    expect(varianter[0]!.controlIds).toEqual([
      'pp:1', 'pp:2', 'pp:3', 'pp:9', 'pp:3', 'pp:10', 'pp:3', 'pp:4', 'pp:5',
    ])
    expect(varianter[1]!.controlIds).toEqual([
      'pp:1', 'pp:2', 'pp:3', 'pp:10', 'pp:3', 'pp:9', 'pp:3', 'pp:4', 'pp:5',
    ])

    // I «Alle varianter» får 51 (pp:9) postnumrene 3 og 5
    const alle = alleVarianterVisning(u.event, u.event.courses[0]!)
    expect(alle.sekvens.get('pp:9')).toEqual([3, 5])
    expect(alle.sekvens.get('pp:10')).toEqual([3, 5])

    // Fjern sommerfuglen -> tilbake til ren lineær løype uten `ledd`
    const splitId = u.event.courses[0]!.ledd!.find((l) => l.gafling)!.id
    u = fjernGafling(u, '1', splitId)
    expect(harGafling(u.event.courses[0])).toBe(false)
    expect(u.event.courses[0]!.ledd).toBeUndefined()
    expect(u.event.courses[0]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:4', 'pp:5'])
  })

  it('tar en post med en gang til i en annen sløyfe av sommerfuglen', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 2, 'sløyfe', 2)
    u = settInnIVariant(u, '1', 'AB', 'pp:9', 2)
    // AB: 1, 2, 3, 9, 3, 3, 4, 5 — plassene inntil 9 selv er ikke med, og ikke etter målet.
    const plasser = gjentaplasser(u.event, u.event.courses[0]!, 'AB', 'pp:9')
    expect(plasser.map((p) => p.etter)).not.toContain(2)
    expect(plasser.map((p) => p.etter)).not.toContain(3)
    expect(plasser.at(-1)!.etter).toBeLessThan(alleVarianter(u.event, u.event.courses[0]!)[0]!.controlIds.length - 1)

    u = taMedIgjen(u, '1', 'AB', 'pp:9', 4)
    const [ab, ba] = alleVarianter(u.event, u.event.courses[0]!)
    expect(ab!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:9', 'pp:3', 'pp:9', 'pp:3', 'pp:4', 'pp:5'])
    expect(ba!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:9', 'pp:3', 'pp:9', 'pp:3', 'pp:4', 'pp:5'])
  })

  it('gir plassene i en løype uten gafling, og setter inn etter den valgte', () => {
    const u = startUtkast(parsePpen(GRUNNFIL))
    const ider = u.event.courses[0]!.controlIds
    const plasser = gjentaplasser(u.event, u.event.courses[0]!, null, ider[1]!)
    // Ikke rett før eller etter posten selv, og ikke etter målet.
    expect(plasser.map((p) => p.etter)).toEqual(
      ider.map((_, i) => i).filter((i) => i !== 0 && i !== 1 && i !== ider.length - 1),
    )
    const etter = taMedIgjen(u, '1', null, ider[1]!, 2)
    expect(etter.event.courses[0]!.controlIds).toEqual([...ider.slice(0, 3), ider[1], ...ider.slice(3)])
  })

  it('fjerner enkeltpost fra én variant og håndterer slettPost på greinpost', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)

    // Fjern 41 (indeks 2 i variant A) — grein B beholdes urørt
    u = fjernFraVariant(u, '1', 'A', 2)
    const v1 = alleVarianter(u.event, u.event.courses[0]!)
    expect(v1[0]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:4', 'pp:5'])
    expect(v1[1]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:7', 'pp:3', 'pp:4', 'pp:5'])

    // Slett post pp:7 fra hele arrangementet
    u = slettPost(u, 'pp:7')
    const v2 = alleVarianter(u.event, u.event.courses[0]!)
    expect(v2[1]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:4', 'pp:5'])
  })
})

describe('ppen-roundtrip for gafling, sommerfugl og stafett', () => {
  it('skriver og leser tilbake fork, loop, relay, relay-branch og hide-variations-on-map', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = lagGafling(u, '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    u = settStafett(u, '1', {
      førsteLag: 101,
      lag: 6,
      etapper: 3,
      etappeGreiner: { A: 1 },
    })
    u = settSkjulVarianterPåKart(u, '1', true)

    const skrevet = skrivLøyperPpen(GRUNNFIL, u.event)
    expect(skrevet.text).toContain('variation="fork"')
    expect(skrevet.text).toContain('<variation course-control=')
    expect(skrevet.text).toContain('hide-variations-on-map="true"')
    expect(skrevet.text).toContain('<relay first-team="101" teams="6" legs="3" />')
    expect(skrevet.text).toContain('<relay-branch branch="A" leg="1" />')

    const lest = parsePpen(skrevet.text)
    const løype = lest.courses[0]!
    expect(harGafling(løype)).toBe(true)
    expect(løype.skjulVarianterPåKart).toBe(true)
    expect(løype.stafett).toEqual({
      førsteLag: 101,
      lag: 6,
      etapper: 3,
      etappeGreiner: { A: 1 },
    })
    const varianter = alleVarianter(lest, løype)
    expect(varianter.map((v) => v.kode)).toEqual(['A', 'B'])
    expect(varianter[0]!.controlIds).toContain('pp:6')
    expect(varianter[1]!.controlIds).toContain('pp:7')
    expect([...greinBokstaver(løype).values()]).toEqual(['A', 'B'])

    // Fjern gaflingen og skriv tilbake -> ingen variation-attributter igjen i fila
    const splitId = løype.ledd!.find((l) => l.gafling)!.id
    const uten = fjernGafling(startUtkast(lest), '1', splitId)
    const skrevetUten = skrivLøyperPpen(skrevet.text, uten.event)
    expect(skrevetUten.text).not.toContain('variation=')
    expect(harGafling(parsePpen(skrevetUten.text).courses[0])).toBe(false)
  })
})

describe('stafettfordeling, postbeskrivelse, tegning og IOF XML 3.0', () => {
  it('fordeler varianter jevnt på stafettlag og respekterer låste etappegreiner', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    // To påfølgende gaflinger: A/B og C/D -> 4 varianter: AC, AD, BC, BD
    u = lagGafling(u, '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    u = lagGafling(u, '1', 3, 'gafling', 2, 'A')
    const varianter = alleVarianter(u.event, u.event.courses[0]!)
    expect(varianter.map((v) => v.kode)).toEqual(['AC', 'AD', 'BC', 'BD'])

    const fordeling = stafettFordeling(varianter, {
      førsteLag: 1,
      lag: 4,
      etapper: 3,
      etappeGreiner: { A: 1 },
    })
    expect(fordeling).toHaveLength(4)
    // Etappe 1 får bare varianter med A; etappe 2 og 3 får bare varianter med B
    for (const lag of fordeling) {
      expect(lag.etapper[0]!.variantKode).toMatch(/^A/)
      expect(lag.etapper[1]!.variantKode).toMatch(/^B/)
      expect(lag.etapper[2]!.variantKode).toMatch(/^B/)
      // Ulike varianter på etappe 2 og 3
      expect(lag.etapper[1]!.variantKode).not.toBe(lag.etapper[2]!.variantKode)
    }
  })

  it('lager postbeskrivelse, karttegning og IOF XML 3.0 med CourseFamily og TeamCourseAssignment', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = lagGafling(u, '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    u = settStafett(u, '1', { førsteLag: 1, lag: 2, etapper: 2 })
    u = leggTilObjekt(u, {
      art: 'tekst',
      tekst: '$(CourseName) [$(Variation)]',
      punkter: [{ x: 0, y: 30 }, { x: 40, y: 20 }],
      løyper: ['1'],
    }).utkast

    // Legg på en klasse for å teste ClassCourseAssignment
    const eventMedKlasse = {
      ...u.event,
      courses: u.event.courses.map((c) => ({ ...c, klasser: ['H21'] })),
    }
    const løype = eventMedKlasse.courses[0]!

    // Postbeskrivelse per variant
    const arkA = beskrivelsesark(eventMedKlasse, løype, 1, { variant: 'A' })
    expect(arkA.svg).toContain('H21 A')
    expect(arkA.svg).toContain('>41<')
    expect(arkA.svg).not.toContain('>42<')

    const arkB = beskrivelsesark(eventMedKlasse, løype, 1, { variant: 'B' })
    expect(arkB.svg).toContain('H21 B')
    expect(arkB.svg).toContain('>42<')
    expect(arkB.svg).not.toContain('>41<')

    // Vektor-PDF-tegning for én variant
    const liste = new Tegneliste()
    const farger: Farge[] = []
    tegnLøype(liste, farger, { event: eventMedKlasse, løype, variant: 'B', paatrykk: PAATRYKK })
    const tekster = [...liste.lag.values()]
      .flat()
      .filter((p) => p.t === 'tekst')
      .flatMap((p) => p.linjer)
    expect(tekster).toContain('H21 B [B]')

    // Skjul variantkode på kartet
    const skjult = settSkjulVarianterPåKart(u, '1', true)
    expect(variantLøype(skjult.event, skjult.event.courses[0]!, 'B', { påKart: true }).name).toBe('H21')

    // IOF XML 3.0
    const xml = byggIofXml(eventMedKlasse, { navn: 'Stafett-NM' })
    expect(xml).toContain('<Name>H21 A</Name>')
    expect(xml).toContain('<Name>H21 B</Name>')
    expect(xml).toContain('<CourseFamily>H21</CourseFamily>')
    expect(xml).toContain('<TeamCourseAssignment>')
    expect(xml).toContain('<BibNumber>1</BibNumber>')
    expect(xml).toContain('<BibNumber>2</BibNumber>')
    expect(xml).toContain('<TeamMemberCourseAssignment>')
  })

  it('støtter ny post lagt rett inn i en variant', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
    const ny = leggTilPost(u, 'normal', { x: 40, y: 15 })
    u = settInnIVariant(ny.utkast, '1', 'B', ny.id, 1)
    const v = alleVarianter(u.event, u.event.courses[0]!)
    expect(v.find((x) => x.kode === 'A')!.controlIds).not.toContain(ny.id)
    expect(v.find((x) => x.kode === 'B')!.controlIds).toContain(ny.id)
  })
})
