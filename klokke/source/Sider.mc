using Toybox.Application;
using Toybox.Attention;
using Toybox.Lang;
using Toybox.System;
using Toybox.WatchUi;

// Skjermene du blar mellom med OPP og NED, som datasidene i en vanlig
// Garmin-aktivitet:
//
//   0  posten du er på vei til, med kartbildet rundt den (HovedView)
//   1  kartet som følger deg: o-kartet i fliser (Fliskart.mc) på klokkene som
//      kan dreie et bilde, når telefonen har tegnet dem; ellers klokkens
//      innebygde kart (SporKartView), der enheten har det
//   2  treningsdata: klokkeslett, tid, distanse, høyde og puls (DataView)
module Sider {

    const HOVED = 0;
    const KART = 1;
    const DATA = 2;

    // Så lenge en knapp må holdes for å være et langt trykk.
    const LANGT_MS = 700;

    var side as Lang.Number = HOVED;

    // Når START eller NED ble trykket ned (eget flagg: `System.getTimer()` kan
    // være negativ etter 24,85 dagers oppetid). Se `sjekkHold`.
    var holder as Lang.Boolean = false;
    var holdtFra as Lang.Number = 0;
    var holdDirret as Lang.Boolean = false;

    // Om klokka har spurt hva du gjør denne økta. Ligger her og ikke i
    // HovedView, som lages på nytt hver gang du blar tilbake til den.
    var modusSpurt as Lang.Boolean = false;
    // Om klokka har spurt hvilken løype i et klokkeløp, se LopView.
    var loypeSpurt as Lang.Boolean = false;
    // Om klokka har spurt etter navnet ditt i dette løpet, se LopView.
    var navnSpurt as Lang.Boolean = false;
    // Om klokka har spurt om forrige løp ved oppstart, se HovedView.
    var lopSpurt as Lang.Boolean = false;

    // Kalles fra skjermenes tikk: et kort dirr når en knapp er holdt lenge
    // nok til å være et langt trykk, så du vet at du kan slippe. Ingen egen
    // tidtaker: klokka har bare noen få, og synken og skjermene bruker dem.
    function sjekkHold() as Void {
        if (holder && !holdDirret && (System.getTimer() - holdtFra) >= LANGT_MS) {
            holdDirret = true;
            if (Attention has :vibrate) {
                Attention.vibrate([ new Attention.VibeProfile(60, 60) ]);
            }
        }
    }

    function bytt(retning as Lang.Number) as Void {
        side = (side + retning + 3) % 3;
        if (side == KART && !harKartside()) {
            side = (side + retning + 3) % 3;
        }
        vis(retning > 0 ? WatchUi.SLIDE_UP : WatchUi.SLIDE_DOWN);
    }

    // Om skjerm 2 finnes. I et klokkeløp er det ingen kart som viser deg:
    // orientering. Klokkene med de små appene har verken innebygd kart
    // eller o-kartet i fliser.
    (:hel)
    function harKartside() as Lang.Boolean {
        return !Lop.aktiv() && ((WatchUi has :MapView) || visesFliser());
    }

    (:liten)
    function harKartside() as Lang.Boolean {
        return false;
    }

    // Om skjerm 2 er o-kartet i fliser. «Kartbilde» av i menyen slår det av,
    // som bildene rundt postene.
    (:arrangor)
    function visesFliser() as Lang.Boolean {
        return Modell.visKart && harFlisKart(false);
    }

    // Viser skjerm 2, og svarer om den finnes.
    (:hel)
    function visKartside(overgang as WatchUi.SlideType) as Lang.Boolean {
        if (visesFliser()) {
            visFlisKart(false, overgang);
        } else if (WatchUi has :MapTrackView) {
            // Kartet som følger deg, som når du løper, se SporKartView.
            var spor = new SporKartView();
            WatchUi.switchToView(spor, new KartDelegate(spor), overgang);
        } else if (WatchUi has :MapView) {
            var kart = new KartView();
            WatchUi.switchToView(kart, new KartDelegate(kart), overgang);
        } else {
            return false;
        }
        return true;
    }

    (:liten)
    function visKartside(overgang as WatchUi.SlideType) as Lang.Boolean {
        return false;
    }

    function vis(overgang as WatchUi.SlideType) as Void {
        if (side == KART && visKartside(overgang)) {
            return;
        }
        if (side == DATA) {
            WatchUi.switchToView(new DataView(), new DataDelegate(), overgang);
        } else {
            side = HOVED;
            var skjerm = forsteSkjerm();
            WatchUi.switchToView(skjerm[0], skjerm[1], overgang);
        }
    }
}

