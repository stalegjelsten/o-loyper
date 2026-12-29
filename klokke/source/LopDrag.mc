using Toybox.Application;
using Toybox.Lang;
using Toybox.Time;

// Dragene i en intervalløype.
//
// En start- og stopp-post er slutten på et drag, pausen, og starten på det
// neste. Draget slutter når posten stemples, som en vanlig post, eller da
// løperen stoppet, når hen blir stående og vente like utenfor ringen. Så går
// pausen til hen løper fra stedet: å stå utenfor ringen, eller at GPS-en
// driver ut av den, er ikke nok. Tida på det neste draget regnes fra da hen
// sist sto stille, eller passerte posten etterpå (`gikk`), også når klokka
// først er sikker noen sekunder senere. Kommer løperen tilbake i ringen, eller
// blir stående like ved, før neste post er stemplet, går pausen videre. Det
// samme gjelder starten på det første draget. LAP og så START starter draget
// med en gang, og låser det.
//
// Serveren gjør det samme med hele sporet når det er sendt, og går da foran
// det klokka fant underveis (src/lib/dragpause.ts), unntatt for et drag som er
// startet for hånd.
//
// `Lop.tider` er sekunder fra start med pausene i, og avgangene sendes ved
// siden av (`a` i `Lop.melding`): serveren regner dragene av dem (se `drag` og
// `avgang` i src/lib/klokkelop.ts). Klokka viser dragene uten pausene.
(:loper)
module Drag {

    // Plassene i `Lop.poster` der et drag slutter og det neste begynner,
    // eller `null` i en vanlig løype.
    var plasser as Lang.Array<Lang.Number> or Null = null;
    // Når løperen gikk ut på et nytt drag: [plass, sekunder fra start], og 1 til
    // slutt når det ble startet for hånd.
    var avgang as Lang.Array<Lang.Array<Lang.Number>> = [] as Lang.Array<Lang.Array<Lang.Number>>;
    // Posten pausen er ved, og var ved til neste post er stemplet; ellers -1.
    var ved as Lang.Number = -1;
    var pause as Lang.Boolean = false;
    // Stedet løperen må løpe ut fra: posten, eller der hen sto da den ble
    // stemplet for hånd et stykke unna.
    var sted as Lang.Array or Null = null;
    // Draget er startet for hånd: da begynner ikke pausen igjen i ringen.
    var laast as Lang.Boolean = false;

    // Løperen kom til posten der draget slutter, med poster igjen: har hen
    // vært et stykke unna den i dette draget, og blir stående så lenge, er
    // draget over. Ellers ventet klokka på posten GPS-en bommet på resten av
    // økta. En som bare løper forbi, er ute av ringen før det.
    const STAA_S = 20;
    var forlatt as Lang.Boolean = false;
    var stoVed as Lang.Number = 0;
    // Så langt (meter) utenfor ringen er løperen framme når hen blir stående.
    // Som SLINGRING_M i src/lib/stempling.ts.
    const UTENFOR_M = 15;

    // Om løperen står: hen har vært høyst STILLE_M fra `her` i STILLE_S
    // sekunder. `her` flyttes når hen er lenger unna, og `stoFra` er når hen
    // stoppet, også om GPS-en har drevet litt imens. Tidene er sekunder siden 1970.
    const STILLE_M = 8;
    const STILLE_S = 10;
    const SAMME_STED_M = 15;
    var her as Lang.Array or Null = null;
    var herFra as Lang.Number = 0;
    var herSist as Lang.Number = 0;
    var stoFra as Lang.Number = 0;
    // Farten (m/s) som er løping, og hvor mange posisjoner på rad den må holde
    // (`fort`), så en som går rolig ut av ringen, ikke starter draget. Tida
    // regnes uansett fra da løperen gikk.
    const LOPER_MS = 1.5;
    const LOPER_N = 3;
    var fort as Lang.Number = 0;

    // Sist løperen sto stille ved posten draget går fra, og sist hen var
    // nærmest den: et nytt nærmeste må komme minst FRAMME_M nærmere enn hen har
    // vært siden det forrige. 0 før det er sett.
    const FRAMME_M = 5;
    var stille as Lang.Number = 0;
    var naermestT as Lang.Number = 0;
    var naermest as Lang.Double = 0.0d;
    var lengst as Lang.Double = 0.0d;

