import { isOcad } from './courseFile'
import { lesParameterstrenger } from './ocadLes'
import { skrivStrenger, type Strengendringer } from './ocadLoypeSkriv'

/**
 * Løypefila med bakgrunnskartet satt til `kartfil`, bare filnavnet.
 *
 * Purple Pen og OCAD finner kartet på navnet løypefila har lagret. Når appen
 * laster ned løypefila og kartet under sine egne navn («… bakgrunnskart
 * v02.ocd»), må løypefila peke dit, ellers spør programmet etter kartet. Uten
 * mappe i navnet leter de i mappa løypefila ligger i, så de to må lastes ned
 * til samme sted.
 *
 *  - Purple Pen: teksten i `<map>`. `absolute-path` tas bort, så den gamle
 *    stien ikke vinner.
 *  - OCAD: bakgrunnskartet er en parameterstreng av type 8,
 *    `sti  s1  r1`. Den som peker på kartet appen bruker (samme filnavn som
 *    `gammelt`), eller den eneste, får nytt navn; har fila ingen, legges en
 *    til. Et OCAD-kart med løypene i (ikke en løypefil) får ingen.
 *
 * Er det ingenting å endre, kommer fila tilbake som den var.
 */
export function medKartfil(
  løypefil: ArrayBuffer,
  kartfil: string,
  /** Navnet kartet hadde da det ble lastet opp, til å finne riktig streng. */
  gammelt?: string,
): ArrayBuffer {
  return isOcad(løypefil)
    ? ocadMedKartfil(løypefil, kartfil, gammelt)
    : ppenMedKartfil(løypefil, kartfil)
}

function bareFilnavn(sti: string): string {
  return sti.split(/[\\/]/).pop() ?? sti
}

function xml(tekst: string): string {
  return tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function ppenMedKartfil(løypefil: ArrayBuffer, kartfil: string): ArrayBuffer {
  const tekst = new TextDecoder().decode(løypefil)
  const ny = tekst.replace(/<map\b([^>]*)>([\s\S]*?)<\/map>/, (_, attr: string) => {
    const uten = attr.replace(/\s+absolute-path="[^"]*"/, '')
    return `<map${uten}>${xml(kartfil)}</map>`
  })
  if (ny === tekst) return løypefil
  return new TextEncoder().encode(ny).buffer as ArrayBuffer
}

/** Filtypen i hodet: 0 er et kart, 1 en løypefil. */
function erLøypefil(buffer: ArrayBuffer): boolean {
  return buffer.byteLength > 2 && new DataView(buffer).getUint8(2) === 1
}

function ocadMedKartfil(løypefil: ArrayBuffer, kartfil: string, gammelt?: string): ArrayBuffer {
  if (!erLøypefil(løypefil)) return løypefil
  const strenger = (lesParameterstrenger(løypefil) ?? []).filter((s) => s.type === 8)
  const endringer: Strengendringer = { endre: new Map(), slett: new Set(), nye: [] }
  const sti = (tekst: string) => tekst.split('\t')[0] ?? ''
  const navn = (s: string) => bareFilnavn(s).toLowerCase()
  const treff =
    strenger.find((s) => gammelt && navn(sti(s.tekst)) === navn(gammelt)) ??
    strenger.find((s) => navn(sti(s.tekst)) === navn(kartfil)) ??
    (strenger.length === 1 ? strenger[0] : undefined)
  if (treff) {
    const [, ...felt] = treff.tekst.split('\t')
    const tekst = [kartfil, ...felt].join('\t')
    if (tekst === treff.tekst) return løypefil
    endringer.endre.set(treff, tekst)
  } else {
    endringer.nye.push({ type: 8, obj: 0, tekst: `${kartfil}\ts1\tr1` })
  }
  return skrivStrenger(løypefil, endringer)
}
