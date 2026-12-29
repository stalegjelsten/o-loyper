import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  lastNedFil,
  norskDato,
  norskTid,
  oversiktFilnavn,
  pdfBytes,
  tilCsv,
} from './eksport'
import type { OversiktRad } from './postoversikt'

const NAVN = { title: 'Sommercup #4', eventDate: '2026-08-14' }

function rad(over: Partial<OversiktRad> = {}): OversiktRad {
  return {
    controlId: 'c1',
    kind: 'normal',
    kode: '31',
    løyper: ['A-løypa'],
    beskrivelse: 'Kolle, nordøstsiden',
    state: 'utsatt',
    statusTekst: 'Satt ut',
    enheter: 1,
    stativ: false,
    tagger: [],
    gjøremål: [],
    glemteSjekkpunkter: false,
    ansvar: [],
    mine: [],
    sammePerson: [],
    åpne: 0,
    notat: [],
    duplikat: false,
    ...over,
  }
}

/** Fila som linjer, uten den siste tomme. */
function linjer(csv: string): string[] {
  return csv.split('\r\n').slice(0, -1)
}

describe('regnearket', () => {
  it('skiller kolonnene med semikolon', () => {
    // Excel med norsk landinnstilling leser komma som desimaltegn, og en fil
    // med komma havner i én kolonne.
    const ut = linjer(tilCsv([rad()]))
    expect(ut[0].startsWith('Kode;Var kode;Løyper;')).toBe(true)
    expect(ut[1].split(';')[0]).toBe('31')
  })

  it('sier hva som må ordnes og ikke er det', () => {
    const f = { by: 'Kari N.', at: '2026-08-14T15:00:00.000Z' }
    const ut = linjer(
      tilCsv([
        rad({
          tagger: ['Må bygges', 'Trenger bukk'],
          gjøremål: [{ navn: 'Må bygges' }, { navn: 'Trenger bukk', ordnet: f }],
        }),
      ]),
    ).map((l) => l.split(';'))
    const felt = (navn: string) => ut[1][ut[0].indexOf(navn)]
    expect(felt('Tagger')).toBe('Må bygges, Trenger bukk')
    expect(felt('Må ordnes')).toBe('Må bygges')
  })

  it('avslutter linjene slik regneark venter seg', () => {
    expect(tilCsv([rad()]).endsWith('\r\n')).toBe(true)
  })

  it('siterer felter som ellers ville brutt fila', () => {
    // En postbeskrivelse kan inneholde både semikolon og anførselstegn.
    const ut = linjer(
      tilCsv([rad({ beskrivelse: 'Sti; "øvre" kryss', notat: ['To\nlinjer'] })]),
    )
    expect(ut[1]).toContain('"Sti; ""øvre"" kryss"')
    expect(ut[1]).toContain('"To\nlinjer"')
  })

  it('lar ikke et notat som begynner med et regnetegn bli lest som en formel', () => {
    // Excel leser «-5 m fra stien» som en formel og viser #NAVN?. Et
    // mellomrom foran gjør det til tekst.
    const ut = linjer(tilCsv([rad({ notat: ['-5 m fra stien'] })]))[1]
    expect(ut).toContain('; -5 m fra stien')
    expect(linjer(tilCsv([rad({ notat: ['=1+1'] })]))[1]).toContain('; =1+1')
    // Et rent tall får stå, så kolonnen fortsatt kan summeres.
    expect(linjer(tilCsv([rad({ kode: '-3' })]))[1].split(';')[0]).toBe('-3')
  })

  it('skriver antallet enheter også når det er ett', () => {
    // Dette er kolonnen man legger sammen, og et tomt felt i en sum leses som
    // null.
    const felt = linjer(tilCsv([rad()]))[1].split(';')
    expect(felt[5]).toBe('1')
  })

  it('lar stativ stå tomt når posten ikke trenger det', () => {
    expect(linjer(tilCsv([rad()]))[1].split(';')[6]).toBe('')
    expect(linjer(tilCsv([rad({ stativ: true })]))[1].split(';')[6]).toBe('Ja')
  })

  it('sier fra i klartekst om en kode som går igjen', () => {
    expect(tilCsv([rad({ duplikat: true })])).toContain(
      'Koden brukes av flere poster',
    )
  })

  it('tåler en tom liste, med overskriftene i behold', () => {
    expect(linjer(tilCsv([]))).toHaveLength(1)
  })
})

