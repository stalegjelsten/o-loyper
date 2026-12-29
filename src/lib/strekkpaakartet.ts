/**
 * Strekkene slik de skal stå på ett bestemt kart.
 *
 * En bue rundt en post (`bueRundtPost`) er vanlige knekkpunkter på strekket, og
 * strekket er felles for alle løypene, variantene og delene. Buen har bare noe
 * å gå utenom der ringen til posten er tegnet: på den andre siden av en
 * kartvending, eller i en variant uten posten, ville den vært en omvei uten
 * grunn. Her tas slike buer ut av strekkene som tegnes, sammen med klippene
 * som ble laget der de krysset et annet strekk. Løypa selv røres ikke, så buen
 * er der igjen når posten er det.
 */

import { buerI } from './bueform'
import { banelengde, legNøkkel, legOppslag, medFulgteKlipp, projiser, punktLangs } from './legs'
import type { Course, EventData, Leg, Punkt } from './types'

/** Så nær en bue er midten av et klipp som ble laget for den. */
const VED_BUEN_MM = 0.05

/** Alle strekkene i løypene, også i greinene, som [fra, til]. */
function alleStrekk(courses: readonly Course[]): [string, string][] {
  return courses.flatMap((l): [string, string][] => {
    if (!l.ledd?.length) return l.controlIds.slice(1).map((til, i) => [l.controlIds[i]!, til])
    const perId = new Map(l.ledd.map((x) => [x.id, x.postId]))
    return l.ledd.flatMap((x): [string, string][] => {
      const til = x.neste ? perId.get(x.neste) : undefined
      return til && til !== x.postId ? [[x.postId, til]] : []
    })
  })
}

/**
 * Strekkene i løypa, som `legOppslag`, uten buer rundt poster som ikke er på
 * kartet. `synlige` er postene med ring på kartet, og `par` strekkene som
 * tegnes. Et strekk det ikke er noe å endre på, er det samme objektet som før.
 */
export function strekkPåKartet(
  event: Pick<EventData, 'controls' | 'courses' | 'legs'>,
  løypeId: string | undefined,
  synlige: ReadonlySet<string>,
  par: Iterable<{ fromId: string; toId: string }>,
): Map<string, Leg> {
  const lagret = legOppslag(event.legs ?? [], løypeId)
  const medBuer = (event.legs ?? []).filter((l) => buerI(l, event.controls).length > 0)
  if (medBuer.length === 0) return lagret

  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const tegnes = new Set([...par].map((s) => legNøkkel(s.fromId, s.toId)))
  const bane = (leg: Leg): Punkt[] | null => {
    const fra = perId.get(leg.fromId)
    const til = perId.get(leg.toId)
    return fra && til ? [fra, ...leg.bends, til] : null
  }
  const påStrekket = (leg: Leg) => lagret.get(legNøkkel(leg.fromId, leg.toId)) === leg && tegnes.has(legNøkkel(leg.fromId, leg.toId))

  // Buene som ikke står på dette kartet: rundt en post som ikke er der, eller
  // på et strekk som ikke er det.
  const borte: Punkt[][] = []
  for (const leg of medBuer) {
    for (const b of buerI(leg, event.controls)) {
      if (!påStrekket(leg) || !synlige.has(b.postId)) borte.push(b.plasser.map((i) => leg.bends[i]!))
    }
  }
  let andre: Punkt[][] | null = null
  /** Banene til strekkene i løypene som ikke tegnes her. */
  const utenfor = () =>
    (andre ??= alleStrekk(event.courses).flatMap(([a, b]) => {
      const nøkkel = legNøkkel(a, b)
      const [fra, til] = [perId.get(a), perId.get(b)]
      return tegnes.has(nøkkel) || !fra || !til ? [] : [[fra, ...(lagret.get(nøkkel)?.bends ?? []), til]]
    }))
  const ved = (baner: readonly Punkt[][], p: Punkt) => baner.some((b) => projiser(b, p).avstand <= VED_BUEN_MM)

  const ut = new Map(lagret)
  for (const [nøkkel, leg] of lagret) {
    if (!tegnes.has(nøkkel)) continue
    const hel = bane(leg)
    if (!hel) continue
    const buer = buerI(leg, event.controls)
    const skjult = new Set(buer.filter((b) => !synlige.has(b.postId)).flatMap((b) => b.plasser))
    const egne = buer.filter((b) => synlige.has(b.postId)).map((b) => b.plasser.map((i) => leg.bends[i]!))
    // Et klipp ble lagt der en bue krysset et annet strekk. Uten den ene av dem
    // på kartet er det bare et hull i streken.
    const klipp = leg.klipp?.filter((k) => {
      const midt = punktLangs(hel, Math.min(banelengde(hel), k.fra + k.lengde / 2))
      return !ved(borte, midt) && !(ved(egne, midt) && ved(utenfor(), midt))
    })
    if (skjult.size === 0 && klipp?.length === leg.klipp?.length) continue
    // Der merkinga begynner eller slutter, er en knekk som må stå.
    const skille = leg.merkeSkille
    const beholdt = leg.bends.filter(
      (p, i) => !skjult.has(i) || (skille && Math.hypot(p.x - skille.x, p.y - skille.y) < 0.01),
    )
    const medKlipp: Leg = { ...leg, ...(klipp ? { klipp } : {}) }
    ut.set(nøkkel, medFulgteKlipp({ ...medKlipp, bends: beholdt }, medKlipp, hel[0]!, hel[hel.length - 1]!))
  }
  return ut
}
