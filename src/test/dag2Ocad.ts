import type { OcadFileLike, ParameterString } from '../lib/ocadCourse'

/**
 * Løypefila til Sørlandsgaloppen 2025, dag 2 (mellomdistanse), slik
 * ocad2geojson leser den fra OCAD 2018.
 *
 * Strengene er avskrift av den ekte fila, ikke laget for testene: løypene med
 * `mT1` foran målet, merkeobjektet `20T1  Ym  aT1`, klassene, og objektstrengene
 * til alle postene med beskrivelsene i 2024-nummerering (`g12.107`). Håndlagde
 * strenger hadde `m` som løypenavn, og sementerte en misforståelse den ekte
 * fila ville avslørt med en gang.
 *
 * Med er start, mål, alle postene og den merkede delen av løypa. Utelatt er
 * forbindelseslinjene (299), postnumrene og resten av påtrykket — de har ikke
 * noe med det fixturen skal vise å gjøre, og fila har ingen forbindelseslinje
 * på strekket inn til mål.
 *
 * Koordinatene er OCADs, i hundredels millimeter. Poster med flere punkter har
 * dem slik fila har dem; det første er postens plass.
 */

const ps = (first: string, pairs: [string, string][]): ParameterString => ({
  _first: first,
  _pairs: pairs.map(([code, value]) => ({ code, value })),
})

