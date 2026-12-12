import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { medKartfil } from './kartreferanse'
import { lesParameterstrenger } from './ocadLes'

const ppen = (map: string) =>
  new TextEncoder().encode(`<?xml version="1.0" encoding="utf-8"?>\n<course-scribe-event>\n  ${map}\n</course-scribe-event>\n`).buffer as ArrayBuffer

const tekst = (b: ArrayBuffer) => new TextDecoder().decode(b)

describe('medKartfil i Purple Pen', () => {
  it('setter filnavnet og tar bort den gamle stien', () => {
    const ut = medKartfil(
      ppen('<map kind="OCAD" scale="10000" absolute-path="C:\\Kart\\gammelt.ocd">gammelt.ocd</map>'),
      '2026-06-01 Løp bakgrunnskart v02.ocd',
    )
    expect(tekst(ut)).toContain('<map kind="OCAD" scale="10000">2026-06-01 Løp bakgrunnskart v02.ocd</map>')
  })

  it('skriver & og < som XML', () => {
    expect(tekst(medKartfil(ppen('<map kind="OCAD" scale="10000">a.ocd</map>'), 'O & K.ocd'))).toContain(
      '>O &amp; K.ocd</map>',
    )
  })
})

function fil(sti: string): ArrayBuffer {
  const b = readFileSync(sti)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}
const kart = (b: ArrayBuffer) =>
  (lesParameterstrenger(b) ?? []).filter((s) => s.type === 8).map((s) => s.tekst)

const SG = 'Løypefil Sørlandsgaloppen mellomdistanse.ocd'
describe.skipIf(!existsSync(SG))('medKartfil i en løypefil fra OCAD 2018', () => {
  it('bytter stien til kartet appen bruker, og lar det andre stå', () => {
    const ut = medKartfil(fil(SG), 'SG bakgrunnskart v03.ocd', 'Hæstad_Åmland_Eidjord_2025_v010.ocd')
    expect(kart(ut)).toEqual([
      'Hæstad_Åmland_Eidjord_2025_v011.ocd\ts0\tr1',
      'SG bakgrunnskart v03.ocd\ts0\tr1',
    ])
  })
})

/** Prøvefilene fra OCAD 9 (se docs/ocad9-loypefil.md), i mappa OCAD_PROVEFILER. */
const OCAD9 = `${process.env.OCAD_PROVEFILER ?? '.'}/00-grunnlag.ocd`
describe.skipIf(!existsSync(OCAD9))('medKartfil i en løypefil fra OCAD 9', () => {
  it('bytter den eneste stien, med æøå i Windows-1252', () => {
    const ut = medKartfil(fil(OCAD9), 'Kvåse bakgrunnskart v01.ocd')
    expect(kart(ut)).toEqual(['Kvåse bakgrunnskart v01.ocd\ts1\tr1'])
  })
})

const UTEN = 'Loypelegging_10.000.ocd'
describe.skipIf(!existsSync(UTEN))('medKartfil i en løypefil uten bakgrunnskart', () => {
  it('legger det til', () => {
    expect(kart(medKartfil(fil(UTEN), 'kart.ocd'))).toEqual(['kart.ocd\ts1\tr1'])
  })
})
