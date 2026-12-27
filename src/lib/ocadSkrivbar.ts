import { erEndret } from './loypelegging'
import { filId } from './postid'
import { veivalgtekst } from './veivalg'
import type { Course, EventData, Leg } from './types'

/**
 * Om et utkast kan skrives i en løypefil fra OCAD 9 (ocadLoypeSkriv.ts).
 *
 * Står for seg selv, uten filskriveren og ocad2geojson, så appen kan spørre
 * om det for hvert grep i løypeleggeren.
 */

const KINDS = new Set(['start', 'normal', 'finish'])

/**
 * Om utkastet kan skrives i en OCAD 9-fil. Gir grunnen når det ikke kan, og
 * `null` når det kan. Bygger bare på løypene, ikke på fila.
 */
export function hvorforIkkeOcad9(før: EventData, etter: EventData): string | null {
  // Alt annet enn postene, løypene og strekkene må stå som før.
  if (veivalgtekst(etter) !== veivalgtekst(før)) return 'veivalgene på strekkene er endret'
  const bare = { ...etter, controls: før.controls, courses: før.courses, legs: før.legs }
  if (erEndret(før, bare)) return 'påtrykk, layout eller utseende er endret'

  const førPost = new Map(før.controls.map((c) => [c.id, c]))
  // Start og mål beholder koden de har i fila (S1, M1 …).
  const koder = new Set<string>(
    etter.controls.filter((c) => c.kind !== 'normal' && førPost.has(c.id)).map((c) => filId(c.id)),
  )
  for (const c of etter.controls) {
    if (!KINDS.has(c.kind)) return `posten ${c.code ?? c.id} er av et slag OCAD-fila ikke har`
    const g = førPost.get(c.id)
    if (g && g.kind !== c.kind) return `posten ${c.code ?? c.id} har byttet slag`
    if (c.kind === 'normal') {
      const kode = c.code?.trim()
      if (!kode) return 'en post mangler kode'
      if (/[\t\s]/.test(kode)) return `koden «${kode}» har mellomrom`
      if (koder.has(kode)) return `koden ${kode} står på to poster`
      koder.add(kode)
    }
    if (c.orientation !== undefined && c.orientation !== g?.orientation) {
      return `posten ${c.code ?? c.id} er dreid`
    }
  }

  const førLøype = new Map(før.courses.map((l) => [l.id, l]))
  for (const l of etter.courses) {
    const g = førLøype.get(l.id)
    if (JSON.stringify(resten(l)) !== JSON.stringify(g ? resten(g) : {})) {
      return `løypa ${l.name} har noe OCAD-fila ikke har plass til`
    }
    if (JSON.stringify(l.klasser ?? []) !== JSON.stringify(g?.klasser ?? [])) {
      return `klassene i løypa ${l.name} er endret`
    }
    if (g && l.name !== g.name && g.klasser?.length) {
      return `løypa ${g.name} har klasser, og navnet kommer fra dem`
    }
    if (/\t/.test(l.name)) return `løypenavnet «${l.name}» har en tabulator`
    if (l.controlIds.length < 1) return `løypa ${l.name} er tom`
  }

  // Merkede strekk er egne objekter som appen ennå ikke skriver.
  const førStrekk = new Map((før.legs ?? []).map((s) => [strekknøkkel(s), s]))
  for (const s of etter.legs ?? []) {
    if (s.merking === 'ingen') continue
    const g = førStrekk.get(strekknøkkel(s))
    if (!g || JSON.stringify(g) !== JSON.stringify(s)) return 'merkingen på et strekk er endret'
  }
  return null
}

/** Feltene på en løype som OCAD-skriveren ikke rører. */
function resten(l: Course): Record<string, unknown> {
  const {
    id: _id,
    name: _name,
    controlIds: _c,
    // Sier bare hvilke valg som står framme, og trenger ikke plass i fila.
    løypetype: _type,
    medKartbytte: _bytte,
    lengthM: _l,
    climbM: _cl,
    // Tallet står i fila; merket for hva det er regnet av, trengs ikke der.
    regnetStigning: _rs,
    nummerplass: _n,
    orden: _o,
    klasser: _k,
    ...r
  } = l
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined))
}

function strekknøkkel(s: Pick<Leg, 'courseId' | 'fromId' | 'toId'>): string {
  return `${s.courseId ?? ''}\t${s.fromId}\t${s.toId}`
}
