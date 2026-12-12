/**
 * Kartrettinger: endringer i kartutkastet som hører sammen for den som
 * retter.
 *
 * Kartredigereren arbeider på objekter, men en retting i menneskelig forstand
 * er ofte flere: en sti som var feil, slettes, en ny tegnes, og en myr ved
 * siden av justeres. I «Kartretting» samles det som er endret siden forrige
 * retting, under én kommentar til karttegneren. I rapporten («Endringer til
 * karttegneren») blir det én post med kartet før og etter rundt alle
 * objektene, og kommentaren under.
 *
 * Det som ikke er med i noen retting, er «ventende»: det er det neste retting
 * tar med seg. Slik trengs det ingen egen opptaksknapp — alt som endres, havner
 * i rettingen som skrives nå.
 */
import type { Kartretting, Kartutkast } from './kartobjekt'

/** Nøklene til alt utkastet har endret: nye, endrede og slettede objekter. */
export function endredeNøkler(u: Kartutkast): number[] {
  return [...u.slettet, ...Object.keys(u.endret).map(Number), ...u.nye.map((o) => o.nøkkel)]
}

/** Kartrettingene, med bare de objektene som fortsatt er endret, og uten tomme. */
export function rettingene(u: Kartutkast): Kartretting[] {
  const endret = new Set(endredeNøkler(u))
  return (u.rettinger ?? [])
    .map((r) => ({ ...r, nøkler: r.nøkler.filter((n) => endret.has(n)) }))
    .filter((r) => r.nøkler.length > 0)
}

/** Det som er endret, men ikke med i noen kartretting ennå. */
export function ventende(u: Kartutkast): number[] {
  const med = new Set((u.rettinger ?? []).flatMap((r) => r.nøkler))
  return endredeNøkler(u).filter((n) => !med.has(n))
}

/** Hvilken kartretting objektet hører til, om noen. */
export function rettingFor(u: Kartutkast, nøkkel: number): Kartretting | undefined {
  return u.rettinger?.find((r) => r.nøkler.includes(nøkkel))
}

let teller = 0
const nyId = () => `r${Date.now().toString(36)}${(teller++).toString(36)}`

/**
 * Lagrer objektene som en kartretting med kommentaren. Et objekt hører til
 * én retting: står det i en annen fra før, flyttes det hit, og en retting som
 * da blir tom, forsvinner.
 */
export function medRetting(
  u: Kartutkast,
  kommentar: string,
  nøkler: number[] = ventende(u),
  id = nyId(),
): Kartutkast {
  if (nøkler.length === 0) return u
  const nye = new Set(nøkler)
  const andre = (u.rettinger ?? [])
    .map((r) => ({ ...r, nøkler: r.nøkler.filter((n) => !nye.has(n)) }))
    .filter((r) => r.nøkler.length > 0)
  return { ...u, rettinger: [...andre, { id, kommentar: kommentar.trim(), nøkler: [...nye] }] }
}

/** Ny kommentar på en kartretting. */
export function medRettingskommentar(u: Kartutkast, id: string, kommentar: string): Kartutkast {
  return {
    ...u,
    rettinger: (u.rettinger ?? []).map((r) => (r.id === id ? { ...r, kommentar } : r)),
  }
}

/** Legger objektene til i en kartretting som finnes (og tar dem ut av andre). */
export function medIRetting(u: Kartutkast, id: string, nøkler: number[]): Kartutkast {
  const r = u.rettinger?.find((x) => x.id === id)
  if (!r) return u
  return medRetting(
    { ...u, rettinger: u.rettinger!.filter((x) => x.id !== id) },
    r.kommentar,
    [...r.nøkler, ...nøkler.filter((n) => !r.nøkler.includes(n))],
    id,
  )
}

/** Tar objektet ut av kartrettingen det står i. Endringen blir værende i utkastet. */
export function utenIRetting(u: Kartutkast, nøkkel: number): Kartutkast {
  if (!rettingFor(u, nøkkel)) return u
  return {
    ...u,
    rettinger: (u.rettinger ?? []).map((r) => ({
      ...r,
      nøkler: r.nøkler.filter((n) => n !== nøkkel),
    })),
  }
}

/** Løser opp kartrettingen. Endringene blir værende i utkastet, som ventende. */
export function utenRetting(u: Kartutkast, id: string): Kartutkast {
  return { ...u, rettinger: (u.rettinger ?? []).filter((r) => r.id !== id) }
}