describe('PDF-en', () => {
  const tekst = (bytes: Uint8Array) =>
    new TextDecoder('latin1').decode(bytes)

  it('skriver tittelen i dokumentinfoen så tankestreken overlever', () => {
    // Dokumentinfoen leses ikke som WinAnsi slik sidene gjør. Som UTF-16 med
    // byterekkefølgemerke tolkes den likt av alle lesere.
    const ut = tekst(pdfBytes([rad()], NAVN))
    const heks = ut.match(/\/Title <([0-9A-F]+)>/)![1]
    expect(heks.startsWith('FEFF')).toBe(true)
    const tittel = heks
      .slice(4)
      .match(/.{4}/g)!
      .map((h) => String.fromCharCode(parseInt(h, 16)))
      .join('')
    expect(tittel).toContain('—')
    expect(tittel).toContain('Sommercup')
  })

  it('skriver en fil som leseren kjenner igjen', () => {
    const ut = tekst(pdfBytes([rad()], NAVN))
    expect(ut.startsWith('%PDF-1.4')).toBe(true)
    expect(ut.trimEnd().endsWith('%%EOF')).toBe(true)
  })

  it('har en kryssreferansetabell som peker på hvert objekt', () => {
    // Tabellen er det som gjør en PDF til en PDF framfor en tekstfil, og et
    // tilbud som peker feil gir en fil ingen leser åpner.
    const bytes = pdfBytes([rad()], NAVN)
    const ut = tekst(bytes)
    const startxref = Number(ut.match(/startxref\n(\d+)/)![1])
    expect(ut.slice(startxref, startxref + 4)).toBe('xref')

    const antall = Number(ut.match(/xref\n0 (\d+)/)![1])
    const forskyvninger = [...ut.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) =>
      Number(m[1]),
    )
    expect(forskyvninger).toHaveLength(antall - 1)
    forskyvninger.forEach((f, i) => {
      expect(ut.slice(f, f + String(i + 1).length + 6)).toBe(`${i + 1} 0 obj`)
    })
  })

  it('tar med tittelen og løpsdatoen på arket', () => {
    const ut = tekst(pdfBytes([rad()], NAVN))
    expect(ut).toContain('Sommercup #4 ')
    expect(ut).toContain('14.08.2026')
  })

  it('summerer nederst det bilen skal ha med', () => {
    const ut = tekst(
      pdfBytes([rad({ enheter: 2, stativ: true }), rad({ controlId: 'c2' })], NAVN),
    )
    expect(ut).toContain('3 stemplingsenheter')
    expect(ut).toContain('1 med stativ eller fot')
  })

  it('forklarer utropstegnet i kodekolonnen', () => {
    // Den som leser papiret har ikke appen foran seg.
    const ut = tekst(pdfBytes([rad({ duplikat: true })], NAVN))
    expect(ut).toContain('samme kode flere steder: 31')
  })

  it('siterer parenteser, så resten av dokumentet ikke blir søppel', () => {
    const ut = tekst(
      pdfBytes([rad({ beskrivelse: 'Stein (den store)' })], NAVN),
    )
    expect(ut).toContain('Stein \\(den store\\)')
  })

  it('skriver æ, ø og å slik leseren forventer dem', () => {
    // Latin-1 og WinAnsi er like for de nordiske bokstavene, og det er det som
    // gjør at de kan skrives rett ut uten en fontbeskrivelse.
    const ut = tekst(pdfBytes([rad({ beskrivelse: 'Søndre myrkål' })], NAVN))
    expect(ut).toContain('Søndre myrkål')
  })

  it('deler lange lister på flere sider, med overskriftene på hver', () => {
    const mange = Array.from({ length: 120 }, (_, i) =>
      rad({ controlId: `c${i}`, kode: String(31 + i) }),
    )
    const ut = tekst(pdfBytes(mange, NAVN))
    const sider = Number(ut.match(/\/Count (\d+)/)![1])

    expect(sider).toBeGreaterThan(1)
    expect([...ut.matchAll(/Beskrivelse/g)]).toHaveLength(sider)
    expect(ut).toContain('Side 1 av ')
  })

  it('lager en gyldig fil også uten poster', () => {
    const ut = tekst(pdfBytes([], NAVN))
    expect(ut).toContain('/Count 1')
    expect(ut.trimEnd().endsWith('%%EOF')).toBe(true)
  })
})

describe('filnavn og datoer', () => {
  it('bygger navnet av dato og arrangement, som versjonsfilene', () => {
    expect(oversiktFilnavn(NAVN, '.csv')).toBe(
      '2026-08-14 Sommercup 4 postoversikt.csv',
    )
  })

  it('skriver datoen slik den leses i Norge', () => {
    expect(norskDato('2026-08-14')).toBe('14.08.2026')
  })

  it('skriver tidspunktet i enhetens egen tidssone', () => {
    // Klokkeslettet skal stemme med den som satte ut posten, ikke med UTC.
    const d = new Date('2026-06-12T14:22:00.000Z')
    const ventet = `${String(d.getDate()).padStart(2, '0')}.${String(
      d.getMonth() + 1,
    ).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes(),
    ).padStart(2, '0')}`
    expect(norskTid('2026-06-12T14:22:00.000Z')).toBe(ventet)
  })

  it('lar et tidspunkt vi ikke skjønner bli tomt', () => {
    expect(norskTid('ikke en dato')).toBe('')
  })
})

describe('lastNedFil', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('holder fila i live mens nettleseren spør hvor den skal lagres', () => {
    vi.useFakeTimers()
    const lag = vi.fn(() => 'blob:fil')
    const slipp = vi.fn()
    // jsdom har ikke createObjectURL.
    Object.assign(URL, { createObjectURL: lag, revokeObjectURL: slipp })
    const klikk = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.isConnected).toBe(true)
      expect(this.download).toBe('kart.pdf')
    })

    lastNedFil(new Blob(['x']), 'kart.pdf')

    expect(klikk).toHaveBeenCalledTimes(1)
    expect(document.querySelector('a[download]')).toBeNull()
    // Vivaldi henter ikke fila før «Lagre» er trykket; det kan ta en stund.
    vi.advanceTimersByTime(60_000)
    expect(slipp).not.toHaveBeenCalled()
    vi.advanceTimersByTime(10 * 60_000)
    expect(slipp).toHaveBeenCalledWith('blob:fil')
  })
})
