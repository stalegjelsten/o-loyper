import { kvalitetskontroll } from './rapporter'
import { describe, expect, it } from 'vitest'
import {
  medArrangementsnavn,
  flyttObjektILaget,
  byttUtPost,
  dupliserLøype,
  endreUtseende,
  flyttLøype,
  ledigLøypenavn,
  endreLøype,
  endreObjekt,
  endreTekstlinje,
  erEndret,
  bueRundtPost,
  fjernBueRundtPost,
  fjernKnekk,
  fjernTekstlinje,
  flyttKnekk,
  leggTilKnekk,
  leggTilObjekt,
  leggTilTekstlinje,
  nærmesteStrekk,
  objekterFor,
  objektVed,
  omnummererPoster,
  slettObjekt,
  flyttObjekter,
  slettObjekter,
  dupliserObjekter,
  limInnObjekter,
  låsRetning,
  låsKvadrat,
  leggTilSymbol,
  endreSymbol,
  slettSymbol,
  symbolVed,
  symbolerFor,
  vekslRingklipp,
  vekslStrekklipp,
  velgLøype,
  leggTilStrekklipp,
  leggTilRingklipp,
  flyttRingklippEnde,
  flyttStrekklippEnde,
  punktLangs,
  fjernFraLøype,
  flyttILøype,
  flyttTilPlass,
  flyttPost,
  innsettingsplass,
  leggTilPost,
  merknader,
  nesteKode,
  nyLøype,
  nyLøypeFraPlan,
  oppsummer,
  postVed,
  settBeskrivelse,
  settKlasser,
  settInnILøype,
  settKode,
  settLøypeMålestokk,
  settUtskrift,
  flyttArket,
  slettLøype,
  slettPost,
  slettUbruktePoster,
  ubruktePoster,
  startUtkast,
  type Løypeutkast,
  settNummerplass,
} from './loypelegging'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { strekkbiter } from './legs'
import { ringbuer } from './postsymbol'
import { beskrivelsesark } from './beskrivelsesark'
import { byggUtkastPpen } from './utkast'
import type { EventData } from './types'
import { kurvefelt, kurveIKartet } from './kurvemaske'
import { hvittUtenfor, nøkkelhull } from './layoutverktoy'

/** En fil slik Purple Pen skriver den, med ting appen ikke tolker. */
const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="10000">Kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="10" kind="start">
    <location x="100" y="200" />
  </control>
  <control id="11" kind="normal">
    <code>31</code>
    <location x="200" y="200" />
    <description box="D" iof-2004-ref="2.4" />
    <gaps scale="7500">11000111111111111111111111100011</gaps>
  </control>
  <control id="12" kind="normal">
    <code>32</code>
    <location x="200" y="300" />
    <description box="D" iof-2004-ref="5.2" />
  </control>
  <control id="13" kind="finish">
    <location x="100" y="300" />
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
    <number-location x="3.5" y="-2" />
  </course-control>
  <course-control id="22" control="12">
    <next course-control="23" />
  </course-control>
  <course-control id="23" control="13" />
  <leg id="1" start-control="11" end-control="12">
    <bends>
      <location x="230" y="250" />
    </bends>
  </leg>
  <special-object id="1" kind="first-aid">
    <location x="150" y="250" />
    <courses>
      <course course="1" />
    </courses>
  </special-object>
