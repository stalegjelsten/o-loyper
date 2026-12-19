import { describe, expect, it } from 'vitest'
import {
  FIRE_FARGER,
  BLÅ,
  BLÅ_PALETT,
  FIRE_FARGER_PALETT,
  erBlå,
  erLilla,
  blåttI,
  BLÅ_FLATE,
  BLÅ_STREK,
  velgBlå,
  lesPng,
  tilFireFarger,
  tilKlokkerader,
  raderIDelen,
  raderEtterStørrelse,
  RADER_PER_TIKK,
  type Klokkerader,
} from './klokkebilde.ts'
import { lagPng } from './lagPng.ts'

const TEGN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'

/** Motsatt vei, til testene: radene tilbake til fargetall per piksel. */
function fraKlokkerader({ w, r }: Klokkerader): number[][] {
  return r.map((rad) => {
    const ut: number[] = []
    for (let i = 0; i + 1 < rad.length; i += 2) {
      const f = TEGN.indexOf(rad[i]!)
      const n = TEGN.indexOf(rad[i + 1]!) + 1
      for (let k = 0; k < n; k++) ut.push(f)
    }
    if (ut.length !== w) throw new Error(`Raden har ${ut.length} piksler, ikke ${w}.`)
    return ut
  })
}

/** Et bilde med striper i noen av skjermens farger og litt støy. */
function prøvebilde(bredde: number, høyde: number): Uint8Array {
  const rgba = new Uint8Array(bredde * høyde * 4)
  for (let y = 0; y < høyde; y++) {
    for (let x = 0; x < bredde; x++) {
      const i = (y * bredde + x) * 4
      const f = (Math.floor(x / 7) + y) % 3
      rgba.set(f === 0 ? [255, 255, 255, 255] : f === 1 ? [170, 85, 0, 255] : [(x * 37) % 256, y % 256, 30, 255], i)
    }
  }
  return rgba
}

describe('kartbildet til klokka', () => {
  it('leser en PNG med alle filtrene', () => {
    const rgba = prøvebilde(31, 9)
    for (const filter of [0, 1, 2, 3, 4]) {
      const px = lesPng(lagPng(31, 9, rgba, filter))
      expect(px?.bredde).toBe(31)
      expect(px?.høyde).toBe(9)
      expect(px?.rgba).toEqual(rgba)
    }
  })

  it('avviser det som ikke er en PNG den kan lese', () => {
    expect(lesPng(Buffer.from('ikke en png'))).toBeNull()
    expect(lesPng(lagPng(4, 4, prøvebilde(4, 4)).subarray(0, 40))).toBeNull()
  })

  it('gjør bildet om til fargeløp som gir bildet tilbake i skjermens farger', () => {
    const bredde = 150
    const rgba = prøvebilde(bredde, 5)
    const rader = tilKlokkerader({ bredde, høyde: 5, rgba })
    expect(rader.w).toBe(bredde)
    expect(rader.r).toHaveLength(5)
    for (const rad of rader.r) expect(rad).toMatch(/^[0-9A-Za-z_-]*$/)

    const farger = fraKlokkerader(rader)
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < bredde; x++) {
        const i = (y * bredde + x) * 4
        const q = (v: number) => Math.round(v / 85)
        expect(farger[y]![x]).toBe(q(rgba[i]!) * 16 + q(rgba[i + 1]!) * 4 + q(rgba[i + 2]!))
      }
    }
  })

  it('deler lange løp og legger gjennomsiktig på hvitt', () => {
    const rgba = new Uint8Array(200 * 4) // helt gjennomsiktig
    const rader = tilKlokkerader({ bredde: 200, høyde: 1, rgba })
    // 64 + 64 + 64 + 8 piksler hvitt (farge 63, `_`).
    expect(rader.r[0]).toBe('__' + '__' + '__' + '_7')
  })
})

