/**
 * Leser en PNG til rå piksler, så den kan legges i en PDF.
 *
 * En JPEG kan legges i PDF-en som den er, men en PNG kan ikke: PDF kjenner
 * pakkingen, men ikke gjennomsiktigheten, og den må skilles ut som en egen
 * maske. Derfor pakkes bildet opp her, og pakkes igjen av PDF-skriveren.
 *
 * Nettleseren kunne lest bildet selv, men bare med et lerret, og det finnes
 * ikke i alle arbeidere eller i testene. PNG er dessuten enkel nok.
 */

export interface PngPiksler {
  bredde: number
  høyde: number
  /** 1 for grått, 3 for RGB. */
  kanaler: 1 | 3
  /** Fargene, rad for rad ovenfra, én byte per kanal. */
  farger: Uint8Array
  /** Dekningen, én byte per piksel. Mangler når hele bildet dekker. */
  alfa?: Uint8Array
  /** Rå PNG-bytes når tilgjengelig, så kallere slipper å dekode base64 på nytt. */
  fil?: Uint8Array
}

const SIGNATUR = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Om bytene er en PNG. */
export function erPng(data: Uint8Array): boolean {
  return SIGNATUR.every((b, i) => data[i] === b)
}

/**
 * Pikslene i en PNG. Gir `null` for det som ikke er en PNG, og for det som
 * ikke leses: flettede bilder (Adam7) og ødelagte filer.
 */
export async function lesPng(data: Uint8Array): Promise<PngPiksler | null> {
  if (!erPng(data) || typeof DecompressionStream === 'undefined') return null
  const visning = new DataView(data.buffer, data.byteOffset, data.byteLength)

  let bredde = 0
  let høyde = 0
  let dybde = 0
  let fargetype = -1
  let palett: Uint8Array | null = null
  let trns: Uint8Array | null = null
  const idat: Uint8Array[] = []

  let i = 8
  while (i + 8 <= data.length) {
    const lengde = visning.getUint32(i)
    const type = String.fromCharCode(...data.subarray(i + 4, i + 8))
    const innhold = data.subarray(i + 8, i + 8 + lengde)
    if (innhold.length < lengde) return null
    if (type === 'IHDR') {
      if (lengde < 13) return null
      bredde = visning.getUint32(i + 8)
      høyde = visning.getUint32(i + 12)
      dybde = innhold[8]!
      fargetype = innhold[9]!
      // Flettet bilde: radene ligger i sju omganger. Sjelden i logoer.
      if (innhold[12] !== 0) return null
    } else if (type === 'PLTE') palett = innhold
    else if (type === 'tRNS') trns = innhold
    else if (type === 'IDAT') idat.push(innhold)
    else if (type === 'IEND') break
    i += 12 + lengde
  }

  const kanalerInn = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[fargetype]
  const lovligDybde: Record<number, number[]> = {
    0: [1, 2, 4, 8, 16],
    2: [8, 16],
    3: [1, 2, 4, 8],
    4: [8, 16],
    6: [8, 16],
  }
  if (!kanalerInn || !lovligDybde[fargetype]?.includes(dybde) || bredde === 0 || høyde === 0 || idat.length === 0) {
    return null
  }
  if (fargetype === 3 && !palett) return null

  let rå: Uint8Array
  try {
    rå = await pakkOpp(idat)
  } catch {
    return null
  }

  const bitsPerPiksel = kanalerInn * dybde
  const avstand = Math.max(1, bitsPerPiksel >> 3)
  const radlengde = Math.ceil((bredde * bitsPerPiksel) / 8)
  if (rå.length < høyde * (radlengde + 1)) return null
  const rader = avfiltrer(rå, høyde, radlengde, avstand)
  if (!rader) return null

  const maks = (1 << dybde) - 1
  /** Prøve nummer `n` i raden, som tall i bildets egen dybde. */
  const prøve = (rad: Uint8Array, n: number): number => {
    if (dybde === 8) return rad[n]!
    if (dybde === 16) return (rad[n * 2]! << 8) | rad[n * 2 + 1]!
    const bit = n * dybde
    return (rad[bit >> 3]! >> (8 - dybde - (bit & 7))) & maks
  }
  const til8 = (v: number) => (dybde === 16 ? v >> 8 : dybde === 8 ? v : Math.round((v * 255) / maks))

  const kanaler: 1 | 3 = fargetype === 0 || fargetype === 4 ? 1 : 3
  const farger = new Uint8Array(bredde * høyde * kanaler)
  const alfa = new Uint8Array(bredde * høyde).fill(255)
  // Nøkkelfargen som er gjennomsiktig, for grått og RGB uten egen alfakanal.
  const forventetTrns = fargetype === 0 ? 2 : fargetype === 2 ? 6 : 0
  const nøkkel =
    trns && forventetTrns > 0 && trns.length >= forventetTrns
      ? Array.from({ length: forventetTrns / 2 }, (_, k) => (trns![k * 2]! << 8) | trns![k * 2 + 1]!)
      : null

  for (let y = 0; y < høyde; y++) {
    const rad = rader[y]!
    for (let x = 0; x < bredde; x++) {
      const p = y * bredde + x
      if (fargetype === 3) {
        const indeks = prøve(rad, x)
        farger[p * 3] = palett![indeks * 3] ?? 0
        farger[p * 3 + 1] = palett![indeks * 3 + 1] ?? 0
        farger[p * 3 + 2] = palett![indeks * 3 + 2] ?? 0
        if (trns && indeks < trns.length) alfa[p] = trns[indeks]!
        continue
      }
      const verdier: number[] = []
      for (let k = 0; k < kanalerInn; k++) verdier.push(prøve(rad, x * kanalerInn + k))
      for (let k = 0; k < kanaler; k++) farger[p * kanaler + k] = til8(verdier[k]!)
      if (kanalerInn === 2 || kanalerInn === 4) alfa[p] = til8(verdier[kanalerInn - 1]!)
      else if (nøkkel && nøkkel.every((v, k) => v === verdier[k])) alfa[p] = 0
    }
  }

  const ut: PngPiksler = { bredde, høyde, kanaler, farger }
  if (alfa.some((a) => a !== 255)) ut.alfa = alfa
  return ut
}

