/**
 * Klippene i postringene, slik de tegnes.
 *
 * En ring kan klippes på tre måter, og det som tegnes er summen av dem:
 *
 * - **For alle løyper** (`Control.ringklipp`): klippet hører til posten, og
 *   står i hver løype posten er med i — og i Alle poster. Det er det Purple
 *   Pen kaller klipp, og det som skrives som `<circle-gaps>` på posten.
 * - **For én løype** (`Course.ringklipp`): klippet hører til posten i akkurat
 *   den løypa, typisk når to poster ligger tett der, eller løypa skal ha mer
 *   klipt enn de andre.
 * - **Automatisk**: to ringer som ligger så tett at de går inn i hverandre,
 *   klippes der de overlapper, så det som står igjen er omrisset av de to
 *   sammen. Det regnes ut når kartet tegnes, ut fra postene som står på
 *   kartet sammen, og lagres ikke.
 */
import type { Control, Course, Punkt, Ringklipp } from './types'

/**
 * Klippene samlet til så få buer som mulig: hver bue starter innenfor én runde
 * (0–360) og er høyst en hel runde lang, og buer som overlapper eller møtes,
 * er slått sammen — også over 0°.
 */
export function slåSammenKlipp(klipp: readonly Ringklipp[]): Ringklipp[] {
  const buer = klipp
    .filter((k) => k.til > k.fra)
    .map((k) => {
      const fra = ((k.fra % 360) + 360) % 360
      return { fra, til: fra + Math.min(360, k.til - k.fra) }
    })
    .sort((a, b) => a.fra - b.fra)
  if (buer.length === 0) return []

  const ut: Ringklipp[] = []
  for (const b of buer) {
    const siste = ut[ut.length - 1]
    if (siste && b.fra <= siste.til) siste.til = Math.max(siste.til, b.til)
    else ut.push({ ...b })
  }
  // Den siste kan gå over 0° og inn i den første.
  if (ut.length > 1) {
    const første = ut[0]!
    const siste = ut[ut.length - 1]!
    if (siste.til >= første.fra + 360) {
      siste.til = Math.max(siste.til, første.til + 360)
      ut.shift()
    }
  }
  for (const k of ut) if (k.til - k.fra >= 360) return [{ fra: 0, til: 360 }]
  return ut
}

/** Postene som tegnes med en ring, og som kan klippes. */
export function harPostring(kind: Control['kind']): boolean {
  return kind === 'normal'
}

/**
 * Det automatiske klippet i ringene som går inn i hverandre: den delen av
 * hver ring som ligger inne i en annen ring. `radius` er ringens radius i
 * samme mål som posisjonene. Gir bare postene som får klipp.
 *
 * To ringer med sentrum `d` fra hverandre krysser der vinkelen fra retningen
 * mot den andre er `acos(d / 2r)`; buen mellom de to krysningene ligger inne
 * i den andre ringen.
 */
export function autoklipp(
  poster: readonly Control[],
  radius: number,
  posisjon: (c: Control) => Punkt = (c) => c,
): Map<string, Ringklipp[]> {
  const ringer = new Map<string, Punkt>()
  for (const c of poster) if (harPostring(c.kind) && !ringer.has(c.id)) ringer.set(c.id, posisjon(c))
  const ut = new Map<string, Ringklipp[]>()
  if (!(radius > 0)) return ut
  const liste = [...ringer]
  for (let i = 0; i < liste.length; i++) {
    const [aId, a] = liste[i]!
    for (let j = i + 1; j < liste.length; j++) {
      const [bId, b] = liste[j]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.hypot(dx, dy)
      // Samme sted (eller nesten): ingen retning å klippe i.
      if (d >= 2 * radius || d < radius * 1e-3) continue
      const halv = (Math.acos(d / (2 * radius)) * 180) / Math.PI
      const mot = (Math.atan2(dy, dx) * 180) / Math.PI
      const leggTil = (id: string, retning: number) => {
        const liste = ut.get(id) ?? []
        liste.push({ fra: retning - halv, til: retning + halv })
        ut.set(id, liste)
      }
      leggTil(aId, mot)
      leggTil(bId, mot + 180)
    }
  }
  for (const [id, k] of ut) ut.set(id, slåSammenKlipp(k))
  return ut
}

/**
 * Klippene som skal tegnes i hver ring: postens egne (for alle løyper),
 * løypas egne og de automatiske, samlet. `løype` er løypa som vises, eller
 * `null` i Alle poster. Gir bare postene som har noe klipt.
 */
export function ringklippSomTegnes(
  poster: readonly Control[],
  løype: Pick<Course, 'ringklipp'> | null | undefined,
  radius: number,
  posisjon?: (c: Control) => Punkt,
): Map<string, Ringklipp[]> {
  const auto = autoklipp(poster, radius, posisjon)
  const ut = new Map<string, Ringklipp[]>()
  for (const c of poster) {
    if (!harPostring(c.kind) || ut.has(c.id)) continue
    const alle = [
      ...(c.ringklipp ?? []),
      ...(løype?.ringklipp?.[c.id] ?? []),
      ...(auto.get(c.id) ?? []),
    ]
    if (alle.length > 0) ut.set(c.id, slåSammenKlipp(alle))
  }
  return ut
}
