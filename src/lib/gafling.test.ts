import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import {
  alleVarianter,
  alleVarianterVisning,
  endepunkter,
  finnVariant,
  kanFlyttes,
  greinBokstaver,
  greinfarger,
  harGafling,
  innsettingssted,
  kanLageDiamant,
  løypestruktur,
  medILøypa,
  punktEtterPost,
  sisteLeddIGrein,
  sløyferRundtPost,
  standardpunkt,
  variantantall,
  stafettFordeling,
  variantLøype,
  variantMedPost,
} from './gafling'
import { byggIofXml } from './iofXml'
import type { Paatrykk } from './kartnorm'
import {
  bruk,
  fjernFraLøype,
  fjernFraVariant,
  gjentaplasser,
  fjernGafling,
  flyttLeddTil,
  lagDiamant,
  lagGafling,
  lagSommerfuglAvSløyfer,
  leggTilGrein,
  leggTilObjekt,
  leggTilPost,
  nærmesteStrekk,
  settInnIVariant,
  settInnVedInnsettingspunkt,
  settMaksVarianter,
  taUtLedd,
  settSkjulVarianterPåKart,
  settStafett,
  slettPost,
  startUtkast,
  taMedIgjen,
  taUtAvLøypa,
  nyLøype,
  settInnILøype,
  settKartbyttePåPost,
} from './loypelegging'
import { delvisning, løypedeler } from './loypedeler'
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
  it('gjør sløyfer rundt en post som står flere ganger på rad, om til en sommerfugl', () => {
    // Start–31–32–41–42–32–43–51–32–33–Mål: 32 med to sløyfer imellom.
    const fil = GRUNNFIL.replace(
      /<course-control id="3" control="3"><next course-control="4" \/><\/course-control>/,
      `<course-control id="3" control="3"><next course-control="6" /></course-control>
  <course-control id="6" control="6"><next course-control="7" /></course-control>
  <course-control id="7" control="7"><next course-control="8" /></course-control>
  <course-control id="8" control="3"><next course-control="9" /></course-control>
  <course-control id="9" control="8"><next course-control="10" /></course-control>
  <course-control id="10" control="9"><next course-control="11" /></course-control>
  <course-control id="11" control="3"><next course-control="4" /></course-control>`,
    )
    let u = startUtkast(parsePpen(fil))
    const før = u.event.courses[0]!
    expect(før.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:6', 'pp:7', 'pp:3', 'pp:8', 'pp:9', 'pp:3', 'pp:4', 'pp:5'])
    expect(sløyferRundtPost(før, 'pp:3')?.sløyfer).toEqual([['pp:6', 'pp:7'], ['pp:8', 'pp:9']])
    expect(sløyferRundtPost(før, 'pp:2')).toBeNull()

    u = lagSommerfuglAvSløyfer(u, '1', 'pp:3')
    const etter = u.event.courses[0]!
    expect(harGafling(etter)).toBe(true)
    const varianter = alleVarianter(u.event, etter)
    expect(varianter.map((v) => v.kode)).toEqual(['AB', 'BA'])
    expect(varianter[0]!.controlIds).toEqual(før.controlIds)
    expect(varianter[1]!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:8', 'pp:9', 'pp:3', 'pp:6', 'pp:7', 'pp:3', 'pp:4', 'pp:5'])
    expect(varianter[0]!.lengdeM).toBeCloseTo(varianter[1]!.lengdeM)
    // Nå er det en sommerfugl, og ikke noe mer å foreslå.
    expect(sløyferRundtPost(etter, 'pp:3')).toBeNull()
    // Den skrives og leses som en vanlig sommerfugl.
    const tilbake = parsePpen(skrivLøyperPpen(fil, u.event).text)
    expect(alleVarianter(tilbake, tilbake.courses[0]!).map((v) => v.kode)).toEqual(['AB', 'BA'])
  })

  it('foreslår ingen sommerfugl med bare én sløyfe', () => {
    const fil = GRUNNFIL.replace(
      /<course-control id="3" control="3"><next course-control="4" \/><\/course-control>/,
      `<course-control id="3" control="3"><next course-control="6" /></course-control>
  <course-control id="6" control="6"><next course-control="8" /></course-control>
  <course-control id="8" control="3"><next course-control="4" /></course-control>`,
    )
    expect(sløyferRundtPost(parsePpen(fil).courses[0]!, 'pp:3')).toBeNull()
  })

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

  it('lager en diamant: to varianter med de samme strekkene, som overlever .ppen', () => {
    // 31 (pp:2) til 32 (pp:3), via 42 (pp:7, tilbake) og 41 (pp:6, den andre veien)
    let u = startUtkast(parsePpen(GRUNNFIL))
    expect(kanLageDiamant(u.event, u.event.courses[0]!, 1)).toBe(true)
    // Ikke fra start, og ikke når neste post er målet
    expect(kanLageDiamant(u.event, u.event.courses[0]!, 0)).toBe(false)
    expect(kanLageDiamant(u.event, u.event.courses[0]!, 3)).toBe(false)

    u = lagDiamant(u, '1', 1, 'pp:7', 'pp:6')
    const [a, b] = alleVarianter(u.event, u.event.courses[0]!)
    expect(a!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:7', 'pp:2', 'pp:6', 'pp:3', 'pp:4', 'pp:5'])
    expect(b!.controlIds).toEqual(['pp:1', 'pp:2', 'pp:6', 'pp:3', 'pp:7', 'pp:2', 'pp:3', 'pp:4', 'pp:5'])
    const strekk = (ids: string[]) => ids.slice(1).map((id, i) => `${ids[i]}>${id}`).sort()
    expect(strekk(a!.controlIds)).toEqual(strekk(b!.controlIds))
    expect(a!.lengdeM).toBeCloseTo(b!.lengdeM, 6)

    const tilbake = parsePpen(skrivLøyperPpen(GRUNNFIL, u.event).text)
    expect(alleVarianter(tilbake, tilbake.courses[0]!).map((v) => v.controlIds)).toEqual([
      a!.controlIds,
      b!.controlIds,
    ])

    // X og Y kan ikke være endepostene eller like, og en gaflet post gir ingen ny
    const før = u.event.courses[0]
    expect(lagDiamant(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'pp:3', 'pp:6').event.courses[0]!.ledd).toBeUndefined()
    expect(lagDiamant(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'pp:6', 'pp:6').event.courses[0]!.ledd).toBeUndefined()
    expect(lagDiamant(u, '1', 1, 'pp:9', 'pp:10', 'A').event.courses[0]).toEqual(før)
  })

  it('skriver utsnittet og arket til en løype med gafling', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = lagDiamant(u, '1', 1, 'pp:7', 'pp:6')
    const utskrift = {
      målestokk: 7500,
      område: { minX: -10.5, minY: -40, maxX: 130.25, maxY: 50 },
      ark: { bredde: 297, høyde: 210 },
    }
    const event = {
      ...u.event,
      courses: u.event.courses.map((c) => ({ ...c, utskrift })),
    }
    const tilbake = parsePpen(skrivLøyperPpen(GRUNNFIL, event).text)
    const løype = tilbake.courses[0]!
    expect(løype.utskrift?.område).toEqual(utskrift.område)
    expect(løype.utskrift?.målestokk).toBe(7500)
    expect(løype.utskrift?.ark?.bredde).toBeCloseTo(297, 0)
  })

  describe('gaflinger inne i greiner', () => {
    /** Gaflet fra 31 til 32, med 41 og 43 i grein A og 42 og 51 i grein B. */
    const gaflet = () => {
      let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
      for (const [grein, post, plass] of [['A', 'pp:6', 1], ['A', 'pp:8', 2], ['B', 'pp:7', 1], ['B', 'pp:9', 2]] as const) {
        u = settInnIVariant(u, '1', grein, post, plass)
      }
      return u
    }
    const koder = (u: ReturnType<typeof gaflet>) => alleVarianter(u.event, u.event.courses[0]!).map((v) => v.kode)

    it('gir hver grein sin bokstav, i rekkefølgen til Purple Pen', () => {
      // Videre gafling fra 41 i grein A.
      let u = lagGafling(gaflet(), '1', 2, 'gafling', 2, 'A')
      expect(koder(u)).toEqual(['AC', 'AD', 'B'])
      // Og fra 42 i grein B: Purple Pen tar den første greina til slutt.
      u = lagGafling(u, '1', 2, 'gafling', 2, 'B')
      expect(koder(u)).toEqual(['AE', 'AF', 'BC', 'BD'])

      // Kodene peker på hver sin variant, så en post kan settes i én av dem.
      u = settInnIVariant(u, '1', 'AF', 'pp:10', 2)
      const med = alleVarianter(u.event, u.event.courses[0]!).filter((v) => v.controlIds.includes('pp:10'))
      expect(med.map((v) => v.kode)).toEqual(['AF'])
      const tilbake = parsePpen(skrivLøyperPpen(GRUNNFIL, u.event).text)
      expect(alleVarianter(tilbake, tilbake.courses[0]!).map((v) => [v.kode, v.controlIds])).toEqual(
        alleVarianter(u.event, u.event.courses[0]!).map((v) => [v.kode, v.controlIds]),
      )
    })

    it('gir sløyfene i en sommerfugl inne i en grein hver sin bokstav', () => {
      expect(koder(lagGafling(gaflet(), '1', 2, 'sløyfe', 2, 'A'))).toEqual(['ACD', 'ADC', 'B'])
    })
  })

  it('gir løypa som struktur: gaflingen som én blokk med greinene sine', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = lagGafling(u, '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'A', 'pp:8', 2)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    // Sommerfugl på 32 (pp:3), etter gaflingen
    const A = alleVarianter(u.event, u.event.courses[0]!)[0]!
    u = lagGafling(u, '1', A.controlIds.indexOf('pp:3'), 'sløyfe', 2, 'A')
    const enkel = (ledd: ReturnType<typeof løypestruktur>): unknown[] =>
      ledd.map((l) =>
        l.slag === 'post'
          ? l.postId
          : { [l.type]: l.greiner.map((g) => [g.bokstav, ...enkel(g.innhold)]) },
      )
    expect(enkel(løypestruktur(u.event.courses[0]!))).toEqual([
      'pp:1',
      'pp:2',
      { gafling: [['A', 'pp:6', 'pp:8'], ['B', 'pp:7']] },
      'pp:3',
      { sløyfe: [['C'], ['D']] },
      'pp:4',
      'pp:5',
    ])
    // Uten gafling er det bare postene
    expect(enkel(løypestruktur(startUtkast(parsePpen(GRUNNFIL)).event.courses[0]!))).toEqual([
      'pp:1', 'pp:2', 'pp:3', 'pp:4', 'pp:5',
    ])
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
    // Variantkoden står ikke i postbeskrivelsen
    expect(arkA.svg).not.toContain('H21 A')
    expect(arkA.svg).toContain('>41<')
    expect(arkA.svg).not.toContain('>42<')

    const arkB = beskrivelsesark(eventMedKlasse, løype, 1, { variant: 'B' })
    expect(arkB.svg).not.toContain('H21 B')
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

  it('skriver løperlista inn i IOF XML, og navnet på kartet til løperen', () => {
    let u = startUtkast(parsePpen(GRUNNFIL))
    u = lagGafling(u, '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    u = settStafett(u, '1', { førsteLag: 1, lag: 2, etapper: 2 })
    const løper = { navn: 'Kari Nordmann', startnr: '12', gafling: 'A' }
    const xml = byggIofXml(u.event, {
      navn: 'Stafett',
      løperlister: {
        '1': [
          { id: 'c', navn: 'Per & Pål', lag: 'Heimby 1', startnr: '3', etappe: 2, gafling: 'B' },
          { id: 'b', navn: 'Ola', lag: 'Heimby 1', startnr: '3', etappe: 1, gafling: 'A' },
          { id: 'a', ...løper },
          { id: 'd', navn: 'Uten gafling' },
        ],
      },
    })
    const dok = new DOMParser().parseFromString(xml, 'application/xml')
    const person = dok.querySelector('PersonCourseAssignment')!
    expect([...person.children].map((e) => `${e.tagName}=${e.textContent}`)).toEqual([
      'BibNumber=12',
      'PersonName=Kari Nordmann',
      'CourseName=H21 A',
      'CourseFamily=H21',
    ])
    // Lista går foran stafettoppsettet, som ellers ville gitt to lag.
    expect(dok.querySelectorAll('PersonCourseAssignment, TeamCourseAssignment')).toHaveLength(2)
    const lag = dok.querySelector('TeamCourseAssignment')!
    expect([...lag.children].slice(0, 2).map((e) => e.textContent)).toEqual(['3', 'Heimby 1'])
    expect([...lag.querySelectorAll('TeamMemberCourseAssignment')].map((m) => [...m.children].map((e) => e.textContent))).toEqual([
      ['1', 'Ola', 'H21 A', 'H21'],
      ['2', 'Per & Pål', 'H21 B', 'H21'],
    ])
    // Skjemaet vil ha løperne før lagene.
    expect(person.compareDocumentPosition(lag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    u = leggTilObjekt(u, {
      art: 'tekst',
      tekst: '$(BibNumber) $(Runner)',
      punkter: [{ x: 0, y: 30 }, { x: 40, y: 20 }],
      løyper: ['1'],
    }).utkast
    const tekst = (til?: typeof løper) => {
      const liste = new Tegneliste()
      tegnLøype(liste, [], { event: u.event, løype: u.event.courses[0]!, variant: 'A', paatrykk: PAATRYKK, ...(til ? { løper: til } : {}) })
      return [...liste.lag.values()].flat().filter((p) => p.t === 'tekst').flatMap((p) => p.linjer)
    }
    expect(tekst(løper)).toContain('12 Kari Nordmann')
    expect(tekst({ ...løper, startnr: '' })).toContain('Kari Nordmann')
    expect(tekst().join('')).not.toContain('$(')
  })

  it('støtter ny post lagt rett inn i en variant', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
    const ny = leggTilPost(u, 'normal', { x: 40, y: 15 })
    u = settInnIVariant(ny.utkast, '1', 'B', ny.id, 1)
    const v = alleVarianter(u.event, u.event.courses[0]!)
    expect(v.find((x) => x.kode === 'A')!.controlIds).not.toContain(ny.id)
    expect(v.find((x) => x.kode === 'B')!.controlIds).toContain(ny.id)
  })
  describe('innsettingspunktet', () => {
    const gaflet = () => {
      let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
      u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
      return u
    }
    const løypa = (u: ReturnType<typeof gaflet>) => u.event.courses[0]!
    const rekker = (u: ReturnType<typeof gaflet>) =>
      Object.fromEntries(alleVarianter(u.event, løypa(u)).map((v) => [v.kode, v.controlIds.join(' ')]))

    it('uten noe pekt ut går posten inn foran målet, felles for variantene', () => {
      const u = gaflet()
      const punkt = standardpunkt(u.event, løypa(u))!
      const sted = innsettingssted(løypa(u), punkt)!
      expect(sted).toEqual({ fra: ['pp:4'], til: 'pp:5', grein: null })
      const satt = settInnVedInnsettingspunkt(u, '1', punkt, 'pp:9')
      expect(satt.leddId).not.toBeNull()
      expect(rekker(satt.utkast)).toEqual({
        A: 'pp:1 pp:2 pp:6 pp:3 pp:4 pp:9 pp:5',
        B: 'pp:1 pp:2 pp:3 pp:4 pp:9 pp:5',
      })
    })

    it('en post valgt i grein B gir plassen i B, også når alle variantene vises', () => {
      let u = gaflet()
      u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
      const punkt = punktEtterPost(u.event, løypa(u), 'pp:7')!
      expect(innsettingssted(løypa(u), punkt)).toEqual({
        fra: ['pp:7'],
        til: 'pp:3',
        grein: { bokstav: 'B', type: 'gafling' },
      })
      const satt = settInnVedInnsettingspunkt(u, '1', punkt, 'pp:8')
      expect(rekker(satt.utkast).B).toBe('pp:1 pp:2 pp:7 pp:8 pp:3 pp:4 pp:5')
      expect(rekker(satt.utkast).A).toBe('pp:1 pp:2 pp:6 pp:3 pp:4 pp:5')
      // Neste post kommer etter den som nettopp ble satt
      const videre = settInnVedInnsettingspunkt(satt.utkast, '1', { slag: 'etter', ledd: satt.leddId! }, 'pp:9')
      expect(rekker(videre.utkast).B).toBe('pp:1 pp:2 pp:7 pp:8 pp:9 pp:3 pp:4 pp:5')
    })

    it('en tom grein fylles fra hodet, og strekket går fra gaflingsposten til møteposten', () => {
      const u = gaflet()
      const g = løypa(u).ledd!.find((l) => l.gafling)!.gafling!
      const hodeB = g.greiner[1]!
      const ledd = sisteLeddIGrein(løypa(u), hodeB, g.sluttLedd)
      expect(ledd).toBe(hodeB)
      expect(innsettingssted(løypa(u), { slag: 'etter', ledd })).toEqual({
        fra: ['pp:2'],
        til: 'pp:3',
        grein: { bokstav: 'B', type: 'gafling' },
      })
    })

    it('etter gaflingen blir den nye posten den greinene møtes på', () => {
      let u = gaflet()
      u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
      const fra = løypa(u).ledd!.find((l) => l.gafling)!.gafling!.greiner[0]!
      const punkt = { slag: 'etterGafling', ledd: fra } as const
      expect(innsettingssted(løypa(u), punkt)).toEqual({ fra: ['pp:6', 'pp:7'], til: 'pp:3', grein: null })
      const satt = settInnVedInnsettingspunkt(u, '1', punkt, 'pp:9')
      expect(rekker(satt.utkast)).toEqual({
        A: 'pp:1 pp:2 pp:6 pp:9 pp:3 pp:4 pp:5',
        B: 'pp:1 pp:2 pp:7 pp:9 pp:3 pp:4 pp:5',
      })
      expect(løypestruktur(løypa(satt.utkast)).filter((l) => l.slag === 'post').map((l) => l.slag === 'post' && l.postId)).toEqual([
        'pp:1', 'pp:2', 'pp:9', 'pp:3', 'pp:4', 'pp:5',
      ])
    })

    it('en gafling som møtes på målet, har standardplassen etter gaflingen', () => {
      // Start, 31, 32, 33, mål: gafling fra 33 til målet
      const u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 3, 'gafling', 2)
      const punkt = standardpunkt(u.event, løypa(u))!
      expect(punkt.slag).toBe('etterGafling')
      const satt = settInnVedInnsettingspunkt(u, '1', punkt, 'pp:9')
      expect(rekker(satt.utkast)).toEqual({
        A: 'pp:1 pp:2 pp:3 pp:4 pp:9 pp:5',
        B: 'pp:1 pp:2 pp:3 pp:4 pp:9 pp:5',
      })
    })

    it('etter sommerfuglposten er etter sløyfene, og en sløyfe fylles fra hodet sitt', () => {
      const u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 2, 'sløyfe', 2)
      const etterPosten = punktEtterPost(u.event, løypa(u), 'pp:3')!
      expect(innsettingssted(løypa(u), etterPosten)).toEqual({ fra: ['pp:3'], til: 'pp:4', grein: null })
      const g = løypa(u).ledd!.find((l) => l.gafling)!.gafling!
      const iA = { slag: 'etter', ledd: sisteLeddIGrein(løypa(u), g.greiner[1]!, g.sluttLedd) } as const
      expect(innsettingssted(løypa(u), iA)).toEqual({ fra: ['pp:3'], grein: { bokstav: 'A', type: 'sløyfe' } })
      const satt = settInnVedInnsettingspunkt(u, '1', iA, 'pp:9')
      expect(rekker(satt.utkast).AB).toBe('pp:1 pp:2 pp:3 pp:9 pp:3 pp:3 pp:4 pp:5')
    })

    it('setter ikke samme post inn ved siden av seg selv, og tar ut ett ledd', () => {
      const u = gaflet()
      const punkt = punktEtterPost(u.event, løypa(u), 'pp:6')!
      expect(settInnVedInnsettingspunkt(u, '1', punkt, 'pp:6').leddId).toBeNull()
      expect(settInnVedInnsettingspunkt(u, '1', punkt, 'pp:3').leddId).toBeNull()
      const ute = taUtLedd(u, '1', punkt.ledd)
      expect(harGafling(løypa(ute))).toBe(true)
      expect(rekker(ute).A).toBe('pp:1 pp:2 pp:3 pp:4 pp:5')
    })
  })
  describe('tak på antall varianter', () => {
    // Tre gaflinger etter hverandre med to greiner hver: åtte varianter.
    const treGaflinger = () => {
      let u = startUtkast(parsePpen(GRUNNFIL))
      for (const plass of [3, 2, 1]) u = lagGafling(u, '1', plass, 'gafling', 2)
      return u
    }

    it('uten tak brukes alle, med tak et utvalg der hver grein kommer med like ofte', () => {
      let u = treGaflinger()
      expect(alleVarianter(u.event, u.event.courses[0]!)).toHaveLength(8)
      u = settMaksVarianter(u, '1', 4)
      const løype = u.event.courses[0]!
      expect(variantantall(løype)).toEqual({ mulige: 8, brukt: 4, flere: false })
      const koder = alleVarianter(u.event, løype).map((v) => v.kode)
      expect(koder).toHaveLength(4)
      const antall = new Map<string, number>()
      for (const b of koder.join('')) antall.set(b, (antall.get(b) ?? 0) + 1)
      expect([...antall.values()]).toEqual([2, 2, 2, 2, 2, 2])
      // Taket kan tas bort igjen
      u = settMaksVarianter(u, '1', undefined)
      expect(u.event.courses[0]!.maksVarianter).toBeUndefined()
      expect(alleVarianter(u.event, u.event.courses[0]!)).toHaveLength(8)
    })

    it('taket følger med i .ppen-fila', () => {
      const u = settMaksVarianter(treGaflinger(), '1', 6)
      const skrevet = skrivLøyperPpen(GRUNNFIL, u.event)
      expect(skrevet.text).toContain('layout-max-variations="6"')
      expect(parsePpen(skrevet.text).courses[0]!.maksVarianter).toBe(6)
    })
  })

  it('greinene har hver sin farge, og det alle løper, har ingen', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    const { poster, strekk } = greinfarger(u.event.courses[0]!)
    expect([...poster]).toEqual([['pp:6', 0], ['pp:7', 1]])
    // Strekket ut fra gaflingsposten og inn til der greinene møtes, er greinas.
    expect(Object.fromEntries(strekk)).toEqual({
      'pp:2\0pp:6': 0,
      'pp:6\0pp:3': 0,
      'pp:2\0pp:7': 1,
      'pp:7\0pp:3': 1,
    })
  })

  it('finner strekk i alle greinene, ikke bare i den første varianten', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    const løype = u.event.courses[0]!
    // Midt på strekket 31–42, som bare grein B har.
    const p = { x: 30, y: -15 }
    expect(nærmesteStrekk(u.event, løype, p)?.tilId).not.toBe('pp:7')
    const par = alleVarianterVisning(u.event, løype).strekkPar.map((s) => [s.fromId, s.toId] as const)
    const treff = nærmesteStrekk(u.event, løype, p, { par })!
    expect([treff.fraId, treff.tilId]).toEqual(['pp:2', 'pp:7'])
    expect(treff.avstand).toBeLessThan(0.01)
    // Banen strekket tegnes med, går foran den lagrede.
    const buet = nærmesteStrekk(u.event, løype, { x: 30, y: -25 }, {
      par,
      bane: (_fra, til) => (til === 'pp:7' ? [{ x: 20, y: 0 }, { x: 30, y: -25 }, { x: 40, y: -30 }] : []),
    })!
    expect(buet.tilId).toBe('pp:7')
    expect(buet.avstand).toBeLessThan(0.01)
  })

  it('postbeskrivelsen uten valgt variant viser alle gaflingene', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    const ark = beskrivelsesark(u.event, u.event.courses[0]!, 1).svg
    // Begge greinene, hver under sin linje, og så der de møtes.
    const plass = ['>31<', '>Grein A<', '>41<', '>Grein B<', '>42<', '>Alle variantene<', '>32<', '>33<'].map((t) =>
      ark.indexOf(t),
    )
    expect(plass.every((p) => p >= 0)).toBe(true)
    expect([...plass].sort((x, y) => x - y)).toEqual(plass)
    // 41 og 42 er begge post 2; 32 er post 3 for alle.
    expect(ark.match(/>2</g)).toHaveLength(2)
    expect(ark.match(/>3</g)).toHaveLength(1)
    // En variant for seg har ingen slike linjer.
    expect(beskrivelsesark(u.event, u.event.courses[0]!, 1, { variant: 'A' }).svg).not.toContain('Grein')
  })

  it('postbeskrivelsen har løypenavnet uten variantkoden', () => {
    let u = lagGafling(startUtkast(parsePpen(GRUNNFIL)), '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
    const løype = u.event.courses[0]!
    const ark = beskrivelsesark(u.event, løype, 1, { variant: 'B' })
    expect(ark.svg).toContain('H21')
    expect(ark.svg).not.toContain('H21 B')
    // Også når løypa alt er gjort om til varianten, som i utskriften
    const fraVariant = beskrivelsesark(u.event, variantLøype(u.event, løype, 'B'), 1, { variant: 'B' })
    expect(fraVariant.svg).not.toContain('H21 B')
  })
})

