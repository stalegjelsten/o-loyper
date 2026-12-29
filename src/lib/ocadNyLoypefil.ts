import { parseOcadCourses, type OcadFileLike } from './ocadCourse'
import { lesOcadFil, lesParameterstrenger } from './ocadLes'
import { skrivLøyperOcad, skrivStrenger, type Strengendringer } from './ocadLoypeSkriv'
import { medKartfil } from './kartreferanse'
import { isOcad } from './courseFile'
import { valgene } from './strekkmal'
import type { Control, Course, EventData, Leg } from './types'

/**
 * En ny OCAD-løypefil av løypene i et hvilket som helst arrangement — lagt i
 * appen, i Purple Pen eller i OCAD.
 *
 * Appen kan ikke bygge en OCAD-fil fra ingenting, men den kan skrive løyper
 * inn i en (ocadLoypeSkriv.ts). Malen er en tom løypefil med OCADs
 * løypesymboler, uten objekter eller løyper: i OCAD 2018-format
 * (`src/assets/ocad2018-loypemal.ocd`) eller OCAD 9-format
 * (`src/assets/ocad9-loypemal.ocd`), og fila får formatet til malen. Georefereringen og målestokken hentes fra kartfila når den er
 * fra OCAD, så løypefila og kartet ligger likt.
 *
 * Det OCAD-fila ikke har plass til (påtrykk, layout, klasser, merket løype,
 * kartbytte og andre slag poster), blir ikke med, og står i `merknader`.
 */
