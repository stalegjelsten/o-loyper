/**
 * Løse postbeskrivelser som vektor-PDF — slik Purple Pen lager dem til
 * utskrift og kutting før start.
 *
 * Hver løype får sine egne sider, med så mange striper side om side og under
 * hverandre som arket rommer, og med diskrete klippemerker i mellomrommene.
 * Er en løype høyere enn arket, brytes beskrivelsen automatisk i to eller
 * flere spalter så den aldri klippes av nederst.
 */
import { beskrivelsesark, type Beskrivelsesark } from '../beskrivelsesark'
import { variantLøype } from '../gafling'
import { delNavn, løypedeler } from '../loypedeler'
import type { Beskrivelsesmodus, Course, EventData } from '../types'
import { FLYTT, LINJE } from './bane'
import { skrivPdfSider, type Pdfside } from './pdfSkriver'
import { tegnSvg } from './svgTegner'
import { ENDE_BUTT, HJØRNE_GJÆRET, Tegneliste, type Farge } from './tegneliste'

export interface BeskrivelsesPdfLøype {
  /** Løypas id, eller `null` for «Alle poster». */
  løypeId: string | null
  /** Variantkode for en gaflet løype (f.eks. «AB»), eller `null`/utelatt. */
  variant?: string | null
  /** Delnummer for en flerdelt løype (0 = Del 1), eller `null`/utelatt for hele løypa. */
  del?: number | null
  /** Antall kopier, eller `'fyll'` for én full side med så mange striper som får plass. */
  kopier: number | 'fyll'
}

export interface BeskrivelsesPdfValg {
  løyper: BeskrivelsesPdfLøype[]
  /** Størrelsen på én rute i mm. IOF anbefaler 5–7 mm; 6 mm er standard. */
  ruteMm?: number
  /** Overstyrer visningsmodusen for alle løyper; utelatt følger hver løypes valg. */
  modus?: Beskrivelsesmodus
  /** Arkstørrelse i mm. Standard A4 stående (210 × 297 mm). */
  papir?: { bredde: number; høyde: number }
  /** Ytre marg på arket i mm. Standard 10 mm. */
  margMm?: number
  /** Mellomrom mellom stripene i mm. Standard 4 mm. */
  mellomromMm?: number
  /** Tegn tynne klippemerker rundt stripene for papirkutter. Standard true. */
  klippemerker?: boolean
}

export interface LøypePakking {
  løypeId: string | null
  navn: string
  ark: Beskrivelsesark
  spalter: number
  stripeBreddeMm: number
  stripeHøydeMm: number
  perRad: number
  raderPerSide: number
  perSide: number
  kopier: number
  sider: number
}

export interface BeskrivelsesOppsett {
  papir: { bredde: number; høyde: number }
  ruteMm: number
  margMm: number
  mellomromMm: number
  klippemerker: boolean
  perLøype: LøypePakking[]
  siderTotalt: number
  striperTotalt: number
}

const STANDARD_PAPIR = { bredde: 210, høyde: 297 }
const FARGE_HVIT = 1
const FARGE_KLIPP = 2
const FARGE_SVART = 3

const FARGER: Farge[] = [
  // Laveste orden tegnes sist (øverst), se `pdfSkriver.ts`: hvit bunn først,
  // klippemerker oppå, og selve postbeskrivelsen øverst.
  { nummer: FARGE_HVIT, navn: 'Hvit bunn', cmyk: [0, 0, 0, 0], orden: 3 },
  { nummer: FARGE_KLIPP, navn: 'Klippemerker', cmyk: [0, 0, 0, 0.35], orden: 2 },
  { nummer: FARGE_SVART, navn: 'Postbeskrivelse', cmyk: [0, 0, 0, 1], orden: 1 },
]

/**
 * Regner ut hvordan postbeskrivelsene pakkes på arkene — uten å bygge PDF-en.
 * Brukes både av PDF-byggeren og av forhåndsvisningen i utskriftsdialogen.
 */