    function aktiv() as Lang.Boolean {
        return plasser != null;
    }

    // --- Lagring, med løpet (Lop.mc) ------------------------------------------

    function last(d as Lang.Dictionary) as Void {
        var dr = d["dr"];
        if (!(dr instanceof Lang.Array) || dr.size() == 0) {
            return;
        }
        plasser = dr as Lang.Array<Lang.Number>;
        var av = d["av"];
        if (av instanceof Lang.Array) {
            avgang = av as Lang.Array<Lang.Array<Lang.Number>>;
        }
        var dv = d["dv"];
        ved = (dv instanceof Lang.Number) ? dv : -1;
        var ds = d["ds"];
        sted = (ds instanceof Lang.Array) ? ds : null;
        pause = sann(d["dp"] as Lang.Object or Null);
        if (ved < 0 || sted == null) {
            pause = false;
        }
        laast = sann(d["dl"] as Lang.Object or Null);
        forlatt = sann(d["df"] as Lang.Object or Null);
    }

    function sann(v as Lang.Object or Null) as Lang.Boolean {
        return v instanceof Lang.Boolean ? v : false;
    }

    function lagre(d as Lang.Dictionary<Application.Storage.KeyType, Application.Storage.ValueType>) as Void {
        if (plasser == null) {
            return;
        }
        d.put("dr", plasser as Application.Storage.ValueType);
        d.put("av", avgang as Application.Storage.ValueType);
        d.put("dv", ved);
        if (sted != null) {
            d.put("ds", sted as Application.Storage.ValueType);
        }
        d.put("dp", pause);
        d.put("dl", laast);
        d.put("df", forlatt);
    }

    function glem() as Void {
        plasser = null;
        nullstill();
    }

    // Et nytt løp i den samme løypa.
    function nullstill() as Void {
        avgang = [] as Lang.Array<Lang.Array<Lang.Number>>;
        ved = -1;
        pause = false;
        sted = null;
        laast = false;
        forlatt = false;
        stoVed = 0;
        her = null;
        fort = 0;
        glemSted();
    }

    function glemSted() as Void {
        stille = 0;
        naermestT = 0;
        naermest = 0.0d;
        lengst = 0.0d;
    }

    // Dragene fra serveren (`d` i svaret), for en løype med `antall` poster.
    function settLoype(d as Lang.Object or Null, antall as Lang.Number) as Void {
        glem();
        if (!(d instanceof Lang.Array)) {
            return;
        }
        var ut = [] as Lang.Array<Lang.Number>;
        for (var i = 0; i < d.size(); i++) {
            var p = d[i];
            // Aldri den siste: der er løpet over.
            if (p instanceof Lang.Number && p >= 0 && p < antall - 1) {
                ut.add(p);
            }
        }
        if (ut.size() > 0) {
            plasser = ut;
        }
    }

    // --- Om løperen står eller løper --------------------------------------------

    // Kalles for hver posisjon, før resten av løpet sjekkes.
    function folg() as Void {
        if (plasser == null) {
            return;
        }
        var naa = Time.now().value();
        var h = her;
        var d = h == null ? null : Lop.avstand(h);
        if (d == null || d > STILLE_M) {
            if (d == null || d > SAMME_STED_M || !staar()) {
                stoFra = naa;
            }
            her = [ "", Modell.lat, Modell.lon, "p" ] as Lang.Array;
            herFra = naa;
        }
        herSist = naa;
        var fart = Modell.fart;
        fort = fart == null ? LOPER_N : (fart >= LOPER_MS ? fort + 1 : 0);
        // Posten draget går fra: den pausen er ved, eller starten før første post.
        var s = ved >= 0 ? sted : (Lop.harStempletPost() ? null : Lop.startPost);
        var ds = s == null ? null : Lop.avstand(s);
        if (ds == null) {
            return;
        }
        if (ds <= Lop.radius ? staar() : venter(ds)) {
            stille = naa;
        }
        if (ds <= Lop.radius && (naermestT == 0 || ds < naermest || ds <= lengst - FRAMME_M)) {
            naermestT = naa;
            naermest = ds;
            lengst = ds;
        }
        if (ds > lengst) {
            lengst = ds;
        }
    }

    function staar() as Lang.Boolean {
        return her != null && herSist - herFra >= STILLE_S;
    }

