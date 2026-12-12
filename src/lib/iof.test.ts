import { describe, expect, it } from 'vitest'
import { BOX_ORDER, describeControl, fra2004, symbolText, til2004 } from './iof'
import { RETNINGER, harRetning, symbolerFor } from './iofSymbols'
import type { DescriptionBox, DescriptionEntry } from './types'

const e = (box: DescriptionEntry['box'], ref: string, text?: string) =>
  ({ box, ref, text }) as DescriptionEntry

describe('symbolText', () => {
  it('navngir objektene i kolonne D', () => {
    expect(symbolText(e('D', '1.10'))).toBe('høydepunkt')
    expect(symbolText(e('D', '2.4'))).toBe('stein')
    expect(symbolText(e('D', '5.11'))).toBe('bygning')
  })

  it('kjenner symbolene 2024-normen la til', () => {
    expect(symbolText(e('D', '2.10'))).toBe('renne')
    expect(symbolText(e('D', '5.21'))).toBe('passasje i bygning')
    expect(symbolText(e('D', '5.22'))).toBe('trapp')
    expect(symbolText(e('D', '5.23'))).toBe('forbudt område')
    expect(symbolText(e('D', '5.24'))).toBe('jernbane')
  })

  it('bøyer kolonne C som bestemmerord', () => {
    expect(symbolText(e('C', '0.1S'))).toBe('søndre')
    expect(symbolText(e('C', '0.2NE'))).toBe('nordøstre')
    expect(symbolText(e('C', '0.3'))).toBe('øvre')
    expect(symbolText(e('C', '0.4'))).toBe('nedre')
    expect(symbolText(e('C', '0.5'))).toBe('midtre')
  })

  it('setter retningsadjektivet foran plasseringsordet i kolonne G', () => {
    // NOF skriver «nordøstre side», ikke «nordøstsiden».
    expect(symbolText(e('G', '12.1NE'))).toBe('nordøstre side')
    expect(symbolText(e('G', '12.2W'))).toBe('vestre kant')
    expect(symbolText(e('G', '12.12E'))).toBe('østre fot')
    expect(symbolText(e('G', '12.4S'))).toBe('søndre hjørne (innsiden)')
  })

  it('bruker bestemt form når retningen mangler', () => {
    expect(symbolText(e('G', '12.1'))).toBe('siden')
    expect(symbolText(e('G', '12.4'))).toBe('hjørnet (innsiden)')
    // 12.11 og 12.12 er begge foten, men bare den siste dreies.
    expect(symbolText(e('G', '12.11'))).toBe('foten')
    expect(symbolText(e('G', '12.12'))).toBe('foten')
  })

  it('lar plasseringer uten retning stå ubøyd', () => {
    expect(symbolText(e('G', '12.8'))).toBe('øvre del')
    expect(symbolText(e('G', '12.11'))).toBe('foten')
    expect(symbolText(e('G', '12.13'))).toBe('under')
    expect(symbolText(e('G', '12.14'))).toBe('mellom')
  })

  it('skiller svingen fra kombinasjonene i kolonne F', () => {
    expect(symbolText(e('F', '10.1'))).toBe('kryss')
    expect(symbolText(e('F', '10.2'))).toBe('møte')
    expect(symbolText(e('F', '11.1'))).toBe('svingen')
    expect(symbolText(e('F', '11.1SE'))).toBe('sørøstre sving')
  })

  it('lar kolonne E ta både utseende og et objekt nummer to', () => {
    expect(symbolText(e('E', '8.4'))).toBe('overvokst')
    expect(symbolText(e('E', '5.2'))).toBe('sti')
  })

  it('navngir kolonne H etter 2024-nummereringen', () => {
    expect(symbolText(e('H', '13.1'))).toBe('førstehjelpsstasjon')
    expect(symbolText(e('H', '13.3'))).toBe('bemannet post')
  })

  it('lar fritekst gå foran symbolkoden', () => {
    expect(symbolText({ box: 'D', ref: '1.10', text: '2 m høy' })).toBe('2 m høy')
  })

  it('gir null for koder som ikke hører hjemme i kolonnen', () => {
    expect(symbolText(e('D', '12.1'))).toBeNull()
    expect(symbolText(e('G', '11.4'))).toBeNull()
    expect(symbolText(e('H', '12.1'))).toBeNull()
  })
})

