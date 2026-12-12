/**
 * Bue rundt poster et nytt strekk går gjennom.
 *
 * Settes en post inn eller flyttes slik at et strekk går tvers gjennom ringen
 * til en annen post i løypa, legges strekket i en bue rundt den med det samme
 * — som om løypeleggeren hadde brukt «Bue rundt post». Der buen krysser andre
 * strekk i løypa, klippes det seneste av dem, slik tegningen ellers gjør det,
 * og klippet lagres så det også står i løypefila.
 *
 * Bare gjennomganger som er nye, rettes: strekket er nytt, eller en av
 * postene er flyttet eller kommet med i løypa. Et strekk løypeleggeren selv
 * har knekt eller tatt buen av, får stå slik det er.
 */

import { alleVarianter, harGafling } from './gafling'
import { legNøkkel, skjæring } from './legs'
import {
  bueRundtPost,
  fjernBueRundtPost,
  leggTilStrekklipp,
  strekkbane,
  type Løypeutkast,
} from './loypelegging'
import type { Control, EventData, Punkt } from './types'

export interface Buemål {
  /** Hvor langt fra postens midte buen går, i kartfilas millimeter. */
  radius: (post: Control) => number
  /** Hvor langt kuttet går på hver side av en krysning, se `kuttKryssinger`. */
  kryssluft: number
}

/** Postrekkefølgene i hver løype, med én per variant når løypa er gaflet. */
function sekvenser(event: EventData): string[][] {
  return event.courses.flatMap((løype) => {
    if (harGafling(løype)) {
      const v = alleVarianter(event, løype)
      if (v.length > 0) return v.map((x) => x.controlIds)
    }
    return [løype.controlIds]
  })
}

const harRing = (c: Control) => c.kind === 'normal' || c.kind === 'start' || c.kind === 'finish'
const sammeSted = (a: Punkt, b: Punkt) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01

/** Strekk og post som går i samme løype: nøkkel → [fra, til, post]. */
function kandidater(event: EventData): Map<string, [string, string, string]> {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const ut = new Map<string, [string, string, string]>()
  for (const sek of sekvenser(event)) {
    const poster = [...new Set(sek)].map((id) => perId.get(id)).filter((c): c is Control => Boolean(c && harRing(c)))
    for (let i = 1; i < sek.length; i++) {
      const fra = perId.get(sek[i - 1]!)
      const til = perId.get(sek[i]!)
      if (!fra || !til || fra.id === til.id) continue
      for (const p of poster) {
        if (p.id === fra.id || p.id === til.id || sammeSted(p, fra) || sammeSted(p, til)) continue
        ut.set(`${fra.id}\0${til.id}\0${p.id}`, [fra.id, til.id, p.id])
      }
    }
  }
  return ut
}

export function buerForNyeGjennomganger(
  før: Løypeutkast,
  etter: Løypeutkast,
  mål: Buemål,
): Løypeutkast {
  if (før === etter) return etter
  const gamle = kandidater(før.event)
  const gammelPos = new Map(før.event.controls.map((c) => [c.id, c]))
  const perId = new Map(etter.event.controls.map((c) => [c.id, c]))
  const uendret = (id: string) => {
    const a = gammelPos.get(id)
    const b = perId.get(id)
    return Boolean(a && b && sammeSted(a, b))
  }

  let ut = etter
  const endret = new Set<string>()
  for (const [nøkkel, [fraId, tilId, postId]] of kandidater(etter.event)) {
    // Fantes paret før, med postene på samme sted, er det ikke nytt.
    if (gamle.has(nøkkel) && uendret(fraId) && uendret(tilId) && uendret(postId)) continue
    const post = perId.get(postId)!
    let neste = ut
    // En bue rundt der posten sto før, hører ikke hjemme lenger.
    const gammel = gammelPos.get(postId)
    if (gamle.has(nøkkel) && gammel) {
      neste = fjernBueRundtPost(neste, fraId, tilId, gammel, mål.radius(gammel))
    }
    neste = bueRundtPost(neste, fraId, tilId, post, mål.radius(post))
    if (neste !== ut) {
      ut = neste
      endret.add(legNøkkel(fraId, tilId))
    }
  }
  if (endret.size === 0) return etter
  return klippKryssinger(etter, ut, endret, mål)
}

