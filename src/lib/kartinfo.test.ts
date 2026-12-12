import { describe, expect, it } from 'vitest'
import {
  ekvidistanseTekst,
  godkjenningTekst,
  kartarbeidLinjer,
  kartinfoBlokk,
  utgittAvTekst,
  kartinfoLinje,
  kartinfoMakroer,
  lesKartinfo,
  rensKartinfo,
  sammeKartinfo,
} from './kartinfo'
import { erstattTekstmakroer, tekstIBoksen } from './layoutverktoy'
import type { EventData } from './types'

describe('kartinfo', () => {
  it('setter hele kolofonen på én linje', () => {
    expect(
      kartinfoLinje({
        navn: 'Grimevann',
        utgitt: '2019',
        revidert: '2024',
        ekvidistanse: '5',
        karteier: 'Heimby OK',
      }),
    ).toBe('Grimevann · Utgitt 2019, revidert 2024 · Ekvidistanse 5 m · Karteier: Heimby OK')
  })

  it('hopper over det som mangler', () => {
    expect(kartinfoLinje({ navn: 'Grimevann', revidert: '2024' })).toBe('Grimevann · Revidert 2024')
    expect(kartinfoLinje({ utgitt: '2019', ekvidistanse: ' ' })).toBe('Utgitt 2019')
    expect(kartinfoLinje(null)).toBe('')
  })

  it('legger meter på ekvidistansen når den bare er et tall', () => {
    expect(ekvidistanseTekst('5')).toBe('5 m')
    expect(ekvidistanseTekst('2.5')).toBe('2,5 m')
    expect(ekvidistanseTekst('5 m')).toBe('5 m')
    expect(ekvidistanseTekst('')).toBe('')
  })

  it('renser bort tomme felt', () => {
    expect(rensKartinfo({ navn: '  Grimevann ', utgitt: '' })).toEqual({ navn: 'Grimevann' })
    expect(rensKartinfo({ navn: ' ' })).toBeNull()
  })

  it('gir tomme plassholdere uten opplysninger', () => {
    expect(Object.values(kartinfoMakroer(undefined)).every((v) => v === '')).toBe(true)
  })

  it('fyller plassholderne i oppsettets tekst', () => {
    const event = { title: 'Sommercup', courses: [], controls: [] } as unknown as EventData
    const tekst = erstattTekstmakroer('$(MapName) $(MapContourInterval) $(MapOwner) | $(MapInfo)', {
      event,
      løype: null,
      utskriftsmålestokk: 10000,
      kartinfo: { navn: 'Grimevann', ekvidistanse: '5', karteier: 'HOK' },
    })
    expect(tekst).toBe('Grimevann 5 m HOK | Grimevann · Ekvidistanse 5 m · Karteier: HOK')
  })
})

describe('kartinfoBlokk', () => {
  it('setter opplysningene på hver sin linje, med målestokken', () => {
    expect(
      kartinfoBlokk(
        { navn: 'Vatnestrøm', utgitt: '2023', ekvidistanse: '5', karteier: 'Heimby OK' },
        '1:10 000',
      ),
    ).toBe('Vatnestrøm\nMålestokk 1:10 000 · Ekvidistanse 5 m\nUtgitt 2023 av Heimby OK')
  })

  it('setter år og karteier sammen på én linje', () => {
    expect(utgittAvTekst({ utgitt: '2018', karteier: 'Heimby OK' })).toBe('Utgitt 2018 av Heimby OK')
    expect(utgittAvTekst({ utgitt: '2018', revidert: '2024', karteier: 'HOK' })).toBe(
      'Utgitt 2018 av HOK, revidert 2024',
    )
    expect(utgittAvTekst({ utgitt: '2018' })).toBe('Utgitt 2018')
    expect(utgittAvTekst({ revidert: '2024', karteier: 'HOK' })).toBe('Revidert 2024 · Karteier: HOK')
    expect(utgittAvTekst({ karteier: 'HOK' })).toBe('Karteier: HOK')
    expect(utgittAvTekst(null)).toBe('')
  })

  it('lar linjer uten innhold falle bort', () => {
    expect(kartinfoBlokk(null, '1:4 000')).toBe('Målestokk 1:4 000')
    expect(kartinfoBlokk({ ekvidistanse: '2.5' })).toBe('Ekvidistanse 2,5 m')
    expect(kartinfoBlokk(null)).toBe('')
  })

  it('fylles inn for $(MapBlock)', () => {
    const tekst = erstattTekstmakroer('$(MapBlock)', {
      event: { title: 'T' } as never,
      løype: null,
      utskriftsmålestokk: 7500,
      kartinfo: { navn: 'Grimevann' },
    })
    expect(tekst).toBe('Grimevann\nMålestokk 1:7\u00a0500')
  })
})