    // Om løperen har stått så lenge, `d` meter fra posten, at hen venter der.
    function venter(d as Lang.Double) as Lang.Boolean {
        return plasser != null && staar() && herSist - stoFra >= STAA_S && d <= Lop.unna();
    }

    // Om løperen, `d` meter fra posten og utenfor ringen, har løpt derfra.
    function loper(d as Lang.Double) as Lang.Boolean {
        if (plasser == null || d > Lop.unna()) {
            return true;
        }
        return !staar() && fort >= LOPER_N;
    }

    // Når løperen gikk fra posten: sist hen sto stille der, eller passerte den
    // etterpå. `ellers` når ingen av delene er sett.
    function gikk(ellers as Lang.Number) as Lang.Number {
        var t = stille > naermestT ? stille : naermestT;
        return t > 0 ? t : ellers;
    }

    // --- Underveis ------------------------------------------------------------

    // Posten `i` er stemplet. `true` når draget sluttet der, og pausen går.
    function stemplet(i as Lang.Number, manuell as Lang.Boolean) as Lang.Boolean {
        var pl = plasser;
        if (pl == null) {
            return false;
        }
        ved = -1;
        pause = false;
        glemSted();
        if (Lop.friRekke() || pl.indexOf(i) < 0) {
            return false;
        }
        ved = i;
        pause = true;
        sted = (Lop.poster as Lang.Array<Lang.Array>)[i];
        // Stemplet for hånd kan løperen være utenfor ringen: se `sjekk`.
        if (!manuell) {
            var d = Lop.avstand(sted as Lang.Array);
            naermestT = Time.now().value();
            naermest = d == null ? 0.0d : d;
            lengst = naermest;
        }
        laast = false;
        return true;
    }

    // Kalles for hver posisjon i løpet, før postene sjekkes. `true` når et
    // nytt drag begynte.
    function sjekk() as Lang.Boolean {
        var s = sted;
        if (ved < 0 || s == null) {
            return false;
        }
        var d = Lop.avstand(s);
        if (d == null) {
            return false;
        }
        if (d <= Lop.radius || venter(d)) {
            if (!pause && !laast) {
                // Tilbake i ringen, eller stående like ved, før neste post:
                // pausen går videre, også i runden som begynte.
                pause = true;
                Opptak.merkRunde();
                Lop.dirrKlar();
                Lop.lagre();
            }
            return false;
        }
        if (!pause) {
            return false;
        }
        var naa = Time.now().value();
        if (gikk(0) == 0) {
            // Stemplet for hånd et stykke unna (eller appen ble åpnet igjen):
            // pausen varer til løperen løper herfra.
            sted = [ "", Modell.lat, Modell.lon, "p" ] as Lang.Array;
            naermestT = naa;
            Lop.lagre();
            return false;
        }
        if (!loper(d) && !vedNeste()) {
            return false;
        }
        begynn(gikk(naa), false);
        return true;
    }

    // Om løperen er framme ved neste post, uten å ha løpt fort dit.
    function vedNeste() as Lang.Boolean {
        var p = Lop.nestePost();
        var d = p == null ? null : Lop.avstand(p);
        return d != null && d <= Lop.radius && !staar();
    }

    // LAP og START i pausen: draget starter nå.
    function startNaa() as Void {
        begynn(Time.now().value(), true);
    }

    // Det neste draget begynte da (sekunder siden 1970).
    function begynn(t as Lang.Number, manuell as Lang.Boolean) as Void {
        if (!pause || ved < 0) {
            return;
        }
        pause = false;
        laast = manuell;
        forlatt = false;
        stoVed = 0;
        var kom = Lop.tider[ved];
        var sek = t - Lop.start;
        if (sek < kom) {
            sek = kom;
        }
        var ny = [ ved, sek ] as Lang.Array<Lang.Number>;
        if (manuell) {
            ny.add(1);
        }
        var n = avgang.size();
        if (n > 0 && avgang[n - 1][0] == ved) {
            avgang[n - 1] = ny;
        } else {
            avgang.add(ny);
        }
        Lop.klarTil = 0;
        // Satte løperen aktiviteten på pause imens, går den igjen. Pausen blir
        // en egen runde i Garmin Connect.
        Opptak.startMedRunde();
        Lop.dirrStart();
        Modell.visBeskjed("Drag " + nr());
        Lop.endret();
    }

