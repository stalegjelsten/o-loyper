/** Et godkjenningsmerke til testene: en flate, og teksten «Heimby / o-krets {år}». */
import { svgData } from '../lib/svgVektor'

export const TESTMERKE = svgData(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 16" width="12mm" height="16mm">' +
    '<path fill="#009fe3" d="M1 1L11 1L6 8Z"/>' +
    '<g fill="#009fe3" font-size="2"><text transform="translate(2 9) rotate(-90)">Godkjent</text>' +
    '<text transform="translate(1 12)"><tspan x="0" y="0">Heimby</tspan><tspan x="0" y="2.5">o-krets {år}</tspan></text></g></svg>',
)
