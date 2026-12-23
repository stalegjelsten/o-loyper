/**
 * Hvordan en kommentar ser ut i kartet.
 *
 * Ligger for seg selv, som postsymbolet, fordi utseendet er en egen avgjørelse
 * fra hvordan kartet settes sammen — og fordi det da kan prøves ut uten et
 * kart å tegne på.
 */

import { arrowAngleDeg, erNotat, type Annotation } from './annotations'

/** Ravgult skiller kommentarene fra både løypepåtrykket og statusfargene. */
export const KOMMENTAR_FARGE = '#e08a00'
export const KOMMENTAR_LØST = '#9a9aa8'

/**
 * Notatene er lysegule, som en huskelapp på papirkartet.
 *
 * Dempet med vilje: et notat er ikke en oppgave, og skal ikke rope like høyt
 * som en kommentar noen venter svar på. Ser man ti lapper i kartet, skal det gå
 * an å se hvilke av dem som krever noe, uten å åpne en eneste.
 */
export const NOTAT_FARGE = '#f2d16b'

/** Den mørke kanten rundt både pilhode, lapp og pilskaft. */
export const KOMMENTAR_KANT = '#4a3200'

/**
 * Bredden på pilskaftet i piksler, og på den mørke kanten under det.
 *
 * Fast pikselmål, i motsetning til løypestrekkene: en kommentar er ikke
 * løypepåtrykk, og skal være like tydelig uansett hvor langt ut man har
 * zoomet. Kanten gjør den lesbar både over lyst åpent lende, der ravgult
 * ligner underlaget, og over mørk skog.
 */
export const PILSKAFT_PX = 4
export const PILSKAFT_KANT_PX = 7.5

/**
 * Punktet i tegneruta der pilspissen sitter.
 *
 * Symbolet tegnes i en 24 × 24 rute som markøren sentrerer på punktet, altså
 * i (12, 12). Pila peker på det den handler om, så det er spissen som skal
 * ligge der — ikke midten av pilhodet. Formen tegnes med spissen i (12, 2) og
 * skyves derfor ned hit, og roteres om det samme punktet.
 */
const SENTER = 12
const SPISS_Y = 2
const SPISS_TIL_SENTER = SENTER - SPISS_Y

/**
 * Tegner en kommentar: en lapp der den ble satt, eller et pilhode som peker
 * på det pila handler om.
 *
 * En løst kommentar blir stående, men dempet. Å fjerne den ville skjult at
 * spørsmålet har vært stilt — og nettopp det er ofte verdt å vite når man står
 * i terrenget og lurer på om noen har tenkt på dette før.
 */
export function kommentarSvg(annotation: Annotation, valgt: boolean): string {
  const notat = erNotat(annotation)
  // Et notat er ingen oppgave, og har derfor ingen løst-tilstand å tegne.
  const løst = !notat && annotation.status === 'løst'
  const farge = løst
    ? KOMMENTAR_LØST
    : notat
      ? NOTAT_FARGE
      : KOMMENTAR_FARGE
  const strek = valgt ? 3 : 2
  const px = valgt ? 34 : 28

  const g = annotation.geometry
  const form =
    g.kind !== 'pil'
      ? // Et strekk har linja i kartet og lappen midt på den. // Lapp med brettet hjørne, som en gul huskelapp på papirkartet.
        `<path d="M3 3 H21 V16 L16 21 H3 Z" fill="${farge}" fill-opacity="${løst ? 0.5 : 0.92}"
           stroke="${KOMMENTAR_KANT}" stroke-width="${strek}" stroke-linejoin="round"/>
         <path d="M21 16 H16 V21" fill="none" stroke="${KOMMENTAR_KANT}" stroke-width="${strek}"
           stroke-linejoin="round"/>`
      : // Pilhodet henger bakover fra spissen, langs skaftet det avslutter.
        // Rekkefølgen leses høyre til venstre: formen skyves først ned så
        // spissen havner i midten, og dreies så om den.
        `<path d="M${SENTER} ${SPISS_Y} L21 21 L${SENTER} 16.5 L3 21 Z" fill="${farge}" fill-opacity="${løst ? 0.5 : 0.95}"
           stroke="${KOMMENTAR_KANT}" stroke-width="${strek}" stroke-linejoin="round"
           transform="rotate(${arrowAngleDeg(
             g.from,
             g.to,
           ).toFixed(1)} ${SENTER} ${SENTER}) translate(0 ${SPISS_TIL_SENTER})"/>`

  // Uløste kommentarer med svar har en prikk, så en pågående samtale er synlig
  // fra kartet uten at man må åpne hver enkelt. Notatene har ingen: der er det
  // ingen som venter på noe.
  const prikk =
    annotation.replies.length > 0 && !løst && !notat
      ? `<circle cx="21" cy="4" r="3.4" fill="#c62828" stroke="#fff" stroke-width="1.4"/>`
      : ''

  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24"
    style="overflow:visible;display:block;filter:drop-shadow(0 1px 2px rgb(0 0 0 / 0.4))">
    ${form}${prikk}</svg>`
}

/**
 * Trådkorset som vises på punktet mens det dras med mus, i stedet for
 * pekeren: et kors med hull på midten, så det ikke dekker punktet man sikter
 * på, og armer som når ut over ringen rundt, så de kan legges langs en sti
 * eller et gjerde. Som korset i en post som dras (`post-sikte` i
 * lib/postsymbol.ts). Skjermpiksler, med midten i (0, 0).
 */
export function sikteSvg(): string {
  const hull = 5
  const arm = 30
  const d =
    `M${-arm} 0H${-hull}M${hull} 0H${arm}` + `M0 ${-arm}V${-hull}M0 ${hull}V${arm}`
  return (
    `<svg class="sikte" width="${arm * 2}" height="${arm * 2}" viewBox="${-arm} ${-arm} ${arm * 2} ${arm * 2}" aria-hidden="true">` +
    `<path d="${d}" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="var(--sikte-farge, #26262e)" stroke-width="1.5"/>` +
    `</svg>`
  )
}

/**
 * Innmaten i et håndtak: trådkorset på punktet, armen ned, og knotten å ta i.
 * Med mus vises i stedet `sikteSvg` mens punktet dras (`.handtak.drar`).
 *
 * Bare knotten tar imot trykk; resten er til øyet. Målene ligger i stilarket,
 * der de kan leses sammen med resten av det som skal treffes med hanske.
 */
export function handtakHtml(etikett?: string): string {
  const trygg = (etikett ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  return (
    `<div class="handtak-kryss"></div>` +
    sikteSvg() +
    `<div class="handtak-arm"></div>` +
    `<div class="handtak-knott">${trygg}</div>`
  )
}
