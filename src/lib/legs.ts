import type { Leg, Punkt } from './types'

/**
 * Geometrien i et strekk mellom to poster.
 *
 * Et strekk er ikke alltid den rette linja mellom to ringer. Løypeleggeren kan
 * ha lagt inn en knekk for å komme utenom et forbudt område eller et hjørne av
 * kartet, og deler av strekket kan være merket i terrenget. Begge deler må vises
 * slik de er tegnet: en knekk som ikke vises, flytter linja over terreng løperen
 * ikke skal inn i, og en merking som ikke vises, ser ut som et fritt veivalg.
 */

/** Én sammenhengende bit av et strekk, enten merket eller ikke. */
export interface Strekkbit {
  punkter: Punkt[]
  merket: boolean
}

/** Nøkkel for oppslag av strekk mellom to poster. */
export function legNøkkel(fromId: string, toId: string): string {
  return `${fromId}\0${toId}`
}

/**
 * Slår opp strekk for én løype.
 *
 * OCAD lagrer én forbindelseslinje per løype, så samme postpar kan ha ulik
 * knekk i to løyper. Purple Pen lar strekket gjelde alle løyper. Derfor vinner
 * strekket som hører til løypa som vises, og strekk uten løype brukes som
 * reserve.
 */
export function legOppslag(legs: Leg[], courseId?: string): Map<string, Leg> {
  const map = new Map<string, Leg>()
  for (const leg of legs) {
    if (leg.courseId && leg.courseId !== courseId) continue
    const nøkkel = legNøkkel(leg.fromId, leg.toId)
    // Et strekk knyttet til løypa er mer presist enn et som gjelder alle.
    if (leg.courseId || !map.has(nøkkel)) map.set(nøkkel, leg)
  }
  return map
}

/**
 * Regner ut hvordan et strekk skal tegnes, delt i merkede og umerkede biter.
 *
 * Endene kortes inn slik at linja stopper ved symbolene i hver ende — som på
 * papir, der strekket ikke skal gå gjennom postringen og skjule terrenget den
 * står i. Har strekket knekk, siktes innkortingen mot første og siste
 * knekkpunkt, ikke mot den andre posten; ellers ville linja startet ved siden av
 * ringen når knekken ligger skarpt til.
 *
 * Tomt resultat betyr at postene står for tett til at det blir noe strekk igjen.
 */
export function strekkbiter(
  fra: Punkt,
  til: Punkt,
  fraRadius: number,
  tilRadius: number,
  leg?: Leg,
): Strekkbit[] {
  // Avstanden mellom postene, ikke lengden langs knekken: to poster som står
  // oppå hverandre har ikke noe strekk mellom seg, uansett hvor knekken går.
  if (Math.hypot(til.x - fra.x, til.y - fra.y) <= fraRadius + tilRadius) {
    return []
  }

  const bends = leg?.bends ?? []
  const punkter: Punkt[] = [
    forkort(fra, bends[0] ?? til, fraRadius),
    ...bends,
    forkort(til, bends[bends.length - 1] ?? fra, tilRadius),
  ]

  return medKlipp(merkebiter(punkter, leg), leg?.klipp ?? [], fraRadius)
}

/** Strekket delt der merkinga begynner eller slutter. */
function merkebiter(punkter: Punkt[], leg?: Leg): Strekkbit[] {
  const merking = leg?.merking ?? 'ingen'
  if (merking === 'ingen') return [{ punkter, merket: false }]
  if (merking === 'hele') return [{ punkter, merket: true }]

  // Delvis merking: strekket deles der merkinga begynner eller slutter.
  const skille = leg?.merkeSkille
  if (!skille) return [{ punkter, merket: true }]

  const [først, sist] = del(punkter, skille)
  if (!først || !sist) return [{ punkter, merket: true }]

  return merking === 'første-del'
    ? [
        { punkter: først, merket: true },
        { punkter: sist, merket: false },
      ]
    : [
        { punkter: først, merket: false },
        { punkter: sist, merket: true },
      ]
}

/**
 * Bitene med klippene tatt ut.
 *
 * Klippene er målt langs hele strekket, fra sentrum av posten det går fra —
 * slik Purple Pen lagrer dem. Bitene begynner ved kanten av ringen, altså
 * `forskyvning` lenger ute.
 */