export function beregnBeskrivelsesSider(
  event: EventData,
  valg: BeskrivelsesPdfValg,
): BeskrivelsesOppsett {
  const papir = valg.papir ?? STANDARD_PAPIR
  const ruteMm = Math.max(3, Math.min(15, valg.ruteMm ?? 6))
  const margMm = Math.max(0, valg.margMm ?? 10)
  const mellomromMm = Math.max(0, valg.mellomromMm ?? 4)
  const klippemerker = valg.klippemerker ?? true

  const indreBredde = Math.max(10, papir.bredde - 2 * margMm)
  const indreHøyde = Math.max(10, papir.høyde - 2 * margMm)

  const perLøype: LøypePakking[] = []
  for (const oppføring of valg.løyper) {
    const løype: Course | null =
      oppføring.løypeId === null
        ? null
        : (event.courses.find((c) => c.id === oppføring.løypeId) ?? null)
    if (oppføring.løypeId !== null && !løype) continue

    // Velg færrest mulig spalter som får plass i høyden (opptil 4).
    const arkValg = {
      ...(valg.modus ? { modus: valg.modus } : {}),
      ...(oppføring.del !== undefined ? { del: oppføring.del } : {}),
      ...(oppføring.variant !== undefined ? { variant: oppføring.variant } : {}),
    }
    let spalter = 1
    let ark = beskrivelsesark(event, løype, 1, arkValg)
    while (spalter < 4 && ark.rader * ruteMm > indreHøyde) {
      const neste = beskrivelsesark(event, løype, spalter + 1, arkValg)
      if (neste.kolonner * ruteMm > indreBredde) break
      spalter++
      ark = neste
    }

    // Skaler ned rutestørrelsen bare dersom en ekstra bred/høy beskrivelse ikke
    // får plass på arket engang alene.
    const skala = Math.min(
      1,
      indreBredde / Math.max(1, ark.kolonner * ruteMm),
      indreHøyde / Math.max(1, ark.rader * ruteMm),
    )
    const stripeBreddeMm = ark.kolonner * ruteMm * skala
    const stripeHøydeMm = ark.rader * ruteMm * skala

    const perRad = Math.max(1, Math.floor((indreBredde + mellomromMm) / (stripeBreddeMm + mellomromMm)))
    const raderPerSide = Math.max(
      1,
      Math.floor((indreHøyde + mellomromMm) / (stripeHøydeMm + mellomromMm)),
    )
    const perSide = perRad * raderPerSide
    const kopier =
      oppføring.kopier === 'fyll' ? perSide : Math.max(0, Math.floor(oppføring.kopier))
    if (kopier === 0) continue

    const deler = løype ? løypedeler(event, variantLøype(event, løype, oppføring.variant)) : []
    const antallDeler = deler.length || 1
    const baseNavn = løype && oppføring.variant ? `${løype.name} ${oppføring.variant}` : løype?.name
    const navn = !baseNavn
      ? 'Alle poster'
      : oppføring.del !== undefined && oppføring.del !== null && antallDeler > 1
        ? delNavn(baseNavn, oppføring.del, antallDeler, deler[0]?.drag)
        : baseNavn

    perLøype.push({
      løypeId: oppføring.løypeId,
      navn,
      ark,
      spalter,
      stripeBreddeMm,
      stripeHøydeMm,
      perRad,
      raderPerSide,
      perSide,
      kopier,
      sider: Math.ceil(kopier / perSide),
    })
  }

  return {
    papir,
    ruteMm,
    margMm,
    mellomromMm,
    klippemerker,
    perLøype,
    siderTotalt: perLøype.reduce((s, l) => s + l.sider, 0),
    striperTotalt: perLøype.reduce((s, l) => s + l.kopier, 0),
  }
}

/**
 * Bygger en flersidig vektor-PDF med løse postbeskrivelser klar for utskrift og
 * papirkutter.
 */
