import { parsePpen } from './ppen'
import { erOcad9Oppsett, parseOcadCourses, hasCourses, type OcadFileLike } from './ocadCourse'
import type { EventData } from './types'
import { ocadVersjon } from './ocadVersjon'

/**
 * Leser en løypefil, uansett om den kommer fra Purple Pen eller OCAD.
 *
 * De to programmene lagrer løyper helt forskjellig — Purple Pen i XML, OCAD i
 * sitt binærformat — men begge bruker kartets koordinatsystem i millimeter.
 * Resten av appen trenger derfor ikke vite hvor løypene kom fra.
 */
export interface ReadCourseFile {
  event: EventData
  /**
   * Fila slik den ble lastet opp, urørt. Tas vare på så versjonen kan lastes
   * ned igjen senere — og fordi en endring en dag skal kunne skrives tilbake
   * i originalen framfor å bygges opp på nytt fra det vi klarte å tolke.
   */
  buffer: ArrayBuffer
}

export async function readCourseFile(file: File): Promise<ReadCourseFile> {
  const buffer = await file.arrayBuffer()

  if (isOcad(buffer)) {
    // Postkodene og -beskrivelsene ligger i objektstrengene fra OCAD 12, og
    // i strenger som peker på objektene i OCAD 9 (se ocadCourse.ts). En fil
    // fra 10 eller 11 kan godt ha løypesymboler tegnet inn, men har ingen av
    // delene — den ville gitt et arrangement uten en eneste post.
    const versjon = ocadVersjon(buffer)
    const forGammel = () =>
      new Error(
        `«${file.name}» er lagret i OCAD-versjon ${versjon}. Løyper kan bare ` +
          'leses fra OCAD 9 og fra OCAD 12 og nyere — lagre løypefila i en nyere OCAD, eller ' +
          'bruk Purple Pen. Som bakgrunnskart går eldre filer fint.',
      )
    let ocad: OcadFileLike
    try {
      ocad = await lesOcad(buffer)
    } catch (e) {
      if (versjon < 12) throw forGammel()
      throw e
    }
    if (versjon < 12 && !erOcad9Oppsett(ocad)) throw forGammel()

    if (!hasCourses(ocad)) {
      throw new Error(
        `«${file.name}» er en OCAD-fil, men inneholder ingen løyper. ` +
          'Velg løypefila, ikke bakgrunnskartet.',
      )
    }
    const event = parseOcadCourses(ocad)
    // Appen kan ennå ikke skrive tilbake i en fil fra før OCAD 12, se
    // `kanLagresIOcad`.
    return { event: versjon < 12 ? { ...event, ocadVersjon: versjon } : event, buffer }
  }

  const text = new TextDecoder().decode(buffer)
  return { event: parsePpen(text), buffer }
}

/** Leser en OCAD-fil med ocad2geojson; se `ocadLes.ts`. */
export async function lesOcad(buffer: ArrayBuffer): Promise<OcadFileLike> {
  // Importeres først her: ocad2geojson drar med seg mye kode, og den trengs
  // ikke for en ren Purple Pen-fil.
  const { lesOcadFil } = await import('./ocadLes')
  return (await lesOcadFil(buffer)) as unknown as OcadFileLike
}

/** OCAD-filer starter med signaturen 0x0CAD. */
export function isOcad(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 2) return false
  return new DataView(buffer).getUint16(0, true) === 0x0cad
}
