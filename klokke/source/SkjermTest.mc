using Toybox.Graphics;
using Toybox.Lang;
using Toybox.System;
using Toybox.Test;

// Navn som er for lange for skjermen: begynnelsen skal stå, og det skal få plass.

(:debug :bitmapGammel)
function testlerret() as Graphics.Dc {
    var s = System.getDeviceSettings();
    return (new Graphics.BufferedBitmap({ :width => s.screenWidth, :height => s.screenHeight })).getDc();
}

(:debug :bitmapNy)
function testlerret() as Graphics.Dc {
    var s = System.getDeviceSettings();
    return (Graphics.createBufferedBitmap({ :width => s.screenWidth, :height => s.screenHeight }).get()
        as Graphics.BufferedBitmap).getDc();
}

(:test)
function langtNavnKuttesPaaSlutten(logger as Test.Logger) as Lang.Boolean {
    var dc = testlerret();
    var font = Graphics.FONT_XTINY;
    var navn = "Klubbmesterskap mellomdistanse for alle klasser";
    var hel = dc.getTextWidthInPixels(navn, font);
    for (var bredde = 60; bredde < hel; bredde += 7) {
        var ut = Skjerm.kort(dc, navn, font, bredde);
        logger.debug(bredde + ": " + ut);
        Test.assertMessage(dc.getTextWidthInPixels(ut, font) <= bredde, "for bred ved " + bredde);
        var n = ut.length() - 3;
        Test.assertEqualMessage(ut.substring(n, n + 3) as Lang.String, "...", "uten prikker ved " + bredde);
        Test.assertEqualMessage(ut.substring(0, n) as Lang.String, navn.substring(0, n) as Lang.String,
            "ikke begynnelsen ved " + bredde);
        Test.assertMessage(!" ".equals(ut.substring(n - 1, n)), "mellomrom før prikkene ved " + bredde);
    }
    return true;
}

(:test)
function navnMedPlassStaarSomDetEr(logger as Test.Logger) as Lang.Boolean {
    var dc = testlerret();
    var font = Graphics.FONT_XTINY;
    Test.assertEqual(Skjerm.kort(dc, "H 21", font, dc.getTextWidthInPixels("H 21", font)), "H 21");
    Test.assertEqual(Skjerm.kort(dc, "", font, 10), "");
    // En liten font får stå, og en stor blir mindre bare når den må.
    var midt = dc.getHeight() / 2;
    Test.assertEqual(Skjerm.fontFor(dc, midt, Graphics.FONT_MEDIUM, "H 21", 0), Graphics.FONT_MEDIUM);
    Test.assert(Skjerm.fontFor(dc, midt, Graphics.FONT_MEDIUM,
        "Klubbmesterskap mellomdistanse for alle klasser", 0) != Graphics.FONT_MEDIUM);
    return true;
}

// En melding brytes mellom ordene: alle ordene er med, i rekkefølge, hver
// linje får plass der den står, og ingen linje er tom.
(:test)
function meldingerBrytesMellomOrdene(logger as Test.Logger) as Lang.Boolean {
    var dc = testlerret();
    var h = dc.getHeight();
    var tekster = [
        "Ingen telefon tilkoblet.", "For mange poster\nfor klokka.", "Alle dine er ferdige.\nMeny: slå av Bare mine",
        "En lang melding med mange nok ord til at den må gå over tre linjer"
    ] as Lang.Array<Lang.String>;
    var hoyder = [ 0.48, 0.5, 0.78 ];
    var fonter = [ Graphics.FONT_XTINY, Graphics.FONT_SMALL ] as Lang.Array<Graphics.FontType>;
    for (var t = 0; t < tekster.size(); t++) {
        var ord = Skjerm.del(tekster[t], true);
        for (var i = 0; i < hoyder.size(); i++) {
            for (var f = 0; f < fonter.size(); f++) {
                var y = (h * hoyder[i]).toNumber();
                var l = Skjerm.fordel(dc, y, fonter[f], ord);
                if (l == null) {
                    // Bare den lange kan være for lang, i den store fonten eller nederst.
                    Test.assertMessage(t == 3, "fikk ikke plass: " + tekster[t]);
                    continue;
                }
                logger.debug(l.toString());
                Test.assertMessage(Skjerm.linjer(dc, y, fonter[f], l, false), "utenfor: " + l.toString());
                var igjen = [] as Lang.Array<Lang.String>;
                for (var k = 0; k < l.size(); k++) {
                    Test.assertMessage(l[k].length() > 0, "tom linje: " + l.toString());
                    igjen.addAll(Skjerm.del(l[k], true));
                }
                Test.assertEqualMessage(igjen.toString(), ord.toString(), "ordene er ikke de samme");
            }
        }
    }
    return true;
}