/** Fjerner PNG-filtrene rad for rad. Se PNG-standarden, kapittel 9. */
function avfiltrer(rå: Uint8Array, høyde: number, lengde: number, avstand: number): Uint8Array[] | null {
  const rader: Uint8Array[] = []
  let forrige = new Uint8Array(lengde)
  for (let y = 0; y < høyde; y++) {
    const start = y * (lengde + 1)
    const filter = rå[start]!
    const rad = rå.slice(start + 1, start + 1 + lengde)
    for (let x = 0; x < lengde; x++) {
      const a = x >= avstand ? rad[x - avstand]! : 0
      const b = forrige[x]!
      const c = x >= avstand ? forrige[x - avstand]! : 0
      let tillegg: number
      switch (filter) {
        case 0:
          tillegg = 0
          break
        case 1:
          tillegg = a
          break
        case 2:
          tillegg = b
          break
        case 3:
          tillegg = (a + b) >> 1
          break
        case 4: {
          const p = a + b - c
          const pa = Math.abs(p - a)
          const pb = Math.abs(p - b)
          const pc = Math.abs(p - c)
          tillegg = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
          break
        }
        default:
          return null
      }
      rad[x] = (rad[x]! + tillegg) & 0xff
    }
    rader.push(rad)
    forrige = rad
  }
  return rader
}

/** Pakker opp IDAT-delene, som sammen er én zlib-strøm. */
async function pakkOpp(deler: Uint8Array[]): Promise<Uint8Array> {
  const strøm = new DecompressionStream('deflate')
  const skriver = strøm.writable.getWriter()
  // Skrivingen venter på at noen leser, så de to må gå samtidig.
  const skrevet = (async () => {
    for (const d of deler) await skriver.write(d as Uint8Array<ArrayBuffer>)
    await skriver.close()
  })()
  // En feil i strømmen kommer også ut i lesingen under; her hindres bare et uhåndtert avslag.
  skrevet.catch(() => undefined)
  const leser = strøm.readable.getReader()
  const ut: Uint8Array[] = []
  let lengde = 0
  for (;;) {
    const { done, value } = await leser.read()
    if (done) break
    ut.push(value)
    lengde += value.length
  }
  await skrevet
  const samlet = new Uint8Array(lengde)
  let pos = 0
  for (const d of ut) {
    samlet.set(d, pos)
    pos += d.length
  }
  return samlet
}
