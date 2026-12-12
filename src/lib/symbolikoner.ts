/**
 * Ikoner til symbolvelgeren i kartredigereren, slik OCAD og OpenOrienteering
 * Mapper viser symbolboksen: hvert symbol tegnet på en liten rute.
 *
 * Et punktsymbol tegnes i midten, en linje på tvers av ruta og en flate som en
 * firkant som fyller den. Tegningen går gjennom `tegnOcad`, så ikonet ser ut
 * som symbolet gjør i forhåndsvisningen og på arket.
 */
import type { OcadKoordinat } from './kartsymboler'
import { tegnOcad, type Karttegning, type OcadKart, type OcadObjekt } from './trykk/ocadTegner'

export interface Symbolikon {
  tegning: Karttegning
  /** Ruta som skal vises, i kart-millimeter. */
  område: { minX: number; minY: number; maxX: number; maxY: number }
}

/** Et punkt i fila, i hundredels millimeter. */
const punkt = (x: number, y: number): OcadKoordinat =>
  Object.assign([Math.round(x * 100), Math.round(y * 100)], { xFlags: 0, yFlags: 0 })

const begrens = (v: number, min: number, maks: number) => Math.min(maks, Math.max(min, v))

/**
 * Tegner ikonet for ett symbol. `utstrekning` er hvor langt symbolet rekker ut
 * fra punktet eller linja, i hundredels millimeter (`extent` i fila).
 */
export function symbolikon(
  kart: Pick<OcadKart, 'symbols' | 'colors' | 'parameterStrings'>,
  sym: number,
  type: number,
  utstrekning: number,
): Symbolikon | null {
  const rekkevidde = utstrekning / 100
  let halv: number
  let coordinates: OcadKoordinat[]
  if (type === 1) {
    // Et lite symbol blåses ikke opp til hele ruta: en prikk skal se ut som
    // en prikk ved siden av en stor stein.
    halv = Math.max(rekkevidde * 1.15, 0.6)
    coordinates = [punkt(0, 0)]
  } else if (type === 2) {
    // Linja går ut over kantene, så bare mønsteret midt på synes, ikke
    // endene eller det som tegnes ved start og slutt.
    halv = begrens(rekkevidde * 3, 1, 4)
    coordinates = [punkt(-halv * 3, 0), punkt(halv * 3, 0)]
  } else if (type === 3) {
    halv = 2.5
    const s = halv * 0.82
    coordinates = [punkt(-s, -s), punkt(s, -s), punkt(s, s), punkt(-s, s), punkt(-s, -s)]
  } else {
    return null
  }

  const objekt: OcadObjekt = {
    objType: type,
    sym,
    ang: 0,
    coordinates,
    objIndex: { status: 1 },
  }
  const tegning = tegnOcad({ ...kart, objects: [objekt] } as OcadKart)
  return { tegning, område: { minX: -halv, minY: -halv, maxX: halv, maxY: halv } }
}
