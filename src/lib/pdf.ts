/**
 * En liten PDF-skriver, akkurat stor nok til en tabell.
 *
 * Appen har ingen avhengigheter til dette, og skal ikke få det: et
 * PDF-bibliotek er hundrevis av kilobyte som må lastes ned av en telefon i
 * skogkanten, for å skrive et dokument som består av streker og tekst i én
 * font. Formatet er dessuten enkelt nok i den enden vi trenger — en side er en
 * strøm av tegneoperasjoner, og de fjorten standardfontene ligger i leseren.
 *
 * Det som skrives her er derfor bevisst snevert: A4, Helvetica, en tabell med
 * faste kolonner. Trengs det mer en dag, er det bedre å utvide dette med vitende
 * vilje enn å dra inn et bibliotek for å få kursiv.
 */

/** Én kolonne i tabellen. Bredden er i punkt, som resten av PDF-en. */
export interface PdfKolonne {
  navn: string
  bredde: number
  /** Tall leses lettere høyrestilt, mot hverandre. */
  høyre?: boolean
}

export interface PdfTabell {
  tittel: string
  /** Linja under tittelen: hvem, når, hvilken utgave. */
  undertittel?: string
  kolonner: PdfKolonne[]
  rader: string[][]
  /** Står nederst på siste side, til sammendrag. */
  bunntekst?: string
  /** Liggende som standard: en tabell er bredere enn den er høy. */
  stående?: boolean
}

/** A4 i punkt, som er PDF-ens egen enhet (1/72 tomme). */
const A4_KORT = 595.28
const A4_LANG = 841.89
const MARG = 32

const TITTEL_STØRRELSE = 14
const TEKST_STØRRELSE = 8
const RADHØYDE = 13
const CELLEMARG = 3

/**
 * Hvor bred en bokstav er, som andel av skriftstørrelsen.
 *
 * En ekte oppmåling ville krevd bredetabellen for Helvetica — 256 tall som
 * ellers ikke brukes til noe. Dette er gjennomsnittet for vanlig norsk tekst,
 * og brukes bare til å kutte tekst som uansett ikke får plass. Cellene klippes
 * i tillegg med en klippebane, så et anslag som bommer gir en avkortet tekst,
 * ikke en tabell som renner over i nabokolonnen.
 */
const BOKSTAVBREDDE = 0.52

