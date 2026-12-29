import { describe, expect, it } from 'vitest'
import { lagGafling, settInnIVariant, startUtkast } from './loypelegging'
import { parsePpen } from './ppen'
import {
  belastningsrapport,
  kvalitetskontroll,
  løypeoversikt,
  postmatrise,
} from './rapporter'
import {
  kvalitetskontrollCsv,
  kvalitetskontrollPdf,
  løypeoversiktCsv,
  løypeoversiktPdf,
  postbelastningCsv,
  postbelastningPdf,
  postmatriseCsv,
  postmatrisePdf,
  strekkbelastningCsv,
  strekkbelastningPdf,
} from './rapportEksport'
import type { EventData } from './types'

function grunnEvent(overstyring: Partial<EventData> = {}): EventData {
  // 1:10 000 => 1 mm på kartet = 10 m i terrenget
  return {
    title: 'Testløp',
    mapFile: 'kart.ocd',
    mapFiles: ['kart.ocd'],
    mapScale: 10000,
    printScale: 10000,
    controls: [
      { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
      {
        id: '31',
        kind: 'normal',
        code: '31',
        x: 20,
        y: 0,
        descriptions: [{ box: 'D', ref: '1.1' }],
      },
      {
        id: '32',
        kind: 'normal',
        code: '32',
        x: 40,
        y: 20,
        descriptions: [{ box: 'D', ref: '2.1' }],
      },
      {
        id: '33',
        kind: 'normal',
        code: '33',
        x: 20,
        y: 40,
        descriptions: [{ box: 'D', ref: '3.1' }],
      },
      { id: 'm', kind: 'finish', x: 0, y: 40, descriptions: [] },
    ],
    courses: [
      {
        id: 'c1',
        name: 'H21',
        undertittel: 'H21, H19-20',
        controlIds: ['s', '31', '32', '33', 'm'],
        lengthM: 883,
        climbM: 45,
      },
    ],
    legs: [],
    ...overstyring,
  }
}

describe('kvalitetskontroll (Event Audit)', () => {
  describe('strekk gjennom en annen post', () => {
    // Strekket s → 32 går rett over post 34, som løypa besøker etterpå.
    const gjennom = (legs: EventData['legs'] = []) => {
      const e = grunnEvent()
      return grunnEvent({
        controls: [
          ...e.controls,
          { id: '34', kind: 'normal', code: '34', x: 20, y: 10, descriptions: [{ box: 'D', ref: '1.1' }] },
        ],
        courses: [{ ...e.courses[0]!, controlIds: ['s', '32', '34', '33', 'm'] }],
        legs,
      })
    }
    const funnet = (e: EventData) =>
      kvalitetskontroll(e).filter((f) => f.kategori === 'strekk-gjennom-post')

    it('advarer og viser til buen', () => {
      const [f, ...resten] = funnet(gjennom())
      expect(resten).toEqual([])
      expect(f!.alvor).toBe('advarsel')
      expect(f!.tittel).toContain('går gjennom post 34')
      expect(f!.detalj).toContain('Bue rundt post')
    })

    it('er fornøyd når en knekk leder strekket rundt posten', () => {
      expect(funnet(gjennom([{ fromId: 's', toId: '32', bends: [{ x: 20, y: 20 }], merking: 'ingen' }]))).toEqual([])
    })

    it('er fornøyd når linja er klippet der den går gjennom ringen', () => {
      const klippet = gjennom([
        { fromId: 's', toId: '32', bends: [], klipp: [{ fra: 15, lengde: 15 }], merking: 'ingen' },
      ])
      expect(funnet(klippet)).toEqual([])
    })
  })

  it('gir ingen feil eller advarsler på et rent arrangement', () => {
    const funn = kvalitetskontroll(grunnEvent())
    expect(funn).toEqual([])
  })

  it('fanger dupliserte koder, manglende beskrivelse, ubrukte poster og manglende start/mål', () => {
    const base = grunnEvent()
    const event = grunnEvent({
      controls: [
        ...base.controls,
        // Duplikat av kode 31, uten beskrivelse
        { id: '31b', kind: 'normal', code: '31', x: 80, y: 80, descriptions: [] },
        // Ubrukt post
        { id: '99', kind: 'normal', code: '99', x: 100, y: 100, descriptions: [{ box: 'D', ref: '1.1' }] },
      ],
      courses: [
        ...base.courses,
        { id: 'c2', name: 'D21', controlIds: ['31b'], lengthM: 0 },
      ],
    })

    const funn = kvalitetskontroll(event)
    const kategorier = new Set(funn.map((f) => f.kategori))
    expect(kategorier.has('duplikat-kode')).toBe(true)
    expect(kategorier.has('mangler-beskrivelse')).toBe(true)
    expect(kategorier.has('ubrukt-post')).toBe(true)
    expect(kategorier.has('mangler-start')).toBe(true)
    expect(kategorier.has('mangler-mål')).toBe(true)
    // Feil skal sorteres før advarsler og info
    expect(funn[0]!.alvor).toBe('feil')
  })

  it('fanger tette poster, korte strekk og krappe vinkler (hundebein)', () => {
    const event = grunnEvent({
      controls: [
        { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
        // 31 på (30, 0), 32 på (31.5, 0.2) -> 15 m avstand (tett + kort strekk!)
        // Deretter tilbake til (5, 1) -> krapp vinkel (< 15°) ved 32
        { id: '31', kind: 'normal', code: '31', x: 30, y: 0, descriptions: [{ box: 'D', ref: '1.1' }] },
        { id: '32', kind: 'normal', code: '32', x: 31.5, y: 0.2, descriptions: [{ box: 'D', ref: '1.1' }] },
        { id: '33', kind: 'normal', code: '33', x: 5, y: 1, descriptions: [{ box: 'D', ref: '1.1' }] },
        { id: 'm', kind: 'finish', x: 0, y: 20, descriptions: [] },
      ],
      courses: [
        { id: 'c1', name: 'A', controlIds: ['s', '31', '32', '33', 'm'], lengthM: 800 },
      ],
    })

    const funn = kvalitetskontroll(event)
    expect(funn.some((f) => f.kategori === 'tette-poster')).toBe(true)
    expect(funn.some((f) => f.kategori === 'kort-strekk')).toBe(true)
    expect(funn.some((f) => f.kategori === 'krapp-vinkel' && f.postId === '32')).toBe(true)
  })

  it('fanger strekk over forbudt område, men godtar kryssing gjennom lovlig kryssingspunkt på forbudt grense', () => {
    const base = grunnEvent()
    // Forbudt område midt på strekket s (0,0) -> 31 (20,0)
    const medOmråde = grunnEvent({
      symboler: [
        {
          id: 'forb1',
          art: 'forbudt-område',
          punkter: [
            { x: 8, y: -5 },
            { x: 12, y: -5 },
            { x: 12, y: 5 },
            { x: 8, y: 5 },
          ],
        },
      ],
    })
    expect(kvalitetskontroll(medOmråde).some((f) => f.kategori === 'forbudt-område')).toBe(true)

    // Knekk rundt det forbudte området fjerner feilen
    const medKnekk = grunnEvent({
      ...medOmråde,
      legs: [{ fromId: 's', toId: '31', bends: [{ x: 10, y: 10 }], merking: 'ingen' }],
    })
    expect(kvalitetskontroll(medKnekk).some((f) => f.kategori === 'forbudt-område')).toBe(false)

    // Forbudt grense som krysses uten kryssingspunkt -> feil; med kryssingspunkt på (10, 0) -> ok
    const medGrense = grunnEvent({
      symboler: [
        {
          id: 'gr1',
          art: 'forbudt-grense',
          punkter: [
            { x: 10, y: -10 },
            { x: 10, y: 10 },
          ],
        },
      ],
    })
    expect(kvalitetskontroll(medGrense).some((f) => f.kategori === 'forbudt-område')).toBe(true)

    const medKryssing = grunnEvent({
      symboler: [
        ...medGrense.symboler!,
        { id: 'kr1', art: 'kryssingspunkt', punkter: [{ x: 10, y: 0 }] },
      ],
    })
    expect(kvalitetskontroll(medKryssing).some((f) => f.kategori === 'forbudt-område')).toBe(false)
    expect(base.courses.length).toBe(1)
  })

  describe('postkode under 31', () => {
    it('advarer om en kode under 31 i bruk, men ikke om koder med bokstaver', () => {
      const e = grunnEvent()
      const controls = e.controls.map((c) =>
        c.id === '31' ? { ...c, code: '30' } : c.id === '32' ? { ...c, code: 'A1' } : c,
      )
      const funn = kvalitetskontroll(grunnEvent({ controls })).filter((f) => f.kategori === 'lav-kode')
      expect(funn.map((f) => f.postId)).toEqual(['31'])
      expect(funn[0]!.alvor).toBe('advarsel')
    })
  })

  describe('jevnlange strekk', () => {
    // Poster langs en sikksakk, alle strekk like lange (200 m).
    const sikksakk = (lengder: number[]) => {
      const controls: EventData['controls'] = [{ id: 's', kind: 'start', x: 0, y: 0, descriptions: [] }]
      let x = 0
      lengder.forEach((l, i) => {
        x += l / 10
        controls.push({
          id: `p${i}`,
          kind: 'normal',
          code: String(31 + i),
          x,
          y: i % 2 === 0 ? 0 : 0.01,
          descriptions: [{ box: 'D', ref: '1.1' }],
        })
      })
      controls.push({ id: 'm', kind: 'finish', x: x + 1, y: 0, descriptions: [] })
      return grunnEvent({
        controls,
        courses: [{ id: 'c1', name: 'H21', controlIds: controls.map((c) => c.id), lengthM: 0 }],
      })
    }
    const jevn = (e: EventData) =>
      kvalitetskontroll(e, { minVinkelDeg: 0 }).filter((f) => f.kategori === 'jevnlange-strekk')

    it('melder fra når strekkene er nesten like lange', () => {
      const [f, ...resten] = jevn(sikksakk([200, 210, 190, 200, 205, 195, 200]))
      expect(resten).toEqual([])
      expect(f!.alvor).toBe('info')
      expect(f!.detalj).toContain('7 strekk')
    })

    it('er fornøyd med variasjon i lengdene', () => {
      expect(jevn(sikksakk([100, 600, 150, 900, 120, 300, 200]))).toEqual([])
    })

    it('sier ingenting om en kort løype', () => {
      expect(jevn(sikksakk([200, 200, 200]))).toEqual([])
    })
  })

  describe('meldepost på gaflet post', () => {
    const gaflet = () => {
      const ppen = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1"><title>Stafett</title><map kind="OCAD" scale="10000">k.ocd</map></event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="20" y="0" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="3" kind="normal"><code>32</code><location x="40" y="15" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="4" kind="normal"><code>33</code><location x="40" y="-15" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="5" kind="normal"><code>34</code><location x="60" y="0" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="6" kind="finish"><location x="80" y="0" /></control>
  <course id="1" kind="normal" order="1"><name>Stafett</name><first course-control="1" /></course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="5"><next course-control="4" /></course-control>
  <course-control id="4" control="6" />
</course-scribe-event>`
      let u = startUtkast(parsePpen(ppen))
      u = lagGafling(u, '1', 1, 'gafling', 2)
      u = settInnIVariant(u, '1', 'A', 'pp:3', 1)
      u = settInnIVariant(u, '1', 'B', 'pp:4', 1)
      return u.event
    }
    const melde = (meldeposter: string[]) =>
      kvalitetskontroll(gaflet(), { meldeposter: new Set(meldeposter) }).filter(
        (f) => f.kategori === 'meldepost-gaflet',
      )

    it('advarer når meldeposten bare er i en av greinene', () => {
      const [f, ...resten] = melde(['pp:3'])
      expect(resten).toEqual([])
      expect(f!.tittel).toContain('Meldepost 32')
    })

    it('er fornøyd med en meldepost alle løper innom', () => {
      expect(melde(['pp:2', 'pp:5'])).toEqual([])
    })

    it('sier ingenting uten meldeposter', () => {
      expect(kvalitetskontroll(gaflet()).some((f) => f.kategori === 'meldepost-gaflet')).toBe(false)
    })
  })

  it('fanger poster utenfor utsnittet', () => {
    const event = grunnEvent({
      utskrift: { område: { minX: -5, minY: -5, maxX: 35, maxY: 45 } },
    })
    const funn = kvalitetskontroll(event)
    expect(
      funn.some((f) => f.kategori === 'utenfor-utsnitt' && f.postId === '32'),
    ).toBe(true)
  })
})

describe('belastning, løypeoversikt og postmatrise', () => {
  it('finner motgående strekk og fordeler deltakere også ved gafling', () => {
    const ppen = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1"><title>Stafett</title><map kind="OCAD" scale="10000">k.ocd</map></event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="20" y="0" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="3" kind="normal"><code>32</code><location x="40" y="15" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="4" kind="normal"><code>33</code><location x="40" y="-15" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="5" kind="normal"><code>34</code><location x="60" y="0" /><description box="D" iof-2004-ref="1.1" /></control>
  <control id="6" kind="finish"><location x="80" y="0" /></control>
  <course id="1" kind="normal" order="1"><name>Stafett</name><first course-control="1" /></course>
  <course id="2" kind="normal" order="2"><name>Motsatt</name><first course-control="10" /></course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="5"><next course-control="4" /></course-control>
  <course-control id="4" control="6" />
  <course-control id="10" control="1"><next course-control="11" /></course-control>
  <course-control id="11" control="5"><next course-control="12" /></course-control>
  <course-control id="12" control="2"><next course-control="13" /></course-control>
  <course-control id="13" control="6" />
</course-scribe-event>`

    let u = startUtkast(parsePpen(ppen))
    // Gafle Stafett på post 31 (indeks 1): grein A -> 32, grein B -> 33
    u = lagGafling(u, '1', 1, 'gafling', 2)
    u = settInnIVariant(u, '1', 'A', 'pp:3', 1)
    u = settInnIVariant(u, '1', 'B', 'pp:4', 1)

    // Legg også et motgående strekk i «Motsatt»: 34 -> 32 og i Stafett har vi 32 -> 34!
    // Og i Motsatt er 34 -> 31, mens i Stafett har vi 31 -> 32 -> 34. La oss sjekke belastningen med deltakere.
    const bel = belastningsrapport(u.event, { '1': 40, '2': 20 })
    const p31 = bel.poster.find((p) => p.kode === '31')!
    const p32 = bel.poster.find((p) => p.kode === '32')!
    const p33 = bel.poster.find((p) => p.kode === '33')!
    expect(p31.antallLøyper).toBe(2)
    expect(p31.deltakere).toBe(60)
    // Halvparten av Stafett-løperne (20) får 32, halvparten (20) får 33
    expect(p32.deltakere).toBe(20)
    expect(p33.deltakere).toBe(20)

    const ov = løypeoversikt(u.event)
    expect(ov.totaltLøyper).toBe(2)
    expect(ov.rader[0]!.varianter).toBe(2)
    expect(ov.rader[0]!.poster).toBe(3)
    expect(ov.unikePosterIBruk).toBe(4)

    const mat = postmatrise(u.event)
    expect(mat.løyper.map((l) => l.navn)).toEqual(['Stafett', 'Motsatt'])
    const rad32 = mat.rader.find((r) => r.kode === '32')!
    expect(rad32.celler).toEqual(['2', ''])
  })

  it('oppdager motgående strekk A→B og B→A mellom to løyper', () => {
    const base = grunnEvent()
    const event = grunnEvent({
      courses: [
        ...base.courses,
        { id: 'c2', name: 'D21', controlIds: ['s', '32', '31', 'm'], lengthM: 700 },
      ],
    })
    const bel = belastningsrapport(event)
    expect(bel.motgåendePar).toHaveLength(1)
    expect(bel.motgåendePar[0]!.fraKode).toBe('31')
    expect(bel.motgåendePar[0]!.tilKode).toBe('32')
    expect(kvalitetskontroll(event).some((f) => f.kategori === 'motgående-strekk')).toBe(true)
  })
})

describe('rapportEksport (CSV og PDF)', () => {
  it('produserer gyldig norsk CSV og PDF-bytes for alle fire rapportene', () => {
    const event = grunnEvent()
    const funn = kvalitetskontroll(event)
    const ov = løypeoversikt(event)
    const bel = belastningsrapport(event, { c1: 30 })
    const mat = postmatrise(event)

    expect(kvalitetskontrollCsv(funn)).toContain('Alvor;Kategori;Funn;Detalj')
    expect(løypeoversiktCsv(ov)).toContain('H21;H21, H19-20;3;883')
    expect(postbelastningCsv(bel)).toContain('31;')
    expect(strekkbelastningCsv(bel)).toContain('31;32;')
    expect(postmatriseCsv(mat)).toContain('Kode;Beskrivelse;Antall;H21')

    const pdfHeader = (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 8))
    expect(pdfHeader(kvalitetskontrollPdf('Test', funn))).toMatch(/^%PDF-1\./)
    expect(pdfHeader(løypeoversiktPdf('Test', ov))).toMatch(/^%PDF-1\./)
    expect(pdfHeader(postbelastningPdf('Test', bel))).toMatch(/^%PDF-1\./)
    expect(pdfHeader(strekkbelastningPdf('Test', bel))).toMatch(/^%PDF-1\./)
    expect(pdfHeader(postmatrisePdf('Test', mat))).toMatch(/^%PDF-1\./)
  })
})
