import { describe, expect, it } from 'vitest'
import { kuttinfo, kuttlengdeM, kuttlinje, kuttmakro, kuttoversikt, postVed, KUTTFARGE } from './kutting'
import { erstattTekstmakroer } from './layoutverktoy'
import { leggTilSymbol, startUtkast } from './loypelegging'
import { parsePpen, skrivLøyperPpen } from './ppen'
import type { Control } from './types'

/** Start (0,0) → 31 (10,0) → 32 (10,10) → 33 (0,10) → mål (0,20), i 1:10 000: 1 mm er 10 m. */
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
    <labels label-kind="sequence" />
    <first course-control="20" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="20" control="10"><next course-control="21" /></course-control>
  <course-control id="21" control="11"><next course-control="22" /></course-control>
  <course-control id="22" control="12"><next course-control="23" /></course-control>
  <course-control id="23" control="13"><next course-control="24" /></course-control>
  <course-control id="24" control="14" />
</course-scribe-event>
`

const event = parsePpen(FIL)
const perId = new Map(event.controls.map((c) => [c.id, c]))
const kode = (k: string) => event.controls.find((c) => c.code === k)!
const start = event.controls.find((c) => c.kind === 'start')!
const pos = (c: Control) => ({ x: c.x, y: c.y })

describe('kuttlinje', () => {
  it('stopper ved ringen i begge ender, som et strekk', () => {
    const linje = kuttlinje([pos(kode('31')), pos(kode('33'))], event.controls, pos, () => 2)
    expect(linje).toHaveLength(2)
    expect(linje[0]!.x).toBeCloseTo(10 - 2 / Math.SQRT2)
    expect(linje[0]!.y).toBeCloseTo(2 / Math.SQRT2)
    expect(linje[1]!.x).toBeCloseTo(2 / Math.SQRT2)
    expect(linje[1]!.y).toBeCloseTo(10 - 2 / Math.SQRT2)
  })

  it('lar en ende som ikke står i en post, være', () => {
    const linje = kuttlinje([pos(kode('31')), { x: 30, y: 0 }], event.controls, pos, () => 2)
    expect(linje[1]).toEqual({ x: 30, y: 0 })
    expect(linje[0]!.x).toBeCloseTo(12)
  })

  it('tåler det samme punktet flere ganger i en post, som et dobbeltklikk gir', () => {
    const p33 = pos(kode('33'))
    const linje = kuttlinje([pos(kode('31')), p33, p33, p33], event.controls, pos, () => 2)
    expect(linje).toHaveLength(2)
    expect(linje[1]!.x).toBeCloseTo(2 / Math.SQRT2)
    expect(linje[1]!.y).toBeCloseTo(10 - 2 / Math.SQRT2)
  })

  it('går ut av ringen langs linja når et knekk står inne i ringen', () => {
    // Knekket (10,1) står inne i ringen til 31; linja kortes der stykket videre går ut.
    const linje = kuttlinje([pos(kode('31')), { x: 10, y: 1 }, { x: 10, y: 5 }], event.controls, pos, () => 2)
    expect(linje[0]!.x).toBeCloseTo(10)
    expect(linje[0]!.y).toBeCloseTo(2)
    expect(linje.at(-1)!.y).toBeCloseTo(5)
  })

  it('tegner ingenting når postene står så tett at ringene dekker linja', () => {
    expect(kuttlinje([pos(kode('31')), pos(kode('32'))], event.controls, pos, () => 20)).toEqual([])
  })
})

describe('kuttinfo', () => {
  it('finner postene kuttet hopper over og lengden løypa får', () => {
    const løype = event.courses[0]!
    const info = kuttinfo(
      { punkter: [pos(kode('31')), pos(kode('33'))] },
      løype,
      perId,
      pos,
      () => 2,
      10000,
      event.legs ?? [],
    )!
    expect(info.fra.post.code).toBe('31')
    expect(info.til.post.code).toBe('33')
    expect(info.hopperOver.map((c) => c.code)).toEqual(['32'])
    expect(info.lengdeM).toBe(141)
    // Hele løypa er 400 m; 31–32–33 (200 m) blir 141 m.
    expect(info.løypelengdeM).toBe(400 - 200 + 141)
    expect(info.helM).toBe(400)
    expect(info.spartM).toBe(200 - 141)
  })

  it('godtar et kutt tegnet baklengs', () => {
    const info = kuttinfo(
      { punkter: [pos(kode('33')), pos(start)] },
      event.courses[0]!,
      perId,
      pos,
      () => 2,
      10000,
      [],
    )!
    expect(info.fra.post.kind).toBe('start')
    expect(info.hopperOver.map((c) => c.code)).toEqual(['31', '32'])
  })

  it('gir ingenting når en ende ikke står i en post', () => {
    expect(
      kuttinfo({ punkter: [pos(kode('31')), { x: 50, y: 50 }] }, event.courses[0]!, perId, pos, () => 2, 10000, []),
    ).toBeNull()
  })
})

describe('kutt i løypefila', () => {
  it('skrives som en farget linje i løypa, og leses tilbake som kutt', () => {
    const løype = event.courses[0]!
    const ny = leggTilSymbol(startUtkast(event), {
      art: 'kutt',
      punkter: [pos(kode('31')), { x: 5, y: 5 }, pos(kode('33'))],
      løyper: [løype.id],
    })
    const { text, event: lest } = skrivLøyperPpen(FIL, ny.utkast.event)
    expect(text).toContain('layout-cut="true"')
    expect(text).toMatch(/kind="line"[^>]*layout-cut="true"|layout-cut="true"[^>]*kind="line"/)
    expect(text).toContain(`color="${KUTTFARGE}"`)
    const kutt = lest.symboler!.find((s) => s.art === 'kutt')!
    expect(kutt.punkter).toHaveLength(3)
    expect(kutt.løyper).toEqual([løype.id])
    expect(kutt.farge).toBeUndefined()
    // Det er påtrykk, ikke en layoutlinje.
    expect((lest.objekter ?? []).some((o) => o.art === 'linje')).toBe(false)
  })

  it('husker en egen farge', () => {
    const ny = leggTilSymbol(startUtkast(event), {
      art: 'kutt',
      punkter: [pos(kode('31')), pos(kode('33'))],
      farge: '0.76,0,0.91,0',
    })
    const { event: lest } = skrivLøyperPpen(FIL, ny.utkast.event)
    expect(lest.symboler!.find((s) => s.art === 'kutt')!.farge).toBe('0.76,0,0.91,0')
  })
})

describe('postVed', () => {
  it('finner den nærmeste posten innenfor ringen', () => {
    expect(postVed({ x: 9.5, y: 0.2 }, event.controls, pos, () => 2)?.code).toBe('31')
    expect(postVed({ x: 5, y: 5 }, event.controls, pos, () => 2)).toBeNull()
  })
})

it('måler lengden langs knekkene', () => {
  expect(kuttlengdeM([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 10 }], 10000)).toBe(110)
})

describe('bare i løypa', () => {
  it('vises ikke i «Alle poster», men i løypa den er lagt i', async () => {
    const { symbolerFor } = await import('./loypelegging')
    const medKutt = {
      ...event,
      symboler: [
        { id: '90', art: 'kutt' as const, punkter: [pos(kode('31')), pos(kode('33'))], løyper: [event.courses[0]!.id] },
        { id: '91', art: 'drikke' as const, punkter: [{ x: 5, y: 5 }] },
      ],
    }
    expect(symbolerFor(medKutt, null).map((s) => s.id)).toEqual(['91'])
    expect(symbolerFor(medKutt, event.courses[0]!.id).map((s) => s.id)).toEqual(['90', '91'])
  })
})

describe('kuttoversikt', () => {
  // 1:10 000 og 100 m mellom postene: hele løypa er 400 m.
  const løype = { ...event.courses[0]!, lengthM: 400 }
  const kutt = (id: string, fra: Control, til: Control, farge?: string) => ({
    id,
    art: 'kutt' as const,
    punkter: [pos(fra), pos(til)],
    løyper: [løype.id],
    ...(farge ? { farge } : {}),
  })
  const mål = event.controls.find((c) => c.kind === 'finish')!
  // Blå hopper over 31, grønn over 33, og rød over 32 — rød overlapper begge.
  const medKutt = {
    ...event,
    symboler: [
      kutt('1', start, kode('32')),
      kutt('2', kode('32'), mål, '0.76,0,0.91,0'),
      kutt('3', kode('31'), kode('33'), '0,1,1,0'),
    ],
  }
  const spart = 200 - 141

  it('regner hver farge for seg, i fargelistas rekkefølge', () => {
    const o = kuttoversikt(medKutt, løype)
    expect(o.helM).toBe(400)
    expect(o.grupper.map((g) => [g.navn, g.lengdeM])).toEqual([
      ['Blå', 400 - spart],
      ['Rød', 400 - spart],
      ['Grønn', 400 - spart],
    ])
  })

  it('regner kombinasjonene, og merker dem der kuttene overlapper', () => {
    const o = kuttoversikt(medKutt, løype)
    expect(o.kombinasjoner.map((k) => [k.navn, k.lengdeM])).toEqual([
      ['Blå+Rød', null],
      ['Blå+Grønn', 400 - 2 * spart],
      ['Rød+Grønn', null],
      ['Blå+Rød+Grønn', null],
    ])
  })

  it('tar kuttene i samme farge som én løype', () => {
    const blå = { ...event, symboler: [kutt('1', start, kode('32')), kutt('2', kode('32'), mål)] }
    const o = kuttoversikt(blå, løype)
    expect(o.grupper).toHaveLength(1)
    expect(o.grupper[0]!.kutt).toHaveLength(2)
    expect(o.grupper[0]!.lengdeM).toBe(400 - 2 * spart)
    expect(o.kombinasjoner).toEqual([])
    const overlapp = { ...event, symboler: [kutt('1', start, kode('32')), kutt('2', kode('31'), kode('33'))] }
    expect(kuttoversikt(overlapp, løype).grupper[0]!.lengdeM).toBeNull()
  })

  it('teller kutt som ikke står i poster i løypa', () => {
    const løst = { ...event, symboler: [{ ...kutt('1', start, kode('32')), punkter: [{ x: 50, y: 50 }, { x: 60, y: 60 }] }] }
    expect(kuttoversikt(løst, løype)).toMatchObject({ grupper: [], uregnet: 1 })
  })

  it('fyller ut $(CutLength) for blå, en farge og en kombinasjon', () => {
    const tekst = (e: typeof event, valg = '') =>
      erstattTekstmakroer(`$(CutLength${valg})`, { event: e, løype: { ...løype, lengthM: 4000 }, utskriftsmålestokk: 10000 })
    // 4000 m i fila; hvert kutt sparer 59 m.
    expect(tekst(medKutt)).toBe('3,9')
    expect(tekst(medKutt, ':grønn')).toBe('3,9')
    expect(tekst(medKutt, ':Blå+Grønn')).toBe('3,9')
    expect(tekst(medKutt, ':Blå+Rød')).toBe('')
    expect(tekst(medKutt, ':Oransje')).toBe('')
    // Uten blå kutting er det lengden uten.
    expect(tekst(event)).toBe('4,0')
  })

  it('gir plassholderen for en gruppe eller kombinasjon', () => {
    expect(kuttmakro('Blå', [KUTTFARGE])).toBe('$(CutLength)')
    expect(kuttmakro('Blå+Grønn', [KUTTFARGE, '0.76,0,0.91,0'])).toBe('$(CutLength:Blå+Grønn)')
  })
})
