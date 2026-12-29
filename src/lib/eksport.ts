/**
 * Postoversikten ut av appen: som regneark og som PDF — og nedlastingen alle
 * eksportene går gjennom.
 *
 * De to formatene svarer på hver sin ting. Regnearket er til den som skal
 * regne videre — sortere på status, legge sammen bukkene, lime inn i lista
 * over enheter som skal programmeres. PDF-en er til den som skal ha lista på
 * papir i bilen, der en telefon i regnet er en dårlig leseplass.
 *
 * Begge bygges av de samme radene, se lib/postoversikt.ts. Det er med vilje:
 * to bygg fra samme kilde kan ikke si forskjellige ting om hvor mange poster
 * som er satt ut.
 *
 * GPX-fila bygges i lib/gpx.ts og versjonsfilene ligger ferdige i lageret,
 * men alle fire havner i nedlastingsmappa gjennom `lastNedFil` her.
 */

import { tabellPdf, type PdfKolonne } from './pdf'
import { oppsummer, type OversiktRad } from './postoversikt'
import { fileNameSafe, medDato, type EventNaming } from './revisions'

/**
 * Kolonneskille i regneark for norsk oppsett.
 *
 * Semikolon, ikke komma: Excel med norsk landinnstilling leser komma som
 * desimaltegn, og en fil med komma havner i én kolonne. Det er ikke en detalj
 * for den som får fila og bare ser rot.
 */
const SKILLE = ';'

/**
 * Rader som tekst, én linje per post.
 *
 * Antallet enheter står alltid, også når det er én: dette er kolonnen man
 * legger sammen, og et tomt felt i en sum leses som null. Stativ er derimot en
 * avkryssing, og der sier et tomt felt nettopp det det skal.
 */
function celler(rad: OversiktRad): string[] {
  return [
    rad.kode,
    rad.varKode ?? '',
    rad.løyper.join(', '),
    rad.beskrivelse,
    rad.statusTekst,
    String(rad.enheter),
    rad.stativ ? 'Ja' : '',
    rad.tagger.join(', '),
    rad.gjøremål.filter((g) => !g.ordnet).map((g) => g.navn).join(', '),
    rad.av ?? '',
    rad.når ? norskTid(rad.når) : '',
    rad.åpne > 0 ? String(rad.åpne) : '',
    rad.notat.join(' · '),
    rad.duplikat ? 'Koden brukes av flere poster' : '',
  ]
}

const OVERSKRIFTER = [
  'Kode',
  'Var kode',
  'Løyper',
  'Beskrivelse',
  'Status',
  'Stemplingsenheter',
  'Stativ eller fot',
  'Tagger',
  'Må ordnes',
  'Sist endret av',
  'Sist endret',
  'Åpne kommentarer',
  'Notat',
  'Merknad',
]

/**
 * Hele oversikten som en CSV-fil.
 *
 * Linjeskiftet er CR LF, som er det regneark venter seg — og som er det eneste
 * som virker likt i Excel på Windows og på Mac.
 */
export function tilCsv(rader: OversiktRad[]): string {
  return tabellTilCsv([OVERSKRIFTER, ...rader.map(celler)])
}

/** En hvilken som helst tabell som CSV, skrevet som oversikten. Overskriften er første rad. */
export function tabellTilCsv(rader: readonly (readonly string[])[]): string {
  return `${rader.map((rad) => rad.map(csvFelt).join(SKILLE)).join('\r\n')}\r\n`
}

/**
 * Ett felt, sitert når det må være det.
 *
 * En postbeskrivelse kan inneholde både semikolon og anførselstegn, og et
 * notat kan inneholde linjeskift. Uten sitering ville en enkelt post kunne
 * skyve resten av fila ut av stilling.
 */
