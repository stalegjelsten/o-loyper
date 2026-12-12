import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import {
  fjernKnekk,
  flyttKnekk,
  leggTilPost,
  retningILøypa,
  settInnILøype,
  settMerking,
  settMålmerking,
  settRetning,
  startUtkast,
} from './loypelegging'
import { beskrivPost, merkeradEtter, postrad, rundMeter, strekkmerking } from './merking'
import { parsePpen, skrivLøyperPpen } from './ppen'
import type { EventData } from './types'

/** Start (10,20) → 31 (20,20) → 32 (20,30) → mål (14,30), i 1:10 000: 1 mm er 10 m. */
const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="10000">Kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="10" kind="start">
    <location x="10" y="20" />
  </control>
  <control id="11" kind="normal">
    <code>31</code>
    <location x="20" y="20" />
    <description box="D" iof-2004-ref="2.4" />
  </control>
  <control id="12" kind="normal">
    <code>32</code>
    <location x="20" y="30" />
    <description box="D" iof-2004-ref="5.2" />
  </control>
  <control id="13" kind="finish">
    <location x="14" y="30" />
    <description box="all" iof-2004-ref="14.3" />
  </control>
  <course id="1" kind="normal" order="1">
    <name>A</name>
    <labels label-kind="sequence" />
    <first course-control="20" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="20" control="10">
    <next course-control="21" />
  </course-control>
  <course-control id="21" control="11">
    <next course-control="22" />
  </course-control>
  <course-control id="22" control="12">
    <next course-control="23" />
  </course-control>
  <course-control id="23" control="13" />