// Knappene som er like på alle skjermene.
//
// OPP og NED bytter skjerm, langt trykk på OPP er menyen, og BACK spør om du
// vil avslutte. START og NED skiller i tillegg mellom kort og langt trykk:
// langt trykk på START markerer stedet du står (kartfeil o.l.), langt trykk på
// NED blar til neste post. Et kort dirr sier fra når trykket er langt nok, og
// det som skal skje, skjer når du slipper.
class SideDelegate extends WatchUi.BehaviorDelegate {

    var holdtTast as Lang.Number = -1;
    var trykketMs as Lang.Number = 0;

    function initialize() {
        BehaviorDelegate.initialize();
    }

    // Kort trykk på START. Hver skjerm har sitt.
    function kortStart() as Void {
    }

    // Langt trykk på START i et klokkeløp.
    function langStart() as Void {
        pauseIAktiviteten();
    }

    // Om skjermen tar knappene selv akkurat nå (kartet i panoreringsmodus).
    function slippTaster() as Lang.Boolean {
        return false;
    }

    function erDelt(tast as Lang.Number) as Lang.Boolean {
        return tast == WatchUi.KEY_ENTER || tast == WatchUi.KEY_DOWN;
    }

    // START og NED avgjøres når knappen slippes: holdt i minst `Sider.LANGT_MS` er
    // et langt trykk. At `onKeyPressed` svarer `true`, holder den vanlige
    // oppførselen (onSelect / onNextPage) unna, så trykket ikke virker to
    // ganger.
    //
    // Tiden måles når slippet behandles, ikke med en tidtaker: tegner en
    // skjerm tregt (kartet første gang), ligger slippet i kø, og et kort trykk
    // kunne blitt et langt.
    function onKeyPressed(evt as WatchUi.KeyEvent) as Lang.Boolean {
        var tast = evt.getKey();
        if (slippTaster() || !erDelt(tast)) {
            return false;
        }
        holdtTast = tast;
        trykketMs = System.getTimer();
        Sider.holder = true;
        Sider.holdtFra = trykketMs;
        Sider.holdDirret = false;
        return true;
    }

    function onKeyReleased(evt as WatchUi.KeyEvent) as Lang.Boolean {
        var tast = evt.getKey();
        if (slippTaster() || !erDelt(tast) || tast != holdtTast) {
            return false;
        }
        holdtTast = -1;
        Sider.holder = false;
        var langt = System.getTimer() - trykketMs >= Sider.LANGT_MS;
        if (tast == WatchUi.KEY_ENTER) {
            if (langt && Lop.aktiv()) {
                langStart();
            } else if (langt && Modell.nokkel != null) {
                visMarkering();
            } else {
                kortStart();
            }
        } else if (langt && !Lop.aktiv()) {
            blaTilNeste();
        } else {
            onNextPage();
        }
        return true;
    }

    // Trykk på berøringsskjerm (Venu, Vivoactive, AMOLED-klokker): som kort
    // trykk på START. Fysisk START-knapp fanges av `onKeyPressed` over, så
    // handlingen kjøres aldri to ganger.
    function onSelect() as Lang.Boolean {
        if (slippTaster()) {
            return false;
        }
        kortStart();
        return true;
    }

    function onNextPage() as Lang.Boolean {
        Sider.bytt(1);
        return true;
    }

    function onPreviousPage() as Lang.Boolean {
        Sider.bytt(-1);
        return true;
    }

    function onBack() as Lang.Boolean {
        // BACK er LAP i et klokkeløp: løpeskjermen kommer fram, klar til å
        // bekrefte start (før start) eller stemple posten for hånd (underveis).
        if (lapILop()) {
            return true;
        }
        // Bekreft avslutning når vi er koblet eller tar opp, så et tilfeldig
        // hanske-trykk på BACK i skogen ikke lukker appen og slår av GPS-en.
        if (Modell.nokkel != null || Opptak.erIGang() || Lop.aktiv()) {
            visAvslutt();
            return true;
        }
        return false;
    }

    function onMenu() as Lang.Boolean {
        if (Lop.aktiv()) {
            visLopMeny();
            return true;
        }
        if (Modell.nokkel == null) {
            visKoblingsmeny();
            return true;
        }
        visHovedmeny();
        return true;
    }
}

// Langt trykk på START i et klokkeløp: aktiviteten på pause, eller i gang
// igjen. Tidtakingen i løypa går uansett — i orientering stopper ikke tida.
function pauseIAktiviteten() as Void {
    // Startes den nå, sier opptaket selv fra.
    if (Opptak.erIGang()) {
        Opptak.veksle();
        Modell.visBeskjed(Opptak.erPause() ? "Aktiviteten er pauset" : "Aktiviteten går");
        Opptak.dirrSkift();
    } else {
        Opptak.start();
    }
    WatchUi.requestUpdate();
}

