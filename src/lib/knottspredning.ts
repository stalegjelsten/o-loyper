/**
 * Knottene til håndtakene i kartet henger et stykke under punktet sitt (se
 * `DragHandle` i MapView). Står to punkter nær hverandre på skjermen — en post
 * og nummeret dens, eller hjørnene på en liten postbeskrivelse når kartet er
 * zoomet ut — havner knottene oppå hverandre, og man treffer feil.
 *
 * Her skyves knotter som ville overlappet, fra hverandre sidelengs. Punktet
 * står der det står; bare knotten (og armen ned til den) flyttes.
 */

export interface Knott {
  /** Punktet på skjermen, i piksler. */
  x: number
  y: number
  /** Bredden på knotten i piksler. */
  bredde: number
}

/** Luft mellom to knotter som står side om side. */
const LUFT = 6
/** Knottene er like høye; står de nærmere enn dette loddrett, kan de kollidere. */
const HØYDE = 56

/**
 * Hvor langt hver knott skal skyves sidelengs (piksler, positivt mot høyre),
 * så ingen knotter overlapper. Knotter som står fritt, blir der de er. En
 * klynge spres likt til begge sider av der knottene ville stått, så den
 * flytter seg minst mulig.
 */
export function spredKnotter(knotter: readonly Knott[]): number[] {
  const n = knotter.length
  const dx = new Array<number>(n).fill(0)
  if (n < 2) return dx

  // Rekkefølgen fra venstre mot høyre holdes: står to punkter likt, går den
  // første til venstre.
  const orden = [...knotter.keys()].sort((a, b) => knotter[a].x - knotter[b].x || a - b)

  // Klynger: knotter som (via hverandre) står så nær at de må dele plass.
  // Hver klynge legges ut på rad, sentrert om snittet av der de ville stått.
  const plassert = new Array<boolean>(n).fill(false)
  for (const start of orden) {
    if (plassert[start]) continue
    const klynge = [start]
    plassert[start] = true
    for (let k = 0; k < klynge.length; k++) {
      const a = knotter[klynge[k]]
      for (const j of orden) {
        if (plassert[j]) continue
        const b = knotter[j]
        if (
          Math.abs(a.y - b.y) < HØYDE &&
          Math.abs(a.x - b.x) < (a.bredde + b.bredde) / 2 + LUFT
        ) {
          klynge.push(j)
          plassert[j] = true
        }
      }
    }
    if (klynge.length < 2) continue
    klynge.sort((a, b) => knotter[a].x - knotter[b].x || a - b)
    const total =
      klynge.reduce((s, i) => s + knotter[i].bredde, 0) + LUFT * (klynge.length - 1)
    const midt = klynge.reduce((s, i) => s + knotter[i].x, 0) / klynge.length
    let x = midt - total / 2
    for (const i of klynge) {
      const senter = x + knotter[i].bredde / 2
      dx[i] = senter - knotter[i].x
      x += knotter[i].bredde + LUFT
    }
  }
  return dx
}
