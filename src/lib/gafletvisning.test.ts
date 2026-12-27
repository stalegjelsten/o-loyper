import { describe, expect, it } from 'vitest'
import { framhevetGafling, gafletVisning, utenforDraget } from './gafletvisning'
import { gaflingId } from './klokkelop'
import { legNøkkel } from './legs'
import { lagGafling, settInnIVariant, startUtkast } from './loypelegging'
import { parsePpen } from './ppen'

const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Intervaller</title>
    <map kind="OCAD" scale="10000">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="20" y="0" /></control>
  <control id="3" kind="normal"><code>32</code><location x="60" y="0" /></control>
  <control id="5" kind="finish"><location x="120" y="0" /></control>
  <control id="6" kind="normal"><code>41</code><location x="40" y="20" /></control>
  <control id="7" kind="normal"><code>42</code><location x="40" y="-30" /></control>
  <control id="8" kind="normal"><code>43</code><location x="50" y="-30" /></control>
  <course id="1" kind="normal" order="1">
    <name>Lang</name>
    <labels label-kind="sequence" />
    <first course-control="1" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="3"><next course-control="5" /></course-control>
  <course-control id="5" control="5" />
</course-scribe-event>`

/** Start–31–(A: 41 | B: 42–43)–32–Mål. */
function gaflet() {
  let u = startUtkast(parsePpen(FIL))
  u = lagGafling(u, '1', 1, 'gafling', 2)
  u = settInnIVariant(u, '1', 'A', 'pp:6', 1)
  u = settInnIVariant(u, '1', 'B', 'pp:7', 1)
  u = settInnIVariant(u, '1', 'B', 'pp:8', 2)
  return { event: u.event, løype: u.event.courses[0]! }
}

const ider = (poster: { id: string }[]) => poster.map((c) => c.id)

describe('gafletVisning', () => {
  it('er null for en løype uten gafling', () => {
    const event = parsePpen(FIL)
    expect(gafletVisning(event, event.courses[0]!)).toBeNull()
  })

  it('har postene og strekkene i alle gaflingene, og ingenting svakt', () => {
    const { event, løype } = gaflet()
    // Den første gaflingen er alt `controlIds` har.
    expect(løype.controlIds).not.toContain('pp:7')
    const vist = gafletVisning(event, løype)!
    // Greinene etter hverandre, og så posten de møtes i.
    expect(ider(vist.poster)).toEqual(['pp:1', 'pp:2', 'pp:6', 'pp:7', 'pp:8', 'pp:3', 'pp:5'])
    expect(vist.strekkPar).toHaveLength(7)
    // 32 er tredje post i A og fjerde i B.
    expect(vist.sekvens.get('pp:3')).toEqual([3, 4])
    expect(vist.svakt).toBeUndefined()
  })

  it('har posten en sommerfugl går rundt, én gang, med alle numrene', () => {
    let u = startUtkast(parsePpen(FIL))
    u = lagGafling(u, '1', 2, 'sløyfe', 2)
    u = settInnIVariant(u, '1', 'AB', 'pp:6', 2)
    u = settInnIVariant(u, '1', 'AB', 'pp:7', 4)
    const vist = gafletVisning(u.event, u.event.courses[0]!)!
    expect(ider(vist.poster)).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:6', 'pp:7', 'pp:5'])
    expect(vist.sekvens.get('pp:3')).toEqual([2, 4, 6])
    expect(vist.sekvens.get('pp:6')).toEqual([3, 5])
  })

  it('framhever én gafling: den først og med sine egne numre, de andre greinene svakt', () => {
    const { event, løype } = gaflet()
    const vist = gafletVisning(event, løype, 'B')!
    expect(ider(vist.poster)).toEqual(['pp:1', 'pp:2', 'pp:7', 'pp:8', 'pp:3', 'pp:5', 'pp:6'])
    expect(vist.sekvens.get('pp:3')).toEqual([4])
    expect(vist.sekvens.get('pp:6')).toEqual([2])
    expect([...vist.svakt!.poster]).toEqual(['pp:6'])
    expect([...vist.svakt!.strekk].sort()).toEqual([legNøkkel('pp:2', 'pp:6'), legNøkkel('pp:6', 'pp:3')].sort())
    // Strekkene er de samme, med gaflingens egne først.
    expect(vist.strekkPar).toHaveLength(7)
    expect(vist.strekkPar.slice(-2).map((s) => legNøkkel(s.fromId, s.toId)).sort()).toEqual([...vist.svakt!.strekk].sort())
  })

  it('viser alle likt når løypa ikke har gaflingen lenger', () => {
    const { event, løype } = gaflet()
    expect(gafletVisning(event, løype, 'C')!.svakt).toBeUndefined()
  })
})

describe('framhevetGafling', () => {
  const spor = (id: string, løype: string, gafling?: string) => ({
    id,
    passeringer: { løype, løypenavn: løype, koder: [], tider: [], ...(gafling ? { gafling } : {}) },
  })
  const alle = [spor('kari', '1', 'A'), spor('ola', '1', 'B'), spor('per', '2'), { id: 'uten', passeringer: null }]

  it('er gaflingen til løperen som følges', () => {
    expect(framhevetGafling({ id: '1' }, { følg: 'ola' }, alle)).toBe('B')
    expect(framhevetGafling({ id: '1' }, { følg: null }, alle)).toBeNull()
    expect(framhevetGafling({ id: '1' }, null, alle)).toBeNull()
    // En løper uten tider, eller i en annen løype, framhever ingen.
    expect(framhevetGafling({ id: '1' }, { følg: 'uten' }, alle)).toBeNull()
    expect(framhevetGafling({ id: '1' }, { følg: 'per' }, alle)).toBeNull()
  })

  it('er gaflingen til strekket når et strekk er valgt', () => {
    const strekk = { løype: gaflingId('1', 'A'), i: 1 }
    expect(framhevetGafling({ id: '1' }, { følg: 'ola', strekk }, alle)).toBe('A')
    expect(framhevetGafling({ id: '2' }, { strekk }, alle)).toBeNull()
  })
})

describe('utenforDraget', () => {
  const koder = (s: ReadonlySet<string>) => [...s].sort()

  it('gir det som ikke hører til draget, i en vanlig intervalløype', () => {
    const event = parsePpen(FIL)
    const løype = { ...event.courses[0]!, kartbytter: [{ plass: 1, drag: 'tekst' as const }] }
    const med = { ...event, courses: [løype] }
    const første = utenforDraget(med, løype, 0, null)!
    expect(koder(første.poster)).toEqual(['pp:3', 'pp:5'])
    expect(koder(første.strekk)).toEqual([legNøkkel('pp:2', 'pp:3'), legNøkkel('pp:3', 'pp:5')].sort())
    // Posten dragene deles ved, hører til begge.
    expect(koder(utenforDraget(med, løype, 1, null)!.poster)).toEqual(['pp:1'])
    expect(utenforDraget(med, løype, 5, null)).toBeUndefined()
  })

  it('er undefined i en løype uten drag', () => {
    const { event, løype } = gaflet()
    expect(utenforDraget(event, løype, 0, null)).toBeUndefined()
  })
})
