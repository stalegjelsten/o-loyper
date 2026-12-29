using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Math;
using Toybox.System;
using Toybox.WatchUi;

// Tittelen i en meny (`Skjerm.meny`): på én linje, eller to hele. De eldre klokkene
// tegner den i en stor skrift og kutter den andre linja.
class Menytittel extends WatchUi.Drawable {

    var tekst as Lang.String;

    function initialize(tittel as Lang.String) {
        Drawable.initialize({});
        tekst = tittel;
    }

    // Der en linje kan stå: [midten, bredden]. Flata er midt på skjermen og
    // smalere enn den, og øverst på en rund skjerm er kanten enda nærmere.
    function plass(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType) as Lang.Array<Lang.Number> {
        var b = dc.getWidth();
        if (Skjerm.erRund()) {
            var r = System.getDeviceSettings().screenWidth / 2;
            // Flata begynner litt ned på skjermen, men ikke på Forerunner 55 (208).
            var dy = r - y - (r > 104 ? r / 8 : 0) + dc.getFontHeight(font) * 3 / 10;
            var korde = dy >= r ? 0 : 2 * Math.sqrt(r * r - dy * dy).toNumber() - 4;
            b = korde < b ? korde : b;
        }
        return [ dc.getWidth() / 2, b ] as Lang.Array<Lang.Number>;
    }

    // Tegner linja når den får plass, eller uansett (kuttet).
    function linje(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, t as Lang.String,
            uansett as Lang.Boolean) as Lang.Boolean {
        var p = plass(dc, y, font);
        if (!uansett && dc.getTextWidthInPixels(t, font) > p[1]) {
            return false;
        }
        dc.drawText(p[0], y, font, Skjerm.kort(dc, t, font, p[1]), Skjerm.SENTER);
        return true;
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var h = dc.getHeight();
        var font = Graphics.FONT_XTINY;
        var fh = dc.getFontHeight(font);
        var y = h - fh * 55 / 100;
        // Nederst er en rund skjerm bredest.
        if (linje(dc, h * 60 / 100, Graphics.FONT_TINY, tekst, false) || linje(dc, h * 60 / 100, font, tekst, false)
                || linje(dc, y, font, tekst, false)) {
            return;
        }
        // Delt der det meste av teksten får plass øverst, og resten står under.
        for (var i = tekst.length() - 1; i > 0; i--) {
            if (" ".equals(tekst.substring(i, i + 1))
                    && linje(dc, y - fh * 85 / 100, font, tekst.substring(0, i) as Lang.String, false)) {
                linje(dc, y, font, tekst.substring(i + 1, tekst.length()) as Lang.String, true);
                return;
            }
        }
        linje(dc, y, font, tekst, true);
    }
}