const TOM_FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Tom</title>
    <map kind="OCAD" scale="10000">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
</course-scribe-event>`

describe('flytting av poster i en gaflet løype', () => {
  /** Start, 1–4 og mål, gaflet fra 2 til 3 med én post (a, b) i hver grein. */
  function gaflet() {
    let u = startUtkast(parsePpen(TOM_FIL))
    const l = nyLøype(u, 'Lang')
    u = l.utkast
    for (let i = 0; i <= 5; i++) {
      const r = leggTilPost(u, i === 0 ? 'start' : i === 5 ? 'finish' : 'normal', { x: i * 20, y: 0 })
      u = settInnILøype(r.utkast, l.id, r.id)
    }
    u = lagGafling(u, l.id, 2, 'gafling', 2)
    for (const i of [0, 1]) {
      const ledd = u.event.courses[0]!.ledd!.find((x) => x.gafling)!.gafling!.greiner[i]!
      const r = leggTilPost(u, 'normal', { x: 50, y: i === 0 ? 20 : -20 })
      u = settInnVedInnsettingspunkt(r.utkast, l.id, { slag: 'etter', ledd }, r.id).utkast
    }
    return { u, id: l.id }
  }
  type Utkast = ReturnType<typeof gaflet>['u']
  const kode = (u: Utkast, id: string) => {
    const c = u.event.controls.find((k) => k.id === id)!
    return c.kind === 'start' ? 'S' : c.kind === 'finish' ? 'M' : String(Number(c.code) - 30)
  }
  const veier = (u: Utkast) =>
    alleVarianter(u.event, u.event.courses[0]!).map((v) => v.controlIds.map((id) => kode(u, id)).join(' '))
  const ledd = (u: Utkast, k: string) => u.event.courses[0]!.ledd!.find((l) => kode(u, l.postId) === k)!
  const greiner = (u: Utkast) => ledd(u, '2').gafling!.greiner

  it('går fram og tilbake, inn i en grein, over i en annen og ut igjen', () => {
    const { u, id } = gaflet()
    expect(veier(u)).toEqual(['S 1 2 5 3 4 M', 'S 1 2 6 3 4 M'])
    // Post 4 foran post 1, og tilbake.
    const fram = flyttLeddTil(u, id, ledd(u, '4').id, { slag: 'etter', ledd: ledd(u, 'S').id })
    expect(veier(fram)).toEqual(['S 4 1 2 5 3 M', 'S 4 1 2 6 3 M'])
    const tilbake = flyttLeddTil(fram, id, ledd(fram, '4').id, { slag: 'etter', ledd: ledd(fram, '3').id })
    expect(veier(tilbake)).toEqual(veier(u))
    // Inn i grein B, foran posten der, og så over i grein A, etter posten der.
    const b = flyttLeddTil(u, id, ledd(u, '4').id, { slag: 'etter', ledd: greiner(u)[1]! })
    expect(veier(b)).toEqual(['S 1 2 5 3 M', 'S 1 2 4 6 3 M'])
    const a = flyttLeddTil(b, id, ledd(b, '4').id, { slag: 'etter', ledd: ledd(b, '5').id })
    expect(veier(a)).toEqual(['S 1 2 5 4 3 M', 'S 1 2 6 3 M'])
    // Ut igjen, etter gaflingen: da møtes greinene på den.
    const ut = flyttLeddTil(a, id, ledd(a, '4').id, { slag: 'etterGafling', ledd: ledd(a, '2').id })
    expect(veier(ut)).toEqual(['S 1 2 5 4 3 M', 'S 1 2 6 4 3 M'])
  })

  it('flytter posten greinene møtes på, inn i en grein, så neste post blir møteposten', () => {
    const { u, id } = gaflet()
    const ny = flyttLeddTil(u, id, ledd(u, '3').id, { slag: 'etter', ledd: ledd(u, '5').id })
    expect(veier(ny)).toEqual(['S 1 2 5 3 4 M', 'S 1 2 6 4 M'])
    expect(skrivLøyperPpen(TOM_FIL, ny.event).text).toContain('variation="fork"')
  })

  it('kan tømme en grein, og tar med draget på posten', () => {
    const start = gaflet()
    const { id } = start
    const u = settKartbyttePåPost(start.u, id, 5, { aktiv: true, drag: 'tekst' }, 'A')
    const tom = flyttLeddTil(u, id, ledd(u, '6').id, { slag: 'etter', ledd: ledd(u, 'S').id })
    expect(veier(tom)).toEqual(['S 6 1 2 5 3 4 M', 'S 6 1 2 3 4 M'])
    const med = flyttLeddTil(u, id, ledd(u, '4').id, { slag: 'etter', ledd: ledd(u, 'S').id })
    expect(ledd(med, '4').drag).toBe('tekst')
    expect(alleVarianter(med.event, med.event.courses[0]!).map((v) => v.kartbytter)).toEqual([
      [{ plass: 1, drag: 'tekst' }],
      [{ plass: 1, drag: 'tekst' }],
    ])
  })

  it('er ikke et steg å angre når posten alt står der, eller ikke kan flyttes', () => {
    const { u, id } = gaflet()
    const l = u.event.courses[0]!
    expect(flyttLeddTil(u, id, ledd(u, '4').id, { slag: 'etter', ledd: ledd(u, '4').id })).toBe(u)
    expect(flyttLeddTil(u, id, ledd(u, '4').id, { slag: 'etter', ledd: ledd(u, '3').id })).toBe(u)
    expect(flyttLeddTil(u, id, ledd(u, '3').id, { slag: 'etterGafling', ledd: ledd(u, '2').id })).toBe(u)
    for (const k of ['S', 'M', '2']) {
      expect(kanFlyttes(u.event, l, ledd(u, k).id)).toBe(false)
      expect(flyttLeddTil(u, id, ledd(u, k).id, { slag: 'etter', ledd: ledd(u, '1').id })).toBe(u)
    }
  })
})

describe('start, mål og poster rett inn i en gaflet løype', () => {
  /** Start, 1–4 uten mål, gaflet fra 2 til 3 med én post (5, 6) i hver grein, og kartvending på 3. */
  function utenMål() {
    const l = nyLøype(startUtkast(parsePpen(TOM_FIL)), 'Lang')
    let u = l.utkast
    for (let i = 0; i <= 4; i++) {
      const r = leggTilPost(u, i === 0 ? 'start' : 'normal', { x: i * 20, y: 0 })
      u = settInnILøype(r.utkast, l.id, r.id)
    }
    u = lagGafling(u, l.id, 2, 'gafling', 2)
    for (const i of [0, 1]) {
      const ledd = u.event.courses[0]!.ledd!.find((x) => x.gafling)!.gafling!.greiner[i]!
      const r = leggTilPost(u, 'normal', { x: 50, y: i === 0 ? 20 : -20 })
      u = settInnVedInnsettingspunkt(r.utkast, l.id, { slag: 'etter', ledd }, r.id).utkast
    }
    return { u: settKartbyttePåPost(u, l.id, 4, { aktiv: true, vending: true }, 'A'), id: l.id }
  }
  type Utkast = ReturnType<typeof utenMål>['u']
  const kode = (u: Utkast, id: string) => {
    const c = u.event.controls.find((k) => k.id === id)!
    return c.kind === 'start' ? 'S' : c.kind === 'finish' ? 'M' : c.kind === 'map-issue' ? 'K' : String(Number(c.code) - 30)
  }
  const løypa = (u: Utkast) => u.event.courses[0]!
  const veier = (u: Utkast) =>
    alleVarianter(u.event, løypa(u)).map((v) => v.controlIds.map((id) => kode(u, id)).join(' '))
  const rekke = (u: Utkast) => løypa(u).controlIds.map((id) => kode(u, id)).join(' ')
  const sett = (u: Utkast, id: string, slag: 'start' | 'finish' | 'map-issue' | 'normal', plass?: number) => {
    const r = leggTilPost(u, slag, { x: 200, y: 50 })
    return { u: settInnILøype(r.utkast, id, r.id, plass), post: r.id }
  }

  it('tar målet med i alle variantene, i den siste delen, og i fila', () => {
    const { u, id } = utenMål()
    expect(veier(u)).toEqual(['S 1 2 5 3 4', 'S 1 2 6 3 4'])
    const { u: med } = sett(u, id, 'finish')
    expect(veier(med)).toEqual(['S 1 2 5 3 4 M', 'S 1 2 6 3 4 M'])
    expect(rekke(med)).toBe('S 1 2 5 3 4 M')
    expect(endepunkter(med.event, løypa(med))).toEqual({ start: true, mål: true })
    for (const v of ['A', 'B']) {
      const deler = løypedeler(med.event, variantLøype(med.event, løypa(med), v))
      expect(deler.map((d) => d.controlIds.map((c) => kode(med, c)).join(' '))).toEqual([
        `S 1 2 ${v === 'A' ? 5 : 6} 3`,
        '3 4 M',
      ])
      expect(deler[0]!.slutterMedKartbytte).toEqual({ påVanligPost: true, vending: true })
    }
    // Målet blir med i fila, og blir stående når løypa endres etterpå.
    const lest = parsePpen(skrivLøyperPpen(TOM_FIL, med.event).text)
    expect(alleVarianter(lest, lest.courses[0]!).every((v) => {
      return lest.controls.find((c) => c.id === v.controlIds.at(-1))?.kind === 'finish'
    })).toBe(true)
    expect(veier(sett(med, id, 'normal').u)).toEqual(['S 1 2 5 3 4 7 M', 'S 1 2 6 3 4 7 M'])
  })

  it('tar med målet også når det bare sto i den første varianten', () => {
    // Slik ble utkastet før: målet i `controlIds`, men ikke i grafen.
    const { u, id } = utenMål()
    const r = leggTilPost(u, 'finish', { x: 200, y: 50 })
    const gammelt = {
      ...r.utkast,
      event: {
        ...r.utkast.event,
        courses: r.utkast.event.courses.map((l) => ({ ...l, controlIds: [...l.controlIds, r.id] })),
      },
    }
    expect(endepunkter(gammelt.event, løypa(gammelt))).toEqual({ start: true, mål: false })
    expect(veier(settInnILøype(gammelt, id, r.id))).toEqual(['S 1 2 5 3 4 M', 'S 1 2 6 3 4 M'])
  })

  it('bytter ut målet og starten, og setter kartutdelingen foran starten', () => {
    const { u, id } = utenMål()
    const først = sett(u, id, 'finish')
    const nytt = sett(først.u, id, 'finish')
    expect(løypa(nytt.u).ledd!.some((l) => l.postId === først.post)).toBe(false)
    expect(løypa(nytt.u).controlIds.at(-1)).toBe(nytt.post)
    const start = sett(nytt.u, id, 'start')
    expect(løypa(start.u).controlIds[0]).toBe(start.post)
    const kart = sett(start.u, id, 'map-issue')
    expect(veier(kart.u)).toEqual(['K S 1 2 5 3 4 M', 'K S 1 2 6 3 4 M'])
    // Det som alt står der, er ikke et steg å angre.
    expect(settInnILøype(kart.u, id, nytt.post)).toBe(kart.u)
    expect(settInnILøype(kart.u, id, start.post)).toBe(kart.u)
  })

  it('setter starten inn igjen, og bytter den i alle greinene når gaflingen går fra den', () => {
    const { u, id } = utenMål()
    const start = løypa(u).ledd!.find((l) => kode(u, l.postId) === 'S')!
    const uten = taUtLedd(u, id, start.id)
    expect(veier(uten)).toEqual(['1 2 5 3 4', '1 2 6 3 4'])
    expect(veier(settInnILøype(uten, id, start.postId))).toEqual(veier(u))

    const l = nyLøype(startUtkast(parsePpen(TOM_FIL)), 'Fra start')
    let v = l.utkast
    for (const slag of ['start', 'normal', 'finish'] as const) v = sett(v, l.id, slag).u
    v = lagGafling(v, l.id, 0, 'gafling', 2)
    const ny = sett(v, l.id, 'start')
    expect(alleVarianter(ny.u.event, løypa(ny.u)).map((x) => x.controlIds[0])).toEqual([ny.post, ny.post])
  })

  it('setter målet etter en sommerfugl som løypa slutter med', () => {
    const l = nyLøype(startUtkast(parsePpen(TOM_FIL)), 'Lang')
    let u = l.utkast
    const ider: string[] = []
    for (const slag of ['start', 'normal', 'normal', 'normal'] as const) {
      const r = sett(u, l.id, slag)
      u = r.u
      ider.push(r.post)
    }
    // 1–2–1–3–1, gjort om til en sommerfugl rundt 1.
    u = settInnILøype(u, l.id, ider[1]!, 3)
    u = settInnILøype(u, l.id, ider[1]!)
    u = lagSommerfuglAvSløyfer(u, l.id, ider[1]!)
    expect(veier(sett(u, l.id, 'finish').u)).toEqual(['S 1 2 1 3 1 M', 'S 1 3 1 2 1 M'])
  })

  it('setter en vanlig post på plassen, eller foran målet uten å havne i en grein', () => {
    const { u, id } = utenMål()
    const { u: med } = sett(u, id, 'finish')
    expect(veier(sett(med, id, 'normal', 2).u)).toEqual(['S 1 7 2 5 3 4 M', 'S 1 7 2 6 3 4 M'])
    // Uten 3 og 4 møtes greinene på målet: posten blir den de møtes på.
    const ledd = (x: Utkast, k: string) => løypa(x).ledd!.find((l) => kode(x, l.postId) === k)!.id
    let kort = taUtLedd(med, id, ledd(med, '4'))
    kort = taUtLedd(kort, id, ledd(kort, '3'))
    expect(veier(kort)).toEqual(['S 1 2 5 M', 'S 1 2 6 M'])
    expect(veier(sett(kort, id, 'normal', løypa(kort).controlIds.length).u)).toEqual(['S 1 2 5 7 M', 'S 1 2 6 7 M'])
  })

  it('tar ut en post som står i en annen grein enn varianten som er valgt', () => {
    const { u, id } = utenMål()
    const { u: med } = sett(u, id, 'finish')
    const post = (k: string) => med.event.controls.find((c) => kode(med, c.id) === k)!.id
    expect(variantMedPost(med.event, løypa(med), post('5'), 'B')).toBe('A')
    expect(variantMedPost(med.event, løypa(med), post('3'), 'B')).toBe('B')
    expect(veier(taUtAvLøypa(med, id, post('5'), 'B')!)).toEqual(['S 1 2 3 4 M', 'S 1 2 6 3 4 M'])
    // En post som ikke er i løypa, er det ingenting å ta ut av.
    const løs = leggTilPost(med, 'normal', { x: 0, y: 99 })
    expect(medILøypa(løypa(løs.utkast), løs.id)).toBe(false)
    expect(taUtAvLøypa(løs.utkast, id, løs.id, 'B')).toBeNull()
  })

  it('tar en post i den første varianten ut av grafen også', () => {
    const { u, id } = utenMål()
    const { u: med } = sett(u, id, 'finish')
    expect(veier(fjernFraLøype(med, id, 1))).toEqual(['S 2 5 3 4 M', 'S 2 6 3 4 M'])
    expect(veier(fjernFraLøype(med, id, løypa(med).controlIds.length - 1))).toEqual(veier(u))
  })
})

describe('kartbytte på midten i en sommerfugl', () => {
  /** Start, 1, midten (2), 3 og mål, med én post (4, 5, …) i hver sløyfe. */
  function sommerfugl(sløyfer: number) {
    const l = nyLøype(startUtkast(parsePpen(TOM_FIL)), 'Lang')
    let u = l.utkast
    for (let i = 0; i <= 4; i++) {
      const r = leggTilPost(u, i === 0 ? 'start' : i === 4 ? 'finish' : 'normal', { x: i * 20, y: 0 })
      u = settInnILøype(r.utkast, l.id, r.id)
    }
    u = lagGafling(u, l.id, 2, 'sløyfe', sløyfer)
    for (let i = 1; i <= sløyfer; i++) {
      const ledd = u.event.courses[0]!.ledd!.find((x) => x.gafling)!.gafling!.greiner[i]!
      const r = leggTilPost(u, 'normal', { x: 40, y: i * 20 })
      u = settInnVedInnsettingspunkt(r.utkast, l.id, { slag: 'etter', ledd }, r.id).utkast
    }
    return { u, id: l.id }
  }
  type Utkast = ReturnType<typeof sommerfugl>['u']
  const deler = (event: Utkast['event']) => {
    const kode = (id: string) => {
      const c = event.controls.find((k) => k.id === id)!
      return c.kind === 'start' ? 'S' : c.kind === 'finish' ? 'M' : String(Number(c.code) - 30)
    }
    const l = event.courses[0]!
    return alleVarianter(event, l).map((v) =>
      løypedeler(event, variantLøype(event, l, v.kode))
        .map((d) => d.controlIds.map(kode).join(' '))
        .join(' | '),
    )
  }
  const plass = (u: Utkast) => alleVarianter(u.event, u.event.courses[0]!)[0]!.controlIds.lastIndexOf(
    u.event.controls.find((c) => c.code === '32')!.id,
  )
  const vend = (u: Utkast, id: string, etterSløyfe?: number, variant = alleVarianter(u.event, u.event.courses[0]!)[0]!.kode) =>
    settKartbyttePåPost(u, id, plass(u), { aktiv: true, vending: true, etterSløyfe }, variant)

  it('skjer etter den første sløyfa i alle variantene, uansett hvilken det er', () => {
    const { u, id } = sommerfugl(2)
    expect(deler(vend(u, id).event)).toEqual(['S 1 2 4 2 5 2 | 2 3 M', 'S 1 2 5 2 4 2 | 2 3 M'])
    const mellom = ['S 1 2 4 2 | 2 5 2 3 M', 'S 1 2 5 2 | 2 4 2 3 M']
    for (const v of ['AB', 'BA']) expect(deler(vend(u, id, 1, v).event)).toEqual(mellom)
    expect(deler(vend(u, id, 0).event)).toEqual(['S 1 2 | 2 4 2 5 2 3 M', 'S 1 2 | 2 5 2 4 2 3 M'])
  })

  it('numrene fortsetter på den andre siden, og midten blir trekant i ring', () => {
    const { u, id } = sommerfugl(2)
    const e = vend(u, id, 1).event
    const l = variantLøype(e, e.courses[0]!, 'AB')
    const [, del2] = løypedeler(e, l)
    expect(del2).toMatchObject({ starterPåKartbyttePost: true, førstePostnummer: 5 })
    const vist = delvisning(e, l, 1)
    expect(e.controls.find((c) => c.id === vist.kartbytteStartId)?.code).toBe('32')
  })

  it('kan stå mellom to av tre sløyfer', () => {
    const { u, id } = sommerfugl(3)
    const linjer = deler(vend(u, id, 2).event)
    expect(linjer).toHaveLength(6)
    expect(linjer[0]).toBe('S 1 2 4 2 5 2 | 2 6 2 3 M')
    for (const linje of linjer) expect(linje).toMatch(/^S 1 2 \d 2 \d 2 \| 2 \d 2 3 M$/)
  })

  it('kan byttes ut og tas bort igjen', () => {
    const { u, id } = sommerfugl(2)
    const mellom = vend(u, id, 1)
    expect(deler(vend(mellom, id).event)).toEqual(deler(vend(u, id).event))
    const uten = settKartbyttePåPost(mellom, id, plass(mellom), { aktiv: false }, 'AB')
    expect(uten.event.courses[0]!.ledd).toEqual(u.event.courses[0]!.ledd)
  })

  it('blir et vanlig kartbytte når sommerfuglen tas bort', () => {
    const { u, id } = sommerfugl(2)
    const mellom = vend(u, id, 1)
    const midten = mellom.event.courses[0]!.ledd!.find((l) => l.etterSløyfe !== undefined)!
    const uten = fjernGafling(mellom, id, midten.id).event.courses[0]!
    expect(uten.ledd).toBeUndefined()
    expect(uten.kartbytter).toEqual([{ plass: 2, vending: true }])
  })

  it('står i .ppen-fila uten map-exchange, og leses tilbake', () => {
    const { u, id } = sommerfugl(2)
    const mellom = vend(u, id, 1)
    const { text } = skrivLøyperPpen(TOM_FIL, mellom.event)
    expect(text).toContain('layout-loop-exchange="1"')
    expect(text).toContain('layout-loop-exchange-flip="true"')
    expect(text).not.toContain('map-exchange')
    const lest = parsePpen(text)
    expect(deler(lest)).toEqual(deler(mellom.event))
    // Når alle sløyfene er løpt, har Purple Pen det samme byttet.
    const { text: etter } = skrivLøyperPpen(text, vend(startUtkast(lest), lest.courses[0]!.id).event)
    expect(etter).toContain('map-flip="true"')
    expect(etter).not.toContain('layout-loop-exchange')
  })
})

describe('mange varianter', () => {
  /** Seks gaflinger på rad med tre greiner: 729 varianter, og `MAKS_VARIANTER` av dem brukes. */
  function mange() {
    let u = startUtkast(parsePpen(TOM_FIL))
    const l = nyLøype(u, 'Lang')
    u = l.utkast
    for (let i = 0; i <= 14; i++) {
      const r = leggTilPost(u, i === 0 ? 'start' : i === 14 ? 'finish' : 'normal', { x: i * 20, y: 0 })
      u = settInnILøype(r.utkast, l.id, r.id)
    }
    for (let g = 0; g < 6; g++) u = lagGafling(u, l.id, 1 + g * 2, 'gafling', 3, alleVarianter(u.event, u.event.courses[0]!)[0]?.kode)
    return { event: u.event, løype: u.event.courses[0]! }
  }

  it('variantene regnes ut én gang, og hver variant er den samme løypa', () => {
    const { event, løype } = mange()
    const alle = alleVarianter(event, løype)
    expect(alle).toHaveLength(512)
    expect(variantantall(løype).mulige).toBe(729)
    expect(alleVarianter(event, løype)).toBe(alle)
    // En annen endring i arrangementet, eller et nytt navn på løypa, rører dem ikke.
    expect(alleVarianter({ ...event, title: 'Ny' }, { ...løype, name: 'Kort' })).toBe(alle)
    const siste = alle.at(-1)!
    expect(finnVariant(event, løype, siste.kode)).toBe(siste)
    expect(finnVariant(event, løype, 'finnes ikke')).toBeNull()
    expect(variantLøype(event, løype, siste.kode)).toBe(variantLøype(event, løype, siste.kode))
    expect(variantLøype(event, { ...løype, name: 'Kort' }, siste.kode).name).toBe(`Kort ${siste.kode}`)
  })

  it('regnes på nytt når en post flyttes, et strekk knekkes eller taket endres', () => {
    const { event, løype } = mange()
    const før = alleVarianter(event, løype)[0]!
    const [fra, til] = før.controlIds
    const flyttet = { ...event, controls: event.controls.map((c) => (c.id === fra ? { ...c, x: c.x - 100 } : c)) }
    expect(alleVarianter(flyttet, løype)[0]!.lengdeM).toBe(før.lengdeM + 1000)
    const knekt = { ...event, legs: [{ fromId: fra!, toId: til!, bends: [{ x: 10, y: 50 }], merking: 'ingen' as const }] }
    expect(alleVarianter(knekt, løype)[0]!.lengdeM).toBeGreaterThan(før.lengdeM)
    expect(variantLøype(knekt, løype, før.kode).lengthM).toBeGreaterThan(før.lengdeM)
    expect(alleVarianter(event, { ...løype, maksVarianter: 9 })).toHaveLength(9)
    // Det som gjaldt først, gjelder fortsatt.
    expect(alleVarianter(event, løype)[0]!.lengdeM).toBe(før.lengdeM)
  })
})