describe('kartbildet til klokker med lite minne', () => {
  /** Ett bilde der hver piksel har fargen (x, y) gir. */
  function bilde(bredde: number, høyde: number, f: (x: number, y: number) => number[]) {
    const rgba = new Uint8Array(bredde * høyde * 4)
    for (let y = 0; y < høyde; y++) {
      for (let x = 0; x < bredde; x++) rgba.set([...f(x, y), 255], (y * bredde + x) * 4)
    }
    return { bredde, høyde, rgba }
  }

  it('gir midten av bildet når klokka ber om en mindre side', () => {
    // Fargen sier hvor pikselen kom fra: rødt er x, grønt er y.
    const px = bilde(10, 10, (x, y) => [x * 25, y * 25, 0])
    const rader = tilKlokkerader(px, { side: 6 })
    expect(rader.w).toBe(6)
    expect(rader.r).toHaveLength(6)
    const farger = fraKlokkerader(rader)
    const q = (v: number) => Math.round(v / 85)
    expect(farger[0]![0]).toBe(q(2 * 25) * 16 + q(2 * 25) * 4)
    expect(farger[5]![5]).toBe(q(7 * 25) * 16 + q(7 * 25) * 4)
  })

  it('tar hele bildet når siden er større enn bildet', () => {
    const rader = tilKlokkerader(bilde(4, 3, () => [255, 255, 255]), { side: 280 })
    expect(rader.w).toBe(4)
    expect(rader.r).toHaveLength(3)
  })

  it('bruker bare de fire fargene', () => {
    const px = bilde(64, 1, (x) => [((x >> 4) & 3) * 85, ((x >> 2) & 3) * 85, (x & 3) * 85])
    const farger = fraKlokkerader(tilKlokkerader(px, { fireFarger: true }))[0]!
    expect(new Set(farger).size).toBeLessThanOrEqual(4)
    for (const f of farger) expect(FIRE_FARGER_PALETT).toContain(f)
  })

  it('velger blått framfor grønt når myrstrekene dekker mer enn vegetasjonen', () => {
    const MYR = [0, 255, 255]
    const GRØNN = [62, 181, 74]
    const HVIT = [255, 255, 255]
    // Myr som streker hver tredje rad, og en grønn stripe til venstre.
    const myr = tilKlokkerader(
      bilde(20, 20, (x, y) => (x < 4 ? GRØNN : y % 3 === 0 ? MYR : HVIT)),
      { fireFarger: true },
    )
    expect(myr.p).toEqual(BLÅ_PALETT)
    const rad = fraKlokkerader(myr)[0]!
    expect(rad[0]).toBe(FIRE_FARGER.hvit) // det grønne
    expect(rad[10]).toBe(BLÅ)
    // Mindre myr enn grønt: grønn palett, og myra er en mørk strek som før.
    const skog = tilKlokkerader(
      bilde(20, 20, (x, y) => (x < 12 ? GRØNN : y % 3 === 0 ? MYR : HVIT)),
      { fireFarger: true },
    )
    expect(skog.p).toEqual(FIRE_FARGER_PALETT)
    expect(fraKlokkerader(skog)[0]!.slice(10, 14)).toEqual([25, 25, 0, 0])
    // Uten fire farger er det ingen palett.
    expect(tilKlokkerader(bilde(2, 2, () => MYR)).p).toBeUndefined()
  })

  it('teller ikke åpent vann som myr', () => {
    const VANN = [128, 255, 255]
    const GRØNN = [62, 181, 74]
    // Et stort vann ved en skog: vannet er større, men bare kanten er strek.
    const vann = tilKlokkerader(bilde(20, 20, (x) => (x < 8 ? GRØNN : VANN)), { fireFarger: true })
    expect(vann.p).toEqual(FIRE_FARGER_PALETT)
    // Lyseblått vann er hvitt, kanten også, som før.
    expect(fraKlokkerader(vann)[10]!.slice(6, 14)).toEqual([25, 25, 63, 63, 63, 63, 63, 63])
    // Vann i full blått ble helt mørkt; nå er det hvitt med en mørk kant.
    const mørkt = tilKlokkerader(bilde(20, 20, (x) => (x < 8 ? GRØNN : [0, 255, 255])), { fireFarger: true })
    expect(fraKlokkerader(mørkt)[10]!.slice(6, 14)).toEqual([25, 25, 0, 0, 63, 63, 63, 63])
    // Bare vann: ingen streker og ikke noe grønt, og det grønne beholdes.
    expect(velgBlå(new Uint8Array(100).fill(15), 10, 10)).toBe(false)
  })

  it('regner ikke vann under lilla skravering som streker', () => {
    const VANN = [0, 255, 255]
    const LILLA = [166, 38, 255]
    const GRØNN = [62, 181, 74]
    // Vann med lilla skravering hver femte kolonne og rad, og skog til venstre.
    const koder = fraKlokkerader(
      tilKlokkerader(
        bilde(30, 30, (x, y) => (x < 10 ? GRØNN : x % 5 === 0 || y % 5 === 0 ? LILLA : VANN)),
      ),
    ).flat()
    const blått = blåttI(Uint8Array.from(koder), 30, 30)
    expect(blått[12 * 30 + 22]).toBe(BLÅ_FLATE) // midt i en rute
    expect(blått[12 * 30 + 11]).toBe(BLÅ_STREK) // kanten mot skogen
    expect(velgBlå(Uint8Array.from(koder), 30, 30)).toBe(false)
    const q = (r: number, g: number, b: number) => Math.round(r / 85) * 16 + Math.round(g / 85) * 4 + Math.round(b / 85)
    expect(erLilla(q(166, 38, 255))).toBe(true)
    expect(erLilla(q(0, 255, 255))).toBe(false)
    expect(erLilla(q(181, 101, 43))).toBe(false) // koter
  })

  it('regner lilla løypetrykk og mørkt som ikke blått', () => {
    const q = (r: number, g: number, b: number) => Math.round(r / 85) * 16 + Math.round(g / 85) * 4 + Math.round(b / 85)
    expect(erBlå(q(0, 255, 255))).toBe(true) // myr og bekker
    expect(erBlå(q(128, 255, 255))).toBe(true) // vann, flate
    expect(erBlå(q(166, 38, 255))).toBe(false) // lilla
    expect(erBlå(q(0, 0, 85))).toBe(false) // nesten svart
    expect(erBlå(q(255, 255, 255))).toBe(false)
  })

  it('setter kartets farger der de hører hjemme', () => {
    const fire = (r: number, g: number, b: number) =>
      tilFireFarger(Math.round(r / 85) * 16 + Math.round(g / 85) * 4 + Math.round(b / 85))
    expect(fire(255, 255, 255)).toBe(FIRE_FARGER.hvit)
    expect(fire(255, 186, 53)).toBe(FIRE_FARGER.gul) // åpent
    expect(fire(255, 220, 154)).toBe(FIRE_FARGER.gul) // vanskelig åpent
    expect(fire(62, 181, 74)).toBe(FIRE_FARGER.grønn) // vegetasjon
    expect(fire(197, 228, 183)).toBe(FIRE_FARGER.grønn) // lys vegetasjon
    expect(fire(181, 101, 43)).toBe(FIRE_FARGER.mørk) // koter
    expect(fire(191, 64, 0)).toBe(FIRE_FARGER.mørk) // brune punkter
    expect(fire(230, 166, 128)).toBe(FIRE_FARGER.gul) // vegfyll og fast dekke, brun 50 %
    expect(fire(255, 128, 0)).toBe(FIRE_FARGER.gul) // oransje
    expect(fire(158, 186, 0)).toBe(FIRE_FARGER.grønn) // gul + grønn 50 %
    expect(fire(204, 204, 204)).toBe(FIRE_FARGER.hvit) // grått
    expect(fire(0, 255, 255)).toBe(FIRE_FARGER.mørk) // myr og bekker
    expect(fire(0, 0, 0)).toBe(FIRE_FARGER.mørk) // stier og steiner
    expect(fire(0, 0, 255)).toBe(FIRE_FARGER.mørk) // vann, strek
    expect(fire(130, 200, 255)).toBe(FIRE_FARGER.hvit) // vann, flate
  })
})