describe('arbeid på kartet', () => {
  const info = {
    navn: 'Grimevann',
    arbeid: [
      { type: 'synfaring' as const, person: 'Ola Nordmann', år: '2019' },
      { type: 'konstruksjon' as const, person: 'Per Hansen', år: '2015' },
      { type: 'synfaring' as const, person: 'Kari Hansen', år: '2023' },
      { type: 'synfaring' as const, person: 'Ola Nordmann', år: '2023' },
      { type: 'rentegning' as const, person: 'Ola Nordmann' },
      { type: 'revisjon' as const, år: '2025' },
    ],
  }

  it('samler linjene per slag, i fast rekkefølge', () => {
    expect(kartarbeidLinjer(info)).toEqual([
      'Konstruksjon: Per Hansen (2015)',
      'Synfaring: Ola Nordmann (2019, 2023), Kari Hansen (2023)',
      'Rentegning: Ola Nordmann',
      'Revisjon: 2025',
    ])
  })

  it('renser bort tomme linjer og beholder avkrysningen bare med linjer', () => {
    expect(
      rensKartinfo({ arbeid: [{ type: 'synfaring', person: ' ', år: '' }], arbeidPåArket: true }),
    ).toBeNull()
    expect(rensKartinfo({ arbeid: [{ type: 'revisjon', person: ' Ola ' }], arbeidPåArket: true })).toEqual({
      arbeid: [{ type: 'revisjon', person: 'Ola' }],
      arbeidPåArket: true,
    })
  })

  it('trykkes i $(MapBlock) bare når det er krysset av', () => {
    expect(kartinfoBlokk(info)).toBe('Grimevann')
    expect(kartinfoBlokk({ ...info, arbeidPåArket: true }).split('\n')).toEqual([
      'Grimevann',
      ...kartarbeidLinjer(info),
    ])
    expect(kartinfoMakroer(info).MapCredits).toBe(kartarbeidLinjer(info).join('\n'))
  })

  it('leses fra nettet og avviser gal form', () => {
    expect(lesKartinfo({ arbeid: [{ type: 'synfaring', person: 'Ola', år: '2019' }], arbeidPåArket: true })).toEqual({
      arbeid: [{ type: 'synfaring', person: 'Ola', år: '2019' }],
      arbeidPåArket: true,
    })
    expect(() => lesKartinfo({ arbeid: 'Ola' })).toThrow()
    expect(() => lesKartinfo({ arbeid: [{ type: 'tegning', person: 'Ola' }] })).toThrow()
    expect(() => lesKartinfo({ arbeid: [{ type: 'synfaring', person: 5 }] })).toThrow()
    expect(() => lesKartinfo({ arbeidPåArket: 'ja' })).toThrow()
  })

  it('regner linjene med når to sett sammenlignes', () => {
    expect(sammeKartinfo(info, { ...info })).toBe(true)
    expect(sammeKartinfo(info, { ...info, arbeid: info.arbeid.slice(1) })).toBe(false)
    expect(sammeKartinfo(info, { ...info, arbeidPåArket: true })).toBe(false)
  })
})

describe('tekstIBoksen', () => {
  it('krymper bare når flere linjer går godt ut av boksen', () => {
    expect(tekstIBoksen(3.6, 2, 1, '$(MapBlock)')).toBe(3.6)
    expect(tekstIBoksen(3.6, 14.5, 3, '$(MapBlock)')).toBe(3.6)
    expect(tekstIBoksen(3.6, 14.5, 6, '$(MapBlock)')).toBeCloseTo(14.5 / 7.2)
    expect(tekstIBoksen(3.6, 14.5, 6, 'Linje 1\nLinje 2')).toBe(3.6)
  })
})

describe('godkjenning', () => {
  it('gir teksten bare når kartet er merket som godkjent', () => {
    const info = { godkjentAv: 'Heimby o-krets', godkjentÅr: '2020' }
    expect(godkjenningTekst(info)).toBe('')
    expect(kartinfoMakroer(info).MapApprovedYear).toBe('')
    expect(godkjenningTekst({ ...info, godkjent: true })).toBe('Godkjent av Heimby o-krets 2020')
    expect(kartinfoMakroer({ ...info, godkjent: true }).MapApprovedYear).toBe('2020')
    expect(godkjenningTekst({ godkjent: true })).toBe('Godkjent')
  })

  it('leses, renses og sammenlignes', () => {
    expect(lesKartinfo({ godkjent: true, godkjentÅr: ' 04/11 ' })).toEqual({ godkjent: true, godkjentÅr: '04/11' })
    expect(() => lesKartinfo({ godkjent: 'ja' })).toThrow()
    expect(rensKartinfo({ godkjent: false })).toBeNull()
    expect(sammeKartinfo({ godkjent: true }, {})).toBe(false)
  })
})
