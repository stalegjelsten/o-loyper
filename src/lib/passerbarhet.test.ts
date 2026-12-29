import { describe, expect, it } from 'vitest'
import { passerbarhet, UNDERLAG, underlag, type Geometrislag } from './passerbarhet'

const p = (nummer: number, navn: string, slag: Geometrislag, gammel = true) => passerbarhet(nummer, navn, slag, gammel)

describe('passerbarhet', () => {
  it('kjenner igjen hindrene på navnet, uansett nummer og språk', () => {
    expect(p(521, 'Impassable wall', 2)).toBe('mur')
    expect(p(515, 'Upasserbar mur', 2, false)).toBe('mur')
    expect(p(521, 'Opasserbar mur  0.30', 2)).toBe('mur')
    expect(p(524, 'High fence', 2)).toBe('mur')
    expect(p(518, 'Upasserbart gjerde', 2, false)).toBe('mur')
    expect(p(201, 'Impassable cliff', 2)).toBe('mur')
    expect(p(304, 'Impassable body of water', 3)).toBe('flate')
    expect(p(304, 'Bank line, impassable waterbody', 2)).toBe('kant')
    expect(p(307, 'Upasserbar myr (flate)', 3, false)).toBe('flate')
    expect(p(527, 'Area with forbidden access', 3)).toBe('flate')
    expect(p(520, 'Forbudt område (flate)', 3, false)).toBe('flate')
    expect(p(527, 'Privat hage', 3)).toBe('flate')
    expect(p(421, 'Impassable vegetation', 3)).toBe('flate')
    expect(p(421, 'Impassable vegetation', 2)).toBe('kant')
    expect(p(526, 'Builing outline (not passable)', 2)).toBe('mur')
    expect(p(526, 'Building inside (not passable)', 3)).toBe('bygning')
    expect(p(709, 'Out-of-bounds area', 3)).toBe('flate')
    expect(p(707, 'Uncrossable boundary', 2)).toBe('mur')
  })

  it('det som bare er tungt eller kan passeres, er ikke et hinder', () => {
    expect(p(519, 'Passable stone wall', 2)).toBeNull()
    expect(p(513, 'Passerbart steingjerde / mur', 2, false)).toBeNull()
    expect(p(522, 'Passable fence or railing', 2)).toBeNull()
    expect(p(203, 'Passable rock face', 2)).toBeNull()
    expect(p(304, 'Passerbar elv/bekk', 2, false)).toBeNull()
    expect(p(305, 'Passable body of water', 3)).toBeNull()
    expect(p(302, 'Grunt vann (flate)', 3, false)).toBeNull()
    expect(p(410, 'Vegetasjon, kamp', 3, false)).toBeNull()
    expect(p(308, 'Myr', 3, false)).toBeNull()
    expect(p(519, 'Stone wall', 2)).toBeNull()
    expect(p(516, 'Gjerde', 2, false)).toBeNull()
  })

  it('veier, trapper og overbygg åpner det de er tegnet over', () => {
    expect(p(529, 'Paved area (urban)', 3)).toBe('vei')
    expect(p(529, 'Stairway', 2)).toBe('vei')
    expect(p(526, 'Canopy', 3)).toBe('vei')
    expect(p(526, 'Canopy (outline)', 2)).toBeNull()
    expect(p(526, 'building passable outline', 2)).toBeNull()
    expect(p(518, 'Underpass or tunnel', 2)).toBe('tunnel')
    expect(p(512, 'Bru eller tunnel', 2, false)).toBe('tunnel')
    expect(p(512, 'Bridge', 2)).toBe('bru')
    expect(p(525, 'Crossing point', 1)).toBe('kryssing')
    expect(p(525, 'Crossing point', 2)).toBe('åpning')
    // Kanten av en plass er ikke noe å løpe på.
    expect(p(529, 'Step or edge of paved areas', 2)).toBeNull()
    expect(p(529, 'Asfaltkant', 2)).toBeNull()
    expect(p(529, 'Konturlinje och trappa (0.08)', 2)).toBeNull()
    expect(p(530, 'Konturlinje och trappa (0.12)', 2)).toBeNull()
    expect(p(509, 'Grense for eiendomstype', 2)).toBeNull()
    expect(p(529, 'Trappa', 2)).toBe('vei')
  })

  it('uten et navn som sier noe, avgjør nummeret i normen fila følger', () => {
    expect(p(521, '', 2, true)).toBe('mur')
    expect(p(521, '', 3, false)).toBe('bygning')
    expect(p(515, '', 2, true)).toBeNull()
    expect(p(515, '', 2, false)).toBe('mur')
    expect(p(518, '', 2, false)).toBe('mur')
    expect(p(518, '', 2, true)).toBe('tunnel')
    expect(p(301, '', 3, false)).toBe('flate')
    expect(p(301, '', 2, false)).toBe('kant')
    expect(p(411, '', 3, false)).toBe('flate')
    expect(p(520, '', 3, false)).toBe('flate')
    expect(p(520, '', 2, true)).toBeNull()
    expect(p(708, '', 2, false)).toBe('mur')
    expect(p(505, '', 2, false)).toBe('vei')
  })

  it('løypetrykket og annet i kartfila er ikke terreng', () => {
    expect(p(601, 'Magnetic north line', 2)).toBeNull()
    expect(p(704, 'Line', 2)).toBeNull()
    expect(p(702, 'Control point', 1)).toBeNull()
    expect(p(850, 'Ramme', 2)).toBeNull()
  })
})

