import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parsePpen } from './ppen'

/**
 * Et minimalt, men fullstendig Purple Pen-dokument. Skrevet ut i klartekst her
 * framfor å bygges programmatisk, slik at det er lett å se hva parseren møter.
 */
function ppen(body: string, scale = '10000') {
  return `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event id="1">
  <event id="2">
    <title>Testløp</title>
    <map kind="OCAD" scale="${scale}">kart.ocd</map>
  </event>
  ${body}
</course-scribe-event>`
}

const POSTER = `
  <control id="10" kind="start"><location x="100" y="200"/><code>S1</code></control>
  <control id="11" kind="normal">
    <location x="200" y="200"/>
    <code>31</code>
    <description box="D" iof-2004-ref="2.4"/>
    <description box="G" iof-2004-ref="11.1NE"/>
  </control>
  <control id="12" kind="normal">
    <location x="200" y="300"/>
    <code>32</code>
    <description box="D" iof-2004-ref="5.2"/>
    <description box="F" text="2 x 3"/>
  </control>
  <control id="13" kind="finish"><location x="100" y="300"/></control>

  <course-control id="20" control="10"><next course-control="21"/></course-control>
  <course-control id="21" control="11"><next course-control="22"/></course-control>
  <course-control id="22" control="12"><next course-control="23"/></course-control>
  <course-control id="23" control="13"/>
`

describe('parsePpen: utskriftsoppsettet', () => {
  const LØYPE = (innhold: string) =>
    `<course id="1"><name>A</name><first course-control="20"/>${innhold}</course>`

  it('leser utsnitt, ark og målestokk for en løype', () => {
    const ev = parsePpen(
      ppen(
        POSTER +
          LØYPE(
            '<print-area automatic="false" left="-149.5" top="46.4" right="117.7" bottom="-142.6" page-width="827" page-height="1169" page-landscape="true"/>' +
              '<options print-scale="4500"/>',
          ),
      ),
    )
    const utskrift = ev.courses[0]!.utskrift!
    expect(utskrift.område).toEqual({ minX: -149.5, minY: -142.6, maxX: 117.7, maxY: 46.4 })
    // Hundredels tommer, og liggende: A4 med den lange siden som bredde.
    expect(utskrift.ark!.bredde).toBeCloseTo(296.9, 1)
    expect(utskrift.ark!.høyde).toBeCloseTo(210.1, 1)
    expect(utskrift.målestokk).toBe(4500)
  })

  it('leser ikke et utsnitt Purple Pen har regnet ut selv', () => {
    const ev = parsePpen(
      ppen(
        POSTER +
          LØYPE('<print-area automatic="true" left="-1" top="1" right="1" bottom="-1" page-width="827" page-height="1169"/>'),
      ),
    )
    expect(ev.courses[0]!.utskrift).toBeUndefined()
  })

  it('leser oppsettet for alle poster fra arrangementet', () => {
    const xml = ppen(POSTER).replace(
      '</event>',
      '<all-controls print-scale="5000"/><print-area automatic="false" left="0" top="20" right="30" bottom="0" page-width="827" page-height="1169" page-landscape="false"/></event>',
    )
    const ev = parsePpen(xml)
    expect(ev.utskrift!.målestokk).toBe(5000)
    expect(ev.utskrift!.område).toEqual({ minX: 0, minY: 0, maxX: 30, maxY: 20 })
    expect(ev.utskrift!.ark!.bredde).toBeCloseTo(210.1, 1)
  })

  it('leser egne symbolstørrelser som forhold', () => {
    const med = (attributter: string) =>
      parsePpen(ppen(POSTER).replace('</event>', `<course-appearance ${attributter}/></event>`))
    expect(med('number-size-ratio="0.725" scale-sizes="RelativeTo15000"').symbolforhold).toEqual({
      ring: 1,
      strek: 1,
      nummer: 0.725,
    })
    expect(med('control-circle-size-ratio="1.2" line-width-ratio="1.5"').symbolforhold).toEqual({
      ring: 1.2,
      strek: 1.5,
      nummer: 1,
    })
    expect(med('scale-sizes="RelativeToMap"').symbolforhold).toBeUndefined()
  })

  it('leser kartnormen fila er satt opp etter', () => {
    const med = (map: string) =>
      parsePpen(ppen(POSTER).replace('</event>', `<standards map="${map}" description="2018"/></event>`))
    expect(med('2017').kartnorm).toBe('isom')
    expect(med('Spr2019').kartnorm).toBe('issprom')
    expect(parsePpen(ppen(POSTER)).kartnorm).toBeUndefined()
  })

  it('leser symbolstørrelsen og om lilla skal blandes', () => {
    const med = (attributter: string) =>
      parsePpen(ppen(POSTER).replace('</event>', `<course-appearance ${attributter}/></event>`))
    expect(med('scale-sizes="RelativeToMap" blend-purple="true"')).toMatchObject({
      symbolstørrelse: 'kart',
      blandLilla: true,
    })
    expect(med('scale-sizes="None" blend-purple="false"')).toMatchObject({
      symbolstørrelse: 'utskrift',
      blandLilla: false,
    })
    expect(med('scale-sizes="RelativeTo15000"').symbolstørrelse).toBe('forstørret')
    const uten = parsePpen(ppen(POSTER))
    expect(uten.symbolstørrelse).toBeUndefined()
    expect(uten.blandLilla).toBeUndefined()
  })

  it('leser postnumre som er flyttet for hånd, slått opp på postens id', () => {
    const flyttet = POSTER.replace(
      '<course-control id="21" control="11"><next course-control="22"/>',
      '<course-control id="21" control="11"><next course-control="22"/><number-location x="3.9" y="-2.2"/>',
    )
    const ev = parsePpen(ppen(flyttet + LØYPE('')))
    const post = ev.controls.find((c) => c.code === '31')!
    expect(ev.courses[0]!.nummerplass).toEqual({ [post.id]: { x: 3.9, y: -2.2 } })
    expect(parsePpen(ppen(POSTER + LØYPE(''))).courses[0]!.nummerplass).toBeUndefined()
  })
})