function medKlipp(
  biter: Strekkbit[],
  klipp: { fra: number; lengde: number }[],
  forskyvning: number,
): Strekkbit[] {
  if (klipp.length === 0) return biter
  const sortert = [...klipp].sort((a, b) => a.fra - b.fra)
  const ut: Strekkbit[] = []
  let start = forskyvning
  for (const bit of biter) {
    const lengde = banelengde(bit.punkter)
    let fra = 0
    for (const k of sortert) {
      const a = Math.max(fra, k.fra - start)
      const b = Math.min(lengde, k.fra + k.lengde - start)
      if (b <= a) continue
      if (a - fra > 0.01) ut.push({ punkter: utsnitt(bit.punkter, fra, a), merket: bit.merket })
      fra = b
    }
    if (lengde - fra > 0.01) {
      ut.push({
        punkter: fra === 0 ? bit.punkter : utsnitt(bit.punkter, fra, lengde),
        merket: bit.merket,
      })
    }
    start += lengde
  }
  return ut
}

/** Lengden langs en brukket linje. */
export function banelengde(punkter: Punkt[]): number {
  let sum = 0
  for (let i = 1; i < punkter.length; i++) {
    sum += Math.hypot(punkter[i].x - punkter[i - 1].x, punkter[i].y - punkter[i - 1].y)
  }
  return sum
}

/** Punktet som ligger `d` langs linja fra starten. */
export function punktLangs(punkter: Punkt[], d: number): Punkt {
  let igjen = Math.max(0, d)
  for (let i = 1; i < punkter.length; i++) {
    const a = punkter[i - 1]!
    const b = punkter[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (igjen <= l && l > 0) {
      return { x: a.x + ((b.x - a.x) * igjen) / l, y: a.y + ((b.y - a.y) * igjen) / l }
    }
    igjen -= l
  }
  return punkter[punkter.length - 1] ?? { x: 0, y: 0 }
}

/** Den delen av linja som ligger mellom avstandene `fra` og `til`. */
export function utsnitt(punkter: Punkt[], fra: number, til: number): Punkt[] {
  const ut: Punkt[] = [punktLangs(punkter, fra)]
  let d = 0
  for (let i = 1; i < punkter.length - 1; i++) {
    d += Math.hypot(punkter[i].x - punkter[i - 1].x, punkter[i].y - punkter[i - 1].y)
    if (d > fra && d < til) ut.push(punkter[i])
  }
  ut.push(punktLangs(punkter, til))
  return ut
}

/**
 * Hvor på en brukket linje et punkt hører hjemme: avstanden fra linja, hvor
 * langt ute langs den det nærmeste punktet ligger, og hvilket ledd det er på.
 */
export function projiser(
  punkter: Punkt[],
  p: Punkt,
): { avstand: number; langs: number; ledd: number; punkt: Punkt } {
  let best = { avstand: Infinity, langs: 0, ledd: 1, punkt: punkter[0] }
  let d = 0
  for (let i = 1; i < punkter.length; i++) {
    const a = punkter[i - 1]
    const b = punkter[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l2 = dx * dx + dy * dy
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
    const punkt = { x: a.x + t * dx, y: a.y + t * dy }
    const avstand = Math.hypot(p.x - punkt.x, p.y - punkt.y)
    const l = Math.sqrt(l2)
    if (avstand < best.avstand) best = { avstand, langs: d + t * l, ledd: i, punkt }
    d += l
  }
  return best
}

/** Lengden langs strekket i millimeter, knekk medregnet. */
export function strekklengdeMm(fra: Punkt, til: Punkt, leg?: Leg): number {
  const punkter = [fra, ...(leg?.bends ?? []), til]
  let sum = 0
  for (let i = 1; i < punkter.length; i++) {
    sum += Math.hypot(
      punkter[i].x - punkter[i - 1].x,
      punkter[i].y - punkter[i - 1].y,
    )
  }
  return sum
}

/** To punkter regnes som samme sted når de ligger nærmere enn en hundredels mm. */
function sammeSted(a: Punkt, b: Punkt): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < 0.01
}

/** Flytter `punkt` `avstand` i retning `mot`. */
function forkort(punkt: Punkt, mot: Punkt, avstand: number): Punkt {
  const dx = mot.x - punkt.x
  const dy = mot.y - punkt.y
  const lengde = Math.hypot(dx, dy)
  if (lengde === 0) return punkt
  return {
    x: punkt.x + (dx / lengde) * avstand,
    y: punkt.y + (dy / lengde) * avstand,
  }
}

/**
 * Deler en brukket linje ved det punktet på den som ligger nærmest `skille`.
 *
 * Skillet er i praksis alltid et av knekkpunktene — det er slik Purple Pen
 * lagrer det. Vi finner det likevel ved å projisere: koordinatene i fila er
 * lagret som desimaltall, og en sammenlikning på likhet ville feilet på
 * avrunding og gitt et umerket strekk der løypeleggeren har lagt inn merking.
 */
function del(
  punkter: Punkt[],
  skille: Punkt,
): [Punkt[] | null, Punkt[] | null] {
  let beste = { avstand: Infinity, i: 0, t: 0 }

  for (let i = 1; i < punkter.length; i++) {
    const a = punkter[i - 1]
    const b = punkter[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengde2 = dx * dx + dy * dy
    const t =
      lengde2 === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((skille.x - a.x) * dx + (skille.y - a.y) * dy) / lengde2,
            ),
          )
    const px = a.x + t * dx
    const py = a.y + t * dy
    const avstand = Math.hypot(skille.x - px, skille.y - py)
    if (avstand < beste.avstand) beste = { avstand, i, t }
  }

  const a = punkter[beste.i - 1]
  const b = punkter[beste.i]
  const punkt: Punkt = {
    x: a.x + beste.t * (b.x - a.x),
    y: a.y + beste.t * (b.y - a.y),
  }

  // Ligger skillet oppå et knekkpunkt, som det normalt gjør, skal punktet ikke
  // med to ganger.
  const før = punkter.slice(0, beste.i)
  const etter = punkter.slice(beste.i)
  const først = sammeSted(før[før.length - 1], punkt) ? før : [...før, punkt]
  const sist = sammeSted(etter[0], punkt) ? etter : [punkt, ...etter]

  // Faller skillet sammen med en av endene, er det ingenting å dele.
  if (først.length < 2 || sist.length < 2) return [null, null]
  return [først, sist]
}

