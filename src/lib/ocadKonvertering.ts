import { erEndret } from './loypelegging'
import { filnorm, normForMålestokk } from './kartnorm'
import { medNyeIder } from './klypeo'
import { medAndreIder } from './tsjekkiskOppsett'
import { hvorforIkkeOcad9 } from './ocadSkrivbar'
import { PPEN_SYMBOL } from './kartsymboler'
import { skrivLøyperPpen } from './ppen'
import { filId, postId } from './postid'
import { byggUtkastPpen } from './utkast'
import type { Control, EventData, Kartsymbol, Leg, Postendring, Punkt } from './types'
import { medVeivalgIder } from './veivalg'

/**
 * OCAD-løypefiler i løypeleggeren, og veien over til Purple Pen-formatet.
 *
 * En OCAD-løypefil blir værende OCAD så lenge det går: det løypeleggeren gjør
 * med postene som alt står i fila — flytter dem, gir dem ny kode, retter
 * beskrivelsen — patches rett inn i den, som feltrettelsene (se ocadSkriv.ts).
 * Alt annet (nye poster og løyper, ny rekkefølge, knekk, påtrykk, layout) har
 * appen ingen OCAD-skriver til. Da må løypa over i Purple Pen-formatet, som er
 * appens eget: der kan alt skrives.
 *
 * Konverteringen bygger en ny .ppen av løypa slik appen har lest den, ikke av
 * OCAD-fila. Det som ikke er lest — trykkoppsettet i OCAD, symboler appen ikke
 * kjenner — blir ikke med. OCAD-fila ligger urørt igjen som versjonen før.
 */

/**
 * Om utkastet bare gjør det en OCAD-fil kan ta imot.
 *
 * Postene som fantes fra før, får posisjonen, koden og beskrivelsen fra
 * utgangspunktet lagt tilbake. Står det da ingen forskjell igjen, er alt
 * utkastet gjorde av det slaget OCAD-skrivingen klarer. Samme sammenlikning som
 * avgjør om utkastet i det hele tatt er endret (`erEndret`), så de to aldri kan
 * være uenige om hva som teller.
 */
/**
 * Om utkastet skal skrives av løypeskriveren (ocadLoypeSkriv.ts) heller enn
 * som rettelser på postene (`ocadPostendringer`).
 */
export function skrivesAvLøypeskriveren(før: EventData, etter: EventData): boolean {
  return hvorforIkkeOcad9(før, etter) === null
}

export function kanLagresIOcad(før: EventData, etter: EventData): boolean {
  // Løypeskriveren (ocadLoypeSkriv.ts) tar nye poster, løyper, knekk og klipp.
  // En fil fra OCAD 9 har ingen annen vei.
  if (hvorforIkkeOcad9(før, etter) === null) return true
  if (før.ocadVersjon !== undefined && før.ocadVersjon < 12) return false
  const førPost = new Map(før.controls.map((c) => [c.id, c]))
  if (etter.controls.some((c) => !førPost.has(c.id))) return false
  const tilbake: EventData = {
    ...etter,
    controls: etter.controls.map((c) => {
      const g = førPost.get(c.id)!
      return { ...c, x: g.x, y: g.y, code: g.code, descriptions: g.descriptions }
    }),
  }
  return !erEndret(før, tilbake)
}

/**
 * Det utkastet har gjort med postene, som rettelser til OCAD-fila.
 *
 * Bare feltene som er endret, settes — som i `postendringer` for felt. Kaller
 * man denne for et utkast som ikke `kanLagresIOcad`, blir resten borte.
 */
export function ocadPostendringer(før: EventData, etter: EventData): Postendring[] {
  const førPost = new Map(før.controls.map((c) => [c.id, c]))
  const ut: Postendring[] = []
  for (const c of etter.controls) {
    const g = førPost.get(c.id)
    if (!g) continue
    const flyttet = g.x !== c.x || g.y !== c.y
    const kode = (g.code ?? '') !== (c.code ?? '')
    const beskrivelse = JSON.stringify(g.descriptions) !== JSON.stringify(c.descriptions)
    if (!flyttet && !kode && !beskrivelse) continue
    ut.push({
      controlId: filId(c.id),
      posisjon: flyttet ? { x: c.x, y: c.y } : undefined,
      kode: kode ? c.code : undefined,
      beskrivelse: beskrivelse ? c.descriptions : undefined,
    })
  }
  return ut
}