describe('parsePpen', () => {
  it('leser arrangementet og kartet', () => {
    const ev = parsePpen(ppen(POSTER + '<course id="1"><name>A</name><first course-control="20"/></course>'))
    expect(ev.title).toBe('Testløp')
    expect(ev.mapFile).toBe('kart.ocd')
    expect(ev.mapFiles).toEqual(['kart.ocd'])
    expect(ev.mapScale).toBe(10000)
  })

  it('leser oppløsningen når kartet er et bilde', () => {
    const tekst = ppen(POSTER).replace(
      '<map kind="OCAD" scale="10000">kart.ocd</map>',
      '<map kind="bitmap" scale="7500" dpi="254" absolute-path="C:\\Kart\\skole.png">skole.png</map>',
    )
    const ev = parsePpen(tekst)
    expect(ev.mapFile).toBe('skole.png')
    expect(ev.mapScale).toBe(7500)
    expect(ev.bildekartDpi).toBe(254)
  })

  it('har ingen bildeoppløsning for et OCAD-kart', () => {
    expect(parsePpen(ppen(POSTER)).bildekartDpi).toBeUndefined()
  })

  it('faller tilbake på 1:10 000 når målestokken mangler', () => {
    const ev = parsePpen(ppen(POSTER, ''))
    expect(ev.mapScale).toBe(10000)
  })

  it('leser postene med posisjon, kode og art', () => {
    const ev = parsePpen(ppen(POSTER))
    expect(ev.controls).toHaveLength(4)

    const post = ev.controls.find((c) => c.code === '31')!
    expect(post.kind).toBe('normal')
    expect(post.x).toBe(200)
    expect(post.y).toBe(200)
    expect(ev.controls.find((c) => c.id === 'pp:10')!.kind).toBe('start')
    expect(ev.controls.find((c) => c.id === 'pp:13')!.kind).toBe('finish')
  })

  it('løfter beskrivelsene fra 2004 til 2024 under innlesingen', () => {
    // Purple Pen skriver iof-2004-ref; resten av appen regner med 2024.
    const ev = parsePpen(ppen(POSTER))
    const post = ev.controls.find((c) => c.code === '31')!
    expect(post.descriptions.map((d) => `${d.box}:${d.ref}`)).toEqual([
      'D:2.4',
      'G:12.1NE',
    ])
  })

  it('tar vare på fritekst i en kolonne', () => {
    const ev = parsePpen(ppen(POSTER))
    const post = ev.controls.find((c) => c.code === '32')!
    expect(post.descriptions.find((d) => d.box === 'F')?.text).toBe('2 x 3')
  })

  it('følger den lenkede lista og får løypa i riktig rekkefølge', () => {
    const ev = parsePpen(
      ppen(POSTER + '<course id="1"><name>H21</name><first course-control="20"/></course>'),
    )
    expect(ev.courses).toHaveLength(1)
    expect(ev.courses[0].name).toBe('H21')
    expect(ev.courses[0].controlIds).toEqual(['pp:10', 'pp:11', 'pp:12', 'pp:13'])
  })

  it('tar med undertittelen, der klassene ofte står', () => {
    const ev = parsePpen(
      ppen(
        POSTER +
          '<course id="1"><name>Løype 1</name><secondary-title>H21, D21</secondary-title><first course-control="20"/></course>',
      ),
    )
    expect(ev.courses[0].undertittel).toBe('H21, D21')
  })

  it('sorterer løypene på id, ikke på klassenavnet', () => {
    // Nedtrekket i appen skal stå i den rekkefølgen løypene er lagt inn, ikke
    // etter første bokstav i klassenavnet. Se samme sortering i ocadCourse.ts.
    const ev = parsePpen(
      ppen(
        POSTER +
          '<course id="1"><name>D21</name><first course-control="20"/></course>' +
          '<course id="2"><name>A-løype</name><first course-control="21"/></course>',
      ),
    )
    expect(ev.courses.map((c) => c.name)).toEqual(['D21', 'A-løype'])
  })

  it('teller id-ene som tall, så løype 10 kommer etter løype 9', () => {
    const ev = parsePpen(
      ppen(
        POSTER +
          '<course id="10"><name>A</name><first course-control="20"/></course>' +
          '<course id="9"><name>B</name><first course-control="21"/></course>',
      ),
    )
    expect(ev.courses.map((c) => c.id)).toEqual(['9', '10'])
  })

  it('lar referanser til løyper inne i spesialobjekter være i fred', () => {
    // <course course="3"/> under <special-object> er en peker, ikke en løype.
    const ev = parsePpen(
      ppen(
        POSTER +
          '<course id="1"><name>A</name><first course-control="20"/></course>' +
          '<special-object id="9" kind="descriptions"><course course="1"/></special-object>',
      ),
    )
    expect(ev.courses).toHaveLength(1)
  })

  it('avviser en fil som ikke er en løypefil', () => {
    expect(() => parsePpen('<?xml version="1.0"?><noe-annet/>')).toThrow(
      /Purple Pen-løypefil/,
    )
  })

  it('avviser XML som ikke lar seg lese', () => {
    expect(() => parsePpen('<course-scribe-event><ulukket>')).toThrow(/Ugyldig XML/)
  })
})

