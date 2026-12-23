/**
 * Godkjenningsmerket
 * ------------------
 * Et kart som er godkjent av kretsen, kan ha kretsens stempel på seg. Merkene
 * hører til klubben, ikke til appen: de står i klubbprofilen
 * (`Klubbprofil.godkjenningsmerker`) som SVG, med «{år}» i teksten der året
 * skal stå.
 *
 * Merket legges ut som et bilde i Utskrift (`Kartobjekt.godkjenningsmerke`),
 * og SVG-en med «{år}» følger med i løypefila, så arket ser likt ut uten
 * klubbprofilen. Året settes inn når merket tegnes, og er alltid det som står i
 * Kartopplysninger (`Kartinfo.godkjentÅr`); merket faller bort om kartet ikke
 * lenger er merket som godkjent.
 *
 * I motsetning til andre SVG-bilder tegnes teksten i merket (i Helvetica),
 * siden året må være tekst.
 */
import { svgData, svgTekst } from './svgVektor'

/** «{år}» i teksten, også når tegneprogrammet har skrevet å-en på en annen måte. */
const ÅRFELT = /\{(?:å|a\u030a|&#229;|&#xe5;)r\}/i

/** Bredden merket legges ut med når SVG-en ikke sier den i millimeter. */
const STANDARDBREDDE_MM = 15

const escape = (tekst: string) => tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Om SVG-en (base64) har en plass til året. */
export function harÅrfelt(data: string): boolean {
  return ÅRFELT.test(svgTekst(data))
}

/** Merket (SVG i base64) med året satt inn. Uten år faller «{år}» bort. */
export function merkeMedÅr(data: string, år: string): string {
  const svg = svgTekst(data)
  if (!ÅRFELT.test(svg)) return data
  const verdi = escape(år.trim())
  return svgData(svg.replace(new RegExp(`(\\s*)${ÅRFELT.source}`, 'gi'), (_, luft: string) => (verdi ? luft + verdi : '')))
}

/** Bredden merket legges ut med på arket: `width` i SVG-en når den står i millimeter eller centimeter. */
export function merkebreddeMm(data: string): number {
  const svg = /<svg\b[^>]*>/i.exec(svgTekst(data))?.[0] ?? ''
  const m = /\swidth\s*=\s*["']\s*([\d.]+)\s*(mm|cm)/i.exec(svg)
  const mm = m ? Number(m[1]) * (m[2]!.toLowerCase() === 'cm' ? 10 : 1) : NaN
  return mm > 0 && mm < 200 ? mm : STANDARDBREDDE_MM
}