/** Filnavnet uten mappe: OCAD lagrer gjerne hele stien på maskinen den kom fra. */
function bareFilnavn(sti: string): string {
  return sti.split(/[\\/]/).pop() ?? sti
}

/** «Løyper.ocd» → «Løyper.ppen». */
export function ppenFilnavn(fileName: string): string {
  const navn = bareFilnavn(fileName)
  const punkt = navn.lastIndexOf('.')
  return `${punkt > 0 ? navn.slice(0, punkt) : navn || 'Løyper'}.ppen`
}

/**
 * Løypa med Purple Pens id-er: postene og løypene nummereres 1, 2, 3 … i den
 * rekkefølgen de står.
 *
 * Purple Pen vil ha tall som id, mens OCAD-postene heter det koden deres heter
 * (`ocad:S1`, `ocad:31`). Alt som peker på en post eller en løype, følger med.
 * OCAD har én forbindelseslinje per løype; Purple Pen deler strekket mellom
 * løypene, så det første strekket for hvert postpar blir stående — det med
 * knekk eller merking foran et rett.
 */
export function medPurplePenIder(event: EventData): EventData {
  return purplePenIder(event).event
}

/** Som `medPurplePenIder`, og med hvilken id hver post og hver løype fikk: gammel → ny. */
export function purplePenIder(event: EventData): {
  event: EventData
  nyId: Map<string, string>
  nyLøypeId: Map<string, string>
} {
  const post = new Map(event.controls.map((c, i) => [c.id, postId('ppen', String(i + 1))]))
  const løype = new Map(event.courses.map((c, i) => [c.id, String(i + 1)]))
  const p = (id: string) => post.get(id) ?? id
  const l = (id: string) => løype.get(id) ?? id
  const nøkler = <T>(r: Record<string, T> | undefined, f: (id: string) => string) =>
    r ? Object.fromEntries(Object.entries(r).map(([k, v]) => [f(k), v])) : undefined
  const utenTomme = <T extends object>(o: T): T =>
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

  const controls: Control[] = event.controls.map((c) => ({ ...c, id: p(c.id) }))
  const courses = event.courses.map((c, i) =>
    utenTomme({
      ...c,
      id: l(c.id),
      orden: c.orden ?? i + 1,
      controlIds: c.controlIds.map(p),
      nummerplass: nøkler(c.nummerplass, p),
      ringklipp: nøkler(c.ringklipp, p),
      poeng: nøkler(c.poeng, p),
      tekstlinjer: c.tekstlinjer?.map((t) => (t.postId ? { ...t, postId: p(t.postId) } : t)),
      ledd: c.ledd?.map((d) => ({ ...d, postId: p(d.postId) })),
      klyper: medNyeIder(c.klyper, p),
      tsjekkisk: c.tsjekkisk && medAndreIder(c.tsjekkisk, p, l),
    }),
  )

  let legs: Leg[] | undefined
  if (event.legs) {
    const perPar = new Map<string, Leg>()
    const vekt = (leg: Leg) => (leg.bends.length > 0 || leg.merking !== 'ingen' ? 1 : 0)
    for (const leg of event.legs) {
      const ny: Leg = { ...leg, fromId: p(leg.fromId), toId: p(leg.toId) }
      delete ny.courseId
      const nøkkel = `${ny.fromId}>${ny.toId}`
      const finnes = perPar.get(nøkkel)
      if (!finnes || vekt(ny) > vekt(finnes)) perPar.set(nøkkel, ny)
    }
    legs = [...perPar.values()]
  }

  const iLøyper = <T extends { løyper?: string[]; deler?: Record<string, number[]> }>(o: T): T =>
    utenTomme({ ...o, løyper: o.løyper?.map(l), deler: nøkler(o.deler, l) })

  // Påtrykket i en OCAD-fil har ingen id, og Purple Pen-skriveren går på den.
  // Nummerrekka er felles med layoutobjektene.
  let nummer = Math.max(
    0,
    ...[...(event.symboler ?? []), ...(event.objekter ?? [])].map((o) => Number(o.id) || 0),
  )

  const ut = utenTomme({
    ...event,
    controls,
    courses,
    legs,
    veivalg: event.veivalg && medVeivalgIder(event.veivalg, p, l),
    symboler: event.symboler?.map((s) => ({ ...iLøyper(s), id: s.id ?? String(++nummer) })),
    objekter: event.objekter?.map(iLøyper),
  })
  return { event: ut, nyId: post, nyLøypeId: løype }
}