/**
 * Et virkelig arrangement fanger ting et konstruert eksempel ikke gjør. Fila
 * ligger i prosjektroten som arbeidsmateriale, så testene hopper over seg selv
 * om den er ryddet bort framfor å ryke.
 */
const EKTE_FIL = resolve(process.cwd(), 'Sommercup #4.ppen')
const harEkteFil = existsSync(EKTE_FIL)

describe.skipIf(!harEkteFil)('parsePpen mot en ekte løypefil', () => {
  const xml = harEkteFil ? readFileSync(EKTE_FIL, 'utf8') : ''

  it('leser hele arrangementet', () => {
    const ev = parsePpen(xml)
    expect(ev.controls.length).toBeGreaterThan(10)
    expect(ev.courses.length).toBeGreaterThan(0)
    expect(ev.mapScale).toBeGreaterThan(0)
  })

  it('etterlater ingen beskrivelser i 2004-nummerering', () => {
    const ev = parsePpen(xml)
    for (const c of ev.controls) {
      for (const d of c.descriptions) {
        if (!d.ref) continue
        const gruppe = Number(d.ref.split('.')[0])
        // Kolonne G er 12.x i 2024, kolonne H 13.x. Ser vi 11.x i G eller
        // 12.x i H, har oversettelsen ikke kjørt.
        if (d.box === 'G') expect(gruppe, `${c.code} ${d.ref}`).toBe(12)
        if (d.box === 'H') expect(gruppe, `${c.code} ${d.ref}`).toBe(13)
        if (d.box === 'all') expect(gruppe, `${c.code} ${d.ref}`).toBeGreaterThan(13)
      }
    }
  })

  it('gir hver løype minst to poster', () => {
    const ev = parsePpen(xml)
    for (const løype of ev.courses) {
      expect(løype.controlIds.length, løype.name).toBeGreaterThan(1)
    }
  })

  it('viser bare til poster som finnes', () => {
    const ev = parsePpen(xml)
    const ider = new Set(ev.controls.map((c) => c.id))
    for (const løype of ev.courses) {
      for (const id of løype.controlIds) {
        expect(ider.has(id), `${løype.name} peker på ${id}`).toBe(true)
      }
    }
  })
})