// Spørsmålet når du avslutter. Med opptak i gang er det her aktiviteten
// lagres eller forkastes; «Nei» står først og er valgt, så et feiltrykk på
// START ikke gjør noe.
function visAvslutt() as Void {
    if (!Opptak.erIGang()) {
        visJaNei("Lukke appen?", "Lukk appen", "Slår av GPS-en", :avslutt);
        return;
    }
    var meny = Skjerm.meny("Lukke appen?");
    meny.addItem(new WatchUi.MenuItem("Nei", "Fortsett", :nei, {}));
    leggTilLukk(meny);
    WatchUi.pushView(meny, new JaNeiDelegate(), WatchUi.SLIDE_UP);
}

// Radene som lukker appen, like i spørsmålet over og i pausemenyen i et løp:
// de sier at appen lukkes, og midt i løpet hva det koster.
function leggTilLukk(meny as WatchUi.Menu2) as Void {
    meny.addItem(new WatchUi.MenuItem("Lagre og lukk appen",
        Lop.iGang() ? "Stemplingen stopper" : "Aktiviteten til Connect", :lagre, {}));
    meny.addItem(new WatchUi.MenuItem("Forkast og lukk appen", "Sletter aktiviteten", :forkast, {}));
}

// Langt trykk på NED: neste post, på hovedskjermen.
(:arrangor)
function blaTilNeste() as Void {
    Modell.slippKvittering();
    Modell.bla(1);
    if (Sider.side != Sider.HOVED) {
        Sider.side = Sider.HOVED;
        Sider.vis(WatchUi.SLIDE_IMMEDIATE);
    }
    WatchUi.requestUpdate();
}

// Hva du vil markere der du står. Blir en kommentar i løypeleggingen. Er et
// strekk i gang, er det å avslutte det som kommer først.
(:arrangor)
function visMarkering() as Void {
    var meny = Skjerm.meny("Marker her");
    if (Modell.strekkKat != null) {
        meny.addItem(new WatchUi.MenuItem("Avslutt strekk", "Her slutter det", :slutt, {}));
        meny.addItem(new WatchUi.MenuItem("Avbryt strekk", "Ingen markering", :avbryt, {}));
    } else {
        meny.addItem(new WatchUi.MenuItem("Strekk herfra", "Sti, kartfeil langs", :strekk, {}));
    }
    leggTilKategorier(meny);
    WatchUi.pushView(meny, new MarkeringDelegate(false), WatchUi.SLIDE_UP);
}

(:arrangor)
function leggTilKategorier(meny as WatchUi.Menu2) as Void {
    meny.addItem(new WatchUi.MenuItem("Kartfeil", null, "kart", {}));
    meny.addItem(new WatchUi.MenuItem("Sti/vei", "Stemmer ikke", "sti", {}));
    meny.addItem(new WatchUi.MenuItem("Vegetasjon", "Stemmer ikke", "veg", {}));
    meny.addItem(new WatchUi.MenuItem("Fare", null, "fare", {}));
    meny.addItem(new WatchUi.MenuItem("Annet", "Bare et merke", "annet", {}));
}

// `strekk`: menyen velger kategorien til et strekk som starter her, ikke et
// punkt.
(:arrangor)
class MarkeringDelegate extends WatchUi.Menu2InputDelegate {

    var strekk as Lang.Boolean;

    function initialize(forStrekk as Lang.Boolean) {
        Menu2InputDelegate.initialize();
        strekk = forStrekk;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :strekk) {
            var meny = Skjerm.meny("Strekk av");
            leggTilKategorier(meny);
            WatchUi.pushView(meny, new MarkeringDelegate(true), WatchUi.SLIDE_UP);
            return;
        }
        if (id == :avbryt) {
            Modell.avbrytStrekk();
            Modell.visBeskjed("Strekket er avbrutt");
            WatchUi.requestUpdate();
            return;
        }
        if (id == :slutt) {
            var meter = Modell.strekkLengde().toNumber();
            if (Modell.avsluttStrekk()) {
                Modell.visBeskjed("Strekk markert, " + meter.toString() + " m");
                Modell.dirrBekreft();
                (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
            } else {
                Modell.visBeskjed("For kort. Gå litt til");
            }
            WatchUi.requestUpdate();
            return;
        }
        if (!(id instanceof Lang.String)) {
            return;
        }
        if (strekk) {
            if (Modell.startStrekk(id)) {
                Modell.visBeskjed("Strekk startet: " + item.getLabel());
                Modell.dirrBekreft();
            } else {
                Modell.visBeskjed("Ingen GPS. Ikke startet");
            }
        } else if (Modell.merkHer(id)) {
            Modell.visBeskjed("Markert: " + item.getLabel());
            Modell.dirrBekreft();
            (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
        } else {
            Modell.visBeskjed("Ingen GPS. Ikke markert");
        }
        WatchUi.requestUpdate();
    }
}
