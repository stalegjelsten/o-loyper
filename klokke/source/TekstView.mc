using Toybox.Graphics;
using Toybox.Lang;
using Toybox.WatchUi;

// Enkel tekstvelger for fem knapper (og berøring): til å skrive navnet sitt
// direkte på klokka, med norske bokstaver (Æ, Ø, Å) og automatisk stor
// forbokstav i hvert ord.
//
// OPP og NED blar gjennom tegnene, START legger til tegnet (eller bekrefter
// på «OK» / sletter på «←»), BACK sletter siste tegn (eller avbryter når
// teksten er tom).
class TekstView extends WatchUi.View {

    const MAKS_LENGDE = 30;
    // Spesialvalg først, så hele det norske alfabetet.
    const VALG = [
        "OK", "←", "␣",
        "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
        "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
        "Æ", "Ø", "Å"
    ] as Lang.Array<Lang.String>;

    const SMA = [
        "ok", "←", " ",
        "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m",
        "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
        "æ", "ø", "å"
    ] as Lang.Array<Lang.String>;

    var tittel as Lang.String;
    var bokstaver as Lang.Array<Lang.String> = [] as Lang.Array<Lang.String>;
    // Starter på «A» (indeks 3) når navnet er tomt, eller «OK» (0) når det finnes fra før.
    var plass as Lang.Number = 3;

    function initialize(overskrift as Lang.String, start as Lang.String) {
        View.initialize();
        tittel = overskrift;
        var tegn = start.toCharArray();
        for (var i = 0; i < tegn.size() && bokstaver.size() < MAKS_LENGDE; i++) {
            bokstaver.add(tegn[i].toString());
        }
        plass = bokstaver.size() > 0 ? 0 : 3;
    }

    function erStor() as Lang.Boolean {
        var n = bokstaver.size();
        return n == 0 || " ".equals(bokstaver[n - 1]);
    }

    function endre(steg as Lang.Number) as Void {
        var n = VALG.size();
        plass = (plass + steg + n) % n;
        WatchUi.requestUpdate();
    }

    // Legger til valgt tegn, sletter eller svarer `true` når brukeren velger OK.
    function velg() as Lang.Boolean {
        if (plass == 0) {
            return true;
        }
        if (plass == 1) {
            slettSiste();
            return false;
        }
        if (bokstaver.size() >= MAKS_LENGDE) {
            return false;
        }
        if (plass == 2) {
            // Unngå mellomrom først eller to etter hverandre.
            if (bokstaver.size() > 0 && !" ".equals(bokstaver[bokstaver.size() - 1])) {
                bokstaver.add(" ");
            }
        } else {
            bokstaver.add(erStor() ? VALG[plass] : SMA[plass]);
        }
        WatchUi.requestUpdate();
        return false;
    }

    // Sletter siste tegn. Returnerer `false` når teksten allerede er tom.
    function slettSiste() as Lang.Boolean {
        var n = bokstaver.size();
        if (n == 0) {
            return false;
        }
        bokstaver = bokstaver.slice(0, n - 1) as Lang.Array<Lang.String>;
        WatchUi.requestUpdate();
        return true;
    }

    function tekst() as Lang.String {
        var ut = "";
        for (var i = 0; i < bokstaver.size(); i++) {
            ut = ut + bokstaver[i];
        }
        return ut;
    }

    function visningstegn(i as Lang.Number) as Lang.String {
        var n = VALG.size();
        var idx = (i + n) % n;
        if (idx < 3) {
            return VALG[idx];
        }
        return erStor() ? VALG[idx] : SMA[idx];
    }

