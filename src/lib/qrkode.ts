/**
 * QR-koder for korte tekster, som adressen til resultatsida på et oppslag
 * (`lib/trykk/oppslagPdf.ts`).
 *
 * Bare det en adresse trenger: bytes, feilretting M (15 % kan være borte) og
 * versjon 1–6, altså høyst 106 bytes. De versjonene har like store
 * feilrettingsblokker, høyst ett justeringsmønster og ikke noe eget felt for
 * versjonen, så koden blir kort. Formatet står i ISO/IEC 18004.
 */

/** Per versjon: kodeord i alt, feilrettingskodeord per blokk, og antall blokker (nivå M). */
const VERSJONER: readonly [alt: number, feilretting: number, blokker: number][] = [
  [26, 10, 1],
  [44, 16, 1],
  [70, 26, 1],
  [100, 18, 2],
  [134, 24, 2],
  [172, 16, 4],
]

const datakodeord = ([alt, feilretting, blokker]: (typeof VERSJONER)[number]) => alt - feilretting * blokker

/** Så mange bytes får plass. Fire biter til modusen og åtte til lengden kommer foran. */
export const MAKS_QR_BYTES = datakodeord(VERSJONER[VERSJONER.length - 1]!) - 2

// --- Reed–Solomon i GF(256) med polynomet 0x11d ----------------------------------

const POTENS = new Uint8Array(512)
const LOGARITME = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i++) {
  POTENS[i] = POTENS[i + 255] = x
  LOGARITME[x] = i
  x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)
}
const gange = (a: number, b: number) => (a && b ? POTENS[LOGARITME[a]! + LOGARITME[b]!]! : 0)

function feilretting(data: readonly number[], antall: number): number[] {
  // Generatorpolynomet: produktet av (x − 2^i).
  let generator = [1]
  for (let i = 0; i < antall; i++) {
    const neste = [...generator, 0]
    generator.forEach((g, k) => (neste[k + 1]! ^= gange(g, POTENS[i]!)))
    generator = neste
  }
  const rest = [...data, ...new Array<number>(antall).fill(0)]
  for (let i = 0; i < data.length; i++) {
    const f = rest[i]!
    if (f) generator.forEach((g, k) => (rest[i + k]! ^= gange(g, f)))
  }
  return rest.slice(data.length)
}

/** Kodeordene i den rekkefølgen de legges ut: blokkene flettet, og feilrettingen bak. */
function kodeord(bytes: Uint8Array, versjon: (typeof VERSJONER)[number]): number[] {
  const plass = datakodeord(versjon)
  // Modus 0100 (bytes), lengden i åtte biter, dataene og 0000 til slutt.
  const data = [0x40 | (bytes.length >> 4)]
  let forrige = bytes.length
  for (const b of bytes) {
    data.push(((forrige & 15) << 4) | (b >> 4))
    forrige = b
  }
  data.push((forrige & 15) << 4)
  for (let i = 0; data.length < plass; i++) data.push(i % 2 ? 0x11 : 0xec)

  const [, antallFeil, blokker] = versjon
  const lengde = plass / blokker
  const deler = Array.from({ length: blokker }, (_, i) => data.slice(i * lengde, (i + 1) * lengde))
  const feil = deler.map((d) => feilretting(d, antallFeil))
  const flett = (rader: number[][]) => rader[0]!.flatMap((_, k) => rader.map((r) => r[k]!))
  return [...flett(deler), ...flett(feil)]
}

// --- Mønsteret --------------------------------------------------------------------

const MASKER: readonly ((r: number, k: number) => boolean)[] = [
  (r, k) => (r + k) % 2 === 0,
  (r) => r % 2 === 0,
  (_, k) => k % 3 === 0,
  (r, k) => (r + k) % 3 === 0,
  (r, k) => (Math.floor(r / 2) + Math.floor(k / 3)) % 2 === 0,
  (r, k) => ((r * k) % 2) + ((r * k) % 3) === 0,
  (r, k) => (((r * k) % 2) + ((r * k) % 3)) % 2 === 0,
  (r, k) => (((r + k) % 2) + ((r * k) % 3)) % 2 === 0,
]

/** Formatfeltet: nivå M (00) og masken, med feilretting (BCH) og den faste masken. */
function formatbiter(maske: number): number {
  let rest = maske << 10
  for (let i = 14; i >= 10; i--) if (rest & (1 << i)) rest ^= 0x537 << (i - 10)
  return ((maske << 10) | rest) ^ 0x5412
}