describe('fra2004', () => {
  const løft = (entries: DescriptionEntry[]) =>
    fra2004(entries).map((x) => `${x.box}:${x.ref || `«${x.text}»`}`)

  it('flytter kolonne G fra 11.x til 12.x og beholder retningen', () => {
    expect(løft([e('G', '11.1NE')])).toEqual(['G:12.1NE'])
    expect(løft([e('G', '11.4SE')])).toEqual(['G:12.4SE'])
    expect(løft([e('G', '11.15')])).toEqual(['G:12.14'])
  })

  it('bytter om foten og «under», som skiftet plass i 2024', () => {
    // 2004: 11.12 under, 11.13 foten. 2024: 12.11 foten, 12.13 under.
    expect(løft([e('G', '11.12')])).toEqual(['G:12.13'])
    expect(løft([e('G', '11.13')])).toEqual(['G:12.11'])
    expect(løft([e('G', '11.14N')])).toEqual(['G:12.12N'])
  })

  it('flytter svingen fra kolonne G til kolonne F', () => {
    expect(løft([e('D', '5.2'), e('G', '11.7SE')])).toEqual(['D:5.2', 'F:11.1SE'])
  })

  it('lar svingen stå når kolonne F allerede er i bruk', () => {
    // En beskrivelse med både kryss og sving kan vi ikke tolke trygt.
    expect(løft([e('F', '10.1'), e('G', '11.7')])).toEqual(['F:10.1', 'G:11.7'])
  })

  it('flytter kolonne H fra 12.x til 13.x', () => {
    expect(løft([e('H', '12.1')])).toEqual(['H:13.1'])
    expect(løft([e('H', '12.2')])).toEqual(['H:13.2'])
    expect(løft([e('H', '12.4')])).toEqual(['H:13.3'])
  })

  it('beholder radio-/TV-posten som tekst, siden 2024 tok symbolet ut', () => {
    const [ut] = fra2004([e('H', '12.3')])
    expect(ut.ref).toBe('')
    expect(ut.text).toBe('radio- eller TV-post')
  })

  it('flytter gjennomgang og trapp ned til 5.21 og 5.22', () => {
    expect(løft([e('D', '5.23')])).toEqual(['D:5.21'])
    expect(løft([e('D', '5.24')])).toEqual(['D:5.22'])
    expect(løft([e('E', '5.23')])).toEqual(['E:5.21'])
  })

  it('flytter radsymbolene til 15.x og 16.x', () => {
    expect(løft([e('all', '13.1')])).toEqual(['all:15.1'])
    expect(løft([e('all', '13.5')])).toEqual(['all:15.5'])
    expect(løft([e('all', '14.1')])).toEqual(['all:16.1'])
    expect(løft([e('all', '14.3')])).toEqual(['all:16.3'])
  })

  it('lar kolonne C, D og E stå der normen ikke endret noe', () => {
    expect(løft([e('C', '0.1S'), e('D', '1.10'), e('E', '8.4'), e('F', '10.2')])).toEqual([
      'C:0.1S',
      'D:1.10',
      'E:8.4',
      'F:10.2',
    ])
  })

  it('rører ikke rader som bare har fritekst', () => {
    const inn = [{ box: 'F', ref: '', text: '2 x 3' } as DescriptionEntry]
    expect(fra2004(inn)).toEqual(inn)
  })

  it('oversetter hver post uavhengig av de andre', () => {
    const ut = fra2004([e('C', '0.5'), e('D', '2.1'), e('G', '11.9'), e('H', '12.4')])
    expect(ut.map((x) => x.ref)).toEqual(['0.5', '2.1', '12.8', '13.3'])
  })
})

