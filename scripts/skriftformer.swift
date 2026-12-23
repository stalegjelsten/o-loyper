import Foundation
import CoreText
let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let ds = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor], let d = ds.first else { fatalError("les") }
let upem: CGFloat = 1000
FileHandle.standardError.write("\(CTFontDescriptorCopyAttribute(d, kCTFontNameAttribute)!) akser \(String(describing: CTFontCopyVariationAxes(CTFontCreateWithFontDescriptor(d, upem, nil))))\n".data(using:.utf8)!)
let wght = 0x77676874
func font(_ w: Int) -> CTFont {
  let a = CTFontDescriptorCreateCopyWithAttributes(d, [kCTFontVariationAttribute: [wght: w]] as CFDictionary)
  return CTFontCreateWithFontDescriptor(a, upem, nil)
}
var tegn: [Character] = []
for c in 0x20...0x7e { tegn.append(Character(UnicodeScalar(c)!)) }
for c in 0xa0...0x17f { tegn.append(Character(UnicodeScalar(c)!)) }
for c in [0x2010,0x2011,0x2012,0x2013,0x2014,0x2018,0x2019,0x201c,0x201d,0x201e,0x2022,0x2026,0x2032,0x2033,0x20ac,0x2190,0x2192,0x2212] { tegn.append(Character(UnicodeScalar(c)!)) }
func r(_ v: CGFloat) -> String { String(Int(v.rounded())) }
func bane(_ p: CGPath) -> String {
  var s = ""
  p.applyWithBlock { e in
    let q = e.pointee.points
    switch e.pointee.type {
    case .moveToPoint: s += "M\(r(q[0].x)) \(r(q[0].y))"
    case .addLineToPoint: s += "L\(r(q[0].x)) \(r(q[0].y))"
    case .addQuadCurveToPoint: s += "Q\(r(q[0].x)) \(r(q[0].y)) \(r(q[1].x)) \(r(q[1].y))"
    case .addCurveToPoint: s += "C\(r(q[0].x)) \(r(q[0].y)) \(r(q[1].x)) \(r(q[1].y)) \(r(q[2].x)) \(r(q[2].y))"
    case .closeSubpath: s += "Z"
    @unknown default: break
    }
  }
  return s
}
func bredde(_ t: String, _ f: CTFont) -> Double {
  let a = NSAttributedString(string: t, attributes: [kCTFontAttributeName as NSAttributedString.Key: f, kCTLigatureAttributeName as NSAttributedString.Key: 0])
  return CTLineGetTypographicBounds(CTLineCreateWithAttributedString(a), nil, nil, nil)
}
var ut: [String: Any] = [:]
let par = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅÄÖÉabcdefghijklmnopqrstuvwxyzæøåäöé0123456789.,:;-–/()'’\"&· ")
for (navn, w) in [("vanlig", 400), ("fet", 700)] {
  let f = font(w)
  var g: [String: Any] = [:], b: [Character: Double] = [:]
  for t in tegn {
    var u = Array(String(t).utf16); var gl = [CGGlyph](repeating: 0, count: u.count)
    guard CTFontGetGlyphsForCharacters(f, &u, &gl, u.count), gl[0] != 0 else { continue }
    var adv = CGSize.zero; CTFontGetAdvancesForGlyphs(f, .horizontal, gl, &adv, 1)
    b[t] = Double(adv.width)
    g[String(t)] = [Int(adv.width.rounded()), CTFontCreatePathForGlyph(f, gl[0], nil).map(bane) ?? ""] as [Any]
  }
  var k: [String: Int] = [:]
  for x in par where b[x] != nil { for y in par where b[y] != nil {
    let d = Int((bredde(String([x, y]), f) - b[x]! - b[y]!).rounded())
    if abs(d) >= 3 { k[String([x, y])] = d }
  } }
  FileHandle.standardError.write("\(navn): \(g.count) tegn, \(k.count) par, cap \(CTFontGetCapHeight(f))\n".data(using:.utf8)!)
  ut[navn] = ["tegn": g, "knip": k]
}
FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: ut, options: [.sortedKeys, .withoutEscapingSlashes]))