/**
 * Klipper der strekkene med ny bue krysser andre strekk i løypa — bare
 * krysningene som er nye. Det seneste strekket i løypa klippes, som i
 * `kuttKryssinger`, og strekk som møtes i en post, klippes ikke.
 */
function klippKryssinger(
  før: Løypeutkast,
  etter: Løypeutkast,
  endret: Set<string>,
  mål: Buemål,
): Løypeutkast {
  const perId = new Map(etter.event.controls.map((c) => [c.id, c]))
  const klipp: { fraId: string; tilId: string; d: number; halv: number }[] = []

  for (const sek of sekvenser(etter.event)) {
    const strekk = sek.slice(1).map((til, i) => [sek[i]!, til] as const)
    for (let i = 0; i < strekk.length; i++) {
      for (let j = i + 2; j < strekk.length; j++) {
        const [a0, a1] = strekk[i]!
        const [b0, b1] = strekk[j]!
        if (!endret.has(legNøkkel(a0, a1)) && !endret.has(legNøkkel(b0, b1))) continue
        if (a0 === a1 || b0 === b1) continue
        const gamle = kryss(strekkbane(før.event, a0, a1), strekkbane(før.event, b0, b1))
        const tidlig = strekkbane(etter.event, a0, a1)
        const sen = strekkbane(etter.event, b0, b1)
        const ender = [a0, a1, b0, b1].map((id) => perId.get(id)).filter((c): c is Control => Boolean(c))
        for (const k of kryss(tidlig, sen)) {
          if (gamle.some((g) => sammeSted(g.punkt, k.punkt) || Math.hypot(g.punkt.x - k.punkt.x, g.punkt.y - k.punkt.y) < 0.5)) continue
          // Inne i ringen til en av postene er linja borte uansett.
          if (ender.some((c) => Math.hypot(c.x - k.punkt.x, c.y - k.punkt.y) < mål.radius(c))) continue
          const halv = Math.min(mål.kryssluft / Math.max(k.sin, 0.2), mål.kryssluft * 3)
          klipp.push({ fraId: b0, tilId: b1, d: k.langsB, halv })
        }
      }
    }
  }

  let ut = etter
  const sett = new Set<string>()
  for (const { fraId, tilId, d, halv } of klipp) {
    const nøkkel = `${fraId}\0${tilId}\0${Math.round(d * 100)}`
    if (sett.has(nøkkel)) continue
    sett.add(nøkkel)
    ut = leggTilStrekklipp(ut, fraId, tilId, d - halv, d + halv)
  }
  return ut
}

/** Der to brukne linjer krysser hverandre: punktet, avstanden langs den andre, og vinkelens sinus. */
function kryss(a: Punkt[], b: Punkt[]): { punkt: Punkt; langsB: number; sin: number }[] {
  const ut: { punkt: Punkt; langsB: number; sin: number }[] = []
  for (let i = 1; i < a.length; i++) {
    let langsB = 0
    for (let j = 1; j < b.length; j++) {
      const c = b[j - 1]!
      const d = b[j]!
      const l = Math.hypot(d.x - c.x, d.y - c.y)
      // Andelen langs b finnes ved å bytte om på linjene.
      const s = skjæring(c, d, a[i - 1]!, a[i]!)
      if (s) {
        ut.push({
          punkt: { x: c.x + s.t * (d.x - c.x), y: c.y + s.t * (d.y - c.y) },
          langsB: langsB + s.t * l,
          sin: s.sin,
        })
      }
      langsB += l
    }
  }
  return ut
}