describe('til2004', () => {
  const senk = (entries: DescriptionEntry[]) =>
    til2004(entries).entries.map((x) => `${x.box}:${x.ref || `«${x.text}»`}`)

  it('flytter kolonne G tilbake fra 12.x til 11.x med retningen', () => {
    expect(senk([e('G', '12.1NE')])).toEqual(['G:11.1NE'])
    expect(senk([e('G', '12.4SE')])).toEqual(['G:11.4SE'])
    expect(senk([e('G', '12.14')])).toEqual(['G:11.15'])
  })

  it('bytter foten og «under» tilbake', () => {
    expect(senk([e('G', '12.11')])).toEqual(['G:11.13'])
    expect(senk([e('G', '12.13')])).toEqual(['G:11.12'])
    expect(senk([e('G', '12.12N')])).toEqual(['G:11.14N'])
  })

  it('setter svingen tilbake i kolonne G, der 2004 har den', () => {
    expect(senk([e('D', '5.2'), e('F', '11.1SE')])).toEqual(['D:5.2', 'G:11.7SE'])
  })

  it('lar kolonne F stå når svingen ikke har plass i G', () => {
    // Posten har både sving og en plassering. 2004 har bare én rute til begge.
    const rad = til2004([e('F', '11.1'), e('G', '12.2W')])
    expect(rad.entries.map((x) => `${x.box}:${x.ref}`)).toEqual(['G:11.2W'])
    expect(rad.urørt).toEqual(['F'])
  })

  it('flytter kolonne H og radsymbolene tilbake', () => {
    expect(senk([e('H', '13.1')])).toEqual(['H:12.1'])
    expect(senk([e('H', '13.3')])).toEqual(['H:12.4'])
    expect(senk([e('all', '15.5')])).toEqual(['all:13.5'])
    expect(senk([e('all', '16.3')])).toEqual(['all:14.3'])
  })

  it('lar kolonnene stå der normen ikke endret noe', () => {
    expect(senk([e('C', '0.2NE'), e('D', '1.10'), e('E', '8.4'), e('F', '10.1')])).toEqual([
      'C:0.2NE',
      'D:1.10',
      'E:8.4',
      'F:10.1',
    ])
  })

  it('lar fritekst stå som den er', () => {
    const inn = [{ box: 'F', ref: '', text: '2 x 3' } as DescriptionEntry]
    expect(til2004(inn)).toEqual({ entries: inn, urørt: [] })
  })

  it('nekter å skrive symboler 2024 la til', () => {
    // 2004-nummeret 5.24 i kolonne D er trapp, ikke jernbane, og 5.23 er
    // gjennomgang i bygning, ikke forbudt område. Å skrive tallet ville byttet
    // symbol i stillhet.
    for (const ref of ['5.23', '5.24']) {
      expect(til2004([e('D', ref)])).toEqual({ entries: [], urørt: ['D'] })
      expect(til2004([e('E', ref)])).toEqual({ entries: [], urørt: ['E'] })
    }
    // Kartvendingen har ingen 2004-forgjenger i det hele tatt.
    expect(til2004([e('all', '15.6')])).toEqual({ entries: [], urørt: ['all'] })
  })

  it('lar de andre kolonnene bli med selv om én ikke kan skrives', () => {
    const rad = til2004([e('C', '0.1S'), e('D', '5.24'), e('G', '12.1NE')])
    expect(rad.entries.map((x) => `${x.box}:${x.ref}`)).toEqual(['C:0.1S', 'G:11.1NE'])
    expect(rad.urørt).toEqual(['D'])
  })
})

/**
 * Rundturen er hele forsvaret mot å skrive et tall som betyr noe annet i fila
 * enn i appen. Den prøves her mot alle symbolene appen selv tilbyr, med og uten
 * himmelretning, framfor mot en håndplukket liste: det er de symbolene en
 * løypelegger faktisk kan komme til å velge ute i skogen.
 */