describe('underlaget', () => {
  const u = (nummer: number, navn: string, slag: Geometrislag, gammel = true) => underlag(nummer, navn, slag, gammel)

  it('leses av navnet, og ellers av nummeret i normen', () => {
    expect(u(529, 'Paved area (urban)', 3)).toBe('hardt')
    expect(u(529, 'Belagd yta (20%)', 3)).toBe('hardt')
    expect(u(1, 'vei 0,55 mm 20%', 2)).toBe('hardt')
    expect(u(526, 'Canopy', 3)).toBe('hardt')
    expect(u(506, 'Unpaved footpath or track,urban', 2)).toBe('sti')
    expect(u(507, 'Liten obelagd stig', 2)).toBe('sti')
    expect(u(508, 'Less distinct small path', 2)).toBe('utydeligSti')
    expect(u(529, 'Stairway', 2)).toBe('trapp')
    expect(u(401, 'Open land', 3)).toBe('gult')
    expect(u(403, 'Öppen mark m. grov botten', 3)).toBe('ujevntGult')
    expect(u(406, 'Forest: slow running', 3)).toBe('lysegrønt')
    expect(u(410, 'Vegetation: very diffic. to run', 3)).toBe('mørkegrønt')
    expect(u(310, 'Marsh', 3)).toBe('myr')
    expect(u(501, '', 3, false)).toBe('hardt')
    expect(u(505, '', 2, false)).toBe('sti')
  })

  it('kanter, hinder og påtrykk er ikke noe å løpe på', () => {
    expect(u(529, 'Step or edge of paved areas', 2)).toBeNull()
    expect(u(526, 'Building inside (not passable)', 3)).toBeNull()
    expect(u(416, 'Distinct vegetation boundary', 2)).toBeNull()
    expect(u(304, 'Impassable body of water', 3)).toBeNull()
    expect(u(709, 'Out-of-bounds area', 3)).toBeNull()
  })

  it('hardt går foran sti, sti foran gult, gult foran hvitt og hvitt foran grønt', () => {
    const rekke = (['hardt', 'sti', 'gult', 'ujevntGult', 'hvitt', 'lysegrønt', 'mellomgrønt', 'mørkegrønt'] as const).map((k) => UNDERLAG[k])
    expect(rekke).toEqual([...rekke].sort((a, b) => a - b))
    expect(new Set(rekke).size).toBe(rekke.length)
    // Søket bygger på at ingenting er raskere enn hardt underlag.
    expect(Math.min(...Object.values(UNDERLAG))).toBe(1)
  })
})
