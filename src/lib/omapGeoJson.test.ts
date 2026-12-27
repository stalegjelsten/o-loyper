import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lesOmapFil } from './omapLes'
import { byggOmapIndeks, byggOmapStil, omapObjekterTilGeoJson } from './omapGeoJson'
import { foreslaBeskrivelse } from './kartgjenkjenning'

const koder = (tekst: string) => new TextEncoder().encode(tekst).buffer as ArrayBuffer

describe('omapGeoJson', () => {
  it('bygger GeoJSON, fargesorterte MapLibre-lag og detaljindeks for postbeskrivelse', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<map xmlns="http://openorienteering.org/apps/mapper/xml/v2" version="9">
<georeferencing scale="10000"><projected_crs id="Local"/></georeferencing>
<colors count="3">
  <color priority="0" name="Black" c="0" m="0" y="0" k="1" opacity="1"/>
  <color priority="1" name="Blue" c="0.87" m="0.18" y="0" k="0" opacity="1"/>
  <color priority="2" name="Yellow" c="0" m="0.2" y="1" k="0" opacity="1"/>
</colors>
<symbols count="4">
  <symbol type="1" id="1" code="204" name="Boulder">
    <point_symbol inner_radius="250" inner_color="0" outer_width="0" outer_color="-1" elements="0"/>
  </symbol>
  <symbol type="2" id="2" code="505" name="Footpath">
    <line_symbol color="0" line_width="250" dashed="true" dash_length="2000" break_length="400" dashes_in_group="1"/>
  </symbol>
  <symbol type="4" id="3" code="304" name="Lake">
    <area_symbol inner_color="1" patterns="1">
      <pattern type="1" angle="0" line_spacing="1000" line_offset="0" offset_along_line="0" color="0" line_width="100"/>
    </area_symbol>
  </symbol>
  <symbol type="16" id="4" code="304.1" name="Impassable lake">
    <combined_symbol parts="2">
      <part symbol="3"/>
      <part private="true"><symbol type="2" code="304.2" name="Bank"><line_symbol color="0" line_width="180"/></symbol></part>
    </combined_symbol>
  </symbol>
</symbols>
<parts count="1"><part name="default"><objects count="3">
  <object type="0" symbol="1"><coords count="1">10000 -10000;</coords></object>
  <object type="1" symbol="2"><coords count="2">0 0;15000 0;</coords></object>
  <object type="1" symbol="4"><coords count="4">20000 0;30000 0;30000 -10000;20000 -10000 18;</coords></object>
</objects></part></parts>
</map>`

    const kart = lesOmapFil(koder(xml))
    const del = omapObjekterTilGeoJson(kart, kart.objekter)
    expect(del.geojson.features.length).toBeGreaterThanOrEqual(4)
    expect(del.brukteFyll.has(0)).toBe(true) // stein
    expect(del.brukteFyll.has(1)).toBe(true) // vann
    expect(del.brukteLinjer.has('0/0')).toBe(true) // sti, skravur, bredd

    const stil = byggOmapStil(kart, del.brukteFyll, del.brukteLinjer)
    // Blå (prioritet 1) skal tegnes under svart (prioritet 0).
    const blåIdx = stil.findIndex((l) => l.id === 'omap-f-1')
    const svartFyllIdx = stil.findIndex((l) => l.id === 'omap-f-0')
    const svartLinjeIdx = stil.findIndex((l) => l.id === 'omap-l-0-0')
    expect(blåIdx).toBeGreaterThanOrEqual(0)
    expect(svartFyllIdx).toBeGreaterThan(blåIdx)
    expect(svartLinjeIdx).toBeGreaterThan(blåIdx)

    // Detaljindeks gjenkjenner steinen ved (10, 10) som IOF 2.4 (stein)
    const indeks = byggOmapIndeks(kart)
    expect(indeks).toBeDefined()
    const forslag = foreslaBeskrivelse(indeks!, { x: 10, y: 10 })
    expect(forslag.some((f) => f.entries.some((e) => e.box === 'D' && e.ref === '2.4'))).toBe(true)
  })

  it('ingen punkter deles: hvert regnes om på plass, og bare én gang', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<map xmlns="http://openorienteering.org/apps/mapper/xml/v2" version="9">
<georeferencing scale="10000"><projected_crs id="Local"/></georeferencing>
<colors count="1"><color priority="0" name="Green" c="1" m="0" y="1" k="0" opacity="1"/></colors>
<symbols count="2">
  <symbol type="1" id="1" code="418" name="Tree">
    <point_symbol inner_radius="250" inner_color="0" outer_width="160" outer_color="0" elements="0"/>
  </symbol>
  <symbol type="4" id="2" code="401" name="Open land"><area_symbol inner_color="0" patterns="0"/></symbol>
</symbols>
<parts count="1"><part name="default"><objects count="2">
  <object type="0" symbol="1"><coords count="1">10000 -10000;</coords></object>
  <object type="1" symbol="2"><coords count="4">20000 0;30000 0;30000 -10000;20000 -10000 18;</coords></object>
</objects></part></parts>
</map>`
    const kart = lesOmapFil(koder(xml))
    const sett = new Set<unknown>()
    let punkter = 0
    const gå = (c: unknown): void => {
      if (!Array.isArray(c)) return
      if (typeof c[0] === 'number') {
        punkter++
        sett.add(c)
      } else c.forEach(gå)
    }
    for (const f of omapObjekterTilGeoJson(kart, kart.objekter).geojson.features) {
      if (f.geometry.type !== 'GeometryCollection') gå(f.geometry.coordinates)
    }
    expect(punkter).toBeGreaterThan(20)
    expect(sett.size).toBe(punkter)
  })

  const EKTE_OMAP = process.env.KART_OMAP ?? ''
  it.skipIf(!EKTE_OMAP || !existsSync(EKTE_OMAP))('konverterer komplett eksempelkart til GeoJSON, stil og indeks', () => {
    const kart = lesOmapFil(readFileSync(EKTE_OMAP))
    const del = omapObjekterTilGeoJson(kart, kart.objekter)
    const stil = byggOmapStil(kart, del.brukteFyll, del.brukteLinjer)
    const indeks = byggOmapIndeks(kart)
    expect(del.geojson.features.length).toBeGreaterThan(0)
    expect(stil.length).toBeGreaterThan(0)
    expect(indeks).toBeDefined()
  })
})
