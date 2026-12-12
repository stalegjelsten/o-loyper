import { filId } from './postid'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parsePpen, skrivPpen } from './ppen'
import { postendringer, skrivTilbake } from './tilbakeskriving'
import type {
  ControlStatus,
  DescriptionEntry,
  EventData,
  Postendring,
} from './types'

/**
 * Samme minimalfil som i ppen.test.ts, men med litt ekstra i seg som appen
 * ikke tolker — hull i ringen og en trykkflate. Nettopp det skal komme urørt
 * gjennom en tilbakeskriving.
 */
const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="10000" absolute-path="C:\\kart\\Vestheiene.ocd">Vestheiene.ocd</map>
    <print-area automatic="false" left="29.6" top="165.1" right="252.3" bottom="7.6" />
  </event>
  <control id="10" kind="start">
    <location x="100" y="200" />
  </control>
  <control id="11" kind="normal">
    <code>31</code>
    <location x="200" y="200" />
    <description box="C" iof-2004-ref="0.1S" />
    <description box="D" iof-2004-ref="2.4" />
    <gaps scale="7500">11000111111111111111111111100011</gaps>
  </control>
  <control id="12" kind="normal">
    <code>32</code>
    <location x="200" y="300" />
    <description box="D" iof-2004-ref="5.2" />
    <description box="G" iof-2004-ref="11.8NW" />
  </control>
  <control id="13" kind="finish">
    <location x="100" y="300" />
    <description box="all" iof-2004-ref="14.3" />
  </control>

  <course-control id="20" control="10"><next course-control="21" /></course-control>
  <course-control id="21" control="11"><next course-control="22" /></course-control>
  <course-control id="22" control="12"><next course-control="23" /></course-control>
  <course-control id="23" control="13" />
  <course id="1"><name>A</name><first course-control="20" /></course>