/** Bygger PDF-en som bytes, klar til å lastes ned. */
export function tabellPdf(tabell: PdfTabell): Uint8Array {
  const bredde = tabell.stående ? A4_KORT : A4_LANG
  const høyde = tabell.stående ? A4_LANG : A4_KORT

  const sider = sideinndeling(tabell, høyde)
  const objekter: Uint8Array[] = []

  // 1 katalog, 2 sidetre, 3 og 4 fontene, 5 dokumentinfo. Sidene og strømmene
  // deres kommer etter, to objekter per side.
  const førsteSide = 6
  const sideIder = sider.map((_, i) => førsteSide + i * 2)

  objekter.push(bytes('<< /Type /Catalog /Pages 2 0 R >>'))
  objekter.push(
    bytes(
      `<< /Type /Pages /Kids [${sideIder.map((n) => `${n} 0 R`).join(' ')}] /Count ${sider.length} >>`,
    ),
  )
  objekter.push(font('Helvetica'))
  objekter.push(font('Helvetica-Bold'))
  objekter.push(
    bytes(
      `<< /Title ${utf16Heks(tabell.tittel)} /Producer (Loypelegging) >>`,
    ),
  )

  sider.forEach((rader, i) => {
    const innhold = tegneside(tabell, rader, {
      bredde,
      høyde,
      sidetall: i + 1,
      sider: sider.length,
      sisteSide: i === sider.length - 1,
    })
    const strøm = bytes(innhold)
    objekter.push(
      bytes(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${tall(bredde)} ${tall(høyde)}]` +
          ` /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${sideIder[i] + 1} 0 R >>`,
      ),
    )
    objekter.push(
      slåSammen([
        bytes(`<< /Length ${strøm.length} >>\nstream\n`),
        strøm,
        bytes('\nendstream'),
      ]),
    )
  })

  return settSammenFil(objekter)
}

function font(navn: string): Uint8Array {
  return bytes(
    `<< /Type /Font /Subtype /Type1 /BaseFont /${navn} /Encoding /WinAnsiEncoding >>`,
  )
}

/**
 * Deler radene på sider.
 *
 * Overskriftsraden gjentas på hver side. En tabell der man må bla tilbake til
 * side én for å vite hvilken kolonne man leser, er en tabell ingen bruker i
 * skogen — og denne skrives nettopp ut for å tas med ut.
 */
function sideinndeling(tabell: PdfTabell, høyde: number): string[][][] {
  const tilgjengelig = høyde - MARG * 2 - toppHøyde(tabell) - RADHØYDE
  const perSide = Math.max(1, Math.floor(tilgjengelig / RADHØYDE))

  if (tabell.rader.length === 0) return [[]]
  const sider: string[][][] = []
  for (let i = 0; i < tabell.rader.length; i += perSide) {
    sider.push(tabell.rader.slice(i, i + perSide))
  }
  return sider
}

/** Høyden tittel, undertittel og kolonneoverskrifter tar øverst. */
function toppHøyde(tabell: PdfTabell): number {
  return TITTEL_STØRRELSE + (tabell.undertittel ? 14 : 0) + 12 + RADHØYDE
}

function tegneside(
  tabell: PdfTabell,
  rader: string[][],
  side: {
    bredde: number
    høyde: number
    sidetall: number
    sider: number
    sisteSide: boolean
  },
): string {
  const ut: string[] = []
  let y = side.høyde - MARG - TITTEL_STØRRELSE

  ut.push(tekst(tabell.tittel, MARG, y, TITTEL_STØRRELSE, true))
  if (tabell.undertittel) {
    y -= 14
    ut.push(tekst(tabell.undertittel, MARG, y, TEKST_STØRRELSE + 1, false, GRÅ))
  }

  // Sidetallet står øverst til høyre, der man leter etter det i en bunke ark.
  if (side.sider > 1) {
    const merke = `Side ${side.sidetall} av ${side.sider}`
    ut.push(
      tekst(
        merke,
        side.bredde - MARG - bredden(merke, TEKST_STØRRELSE),
        side.høyde - MARG - TITTEL_STØRRELSE,
        TEKST_STØRRELSE,
        false,
        GRÅ,
      ),
    )
  }

  y -= 12 + RADHØYDE
  ut.push(rad(tabell.kolonner, tabell.kolonner.map((k) => k.navn), y, true))
  ut.push(strek(MARG, y - 3, MARG + samletBredde(tabell.kolonner), y - 3))

  for (const r of rader) {
    y -= RADHØYDE
    ut.push(rad(tabell.kolonner, r, y, false))
  }

  if (tabell.bunntekst && side.sisteSide) {
    y -= RADHØYDE + 4
    ut.push(strek(MARG, y + RADHØYDE - 3, MARG + samletBredde(tabell.kolonner), y + RADHØYDE - 3))
    ut.push(tekst(tabell.bunntekst, MARG, y, TEKST_STØRRELSE + 1, true))
  }

  return ut.join('\n')
}

const GRÅ = 0.4

function rad(
  kolonner: PdfKolonne[],
  verdier: string[],
  y: number,
  fet: boolean,
): string {
  const ut: string[] = []
  let x = MARG
  kolonner.forEach((kolonne, i) => {
    const innhold = verdier[i] ?? ''
    const plass = kolonne.bredde - CELLEMARG * 2
    const kuttet = kutt(innhold, plass, TEKST_STØRRELSE)
    const tekstX = kolonne.høyre
      ? x + kolonne.bredde - CELLEMARG - bredden(kuttet, TEKST_STØRRELSE)
      : x + CELLEMARG
    // Klippebanen gjør at et anslag som bommer gir avkortet tekst framfor en
    // kolonne som renner inn i nabokolonnen.
    ut.push(
      `q ${tall(x)} ${tall(y - 3)} ${tall(kolonne.bredde)} ${tall(RADHØYDE)} re W n`,
      tekst(kuttet, tekstX, y, TEKST_STØRRELSE, fet),
      'Q',
    )
    x += kolonne.bredde
  })
  return ut.join('\n')
}

function tekst(
  innhold: string,
  x: number,
  y: number,
  størrelse: number,
  fet = false,
  grå?: number,
): string {
  const farge = grå === undefined ? '0 g' : `${grå} g`
  return (
    `BT ${farge} /${fet ? 'F2' : 'F1'} ${tall(størrelse)} Tf ` +
    `${tall(x)} ${tall(y)} Td (${escapeTekst(innhold)}) Tj ET`
  )
}

function strek(x1: number, y1: number, x2: number, y2: number): string {
  return `0.5 w 0.6 G ${tall(x1)} ${tall(y1)} m ${tall(x2)} ${tall(y2)} l S`
}

function samletBredde(kolonner: PdfKolonne[]): number {
  return kolonner.reduce((sum, k) => sum + k.bredde, 0)
}

function bredden(innhold: string, størrelse: number): number {
  return innhold.length * størrelse * BOKSTAVBREDDE
}

/** Kutter teksten der den ikke får plass, med tre prikker som sier fra. */
export function kutt(innhold: string, plass: number, størrelse: number): string {
  const tegn = Math.floor(plass / (størrelse * BOKSTAVBREDDE))
  if (tegn <= 0) return ''
  if (innhold.length <= tegn) return innhold
  return `${innhold.slice(0, Math.max(0, tegn - 1))}…`
}

/** Ett desimal er nok i et dokument som måles i punkt, og gir mindre fil. */
function tall(v: number): string {
  return String(Math.round(v * 10) / 10)
}

/**
 * Tegn som må siteres inne i en PDF-streng.
 *
 * Parentesene avgrenser strengen, og en ubalansert parentes i et løpsnavn ville
 * gjort resten av dokumentet til søppel.
 */
function escapeTekst(innhold: string): string {
  return innhold.replace(/([\\()])/g, '\\$1')
}

/**
 * Tegnene WinAnsi legger et annet sted enn Latin-1.
 *
 * De øvrige nordiske tegnene ligger likt i de to, så æ, ø og å trenger ingen
 * oversetting. Det gjør derimot anførselstegnene og tankestreken, som står i
 * nesten hver eneste tekst appen skriver.
 */
/**
 * En tekst til dokumentinfoen, som UTF-16 med byterekkefølgemerke.
 *
 * Tekst i dokumentinfoen leses ikke som WinAnsi slik sidene gjør, men som
 * PDFDocEncoding — der tankestreken i «… — postoversikt» ligger et annet sted,
 * og tittellinja i leseren viste «Š». UTF-16 er den ene formen alle lesere
 * tolker likt.
 */
function utf16Heks(tekst: string): string {
  let heks = 'FEFF'
  for (let i = 0; i < tekst.length; i++) {
    heks += tekst.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()
  }
  return `<${heks}>`
}

const WINANSI: Record<string, number> = {
  '€': 0x80,
  '‚': 0x82,
  '„': 0x84,
  '…': 0x85,
  '†': 0x86,
  '‡': 0x87,
  '‰': 0x89,
  '‹': 0x8b,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '™': 0x99,
  '›': 0x9b,
  // Bokstavene med hake og sammenskrivingene, som står i navn.
  'Š': 0x8a,
  'Œ': 0x8c,
  'Ž': 0x8e,
  'š': 0x9a,
  'œ': 0x9c,
  'ž': 0x9e,
  'Ÿ': 0x9f,
}

/**
 * Gjør en tekst om til bytes slik PDF-en forventer dem.
 *
 * Tegn som hverken WinAnsi eller Latin-1 har, blir et spørsmålstegn. Det er
 * ærligere enn å droppe dem: en tom plass i en tabell leses som at det ikke sto
 * noe der.
 */
export function bytes(innhold: string): Uint8Array {
  const ut = new Uint8Array(innhold.length)
  for (let i = 0; i < innhold.length; i++) {
    const tegn = innhold[i]
    const kode = WINANSI[tegn] ?? innhold.charCodeAt(i)
    ut[i] = kode <= 0xff ? kode : 0x3f
  }
  return ut
}

function slåSammen(deler: Uint8Array[]): Uint8Array {
  const ut = new Uint8Array(deler.reduce((sum, d) => sum + d.length, 0))
  let i = 0
  for (const del of deler) {
    ut.set(del, i)
    i += del.length
  }
  return ut
}

/**
 * Legger objektene etter hverandre og skriver kryssreferansetabellen.
 *
 * Tabellen er det som gjør en PDF til en PDF framfor en tekstfil: den sier hvor
 * i fila hvert objekt begynner, som byteforskyvning på nøyaktig ti siffer. Den
 * må derfor bygges mens fila settes sammen, ikke etterpå.
 */
function settSammenFil(objekter: Uint8Array[]): Uint8Array {
  const deler: Uint8Array[] = []
  const forskyvninger: number[] = []
  let lengde = 0

  const legg = (del: Uint8Array) => {
    deler.push(del)
    lengde += del.length
  }

  legg(bytes('%PDF-1.4\n'))
  // Et binært merke i kommentaren sier til det som håndterer fila at den ikke
  // er ren tekst, slik at ingen finner på å rette linjeskiftene i den.
  legg(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  objekter.forEach((objekt, i) => {
    forskyvninger.push(lengde)
    legg(bytes(`${i + 1} 0 obj\n`))
    legg(objekt)
    legg(bytes('\nendobj\n'))
  })

  const xref = lengde
  const antall = objekter.length + 1
  const linjer = ['xref', `0 ${antall}`, '0000000000 65535 f ']
  for (const f of forskyvninger) {
    linjer.push(`${String(f).padStart(10, '0')} 00000 n `)
  }
  legg(bytes(`${linjer.join('\n')}\n`))
  legg(
    bytes(
      `trailer\n<< /Size ${antall} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
    ),
  )

  return slåSammen(deler)
}
