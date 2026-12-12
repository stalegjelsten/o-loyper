/**
 * Tegner kartbildene klokka viser rundt postene, se lib/klokkekart.ts.
 *
 * Kartet leses og tegnes i utskriftsarbeideren, som allerede kan tegne et
 * OCAD-kart eller et kartbilde til lerret. Her bestemmes bare hva som skal
 * tegnes: én flate som dekker alle postene, og et utsnitt rundt hver.
 */
import { posisjon } from './control'
import { haversineM, mmToWgs84, wgs84ToMm } from './geo'
import {
  BILDE_PIKSLER,
  BLOKK_FLISER,
  FLIS_PIKSLER,
  flisblokker,
  flisrutenett,
  METER_PER_PIKSEL,
  STOR_FAKTOR,
  STOR_PIKSLER,
  bildehjørne,
  lagAvbildning,
  lagKartflate,
  mmTilPiksel,
  type Flisrutenett,
  type Kartflate,
  type Klokkekart,
} from './klokkekart'
import type { Utskriftsmotor } from './trykk/utskriftMotor'
import type { Control, ControlStatus, Georef } from './types'

export interface Klokkebilder {
  kart: Klokkekart
  bilder: Map<string, Uint8Array>
  /** Det store settet, se `STOR_FAKTOR`. Null når det ikke lot seg tegne. */
  store: Map<string, Uint8Array> | null
  /**
   * Kartflisene, se `FLIS_PIKSLER`, etter navnet `i_j`. Null når de ikke ble
   * tegnet: serveren har dem alt, eller de lot seg ikke tegne.
   */
  fliser: Map<string, Uint8Array> | null
}

/** Hvor mange meter én kartmillimeter er, målt rundt et punkt i kartet. */
function meterPerMm(georef: Georef, x: number, y: number): number {
  const a = mmToWgs84(georef, x, y)
  const b = mmToWgs84(georef, x + 10, y)
  return haversineM(a.lat, a.lon, b.lat, b.lon) / 10
}

/**
 * Det som skal tegnes, og merket for det. Ren utregning, så den kan kjøres
 * for å se om bildene må tegnes på nytt uten å tegne dem.
 */
export async function planleggKlokkebilder(
  controls: Control[],
  statuses: Map<string, ControlStatus>,
  ider: Set<string>,
  georef: Georef,
  kartId: string,
) {
  const poster = controls
    .filter((c) => ider.has(c.id))
    .map((c) => ({ id: c.id, ...posisjon(c, statuses.get(c.id)) }))
  if (poster.length === 0) return null
  const midt = poster[Math.floor(poster.length / 2)]!
  const flate = lagKartflate(poster, meterPerMm(georef, midt.x, midt.y))
  if (!flate) return null
  const g = lagAvbildning(
    flate,
    (x, y) => mmToWgs84(georef, x, y),
    (lat, lon) => wgs84ToMm(georef, lat, lon),
  )
  const utsnitt = poster.map((p) => ({ id: p.id, ...bildehjørne(mmTilPiksel(flate, p.x, p.y)) }))
  // Det store settet er med i merket, så klokkene henter bildene på nytt den
  // første gangen det finnes.
  const v = await merke({ kartId, g, utsnitt, stor: STOR_PIKSLER })
  const kart: Klokkekart = { v, r: BILDE_PIKSLER, mpp: METER_PER_PIKSEL, g, stor: STOR_PIKSLER }
  // Flisene har sitt eget merke: bare kartet, avbildningen og rutenettet,
  // ikke hvor postene står innenfor det.
  const nett = flisrutenett(poster.map((p) => mmTilPiksel(flate, p.x, p.y)))
  if (nett) {
    kart.fv = await merke({ kartId, g, nett, fl: FLIS_PIKSLER })
    kart.fl = FLIS_PIKSLER
  }
  return { kart, flate, utsnitt, nett }
}

/** Tegner bildene planen sier, i arbeideren. */
export async function tegnKlokkebilder(
  plan: NonNullable<Awaited<ReturnType<typeof planleggKlokkebilder>>>,
  motor: Pick<Utskriftsmotor, 'klokkebilder' | 'klokkefliser'>,
  { fliser: tegnFliser = true }: { fliser?: boolean } = {},
): Promise<Klokkebilder> {
  const bilder = await motor.klokkebilder({ ...plan.flate, side: BILDE_PIKSLER }, plan.utsnitt)
  // De samme utsnittene en gang til, med flere piksler per kartmillimeter.
  // Går det ikke — de er over dobbelt så store å tegne — klarer klokkene seg
  // med det vanlige settet, og kartet sier ikke at det store finnes.
  let store: Map<string, Uint8Array> | null = null
  try {
    store = await motor.klokkebilder(storFlate(plan.flate), storeUtsnitt(plan.utsnitt))
  } catch (feil) {
    console.warn('[klokke] det store bildesettet ble ikke tegnet:', feil)
  }
  let kart = plan.kart
  if (!store) {
    const { stor: _, ...uten } = kart
    kart = uten
  }
  // Flisene til slutt, og bare når serveren ikke har dem. Går det ikke,
  // klarer klokkene seg med bildene rundt postene.
  let fliser: Map<string, Uint8Array> | null = null
  if (tegnFliser && plan.nett && kart.fv) {
    try {
      fliser = await tegnFlisene(plan.flate, plan.nett, motor)
    } catch (feil) {
      console.warn('[klokke] kartflisene ble ikke tegnet:', feil)
      const { fv: _fv, fl: _fl, ...uten } = kart
      kart = uten
    }
  }
  return { kart, bilder, store, fliser }
}

/** Kartflisene i rutenettet, tegnet i blokker. */
export function tegnFlisene(
  flate: Kartflate,
  nett: Flisrutenett,
  motor: Pick<Utskriftsmotor, 'klokkefliser'>,
): Promise<Map<string, Uint8Array>> {
  return motor.klokkefliser(
    { ...flate, side: FLIS_PIKSLER * BLOKK_FLISER },
    flisblokker(nett),
    FLIS_PIKSLER,
    nett,
  )
}

/** Flaten det store settet tegnes i: samme område, flere piksler. */
export function storFlate(flate: Kartflate): Kartflate & { side: number } {
  return {
    område: flate.område,
    skala: flate.skala * STOR_FAKTOR,
    bredde: Math.ceil(flate.bredde * STOR_FAKTOR),
    høyde: Math.ceil(flate.høyde * STOR_FAKTOR),
    side: STOR_PIKSLER,
  }
}

/** Hjørnene i det store settet: de samme stedene i kartet, i den store flatens piksler. */
export function storeUtsnitt<U extends { x: number; y: number }>(utsnitt: U[]): U[] {
  return utsnitt.map((u) => ({ ...u, x: u.x * STOR_FAKTOR, y: u.y * STOR_FAKTOR }))
}

async function merke(innhold: unknown): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(innhold))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  let tekst = ''
  for (const b of hash.subarray(0, 9)) tekst += String.fromCharCode(b)
  return btoa(tekst).replace(/\+/g, '-').replace(/\//g, '_')
}
