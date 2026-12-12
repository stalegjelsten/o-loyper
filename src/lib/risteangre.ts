/**
 * Hindrer iOS i å tilby «Angre skriving» når telefonen ristes.
 *
 * Safari legger hver skriving i et felt inn i sidens felles angrestabel, og
 * stabelen blir liggende etter at feltet er lukket og borte. Å riste telefonen
 * — som skjer hele tiden i skogen, i en lomme, i et løp — spør da om å angre en
 * kommentar som for lengst er lagret. I beste fall er det et irriterende
 * spørsmål; i verste fall trykker en hanske «Angre».
 *
 * To ting gjøres:
 *
 * 1. **Stabelen tømmes når skrivingen er over.** Det eneste WebKit tømmer
 *    angrestabelen for, er at en ramme lukker dokumentet sitt
 *    (`FrameLoader::closeURL` → `Editor::clearUndoRedoOperations`), og stabelen
 *    er felles for hele siden. Så en usynlig, tom iframe settes inn og tas ut
 *    igjen (`slippRamme`): idet den løsnes, tømmes alt siden har skrevet.
 *    (Å sette verdien i et felt fra skript, som vernet gjorde før, tømmer
 *    ingenting i Safari — derfor kom «Angre skriving» tilbake.) Det gjøres når
 *    fokus forlater et tekstfelt — og når noen trykker på skjermen uten at noe
 *    felt har fokus, som fanger feltet som forsvant uten å miste fokus først.
 *    Bare etter at noe faktisk er skrevet, så det ikke koster noe ellers.
 *
 *    Safari sender ingen `focusout` når et felt med fokus tas ut av siden, og
 *    det er akkurat det som skjer når postkoden lagres: feltet byttes ut med
 *    knappen idet man trykker «Lagre» eller Enter. Trykket på «Lagre» kommer
 *    mens feltet ennå har fokus, så det tømmer ingenting, og går telefonen
 *    rett i lomma etterpå, blir angringen liggende. Derfor holdes det øye med
 *    feltet det sist ble skrevet i, og tømmes så snart det er borte fra siden.
 *
 *    Et felt med fokus regnes som i bruk, og da tømmes ingenting — men ikke
 *    hvis appen selv har tømt det etter at teksten ble sendt, slik svarfeltet
 *    i en kommentar og navnefeltet i tildelingen gjør. Der står markøren
 *    igjen i et tomt felt etter Enter eller «Send», og en risting tilbød å
 *    hente tilbake teksten som alt er sendt. Det samme gjelder et felt som har
 *    fokus, men ikke vises. Slike felt slippes (på en berøringsskjerm, eller
 *    når feltet ikke vises), og stabelen tømmes.
 * 2. **Angring utenfor feltet man står i, avvises.** Kommer en angring likevel
 *    gjennom, og det er ikke feltet med fokus den gjelder, stoppes den.
 *
 * Inne i et felt som har fokus virker angring som før: der er det et verktøy,
 * ikke en felle.
 */