describe('utskriftsmålestokk', () => {
  it('leses fra løypenes egne innstillinger', () => {
    const xml = ppen(`
      <all-controls print-scale="15000"/>
      ${POSTER}
      <course id="30" kind="normal" order="1">
        <name>A</name>
        <options print-scale="7500"/>
        <first course-control="20"/>
      </course>`)
    // Løypa veier tyngre enn «alle poster»: det er løypene som skrives ut.
    expect(parsePpen(xml).printScale).toBe(7500)
  })

  it('faller tilbake på «alle poster» når løypene ikke sier noe', () => {
    const xml = ppen(`
      <all-controls print-scale="10000"/>
      ${POSTER}
      <course id="30" kind="normal" order="1">
        <name>A</name>
        <first course-control="20"/>
      </course>`)
    expect(parsePpen(xml).printScale).toBe(10000)
  })

  it('velger den målestokken flest løyper bruker', () => {
    const xml = ppen(`
      ${POSTER}
      <course id="30" kind="normal" order="1">
        <name>A</name><options print-scale="7500"/><first course-control="20"/>
      </course>
      <course id="31" kind="normal" order="2">
        <name>B</name><options print-scale="7500"/><first course-control="20"/>
      </course>
      <course id="32" kind="normal" order="3">
        <name>C</name><options print-scale="5000"/><first course-control="20"/>
      </course>`)
    expect(parsePpen(xml).printScale).toBe(7500)
  })

  it('lar den stå tom når fila ikke oppgir noen', () => {
    const xml = ppen(`
      ${POSTER}
      <course id="30" kind="normal" order="1">
        <name>A</name><first course-control="20"/>
      </course>`)
    expect(parsePpen(xml).printScale).toBeUndefined()
  })
})

