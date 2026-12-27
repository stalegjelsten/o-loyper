import type { EventData } from './types'
import { medNyeIder } from './klypeo'
import { medAndreIder } from './tsjekkiskOppsett'
import { medVeivalgIder } from './veivalg'

/**
 * Post-id-er som bærer med seg hvilket program de kom fra.
 *
 * De to løypeprogrammene navngir postene sine helt ulikt. Purple Pen har en
 * intern objekt-id som ligger fast gjennom hele filas liv — den er nettopp
 * derfor postkoden kan endres uten at noe mister taket på posten. OCAD har
 * ingen slik id, og der er postkoden det eneste posten heter.
 *
 * Begge er tall i det små. En Purple Pen-post med intern id `31` og en
 * OCAD-post med koden `31` er ikke samme post — men uten noe som skiller dem,
 * er de samme streng. Og det er ikke en teoretisk kollisjon: feltdata henger på
 * post-id-en, så en løypelegger som bytter fra Purple Pen til OCAD midt i
 * arbeidet ville fått avkryssinger og tildelinger til å hoppe over på poster
 * ingen har vært ved. Stille, uten noe sted å oppdage det.
 *
 * Derfor bærer id-en kilden sin: `pp:31` og `ocad:31` er to forskjellige
 * poster, og et falskt treff er ikke lenger mulig. Prefikset er appens eget —
 * det legges på ved lesing og strippes av igjen når noe skal skrives tilbake i
 * fila, se `filId`.
 */
export type Kildeformat = 'ppen' | 'ocad'

const PREFIKS: Record<Kildeformat, string> = { ppen: 'pp', ocad: 'ocad' }

const FORMAT_PER_PREFIKS = new Map<string, Kildeformat>(
  (Object.entries(PREFIKS) as [Kildeformat, string][]).map(([format, p]) => [
    p,
    format,
  ]),
)

/** Post-id-en appen bruker, bygget av kilden og postens id i fila. */
export function postId(format: Kildeformat, filId: string): string {
  return `${PREFIKS[format]}:${filId}`
}

/**
 * Programmet id-en kommer fra, eller undefined for en id uten prefiks.
 *
 * Uten prefiks er id-en fra en base eller en server som ennå ikke har vært
 * gjennom `medPostId` — den skal normaliseres, ikke gjettes på.
 */
export function formatAv(id: string): Kildeformat | undefined {
  const skille = id.indexOf(':')
  if (skille <= 0) return undefined
  return FORMAT_PER_PREFIKS.get(id.slice(0, skille))
}

/**
 * Postens id slik den står i løypefila: `<control id>` i Purple Pen, postkoden
 * i OCAD. Dette er formen skrivingen tilbake til fila regner med.
 *
 * En id uten kjent prefiks gis tilbake urørt. Da er den enten alt en fil-id,
 * eller den inneholder tilfeldigvis et kolon som ikke er vårt — og å kutte i
 * den ville laget en id som ikke fantes noe sted.
 */
export function filId(id: string): string {
  return formatAv(id) === undefined ? id : id.slice(id.indexOf(':') + 1)
}

/**
 * Løypa med post-id-ene på appens form.
 *
 * Gjøres ved lesing: parserne setter prefikset selv, og alt som kommer fra en
 * eldre base eller fra en enhet i laget som ennå ikke er oppdatert, går gjennom
 * her. Da har resten av appen bare ett id-rom å forholde seg til.
 *
 * Er id-ene alt på plass, gis løypa tilbake urørt — funksjonen kan kjøres flere
 * ganger på samme data uten å bygge prefiks på prefiks.
 */
export function medPostId(event: EventData, format: Kildeformat): EventData {
  if (event.controls.every((c) => formatAv(c.id) !== undefined)) return event

  const ny = (id: string) => (formatAv(id) ? id : postId(format, id))
  const ut: EventData = {
    ...event,
    controls: event.controls.map((c) => ({ ...c, id: ny(c.id) })),
    courses: event.courses.map((c) => ({
      ...c,
      controlIds: c.controlIds.map(ny),
      ...(c.nummerplass
        ? {
            nummerplass: Object.fromEntries(
              Object.entries(c.nummerplass).map(([id, p]) => [ny(id), p]),
            ),
          }
        : {}),
      ...(c.ringklipp
        ? {
            ringklipp: Object.fromEntries(
              Object.entries(c.ringklipp).map(([id, k]) => [ny(id), k]),
            ),
          }
        : {}),
      ...(c.tekstlinjer
        ? {
            tekstlinjer: c.tekstlinjer.map((t) =>
              t.postId ? { ...t, postId: ny(t.postId) } : t,
            ),
          }
        : {}),
      ...(c.ledd
        ? {
            ledd: c.ledd.map((l) => ({ ...l, postId: ny(l.postId) })),
          }
        : {}),
      ...(c.klyper ? { klyper: medNyeIder(c.klyper, ny) } : {}),
      ...(c.tsjekkisk ? { tsjekkisk: medAndreIder(c.tsjekkisk, ny) } : {}),
      ...(c.poeng
        ? {
            poeng: Object.fromEntries(
              Object.entries(c.poeng).map(([id, p]) => [ny(id), p]),
            ),
          }
        : {}),
    })),
  }
  // Strekkene peker på postene, og må følge med. Mangler feltet, er det en
  // løype lagret før appen leste strekk — da skal det fortsatt mangle.
  if (event.legs) {
    ut.legs = event.legs.map((l) => ({
      ...l,
      fromId: ny(l.fromId),
      toId: ny(l.toId),
    }))
  }
  if (event.veivalg) ut.veivalg = medVeivalgIder(event.veivalg, ny)
  return ut
}

/** Programmet en opplastet fil kom fra, lest av filendelsen. */
export function formatAvFilnavn(fileName: string): Kildeformat | undefined {
  const navn = fileName.toLowerCase()
  if (navn.endsWith('.ppen')) return 'ppen'
  if (navn.endsWith('.ocd') || navn.endsWith('.ocad')) return 'ocad'
  return undefined
}

/**
 * Programmet en løype uten prefiks kom fra, gjettet av id-ene selv.
 *
 * OCAD har ingen id ved siden av postkoden, så der er de to alltid like. Purple
 * Pen teller sine egne id-er, og at samtlige skulle falle sammen med postkodene
 * i en hel fil skjer ikke. Brukes bare når filnavnet ikke svarer — en base fra
 * før filnavnet ble tatt vare på, eller en fil med en endelse vi ikke kjenner.
 */
export function gjettFormat(event: EventData): Kildeformat {
  const medKode = event.controls.filter((c) => c.code)
  if (medKode.length === 0) return 'ppen'
  return medKode.every((c) => c.id === c.code) ? 'ocad' : 'ppen'
}

/** Programmet løypa kom fra: filnavnet først, id-ene som reserve. */
export function kildeformat(event: EventData, fileName?: string): Kildeformat {
  const fraIder = event.controls.length > 0 && formatAv(event.controls[0].id)
  if (fraIder) return fraIder
  return (fileName && formatAvFilnavn(fileName)) || gjettFormat(event)
}
