/**
 * En klubbprofil til testene av arkmalene (`standardoppsett`), med kortnavnet
 * «HOK» og bilder som bare er plassholdere: et SVG-rektangel i merkets
 * forhold og en PNG på én piksel i nordpilas.
 */
import type { Klubbprofil } from '../lib/klubbprofil'
import { standardoppsett } from '../lib/kartoppsettBibliotek'

const MERKE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 852"><rect width="760" height="852" fill="#c52845"/></svg>'
const PIKSEL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

export const TESTPROFIL: Klubbprofil = {
  kortnavn: 'HOK',
  navn: 'Testklubben',
  farger: ['#c52845', '#019444'],
  merke: { navn: 'HOK logo.svg', format: 'svg', data: btoa(MERKE_SVG), forhold: 852 / 760 },
  nordpil: { navn: 'HOK nordpil.png', format: 'png', data: PIKSEL_PNG, forhold: 371 / 160 },
  logoer: [],
  godkjenningsmerker: [],
  utskrift: [],
}

/** Malene slik de blir med testprofilen. */
export const TESTOPPSETT = standardoppsett(TESTPROFIL)