</course-scribe-event>
`

const skriv = (endringer: Postendring[]) => skrivPpen(FIL, endringer)
// Testene her handler om fila, og slår opp postene på id-en fila bruker.
const post = (ev: EventData, id: string) =>
  ev.controls.find((c) => filId(c.id) === id)!
const rad = (ev: EventData, id: string) =>
  post(ev, id)
    .descriptions.map((d) => `${d.box}:${d.ref || `«${d.text}»`}`)
    .sort()

describe('skrivPpen', () => {
  it('flytter posten og lar alt annet stå', () => {
    const { text, merknader } = skriv([
      { controlId: '11', posisjon: { x: 205.5, y: 198.25 } },
    ])
    const ev = parsePpen(text)

    expect(merknader).toEqual([])
    expect(post(ev, '11')).toMatchObject({ x: 205.5, y: 198.25 })
    // Naboene, løypa og det appen ikke tolker skal være uberørt.
    expect(post(ev, '12')).toMatchObject({ x: 200, y: 300 })
    expect(ev.courses[0].controlIds).toEqual(['pp:10', 'pp:11', 'pp:12', 'pp:13'])
    expect(text).toContain('<gaps scale="7500">11000111111111111111111111100011</gaps>')
    expect(text).toContain('absolute-path="C:\\kart\\Vestheiene.ocd"')
    expect(text).toContain('left="29.6"')
  })

  it('skriver koden posten faktisk har i skogen', () => {
    const ev = parsePpen(skriv([{ controlId: '11', kode: '45' }]).text)
    expect(post(ev, '11').code).toBe('45')
    expect(post(ev, '12').code).toBe('32')
  })

  it('lar posten stå der den står når bare koden er rettet', () => {
    const { text } = skriv([{ controlId: '11', kode: '45' }])
    // Koordinatene skal ikke skrives om av at noe annet ble rettet.
    expect(text).toContain('<location x="200" y="200"')
  })

  it('endrer, legger til og fjerner kolonner i beskrivelsen', () => {
    const { text } = skriv([
      {
        controlId: '11',
        // C sto her før, og skal bort. D endres, G er ny.
        beskrivelse: [
          { box: 'D', ref: '1.9' },
          { box: 'G', ref: '12.2W' },
        ],
      },
    ])
    expect(rad(parsePpen(text), '11')).toEqual(['D:1.9', 'G:12.2W'])
  })

  it('skriver symbolene med 2004-numre, som er dem Purple Pen leser', () => {
    const { text } = skriv([
      { controlId: '11', beskrivelse: [{ box: 'G', ref: '12.1NE' }] },
    ])
    // 2024-nummeret 12.1 er 11.1 i fila. Skrev vi 12.1, ville Purple Pen lest
    // det som noe annet.
    expect(text).toContain('iof-2004-ref="11.1NE"')
    expect(text).not.toContain('iof-2004-ref="12.1NE"')
    // Og appen løfter tallet tilbake til 2024 når den leser fila.
    expect(rad(parsePpen(text), '11')).toEqual(['G:12.1NE'])
  })

  it('setter svingen i kolonne G, der 2004-normen har den', () => {
    const { text, merknader } = skriv([
      {
        controlId: '11',
        beskrivelse: [
          { box: 'D', ref: '5.2' },
          { box: 'F', ref: '11.1SE' },
        ],
      },
    ])
    expect(merknader).toEqual([])
    expect(text).toContain('iof-2004-ref="11.7SE"')
    // Og appen leser den tilbake som en sving i kolonne F.
    expect(rad(parsePpen(text), '11')).toEqual(['D:5.2', 'F:11.1SE'])
  })

  it('lar kolonnen stå og sier fra når symbolet ikke finnes i 2004', () => {
    const { text, merknader } = skriv([
      {
        controlId: '11',
        // Jernbane er nytt i 2024. 2004-nummeret 5.24 betyr trapp.
        beskrivelse: [
          { box: 'C', ref: '0.1S' },
          { box: 'D', ref: '5.24' },
        ],
      },
    ])
    expect(merknader).toHaveLength(1)
    expect(merknader[0]).toContain('kolonne D')
    expect(merknader[0]).toContain('står som før')
    // Kolonnen i fila er den løypeleggeren satte, ikke jernbanen.
    expect(rad(parsePpen(text), '11')).toEqual(['C:0.1S', 'D:2.4'])
  })

  it('lar radskiftene i en Windows-fil stå som de sto', () => {
    // Purple Pen skriver CRLF. Erklæringen hentes fra originalen med sitt eget
    // radskift, og fikk tidligere et til: første linje endte på \r\r\n.
    const crlf = FIL.replace(/\n/g, '\r\n')
    const { text } = skrivPpen(crlf, [{ controlId: '11', kode: '41' }])
    expect(text.includes('\r\r')).toBe(false)
    expect(/[^\r]\n/.test(text)).toBe(false)
    expect(text.startsWith('<?xml version="1.0" encoding="utf-8"?>\r\n<')).toBe(true)
  })

  it('sier fra når koden alt er i bruk, og foreslår bytte', () => {
    const { text, merknader } = skriv([{ controlId: '11', kode: '32' }])
    expect(merknader).toHaveLength(1)
    expect(merknader[0]).toContain('alt i bruk')
    expect(merknader[0]).toContain('bytte')
    // Rådet nevner koden posten hadde, ikke Purple Pens interne id: «sett den
    // andre til 11» ville gitt en kode ingen post noen gang har hatt.
    expect(merknader[0]).toContain('til 31 i samme slengen')
    expect(merknader[0]).not.toContain('til 11')
    // Koden skrives likevel: i Purple Pen er id-en postens navn, så fila blir
    // ikke ødelagt — men løypeleggeren skal vite det.
    expect(post(parsePpen(text), '11').code).toBe('32')
  })

  it('sier ingenting når de to postene bytter koder', () => {
    const { merknader } = skriv([
      { controlId: '11', kode: '32' },
      { controlId: '12', kode: '31' },
    ])
    expect(merknader).toEqual([])
  })

  it('sier fra om poster den ikke finner igjen i fila', () => {
    const { merknader } = skriv([{ controlId: 'fins-ikke', kode: '99' }])
    expect(merknader).toHaveLength(1)
    expect(merknader[0]).toContain('fins-ikke')
  })

  it('skriver flere rettelser i samme fil', () => {
    const ev = parsePpen(
      skriv([
        { controlId: '11', posisjon: { x: 210, y: 210 }, kode: '45' },
        { controlId: '12', beskrivelse: [{ box: 'D', ref: '3.7' }] },
      ]).text,
    )
    expect(post(ev, '11')).toMatchObject({ x: 210, y: 210, code: '45' })
    expect(rad(ev, '12')).toEqual(['D:3.7'])
  })

  it('beholder radsymbolet på målposten', () => {
    const { text } = skriv([{ controlId: '11', kode: '45' }])
    expect(rad(parsePpen(text), '13')).toEqual(['all:16.3'])
  })

  it('holder fila lesbar: ingen kolonner på samme linje som posten', () => {
    const { text } = skriv([
      { controlId: '11', beskrivelse: [{ box: 'H', ref: '13.2' }] },
    ])
    expect(text).toContain('\n    <description box="H"')
  })

  it('nekter å skrive en fil som ikke er en Purple Pen-fil', () => {
    expect(() => skrivPpen('<noe>annet</noe>', [])).toThrow(/Purple Pen/)
  })
})

describe('postendringer', () => {
  const event: EventData = {
    title: 'T',
    mapFile: 'k.ocd',
    mapScale: 10000,
    controls: [
      {
        id: '11',
        kind: 'normal',
        code: '31',
        x: 100,
        y: 100,
        descriptions: [{ box: 'D', ref: '2.4' }],
      },
      {
        id: '12',
        kind: 'normal',
        code: '32',
        x: 200,
        y: 100,
        descriptions: [{ box: 'D', ref: '5.2' }],
      },
    ],
    courses: [{ id: '1', name: 'A', controlIds: ['11', '12'], lengthM: 100 }],
  }

  const status = (s: Partial<ControlStatus> & { controlId: string }) =>
    ({ state: 'utsatt', ...s }) as ControlStatus

  it('tar med de feltene som er rettet, og bare dem', () => {
    const beskrivelse: DescriptionEntry[] = [{ box: 'D', ref: '1.9' }]
    const endringer = postendringer(
      event,
      new Map([
        ['11', status({ controlId: '11', adjusted: { x: 140, y: 100 } })],
        ['12', status({ controlId: '12', code: '77', descriptions: beskrivelse })],
      ]),
    )

    expect(endringer).toEqual([
      { controlId: '11', posisjon: { x: 140, y: 100 }, kode: undefined, beskrivelse: undefined },
      { controlId: '12', posisjon: undefined, kode: '77', beskrivelse },
    ])
  })

  it('lar poster uten rettelser være', () => {
    const endringer = postendringer(
      event,
      new Map([
        ['11', status({ controlId: '11' })],
        // Samme kode og samme sted som fila: ingenting å skrive.
        ['12', status({ controlId: '12', code: '32', adjusted: { x: 200, y: 100 } })],
      ]),
    )
    expect(endringer).toEqual([])
  })
})

describe('skrivTilbake', () => {
  it('beholder BOM-en Purple Pen skriver', async () => {
    const med = new TextEncoder().encode('\uFEFF' + FIL)
    const ut = await skrivTilbake(med.buffer as ArrayBuffer, [
      { controlId: '11', kode: '45' },
    ])
    const bytes = new Uint8Array(ut.buffer)
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf])
    expect(parsePpen(new TextDecoder().decode(ut.buffer)).controls[1].code).toBe('45')
  })

  it('legger ikke på en BOM som ikke var der', async () => {
    const uten = new TextEncoder().encode(FIL)
    const ut = await skrivTilbake(uten.buffer as ArrayBuffer, [])
    expect(new Uint8Array(ut.buffer)[0]).not.toBe(0xef)
  })

  const OCAD_FIL = resolve(
    process.cwd(),
    'Løypefil Sørlandsgaloppen mellomdistanse.ocd',
  )

  it.skipIf(!existsSync(OCAD_FIL))(
    'skriver rettelser i en OCAD-fil gjennom samme inngang',
    async () => {
      const fil = readFileSync(OCAD_FIL)
      const buffer = fil.buffer.slice(
        fil.byteOffset,
        fil.byteOffset + fil.byteLength,
      ) as ArrayBuffer

      const { buffer: ut, merknader } = await skrivTilbake(buffer, [
        { controlId: '31', posisjon: { x: 60, y: 80 } },
      ])
      expect(merknader).toEqual([])

      const { readCourseFile } = await import('./courseFile')
      const lest = await readCourseFile(
        new File([ut], 'løyper.ocd', { type: 'application/octet-stream' }),
      )
      const post = lest.event.controls.find((c) => filId(c.id) === '31')!
      expect(post.x).toBeCloseTo(60, 2)
      expect(post.y).toBeCloseTo(80, 2)
    },
  )

  it('sender OCAD-filer til OCAD-skriveren', async () => {
    // For kort til å være en OCAD-fil: den skal stoppe i lesingen, ikke i
    // dispatchen — altså at ruten dit finnes.
    const ocad = new Uint8Array(64)
    new DataView(ocad.buffer).setUint16(0, 0x0cad, true)
    await expect(skrivTilbake(ocad.buffer as ArrayBuffer, [])).rejects.toThrow()
  })
})

const EKTE_FIL = resolve(process.cwd(), 'Sommercup #4.ppen')
const harEkteFil = existsSync(EKTE_FIL)

describe.skipIf(!harEkteFil)('tilbakeskriving i en ekte løypefil', () => {
  const original = harEkteFil ? readFileSync(EKTE_FIL) : Buffer.alloc(0)
  const xml = original.toString('utf8').replace(/^\uFEFF/, '')

  /**
   * Alt appen leser ut av fila, som én streng å sammenligne på. Løypelengdene
   * står utenfor: de regnes ut av postene, og skal endre seg når en post
   * flytter seg. De prøves for seg.
   */
  const avtrykk = (ev: EventData) =>
    JSON.stringify({
      title: ev.title,
      mapFile: ev.mapFile,
      mapScale: ev.mapScale,
      printScale: ev.printScale,
      controls: ev.controls,
      courses: ev.courses.map(({ lengthM: _, ...resten }) => resten),
      legs: ev.legs,
    })

  it('endrer det som er rettet, og ingenting annet', () => {
    const før = parsePpen(xml)
    const mål = før.controls.find((c) => c.code === '31')!

    const { text, merknader } = skrivPpen(xml, [
      {
        controlId: filId(mål.id),
        posisjon: { x: mål.x + 3.4, y: mål.y - 1.2 },
        kode: '131',
        beskrivelse: [
          { box: 'C', ref: '0.1S' },
          { box: 'D', ref: '1.9' },
          { box: 'G', ref: '12.12NE' },
        ],
      },
    ])
    expect(merknader).toEqual([])

    const etter = parsePpen(text)
    const ny = etter.controls.find((c) => c.id === mål.id)!
    expect(ny.x).toBeCloseTo(mål.x + 3.4, 5)
    expect(ny.y).toBeCloseTo(mål.y - 1.2, 5)
    expect(ny.code).toBe('131')
    expect(ny.descriptions).toEqual([
      { box: 'C', ref: '0.1S' },
      { box: 'D', ref: '1.9' },
      { box: 'G', ref: '12.12NE' },
    ])

    // Alt annet enn den ene posten skal være bit for bit det samme for appen.
    const uten = (ev: EventData) => ({
      ...ev,
      controls: ev.controls.filter((c) => c.id !== mål.id),
    })
    expect(avtrykk(uten(etter))).toBe(avtrykk(uten(før)))

    // Løypene posten er med i, blir en annen lengde. De andre står stille.
    for (const [i, gammel] of før.courses.entries()) {
      const ny = etter.courses[i]
      if (gammel.controlIds.includes(mål.id)) {
        expect(ny.lengthM).not.toBe(gammel.lengthM)
      } else {
        expect(ny.lengthM).toBe(gammel.lengthM)
      }
    }
  })

  it('beholder det appen ikke tolker', () => {
    const { text } = skrivPpen(xml, [{ controlId: '2', kode: '131' }])

    // Hull i ringene, trykkflaten, fontvalget: timer med arbeid som ikke skal
    // forsvinne fordi en post flyttet seg noen meter.
    for (const bit of [
      'circle-gaps',
      'punch-card',
      'course-appearance',
      'number-font="Roboto"',
      'blend-purple="true"',
    ]) {
      expect(text).toContain(bit)
    }
    const antall = (s: string, nål: string) => s.split(nål).length - 1
    expect(antall(text, '<control ')).toBe(antall(xml, '<control '))
    expect(antall(text, '<description ')).toBe(antall(xml, '<description '))
    expect(antall(text, '<leg ')).toBe(antall(xml, '<leg '))
  })

  it('skriver fila slik Windows-verktøyene forventer den', async () => {
    const ut = await skrivTilbake(
      original.buffer.slice(
        original.byteOffset,
        original.byteOffset + original.byteLength,
      ) as ArrayBuffer,
      [{ controlId: '2', kode: '131' }],
    )
    const tekst = new TextDecoder().decode(ut.buffer)
    expect(tekst.includes('\r\n')).toBe(true)
    expect(/[^\r]\n/.test(tekst)).toBe(false)
    expect(new Uint8Array(ut.buffer).slice(0, 3)).toEqual(
      new Uint8Array([0xef, 0xbb, 0xbf]),
    )
  })
})

describe('løypa som følger med den skrevne fila', () => {
  /**
   * Versjonen skal være fila, ikke en utgave bygget ved siden av av det appen
   * mente skulle skje. De to er like så lenge alt lar seg skrive — forskjellen
   * viser seg der skrivingen måtte gi opp, og det er nettopp da den betyr noe:
   * en rettelse som ser ut som tatt inn, men ikke står i fila kartene trykkes
   * fra, er verre enn en som fortsatt står som ugjort.
   */
  it('gir løypa slik den faktisk står i fila', () => {
    const { text, event } = skriv([
      { controlId: '11', posisjon: { x: 205.5, y: 198.25 }, kode: '45' },
    ])

    expect(event.controls).toEqual(parsePpen(text).controls)
    expect(post(event, '11')).toMatchObject({ x: 205.5, y: 198.25, code: '45' })
  })

  it('viser det fila fikk, ikke det som var ment, når en kolonne ikke kunne skrives', () => {
    // Jernbane er nytt i 2024 og finnes ikke i nummereringen Purple Pen bruker.
    const { text, merknader, event } = skriv([
      { controlId: '11', beskrivelse: [{ box: 'D', ref: '5.24' }] },
    ])
    expect(merknader).toHaveLength(1)

    // Kolonnen står som før i fila — og da skal versjonen si det samme.
    expect(rad(event, '11')).toEqual(rad(parsePpen(text), '11'))
    expect(rad(event, '11')).toContain('D:2.4')
  })

  it('lar Purple Pen-posten beholde id-en sin når koden endres', () => {
    // Purple Pen kjenner posten på et internt nummer som ikke rører seg av at
    // koden gjør det. Det er OCAD som er den andre historien, se lib/postid.ts.
    const { event } = skriv([{ controlId: '11', kode: '45' }])
    expect(post(event, '11').id).toBe('pp:11')
  })
})