export async function beskrivelsesPdf(
  event: EventData,
  valg: BeskrivelsesPdfValg,
): Promise<{ pdf: Uint8Array; sider: number; striper: number; advarsler: string[] }> {
  const oppsett = beregnBeskrivelsesSider(event, valg)
  if (oppsett.perLøype.length === 0) {
    throw new Error('Velg minst én løype med minst én kopi.')
  }

  const { papir, margMm, mellomromMm, klippemerker } = oppsett
  const sider: Pdfside[] = []
  const advarsler = new Set<string>()

  for (const l of oppsett.perLøype) {
    const effektivRute = l.stripeBreddeMm / l.ark.kolonner
    let igjen = l.kopier
    for (let s = 0; s < l.sider; s++) {
      const påSiden = Math.min(igjen, l.perSide)
      igjen -= påSiden

      const liste = new Tegneliste()
      // Sentrer rutenettet horisontalt på arket, men heng stripene fra toppen
      // slik at klippelinjer langs toppen er helt forutsigbare.
      const brukKolonner = Math.min(påSiden, l.perRad)
      const brukRader = Math.ceil(påSiden / l.perRad)
      const totalBredde = brukKolonner * l.stripeBreddeMm + (brukKolonner - 1) * mellomromMm
      const startX = Math.max(margMm, (papir.bredde - totalBredde) / 2)
      const toppY = papir.høyde - margMm

      for (let k = 0; k < påSiden; k++) {
        const kol = k % l.perRad
        const rad = Math.floor(k / l.perRad)
        const x = startX + kol * (l.stripeBreddeMm + mellomromMm)
        const y = toppY - rad * (l.stripeHøydeMm + mellomromMm)
        tegnSvg(l.ark.svg, {
          liste,
          svart: FARGE_SVART,
          hvit: FARGE_HVIT,
          x,
          y,
          skala: effektivRute / 100,
          advarsler,
        })
      }

      if (klippemerker) {
        tegnKlippemerker(liste, {
          startX,
          toppY,
          kolonner: brukKolonner,
          rader: brukRader,
          stripeBredde: l.stripeBreddeMm,
          stripeHøyde: l.stripeHøydeMm,
          mellomrom: mellomromMm,
        })
      }

      sider.push({
        liste,
        farger: FARGER,
        side: {
          bredde: papir.bredde,
          høyde: papir.høyde,
          utsnitt: { minX: 0, minY: 0, maxX: papir.bredde, maxY: papir.høyde },
          x: 0,
          y: 0,
          forstørrelse: 1,
          tittel: `${event.title} – ${l.navn}`,
        },
      })
    }
  }

  const pdf = await skrivPdfSider(sider, `${event.title} – postbeskrivelser`)
  return { pdf, sider: sider.length, striper: oppsett.striperTotalt, advarsler: [...advarsler] }
}

/**
 * Korte klippemerker i margen rundt rutenettet av striper, midt i hvert
 * mellomrom, så hele bunten kan kuttes rett med papirkutter.
 */
function tegnKlippemerker(
  liste: Tegneliste,
  r: {
    startX: number
    toppY: number
    kolonner: number
    rader: number
    stripeBredde: number
    stripeHøyde: number
    mellomrom: number
  },
): void {
  const merke = 3.5
  const luft = 1.5
  const totalB = r.kolonner * r.stripeBredde + (r.kolonner - 1) * r.mellomrom
  const totalH = r.rader * r.stripeHøyde + (r.rader - 1) * r.mellomrom
  const bunnY = r.toppY - totalH
  const høyreX = r.startX + totalB

  const bane: number[] = []
  const linje = (x1: number, y1: number, x2: number, y2: number) =>
    bane.push(FLYTT, x1, y1, LINJE, x2, y2)

  // Loddrette kutt: ytterkanter og midt i mellomrommene mellom stripene.
  const xs: number[] = [r.startX - r.mellomrom / 2]
  for (let c = 1; c < r.kolonner; c++) {
    xs.push(r.startX + c * r.stripeBredde + (c - 0.5) * r.mellomrom)
  }
  xs.push(høyreX + r.mellomrom / 2)
  for (const x of xs) {
    linje(x, r.toppY + luft, x, r.toppY + luft + merke)
    linje(x, bunnY - luft, x, bunnY - luft - merke)
  }

  // Vannrette kutt: topp, mellom rader og bunn.
  const ys: number[] = [r.toppY + r.mellomrom / 2]
  for (let row = 1; row < r.rader; row++) {
    ys.push(r.toppY - row * r.stripeHøyde - (row - 0.5) * r.mellomrom)
  }
  ys.push(bunnY - r.mellomrom / 2)
  for (const y of ys) {
    linje(r.startX - luft - merke, y, r.startX - luft, y)
    linje(høyreX + luft, y, høyreX + luft + merke, y)
  }

  liste.strek(FARGE_KLIPP, bane, 0.2, ENDE_BUTT, HJØRNE_GJÆRET)
}
