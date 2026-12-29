using Toybox.Lang;
using Toybox.Position;
using Toybox.WatchUi;

// Erstatningene i de to små appene.
//
// Klokkene med 128 kB har ikke plass til hele appen, og får to i stedet:
// «O-løyper arrangør» med postutsettingen (arrangor.jungle, uten alt merket
// `loper`) og «O-løyper løper» med klokkeløpene (loper.jungle, uten alt merket
// `arrangor`). Det som er felles, spør her etter det som mangler, og får svar
// som om det ikke var noe løp, eller ingen poster. I hele appen er ingenting
// av dette med (`ikkeLoper`, `ikkeArrangor` og `liten` holdes utenfor i
// monkey.jungle), og det merket `hel` er bare med der: skjermene med klokkens
// innebygde kart, som ingen av klokkene med 128 kB har.

// --- Uten klokkeløp (O-løyper arrangør) ----------------------------------------

(:ikkeLoper)
module Lop {
    function aktiv() as Lang.Boolean {
        return false;
    }

    function iGang() as Lang.Boolean {
        return false;
    }

    function startet() as Lang.Boolean {
        return false;
    }

    function usendt() as Lang.Boolean {
        return false;
    }

    function sjekk() as Lang.Boolean {
        return false;
    }
}

(:ikkeLoper)
module Lopsspor {
    function venter() as Lang.Number {
        return 0;
    }

    function vedPosisjon(info as Position.Info) as Void {
    }

    function vedStopp() as Void {
    }
}

(:ikkeLoper)
function lastLop() as Void {
}

(:ikkeLoper)
function forsteSkjerm() as [ WatchUi.Views, WatchUi.InputDelegates ] {
    return [ new HovedView(), new HovedDelegate() ];
}

(:ikkeLoper)
function lapILop() as Lang.Boolean {
    return false;
}

(:ikkeLoper)
function startILop() as Lang.Boolean {
    return false;
}

(:ikkeLoper)
function lopsknapper() as Lang.Array<Lang.Array<Lang.String> > {
    return [] as Lang.Array<Lang.Array<Lang.String> >;
}

(:ikkeLoper)
function glemFerdigLop() as Void {
}

(:ikkeLoper)
function leggTilNavn(meny as WatchUi.Menu2) as Void {
}

(:ikkeLoper)
function aapneNavnevelger(overgang as WatchUi.SlideType) as Void {
}

(:ikkeLoper)
function visLopMeny() as Void {
}

(:ikkeLoper)
function harForrigeLop() as Lang.Boolean {
    return false;
}

(:ikkeLoper)
function kobleForrigeLop() as Void {
}

(:ikkeLoper)
function visForrigeLopValg(overgang as WatchUi.SlideType) as Void {
}

(:ikkeLoper)
function leggTilForrigeLop(meny as WatchUi.Menu2) as Void {
}

(:ikkeLoper)
function leggTilLop(meny as WatchUi.Menu2) as Void {
}

(:ikkeLoper)
function visLopskode() as Void {
}

// --- Uten postutsetting (O-løyper løper) ---------------------------------------
// Det Modell mangler der, står nederst i Modell.mc.

(:ikkeArrangor)
function visHovedmeny() as Void {
}

(:ikkeArrangor)
function visMarkering() as Void {
}

(:ikkeArrangor)
function blaTilNeste() as Void {
}

(:ikkeArrangor)
function angreKvittering() as Lang.Boolean {
    return false;
}

(:ikkeArrangor)
function postknapper() as Lang.Array<Lang.Array<Lang.String> > {
    return [] as Lang.Array<Lang.Array<Lang.String> >;
}

// --- I begge de små appene ------------------------------------------------------

// Kartet i et klokkeløp er klokkens innebygde kart, som disse klokkene ikke har.
(:liten :loper)
function visLopKart() as Void {
}
