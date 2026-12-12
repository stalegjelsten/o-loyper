import { feltendringer } from './commit'
import { posisjon } from './control'
import { isOcad } from './courseFile'
import { filId } from './postid'
import { skrivLøyperPpen, skrivPpen } from './ppen'
import type { ControlStatus, EventData, Postendring } from './types'

/**
 * Feltrettelsene skrevet inn i løypefila løypeleggeren selv jobber i.
 *
 * En versjon i appen løfter rettelsene inn i løypa for laget, men den hjelper
 * ikke den som skal trykke kartene: løypeoppsettet lever i Purple Pen eller
 * OCAD, og en ring som er flyttet i appen står fortsatt på gammelt sted der.
 * Alternativet — å skrive av endringene manuelt, post for post, kveld før løp —
 * er nettopp der feilene kommer inn.
 *
 * Derfor gis fila tilbake i sitt eget format, som en patch på originalen framfor
 * en fil bygget på nytt av det appen klarte å tolke. Originalen for hver versjon
 * ligger i basen (`courseFiles`), og alt vi ikke forstår skal passere urørt.
 */

/** Resultatet: fila som kan lastes ned, og det som ikke ble med. */
export interface Tilbakeskrevet {
  buffer: ArrayBuffer
  /**
   * Det som ikke kunne skrives, i klartekst. Tom liste betyr at alt er med.
   * Står det noe her, må løypeleggeren rette det manuelt — og da er beskjed om
   * hva langt bedre enn en fil som ser komplett ut.
   */
  merknader: string[]
  /**
   * Løypa slik den faktisk står i fila som nettopp ble skrevet.
   *
   * Dette er versjonen — ikke en utgave bygget ved siden av av det appen mente
   * skulle skje. Forskjellen betyr noe akkurat der skrivingen ikke fikk med
   * alt: en kode fila ikke kunne ta, en kolonne som ikke finnes i
   * nummereringen løypeprogrammet bruker. Bygde vi løypa av intensjonen, ville
   * appen vist en rettelse som ikke står i fila noen skal trykke fra, og
   * rettelsen ville sett ut som tatt inn mens merknaden sa det motsatte.
   *
   * Koster ingenting: skriverne leser uansett fila tilbake for å slå fast at
   * den ble som ventet, og dette er den lesingen.
   */
  event: EventData
}

/**
 * Rettelsene som ennå ikke står i løypa, som konkrete verdier å skrive inn.
 *
 * Hva som er endret, avgjøres på samme sted som versjonsdialogen gjør det
 * (`feltendringer`), så en post som ikke regnes som flyttet der, blir ikke
 * flyttet her heller. Bare de feltene som faktisk er rettet, settes: en post med
 * ny kode skal ikke få koordinatene sine skrevet om på nytt.
 */
export function postendringer(
  event: EventData,
  statuses: Map<string, ControlStatus>,
): Postendring[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const ut: Postendring[] = []

  for (const endring of feltendringer(event, statuses)) {
    const control = perId.get(endring.controlId)
    const status = statuses.get(endring.controlId)
    if (!control || !status) continue

    ut.push({
      // Fila kjenner ikke appens prefiks — se lib/postid.ts. Her går vi ut av
      // appens id-rom og inn i filas.
      controlId: filId(control.id),
      posisjon: endring.arter.includes('flyttet')
        ? posisjon(control, status)
        : undefined,
      kode: endring.arter.includes('kode')
        ? (status.code ?? control.code)
        : undefined,
      beskrivelse: endring.arter.includes('beskrivelse')
        ? (status.descriptions ?? control.descriptions)
        : undefined,
    })
  }

  return ut
}

/**
 * Skriver rettelsene inn i en kopi av den opplastede fila.
 *
 * Originalen røres ikke — den ligger i basen som den kom, og er det versjonen
 * betyr. Det som kommer ut her er en ny fil.
 */
export async function skrivTilbake(
  original: ArrayBuffer,
  endringer: Postendring[],
): Promise<Tilbakeskrevet> {
  if (isOcad(original)) {
    // Importeres først her, som ved lesing: ocad2geojson drar med seg mye kode
    // som en ren Purple Pen-fil ikke trenger.
    const { skrivOcad } = await import('./ocadSkriv')
    return skrivOcad(original, endringer)
  }

  const bytes = new Uint8Array(original)
  // Purple Pen skriver fila med BOM. Den forsvinner i dekodingen, og settes
  // tilbake om den var der, så fila blir liggende slik programmet selv lager den.
  const harBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf

  const { text, merknader, event } = skrivPpen(
    new TextDecoder().decode(original),
    endringer,
  )
  const ut = new TextEncoder().encode((harBom ? '\uFEFF' : '') + text)
  return { buffer: ut.buffer as ArrayBuffer, merknader, event }
}

/**
 * Skriver et løypeoppsett laget i appen inn i en kopi av løypefila.
 *
 * Bare Purple Pen. En OCAD-fil kan få objektene sine flyttet, men ikke nye
 * løyper og poster bygd inn — se lib/ocadSkriv.ts — og da er en ærlig beskjed
 * bedre enn en fil som mangler halve oppsettet.
 */
export function skrivLøyper(original: ArrayBuffer, mål: EventData): Tilbakeskrevet {
  if (isOcad(original)) {
    throw new Error(
      'Løypefila er fra OCAD, og der kan appen bare rette poster som alt ' +
        'finnes. Løyper og nye poster må lages i OCAD, eller i en Purple Pen-fil.',
    )
  }
  const bytes = new Uint8Array(original)
  const harBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
  const { text, merknader, event } = skrivLøyperPpen(
    new TextDecoder().decode(original),
    mål,
  )
  const ut = new TextEncoder().encode((harBom ? '\uFEFF' : '') + text)
  return { buffer: ut.buffer as ArrayBuffer, merknader, event }
}