/** Løypene (type 2). `m` er den merkede delen, ikke et navn. */
const LØYPER: ParameterString[] = [
  ps('1', [['s', 'S1'], ['c', '54'], ['c', '32'], ['c', '58'], ['c', '34'], ['c', '35'], ['c', '36'], ['c', '37'], ['c', '38'], ['c', '39'], ['c', '69'], ['c', '79'], ['c', '42'], ['c', '43'], ['c', '44'], ['c', '168'], ['c', '46'], ['c', '84'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('2', [['s', 'S1'], ['c', '63'], ['c', '32'], ['c', '58'], ['c', '34'], ['c', '74'], ['c', '36'], ['c', '37'], ['c', '38'], ['c', '79'], ['c', '43'], ['c', '44'], ['c', '168'], ['c', '67'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('3', [['s', 'S1'], ['c', '70'], ['c', '32'], ['c', '85'], ['c', '64'], ['c', '36'], ['c', '38'], ['c', '71'], ['c', '79'], ['c', '72'], ['c', '168'], ['c', '73'], ['c', '84'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('4', [['s', 'S1'], ['c', '63'], ['c', '60'], ['c', '34'], ['c', '35'], ['c', '36'], ['c', '37'], ['c', '38'], ['c', '71'], ['c', '79'], ['c', '72'], ['c', '168'], ['c', '46'], ['c', '84'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('5', [['s', 'S1'], ['c', '75'], ['c', '63'], ['c', '70'], ['c', '64'], ['c', '36'], ['c', '37'], ['c', '71'], ['c', '79'], ['c', '72'], ['c', '168'], ['c', '67'], ['c', '84'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('6', [['s', 'S1'], ['c', '54'], ['c', '70'], ['c', '36'], ['c', '37'], ['c', '76'], ['c', '69'], ['c', '168'], ['c', '87'], ['c', '73'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('7', [['s', 'S1'], ['c', '75'], ['c', '54'], ['c', '36'], ['c', '37'], ['c', '76'], ['c', '65'], ['c', '168'], ['c', '46'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('8', [['s', 'S1'], ['c', '63'], ['c', '70'], ['c', '83'], ['c', '69'], ['c', '78'], ['c', '72'], ['c', '168'], ['c', '73'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('9', [['s', 'S1'], ['c', '75'], ['c', '63'], ['c', '70'], ['c', '64'], ['c', '65'], ['c', '76'], ['c', '36'], ['c', '168'], ['c', '67'], ['c', '84'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('10', [['s', 'S1'], ['c', '63'], ['c', '70'], ['c', '64'], ['c', '65'], ['c', '83'], ['c', '168'], ['c', '67'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('11', [['s', 'S1'], ['c', '63'], ['c', '70'], ['c', '64'], ['c', '79'], ['c', '76'], ['c', '83'], ['c', '67'], ['c', '73'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('12', [['s', 'S1'], ['c', '59'], ['c', '60'], ['c', '62'], ['c', '69'], ['c', '168'], ['c', '46'], ['c', '56'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('13', [['s', 'S1'], ['c', '59'], ['c', '34'], ['c', '60'], ['c', '62'], ['c', '69'], ['c', '168'], ['c', '73'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('14', [['s', 'S1'], ['c', '75'], ['c', '54'], ['c', '74'], ['c', '83'], ['c', '168'], ['c', '46'], ['c', '56'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('15', [['s', 'S1'], ['c', '59'], ['c', '60'], ['c', '61'], ['c', '62'], ['c', '65'], ['c', '81'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('16', [['s', 'S1'], ['c', '51'], ['c', '52'], ['c', '57'], ['c', '82'], ['c', '81'], ['c', '55'], ['c', '56'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('17', [['s', 'S1'], ['c', '51'], ['c', '52'], ['c', '80'], ['c', '49'], ['c', '81'], ['c', '55'], ['c', '56'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
  ps('18', [['s', 'S1'], ['c', '59'], ['c', '60'], ['c', '61'], ['c', '65'], ['c', '49'], ['c', '47'], ['c', '48'], ['c', '166'], ['c', '100'], ['m', 'T1'], ['f', 'M1']]),
]

/** Klassene (type 3), hver med løypa den går i feltet `c`. */
const KLASSER: ParameterString[] = [
  ps('H21', [['c', '1'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('AL-åpen', [['c', '2'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H17-20', [['c', '3'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 35', [['c', '3'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 21', [['c', '4'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 40', [['c', '4'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 17-20', [['c', '5'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 35', [['c', '5'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 45', [['c', '5'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 40', [['c', '6'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 45', [['c', '6'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 50', [['c', '6'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('AM-Åpen', [['c', '7'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 50', [['c', '8'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 15-16', [['c', '8'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 55', [['c', '8'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 15-16', [['c', '9'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 60', [['c', '9'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 55', [['c', '10'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 60', [['c', '10'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 65', [['c', '10'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 70', [['c', '10'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('AK-åpen', [['c', '11'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 13-14', [['c', '12'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 13-14', [['c', '12'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('B-åpen 10-16', [['c', '13'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('B-åpen 17-', [['c', '13'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 65', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 70', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 75', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 80', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 85', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 75', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 80', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 85', [['c', '14'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('C-åpen 10-16', [['c', '18'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('C-åpen 17', [['c', '18'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 11-12', [['c', '15'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 11-12', [['c', '15'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('N2-Åpen 9-16', [['c', '16'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('N2-åpen 17-', [['c', '16'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('D 9-10', [['c', '16'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('H 9-10', [['c', '16'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
  ps('N1-åpen', [['c', '17'], ['r', ''], ['f', ''], ['t', ''], ['d', '']]),
]

/** Løypepåtrykket i symboltabellen. 707000 er merket løype: csObjType 3. */
const SYMBOLER: NonNullable<OcadFileLike['symbols']> = [
  { symNum: 701000, type: 1, csMode: 1, csObjType: 0, description: 'Start' },
  { symNum: 702000, type: 1, csMode: 0, csObjType: 0, description: 'Kartutleveringspunkt' },
  { symNum: 703000, type: 1, csMode: 1, csObjType: 1, description: 'Post' },
  { symNum: 704000, type: 4, csMode: 0, csObjType: 5, description: 'Postnummer' },
  { symNum: 704001, type: 4, csMode: 0, csObjType: 5, description: 'Postkode (alle poster)' },
  { symNum: 705000, type: 2, csMode: 0, csObjType: 0, description: 'Forbindelseslinje' },
  { symNum: 706000, type: 1, csMode: 1, csObjType: 2, description: 'Mål' },
  { symNum: 707000, type: 2, csMode: 1, csObjType: 3, description: 'Merket del av løype' },
  { symNum: 708000, type: 2, csMode: 0, csObjType: 0, description: 'Kantlinje rundt forbudt område' },
  { symNum: 709000, type: 3, csMode: 0, csObjType: 0, description: 'Forbudt område' },
  { symNum: 709001, type: 3, csMode: 0, csObjType: 0, description: 'Forbudt område med stiplet kantl' },
  { symNum: 709002, type: 2, csMode: 0, csObjType: 0, description: 'Forbudt område, stiplet kantlinj' },
  { symNum: 709003, type: 3, csMode: 0, csObjType: 0, description: 'Forbudt område med heltrukket ka' },
  { symNum: 709004, type: 2, csMode: 0, csObjType: 0, description: 'Forbudt område, heltrukket kantl' },
  { symNum: 710100, type: 1, csMode: 0, csObjType: 0, description: 'Passeringspunkt' },
  { symNum: 710200, type: 2, csMode: 0, csObjType: 0, description: 'Passeringspunkt (linje)' },
  { symNum: 711000, type: 1, csMode: 0, csObjType: 0, description: 'Forbudt veivalg' },
  { symNum: 711001, type: 2, csMode: 0, csObjType: 0, description: 'Forbudt veivalg (linje)' },
  { symNum: 712000, type: 1, csMode: 0, csObjType: 0, description: 'Førstehjelpsstasjon' },
  { symNum: 713000, type: 1, csMode: 0, csObjType: 0, description: 'Væskepost' },
  { symNum: 715000, type: 1, csMode: 1, csObjType: 0, description: 'Fortsettelse etter kartbytte' },
  { symNum: 720000, type: 1, csMode: 1, csObjType: 4, description: 'Plassholder for postbeskrivelse' },
  { symNum: 721000, type: 4, csMode: 1, csObjType: 5, description: 'Løypetittel' },
  { symNum: 722000, type: 4, csMode: 1, csObjType: 6, description: 'Startnr. (stafett)' },
  { symNum: 722001, type: 4, csMode: 1, csObjType: 7, description: 'Gaflingsvariant (stafett)' },
  { symNum: 723000, type: 4, csMode: 0, csObjType: 5, description: 'Arrangementstittel' },
  { symNum: 724000, type: 1, csMode: 0, csObjType: 0, description: 'Reservefelter' },
  { symNum: 724001, type: 1, csMode: 0, csObjType: 0, description: 'Reservefelter' },
  { symNum: 750000, type: 1, csMode: 0, csObjType: 0, description: 'Passmerke' },
  { symNum: 760000, type: 3, csMode: 0, csObjType: 0, description: 'Hvit bakgrunn' },
]

/** Start, poster, mål og den merkede delen, med objektstrengene fra fila. */
const OBJEKTER: OcadFileLike['objects'] = [
  { sym: 701000, objectString: '00S1\tYs\taS1', coordinates: [[2641, 8058]] },
  { sym: 703000, objectString: '1054\tYc\ta54\td1.010\tg12.107', coordinates: [[5967, 8552], [3, 4]] },
  { sym: 703000, objectString: '1032\tYc\ta32\td2.001', coordinates: [[7906, 6594], [-7, -6], [-5, -4], [-3, -2]] },
  { sym: 703000, objectString: '1058\tYc\ta58\td1.003', coordinates: [[7381, 6043], [1, 1], [2, 2]] },
  { sym: 703000, objectString: '1034\tYc\ta34\td1.010\tg12.102', coordinates: [[5987, 6293]] },
  { sym: 703000, objectString: '1035\tYc\ta35\td1.003', coordinates: [[4996, 8931]] },
  { sym: 703000, objectString: '1036\tYc\ta36\td1.003', coordinates: [[3446, 14839], [2, 3]] },
  { sym: 703000, objectString: '1037\tYc\ta37\td2.004\tg12.105', coordinates: [[4514, 16026], [5, 6]] },
  { sym: 703000, objectString: '1038\tYc\ta38\td1.003', coordinates: [[5331, 15327]] },
  { sym: 703000, objectString: '1039\tYc\ta39\td2.005', coordinates: [[4771, 14117]] },
  { sym: 703000, objectString: '1069\tYc\ta69\td1.003', coordinates: [[7081, 12481]] },
  { sym: 703000, objectString: '1079\tYc\ta79\td1.010\te1.010\tg12.014', coordinates: [[8277, 13452], [-5, -4]] },
  { sym: 703000, objectString: '1042\tYc\ta42\td2.004\tg12.104', coordinates: [[9332, 13391]] },
  { sym: 703000, objectString: '1043\tYc\ta43\td1.010\tg12.106', coordinates: [[9670, 11443]] },
  { sym: 703000, objectString: '1044\tYc\ta44\td1.009\tg12.103', coordinates: [[8374, 10446], [-11, -7]] },
  { sym: 703000, objectString: '1168\tYc\ta168\td1.003\tc0.207', coordinates: [[2041, 12913], [3, 5], [11, 11], [13, 15]] },
  { sym: 703000, objectString: '1046\tYc\ta46\tg12.203\td1.013', coordinates: [[741, 11424], [0, 1], [11, 12]] },
  { sym: 703000, objectString: '1047\tYc\ta47\td3.004\tg12.701', coordinates: [[273, 9615]] },
  { sym: 703000, objectString: '1048\tYc\ta48\td5.002\tf10.002\ttStimøte', coordinates: [[373, 8025]] },
  { sym: 703000, objectString: '1166\tYc\ta166\tf10.002\ttSti møter veg\te5.002\td5.001', coordinates: [[-1703, 7232]] },
  { sym: 703000, objectString: '1100\tYc\ta100\td1.010\tg12.103\ttHøydepunkt, sør for', coordinates: [[-1341, 6327], [3, 4]] },
  { sym: 706000, objectString: '30M1\tYf\taM1', coordinates: [[-771, 6324], [5, 8]] },
  { sym: 703000, objectString: '1051\tYc\ta51\td5.002\tf10.001\ttStikryss', coordinates: [[1866, 8445]] },
  { sym: 703000, objectString: '1052\tYc\ta52\td5.001\tf10.002\ttVegmøte', coordinates: [[2371, 9848]] },
  { sym: 703000, objectString: '1049\tYc\ta49\td5.005\te5.008\tf10.001\ttKraftledning krysser steingjerde', coordinates: [[3567, 10493], [3, 4], [8, 8]] },
  { sym: 703000, objectString: '1081\tYc\ta81\td5.002\te5.005\tf10.001\ttSti krysser kraftledning', coordinates: [[3464, 11629]] },
  { sym: 703000, objectString: '1055\tYc\ta55\td2.001\ttSkrent', coordinates: [[1001, 9950]] },
  { sym: 703000, objectString: '1056\tYc\ta56\td2.001\ttSkrent', coordinates: [[293, 8905]] },
  { sym: 703000, objectString: '1057\tYc\ta57\td5.001\te5.002\tf10.002', coordinates: [[6038, 9913]] },
  { sym: 703000, objectString: '1082\tYc\ta82\td5.002\tf10.002', coordinates: [[6241, 12294], [-6, -5]] },
  { sym: 703000, objectString: '1059\tYc\ta59\td2.001', coordinates: [[3621, 8028]] },
  { sym: 703000, objectString: '1060\tYc\ta60\td1.003', coordinates: [[6696, 7199]] },
  { sym: 703000, objectString: '1061\tYc\ta61\td1.009', coordinates: [[7955, 9378]] },
  { sym: 703000, objectString: '1062\tYc\ta62\td1.010\tg12.101', coordinates: [[6670, 10910]] },
  { sym: 703000, objectString: '1063\tYc\ta63\td1.010\tg12.103', coordinates: [[5899, 8025]] },
  { sym: 703000, objectString: '1064\tYc\ta64\td1.003', coordinates: [[5202, 9448]] },
  { sym: 703000, objectString: '1065\tYc\ta65\td3.007', coordinates: [[5898, 12597]] },
  { sym: 703000, objectString: '1083\tYc\ta83\td1.010\tg12.102', coordinates: [[4966, 12568]] },
  { sym: 703000, objectString: '1067\tYc\ta67\td1.009\te1.009\tg12.014', coordinates: [[1337, 11574], [6, 8]] },
  { sym: 703000, objectString: '1084\tYc\ta84\td1.003', coordinates: [[843, 9604], [1, 2]] },
  { sym: 703000, objectString: '1085\tYc\ta85\td2.001', coordinates: [[7009, 6534], [1, 2], [9, 10]] },
  { sym: 703000, objectString: '1070\tYc\ta70\td1.009\tg12.208', coordinates: [[6457, 9109]] },
  { sym: 703000, objectString: '1071\tYc\ta71\td1.003', coordinates: [[5842, 14453], [3, 4]] },
  { sym: 703000, objectString: '1072\tYc\ta72\td1.003', coordinates: [[7485, 10644]] },
  { sym: 703000, objectString: '1073\tYc\ta73\td2.001', coordinates: [[1276, 10934], [5, 6]] },
  { sym: 703000, objectString: '1074\tYc\ta74\td1.009\tg12.205', coordinates: [[4698, 9555]] },
  { sym: 703000, objectString: '1075\tYc\ta75\td1.003', coordinates: [[4939, 7940]] },
  { sym: 703000, objectString: '1076\tYc\ta76\td1.003', coordinates: [[7183, 14751]] },
  { sym: 703000, objectString: '1087\tYc\ta87\td1.010\tg12.102', coordinates: [[2038, 11648], [-6, -4]] },
  { sym: 703000, objectString: '1078\tYc\ta78\td1.003', coordinates: [[8072, 11475]] },
  { sym: 707000, objectString: '20T1\tYm\taT1', coordinates: [[-971, 6263], [-953, 6337]] },
  { sym: 703000, objectString: '1080\tYc\ta80\td5.008\tg12.703\ttSteingjerde søndre ende', coordinates: [[3056, 9523]] },
]

/** Fila som `parseOcadCourses` får den. */
export function dag2Ocad(): OcadFileLike {
  return {
    objects: OBJEKTER,
    symbols: SYMBOLER,
    parameterStrings: {
      '2': LØYPER,
      '3': KLASSER,
      '8': [ps('Hæstad Åmland Eidjord 2025 v012.ocd', [['s', '1'], ['r', '1']])],
      '1026': [
        ps('', [['a', '6000.00'], ['l', '1'], ['r', '2'], ['L', '108.390039'], ['B', '29.066172'], ['R', '286.590039'], ['T', '155.066172'], ['i', '100'], ['w', '100'], ['g', '0'], ['d', '54']]),
      ],
      '1031': [
        ps('', [['t', '1'], ['c', '0'], ['h', '1'], ['i', '20'], ['n', '1.00'], ['p', '0'], ['l', '1.00'], ['s', '6.00'], ['b', '1'], ['B', '0'], ['d', '1'], ['r', '1'], ['w', '0'], ['g', '0'], ['a', '0'], ['f', '0'], ['e', 'Mellomdistanse 4. juli'], ['u', '0']]),
      ],
    },
    getCrs: () => ({
      easting: 454000,
      northing: 6446000,
      scale: 10000,
      code: 25832,
      name: 'ETRS89 / UTM zone 32N',
    }),
  }
}
