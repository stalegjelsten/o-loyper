/**
 * Hvor på arket det er kart, og hvor det bare er blankt papir.
 *
 * Et kart er sjelden rektangulært, og ved siden av det står tittel og
 * tegnforklaring. Hvitt i et orienteringskart er løpbar skog, så et søk etter
 * korteste vei ville ellers gått rundt et kvartal på utsida av kartet. Alt som
 * er tegnet, merkes i grove ruter, gliper mellom det lukkes, og det blanke som
 * henger sammen med kanten, er utenfor. En hvit flekk inne i kartet er kart.
 */
import type { Boks } from './types'

/** Sida i en rute, i kartets millimeter. */
const RUTE = 2
/** Så mange ruter på hver side av det som er tegnet, regnes med før kanten trekkes inn igjen. */
const LUKKING = 4
const MAKS_RUTER = 2_000_000

export interface Kartdekning {
  x0: number
  y0: number
  rute: number
  bredde: number
  høyde: number
  /** 1 der det er blankt papir utenfor kartet. */
  utenfor: Uint8Array
}

/** Merker det som tegnes, og gir dekningen til slutt. */
export function nyDekning(boks: Boks) {
  const b = Math.max(1, boks.maxX - boks.minX)
  const h = Math.max(1, boks.maxY - boks.minY)
  const rute = Math.max(RUTE, Math.sqrt((b * h) / MAKS_RUTER))
  // En ramme av tomme ruter rundt, så det blanke alltid henger sammen med kanten.
  const luft = LUKKING + 1
  const bredde = Math.ceil(b / rute) + 1 + 2 * luft
  const høyde = Math.ceil(h / rute) + 1 + 2 * luft
  const x0 = boks.minX - luft * rute
  const y0 = boks.minY - luft * rute
  const tegnet = new Uint8Array(bredde * høyde)
  const kol = (x: number) => Math.max(0, Math.min(bredde - 1, Math.floor((x - x0) / rute)))
  const rad = (y: number) => Math.max(0, Math.min(høyde - 1, Math.floor((y - y0) / rute)))

  return {
    /** En linje eller et punkt, merket langs streken. */
    linje(punkter: readonly { x: number; y: number }[]): void {
      punkter.forEach((p, i) => {
        tegnet[rad(p.y) * bredde + kol(p.x)] = 1
        const q = punkter[i + 1]
        if (!q) return
        const steg = Math.ceil(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) / rute)
        for (let k = 1; k < steg; k++) {
          tegnet[rad(p.y + ((q.y - p.y) * k) / steg) * bredde + kol(p.x + ((q.x - p.x) * k) / steg)] = 1
        }
      })
    },
    /** En flate, merket også inni (den ytre ringen; et hull i den er kart det også). */
    flate(ring: readonly { x: number; y: number }[]): void {
      this.linje(ring)
      if (ring.length < 3) return
      const siste = ring[ring.length - 1]!
      this.linje([siste, ring[0]!])
      let y1 = Infinity
      let y2 = -Infinity
      for (const p of ring) {
        y1 = Math.min(y1, p.y)
        y2 = Math.max(y2, p.y)
      }
      for (let r = rad(y1); r <= rad(y2); r++) {
        const y = y0 + (r + 0.5) * rute
        const kryss: number[] = []
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]!
          const c = ring[(i + 1) % ring.length]!
          if (a.y > y !== c.y > y) kryss.push(a.x + ((y - a.y) * (c.x - a.x)) / (c.y - a.y))
        }
        kryss.sort((a, c) => a - c)
        for (let i = 0; i + 1 < kryss.length; i += 2) tegnet.fill(1, r * bredde + kol(kryss[i]!), r * bredde + kol(kryss[i + 1]!) + 1)
      }
    },
    ferdig(): Kartdekning {
      // Lukking: utvid med `LUKKING` ruter, og trekk så kanten like langt inn.
      const utvidet = strøket(strøket(tegnet, bredde, høyde, 1, 1), bredde, høyde, bredde, 1)
      const lukket = strøket(strøket(utvidet, bredde, høyde, 1, 0), bredde, høyde, bredde, 0)
      const utenfor = new Uint8Array(tegnet.length)
      const kø = [0]
      utenfor[0] = 1
      while (kø.length > 0) {
        const i = kø.pop()!
        const x = i % bredde
        for (const n of [x > 0 ? i - 1 : -1, x < bredde - 1 ? i + 1 : -1, i - bredde, i + bredde]) {
          if (n < 0 || n >= utenfor.length || utenfor[n] || lukket[n]) continue
          utenfor[n] = 1
          kø.push(n)
        }
      }
      return { x0, y0, rute, bredde, høyde, utenfor }
    },
  }
}

/** Setter hver rute til `verdi` når noen innen `LUKKING` ruter langs `steg` har den. */
function strøket(inn: Uint8Array, bredde: number, høyde: number, steg: number, verdi: 0 | 1): Uint8Array {
  const ut = Uint8Array.from(inn)
  const vannrett = steg === 1
  const linjer = vannrett ? høyde : bredde
  const lengde = vannrett ? bredde : høyde
  for (let l = 0; l < linjer; l++) {
    const start = vannrett ? l * bredde : l
    // Utenfor bildet er det ingenting tegnet, så kanten trekkes inn der også.
    let sist = verdi === 0 ? -1 : -Infinity
    for (let i = 0; i < lengde; i++) {
      if (inn[start + i * steg] === verdi) sist = i
      if (i - sist <= LUKKING) ut[start + i * steg] = verdi
    }
    sist = verdi === 0 ? lengde : Infinity
    for (let i = lengde - 1; i >= 0; i--) {
      if (inn[start + i * steg] === verdi) sist = i
      if (sist - i <= LUKKING) ut[start + i * steg] = verdi
    }
  }
  return ut
}

/** Om punktet ligger på blankt papir utenfor kartet. */
export function utenforKartet(d: Kartdekning, x: number, y: number): boolean {
  const k = Math.floor((x - d.x0) / d.rute)
  const r = Math.floor((y - d.y0) / d.rute)
  return k < 0 || r < 0 || k >= d.bredde || r >= d.høyde || d.utenfor[r * d.bredde + k] === 1
}