</course-scribe-event>
`

const start = () => startUtkast(parsePpen(FIL))
const post = (e: EventData, id: string) => e.controls.find((c) => c.id === id)!
const strekk = (e: EventData, fra: string, til: string) =>
  (e.legs ?? []).find((l) => l.fromId === fra && l.toId === til)

describe('rundMeter', () => {
  it('runder til ti meter, og til fem på de korte', () => {
    expect(rundMeter(147)).toBe(150)
    expect(rundMeter(42)).toBe(40)
    expect(rundMeter(43)).toBe(45)
    expect(rundMeter(1)).toBe(5)
    expect(rundMeter(0)).toBe(0)
  })
})

describe('merket løype på et strekk', () => {
  it('merker hele strekket, og tar merkinga bort igjen', () => {
    const u = settMerking(start(), 'pp:11', 'pp:12', 'hele')
    expect(strekk(u.event, 'pp:11', 'pp:12')).toMatchObject({ merking: 'hele', bends: [] })
    const tilbake = settMerking(u, 'pp:11', 'pp:12', 'ingen')
    // Et strekk uten knekk, klipp og merking trenger ikke stå.
    expect(tilbake.event.legs).toEqual([])
  })

  it('deler strekket i en knekk der merkinga slutter', () => {
    const u = settMerking(start(), 'pp:11', 'pp:12', 'første-del', { x: 21, y: 24 })
    const leg = strekk(u.event, 'pp:11', 'pp:12')!
    // Punktet legges på selve strekket, ikke der fingeren traff.
    expect(leg).toMatchObject({
      merking: 'første-del',
      bends: [{ x: 20, y: 24 }],
      merkeSkille: { x: 20, y: 24 },
    })
    const m = strekkmerking(u.event, post(u.event, 'pp:11'), post(u.event, 'pp:12'))
    expect(m.lengdeM).toBeCloseTo(100)
    expect(m.merketM).toBeCloseTo(40)
  })

  it('flytter skillet framfor å legge til et nytt', () => {
    let u = settMerking(start(), 'pp:11', 'pp:12', 'første-del', { x: 20, y: 24 })
    u = settMerking(u, 'pp:11', 'pp:12', 'første-del', { x: 20, y: 27 })
    expect(strekk(u.event, 'pp:11', 'pp:12')!.bends).toEqual([{ x: 20, y: 27 }])
  })

  it('lar skillet følge knekken, og merker hele strekket når knekken tas bort', () => {
    let u = settMerking(start(), 'pp:11', 'pp:12', 'siste-del', { x: 20, y: 24 })
    u = flyttKnekk(u, 'pp:11', 'pp:12', 0, { x: 22, y: 25 })
    expect(strekk(u.event, 'pp:11', 'pp:12')!.merkeSkille).toEqual({ x: 22, y: 25 })
    u = fjernKnekk(u, 'pp:11', 'pp:12', 0)
    const leg = strekk(u.event, 'pp:11', 'pp:12')!
    expect(leg.merking).toBe('hele')
    expect(leg.merkeSkille).toBeUndefined()
  })
})

describe('merking til mål', () => {
  it('setter målsymbolet etter merkinga på strekket inn til mål', () => {
    const ref = (e: EventData) => post(e, 'pp:13').descriptions.find((d) => d.box === 'all')?.ref
    let u = settMerking(start(), 'pp:12', 'pp:13', 'hele')
    expect(ref(u.event)).toBe('16.1')
    u = settMerking(u, 'pp:12', 'pp:13', 'siste-del', { x: 16, y: 30 })
    expect(ref(u.event)).toBe('16.2')
    u = settMerking(u, 'pp:12', 'pp:13', 'ingen')
    expect(ref(u.event)).toBe('16.3')
  })

  it('merker strekkene inn til mål når målet settes som merket', () => {
    const u = settMålmerking(start(), 'pp:13', '16.1')
    expect(strekk(u.event, 'pp:12', 'pp:13')).toMatchObject({ merking: 'hele' })
    const av = settMålmerking(u, 'pp:13', '16.3')
    expect(strekk(av.event, 'pp:12', 'pp:13')).toBeUndefined()
  })

  it('sier i klartekst hvor langt det er til mål og hvordan det er merket', () => {
    const umerket = start().event
    expect(beskrivPost(umerket, post(umerket, 'pp:13'))).toBe(
      'Mål – 60 m fra siste post, ingen merking fra siste post',
    )
    const merket = settMålmerking(start(), 'pp:13', '16.1').event
    expect(beskrivPost(merket, post(merket, 'pp:13'))).toBe(
      'Mål – 60 m fra siste post, merket løype fra siste post',
    )
    const innløp = settMerking(start(), 'pp:12', 'pp:13', 'siste-del', { x: 16, y: 30 }).event
    expect(beskrivPost(innløp, post(innløp, 'pp:13'))).toBe(
      'Mål – 60 m fra siste post, merket fra innløpet',
    )
  })

  it('leser et mål med 16.1 som merket selv om strekket ikke står i fila', () => {
    const e = parsePpen(FIL.replace('14.3', '14.1'))
    expect(strekkmerking(e, post(e, 'pp:12'), post(e, 'pp:13')).merking).toBe('hele')
    expect(postrad(e, e.courses[0]!, 3)).toEqual({ ref: '16.1', meter: 60 })
  })
})

describe('radene i postbeskrivelsen', () => {
  it('gir målraden meterne fra siste post', () => {
    const e = start().event
    expect(postrad(e, e.courses[0]!, 3)).toEqual({ ref: '16.3', meter: 60 })
    expect(beskrivelsesark(e, e.courses[0]!).svg).toContain('>60 m<')
  })

  it('legger en rad under posten når løypa er merket videre fra den', () => {
    const hele = settMerking(start(), 'pp:11', 'pp:12', 'hele').event
    expect(merkeradEtter(hele, hele.courses[0]!, 1)).toEqual({ ref: '15.2', meter: 100 })
    const ut = settMerking(start(), 'pp:11', 'pp:12', 'første-del', { x: 20, y: 24 }).event
    expect(merkeradEtter(ut, ut.courses[0]!, 1)).toEqual({ ref: '15.1', meter: 40 })
    // Hode (2), start, 31, merkeraden, 32 og mål.
    expect(beskrivelsesark(ut, ut.courses[0]!).rader).toBe(7)
    expect(beskrivelsesark(ut, ut.courses[0]!).svg).toContain('>40 m<')
    expect(beskrivPost(ut, post(ut, 'pp:11'))).toMatch(/Merket løype 40 m ut fra posten$/)
  })

  it('har ingen egen rad for merking inn til mål — den står i målraden', () => {
    const e = settMålmerking(start(), 'pp:13', '16.1').event
    expect(merkeradEtter(e, e.courses[0]!, 2)).toBeNull()
  })
})

describe('obligatorisk kryssingspunkt', () => {
  const medKryssing = () => {
    const ny = leggTilPost(start(), 'crossing-point', { x: 20, y: 25 })
    const u = settInnILøype(ny.utkast, '1', ny.id, 2)
    return { u: settRetning(u, ny.id, retningILøypa(u.event, '1', ny.id)!), id: ny.id }
  }

  it('settes inn i løypa på tvers av veien løperen kommer', () => {
    const { u, id } = medKryssing()
    expect(u.event.courses[0]!.controlIds).toEqual(['pp:10', 'pp:11', id, 'pp:12', 'pp:13'])
    // Løypa går rett nordover her; gjerdet ligger da øst–vest.
    expect(post(u.event, id)).toMatchObject({ kind: 'crossing-point', orientation: 0 })
    expect(postrad(u.event, u.event.courses[0]!, 2)).toEqual({ ref: '15.3' })
  })

  it('skrives til Purple Pen med retning og radsymbol', () => {
    const { u, id } = medKryssing()
    const dreid = settRetning(u, id, 30)
    const { text, event } = skrivLøyperPpen(FIL, dreid.event)
    expect(text).toMatch(/<control id="14" kind="crossing-point" orientation="30">/)
    expect(text).toContain('<description box="all" iof-2004-ref="13.3" />')
    expect(post(event, id)).toMatchObject({ kind: 'crossing-point', orientation: 30 })
    expect(event.courses[0]!.controlIds).toHaveLength(5)
  })
})

describe('merkinga skrevet inn i Purple Pen-fila', () => {
  it('skriver merket strekk som flagging, med skillet der bare en del er merket', () => {
    let u = settMerking(start(), 'pp:11', 'pp:12', 'første-del', { x: 20, y: 24 })
    u = settMålmerking(u, 'pp:13', '16.1')
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('<flagging kind="beginning-part" x="20" y="24" />')
    expect(text).toContain('<flagging kind="all" />')
    expect(text).toContain('<description box="all" iof-2004-ref="14.1" />')
    // Merkinga står foran knekkene, slik Purple Pen skriver den.
    expect(text.indexOf('<flagging kind="beginning-part"')).toBeLessThan(text.indexOf('<bends>'))
    expect(strekk(event, 'pp:11', 'pp:12')).toMatchObject({
      merking: 'første-del',
      merkeSkille: { x: 20, y: 24 },
    })
    expect(strekk(event, 'pp:12', 'pp:13')).toMatchObject({ merking: 'hele' })
  })

  it('tar merkinga ut av fila igjen', () => {
    const merket = skrivLøyperPpen(FIL, settMerking(start(), 'pp:11', 'pp:12', 'hele').event)
    const u = settMerking(startUtkast(parsePpen(merket.text)), 'pp:11', 'pp:12', 'ingen')
    const { text } = skrivLøyperPpen(merket.text, u.event)
    expect(text).not.toContain('flagging')
    expect(text).not.toContain('<leg')
  })

  it('lar kartutdeling midt på et strekk stå', () => {
    const fil = FIL.replace(
      '</course-scribe-event>',
      `  <leg id="1" start-control="11" end-control="12">
    <flagging kind="map-issue-middle" x="20" y="25" />
    <bends>
      <location x="22" y="25" />
    </bends>
  </leg>
</course-scribe-event>`,
    )
    const u = fjernKnekk(startUtkast(parsePpen(fil)), 'pp:11', 'pp:12', 0)
    const { text } = skrivLøyperPpen(fil, u.event)
    expect(text).toContain('<flagging kind="map-issue-middle" x="20" y="25" />')
    expect(text).not.toContain('<bends>')
  })
})