/** Hvor vanskelig mønsteret er å lese. Masken med lavest sum brukes. */
function straff(m: readonly boolean[][]): number {
  const n = m.length
  let sum = 0
  const linjer = [m, m.map((_, k) => m.map((rad) => rad[k]!))]
  for (const rader of linjer) {
    for (const rad of rader) {
      // Fem eller flere like på rad.
      for (let i = 0; i < n; ) {
        let j = i
        while (j < n && rad[j] === rad[i]) j++
        if (j - i >= 5) sum += j - i - 2
        i = j
      }
      // Noe som likner et av de store hjørnemønstrene, med luft på en side.
      const tekst = rad.map((v) => (v ? '1' : '0')).join('')
      for (const likner of ['10111010000', '00001011101']) {
        for (let i = tekst.indexOf(likner); i >= 0; i = tekst.indexOf(likner, i + 1)) sum += 40
      }
    }
  }
  let mørke = 0
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n; k++) {
      if (m[r]![k]) mørke++
      if (r && k && m[r]![k] === m[r - 1]![k] && m[r]![k] === m[r]![k - 1] && m[r]![k] === m[r - 1]![k - 1]) sum += 3
    }
  }
  return sum + Math.floor(Math.abs((mørke * 20) / (n * n) - 10)) * 10
}

/**
 * QR-koden for teksten, rad for rad ovenfra; `true` er en mørk rute. Uten den
 * lyse kanten på fire ruter, som må stå rundt den. `null` når teksten er for lang.
 */
export function qrkode(tekst: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(tekst)
  const v = VERSJONER.findIndex((x) => bytes.length <= datakodeord(x) - 2)
  if (v < 0) return null
  const n = 21 + 4 * v
  // Det faste: `null` er en rute dataene legges i.
  const fast: (boolean | null)[][] = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null))
  const sett = (r: number, k: number, mørk: boolean) => {
    if (r >= 0 && k >= 0 && r < n && k < n) fast[r]![k] = mørk
  }
  // Taktlinjene.
  for (let i = 0; i < n; i++) {
    sett(6, i, i % 2 === 0)
    sett(i, 6, i % 2 === 0)
  }
  // De tre store hjørnemønstrene, med lys kant.
  for (const [r0, k0] of [[3, 3], [3, n - 4], [n - 4, 3]] as const) {
    for (let r = -4; r <= 4; r++) {
      for (let k = -4; k <= 4; k++) {
        const ring = Math.max(Math.abs(r), Math.abs(k))
        sett(r0 + r, k0 + k, ring !== 2 && ring !== 4)
      }
    }
  }
  // Justeringsmønsteret nede til høyre, fra versjon 2.
  if (v > 0) {
    for (let r = -2; r <= 2; r++) {
      for (let k = -2; k <= 2; k++) sett(n - 7 + r, n - 7 + k, Math.max(Math.abs(r), Math.abs(k)) !== 1)
    }
  }
  const format = (m: (boolean | null)[][], biter: number) => {
    const bit = (i: number) => ((biter >> i) & 1) === 1
    for (let i = 0; i < 15; i++) {
      // Rundt hjørnet oppe til venstre, utenom taktlinjene.
      if (i < 6) m[i]![8] = bit(i)
      else if (i < 8) m[i + 1]![8] = bit(i)
      else if (i === 8) m[8]![7] = bit(i)
      else m[8]![14 - i] = bit(i)
      // Og delt på de to andre.
      if (i < 8) m[8]![n - 1 - i] = bit(i)
      else m[n - 15 + i]![8] = bit(i)
    }
    m[n - 8]![8] = true
  }
  format(fast, 0)

  // Dataene, i spalter på to ruter fra høyre, vekselvis opp og ned.
  const ord = kodeord(bytes, VERSJONER[v]!)
  const plasser: [number, number][] = []
  for (let høyre = n - 1, opp = true; høyre > 0; høyre -= 2, opp = !opp) {
    if (høyre === 6) høyre--
    for (let i = 0; i < n; i++) {
      const r = opp ? n - 1 - i : i
      for (const k of [høyre, høyre - 1]) if (fast[r]![k] === null) plasser.push([r, k])
    }
  }
  let best: boolean[][] | null = null
  let lavest = Infinity
  MASKER.forEach((maske, nr) => {
    const m = fast.map((rad) => [...rad])
    plasser.forEach(([r, k], i) => {
      const bit = (((ord[i >> 3] ?? 0) >> (7 - (i & 7))) & 1) === 1
      m[r]![k] = bit !== maske(r, k)
    })
    format(m, formatbiter(nr))
    const ferdig = m as boolean[][]
    const s = straff(ferdig)
    if (s < lavest) {
      lavest = s
      best = ferdig
    }
  })
  return best
}
