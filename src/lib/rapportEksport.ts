/**
 * CSV- og PDF-eksport for løypeleggerens rapporter: kvalitetskontroll,
 * løypeoversikt, post-/strekkbelastning og postmatrise.
 *
 * Bruker samme norske CSV-format (semikolon, UTF-8 BOM, CRLF, formelvern) som
 * `lib/eksport.ts` og samme lette tabell-PDF-skriver (`lib/pdf.ts`).
 */

import { målestokkTekst } from './kartnorm'
import { tabellPdf, type PdfKolonne } from './pdf'
import type {
  Belastningsrapport,
  FunnAlvor,
  Kvalitetsfunn,
  LøypeoversiktRapport,
  PostmatriseRapport,
} from './rapporter'

const SKILLE = ';'

function csvFelt(verdi: string): string {
  const trygg =
    /^[=+\-@]/.test(verdi) && !/^[+-]?\d+([.,]\d+)?$/.test(verdi)
      ? ` ${verdi}`
      : verdi
  if (!/[";\r\n]/.test(trygg)) return trygg
  return `"${trygg.replace(/"/g, '""')}"`
}

function lagCsv(overskrifter: string[], rader: string[][]): string {
  const linjer = [overskrifter, ...rader].map((rad) => rad.map(csvFelt).join(SKILLE))
  return `${linjer.join('\r\n')}\r\n`
}

export function rapportCsvBlob(csv: string): Blob {
  return new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
}

export function rapportPdfBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}

const ALVOR_TEKST: Record<FunnAlvor, string> = {
  feil: 'Feil',
  advarsel: 'Advarsel',
  info: 'Info',
}

function formaterKm(meter: number): string {
  return `${(meter / 1000).toFixed(2).replace('.', ',')} km`
}

function formaterMeter(meter: number): string {
  return `${Math.round(meter)} m`
}

// ---------------------------------------------------------------------------
// 1. Kvalitetskontroll
// ---------------------------------------------------------------------------

export function kvalitetskontrollCsv(funn: Kvalitetsfunn[]): string {
  return lagCsv(
    ['Alvor', 'Kategori', 'Funn', 'Detalj'],
    funn.map((f) => [ALVOR_TEKST[f.alvor], f.kategori, f.tittel, f.detalj]),
  )
}

export function kvalitetskontrollPdf(tittel: string, funn: Kvalitetsfunn[]): Uint8Array {
  const feil = funn.filter((f) => f.alvor === 'feil').length
  const advarsler = funn.filter((f) => f.alvor === 'advarsel').length
  const info = funn.filter((f) => f.alvor === 'info').length
  const kolonner: PdfKolonne[] = [
    { navn: 'Alvor', bredde: 58 },
    { navn: 'Funn', bredde: 290 },
    { navn: 'Detalj', bredde: 429 },
  ]
  return tabellPdf({
    tittel: `Kvalitetskontroll — ${tittel}`,
    undertittel: `${feil} feil · ${advarsler} advarsler · ${info} merknader`,
    kolonner,
    rader: funn.map((f) => [ALVOR_TEKST[f.alvor], f.tittel, f.detalj]),
    bunntekst: funn.length === 0 ? 'Ingen avvik funnet.' : `Totalt ${funn.length} funn.`,
  })
}

// ---------------------------------------------------------------------------
// 2. Løypeoversikt
// ---------------------------------------------------------------------------

export function løypeoversiktCsv(rapport: LøypeoversiktRapport): string {
  return lagCsv(
    [
      'Løype',
      'Undertittel / klasser',
      'Poster',
      'Lengde (m)',
      'Min lengde (m)',
      'Maks lengde (m)',
      'Stigning (m)',
      'Snitt strekk (m)',
      'Korteste strekk (m)',
      'Lengste strekk (m)',
      'Deler',
      'Varianter',
      'Målestokk',
    ],
    rapport.rader.map((r) => [
      r.navn,
      r.undertittel ?? '',
      String(r.poster),
      String(r.lengdeM),
      r.minLengdeM !== undefined ? String(r.minLengdeM) : '',
      r.maksLengdeM !== undefined ? String(r.maksLengdeM) : '',
      r.stigningM !== undefined ? String(r.stigningM) : '',
      String(r.snittStrekkM),
      String(r.kortesteStrekkM),
      String(r.lengsteStrekkM),
      String(r.deler),
      r.varianter > 0 ? String(r.varianter) : '',
      målestokkTekst(r.målestokk),
    ]),
  )
}

export function løypeoversiktPdf(tittel: string, rapport: LøypeoversiktRapport): Uint8Array {
  const kolonner: PdfKolonne[] = [
    { navn: 'Løype', bredde: 115 },
    { navn: 'Klasser', bredde: 115 },
    { navn: 'Poster', bredde: 45, høyre: true },
    { navn: 'Lengde', bredde: 85, høyre: true },
    { navn: 'Stign.', bredde: 48, høyre: true },
    { navn: 'Snitt', bredde: 58, høyre: true },
    { navn: 'Korteste', bredde: 62, høyre: true },
    { navn: 'Lengste', bredde: 62, høyre: true },
    { navn: 'Del/Var', bredde: 65, høyre: true },
    { navn: 'Målestokk', bredde: 62, høyre: true },
  ]
  return tabellPdf({
    tittel: `Løypeoversikt — ${tittel}`,
    undertittel: `${rapport.totaltLøyper} løyper · ${rapport.unikePosterIBruk} unike poster i bruk (${rapport.ubruktePoster} ubrukte)`,
    kolonner,
    rader: rapport.rader.map((r) => {
      const lengdeTekst =
        r.minLengdeM !== undefined && r.maksLengdeM !== undefined
          ? `${(r.minLengdeM / 1000).toFixed(2)}–${(r.maksLengdeM / 1000).toFixed(2)} km`
          : formaterKm(r.lengdeM)
      const delVar: string[] = []
      if (r.deler > 1) delVar.push(`${r.deler} del.`)
      if (r.varianter > 0) delVar.push(`${r.varianter} var.`)
      return [
        r.navn,
        r.undertittel ?? '',
        String(r.poster),
        lengdeTekst,
        r.stigningM ? `${r.stigningM} m` : '–',
        formaterMeter(r.snittStrekkM),
        formaterMeter(r.kortesteStrekkM),
        formaterMeter(r.lengsteStrekkM),
        delVar.join(' / ') || '–',
        målestokkTekst(r.målestokk),
      ]
    }),
    bunntekst: `Totalt ${rapport.totaltLøyper} løyper, ${rapport.unikePosterIBruk} unike poster i bruk, ${rapport.totaltPostbesøk} postbesøk.`,
  })
}

// ---------------------------------------------------------------------------
// 3. Post- og strekkbelastning
// ---------------------------------------------------------------------------

export function postbelastningCsv(rapport: Belastningsrapport): string {
  const harDeltakere = rapport.poster.some((p) => p.deltakere !== undefined)
  const overskrifter = [
    'Kode',
    'Beskrivelse',
    'Antall løyper',
    ...(harDeltakere ? ['Forventet deltakere'] : []),
    'Løyper',
  ]
  return lagCsv(
    overskrifter,
    rapport.poster.map((p) => [
      p.kode,
      p.beskrivelse,
      String(p.antallLøyper),
      ...(harDeltakere ? [String(p.deltakere ?? 0)] : []),
      p.løyper.join(', '),
    ]),
  )
}

export function strekkbelastningCsv(rapport: Belastningsrapport): string {
  const harDeltakere = rapport.strekk.some((s) => s.deltakere !== undefined)
  const overskrifter = [
    'Fra',
    'Til',
    'Lengde (m)',
    'Antall løyper',
    ...(harDeltakere ? ['Forventet deltakere'] : []),
    'Løyper',
    'Motgående',
  ]
  return lagCsv(
    overskrifter,
    rapport.strekk.map((s) => [
      s.fraKode,
      s.tilKode,
      String(s.lengdeM),
      String(s.antallLøyper),
      ...(harDeltakere ? [String(s.deltakere ?? 0)] : []),
      s.løyper.join(', '),
      s.motgående ? `Ja (${s.motgåendeLøyper.join(', ')})` : '',
    ]),
  )
}

export function postbelastningPdf(tittel: string, rapport: Belastningsrapport): Uint8Array {
  const harDeltakere = rapport.poster.some((p) => p.deltakere !== undefined)
  const kolonner: PdfKolonne[] = [
    { navn: 'Kode', bredde: 52 },
    { navn: 'Beskrivelse', bredde: 210 },
    { navn: 'Løyper #', bredde: 58, høyre: true },
    ...(harDeltakere ? [{ navn: 'Deltakere', bredde: 66, høyre: true }] : []),
    { navn: 'Brukes i løyper', bredde: harDeltakere ? 391 : 457 },
  ]
  return tabellPdf({
    tittel: `Postbelastning — ${tittel}`,
    undertittel: `${rapport.poster.length} poster i bruk`,
    kolonner,
    rader: rapport.poster.map((p) => [
      p.kode,
      p.beskrivelse,
      String(p.antallLøyper),
      ...(harDeltakere ? [String(p.deltakere ?? 0)] : []),
      p.løyper.join(', '),
    ]),
  })
}

export function strekkbelastningPdf(tittel: string, rapport: Belastningsrapport): Uint8Array {
  const harDeltakere = rapport.strekk.some((s) => s.deltakere !== undefined)
  const kolonner: PdfKolonne[] = [
    { navn: 'Strekk', bredde: 86 },
    { navn: 'Lengde', bredde: 56, høyre: true },
    { navn: 'Løyper #', bredde: 54, høyre: true },
    ...(harDeltakere ? [{ navn: 'Deltakere', bredde: 62, høyre: true }] : []),
    { navn: 'Løyper', bredde: harDeltakere ? 319 : 381 },
    { navn: 'Motgående', bredde: 200 },
  ]
  return tabellPdf({
    tittel: `Strekkbelastning — ${tittel}`,
    undertittel: `${rapport.strekk.length} unike strekk · ${rapport.motgåendePar.length} motgående par`,
    kolonner,
    rader: rapport.strekk.map((s) => [
      `${s.fraKode} -> ${s.tilKode}`,
      formaterMeter(s.lengdeM),
      String(s.antallLøyper),
      ...(harDeltakere ? [String(s.deltakere ?? 0)] : []),
      s.løyper.join(', '),
      s.motgående ? `Møter: ${s.motgåendeLøyper.join(', ')}` : '',
    ]),
  })
}

// ---------------------------------------------------------------------------
// 4. Postmatrise (Control Cross-Reference)
// ---------------------------------------------------------------------------

export function postmatriseCsv(rapport: PostmatriseRapport): string {
  return lagCsv(
    ['Kode', 'Beskrivelse', 'Antall', ...rapport.løyper.map((l) => l.navn)],
    rapport.rader.map((r) => [
      r.kode,
      r.beskrivelse,
      String(r.antallLøyper),
      ...r.celler,
    ]),
  )
}

export function postmatrisePdf(tittel: string, rapport: PostmatriseRapport): Uint8Array {
  // Liggende A4 har 841.89 - 64 = 777.89 pt tilgjengelig bredde.
  const tilgjengelig = 776
  const kodeBredde = 44
  const antallBredde = 34
  const antallLøyper = Math.max(1, rapport.løyper.length)
  // Hvis det er få løyper, får beskrivelsen god plass; ved mange løyper krympes den.
  const beskBredde = antallLøyper <= 8 ? 160 : antallLøyper <= 14 ? 105 : 0
  const løypeBredde = Math.max(
    24,
    Math.floor((tilgjengelig - kodeBredde - antallBredde - beskBredde) / antallLøyper),
  )

  const kolonner: PdfKolonne[] = [
    { navn: 'Kode', bredde: kodeBredde },
    ...(beskBredde > 0 ? [{ navn: 'Beskrivelse', bredde: beskBredde }] : []),
    { navn: '#', bredde: antallBredde, høyre: true },
    ...rapport.løyper.map((l) => ({ navn: l.navn, bredde: løypeBredde, høyre: true })),
  ]

  return tabellPdf({
    tittel: `Postmatrise — ${tittel}`,
    undertittel: `${rapport.rader.length} poster × ${rapport.løyper.length} løyper`,
    kolonner,
    rader: rapport.rader.map((r) => [
      r.kode,
      ...(beskBredde > 0 ? [r.beskrivelse] : []),
      String(r.antallLøyper),
      ...r.celler,
    ]),
    bunntekst: 'Tall angir postnummer i løypa (S = start, M = mål, K = kartutdeling, B = kartbytte).',
  })
}