</course-scribe-event>
`

const start = (): Løypeutkast => startUtkast(parsePpen(FIL))
const koder = (e: EventData, løypeId: string) => {
  const perId = new Map(e.controls.map((c) => [c.id, c]))
  return e.courses
    .find((l) => l.id === løypeId)!
    .controlIds.map((id) => perId.get(id)!.code ?? perId.get(id)!.kind)
}

describe('poster', () => {
  it('gir en ny post neste ledige kode og en id som ikke er brukt', () => {
    const { utkast, id } = leggTilPost(start(), 'normal', { x: 300, y: 300 })
    const ny = utkast.event.controls.find((c) => c.id === id)!
    expect(id).toBe('pp:14')
    expect(ny.code).toBe('33')
  })

  it('gjenbruker ikke id-en til en post som er slettet', () => {
    // Feltarbeidet henger på id-en, og skal ikke hoppe over på en ny post.
    const første = leggTilPost(start(), 'normal', { x: 1, y: 1 })
    const uten = slettPost(første.utkast, første.id)
    expect(leggTilPost(uten, 'normal', { x: 2, y: 2 }).id).toBe('pp:15')
  })

  it('velger koden fra postregisteret når det finnes', () => {
    const register = {
      system: 'emitag' as const,
      units: [
        { code: '31', avvik: null, opptatt: null },
        { code: '45', avvik: null, opptatt: null },
        { code: '46', avvik: 'svakt batteri', opptatt: null },
      ],
    }
    expect(nesteKode(parsePpen(FIL), register)).toBe('45')
  })

  it('filtrerer kodeforslag og omnummerering på valgt utstyrspakke og posttype', () => {
    const register = {
      system: 'ekt' as const,
      pakker: [
        { id: 'k1', navn: 'Kasse 1' },
        { id: 'k2', navn: 'Kasse 2' },
      ],
      units: [
        { code: '31', avvik: null, opptatt: null, pakker: ['k1'], typer: ['Hengende emit'] },
        { code: '32', avvik: null, opptatt: null, pakker: ['k1'], typer: ['Hengende emit'] },
        { code: '61', avvik: null, opptatt: null, pakker: ['k2'], typer: ['Postenhet på bukk'], satAv: true },
        { code: '62', avvik: null, opptatt: null, pakker: ['k2'], typer: ['Postenhet på bukk'], satAv: true },
      ],
    }
    expect(nesteKode(parsePpen(FIL), register, { pakkeId: 'k2' })).toBe('61')
    expect(nesteKode(parsePpen(FIL), register, { type: 'Postenhet på bukk' })).toBe('61')
    expect(nesteKode(parsePpen(FIL), register, { bareSatAv: true })).toBe('61')
    // Omnummerer med valgt pakke bruker kodene fra den pakken først.
    const om = omnummererPoster(start(), {
      startKode: 31,
      rekkefølge: 'løyper',
      register,
      brukRegister: true,
      registerFilter: { pakkeId: 'k2' },
    })
    const vanlige = om.event.controls.filter((c) => c.kind === 'normal').map((c) => c.code)
    expect(vanlige).toEqual(['61', '62'])
  })

  it('start har ingen kode, og mål får målangivelsen', () => {
    const s = leggTilPost(start(), 'start', { x: 0, y: 0 })
    const m = leggTilPost(s.utkast, 'finish', { x: 5, y: 5 })
    const perId = new Map(m.utkast.event.controls.map((c) => [c.id, c]))
    expect(perId.get(s.id)!.code).toBeUndefined()
    expect(perId.get(m.id)!.descriptions).toEqual([{ box: 'all', ref: '16.3' }])
  })

  it('sletter posten fra løypene og tar strekkene med', () => {
    const u = slettPost(start(), 'pp:11')
    expect(koder(u.event, '1')).toEqual(['start', '32', 'finish'])
    expect(u.event.legs).toEqual([])
  })

  it('regner løypelengden om når en post flyttes', () => {
    const før = start().event.courses[0]!.lengthM
    const u = flyttPost(start(), 'pp:12', { x: 200, y: 400 })
    expect(u.event.courses[0]!.lengthM).toBeGreaterThan(før)
  })

  it('finner posten under fingeren, men ikke en som står lenger unna', () => {
    const { controls } = parsePpen(FIL)
    expect(postVed(controls, { x: 201, y: 201 }, 3)?.code).toBe('31')
    expect(postVed(controls, { x: 210, y: 210 }, 3)).toBeUndefined()
  })
})

describe('løyper', () => {
  it('gir en ny løype starten og målet når det bare finnes ett av hvert', () => {
    const { utkast, id } = nyLøype(start(), 'B')
    expect(id).toBe('2')
    expect(koder(utkast.event, '2')).toEqual(['start', 'finish'])
  })

  it('setter en post foran målet når ingen plass er gitt', () => {
    const b = nyLøype(start(), 'B')
    const u = settInnILøype(b.utkast, b.id, 'pp:12')
    expect(koder(u.event, b.id)).toEqual(['start', '32', 'finish'])
  })

  it('lar aldri en post havne foran starten eller bak målet', () => {
    const u = settInnILøype(settInnILøype(start(), '1', 'pp:11', 0), '1', 'pp:11', 99)
    expect(koder(u.event, '1')).toEqual(['start', '31', '32', '31', 'finish'])
  })

  it('setter ikke en post inn ved siden av seg selv', () => {
    const u = settInnILøype(start(), '1', 'pp:11', 2)
    expect(koder(u.event, '1')).toEqual(['start', '31', '32', 'finish'])
  })

  it('bytter ut starten framfor å legge til en til', () => {
    const s = leggTilPost(start(), 'start', { x: 50, y: 50 })
    const u = settInnILøype(s.utkast, '1', s.id)
    expect(u.event.courses[0]!.controlIds[0]).toBe(s.id)
    expect(u.event.courses[0]!.controlIds).toHaveLength(4)
  })

  it('flytter en post ett steg, men ikke forbi start og mål', () => {
    const u = flyttILøype(start(), '1', 1, 1)
    expect(koder(u.event, '1')).toEqual(['start', '32', '31', 'finish'])
    expect(flyttILøype(u, '1', 2, 1)).toBe(u)
    expect(flyttILøype(u, '1', 1, -1)).toBe(u)
  })

  it('tar en post ut av løypa uten å slette den', () => {
    const u = fjernFraLøype(start(), '1', 1)
    expect(koder(u.event, '1')).toEqual(['start', '32', 'finish'])
    expect(u.event.controls).toHaveLength(4)
  })

  it('rydder knekk på strekkene og det løypa hadde på posten, når den tas ut', () => {
    const s0 = start()
    const løype = { ...s0.event.courses[0]!, nummerplass: { 'pp:11': { x: 3, y: -2 } }, ringklipp: { 'pp:11': [{ fra: 10, til: 40 }] } }
    const før: Løypeutkast = { ...s0, event: { ...s0.event, courses: [løype] } }
    expect(før.event.legs).toHaveLength(1)
    const u = fjernFraLøype(før, '1', 1)
    expect(u.event.legs ?? []).toEqual([])
    expect(u.event.courses[0]!.nummerplass).toBeUndefined()
    expect(u.event.courses[0]!.ringklipp).toBeUndefined()
    // Postens egne ringklipp gjelder alle løyper og står igjen.
    const egne = før.event.controls.find((c) => c.id === 'pp:11')!.ringklipp
    expect(egne?.length).toBeGreaterThan(0)
    expect(u.event.controls.find((c) => c.id === 'pp:11')!.ringklipp).toEqual(egne)
  })

  it('beholder et felles strekk som en annen løype fortsatt har', () => {
    const før = start()
    const andre = { ...før.event.courses[0]!, id: '2', name: 'B' }
    const u0: Løypeutkast = { ...før, event: { ...før.event, courses: [...før.event.courses, andre] } }
    const u = fjernFraLøype(u0, '1', 1)
    expect(u.event.legs).toHaveLength(1)
  })

  it('tar bort et strekk som hører til bare løypa posten tas ut av', () => {
    const før = start()
    const andre = { ...før.event.courses[0]!, id: '2', name: 'B' }
    const legs = før.event.legs!.map((s) => ({ ...s, courseId: '1' }))
    const u0: Løypeutkast = {
      ...før,
      event: { ...før.event, legs, courses: [...før.event.courses, andre] },
    }
    expect(fjernFraLøype(u0, '1', 2).event.legs ?? []).toEqual([])
    expect(fjernFraLøype(u0, '2', 2).event.legs).toHaveLength(1)
  })

  it('legger en ny post sist, foran målet, uansett hvor det trykkes', () => {
    const ny = leggTilPost(start(), 'normal', { x: 150, y: 198 })
    const løype = ny.utkast.event.courses[0]!
    const u = settInnILøype(ny.utkast, '1', ny.id, innsettingsplass(løype))
    expect(koder(u.event, '1')).toEqual(['start', '31', '32', ny.utkast.event.controls.find((c) => c.id === ny.id)!.code, 'finish'])
  })

  it('fortsetter løypa fra den valgte posten', () => {
    // Post 31 (plass 1) er valgt: den nye blir post 2, og 32 rykker ned.
    const ny = leggTilPost(start(), 'normal', { x: 150, y: 302 })
    const u = settInnILøype(ny.utkast, '1', ny.id, innsettingsplass(ny.utkast.event.courses[0]!, 1))
    expect(u.event.courses[0]!.controlIds[2]).toBe(ny.id)
    expect(koder(u.event, '1').at(-2)).toBe('32')
  })

  it('bygger en løype uten mål forfra', () => {
    const u = fjernFraLøype(start(), '1', 3)
    expect(innsettingsplass(u.event.courses[0]!)).toBe(3)
  })

  it('sletter påtrykket som bare sto i løypa som slettes', () => {
    const u = slettLøype(start(), '1')
    expect(u.event.courses).toEqual([])
    expect(u.event.symboler).toEqual([])
    expect(u.event.controls).toHaveLength(4)
  })
})

describe('duplisering og navn', () => {
  it('kopierer postene, stigningen, utsnittet og de flyttede numrene, men ikke klassene', () => {
    let u = endreLøype(start(), '1', { undertittel: 'H 21', climbM: 80 })
    u = settUtskrift(u, '1', { målestokk: 7500 })
    const ny = dupliserLøype(u, '1')!
    const [a, kopi] = ny.utkast.event.courses
    expect(ny.id).toBe('2')
    expect(ny.utkast.sisteLøype).toBe(2)
    expect(kopi).toMatchObject({
      id: '2',
      name: 'A kopi',
      controlIds: a!.controlIds,
      lengthM: a!.lengthM,
      climbM: 80,
      utskrift: { målestokk: 7500 },
      nummerplass: a!.nummerplass,
    })
    expect(kopi!.undertittel).toBeUndefined()
    // Kopien er sin egen: det som endres i den, endres ikke i originalen.
    expect(kopi!.controlIds).not.toBe(a!.controlIds)
    expect(kopi!.nummerplass).not.toBe(a!.nummerplass)
    const etter = fjernFraLøype(ny.utkast, '2', 1)
    expect(koder(etter.event, '1')).toEqual(['start', '31', '32', 'finish'])
    expect(koder(etter.event, '2')).toEqual(['start', '32', 'finish'])
  })

  it('lar påtrykket som sto i originalen, stå i kopien også', () => {
    const ny = dupliserLøype(start(), '1')!
    expect(ny.utkast.event.symboler![0]!.løyper).toEqual(['1', '2'])
    expect(symbolerFor(ny.utkast.event, '2')).toHaveLength(1)
  })

  it('finner et navn som er ledig, og gjenbruker ikke id-en til en slettet løype', () => {
    const første = dupliserLøype(start(), '1')!
    const andre = dupliserLøype(første.utkast, '1')!
    expect(andre.utkast.event.courses.map((l) => l.name)).toEqual(['A', 'A kopi 2', 'A kopi'])
    const tredje = dupliserLøype(slettLøype(andre.utkast, '3'), '1', 'B')!
    expect(tredje.id).toBe('4')
    expect(tredje.utkast.event.courses.map((l) => l.name)).toEqual(['A', 'B', 'A kopi'])
    expect(dupliserLøype(start(), 'finnes-ikke')).toBeNull()
  })

  it('ser om et navn er tatt, uten å telle løypa selv', () => {
    const e = dupliserLøype(start(), '1', 'B')!.utkast.event
    expect(ledigLøypenavn(e, 'C')).toBe('C')
    expect(ledigLøypenavn(e, 'b')).toBe('b 2')
    expect(ledigLøypenavn(e, 'B', '2')).toBe('B')
  })

  it('melder fra om to løyper med samme navn', () => {
    const u = endreLøype(dupliserLøype(start(), '1')!.utkast, '2', { name: 'a' })
    expect(merknader(u.event)).toContain('2 løyper heter A.')
  })

  it('skriver kopien inn i fila som en egen løype', () => {
    const ny = dupliserLøype(endreLøype(start(), '1', { climbM: 60 }), '1', 'B')!
    const u = fjernFraLøype(ny.utkast, ny.id, 2)
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(koder(event, '1')).toEqual(['start', '31', '32', 'finish'])
    expect(koder(event, '2')).toEqual(['start', '31', 'finish'])
    const b = event.courses.find((l) => l.id === '2')!
    expect(b).toMatchObject({ name: 'B', climbM: 60, nummerplass: { 'pp:11': { x: 3.5, y: -2 } } })
    expect(symbolerFor(event, '2')).toHaveLength(1)
    // Originalens ledd står urørt; kopien har fått sine egne.
    expect(text).toContain('<first course-control="20" />')
    expect(text).toMatch(/<course id="2" kind="normal" order="2">/)
  })

  it('regner et nytt navn som en endret løype i oppsummeringen', () => {
    const basis = parsePpen(FIL)
    const u = endreLøype(start(), '1', { name: 'Lang' })
    expect(erEndret(basis, u.event)).toBe(true)
    expect(oppsummer(basis, u.event)).toBe('Løypelegging i appen: 1 løype endret')
  })
})

describe('rekkefølgen på løypene', () => {
  const tre = () => {
    const b = nyLøype(start(), 'B')
    return nyLøype(b.utkast, 'C').utkast
  }
  const navn = (e: EventData) => e.courses.map((l) => l.name)

  it('leser order fra fila', () => {
    expect(parsePpen(FIL).courses[0]!.orden).toBe(1)
    const snudd = FIL.replace('order="1"', 'order="2"').replace(
      '<course-control id="20"',
      '<course id="2" kind="normal" order="1">\n    <name>B</name>\n  </course>\n  <course-control id="20"',
    )
    expect(navn(parsePpen(snudd))).toEqual(['B', 'A'])
  })

  it('flytter en løype opp og ned, men ikke ut av lista', () => {
    const u = flyttLøype(tre(), '3', -1)
    expect(navn(u.event)).toEqual(['A', 'C', 'B'])
    expect(u.event.courses.map((l) => l.orden)).toEqual([1, 2, 3])
    expect(navn(flyttLøype(u, '1', 1).event)).toEqual(['C', 'A', 'B'])
    expect(flyttLøype(u, '1', -1)).toBe(u)
    expect(flyttLøype(u, '2', 1)).toBe(u)
    expect(flyttLøype(u, 'finnes-ikke', 1)).toBe(u)
  })

  it('setter kopien rett etter originalen, også i fila', () => {
    const u = dupliserLøype(tre(), '1', 'A2')!.utkast
    expect(navn(u.event)).toEqual(['A', 'A2', 'B', 'C'])
    const { event } = skrivLøyperPpen(FIL, u.event)
    expect(navn(event)).toEqual(['A', 'A2', 'B', 'C'])
    expect(event.courses.map((l) => l.orden)).toEqual([1, 2, 3, 4])
  })

  it('skriver den nye rekkefølgen som order, og leser den tilbake', () => {
    const første = skrivLøyperPpen(FIL, tre().event)
    expect(navn(første.event)).toEqual(['A', 'B', 'C'])
    const u = flyttLøype(startUtkast(første.event), '1', 1)
    const { text, event } = skrivLøyperPpen(første.text, u.event)
    expect(navn(event)).toEqual(['B', 'A', 'C'])
    expect(text).toContain('<course id="1" kind="normal" order="2">')
    expect(text).toContain('<course id="2" kind="normal" order="1">')
    expect(text).toContain('<course id="3" kind="normal" order="3">')
    expect(erEndret(første.event, u.event)).toBe(true)
    expect(oppsummer(første.event, u.event)).toBe(
      'Løypelegging i appen: rekkefølgen på løypene endret',
    )
  })

  it('regner ikke en ny eller slettet løype som en endret rekkefølge', () => {
    const basis = parsePpen(FIL)
    expect(oppsummer(basis, tre().event)).toBe('Løypelegging i appen: 2 nye løyper')
  })
})

describe('merknader', () => {
  it('sier ingenting om en løype som er i orden', () => {
    expect(merknader(parsePpen(FIL))).toEqual([])
  })

  it('melder duplikatkoder, løyper uten mål og poster ingen bruker', () => {
    let u = settKode(start(), 'pp:12', '31')
    u = fjernFraLøype(u, '1', 3)
    u = leggTilPost(u, 'normal', { x: 9, y: 9 }).utkast
    const m = merknader(u.event).join(' ')
    expect(m).toContain('Koden 31 står på 2 poster')
    expect(m).toContain('A mangler mål')
    expect(m).toContain('står ikke i noen løype')
  })
})

describe('utkastet skrevet inn i Purple Pen-fila', () => {
  it('skriver postnumre som er flyttet for hånd, og tar bort dem som er satt tilbake', () => {
    let u = settNummerplass(start(), '1', 'pp:12', { x: -4.25, y: 1.5 })
    u = settNummerplass(u, '1', 'pp:11', null)
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('<number-location x="-4.25" y="1.5" />')
    expect(text).not.toContain('<number-location x="3.5" y="-2" />')
    expect(event.courses[0]!.nummerplass).toEqual({ 'pp:12': { x: -4.25, y: 1.5 } })
  })

  it('regner et flyttet postnummer som en endring, så det kan lagres alene', () => {
    const basis = start().event
    const u = settNummerplass(start(), '1', 'pp:12', { x: -4.25, y: 1.5 })
    expect(erEndret(basis, u.event)).toBe(true)
    expect(oppsummer(basis, u.event)).toBe('Løypelegging i appen: 1 løype endret')
    // Satt tilbake der det sto, er ingenting endret.
    const plass = basis.courses[0]!.nummerplass?.['pp:12'] ?? null
    expect(erEndret(basis, settNummerplass(u, '1', 'pp:12', plass).event)).toBe(false)
  })


  it('lar en uendret fil stå som den var', () => {
    expect(skrivLøyperPpen(FIL, parsePpen(FIL)).text).toBe(FIL)
  })

  it('skriver navnet på arrangementet som tittel i fila', () => {
    const basis = parsePpen(FIL)
    const medNavn = medArrangementsnavn(basis, '  Nytt navn  ')
    expect(medNavn.title).toBe('Nytt navn')
    // Tittelen alene er ingen endring i løypene.
    expect(erEndret(basis, medNavn)).toBe(false)
    const { text, event } = skrivLøyperPpen(FIL, medNavn)
    expect(text).toContain('<title>Nytt navn</title>')
    expect(text).not.toContain('Testløp')
    expect(event.title).toBe('Nytt navn')
    // Et tomt navn lar tittelen stå.
    expect(medArrangementsnavn(basis, ' ')).toBe(basis)
    expect(medArrangementsnavn(basis, 'Testløp')).toBe(basis)
  })

  it('skriver et eget utsnitt for løypa og for alle poster, og kan ta dem bort igjen', () => {
    const løypa = {
      område: { minX: 10.5, minY: -20, maxX: 233.25, maxY: 137.5 },
      ark: { bredde: 297, høyde: 210 },
      målestokk: 7500,
    }
    const alle = {
      område: { minX: 0, minY: 0, maxX: 210, maxY: 297 },
      ark: { bredde: 210, høyde: 297 },
      målestokk: 10000,
    }
    let u = settUtskrift(start(), '1', løypa)
    u = settUtskrift(u, null, alle)
    expect(erEndret(start().event, u.event)).toBe(true)
    expect(oppsummer(start().event, u.event)).toContain('utsnitt til utskrift endret')

    const { text, event } = skrivLøyperPpen(FIL, u.event)
    const lest = event.courses.find((l) => l.id === '1')!.utskrift!
    expect(lest.område).toEqual(løypa.område)
    expect(lest.målestokk).toBe(7500)
    expect(lest.ark!.bredde).toBeCloseTo(297, 0)
    expect(lest.ark!.høyde).toBeCloseTo(210, 0)
    expect(event.utskrift!.område).toEqual(alle.område)
    expect(event.utskrift!.ark!.høyde).toBeCloseTo(297, 0)
    expect(text).toContain('page-landscape="true"')

    // Uten utsnitt igjen er print-area borte, og Purple Pen regner ut sitt eget.
    const tilbake = settUtskrift(settUtskrift({ ...u, event }, '1', undefined), null, undefined)
    const igjen = skrivLøyperPpen(text, tilbake.event)
    expect(igjen.event.courses.find((l) => l.id === '1')!.utskrift?.område).toBeUndefined()
    expect(igjen.event.utskrift?.område).toBeUndefined()
  })

  it('skriver layouten som er flyttet på arket, og tar den bort igjen', () => {
    const løypa = {
      område: { minX: 10.5, minY: -20, maxX: 233.25, maxY: 137.5 },
      ark: { bredde: 297, høyde: 210 },
      målestokk: 7500,
      layoutFlytt: { x: -4.5, y: 2 },
    }
    const u = settUtskrift(start(), '1', løypa)
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('layout-offset-x="-4.5"')
    expect(event.courses.find((l) => l.id === '1')!.utskrift!.layoutFlytt).toEqual({ x: -4.5, y: 2 })

    const { layoutFlytt: _f, ...uten } = løypa
    const igjen = skrivLøyperPpen(text, settUtskrift({ ...u, event }, '1', uten).event)
    expect(igjen.text).not.toContain('layout-offset')
    expect(igjen.event.courses.find((l) => l.id === '1')!.utskrift!.layoutFlytt).toBeUndefined()
  })

  it('skriver nye poster, en ny løype og en endret rekkefølge', () => {
    let u = start()
    const ny = leggTilPost(u, 'normal', { x: 300.5, y: 310.25 })
    u = settBeskrivelse(ny.utkast, ny.id, [{ box: 'D', ref: '1.3' }])
    u = settInnILøype(u, '1', ny.id, 2)
    const b = nyLøype(u, 'B')
    u = settInnILøype(b.utkast, b.id, 'pp:12')
    u = endreLøype(u, b.id, { undertittel: 'D 13-14', climbM: 45 })
    u = flyttPost(u, 'pp:11', { x: 210, y: 205 })

    const { text, event, merknader: m } = skrivLøyperPpen(FIL, u.event)
    expect(m).toEqual([])
    expect(koder(event, '1')).toEqual(['start', '31', '33', '32', 'finish'])
    expect(koder(event, '2')).toEqual(['start', '32', 'finish'])
    const løypeB = event.courses.find((l) => l.id === '2')!
    expect(løypeB).toMatchObject({ name: 'B', undertittel: 'D 13-14', climbM: 45 })
    expect(event.controls.find((c) => c.id === ny.id)).toMatchObject({
      code: '33',
      x: 300.5,
      y: 310.25,
      descriptions: [{ box: 'D', ref: '1.3' }],
    })

    // Det appen ikke tolker, står urørt: hullene i ringen, plasseringen av
    // postnummeret på leddet som beholdt plassen sin, og knekken i strekket.
    expect(text).toContain('<gaps scale="7500">11000111111111111111111111100011</gaps>')
    expect(text).toContain('<number-location x="3.5" y="-2" />')
    expect(text).toContain('<location x="230" y="250" />')
    // Og fila er fortsatt ryddig: nye elementer står på egne linjer.
    expect(text).toMatch(/\n  <control id="14" kind="normal">\n    <code>33<\/code>\n    <location x="300.5" y="310.25" \/>\n    <description box="D" iof-2004-ref="1.3" \/>\n  <\/control>\n/)
    expect(text).toMatch(/\n  <course id="2" kind="normal" order="2">\n    <name>B<\/name>\n    <secondary-title>D 13-14<\/secondary-title>\n/)
    expect(text).toContain('climb="45"')
  })

  it('fjerner slettede poster og løyper, med leddene og strekkene deres', () => {
    let u = slettPost(start(), 'pp:11')
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(koder(event, '1')).toEqual(['start', '32', 'finish'])
    expect(text).not.toContain('<leg')
    expect(text).not.toContain('course-control id="21"')

    u = slettLøype(start(), '1')
    const uten = skrivLøyperPpen(FIL, u.event)
    expect(uten.event.courses).toEqual([])
    expect(uten.text).not.toContain('<course-control')
    expect(uten.text).not.toContain('special-object')
    expect(uten.event.controls).toHaveLength(4)
  })

  it('bygger løyper i et tomt utkast fra klasseplanen', () => {
    const tom = byggUtkastPpen('Sommercup', {
      courses: [{ name: 'Løype 1', classes: ['H 17', 'D 17'] }],
    })
    let u = startUtkast(parsePpen(tom))
    const s = leggTilPost(u, 'start', { x: 10, y: 10 })
    const p = leggTilPost(s.utkast, 'normal', { x: 20, y: 10 })
    const m = leggTilPost(p.utkast, 'finish', { x: 30, y: 10 })
    u = m.utkast
    for (const id of [s.id, p.id, m.id]) u = settInnILøype(u, '1', id)
    u = { ...u, event: { ...u.event, mapScale: 15000, printScale: 15000 } }

    const { event, text } = skrivLøyperPpen(tom, u.event)
    expect(koder(event, '1')).toEqual(['start', '31', 'finish'])
    expect(event.courses[0]!.undertittel).toBe('H 17, D 17')
    expect(event.mapScale).toBe(15000)
    expect(event.printScale).toBe(15000)
    // 20 mm i 1:15 000 er 300 m.
    expect(event.courses[0]!.lengthM).toBe(300)
    expect(text).toContain('<first course-control="1" />')
  })

  it('nekter å endre rekkefølgen i en løype med gafling', () => {
    const gaflet = FIL.replace(
      '<course-control id="21" control="11">',
      '<course-control id="21" control="11" variation="fork" variation-end="23">',
    )
    const u = fjernFraLøype(startUtkast(parsePpen(gaflet)), '1', 2)
    expect(() => skrivLøyperPpen(gaflet, u.event)).toThrow(/gafling/)
  })
})

describe('sammenlikning med løypa utkastet startet fra', () => {
  it('ser at ingenting er endret, og hva som er det', () => {
    const basis = parsePpen(FIL)
    expect(erEndret(basis, start().event)).toBe(false)
    const u = leggTilPost(flyttPost(start(), 'pp:11', { x: 1, y: 1 }), 'normal', {
      x: 2,
      y: 2,
    }).utkast
    expect(erEndret(basis, u.event)).toBe(true)
    expect(oppsummer(basis, u.event)).toBe(
      'Løypelegging i appen: 1 ny post, 1 post flyttet',
    )
  })
})

describe('knekk og klipp', () => {
  it('legger en knekk på strekket som går nærmest, i riktig rekkefølge', () => {
    const e = parsePpen(FIL)
    // Strekket 31 → 32 har alt en knekk i (230, 250).
    const treff = nærmesteStrekk(e, e.courses[0]!, { x: 226, y: 280 })!
    expect([treff.fraId, treff.tilId]).toEqual(['pp:11', 'pp:12'])
    const u = leggTilKnekk(start(), 'pp:11', 'pp:12', { x: 226, y: 280 })
    expect(u.event.legs![0]!.bends).toEqual([
      { x: 230, y: 250 },
      { x: 226, y: 280 },
    ])
    const flyttet = flyttKnekk(u, 'pp:11', 'pp:12', 1, { x: 240, y: 280 })
    expect(flyttet.event.legs![0]!.bends[1]).toEqual({ x: 240, y: 280 })
  })

  it('tar bort strekket når siste knekk er fjernet', () => {
    expect(fjernKnekk(start(), 'pp:11', 'pp:12', 0).event.legs).toEqual([])
  })

  it('klipper et strekk, og tar klippet bort med et trykk til', () => {
    const u = vekslStrekklipp(start(), 'pp:10', 'pp:11', 50, 6)
    const leg = u.event.legs!.find((l) => l.fromId === 'pp:10')!
    expect(leg.klipp).toEqual([{ fra: 47, lengde: 6 }])
    expect(vekslStrekklipp(u, 'pp:10', 'pp:11', 49, 6).event.legs).toHaveLength(1)
  })

  it('tegner strekket i to biter rundt klippet', () => {
    const biter = strekkbiter({ x: 0, y: 0 }, { x: 100, y: 0 }, 3, 3, {
      fromId: 'a',
      toId: 'b',
      bends: [],
      merking: 'ingen',
      klipp: [{ fra: 47, lengde: 6 }],
    })
    expect(biter.map((b) => b.punkter.map((p) => p.x))).toEqual([
      [3, 47],
      [53, 97],
    ])
  })

  it('klipper postringen, og tegner buene som står igjen', () => {
    const u = vekslRingklipp(start(), 'pp:12', 90)
    expect(u.event.controls[2]!.ringklipp).toEqual([{ fra: 70, til: 110 }])
    expect(ringbuer([{ fra: 70, til: 110 }])).toEqual([[110, 430]])
    expect(vekslRingklipp(u, 'pp:12', 100).event.controls[2]!.ringklipp).toBeUndefined()
  })

  it('klipper strekket over det som er dratt, og slår sammen klipp som overlapper', () => {
    let u = leggTilStrekklipp(start(), 'pp:10', 'pp:11', 60, 50)
    const leg = () => u.event.legs!.find((l) => l.fromId === 'pp:10')!
    expect(leg().klipp).toEqual([{ fra: 50, lengde: 10 }])
    u = leggTilStrekklipp(u, 'pp:10', 'pp:11', 20, 25)
    u = leggTilStrekklipp(u, 'pp:10', 'pp:11', 55, 70)
    expect(leg().klipp).toEqual([
      { fra: 20, lengde: 5 },
      { fra: 50, lengde: 20 },
    ])
  })

  it('klipper ringen den veien draget gikk, også over 0°', () => {
    // Mot klokka fra 80° til 120°.
    expect(
      leggTilRingklipp(start(), 'pp:12', 80, 40).event.controls[2]!.ringklipp,
    ).toEqual([{ fra: 80, til: 120 }])
    // Med klokka fra 10° til -20°: buen går over 0°.
    const u = leggTilRingklipp(start(), 'pp:12', 10, -30)
    expect(u.event.controls[2]!.ringklipp).toEqual([{ fra: 340, til: 370 }])
    // Et nytt klipp som griper inn i det, slås sammen med det.
    expect(
      leggTilRingklipp(u, 'pp:12', 0, 30).event.controls[2]!.ringklipp,
    ).toEqual([{ fra: 340, til: 390 }])
  })

  it('drar i ankrene i endene av et ringklipp, også forbi 0°', () => {
    let u = leggTilRingklipp(start(), 'pp:12', 10, 40)
    const klipp = () => u.event.controls[2]!.ringklipp
    // Starten dras med klokka forbi 0°, til -20° = 340°.
    u = flyttRingklippEnde(u, 'pp:12', 0, 'fra', 340)
    expect(klipp()).toEqual([{ fra: 340, til: 410 }])
    u = flyttRingklippEnde(u, 'pp:12', 0, 'til', 30)
    expect(klipp()).toEqual([{ fra: 340, til: 390 }])
    // Slutten kan ikke dras forbi starten.
    u = flyttRingklippEnde(u, 'pp:12', 0, 'til', 300)
    expect(klipp()![0]!.til - klipp()![0]!.fra).toBe(2)
  })

  it('drar i ankrene i endene av et strekklipp', () => {
    let u = leggTilStrekklipp(start(), 'pp:10', 'pp:11', 50, 60)
    const klipp = () => u.event.legs!.find((l) => l.fromId === 'pp:10')!.klipp
    u = flyttStrekklippEnde(u, 'pp:10', 'pp:11', 0, 'fra', 40)
    expect(klipp()).toEqual([{ fra: 40, lengde: 20 }])
    u = flyttStrekklippEnde(u, 'pp:10', 'pp:11', 0, 'til', 45)
    expect(klipp()).toEqual([{ fra: 40, lengde: 5 }])
    expect(punktLangs([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 15)).toEqual({ x: 10, y: 5 })
  })

  it('skriver knekk og klipp inn i fila, og leser dem tilbake', () => {
    let u = leggTilKnekk(start(), 'pp:12', 'pp:13', { x: 150, y: 320 })
    u = vekslStrekklipp(u, 'pp:10', 'pp:11', 50, 6)
    // Post 31 har alt to klipp, lagret for 1:7500. Ett til, og alle skrives om.
    u = vekslRingklipp(u, 'pp:11', 90)
    u = vekslRingklipp(u, 'pp:12', 90)
    const { text, event } = skrivLøyperPpen(FIL, u.event)

    expect(event.legs).toHaveLength(3)
    expect(event.controls[1]!.ringklipp).toHaveLength(3)
    expect(event.controls[2]!.ringklipp).toEqual([{ fra: 70, til: 110 }])
    // Begge formene Purple Pen skriver: bitene for eldre utgaver, buene for nye.
    expect(text).toContain('<circle-gaps scale="10000">70:110</circle-gaps>')
    expect(text).toMatch(/<gaps scale="10000">[01]{32}<\/gaps>/)
    expect(text).toContain('<gap start="47" length="6" />')
    // Hullene posten hadde for en annen målestokk, er erstattet av de nye.
    expect(text).not.toContain('scale="7500"')
    expect(parsePpen(text).legs).toEqual(event.legs)
  })

  it('klipper ringen bare i én løype, og skriver det i leddet', () => {
    const løypeId = start().event.courses[0]!.id
    let u = vekslRingklipp(start(), 'pp:12', 90, 40, løypeId)
    // Posten selv er urørt: klippet gjelder bare løypa.
    expect(u.event.controls[2]!.ringklipp).toBeUndefined()
    expect(u.event.courses[0]!.ringklipp).toEqual({ 'pp:12': [{ fra: 70, til: 110 }] })
    u = leggTilRingklipp(u, 'pp:12', 100, 30, løypeId)
    expect(u.event.courses[0]!.ringklipp!['pp:12']).toEqual([{ fra: 70, til: 130 }])
    u = flyttRingklippEnde(u, 'pp:12', 0, 'til', 120, løypeId)
    expect(u.event.courses[0]!.ringklipp!['pp:12']).toEqual([{ fra: 70, til: 120 }])

    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('<circle-gaps>70:120</circle-gaps>')
    expect(event.courses[0]!.ringklipp).toEqual({ 'pp:12': [{ fra: 70, til: 120 }] })
    expect(event.controls[2]!.ringklipp).toBeUndefined()

    // Tar det bort igjen, og leddet blir uten.
    const borte = vekslRingklipp(u, 'pp:12', 90, 40, løypeId)
    expect(borte.event.courses[0]!.ringklipp).toBeUndefined()
  })

  it('leser klipp i ringen fra eldre filer, der de er 32 biter', () => {
    const e = parsePpen(FIL)
    // 11000111…100011: tre biter på bunnen og tre nær toppen er klipt bort.
    expect(e.controls[1]!.ringklipp).toEqual([
      { fra: 22.5, til: 56.25 },
      { fra: 303.75, til: 337.5 },
    ])
  })
})

describe('layout på kartet', () => {
  const medTekst = () =>
    leggTilObjekt(start(), {
      art: 'tekst',
      punkter: [
        { x: 10, y: 400 },
        { x: 60, y: 390 },
      ],
      tekst: 'Sommercup <1>',
      farge: 'black',
      skrift: { navn: 'Arial', fet: true, kursiv: false, høyde: 4 },
    })

  it('tar vare på hvit bunn under tekst gjennom løypefila', () => {
    const u = leggTilObjekt(start(), {
      art: 'tekst',
      punkter: [
        { x: 10, y: 400 },
        { x: 60, y: 390 },
      ],
      tekst: '$(MapInfo)',
      farge: 'black',
      skrift: { navn: 'Arial', fet: false, kursiv: false, høyde: 2 },
      hvitBunn: true,
    }).utkast
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('<appearance color="black" white-background="true" />')
    expect(event.objekter!.find((o) => o.tekst === '$(MapInfo)')!.hvitBunn).toBe(true)
  })

  it('tar vare på målestokken layouten er lagt ut for, og tar den bort igjen', () => {
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'ramme',
      punkter: [
        { x: 0, y: 0 },
        { x: 50, y: 30 },
      ],
      målestokk: 7500,
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain(`<special-object id="${id}" kind="rectangle" layout-scale="7500">`)
    expect(event.objekter!.find((o) => o.id === id)!.målestokk).toBe(7500)
    const uten = endreObjekt(u, id, (o) => {
      const ny = { ...o }
      delete ny.målestokk
      return ny
    })
    expect(skrivLøyperPpen(text, uten.event).text).not.toContain('layout-scale')
  })

  it('tar vare på at et hvitt felt slipper nordlinjene gjennom', () => {
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'whiteout',
      punkter: [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 30 },
      ],
      nordlinjer: true,
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('layout-north-lines="true"')
    expect(event.objekter!.find((o) => o.id === id)!.nordlinjer).toBe(true)
    const uten = endreObjekt(u, id, (o) => ({ ...o, nordlinjer: undefined }))
    expect(skrivLøyperPpen(text, uten.event).text).not.toContain('layout-north-lines')
  })

  it('tar vare på at et hvitt felt utenfor et område er en kartform', () => {
    const ring = [
      { x: 10, y: 10 },
      { x: 40, y: 10 },
      { x: 25, y: 40 },
    ]
    const ytre = { minX: -50, minY: -50, maxX: 100, maxY: 100 }
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'whiteout',
      punkter: hvittUtenfor(ring, ytre),
      kartform: true,
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('layout-map-shape="true"')
    const lest = event.objekter!.find((o) => o.id === id)!
    expect(lest.kartform).toBe(true)
    expect(nøkkelhull(lest.punkter)!.indre).toHaveLength(3)
    const uten = endreObjekt(u, id, (o) => ({ ...o, kartform: undefined }))
    expect(skrivLøyperPpen(text, uten.event).text).not.toContain('layout-map-shape')
  })

  it('tar vare på godkjenningsmerket med trykkfargen', () => {
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'bilde',
      punkter: [{ x: 0, y: 20 }, { x: 12, y: 4 }],
      tekst: 'Godkjent av Heimby o-krets',
      bilde: { format: 'svg', data: 'PHN2Zy8+' },
      godkjenningsmerke: 'Heimby o-krets',
      farge: '1,0,0,0',
    })
    const { event } = skrivLøyperPpen(FIL, u.event)
    expect(event.objekter!.find((o) => o.id === id)).toMatchObject({
      godkjenningsmerke: 'Heimby o-krets',
      farge: '1,0,0,0',
      bilde: { data: 'PHN2Zy8+' },
    })
  })

  it('tar vare på kurven i en maske', () => {
    const maske = kurvefelt(
      [{ x: 10, y: 10, myk: true }, { x: 40, y: 10, hx: 5, hy: 8 }, { x: 25, y: 40 }],
      () => ({ minX: -50, minY: -50, maxX: 100, maxY: 100 }),
    )
    const { utkast: u, id } = leggTilObjekt(start(), { art: 'whiteout', ...maske })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    const lest = event.objekter!.find((o) => o.id === id)!
    const kurve = kurveIKartet(lest)!
    expect(kurve[0]!.myk).toBe(true)
    expect(kurve[1]!.x).toBeCloseTo(40, 3)
    expect(kurve[1]!.hy).toBeCloseTo(8, 3)
    const uten = endreObjekt(u, id, (o) => ({ ...o, kurve: undefined }))
    expect(skrivLøyperPpen(text, uten.event).text).not.toContain('layout-map-curve')
  })

  it('lagrer en fylt flate som en linje som dekker den, og krympet tekst med plassen i boksen', () => {
    const punkter = [{ x: 4, y: 18 }, { x: 14, y: 18 }, { x: 10, y: 0 }, { x: 0, y: 0 }]
    const flate = leggTilObjekt(start(), { art: 'flate', punkter, farge: '0,0.8,0.65,0.23', toppfelt: [0, 3] })
    const tekst = leggTilObjekt(flate.utkast, {
      art: 'tekst',
      punkter: [{ x: 0, y: 10 }, { x: 40, y: 0 }],
      tekst: '$(EventTitle)',
      skrift: { navn: 'Noto Sans SemiCondensed', fet: true, kursiv: false, høyde: 5 },
      krymp: true,
      juster: 'slutt',
    })
    const { text, event } = skrivLøyperPpen(FIL, tekst.utkast.event)
    expect(text).toMatch(/<special-object [^>]*kind="line"[^>]*layout-fill="/)
    const lest = event.objekter!.find((o) => o.id === flate.id)!
    expect(lest).toMatchObject({ art: 'flate', punkter, farge: '0,0.8,0.65,0.23', toppfelt: [0, 3] })
    expect(lest.linje).toBeUndefined()
    expect(event.objekter!.find((o) => o.id === tekst.id)).toMatchObject({ krymp: true, juster: 'slutt', tekst: '$(EventTitle)' })
  })

  it('lagrer en korridor som en linje med breddene, så Purple Pen kan åpne fila', () => {
    const punkter = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 30 },
    ]
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'korridor',
      punkter,
      bredder: [6, 3.5, 8],
      nordlinjer: true,
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toMatch(/<special-object [^>]*kind="line"[^>]*layout-corridor-widths="6;3.5;8"/)
    const lest = event.objekter!.find((o) => o.id === id)!
    expect(lest).toMatchObject({ art: 'korridor', punkter, bredder: [6, 3.5, 8], nordlinjer: true })
    // Linja i fila er bare til for Purple Pen: korridoren har ingen kantlinje.
    expect(lest.linje).toBeUndefined()
    expect(lest.farge).toBeUndefined()

    const medKant = endreObjekt(u, id, { linje: { slag: 'single', bredde: 0.18 }, farge: 'black' })
    const igjen = skrivLøyperPpen(text, medKant.event)
    expect(igjen.text).toContain('layout-corridor-edge="true"')
    expect(igjen.event.objekter!.find((o) => o.id === id)).toMatchObject({
      art: 'korridor',
      farge: 'black',
      linje: { slag: 'single', bredde: 0.18 },
    })
    // Rette stykker og «uten streker mellom postene» følger med.
    const valg = endreObjekt(u, id, { kantet: true, utenStrekk: true })
    const medValg = skrivLøyperPpen(text, valg.event)
    expect(medValg.event.objekter!.find((o) => o.id === id)).toMatchObject({ kantet: true, utenStrekk: true })
    const utenValg = skrivLøyperPpen(medValg.text, u.event)
    expect(utenValg.text).not.toContain('layout-corridor-straight')
    expect(utenValg.text).not.toContain('layout-corridor-no-legs')
    // Et strøk med skrapepenselen er merket som det.
    const pensel = skrivLøyperPpen(text, endreObjekt(u, id, { pensel: true }).event)
    expect(pensel.text).toContain('layout-corridor-brush="true"')
    expect(pensel.event.objekter!.find((o) => o.id === id)).toMatchObject({ art: 'korridor', pensel: true })
    expect(skrivLøyperPpen(pensel.text, u.event).text).not.toContain('layout-corridor-brush')
    // Bare hvitt langs korridoren, når den er på deler av løypa.
    const belte = skrivLøyperPpen(text, endreObjekt(u, id, { belte: 6 }).event)
    expect(belte.text).toContain('layout-corridor-belt="6"')
    expect(belte.event.objekter!.find((o) => o.id === id)).toMatchObject({ art: 'korridor', belte: 6 })
    expect(skrivLøyperPpen(belte.text, u.event).text).not.toContain('layout-corridor-belt')
    // En vanlig linje blir ikke en korridor.
    const linje = leggTilObjekt(start(), { art: 'linje', punkter, linje: { slag: 'single', bredde: 0.35 } })
    const somLinje = skrivLøyperPpen(FIL, linje.utkast.event)
    expect(somLinje.text).not.toContain('layout-corridor')
    expect(somLinje.event.objekter!.find((o) => o.id === linje.id)!.art).toBe('linje')
  })

  it('lagrer tekst langs linje som en tekst i boksen, med linja i et attributt', () => {
    const punkter = [
      { x: 0, y: 0 },
      { x: 40, y: 10 },
      { x: 80, y: 0 },
    ]
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'linjetekst',
      punkter,
      tekst: 'Langs bekken',
      farge: 'black',
      skrift: { navn: 'Arial', fet: true, kursiv: false, høyde: 3 },
      juster: 'midt',
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toMatch(/<special-object [^>]*kind="text"[^>]*layout-text-path="0,0;40,10;80,0"/)
    expect(text).toContain('layout-text-align="midt"')
    expect(text).toContain('<text>Langs bekken</text>')
    const lest = event.objekter!.find((o) => o.id === id)!
    expect(lest).toMatchObject({
      art: 'linjetekst',
      punkter,
      tekst: 'Langs bekken',
      farge: 'black',
      juster: 'midt',
      skrift: { fet: true, høyde: 3 },
    })
    const kantet = skrivLøyperPpen(text, endreObjekt(u, id, { kantet: true, juster: undefined }).event)
    expect(kantet.text).toContain('layout-text-path-straight="true"')
    expect(kantet.text).not.toContain('layout-text-align')
    expect(kantet.event.objekter!.find((o) => o.id === id)).toMatchObject({ art: 'linjetekst', kantet: true })
  })

  it('lagrer et innfelt kart som en ramme, så Purple Pen kan åpne fila', () => {
    const punkter = [{ x: 0, y: 40 }, { x: 60, y: 0 }]
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'ramme',
      punkter,
      farge: 'purple',
      linje: { slag: 'single', bredde: 0.5, hjørne: 3 },
      innfelt: { midt: { x: -12.5, y: 0 }, målestokk: 5000 },
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toMatch(/<special-object [^>]*kind="rectangle"[^>]*layout-inset-scale="5000"/)
    const lest = event.objekter!.find((o) => o.id === id)!
    expect(lest).toMatchObject({ art: 'ramme', punkter, linje: { bredde: 0.5, hjørne: 3 } })
    expect(lest.innfelt).toEqual({ midt: { x: -12.5, y: 0 }, målestokk: 5000 })
    const valg = { midt: { x: 1, y: 2 }, målestokk: 2500, allePoster: true as const, utenMålestokk: true as const }
    const medValg = skrivLøyperPpen(text, endreObjekt(u, id, { innfelt: valg }).event)
    expect(medValg.event.objekter!.find((o) => o.id === id)!.innfelt).toEqual(valg)
    // Eget kartinnhold: et tomt utvalg er et vanlig kart, ikke det samme som kartet rundt.
    for (const filter of [{ skjul: ['vann', 'stier'] as const }, { skjul: [] as const }, { skjul: [] as const, gråtoner: true }]) {
      const eget = { midt: { x: 1, y: 2 }, målestokk: 2500, filter: { ...filter, skjul: [...filter.skjul] } }
      const medInnhold = skrivLøyperPpen(text, endreObjekt(u, id, { innfelt: eget }).event)
      expect(medInnhold.event.objekter!.find((o) => o.id === id)!.innfelt).toEqual(eget)
      expect(skrivLøyperPpen(medInnhold.text, u.event).text).not.toContain('layout-inset-filter')
    }
    // Formen på ramma: Purple Pen ser boksen rundt den.
    const kurve = [{ x: 1, y: 0.5, hx: 0, hy: 0.25 }, { x: 0.5, y: 1, myk: true }, { x: 0, y: 0 }]
    const formet = skrivLøyperPpen(text, endreObjekt(u, id, { kurve, kartform: true }).event)
    expect(formet.event.objekter!.find((o) => o.id === id)).toMatchObject({ art: 'ramme', punkter, kurve, kartform: true })
    expect(skrivLøyperPpen(formet.text, u.event).text).not.toContain('layout-map-')
    // Tas kartet bort, står en vanlig ramme igjen.
    const uten = skrivLøyperPpen(medValg.text, endreObjekt(u, id, { innfelt: undefined }).event)
    expect(uten.text).not.toContain('layout-inset')
    expect(uten.event.objekter!.find((o) => o.id === id)!.innfelt).toBeUndefined()
  })

  it('lagrer et område med eget kartinnhold som en lukket, hvit linje', () => {
    const punkter = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 30 },
    ]
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'filterområde',
      punkter,
      filter: { skjul: ['stier', 'vegetasjon'] },
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toMatch(/<special-object [^>]*kind="line"[^>]*layout-map-filter="vegetasjon,stier"/)
    // Hvit hårstrek, så Purple Pen ikke tegner noe som synes.
    expect(text).toContain('color="0,0,0,0"')
    const lest = event.objekter!.find((o) => o.id === id)!
    // Omrisset er lukket i fila, men ikke i appen.
    expect(lest).toMatchObject({ art: 'filterområde', punkter, filter: { skjul: ['vegetasjon', 'stier'] } })
    expect(lest.linje).toBeUndefined()
    expect(lest.farge).toBeUndefined()
    // Et normalt kart inni er et tomt utvalg, ikke en vanlig linje.
    const normalt = skrivLøyperPpen(text, endreObjekt(u, id, { filter: { skjul: [] } }).event)
    expect(normalt.text).toContain('layout-map-filter=""')
    expect(normalt.event.objekter!.find((o) => o.id === id)).toMatchObject({ art: 'filterområde', filter: { skjul: [] } })
  })

  it('tar vare på midten av arket layouten er lagt ut på', () => {
    const { utkast: u, id } = leggTilObjekt(start(), {
      art: 'ramme',
      punkter: [
        { x: 0, y: 0 },
        { x: 50, y: 30 },
      ],
      arkmidt: { x: 12.5, y: -3 },
    })
    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(text).toContain('layout-sheet-center-x="12.5" layout-sheet-center-y="-3"')
    expect(event.objekter!.find((o) => o.id === id)!.arkmidt).toEqual({ x: 12.5, y: -3 })
    const uten = endreObjekt(u, id, (o) => {
      const ny = { ...o }
      delete ny.arkmidt
      return ny
    })
    expect(skrivLøyperPpen(text, uten.event).text).not.toContain('layout-sheet-center')
  })

  it('gir objektet en id som ikke kolliderer med påtrykket i fila', () => {
    // Førstehjelpssymbolet i fila har id 1.
    expect(medTekst().id).toBe('2')
  })

  it('skriver tekst, hvitt felt, ramme og postbeskrivelse slik Purple Pen gjør', () => {
    let u = medTekst().utkast
    u = leggTilObjekt(u, {
      art: 'whiteout',
      punkter: [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
      ],
      løyper: ['1'],
    }).utkast
    u = leggTilObjekt(u, {
      art: 'ramme',
      punkter: [
        { x: 0, y: 0 },
        { x: 50, y: 30 },
      ],
      farge: 'black',
      linje: { slag: 'dashed', bredde: 0.5, strek: 2, mellomrom: 0.5, hjørne: 0 },
    }).utkast
    u = leggTilObjekt(u, {
      art: 'beskrivelse',
      punkter: [
        { x: 300, y: 300 },
        { x: 306, y: 300 },
      ],
    }).utkast

    const { text, event } = skrivLøyperPpen(FIL, u.event)
    expect(event.objekter).toEqual(u.event.objekter)
    expect(text).toContain('<text>Sommercup &lt;1&gt;</text>')
    expect(text).toContain('<font name="Arial" bold="true" italic="false" height="4" />')
    expect(text).not.toContain('white-background')
    expect(text).toContain('<special-object id="3" kind="white-out">')
    expect(text).toContain(
      '<appearance line-kind="dashed" color="black" line-width="0.5" gap-size="0.5" dash-size="2" corner-radius="0" />',
    )
    expect(text).toContain('<courses all="true" />')
    // Påtrykket som sto i fila fra før, er urørt.
    expect(text).toContain('<special-object id="1" kind="first-aid">')
  })

  it('endrer og sletter et objekt i fila', () => {
    const med = medTekst()
    const første = skrivLøyperPpen(FIL, med.utkast.event)
    let u = startUtkast(første.event)
    u = endreObjekt(u, med.id, { tekst: 'Ny tekst' })
    const andre = skrivLøyperPpen(første.text, u.event)
    expect(andre.text).toContain('<text>Ny tekst</text>')
    expect(andre.text).not.toContain('Sommercup')

    const tredje = skrivLøyperPpen(andre.text, slettObjekt(u, med.id).event)
    expect(tredje.event.objekter).toEqual([])
    expect(tredje.text).not.toContain('kind="text"')
  })

  it('flytter et objekt fram i laget og skriver rekkefølgen inn i fila', () => {
    let u = startUtkast(parsePpen(FIL))
    const ny = (tekst: string) => {
      const r = leggTilObjekt(u, {
        art: 'tekst',
        punkter: [
          { x: 0, y: 0 },
          { x: 20, y: 5 },
        ],
        tekst,
        farge: 'black',
      })
      u = r.utkast
      return r.id
    }
    const a = ny('A')
    const b = ny('B')
    const første = skrivLøyperPpen(FIL, u.event)
    u = startUtkast(første.event)
    const alle = u.event.objekter!.map((o) => o.id)
    u = flyttObjektILaget(u, alle, a, 'fram')
    expect(u.event.objekter!.map((o) => o.tekst)).toEqual(['B', 'A'])
    // Øverst i laget kommer ikke lenger.
    expect(flyttObjektILaget(u, alle, a, 'fram')).toBe(u)

    const andre = skrivLøyperPpen(første.text, u.event)
    expect(andre.text.indexOf(`id="${b}"`)).toBeLessThan(andre.text.indexOf(`id="${a}"`))
    expect(andre.event.objekter!.map((o) => o.tekst)).toEqual(['B', 'A'])
  })

  it('deler tekst over flere linjer i ett objekt per linje, venstrejustert', () => {
    const med = medTekst()
    const u = endreObjekt(med.utkast, med.id, { tekst: 'Linje 1\nLinje 2\n\nLinje 4' })
    const { text, event, merknader } = skrivLøyperPpen(FIL, u.event)
    expect(merknader).toEqual([])
    expect(text).not.toMatch(/<text>[^<]*\n/)
    const tekster = event.objekter!.filter((o) => o.art === 'tekst')
    expect(tekster.map((o) => [o.id, o.tekst])).toEqual([
      ['2', 'Linje 1'],
      ['3', 'Linje 2'],
      ['4', 'Linje 4'],
    ])
    // Samme venstrekant og skrift; linjene stables nedover fra toppen.
    const avstand = (4 / 0.72) * 1.2
    for (const [i, o] of [[0, tekster[0]!], [1, tekster[1]!], [3, tekster[2]!]] as const) {
      expect(o.punkter[0]!.x).toBe(10)
      expect(o.punkter[1]!.x).toBe(60)
      expect(o.punkter[0]!.y).toBeCloseTo(400 - i * avstand)
      expect(o.punkter[1]!.y).toBeCloseTo(400 - (i + 1) * avstand)
      expect(o.skrift).toEqual({ navn: 'Arial', fet: true, kursiv: false, høyde: 4 })
    }
  })

  it('deler også tekst med radskift som står urørt i fila', () => {
    // Slik eldre utgaver av appen skrev det.
    const første = skrivLøyperPpen(FIL, medTekst().utkast.event)
    const gammel = første.text.replace('Sommercup &lt;1&gt;', 'Linje 1\nLinje 2')
    // En annen endring i fila; teksten røres ikke.
    const u = endreLøype(startUtkast(parsePpen(gammel)), '1', { climbM: 80 })
    const { text, merknader } = skrivLøyperPpen(gammel, u.event)
    expect(merknader).toEqual([])
    expect(text).toContain('<text>Linje 1</text>')
    expect(text).toContain('<text>Linje 2</text>')
    expect(text).not.toContain('Linje 1\n')
  })

  it('viser objektet bare i løypene det hører til', () => {
    const u = leggTilObjekt(medTekst().utkast, {
      art: 'linje',
      punkter: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      løyper: ['9'],
    }).utkast
    expect(objekterFor(u.event, '1').map((o) => o.art)).toEqual(['tekst'])
    expect(objekterFor(u.event, '9')).toHaveLength(2)
    // «Alle poster» viser ikke layouten til hver enkelt løype.
    expect(objekterFor(u.event, null).map((o) => o.art)).toEqual(['tekst'])
  })

  it('finner linja under et trykk, og flata man trykker inni', () => {
    const objekter = [
      { id: '1', art: 'whiteout' as const, punkter: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] },
      { id: '2', art: 'linje' as const, punkter: [{ x: 20, y: 0 }, { x: 40, y: 0 }] },
    ]
    expect(objektVed(objekter, { x: 5, y: 5 }, 1)?.id).toBe('1')
    expect(objektVed(objekter, { x: 30, y: 0.5 }, 1)?.id).toBe('2')
    expect(objektVed(objekter, { x: 30, y: 5 }, 1)).toBeUndefined()
  })

  it('tegner postbeskrivelsen med én rad per post under hodet', () => {
    const e = parsePpen(FIL)
    const ark = beskrivelsesark(e, e.courses[0]!)
    // To rader hode, så start, to poster og mål.
    expect(ark.rader).toBe(6)
    expect(ark.svg).toContain('>31<')
    expect(beskrivelsesark(e, null).rader).toBe(4)
  })
})

describe('forbudte områder', () => {
  const ring = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
    { x: 0, y: 10 },
  ]
  const medOmråde = () =>
    leggTilSymbol(start(), { art: 'forbudt-område', punkter: ring, løyper: ['1'] })

  it('deler nummerrekke med layoutobjektene og påtrykket i fila', () => {
    const { utkast, id } = medOmråde()
    expect(id).toBe('2')
    expect(leggTilObjekt(utkast, { art: 'tekst', punkter: [{ x: 0, y: 0 }] }).id).toBe('3')
  })

  it('er en endring i utkastet', () => {
    const u = start()
    expect(erEndret(u.event, medOmråde().utkast.event)).toBe(true)
  })

  it('skrives inn i fila som out-of-bounds, og kan endres og slettes', () => {
    const { utkast, id } = medOmråde()
    const første = skrivLøyperPpen(FIL, utkast.event)
    expect(første.text).toContain(`<special-object id="${id}" kind="out-of-bounds">`)
    expect(første.text).toContain('<course course="1" />')
    expect(første.event.symboler?.find((s) => s.id === id)).toEqual({
      id,
      art: 'forbudt-område',
      punkter: ring,
      løyper: ['1'],
    })
    // Førstehjelpen som sto i fila fra før, er urørt.
    expect(første.text).toContain('<special-object id="1" kind="first-aid">')

    let u = startUtkast(første.event)
    u = endreSymbol(u, id, (s) => ({ ...s, art: 'farlig-område', løyper: undefined }))
    const andre = skrivLøyperPpen(første.text, u.event)
    expect(andre.text).toContain(`<special-object id="${id}" kind="dangerous-area">`)
    expect(andre.text).not.toContain('out-of-bounds')
    expect(andre.text).toContain('<courses all="true" />')

    const tredje = skrivLøyperPpen(andre.text, slettSymbol(u, id).event)
    expect(tredje.text).not.toContain('dangerous-area')
    expect(tredje.text).toContain('kind="first-aid"')
  })

  it('finner området man trykker inni, men ikke utenfor eller i et hull', () => {
    const symboler = [
      {
        id: '5',
        art: 'forbudt-område' as const,
        punkter: ring,
        hull: [[{ x: 2, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 4 }, { x: 2, y: 4 }]],
      },
    ]
    expect(symbolVed(symboler, { x: 10, y: 5 }, 1)?.id).toBe('5')
    expect(symbolVed(symboler, { x: 3, y: 3 }, 1)).toBeUndefined()
    expect(symbolVed(symboler, { x: 30, y: 5 }, 1)).toBeUndefined()
    // Uten id kan det ikke skrives tilbake, og velges ikke.
    expect(symbolVed([{ art: 'forbudt-område', punkter: ring }], { x: 10, y: 5 }, 1)).toBeUndefined()
  })

  it('vises bare i løypene det hører til', () => {
    const { utkast } = medOmråde()
    expect(symbolerFor(utkast.event, '1').map((s) => s.art)).toContain('forbudt-område')
    expect(symbolerFor(utkast.event, '9').map((s) => s.art)).not.toContain('forbudt-område')
  })
})

describe('velgLøype', () => {
  const alle = ['a', 'b', 'c']
  it('slår av én løype fra «alle»', () => {
    expect(velgLøype(undefined, alle, 'b', false)).toEqual(['a', 'c'])
  })
  it('legger til en løype i løypas rekkefølge', () => {
    expect(velgLøype(['c'], alle, 'a', true)).toEqual(['a', 'c'])
  })
  it('lar ikke den siste løypa slås av', () => {
    expect(velgLøype(['a'], alle, 'a', false)).toEqual(['a'])
  })
  it('gir en liste, ikke «alle», når alle krysses av én for én', () => {
    expect(velgLøype(['a', 'b'], alle, 'c', true)).toEqual(['a', 'b', 'c'])
  })
})

describe('opprydding, omnummerering og byttUtPost', () => {
  it('finner og sletter alle ubrukte poster uten å røre brukte', () => {
    const base = parsePpen(FIL)
    let u = startUtkast(base)
    const ubrukt = leggTilPost(u, 'normal', { x: 90, y: 90 })
    u = ubrukt.utkast
    expect(ubruktePoster(u.event).map((c) => c.id)).toEqual([ubrukt.id])

    const ryddet = slettUbruktePoster(u)
    expect(ubruktePoster(ryddet.event)).toEqual([])
    expect(ryddet.event.controls).toHaveLength(base.controls.length)
    // Ingen ny endring om det ikke er noe å rydde
    expect(slettUbruktePoster(ryddet)).toBe(ryddet)
  })

  it('omnummererer poster fra valgt startkode i løyperekkefølge og etter register', () => {
    const base = parsePpen(FIL)
    let u = startUtkast(base)
    const ekstra = leggTilPost(u, 'normal', { x: 50, y: 50 })
    u = ekstra.utkast
    const ny = omnummererPoster(u, { startKode: 101, rekkefølge: 'løyper' })
    const koder = ny.event.controls.filter((c) => c.kind === 'normal').map((c) => c.code)
    expect(koder).toEqual(['101', '102', '103'])

    const reg = {
      system: 'emitag' as const,
      units: [
        { code: '101' },
        { code: '102', avvik: 'Flatt batteri' },
        { code: '105' },
        { code: '106' },
      ],
    }
    const medReg = omnummererPoster(u, { startKode: 101, brukRegister: true, register: reg })
    expect(medReg.event.controls.filter((c) => c.kind === 'normal').map((c) => c.code)).toEqual([
      '101',
      '105',
      '106',
    ])
  })

  it('bytter ut en post med en annen i alle løyper og kan slette den gamle', () => {
    const base = parsePpen(FIL)
    let u = startUtkast(base)
    const nyPost = leggTilPost(u, 'normal', { x: 30, y: 40 })
    u = nyPost.utkast
    const gammelId = base.controls.find((c) => c.code === '31')!.id
    const byttet = byttUtPost(u, gammelId, nyPost.id, true)
    expect(byttet.event.courses[0]!.controlIds).toContain(nyPost.id)
    expect(byttet.event.courses[0]!.controlIds).not.toContain(gammelId)
    expect(byttet.event.controls.some((c) => c.id === gammelId)).toBe(false)
  })
})

describe('utseende og per-løype målestokk med .ppen-roundtrip', () => {
  it('skriver kartnorm, symbolstørrelser, blandLilla og per-løype målestokk til .ppen', () => {
    const base = parsePpen(FIL)
    let u = startUtkast(base)
    u = endreUtseende(u, {
      kartnorm: 'issprom',
      symbolstørrelse: 'kart',
      symbolforhold: { ring: 1.2, strek: 0.9, nummer: 1.1 },
      blandLilla: false,
      printScale: 7500,
    })
    u = settLøypeMålestokk(u, '1', 5000)

    expect(erEndret(base, u.event)).toBe(true)
    expect(oppsummer(base, u.event)).toContain('utseende')

    const skrevet = skrivLøyperPpen(FIL, u.event)
    expect(skrevet.text).toContain('map="Spr2019"')
    expect(skrevet.text).toContain('scale-sizes="RelativeToMap"')
    expect(skrevet.text).toContain('blend-purple="false"')
    expect(skrevet.text).toContain('control-circle-size-ratio="1.2"')
    expect(skrevet.event.kartnorm).toBe('issprom')
    expect(skrevet.event.symbolstørrelse).toBe('kart')
    expect(skrevet.event.blandLilla).toBe(false)
    expect(skrevet.event.symbolforhold).toEqual({ ring: 1.2, strek: 0.9, nummer: 1.1 })
    expect(skrevet.event.courses[0]!.utskrift?.målestokk).toBe(5000)
  })
})

describe('postbeskrivelsesmodus og egne tekstlinjer med .ppen-roundtrip', () => {
  it('lagrer description-kind og tekstlinjer i .ppen og leser dem tilbake', () => {
    const base = parsePpen(FIL)
    let u = startUtkast(base)
    const p31 = base.controls.find((c) => c.code === '31')!.id
    u = endreLøype(u, '1', { beskrivelsesmodus: 'begge' })
    u = leggTilTekstlinje(u, '1', { plass: 'topp', tekst: 'Husk kompass' })
    u = leggTilTekstlinje(u, '1', { plass: 'etter-post', postId: p31, tekst: 'Kryss broa' })
    u = endreTekstlinje(u, '1', 0, 'Husk brikke og kompass')

    expect(erEndret(base, u.event)).toBe(true)
    const skrevet = skrivLøyperPpen(FIL, u.event)
    expect(skrevet.text).toContain('description-kind="symbols-and-text"')
    expect(skrevet.text).toContain('<text-line position="top">Husk brikke og kompass</text-line>')
    expect(skrevet.text).toContain('<text-line position="after" control="11">Kryss broa</text-line>')
    expect(skrevet.event.courses[0]!.beskrivelsesmodus).toBe('begge')
    expect(skrevet.event.courses[0]!.tekstlinjer).toEqual([
      { plass: 'topp', tekst: 'Husk brikke og kompass' },
      { plass: 'etter-post', postId: p31, tekst: 'Kryss broa' },
    ])

    const uten = fjernTekstlinje(startUtkast(skrevet.event), '1', 0)
    const andre = skrivLøyperPpen(skrevet.text, uten.event)
    expect(andre.event.courses[0]!.tekstlinjer).toEqual([
      { plass: 'etter-post', postId: p31, tekst: 'Kryss broa' },
    ])
  })

  it('skriver og leser kolonner (1–3) på postbeskrivelse-objektet i .ppen', () => {
    const base = parsePpen(FIL)
    let u = startUtkast(base)
    const lagt = leggTilObjekt(u, {
      art: 'beskrivelse',
      punkter: [{ x: 10, y: 20 }, { x: 16, y: 20 }],
      kolonner: 2,
    })
    u = lagt.utkast
    const skrevet = skrivLøyperPpen(FIL, u.event)
    expect(skrevet.text).toContain('columns="2"')
    expect(skrevet.event.objekter?.find((o) => o.id === lagt.id)?.kolonner).toBe(2)

    const medTre = endreObjekt(startUtkast(skrevet.event), lagt.id, { kolonner: 3 })
    const skrevetTre = skrivLøyperPpen(skrevet.text, medTre.event)
    expect(skrevetTre.text).toContain('columns="3"')
    expect(skrevetTre.event.objekter?.find((o) => o.id === lagt.id)?.kolonner).toBe(3)
  })
})

describe('flere layoutobjekter samtidig', () => {
  const blokk = () => {
    let u = start()
    const tekst = leggTilObjekt(u, {
      art: 'tekst',
      punkter: [
        { x: 10, y: 400 },
        { x: 60, y: 390 },
      ],
      tekst: 'Sommercup',
      farge: 'black',
      skrift: { navn: 'Arial', fet: true, kursiv: false, høyde: 4 },
    })
    u = tekst.utkast
    const ramme = leggTilObjekt(u, {
      art: 'ramme',
      punkter: [
        { x: 5, y: 405 },
        { x: 80, y: 380 },
      ],
      farge: 'black',
      linje: { slag: 'single', bredde: 0.35 },
    })
    u = ramme.utkast
    const annen = leggTilObjekt(u, {
      art: 'linje',
      punkter: [
        { x: 100, y: 100 },
        { x: 120, y: 110 },
      ],
      farge: 'purple',
      linje: { slag: 'single', bredde: 0.35 },
    })
    return { u: annen.utkast, tekst: tekst.id, ramme: ramme.id, annen: annen.id }
  }
  const punkter = (u: Løypeutkast, id: string) => u.event.objekter!.find((o) => o.id === id)!.punkter

  it('flytter alle valgte like langt og lar resten stå', () => {
    const { u, tekst, ramme, annen } = blokk()
    const flyttet = flyttObjekter(u, [tekst, ramme], 7, -3)
    expect(punkter(flyttet, tekst)).toEqual([
      { x: 17, y: 397 },
      { x: 67, y: 387 },
    ])
    expect(punkter(flyttet, ramme)).toEqual([
      { x: 12, y: 402 },
      { x: 87, y: 377 },
    ])
    expect(punkter(flyttet, annen)).toBe(punkter(u, annen))
  })

  it('flytter påtrykk og layout i samme grep', () => {
    const { u, tekst } = blokk()
    const s = leggTilSymbol(u, {
      art: 'forbudt-område',
      punkter: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ],
      hull: [[{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 3 }]],
    })
    const flyttet = flyttObjekter(s.utkast, [tekst, s.id], 1, 2)
    const symbol = flyttet.event.symboler!.find((q) => q.id === s.id)!
    expect(symbol.punkter[0]).toEqual({ x: 1, y: 2 })
    expect(symbol.hull![0]![2]).toEqual({ x: 4, y: 5 })
    expect(punkter(flyttet, tekst)[0]).toEqual({ x: 11, y: 402 })
    // Førstehjelpssymbolet fra fila står i ro.
    expect(flyttet.event.symboler!.find((q) => q.id === '1')).toBe(
      s.utkast.event.symboler!.find((q) => q.id === '1'),
    )
  })

  it('gir samme utkast når ingenting flyttes', () => {
    const { u, tekst } = blokk()
    expect(flyttObjekter(u, [tekst], 0, 0)).toBe(u)
    expect(flyttObjekter(u, [], 5, 5)).toBe(u)
  })

  it('sletter alle valgte på én gang', () => {
    const { u, tekst, ramme, annen } = blokk()
    const igjen = slettObjekter(u, [tekst, ramme]).event.objekter!.map((o) => o.id)
    expect(igjen).toEqual([annen])
  })
})

describe('bueRundtPost', () => {
  // Strekket s → b går rett over post a, som løypa besøker etterpå.
  const event = (): EventData => ({
    title: 'Bue',
    mapFile: 'kart.ocd',
    mapFiles: ['kart.ocd'],
    mapScale: 10000,
    printScale: 10000,
    controls: [
      { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
      { id: 'b', kind: 'normal', code: '32', x: 40, y: 0, descriptions: [{ box: 'D', ref: '1.1' }] },
      { id: 'a', kind: 'normal', code: '31', x: 20, y: 1, descriptions: [{ box: 'D', ref: '1.1' }] },
      { id: 'm', kind: 'finish', x: 20, y: 30, descriptions: [] },
    ],
    courses: [{ id: 'c', name: 'A', controlIds: ['s', 'b', 'a', 'm'], lengthM: 890 }],
    legs: [],
  })

  it('legger knekkpunkter i en bue på siden linja ligger nærmest', () => {
    const u = bueRundtPost(startUtkast(event()), 's', 'b', { x: 20, y: 1 }, 4)
    const bends = u.event.legs![0]!.bends
    expect(bends.length).toBeGreaterThanOrEqual(3)
    for (const p of bends) {
      expect(Math.hypot(p.x - 20, p.y - 1)).toBeGreaterThanOrEqual(4 - 1e-9)
      // Linja går under posten (y = 0 < 1), så buen skal gå der.
      expect(p.y).toBeLessThan(1)
    }
    // I løperetningen, fra venstre mot høyre.
    expect(bends.map((p) => p.x)).toEqual([...bends.map((p) => p.x)].sort((x, y) => x - y))
  })

  it('fjerner advarselen i kvalitetskontrollen', () => {
    const før = kvalitetskontroll(event()).filter((f) => f.kategori === 'strekk-gjennom-post')
    expect(før).toHaveLength(1)
    const u = bueRundtPost(startUtkast(event()), 's', 'b', { x: 20, y: 1 }, 4)
    const etter = kvalitetskontroll(u.event).filter((f) => f.kategori === 'strekk-gjennom-post')
    expect(etter).toEqual([])
  })

  it('gjør ingenting når strekket går utenom', () => {
    const u = startUtkast(event())
    expect(bueRundtPost(u, 's', 'b', { x: 20, y: 10 }, 4)).toBe(u)
  })

  it('flytter klippene så de står på samme sted på kartet', () => {
    const e = event()
    e.legs = [{ fromId: 's', toId: 'b', bends: [], merking: 'ingen', klipp: [{ fra: 5, lengde: 2 }, { fra: 30, lengde: 4 }] }]
    const u = bueRundtPost(startUtkast(e), 's', 'b', { x: 20, y: 1 }, 4)
    const leg = u.event.legs![0]!
    const bane = [{ x: 0, y: 0 }, ...leg.bends, { x: 40, y: 0 }]
    const ender = leg.klipp!.flatMap((k) => [punktLangs(bane, k.fra), punktLangs(bane, k.fra + k.lengde)])
    const avrundet = ender.map((p) => [Math.round(p.x * 1000) / 1000 + 0, Math.round(p.y * 1000) / 1000 + 0])
    expect(avrundet).toEqual([[5, 0], [7, 0], [30, 0], [34, 0]])

    // Og tilbake igjen når buen tas bort.
    const tilbake = fjernBueRundtPost(u, 's', 'b', { x: 20, y: 1 }, 4).event.legs![0]!
    expect(tilbake.bends).toEqual([])
    expect(tilbake.klipp!.map((k) => [Math.round(k.fra * 1000) / 1000, Math.round(k.lengde * 1000) / 1000])).toEqual([
      [5, 2],
      [30, 4],
    ])
  })

  it('tar buen bort igjen', () => {
    const u = bueRundtPost(startUtkast(event()), 's', 'b', { x: 20, y: 1 }, 4)
    expect(fjernBueRundtPost(u, 's', 'b', { x: 20, y: 1 }, 4).event.legs).toEqual([])
  })
})

describe('klassene', () => {
  it('skrives i undertittelen, uten dubletter, og et klassefelt fra OCAD tas bort', () => {
    let u = start()
    u = { ...u, event: { ...u.event, courses: u.event.courses.map((c, i) => (i === 0 ? { ...c, klasser: ['H 40'] } : c)) } }
    u = settKlasser(u, '1', [' H 21 ', 'D 21', 'H 21', ''])
    const l = u.event.courses[0]!
    expect(l.undertittel).toBe('H 21, D 21')
    expect(l.klasser).toBeUndefined()
    expect(settKlasser(u, '1', ['H 21', 'D 21'])).toBe(u)
    expect(settKlasser(u, '1', []).event.courses[0]!.undertittel).toBeUndefined()
  })

  it('en ny løype fra planen får navnet og klassene, og et ledig navn', () => {
    const navn = start().event.courses[0]!.name
    const ny = nyLøypeFraPlan(start(), navn, ['N-åpen'])
    const l = ny.utkast.event.courses.find((c) => c.id === ny.id)!
    expect(l.name).not.toBe(navn)
    expect(l.undertittel).toBe('N-åpen')
  })
})

describe('flyttArket', () => {
  it('lagrer utsnittet og lar layouten følge arket, uten å flytte den i kartet', () => {
    const u0 = start()
    const firkant = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    const ev = {
      ...u0.event,
      objekter: [
        { id: 'r', art: 'ramme' as const, løyper: ['1'], punkter: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
        { id: 'alle', art: 'whiteout' as const, punkter: firkant },
        { id: 'merket', art: 'ramme' as const, arkmidt: { x: 1, y: 1 }, punkter: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
        { id: 'terreng', art: 'whiteout' as const, løyper: ['1'], punkter: firkant.map((p) => ({ x: p.x + 100, y: p.y })) },
        { id: 'a', art: 'ramme' as const, løyper: ['annen'], punkter: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
      ],
    }
    const område = { minX: 5, minY: 5, maxX: 15, maxY: 15 }
    const u = flyttArket({ ...u0, event: ev }, '1', null, { område, målestokk: 5000 }, { x: 0, y: 0 })
    expect(u.event.courses.find((c) => c.id === '1')?.utskrift).toEqual({ område, målestokk: 5000 })
    const o = (id: string) => u.event.objekter?.find((x) => x.id === id)
    // Ingenting flyttes i kartet; layouten merkes med arket den stod på.
    expect(o('r')?.punkter[0]).toEqual({ x: 0, y: 0 })
    expect(o('r')?.arkmidt).toEqual({ x: 0, y: 0 })
    expect(o('alle')?.arkmidt).toEqual({ x: 0, y: 0 })
    expect(o('merket')?.arkmidt).toEqual({ x: 1, y: 1 })
    // Løypas eget hvite felt i terrenget ligger på kartet, og andre løyper røres ikke.
    expect(o('terreng')?.arkmidt).toBeUndefined()
    expect(o('a')?.arkmidt).toBeUndefined()
  })
})

describe('dupliserObjekter og limInnObjekter', () => {
  it('dupliserer layoutobjekter og påtrykksymboler med nye id-er og forskyvning', () => {
    let u = start()
    const r = leggTilObjekt(u, {
      art: 'ramme',
      punkter: [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ],
      farge: 'black',
    })
    u = r.utkast
    const s = leggTilSymbol(u, {
      art: 'forbudt-område',
      punkter: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ],
    })
    u = s.utkast

    const dup = dupliserObjekter(u, [r.id, s.id], 5, -3)
    expect(dup.ider).toHaveLength(2)
    expect(dup.ider[0]).not.toBe(r.id)
    expect(dup.ider[1]).not.toBe(s.id)
    const kopiR = dup.utkast.event.objekter?.find((o) => o.id === dup.ider[0])
    expect(kopiR?.punkter).toEqual([
      { x: 15, y: 17 },
      { x: 35, y: 37 },
    ])
    const kopiS = dup.utkast.event.symboler?.find((x) => x.id === dup.ider[1])
    expect(kopiS?.punkter).toEqual([
      { x: 5, y: -3 },
      { x: 15, y: -3 },
      { x: 15, y: 7 },
    ])
  })

  it('limer inn kopierte objekter sentrert ved mål og flytter løypebinding til aktiv løype', () => {
    let u = start()
    const r = leggTilObjekt(u, {
      art: 'tekst',
      tekst: 'Hei',
      løyper: ['1'],
      punkter: [
        { x: 0, y: 0 },
        { x: 20, y: 10 },
      ],
    })
    u = r.utkast
    const original = u.event.objekter!.find((o) => o.id === r.id)!
    const limt = limInnObjekter(u, [original], [], { x: 100, y: 50 }, '2')
    expect(limt.ider).toHaveLength(1)
    const kopi = limt.utkast.event.objekter!.find((o) => o.id === limt.ider[0])!
    expect(kopi.løyper).toEqual(['2'])
    expect(kopi.punkter).toEqual([
      { x: 90, y: 45 },
      { x: 110, y: 55 },
    ])
  })
})

describe('låsRetning og låsKvadrat', () => {
  it('låser linjer til nærmeste 45°-steg med bevart lengde', () => {
    const p = låsRetning({ x: 0, y: 0 }, { x: 10, y: 1 })
    expect(p.y).toBeCloseTo(0, 5)
    expect(p.x).toBeCloseTo(Math.hypot(10, 1), 5)

    const diag = låsRetning({ x: 10, y: 10 }, { x: 20, y: 19 })
    expect(diag.x - 10).toBeCloseTo(diag.y - 10, 5)
  })

  it('låser rektangel og ellipse til 1:1 i samme kvadrant', () => {
    expect(låsKvadrat({ x: 10, y: 10 }, { x: 25, y: 14 })).toEqual({ x: 25, y: 25 })
    expect(låsKvadrat({ x: 10, y: 10 }, { x: 4, y: -2 })).toEqual({ x: -2, y: -2 })
  })
})

describe('flyttTilPlass', () => {
  it('flytter en post flere steg i én operasjon uten å røre start og mål', () => {
    const u0 = start()
    const løype = u0.event.courses[0]!
    const før = løype.controlIds
    // Start (0), post 1 (1), post 2 (2), mål (3) -> flytt 1 til 2
    const flyttet = flyttTilPlass(u0, løype.id, 1, 2)
    expect(flyttet.event.courses[0]!.controlIds).toEqual([før[0], før[2], før[1], før[3]])
    // Forsøk på å flytte post over start stoppes ved første lovlige plass.
    const motStart = flyttTilPlass(flyttet, løype.id, 2, 0)
    expect(motStart.event.courses[0]!.controlIds[0]).toBe(før[0])
    expect(motStart.event.courses[0]!.controlIds[1]).toBe(før[1])
  })
})