describe('strekk med knekk og merking', () => {
  const løype = (legs: string) =>
    parsePpen(
      ppen(
        POSTER +
          legs +
          '<course id="1"><name>A</name><first course-control="20"/></course>',
      ),
    )

  it('leser knekkpunktene på et strekk', () => {
    const ev = løype(`
      <leg start-control="11" end-control="12">
        <bends><location x="250" y="220"/><location x="260" y="270"/></bends>
      </leg>`)
    expect(ev.legs).toHaveLength(1)
    expect(ev.legs![0]).toMatchObject({
      fromId: 'pp:11',
      toId: 'pp:12',
      merking: 'ingen',
    })
    expect(ev.legs![0].bends).toEqual([
      { x: 250, y: 220 },
      { x: 260, y: 270 },
    ])
  })

  it('leser et helt merket strekk', () => {
    const ev = løype(`
      <leg start-control="10" end-control="11">
        <flagging kind="all"/>
      </leg>`)
    expect(ev.legs![0].merking).toBe('hele')
    expect(ev.legs![0].merkeSkille).toBeUndefined()
  })

  it('leser hvor merkinga slutter når bare første del er merket', () => {
    const ev = løype(`
      <leg start-control="10" end-control="11">
        <flagging kind="beginning-part" x="150" y="200"/>
        <bends><location x="150" y="200"/></bends>
      </leg>`)
    expect(ev.legs![0].merking).toBe('første-del')
    expect(ev.legs![0].merkeSkille).toEqual({ x: 150, y: 200 })
  })

  it('leser merking av siste del', () => {
    const ev = løype(`
      <leg start-control="11" end-control="12">
        <flagging kind="end-part" x="200" y="250"/>
        <bends><location x="200" y="250"/></bends>
      </leg>`)
    expect(ev.legs![0].merking).toBe('siste-del')
  })

  it('regner kartutlevering midt på strekket som umerket', () => {
    // Symbolet står på linja, men strekket er ikke merket i terrenget.
    const ev = løype(`
      <leg start-control="10" end-control="11">
        <flagging kind="map-issue-middle" x="150" y="200"/>
        <bends><location x="150" y="200"/></bends>
      </leg>`)
    expect(ev.legs![0].merking).toBe('ingen')
  })

  it('leser klipp i linja', () => {
    // Klippet slipper fram det linja krysser, og skal tegnes som på papir.
    const ev = løype(`
      <leg start-control="10" end-control="11">
        <gaps><gap start="10" length="5"/></gaps>
      </leg>`)
    expect(ev.legs).toHaveLength(1)
    expect(ev.legs![0].klipp).toEqual([{ fra: 10, lengde: 5 }])
  })

  it('måler løypelengden om knekken, ikke i luftlinje', () => {
    const rett = løype('')
    const bøyd = løype(`
      <leg start-control="11" end-control="12">
        <bends><location x="300" y="250"/></bends>
      </leg>`)
    expect(bøyd.courses[0].lengthM).toBeGreaterThan(rett.courses[0].lengthM)
  })
})

describe.skipIf(!harEkteFil)('utskriftsmålestokk fra en ekte løypefil', () => {
  const xml = harEkteFil ? readFileSync(EKTE_FIL, 'utf8') : ''

  it('finner målestokken løypene faktisk skrives ut i', () => {
    const ev = parsePpen(xml)
    // Kartet er tegnet i 1:10 000, men løypene trykkes i 1:7 500. Nettopp
    // dette skillet gjorde postringene for små før: de fulgte kartfila.
    expect(ev.mapScale).toBe(10000)
    expect(ev.printScale).toBe(7500)
  })
})

describe('annet løypepåtrykk fra Purple Pen', () => {
  it('leser kryssingspunktets retning', () => {
    const ev = parsePpen(
      ppen(
        '<control id="30" kind="crossing-point" orientation="94.2"><location x="1" y="2"/></control>',
      ),
    )
    expect(ev.controls[0].kind).toBe('crossing-point')
    expect(ev.controls[0].orientation).toBeCloseTo(94.2)
  })

  it('leser spesialobjektene som er påtrykk, med løypene de står i', () => {
    const ev = parsePpen(
      ppen(
        POSTER +
          '<special-object id="1" kind="out-of-bounds">' +
          '<location x="0" y="0"/><location x="10" y="0"/><location x="10" y="10"/>' +
          '<courses><course course="2"/></courses></special-object>' +
          '<special-object id="2" kind="optional-crossing-point" orientation="30">' +
          '<location x="5" y="5"/></special-object>' +
          '<special-object id="3" kind="text"><location x="5" y="5"/></special-object>',
      ),
    )
    expect(ev.symboler).toEqual([
      {
        id: '1',
        art: 'forbudt-område',
        punkter: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
        løyper: ['2'],
      },
      { id: '2', art: 'kryssingspunkt', punkter: [{ x: 5, y: 5 }], vinkel: 30 },
    ])
    // Tekst er layout, ikke påtrykk i terrenget, og leses for seg.
    expect(ev.objekter).toEqual([
      { id: '3', art: 'tekst', punkter: [{ x: 5, y: 5 }] },
    ])
  })
})