export async function lagOcadLøypefil(
  mal: ArrayBuffer,
  event: EventData,
  /** Kartfila løypefila skal vise til, bare navnet. */
  kartfil?: string,
  /** Selve kartfila, til georefereringen. */
  kart?: ArrayBuffer,
): Promise<{ buffer: ArrayBuffer; merknader: string[]; event: EventData }> {
  const merknader: string[] = []
  // OCAD 9 kjenner ikke feltene nyere OCAD skriver i georefereringen; en
  // OCAD 9-mal får den bare fra et kart fra før OCAD 12.
  const versjon = (b: ArrayBuffer) => new DataView(b).getUint16(4, true)
  const georef =
    kart && isOcad(kart) && (versjon(mal) >= 12 || versjon(kart) < 12)
      ? lesParameterstrenger(kart)?.find((s) => s.type === 1039)?.tekst
      : undefined
  const tom = forberedMal(mal, event.mapScale || 10000, georef)
  const før = parseOcadCourses((await lesOcadFil(tom)) as unknown as OcadFileLike)

  // Nye id-er, så ingen post blir tatt for en av malens.
  const id = (gammel: string) => `ny:${gammel}`
  const controls: Control[] = []
  const brukt = new Set<string>()
  const borte = new Set<string>()
  for (const c of event.controls) {
    if (c.kind !== 'start' && c.kind !== 'normal' && c.kind !== 'finish') {
      merknader.push(`${navn(c)} (${c.kind}) er ikke med: OCAD-fila har bare start, poster og mål.`)
      borte.add(c.id)
      continue
    }
    let kode = c.code?.trim().replace(/\s+/g, '')
    if (c.kind === 'normal') {
      if (!kode || brukt.has(kode)) {
        let n = 31
        while (brukt.has(String(n)) || event.controls.some((x) => x.code?.trim() === String(n))) n++
        merknader.push(
          kode
            ? `Koden ${kode} står på to poster; den ene har fått ${n}.`
            : `En post uten kode har fått ${n}.`,
        )
        kode = String(n)
      }
      brukt.add(kode)
    }
    controls.push({
      id: id(c.id),
      kind: c.kind,
      ...(c.kind === 'normal' ? { code: kode } : {}),
      x: c.x,
      y: c.y,
      descriptions: c.descriptions ?? [],
      ...(c.ringklipp?.length ? { ringklipp: c.ringklipp } : {}),
    })
  }

  const courses: Course[] = []
  let utenKlasser = false
  let utenLøypeklipp = false
  let utenKlyper = false
  for (const l of event.courses) {
    const controlIds = l.controlIds.filter((c) => !borte.has(c)).map(id)
    if (controlIds.length === 0) {
      merknader.push(`Løypa ${l.name} er tom i OCAD-fila og er ikke med.`)
      continue
    }
    if (l.klasser?.length) utenKlasser = true
    if (l.klyper?.length) utenKlyper = true
    if (l.ringklipp && Object.keys(l.ringklipp).length) utenLøypeklipp = true
    const nummerplass = Object.fromEntries(
      Object.entries(l.nummerplass ?? {})
        .filter(([c]) => !borte.has(c) && l.controlIds.includes(c))
        .map(([c, p]) => [id(c), p]),
    )
    courses.push({
      id: id(l.id),
      name: (l.name || 'Løype').replace(/\t/g, ' '),
      controlIds,
      lengthM: l.lengthM,
      ...(l.climbM ? { climbM: l.climbM } : {}),
      ...(Object.keys(nummerplass).length ? { nummerplass } : {}),
    })
  }
  if (utenKlasser) merknader.push('Klassene er ikke med i OCAD-fila.')
  if (utenKlyper) {
    merknader.push('Klype-O: ekstrapostene er med som poster i OCAD-fila, men ikke strekkene til dem.')
  }
  if (event.veivalg?.some((v) => valgene(v)?.length)) merknader.push('Veivalgene er ikke med i OCAD-fila.')
  if (event.courses.some((l) => l.lengdemåling === 'lovlig')) {
    merknader.push('OCAD måler løypene selv, langs strekene, så lengden blir en annen enn langs korteste lovlige vei.')
  }
  if (utenLøypeklipp) merknader.push('Klipp i ringen for én løype er ikke med; klipp for alle løyper er det.')

  const legs: Leg[] = []
  let utenMerking = false
  for (const s of event.legs ?? []) {
    if (borte.has(s.fromId) || borte.has(s.toId)) continue
    if (s.merking !== 'ingen') {
      utenMerking = true
      continue
    }
    if (!s.bends.length && !s.klipp?.length) continue
    // Et strekk uten løype gjelder alle løyper som går det.
    const i = s.courseId
      ? [id(s.courseId)]
      : event.courses.filter((l) => l.controlIds.some((c, k) => k > 0 && l.controlIds[k - 1] === s.fromId && c === s.toId)).map((l) => id(l.id))
    for (const courseId of i) {
      legs.push({ ...s, fromId: id(s.fromId), toId: id(s.toId), courseId, merking: 'ingen' })
    }
  }
  if (utenMerking) merknader.push('Merket løype er ikke med i OCAD-fila.')
  if ((event.symboler?.length ?? 0) > 0 || (event.objekter?.length ?? 0) > 0) {
    merknader.push('Påtrykk og layout (forbudt område, tekst, logo, postbeskrivelse på arket …) er ikke med i OCAD-fila.')
  }

  const ut = await skrivLøyperOcad(tom, { ...før, controls, courses, legs })
  const buffer = kartfil ? medKartfil(ut.buffer, kartfil) : ut.buffer
  return { buffer, merknader: [...merknader, ...ut.merknader], event: ut.event }
}

function navn(c: Control): string {
  return c.code ? `Posten ${c.code}` : 'En post'
}

/**
 * Malen med kartets georeferering (streng 1039, målestokken er feltet `m`),
 * eller bare målestokken når kartet ikke er fra OCAD.
 */
function forberedMal(mal: ArrayBuffer, målestokk: number, georef?: string): ArrayBuffer {
  const strenger = lesParameterstrenger(mal) ?? []
  const e: Strengendringer = { endre: new Map(), slett: new Set(), nye: [] }
  for (const s of strenger) {
    if ([8, 12, 1024, 1030].includes(s.type)) e.slett.add(s)
    if (s.type === 1039) {
      const felt = (georef ?? s.tekst)
        .split('\t')
        .map((f, i) => (!georef && i > 0 && f.startsWith('m') ? `m${Math.round(målestokk)}` : f))
      e.endre.set(s, felt.join('\t'))
    }
  }
  return skrivStrenger(mal.slice(0), e)
}