describe('til2004 og fra2004 er hverandres motsatte', () => {
  const KOLONNER: DescriptionBox[] = ['C', 'D', 'E', 'F', 'G', 'H']
  const RADSYMBOLER = ['14.1', '15.1', '15.2', '15.3', '15.4', '15.5', '15.6', '16.1', '16.2', '16.3']

  const alleRader = (): DescriptionEntry[][] => {
    const rader: DescriptionEntry[][] = []
    for (const box of KOLONNER) {
      for (const base of symbolerFor(box)) {
        const retninger = harRetning(box, base) ? RETNINGER : [undefined]
        for (const retning of retninger) {
          rader.push([e(box, `${base}${retning ?? ''}`)])
        }
      }
    }
    for (const ref of RADSYMBOLER) rader.push([e('all', ref)])
    return rader
  }

  it('leser hver enkelt kolonne tilbake til det den var', () => {
    const brutt: string[] = []
    for (const rad of alleRader()) {
      const { entries, urørt } = til2004(rad)
      if (urørt.length > 0) continue
      const tilbake = fra2004(entries)
      const før = rad.map((x) => `${x.box}:${x.ref}`).join(' ')
      const etter = tilbake.map((x) => `${x.box}:${x.ref}`).join(' ')
      if (før !== etter) brutt.push(`${før} → ${etter}`)
    }
    expect(brutt).toEqual([])
  })

  it('lar bare de symbolene 2004 ikke har noe entydig navn på stå', () => {
    const stående = alleRader()
      .filter((rad) => til2004(rad).urørt.length > 0)
      .map((rad) => `${rad[0].box}:${rad[0].ref}`)
    expect(stående).toEqual([
      // 2004-numrene 5.23 og 5.24 betyr gjennomgang og trapp, ikke forbudt
      // område og jernbane. Tallet ville sagt noe annet enn symbolet.
      'D:5.23',
      'D:5.24',
      'E:5.23',
      'E:5.24',
      // Avstanden fra tidsstart har ingen 2004-forgjenger i tabellen vi leser
      // med, og kartvendingen kom først i 2024.
      'all:14.1',
      'all:15.6',
    ])
  })

  it('tåler hele rader, med sving og plassering i samme post', () => {
    const rad = [e('C', '0.1S'), e('D', '5.2'), e('E', '8.4'), e('F', '11.1SE'), e('H', '13.2')]
    const { entries, urørt } = til2004(rad)
    expect(urørt).toEqual([])
    expect(fra2004(entries)).toEqual(rad)
  })
})

describe('describeControl', () => {
  it('setter sammen bestemmerord, objekt og plassering', () => {
    // Merk kommaet etter bestemmerordet. Funksjonens egen doc lover «søndre
    // stein», men kolonne C har alltid vært skilt ut som eget ledd. Testen
    // fester dagens oppførsel; endres den, er det et bevisst valg.
    expect(describeControl([e('C', '0.1S'), e('D', '2.4'), e('G', '12.1NE')])).toBe(
      'Søndre, stein, nordøstre side',
    )
  })

  it('binder de to objektene sammen ved kryss og møtepunkt', () => {
    expect(describeControl([e('D', '5.2'), e('E', '5.2'), e('F', '10.1')])).toBe(
      'Sti/sti-kryss',
    )
    expect(describeControl([e('D', '5.1'), e('E', '3.4'), e('F', '10.2')])).toBe(
      'Vei/bekk-møte',
    )
  })

  it('legger svingen til som et tillegg, ikke som en binding', () => {
    // Svingen skal ikke slå D og E sammen slik et kryss gjør.
    expect(describeControl([e('D', '5.2'), e('F', '11.1SE')])).toBe(
      'Sti, sørøstre sving',
    )
    expect(describeControl([e('D', '5.2'), e('E', '8.4'), e('F', '11.1')])).toBe(
      'Sti, overvokst, svingen',
    )
  })

  it('navngir start og mål når kolonnene er tomme', () => {
    expect(describeControl([], 'start')).toBe('Start')
    expect(describeControl([], 'finish')).toBe('Mål')
    expect(describeControl([], 'map-exchange')).toBe('Kartbytte')
  })

  it('setter radsymbolet etter navnet på start og mål', () => {
    expect(describeControl([e('all', '16.3')], 'finish')).toBe(
      'Mål – orienter til mål, ingen merket løype',
    )
  })

  it('viser radsymbolet alene for en vanlig post', () => {
    expect(describeControl([e('all', '15.3')])).toBe('Obligatorisk kryssingspunkt')
  })

  it('viser de rå kodene framfor å påstå at posten er ubeskrevet', () => {
    expect(describeControl([e('D', '7.3'), e('G', '9.9')])).toBe('7.3 9.9')
  })

  it('sier fra når det ikke finnes noe å vise', () => {
    expect(describeControl([])).toBe('Ingen beskrivelse')
  })

  it('setter stor forbokstav uten å røre resten', () => {
    expect(describeControl([e('D', '4.1')])).toBe('Åpent område')
  })
})

