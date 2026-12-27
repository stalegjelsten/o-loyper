import { describe, expect, it } from 'vitest'
import { parsePpen } from './ppen'
import { ppenMedOppgittLengde } from './ppenLengde'

/** Start (0,0) → 31 (10,0) → mål (20,0) i 1:5 000: 100 m langs strekene. */
const fil = (lengde: string, valg = '') => `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1"><title>Testløp</title><map kind="OCAD" scale="5000">Kart.ocd</map><all-controls print-scale="5000" description-kind="symbols" /></event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="10" y="0" /></control>
  <control id="3" kind="finish"><location x="20" y="0" /></control>
  <course id="1" kind="normal" order="1"${lengde}><name>A</name><first course-control="1" /><options print-scale="4000" description-kind="symbols"${valg} /></course>
  <course id="2" kind="normal" order="2"><name>B</name><first course-control="1" /><options print-scale="4000" description-kind="symbols" course-length="777" /></course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2"><next course-control="3" /></course-control>
  <course-control id="3" control="3" />
  <leg id="1" start-control="1" end-control="2" layout-legal-route=":k-2.x::0,10 10,10" />
</course-scribe-event>`

const oppgitt = (tekst: string) => [...tekst.matchAll(/course-length="([^"]*)"/g)].map((m) => m[1])

describe('lengden i fila til Purple Pen', () => {
  it('er den lovlige, når løypa måles slik, og lengden skrevet i Purple Pen står', () => {
    const tekst = fil(' layout-length="legal"')
    // Omveien er 50 + 50 + 50 m, og så 50 m rett fram.
    expect(parsePpen(tekst).courses[0]!.lengthM).toBe(200)
    const ut = ppenMedOppgittLengde(tekst)
    expect(oppgitt(ut)).toEqual(['200', '777'])
    expect(ut).toContain('<options print-scale="4000" description-kind="symbols" course-length="200" />')
    // To ganger gir det samme, og appen leser fila som før.
    expect(ppenMedOppgittLengde(ut)).toBe(ut)
    expect(parsePpen(ut).courses).toEqual(parsePpen(tekst).courses)
  })

  it('tas bort igjen når løypa måles langs strekene', () => {
    expect(oppgitt(ppenMedOppgittLengde(fil(' layout-length="straight"', ' course-length="200"')))).toEqual(['777'])
    const urørt = fil('', ' course-length="555"')
    expect(ppenMedOppgittLengde(urørt)).toBe(urørt)
  })
})
