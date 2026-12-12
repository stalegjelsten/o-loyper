/**
 * Kartet som PDF til trykk: fra OCAD-fil til ferdig side.
 *
 * Dette er inngangen til trykkrendreren. Den leser kartfila, tegner den med
 * symbolene slik de er definert, og legger utsnittet på et ark i riktig
 * målestokk. Løypepåtrykket kommer oppå i samme tegneliste; her er det bare
 * kartet.
 */
import { lesOcadFil } from '../ocadLes'
import { erOmap, lesOmapFil } from '../omapLes'
import type { OcadKart } from './ocadTegner'
import { tegnOcad } from './ocadTegner'
import { tegnOmap } from './omapTegner'
import { skrivPdf } from './pdfSkriver'

export interface KartPdfValg {
  /**
   * Den delen av kartet som skal med, i kart-millimeter. Uten utsnitt tas hele
   * kartet med.
   */
  utsnitt?: { minX: number; minY: number; maxX: number; maxY: number }
  /**
   * Papiret i millimeter. Uten papir blir arket akkurat så stort som utsnittet
   * pluss marg — det passer når hele kartet skal ut som én fil.
   */
  papir?: { bredde: number; høyde: number }
  /** Målestokken det skrives ut i. Uten den brukes kartets egen. */
  utskriftsmålestokk?: number
  /** Marg rundt utsnittet når papiret følger utsnittet, i millimeter. */
  marg?: number
  tittel?: string
}

export interface KartPdf {
  pdf: Uint8Array
  /** Det som ikke ble tegnet slik kartfila ber om. */
  advarsler: string[]
  /** Arket som ble laget, i millimeter. */
  papir: { bredde: number; høyde: number }
  kartmålestokk: number
  utskriftsmålestokk: number
}

/** Lager en trykk-PDF av en OCAD- eller OpenOrienteering Mapper-kartfil. */
export async function kartPdf(buffer: ArrayBuffer, valg: KartPdfValg = {}): Promise<KartPdf> {
  let kartmålestokk: number
  let tegning
  if (erOmap(buffer)) {
    const omap = lesOmapFil(buffer)
    kartmålestokk = omap.crs.scale || 10000
    tegning = tegnOmap(omap, valg.utsnitt)
  } else {
    const ocad = await lesOcadFil(buffer)
    kartmålestokk = Number(ocad.getCrs().scale) || 10000
    tegning = tegnOcad(ocad as unknown as OcadKart, valg.utsnitt)
  }
  const utskriftsmålestokk = valg.utskriftsmålestokk ?? kartmålestokk
  const forstørrelse = kartmålestokk / utskriftsmålestokk
  const u = tegning.utstrekning
  if (!Number.isFinite(u.minX)) {
    throw new Error('Kartet har ingen objekter innenfor utsnittet.')
  }
  const utsnitt = valg.utsnitt ?? u

  const bredde = (utsnitt.maxX - utsnitt.minX) * forstørrelse
  const høyde = (utsnitt.maxY - utsnitt.minY) * forstørrelse
  const marg = valg.marg ?? 0
  const papir = valg.papir ?? { bredde: bredde + 2 * marg, høyde: høyde + 2 * marg }

  const pdf = await skrivPdf(tegning.liste, tegning.farger, {
    bredde: papir.bredde,
    høyde: papir.høyde,
    utsnitt,
    // Utsnittet står midt på arket.
    x: (papir.bredde - bredde) / 2,
    y: (papir.høyde - høyde) / 2,
    forstørrelse,
    tittel: valg.tittel ?? 'Kart',
  })

  return { pdf, advarsler: tegning.advarsler, papir, kartmålestokk, utskriftsmålestokk }
}