/**
 * Navnene NOF-oversettelsen bruker, der de avviker fra det ordet man ellers
 * ville valgt. Kilde: «IOF Postbeskrivelser», Norges Orienteringsforbund,
 * 20. april 2007. Uten denne testen sildrer de fort tilbake til dagligtale —
 * og da stemmer ikke appen med den postbeskrivelsen løperen får i hånda.
 */
describe('navn fra NOF-oversettelsen', () => {
  const NOF: [DescriptionBox, string, string][] = [
    ['D', '1.1', 'platå'],
    ['D', '1.2', 'rygg'],
    ['D', '1.4', 'jordskråning'],
    ['D', '1.5', 'sandtak'],
    ['D', '1.7', 'erosjonskløft'],
    ['D', '1.8', 'fure'],
    ['D', '1.9', 'kolle'],
    ['D', '1.10', 'høydepunkt'],
    ['D', '1.11', 'sadel'],
    ['D', '1.12', 'senkning'],
    ['D', '1.13', 'grop'],
    ['D', '1.14', 'hull'],
    ['D', '1.15', 'bruddfelt'],
    ['D', '2.2', 'steinsøyle'],
    ['D', '2.8', 'bart fjell'],
    ['D', '2.9', 'smal passasje'],
    ['D', '3.2', 'pytt'],
    ['D', '3.5', 'liten kanal'],
    ['D', '3.8', 'fast mark i myr'],
    ['D', '4.4', 'lysning'],
    ['D', '4.5', 'tett skog'],
    ['D', '4.6', 'linjeformet tett skog'],
    ['D', '4.8', 'treklynge'],
    ['D', '4.9', 'tydelig tre'],
    ['D', '4.10', 'stubbe'],
    ['D', '5.3', 'branngate'],
    ['D', '5.4', 'bro'],
    ['D', '5.6', 'kraftmast'],
    ['D', '5.10', 'passasje'],
    ['D', '5.17', 'røys'],
    ['D', '5.18', 'fôrkrybbe'],
    ['D', '5.21', 'passasje i bygning'],
    ['E', '8.4', 'overvokst'],
    ['E', '8.6', 'steinet'],
    ['E', '8.7', 'bløt'],
    ['E', '8.8', 'sandete'],
    ['E', '8.11', 'nedfallen'],
    ['F', '10.2', 'møte'],
    ['H', '13.1', 'førstehjelpsstasjon'],
    ['H', '13.2', 'væskepost'],
    ['H', '13.3', 'bemannet post'],
  ]

  it.each(NOF)('%s %s heter «%s»', (box, ref, navn) => {
    expect(symbolText(e(box, ref))).toBe(navn)
  })

  it('gir alle symboler i alle kolonner et norsk navn', () => {
    for (const box of ['C', 'D', 'E', 'F', 'G', 'H'] as DescriptionBox[]) {
      for (const ref of symbolerFor(box)) {
        // 0.1 og 0.2 er retningspiler: navnet ligger i himmelretningen, og
        // grunnkoden alene betyr ingenting.
        if (box === 'C' && (ref === '0.1' || ref === '0.2')) continue
        expect(symbolText(e(box, ref)), `${box} ${ref}`).toBeTruthy()
      }
    }
  })

  it('gir de retningsbestemte et navn i alle åtte retninger', () => {
    for (const box of ['C', 'F', 'G'] as DescriptionBox[]) {
      for (const ref of symbolerFor(box)) {
        if (!harRetning(box, ref)) continue
        for (const r of RETNINGER) {
          expect(symbolText(e(box, `${ref}${r}`)), `${box} ${ref}${r}`).toBeTruthy()
        }
      }
    }
  })
})

describe('BOX_ORDER', () => {
  it('følger kolonnerekkefølgen i normen', () => {
    expect(BOX_ORDER).toEqual(['C', 'D', 'E', 'F', 'G', 'H'])
  })
})