export function hindreRisteangre(
  nullstill: () => void = slippRamme,
): () => void {
  if (typeof document === 'undefined') return () => {}

  let skittent = false
  /** Feltet det sist ble skrevet i, så lenge stabelen ikke er tømt. */
  let sisteFelt: HTMLElement | null = null
  /** Det som sto i `sisteFelt` etter siste skriving. */
  let sisteVerdi = ''
  const vakt =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => tøm())

  const erTekstfelt = (el: EventTarget | null): el is HTMLElement =>
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement &&
      ![
        'checkbox',
        'radio',
        'button',
        'submit',
        'range',
        'file',
        'color',
      ].includes(el.type)) ||
    (el instanceof HTMLElement && el.isContentEditable)

  const verdi = (el: HTMLElement): string | null =>
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el.value
      : null

  const synlig = (el: HTMLElement) =>
    typeof el.checkVisibility !== 'function' || el.checkVisibility()

  const påTelefon = () =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches

  /** Om feltet med fokus fortsatt er noe noen skriver i. */
  const iBruk = (el: HTMLElement) =>
    synlig(el) &&
    // Appen har tømt feltet selv: teksten er sendt, skrivingen er over.
    !(el === sisteFelt && sisteVerdi !== '' && verdi(el) === '')

  const tøm = () => {
    if (!skittent) return
    const aktiv = document.activeElement
    if (erTekstfelt(aktiv)) {
      if (iBruk(aktiv)) return
      // Med mus og tastatur blir et sendt felt stående klart for neste svar;
      // der ristes ingenting. Et felt som ikke vises, slippes uansett.
      if (synlig(aktiv) && !påTelefon()) return
      aktiv.blur()
      if (erTekstfelt(document.activeElement)) return
    }
    skittent = false
    sisteFelt = null
    sisteVerdi = ''
    vakt?.disconnect()
    nullstill()
  }

  const vedInput = (e: Event) => {
    const felt = e.target
    if (!erTekstfelt(felt)) return
    skittent = true
    // Verdien leses etter at appen har fått svare på skrivingen: et felt som
    // avviser et tegn, skal ikke se ut som et felt appen har tømt.
    window.setTimeout(() => {
      if (sisteFelt === felt) sisteVerdi = verdi(felt) ?? ''
    }, 0)
    if (sisteFelt === felt) return
    sisteFelt = felt
    // Følger bare med mens det er noe å tømme, så siden ellers går fri.
    vakt?.observe(document.body, { childList: true, subtree: true })
  }

  // Skjermen slukkes eller appen legges bort: siste sjanse før lomma. Står
  // markøren ennå i et felt, går telefonen i lomma med tastaturet oppe, og
  // feltet ville holdt på angringen til neste gang skjermen tennes. Så på en
  // berøringsskjerm slippes feltet først. Med mus og tastatur blir det
  // stående: der er det å bytte fane mens man skriver, ikke å løpe.
  const vedSynlighet = () => {
    if (document.visibilityState !== 'hidden') return
    const aktiv = document.activeElement
    if (erTekstfelt(aktiv) && påTelefon()) aktiv.blur()
    tøm()
  }

  // Fokus går gjerne fra ett felt rett til et annet; vent til det har satt seg.
  const vedFokusUt = () => window.setTimeout(tøm, 0)

  // Etter Enter eller et trykk på «Send»: har appen tømt feltet, er det sendt.
  const etterpå = () => window.setTimeout(tøm, 0)
  const vedTast = (e: KeyboardEvent) => {
    if (e.key === 'Enter') etterpå()
  }

  const vedBeforeInput = (e: InputEvent) => {
    if (e.inputType !== 'historyUndo' && e.inputType !== 'historyRedo') return
    if (
      e.target !== document.activeElement ||
      !erTekstfelt(e.target) ||
      !iBruk(e.target)
    ) {
      e.preventDefault()
    }
  }

  document.addEventListener('input', vedInput, true)
  document.addEventListener('focusout', vedFokusUt, true)
  document.addEventListener('pointerdown', tøm, true)
  document.addEventListener('click', etterpå, true)
  document.addEventListener('keydown', vedTast, true)
  document.addEventListener('beforeinput', vedBeforeInput, true)
  document.addEventListener('visibilitychange', vedSynlighet)

  return () => {
    vakt?.disconnect()
    document.removeEventListener('visibilitychange', vedSynlighet)
    document.removeEventListener('input', vedInput, true)
    document.removeEventListener('focusout', vedFokusUt, true)
    document.removeEventListener('pointerdown', tøm, true)
    document.removeEventListener('click', etterpå, true)
    document.removeEventListener('keydown', vedTast, true)
    document.removeEventListener('beforeinput', vedBeforeInput, true)
  }
}

/**
 * Tømmer hele sidens angrestabel i WebKit: en ramme som løsnes, lukker
 * dokumentet sitt, og da sendes `ClearAllEditCommands` til appen rundt, som
 * fjerner alle angringer siden har lagt i `NSUndoManager`-en. Rammen settes
 * inn og tas ut i samme slag, så den aldri tegnes.
 */
export function slippRamme(): void {
  const ramme = document.createElement('iframe')
  ramme.setAttribute('aria-hidden', 'true')
  ramme.tabIndex = -1
  Object.assign(ramme.style, {
    position: 'fixed',
    width: '0',
    height: '0',
    border: '0',
    visibility: 'hidden',
  })
  document.body.appendChild(ramme)
  ramme.remove()
}