describe('raderIDelen', () => {
  /** En rad med `n` fargeløp. */
  const rad = (n: number) => '00'.repeat(n)

  it('gir hele antallet når kartet er enkelt', () => {
    const r = Array.from({ length: 280 }, () => rad(20))
    expect(raderIDelen(r, 0, 70)).toBe(70)
    expect(raderIDelen(r, 210, 140)).toBe(70)
  })

  it('stopper biten før et tikk får for mange løp å tegne', () => {
    const r = Array.from({ length: 280 }, () => rad(150))
    // 12 rader er 1800 løp, den trettende ville gitt 1950.
    expect(raderIDelen(r, 0, 70, 1900)).toBe(12)
    expect(raderIDelen(r, 12, 70, 1900)).toBe(12)
  })

  it('teller løpene i grupper som klokka tegner dem', () => {
    // Lette rader først: den første gruppen på 18 er full før det tunge
    // kommer, og den neste gruppen begynner på null.
    const r = [...Array.from({ length: RADER_PER_TIKK }, () => rad(10)), ...Array.from({ length: 40 }, () => rad(150))]
    expect(raderIDelen(r, 0, 70, 1900)).toBe(RADER_PER_TIKK + 12)
  })

  it('sender alltid minst én rad', () => {
    expect(raderIDelen([rad(3000)], 0, 70, 1900)).toBe(1)
  })
})

describe('raderEtterStørrelse', () => {
  const rad = (n: number) => '00'.repeat(n)

  it('gir hele antallet også når kartet er detaljert', () => {
    const r = Array.from({ length: 280 }, () => rad(150))
    expect(raderEtterStørrelse(r, 0, 70)).toBe(70)
    expect(raderEtterStørrelse(r, 250, 70)).toBe(30)
  })

  it('stopper før svaret blir for stort', () => {
    const r = Array.from({ length: 280 }, () => rad(200))
    // 403 tegn per rad med anførselstegn og komma: 59 rader er 23 777.
    expect(raderEtterStørrelse(r, 0, 140)).toBe(59)
  })

  it('sender alltid minst én rad', () => {
    expect(raderEtterStørrelse([rad(20000)], 0, 70)).toBe(1)
  })
})

describe('lesPng sikkerhet', () => {
  it('avviser kort IHDR og urimelig store dimensjoner uten å kaste', () => {
    const kortIhdr = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0, 0, 0, 4, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 0,
      0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0,
    ])
    expect(lesPng(kortIhdr)).toBeNull()

    const enorm = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
      0, 0, 0x40, 0, // bredde = 16384
      0, 0, 0x40, 0, // høyde = 16384
      8, 6, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0,
    ])
    expect(lesPng(enorm)).toBeNull()
  })
})