function csvFelt(verdi: string): string {
  // Et felt som begynner med =, +, - eller @ leser Excel som en formel: et
  // notat som «-5 m fra stien» kommer ut som #NAVN?. Et mellomrom foran gjør
  // det til tekst igjen. Rene tall får stå — «-3» skal fortsatt kunne summeres.
  const trygg =
    /^[=+\-@\t\r]/.test(verdi) && !/^[+-]?\d+([.,]\d+)?$/.test(verdi)
      ? ` ${verdi}`
      : verdi
  if (!/[";\r\n]/.test(trygg)) return trygg
  return `"${trygg.replace(/"/g, '""')}"`
}

/**
 * CSV-en som en blob, med byterekkefølgemerke.
 *
 * Merket er det som gjør at Excel leser fila som UTF-8. Uten det blir «Løype»
 * til «LÃ¸ype», og det er nok til at fila ser ødelagt ut for den som får den.
 */
export function csvBlob(rader: OversiktRad[]): Blob {
  return somCsvBlob(tilCsv(rader))
}

/** Som `csvBlob`, for en hvilken som helst tabell. */
export function tabellBlob(rader: readonly (readonly string[])[]): Blob {
  return somCsvBlob(tabellTilCsv(rader))
}

function somCsvBlob(csv: string): Blob {
  return new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
}

/** Kolonnene i PDF-en, i punkt. Til sammen bredden på et liggende A4 minus marg. */
const PDF_KOLONNER: PdfKolonne[] = [
  { navn: 'Kode', bredde: 42 },
  { navn: 'Løyper', bredde: 88 },
  // Bredden rollekolonnen hadde er lagt her og på kommentarene: hva slags post
  // det er, står i koden — S1 og F1 for start og mål, se `kortKode` i
  // lib/control.ts.
  { navn: 'Beskrivelse', bredde: 214 },
  { navn: 'Status', bredde: 82 },
  { navn: 'Enheter', bredde: 42, høyre: true },
  { navn: 'Stativ', bredde: 38 },
  // Bred nok til navn, dato og klokkeslett: et tidspunkt som ender i «16:…»
  // svarer ikke på spørsmålet man stilte.
  { navn: 'Sist endret', bredde: 132 },
  { navn: 'Tagger, kommentarer og notat', bredde: 140 },
]

export function pdfBlob(rader: OversiktRad[], event: EventNaming): Blob {
  return new Blob([pdfBytes(rader, event) as BlobPart], {
    type: 'application/pdf',
  })
}

export function pdfBytes(
  rader: OversiktRad[],
  event: EventNaming,
): Uint8Array {
  const sum = oppsummer(rader)

  return tabellPdf({
    tittel: `${event.title} — postoversikt`,
    undertittel: `Løpsdato ${norskDato(event.eventDate)}`,
    kolonner: PDF_KOLONNER,
    rader: rader.map((rad) => [
      rad.duplikat ? `${rad.kode} !` : rad.kode,
      rad.løyper.join(', '),
      rad.beskrivelse,
      rad.statusTekst,
      String(rad.enheter),
      rad.stativ ? 'Ja' : '',
      [rad.av, rad.når ? norskTid(rad.når) : ''].filter(Boolean).join(' '),
      [
        ...rad.tagger.map((t) =>
          rad.gjøremål.some((g) => g.navn === t && g.ordnet) ? `${t} (ordnet)` : t,
        ),
        rad.åpne > 0 ? `${rad.åpne} åpne` : '',
        ...rad.notat,
      ]
        .filter(Boolean)
        .join(' · '),
    ]),
    bunntekst: bunntekst(sum),
  })
}

function bunntekst(sum: ReturnType<typeof oppsummer>): string {
  const deler = [
    `${sum.poster} poster`,
    `${sum.utsatt} satt ut`,
    // Null når postene er merkebånd, og da er det ikke noe å pakke.
    ...(sum.enheter > 0 ? [`${sum.enheter} stemplingsenheter`] : []),
    `${sum.stativ} med stativ eller fot`,
  ]
  if (sum.gjøremål > 0) deler.push(`${sum.ordnet} av ${sum.gjøremål} gjøremål ordnet`)
  if (sum.åpne > 0) deler.push(`${sum.åpne} åpne kommentarer`)
  // Utropstegnet i kodekolonnen trenger en forklaring, og den hører hjemme på
  // arket — den som leser papiret har ikke appen foran seg.
  if (sum.duplikater.length > 0) {
    deler.push(`! samme kode flere steder: ${sum.duplikater.join(', ')}`)
  }
  return deler.join(' · ')
}

/**
 * Legger en blob i nedlastingsmappa under et gitt navn.
 *
 * Alle eksportene deler denne, slik at en fil som er bygget riktig ikke kan
 * bli borte på veien ut av ulike grunner ett sted til.
 */
export function lastNedFil(blob: Blob, navn: string): void {
  const fil = delbarFil(blob, navn)
  if (fil) {
    void delFil(fil)
    return
  }
  lastNedMedLenke(blob, navn)
}

/**
 * Fila slik den kan gis til delingsarket, på iPhone og iPad. Der åpner en
 * lenke til en blob fila i en visning framfor å lagre den, og i appen lagt
 * til på Hjem-skjermen ender det med «WebKitBlobResource»-feil. Delingsarket
 * har «Arkiver i Filer», utskrift og AirDrop. Andre steder lastes fila ned.
 */
function delbarFil(blob: Blob, navn: string): File | null {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return null
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  if (!ios || typeof File !== 'function') return null
  const fil = new File([blob], navn, { type: blob.type || 'application/octet-stream' })
  try {
    return navigator.canShare?.({ files: [fil] }) ? fil : null
  } catch {
    return null
  }
}

/**
 * Åpner delingsarket med fila. Det krever et trykk rett før, og en fil som
 * har tatt tid å lage (en PDF), har mistet trykket: da spør en linje nederst
 * om å lagre, og trykket der åpner arket.
 */
async function delFil(fil: File): Promise<void> {
  try {
    await navigator.share({ files: [fil] })
  } catch (feil) {
    const navn = (feil as { name?: string } | null)?.name
    // Brukeren lukket arket.
    if (navn === 'AbortError') return
    if (navn === 'NotAllowedError') visLagrelinje(fil)
    else lastNedMedLenke(fil, fil.name)
  }
}

/** Linja «Fila er klar» med en knapp som åpner delingsarket, se `delFil`. */
function visLagrelinje(fil: File): void {
  document.querySelector('.lagrelinje')?.remove()
  const linje = document.createElement('div')
  linje.className = 'lagrelinje'
  linje.setAttribute('role', 'alertdialog')
  linje.setAttribute('aria-label', 'Fila er klar')
  const tekst = document.createElement('span')
  tekst.textContent = fil.name
  const lagre = document.createElement('button')
  lagre.type = 'button'
  lagre.className = 'primar'
  lagre.textContent = 'Lagre fila'
  lagre.addEventListener('click', () => {
    linje.remove()
    void delFil(fil)
  })
  const lukk = document.createElement('button')
  lukk.type = 'button'
  lukk.textContent = 'Lukk'
  lukk.addEventListener('click', () => linje.remove())
  linje.append(tekst, lagre, lukk)
  document.body.append(linje)
  lagre.focus()
}

function lastNedMedLenke(blob: Blob, navn: string): void {
  const url = URL.createObjectURL(blob)
  const lenke = document.createElement('a')
  lenke.href = url
  lenke.download = navn
  lenke.hidden = true
  // Firefox laster bare ned fra en lenke som står i dokumentet.
  document.body.append(lenke)
  lenke.click()
  lenke.remove()
  // Adressen må leve til nettleseren faktisk har hentet fila, og det er ikke
  // nødvendigvis med en gang: Vivaldi (og Chrome med «Spør hvor filen skal
  // lagres») spør først, og henter ikke blobben før brukeren har trykket
  // «Lagre». Ble adressen trukket tilbake mens dialogen sto åpen, meldte
  // nettleseren fila som lastet ned, men ingenting havnet i mappa. Uten
  // opprydding ville fila ligge i minnet så lenge fanen er åpen, så den
  // slippes likevel — etter så lang tid at ingen står i dialogen ennå.
  setTimeout(() => URL.revokeObjectURL(url), FRIGI_ETTER_MS)
}

/** Hvor lenge en nedlastet fil holdes i minnet, se `lastNedFil`. */
const FRIGI_ETTER_MS = 10 * 60_000

/** Filnavnet oversikten lastes ned under, i samme form som versjonsfilene. */
export function oversiktFilnavn(event: EventNaming, endelse: string): string {
  return `${medDato(event.eventDate, fileNameSafe(event.title))} postoversikt${endelse}`
}

/** «12.06.2026 14:22» — tidspunktet slik det leses i Norge. */
export function norskTid(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${norskDato(d)} ${to(d.getHours())}:${to(d.getMinutes())}`
}

/** «12.06.2026». Tar både en dato og en `ÅÅÅÅ-MM-DD`-streng. */
export function norskDato(dato: Date | string): string {
  if (typeof dato === 'string') {
    const [år, måned, dag] = dato.split('-')
    return år && måned && dag ? `${dag}.${måned}.${år}` : dato
  }
  return `${to(dato.getDate())}.${to(dato.getMonth() + 1)}.${dato.getFullYear()}`
}

function to(v: number): string {
  return String(v).padStart(2, '0')
}
