import { describe, expect, it } from 'vitest'
import {
  filId,
  formatAv,
  formatAvFilnavn,
  gjettFormat,
  kildeformat,
  medPostId,
  postId,
} from './postid'
import type { EventData } from './types'

const post = (id: string, code?: string) => ({
  id,
  kind: 'normal' as const,
  code,
  x: 0,
  y: 0,
  descriptions: [],
})

const løype = (over: Partial<EventData> = {}): EventData => ({
  title: 'Testløp',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [],
  courses: [],
  ...over,
})

describe('post-id med kilde', () => {
  it('bygger og plukker fra hverandre igjen', () => {
    expect(postId('ppen', '11')).toBe('pp:11')
    expect(postId('ocad', '31')).toBe('ocad:31')
    expect(filId('pp:11')).toBe('11')
    expect(filId('ocad:31')).toBe('31')
    expect(formatAv('pp:11')).toBe('ppen')
    expect(formatAv('ocad:31')).toBe('ocad')
  })

  it('lar en id uten kjent prefiks stå urørt', () => {
    // Enten er den alt en fil-id, eller så er kolonet postkodens eget. Å kutte
    // i den ville laget en id som ikke fantes noe sted.
    expect(filId('31')).toBe('31')
    expect(filId('A:1')).toBe('A:1')
    expect(formatAv('31')).toBeUndefined()
    expect(formatAv('A:1')).toBeUndefined()
  })

  it('skiller Purple Pen-id 31 fra OCAD-kode 31', () => {
    // Hele poenget: de to er ikke samme post, og var samme streng før.
    expect(postId('ppen', '31')).not.toBe(postId('ocad', '31'))
  })
})

describe('medPostId', () => {
  const rå = løype({
    controls: [post('10'), post('11', '31')],
    courses: [{ id: '1', name: 'H21', controlIds: ['10', '11'], lengthM: 1000 }],
    legs: [{ fromId: '10', toId: '11', bends: [], merking: 'ingen' }],
  })

  it('setter prefikset på postene, løypene og strekkene', () => {
    const ut = medPostId(rå, 'ppen')
    expect(ut.controls.map((c) => c.id)).toEqual(['pp:10', 'pp:11'])
    expect(ut.courses[0].controlIds).toEqual(['pp:10', 'pp:11'])
    expect(ut.legs![0]).toMatchObject({ fromId: 'pp:10', toId: 'pp:11' })
  })

  it('kan kjøres om igjen uten å bygge prefiks på prefiks', () => {
    // Kjøres både i parserne og på alt som kommer inn fra basen og laget.
    const en = medPostId(rå, 'ppen')
    const to = medPostId(en, 'ppen')
    expect(to).toBe(en)
    expect(to.controls.map((c) => c.id)).toEqual(['pp:10', 'pp:11'])
  })

  it('lar en løype uten strekk stå uten strekk', () => {
    expect(medPostId(rå, 'ppen').legs).toHaveLength(1)
    expect(medPostId(løype({ controls: [post('10')] }), 'ppen').legs).toBeUndefined()
  })
})

describe('hvilket program løypa kom fra', () => {
  it('leser det av filendelsen', () => {
    expect(formatAvFilnavn('Sommercup.ppen')).toBe('ppen')
    expect(formatAvFilnavn('Sommercup.PPEN')).toBe('ppen')
    expect(formatAvFilnavn('Sommercup.ocd')).toBe('ocad')
    expect(formatAvFilnavn('Sommercup.pdf')).toBeUndefined()
  })

  it('gjetter på OCAD når id-en er postkoden', () => {
    // I OCAD er postkoden alt posten heter, så de to er alltid like.
    expect(gjettFormat(løype({ controls: [post('31', '31'), post('32', '32')] }))).toBe(
      'ocad',
    )
    expect(gjettFormat(løype({ controls: [post('11', '31'), post('12', '32')] }))).toBe(
      'ppen',
    )
  })

  it('lar prefikset gå foran både filnavn og gjetning', () => {
    const ev = løype({ controls: [post('ocad:31', '31')] })
    expect(kildeformat(ev, 'noe.ppen')).toBe('ocad')
  })
})