/**
 * Strekkene med et kutt der de krysser et strekk løypa har gått før.
 *
 * Krysser løypa seg selv, skal løperen kunne se hvilken linje som går hvor.
 * Det tidligste strekket tegnes helt, og det senere kuttes på hver side av
 * krysningen — like langt ut som linja ellers holder seg unna postringene, slik
 * at den samme lufta går igjen i hele påtrykket. Jo spissere vinkelen er, jo
 * lengre må kuttet være for at linjene skal holde seg fri av hverandre.
 *
 * `strekk` er bitene for hvert strekk i løypas rekkefølge; `avstand` er hvor
 * langt fra den andre linjas midte kuttet skal gå, målt på tvers av den.
 */
export function kuttKryssinger(strekk: Strekkbit[][], avstand: number): Strekkbit[][] {
  if (avstand <= 0) return strekk
  return strekk.map((biter, i) => {
    if (i < 2) return biter
    const tidligere = strekk.slice(0, i - 1).flat()
    return biter.flatMap((bit) => {
      const kutt: [number, number][] = []
      let langs = 0
      for (let s = 1; s < bit.punkter.length; s++) {
        const a = bit.punkter[s - 1]!
        const b = bit.punkter[s]!
        const lengde = Math.hypot(b.x - a.x, b.y - a.y)
        for (const annen of tidligere) {
          for (let t = 1; t < annen.punkter.length; t++) {
            const kryss = skjæring(a, b, annen.punkter[t - 1]!, annen.punkter[t]!)
            if (!kryss) continue
            const halv = Math.min(avstand / Math.max(kryss.sin, 0.2), avstand * 3)
            const d = langs + kryss.t * lengde
            kutt.push([d - halv, d + halv])
          }
        }
        langs += lengde
      }
      if (kutt.length === 0) return [bit]
      kutt.sort((x, y) => x[0] - y[0])
      const ut: Strekkbit[] = []
      let fra = 0
      for (const [k0, k1] of kutt) {
        if (k0 > fra) ut.push({ ...bit, punkter: utsnitt(bit.punkter, fra, k0) })
        fra = Math.max(fra, k1)
      }
      if (fra < langs) ut.push({ ...bit, punkter: utsnitt(bit.punkter, fra, langs) })
      return ut.filter((b) => b.punkter.length >= 2 && banelengde(b.punkter) > 1e-6)
    })
  })
}

/** Der linjestykkene ab og cd krysser hverandre: andelen langs ab, og sinus til vinkelen. */
export function skjæring(
  a: Punkt,
  b: Punkt,
  c: Punkt,
  d: Punkt,
): { t: number; sin: number } | null {
  const rx = b.x - a.x
  const ry = b.y - a.y
  const sx = d.x - c.x
  const sy = d.y - c.y
  const nevner = rx * sy - ry * sx
  const lr = Math.hypot(rx, ry)
  const ls = Math.hypot(sx, sy)
  if (lr === 0 || ls === 0 || Math.abs(nevner) < 1e-12) return null
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / nevner
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / nevner
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { t, sin: Math.abs(nevner) / (lr * ls) }
}