    // Ett valg i hjulet, med fargen som er satt. «←» og «␣» finnes ikke i
    // fontene på mange klokker (FR 965 viser «?»), så de tegnes som streker,
    // like store som en bokstav i fonten.
    function tegnValg(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, i as Lang.Number,
            font as Graphics.FontType) as Void {
        var n = VALG.size();
        var idx = (i + n) % n;
        if (idx != 1 && idx != 2) {
            dc.drawText(x, y, font, visningstegn(idx),
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }
        // Halve bredden og strektykkelsen, etter bokstavhøyden.
        var s = (dc.getFontHeight(font) * 0.28).toNumber();
        if (s < 5) {
            s = 5;
        }
        var t = s / 4;
        if (t < 2) {
            t = 2;
        }
        if (idx == 1) {
            // Slett: en pil mot venstre.
            var spiss = x - s;
            var hode = (s * 0.8).toNumber();
            dc.fillPolygon([ [spiss, y], [spiss + hode, y - hode * 2 / 3], [spiss + hode, y + hode * 2 / 3] ]);
            dc.fillRectangle(spiss + hode - 1, y - t / 2, x + s - (spiss + hode - 1), t);
        } else {
            // Mellomrom: en klamme åpen oppover.
            var bunn = y + s / 2;
            var topp = y - s / 6;
            dc.fillRectangle(x - s, bunn - t, s * 2, t);
            dc.fillRectangle(x - s, topp, t, bunn - topp);
            dc.fillRectangle(x + s - t, topp, t, bunn - topp);
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var midt = w / 2;
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var aktivFarge = lys ? Graphics.COLOR_DK_GREEN : Graphics.COLOR_GREEN;

        dc.setColor(fg, bg);
        dc.clear();

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.14).toNumber(), Graphics.FONT_XTINY, tittel, senter);

        // Teksten så langt, med en markør bakerst. Lange navn viser slutten.
        var t = tekst();
        var vist = t + "_";
        var maksBredde = (w * 0.80).toNumber();
        while (vist.length() > 2 && dc.getTextWidthInPixels(vist, Graphics.FONT_SMALL) > maksBredde) {
            vist = "…" + vist.substring(2, vist.length());
        }
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.28).toNumber(), Graphics.FONT_SMALL, vist, senter);

        // Tegnhjulet: forrige, aktivt og neste tegn side om side, med piler på det aktive.
        var hjulY = (h * 0.54).toNumber();
        var stegX = (w * 0.22).toNumber();
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        tegnValg(dc, midt - stegX * 2, hjulY, plass - 2, Graphics.FONT_XTINY);
        tegnValg(dc, midt - stegX, hjulY, plass - 1, Graphics.FONT_SMALL);
        tegnValg(dc, midt + stegX, hjulY, plass + 1, Graphics.FONT_SMALL);
        tegnValg(dc, midt + stegX * 2, hjulY, plass + 2, Graphics.FONT_XTINY);

        dc.setColor(aktivFarge, Graphics.COLOR_TRANSPARENT);
        tegnValg(dc, midt, hjulY, plass, Graphics.FONT_LARGE);
        var oppY = (h * 0.40).toNumber();
        var nedY = (h * 0.68).toNumber();
        dc.fillPolygon([ [midt, oppY - 5], [midt - 6, oppY + 2], [midt + 6, oppY + 2] ]);
        dc.fillPolygon([ [midt, nedY + 5], [midt - 6, nedY - 2], [midt + 6, nedY - 2] ]);

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        var hint = plass == 0 ? "START: lagre navn"
            : (plass == 1 ? "START: slett tegn" : "START: velg · BACK: slett");
        dc.drawText(midt, (h * 0.82).toNumber(), Graphics.FONT_XTINY, hint, senter);
    }
}

class TekstDelegate extends WatchUi.BehaviorDelegate {

    var view as TekstView;
    var ferdig as Lang.Method;

    function initialize(velger as TekstView, vedFerdig as Lang.Method) {
        BehaviorDelegate.initialize();
        view = velger;
        ferdig = vedFerdig;
    }

    function onPreviousPage() as Lang.Boolean {
        view.endre(-1);
        return true;
    }

    function onNextPage() as Lang.Boolean {
        view.endre(1);
        return true;
    }

    function onSelect() as Lang.Boolean {
        if (view.velg()) {
            var navn = view.tekst();
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
            ferdig.invoke(navn);
        }
        return true;
    }

    function onBack() as Lang.Boolean {
        if (!view.slettSiste()) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }
        return true;
    }
}