/**
 * Et område med hull som én ring: Purple Pen har ikke hull i påtrykket. Ringen
 * går inn til hvert hull der det er kortest, rundt det motsatt vei, og ut igjen.
 */
export function utenHull(s: Kartsymbol): Kartsymbol {
  if (!s.hull?.length) return s
  const { hull, ...resten } = s
  const areal = (r: readonly Punkt[]) =>
    r.reduce((sum, p, i) => sum + p.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * p.y, 0)
  let ring = [...s.punkter]
  const vei = Math.sign(areal(ring))
  for (const h of hull) {
    if (h.length < 3) continue
    const inne = Math.sign(areal(h)) === vei ? [...h].reverse() : h
    let best = { i: 0, j: 0, d: Infinity }
    ring.forEach((p, i) =>
      inne.forEach((q, j) => {
        const d = Math.hypot(p.x - q.x, p.y - q.y)
        if (d < best.d) best = { i, j, d }
      }),
    )
    const rundt = [...inne.slice(best.j), ...inne.slice(0, best.j + 1)]
    ring = [...ring.slice(0, best.i + 1), ...rundt, ...ring.slice(best.i)]
  }
  return { ...resten, punkter: ring }
}

/**
 * Løypa som en ny Purple Pen-fil.
 *
 * Fila bygges i to steg, begge med kode appen alt har: et tomt arrangement
 * (`byggUtkastPpen`, det samme som klasseplanen blir til), og så løypa skrevet
 * inn i det med samme skriver som løypeleggeren lagrer med (`skrivLøyperPpen`).
 * Skriveren leser fila tilbake og holder den opp mot løypa, så det som kommer
 * ut her, er løypa slik den faktisk står i fila.
 */
export function tilPurplePen(
  event: EventData,
  /** Kartfila det nye arrangementet skal vise til, når den er kjent. */
  kartfil?: string,
): {
  text: string
  event: EventData
  merknader: string[]
  nyId: Map<string, string>
  nyLøypeId: Map<string, string>
} {
  const { event: medIder, nyId, nyLøypeId } = purplePenIder(event)
  const mål = medIder.symboler ? { ...medIder, symboler: medIder.symboler.map(utenHull) } : medIder
  const kjent = new Set<string>([...Object.values(PPEN_SYMBOL), 'kutt'])
  const ukjent = [...new Set((mål.symboler ?? []).filter((s) => !kjent.has(s.art)).map((s) => s.art))]
  const tom = byggUtkastPpen(
    event.title || 'Løyper',
    {
      courses: [],
      // En OCAD-løypefil oppgir ingen norm; da avgjør kartets målestokk.
      sprint:
        (filnorm(event.kartnorm, event.mapScale) ?? normForMålestokk(event.mapScale)) === 'issprom',
    },
    null,
    bareFilnavn(kartfil || event.mapFile || '') || undefined,
  )
  const ut = skrivLøyperPpen(tom, mål)
  return {
    ...ut,
    merknader: [
      ...ut.merknader,
      ...ukjent.map((art) => `Påtrykket «${art}» er ikke med: Purple Pen har ikke noe slag for det.`),
    ],
    nyId,
    nyLøypeId,
  }
}
