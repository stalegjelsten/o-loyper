import { describe, expect, it } from 'vitest'
import { type Løpsløype, type Løpsresultat, resultatgrupper } from '../../src/lib/klokkelop.ts'
import { type Arkivløp, fremsteLøp, løpsarkiv, løpsdag } from './lopsside.ts'

const DAG = 24 * 60 * 60 * 1000
const des = (dag: number) => Date.UTC(2026, 11, dag, 17)

const løype = (id: string, navn: string, lengde: number): Løpsløype => ({
  id,
  navn,
  lengde,
  poster: [
    ['S', 59.2, 10.9, 's'],
    ['31', 59.204, 10.9, 'p'],
    ['M', 59.2, 10.91, 'm'],
  ],
})
const løp = (kode: string, tittel: string, dato: number, ekstra: Partial<Arkivløp> = {}): Arkivløp => ({
  kode,
  tittel,
  dato,
  løyper: [løype('a', 'A', 2600), løype('c', 'C', 1900)],
  antall: 3,
  åpentTil: null,
  kartFra: null,
  ...ekstra,
})
const resultat = (navn: string, løype: string, tid: number | null): Løpsresultat => ({
  id: navn,
  navn,
  løype,
  løypenavn: løype,
  start: 1,
  tider: [60, tid],
  manuelle: [],
  ferdig: true,
  oppdatert: 0,
})
const uten = (html: string) => html.replace(/<(script|style)>[\s\S]*?<\/\1>/g, '')
const fremst = (html: string) => /<article class="fremst">[\s\S]*?<\/article>/.exec(html)?.[0] ?? ''

describe('løpsarkivet', () => {
  it('har det siste løpet noen har løpt øverst, med de beste i hver klasse', () => {
    const nytt = løp('111111', 'Neste uke', des(20), { antall: 0 })
    const siste = løp('222222', 'Karusellen', des(16))
    const alle = [løp('333333', 'Eldre', des(2)), nytt, siste]
    expect(fremsteLøp(alle)).toBe(siste)

    const grupper = resultatgrupper(siste.løyper, [
      resultat('Kari', 'a', 300),
      resultat('Ola', 'a', 280),
      resultat('Per', 'a', null),
      resultat('Siri', 'c', 200),
    ])
    const side = uten(løpsarkiv(alle, true, grupper))
    const topp = fremst(side)
    expect(topp).toContain('Karusellen')
    expect(topp).toContain('4 løpere, 1,9–2,6 km')
    expect(topp.match(/<li value="\d"><span>[^<]+/g)).toEqual([
      '<li value="1"><span>Ola',
      '<li value="2"><span>Kari',
      '<li value="1"><span>Siri',
    ])
    expect(topp).toContain('href="/lop/222222/kart"')
    // Resten under, det nyeste først. Det siste løpet kommer bare fram i et søk.
    expect([...side.matchAll(/<li data-sok="[^"]*"( data-fremst hidden)?><a href="\/lop\/(\d+)"/g)].map((t) => [t[2], !!t[1]])).toEqual([
      ['111111', false],
      ['222222', true],
      ['333333', false],
    ])
  })

  it('tegner ikke løypa og lenker ikke til kartet før det er åpent', () => {
    const stengt = løp('222222', 'Karusellen', des(16), { åpentTil: des(18), kartFra: des(18) })
    const side = uten(løpsarkiv([stengt, løp('333333', 'Eldre', des(2), { kartFra: des(18) })], true))
    // Ringene er buer; bare starttrekanten står der.
    expect([...side.matchAll(/ d="([^"]*)"/g)].every((d) => !d[1].includes('a'))).toBe(true)
    expect(side).not.toContain('/kart"')
    expect(side).toContain('Kan løpes til 18. desember')
    expect(side).toContain('Kartet åpner 18. desember')
  })

  it('deler løpene i måneder, og har søk når de er mange', () => {
    const mange = Array.from({ length: 9 }, (_, i) => løp(String(100000 + i), `Løp ${i}`, des(20) - i * 9 * DAG))
    const side = løpsarkiv(mange)
    expect([...side.matchAll(/<h3>(\S+ 2026)<\/h3>/g)].map((t) => t[1])).toEqual([
      'Desember 2026',
      'November 2026',
      'Oktober 2026',
    ])
    expect(side).toContain('id="sok"')
    expect(løpsarkiv(mange.slice(0, 8))).not.toContain('id="sok"')
  })
})

describe('løpsdag', () => {
  it('er da den første løp, men aldri før løpet ble laget eller fram i tid', () => {
    const løp = { opprettet: des(14) }
    expect(løpsdag(løp, [])).toBe(des(14))
    expect(løpsdag(løp, [des(16) / 1000, des(15) / 1000])).toBe(des(15))
    // Et gammelt spor lastet opp i etterkant, og en klokke som går feil.
    expect(løpsdag(løp, [des(1) / 1000, (Date.now() + DAG) / 1000])).toBe(des(14))
  })
})