    // Er løperen ved posten draget slutter ved, med poster igjen i det, eller
    // stående like utenfor ringen? 0 nei, 1 i nærheten, men ikke lenge nok, 2
    // posten er stemplet, fra da løperen kom.
    function sjekkSlutt() as Lang.Number {
        var i = nesteSlutt();
        if (i < 0) {
            return 0;
        }
        var d = Lop.avstand((Lop.poster as Lang.Array<Lang.Array>)[i]);
        if (d == null) {
            return 0;
        }
        if (d > Lop.unna()) {
            stoVed = 0;
            if (!forlatt) {
                forlatt = true;
                Lop.lagre();
            }
            return 0;
        }
        if (d > Lop.radius) {
            stoVed = 0;
            // Målet kan være like ved: det er ikke over før det siste draget.
            if (!forlatt || d > Lop.radius + UTENFOR_M || !venter(d)) {
                return 1;
            }
            stoVed = stoFra;
        }
        if (!forlatt) {
            return 1;
        }
        var naa = Time.now().value();
        if (stoVed == 0) {
            stoVed = naa;
        }
        if (naa - stoVed < STAA_S) {
            return 1;
        }
        Lop.neste = i;
        Lop.stempleVed(stoVed, false);
        return 2;
    }

    // Posten draget løperen er på, slutter ved, eller -1 i det siste.
    function nesteSlutt() as Lang.Number {
        var pl = plasser;
        for (var k = 0; pl != null && k < pl.size(); k++) {
            if (pl[k] >= Lop.neste) {
                return pl[k];
            }
        }
        return -1;
    }

    // --- Tidene ---------------------------------------------------------------

    // Draget løperen er på, fra 1, eller det neste mens pausen går.
    function nr() as Lang.Number {
        var pl = plasser;
        var n = 1;
        for (var k = 0; pl != null && k < pl.size(); k++) {
            if (pl[k] < Lop.neste) {
                n++;
            }
        }
        return n;
    }

    function antall() as Lang.Number {
        return plasser == null ? 1 : (plasser as Lang.Array).size() + 1;
    }

    // Da draget som slutter ved `plass` begynte, i sekunder fra start.
    function fra(plass as Lang.Number) as Lang.Number {
        var t = 0;
        for (var k = 0; k < avgang.size(); k++) {
            if (avgang[k][0] < plass) {
                t = avgang[k][1];
            }
        }
        return t;
    }

    // Tida på skjermen: på draget, eller hvor lenge pausen har vart.
    function tidNaa() as Lang.Number {
        var t = Lop.tid();
        if (pause) {
            return t - Lop.tider[ved];
        }
        return t - fra(Lop.tider.size());
    }

    // Tida på draget som sluttet der pausen er.
    function sisteTid() as Lang.Number {
        return ved < 0 ? 0 : Lop.tider[ved] - fra(ved);
    }

    // Pausene før posten `i`, lagt sammen.
    function pauserFor(i as Lang.Number) as Lang.Number {
        var sum = 0;
        for (var k = 0; k < avgang.size(); k++) {
            var p = avgang[k][0];
            if (p < i && Lop.tider[p] >= 0) {
                sum += avgang[k][1] - Lop.tider[p];
            }
        }
        return sum;
    }

    // Tidene uten pausene, til strekktidene etter løpet.
    function utenPauser() as Lang.Array<Lang.Number> {
        var t = Lop.tider;
        var ut = new Lang.Array<Lang.Number>[t.size()];
        for (var i = 0; i < t.size(); i++) {
            ut[i] = t[i] < 0 ? -1 : t[i] - pauserFor(i);
        }
        return ut;
    }

    // Tida på hvert drag, -1 når en av endene mangler.
    function dragtider() as Lang.Array<Lang.Number> {
        var ut = [] as Lang.Array<Lang.Number>;
        var pl = plasser;
        if (pl == null) {
            return ut;
        }
        var start = 0;
        for (var k = 0; k <= pl.size(); k++) {
            var til = k < pl.size() ? pl[k] : Lop.tider.size() - 1;
            var t = Lop.tider[til];
            ut.add(start >= 0 && t >= start ? t - start : -1);
            start = -1;
            for (var j = 0; j < avgang.size(); j++) {
                if (avgang[j][0] == til) {
                    start = avgang[j][1];
                }
            }
        }
        return ut;
    }
}
