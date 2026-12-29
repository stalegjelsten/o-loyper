using Toybox.Graphics;
using Toybox.Lang;
using Toybox.WatchUi;

// «Knappene» i menyene: hva hver knapp gjør nå, med et kort og et langt trykk.
// De lange trykkene står ikke på noen annen skjerm, og uten denne finner ingen
// dem. Viser modusen klokka er i: postutsettingen, eller før start, underveis
// eller i mål i et klokkeløp. De små appene har ikke plass til å tegne den, og
// viser det samme som en meny (`visKnappene`).
(:hel)
class KnappeView extends WatchUi.View {

    function initialize() {
        View.initialize();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var h = dc.getHeight();
        var lys = Modell.lystTema;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = Skjerm.dempet(lys);
        dc.setColor(fg, lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK);
        dc.clear();

        var t = knappetekster();
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        Skjerm.enAv(dc, (h * 0.12).toNumber(), Graphics.FONT_XTINY, t[0]);
        // Uten OPP og NED sveiper man, og menyen ligger på BACK (eller på
        // skjermen, der den heller ikke finnes).
        var sveip = !Skjerm.harKnapp(Skjerm.OPP);
        var bunn = [ "Hold til klokka dirrer", "Hold til den dirrer" ] as Lang.Array<Lang.String>;
        if (sveip) {
            t[2][1] = "hold: meny";
            t[3] = [ "sveip: bla", "" ] as Lang.Array<Lang.String>;
            t[4] = [ "", "" ] as Lang.Array<Lang.String>;
            if (!Skjerm.harKnapp(Skjerm.BACK)) {
                // START sitter midt på siden.
                t[2] = [ "", "" ] as Lang.Array<Lang.String>;
                t[4] = t[3];
                t[3] = [ "", "" ] as Lang.Array<Lang.String>;
                bunn = [ "Hold skjermen: meny", "Hold: meny" ] as Lang.Array<Lang.String>;
            }
        }
        var hvor = [ Skjerm.START, Skjerm.BACK, Skjerm.OPP, Skjerm.NED ] as Lang.Array<Lang.Number>;
        for (var i = 0; i < 4; i++) {
            Skjerm.knapplinjer(dc, hvor[i], t[i + 1][0], t[i + 1][1], fg, dempet);
        }
        var y = (h * 0.89).toNumber();
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < bunn.size(); i++) {
            // Bare når den får plass: en kuttet setning hjelper ingen.
            if (Skjerm.passer(dc, y, Graphics.FONT_XTINY, bunn[i])) {
                Skjerm.linje(dc, y, Graphics.FONT_XTINY, bunn[i]);
                break;
            }
        }
    }
}

// Overskriften (og en kortere), og så START, BACK, OPP og NED: [kort trykk, langt trykk], der
// det siste er tomt når det ikke gjør noe annet.
function knappetekster() as Lang.Array<Lang.Array<Lang.String> > {
    return Lop.aktiv() ? lopsknapper() : postknapper();
}

(:arrangor)
function postknapper() as Lang.Array<Lang.Array<Lang.String> > {
    return [
        [ Modell.modusTittel(Modell.modus), Modell.modusKort(Modell.modus) ],
        [ Modell.modusKnapp(Modell.modus), "hold: marker her" ],
        [ Modell.valgt != null ? "nærmeste" : "lukk appen", "" ],
        [ "bla", "hold: meny" ],
        [ "bla", "hold: neste post" ]
    ] as Lang.Array<Lang.Array<Lang.String> >;
}

(:loper)
function lopsknapper() as Lang.Array<Lang.Array<Lang.String> > {
    var pause = Opptak.erPause();
    var gaar = Opptak.erIGang() && !pause;
    var start = pause ? "fortsett" : gaar ? "pause" : "start";
    var hold = gaar ? "hold: uten meny" : "";
    var back = "lukk appen";
    var tittel = [ "FØR START", "START" ] as Lang.Array<Lang.String>;
    if (Lop.ferdig) {
        tittel = [ "I MÅL" ] as Lang.Array<Lang.String>;
        hold = "hold: " + start;
        start = "strekktider";
    } else if (Lop.iGang()) {
        tittel = [ "UNDERVEIS", "I LØPET" ] as Lang.Array<Lang.String>;
        back = Drag.pause ? "start draget" : "stemple";
    } else if (Lop.poster != null) {
        back = "start nå";
    } else {
        start = Lop.oversikt == null ? "hent løpet" : "velg løype";
        hold = "";
    }
    return [ tittel, [ start, hold ], [ back, "" ], [ "bla", "hold: meny" ], [ "bla", "" ] ]
        as Lang.Array<Lang.Array<Lang.String> >;
}

// Raden i menyene.
function leggTilKnappene(meny as WatchUi.Menu2) as Void {
    meny.addItem(new WatchUi.MenuItem("Knappene", "Kort og langt trykk", :knappene, {}));
}

(:hel)
function visKnappene() as Void {
    WatchUi.switchToView(new KnappeView(), new KnappeDelegate(), WatchUi.SLIDE_LEFT);
}

(:liten)
function visKnappene() as Void {
    var t = knappetekster();
    var meny = Skjerm.meny(t[0][0]);
    // Uten OPP og NED sveiper man, og menyen ligger på BACK, eller på skjermen.
    var sveip = !Skjerm.harKnapp(Skjerm.OPP);
    var navn = [ "START: ", Lop.aktiv() ? "LAP: " : "BACK: ", sveip ? "Sveip: " : "OPP: ", "NED: " ] as Lang.Array<Lang.String>;
    for (var i = 0; i < (sveip ? 3 : 4); i++) {
        var kort = navn[i] + t[i + 1][0];
        var langt = sveip && i > 0 ? (i == 1 ? "hold: meny" : "") : t[i + 1][1];
        if (i == 1 && !Skjerm.harKnapp(Skjerm.BACK)) {
            kort = "Skjermen";
        }
        meny.addItem(new WatchUi.MenuItem(kort, langt.length() > 0 ? langt : null, i, {}));
    }
    WatchUi.switchToView(meny, new WatchUi.Menu2InputDelegate(), WatchUi.SLIDE_LEFT);
}

// START og BACK lukker. OPP og NED gjør ingenting: her leser man.
(:hel)
class KnappeDelegate extends WatchUi.BehaviorDelegate {

    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onSelect() as Lang.Boolean {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }

    function onBack() as Lang.Boolean {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }

    function onNextPage() as Lang.Boolean {
        return true;
    }

    function onPreviousPage() as Lang.Boolean {
        return true;
    }

    function onMenu() as Lang.Boolean {
        return true;
    }
}
