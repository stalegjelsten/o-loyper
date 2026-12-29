/**
 * Det sammenligningen av løperne legger i kartet. Ruta skriver, og kartet
 * lytter selv, som på `Avspillingsklokke`: da tegnes ikke resten av appen på
 * nytt mens musa går over grafen. Alt er i kartets millimeter.
 */
export interface Kartsted {
  x: number
  y: number
}

/** En løper på stedet det pekes på i grafen. */
export interface Kartpek extends Kartsted {
  farge: string
}

/** Det «To og to» viser på strekkene. */
export interface Kartduell {
  /** Mellom der de to var like lenge etter at de skilte lag. */
  streker: { fra: Kartsted; til: Kartsted; farge: string; dekning: number }[]
  /** Sporet til den som er raskest, tykkere jo mer hen vinner (px). */
  spor: { punkter: Kartsted[]; farge: string; bredde: number }[]
  /** Hvor mye raskere den ene var på et stykke. */
  lapper: (Kartsted & { tekst: string; tittel: string; farge: string })[]
}

export class Sporkartlag {
  pek: readonly Kartpek[] = []
  /** Biten av et spor som er framhevet: der løperen tapte mest. */
  bit: readonly Kartsted[] = []
  duell: Kartduell | null = null
  #lyttere = new Set<() => void>()

  abonner = (lytter: () => void) => {
    this.#lyttere.add(lytter)
    return () => {
      this.#lyttere.delete(lytter)
    }
  }

  #meld() {
    for (const l of this.#lyttere) l()
  }

  settPek(pek: readonly Kartpek[], bit: readonly Kartsted[] = []) {
    if (pek.length === 0 && bit.length === 0 && this.pek.length === 0 && this.bit.length === 0) return
    this.pek = pek
    this.bit = bit
    this.#meld()
  }

  settDuell(duell: Kartduell | null) {
    if (duell === this.duell) return
    this.duell = duell
    this.#meld()
  }
}
