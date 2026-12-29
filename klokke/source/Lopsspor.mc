using Toybox.Activity;
using Toybox.Application;
using Toybox.Lang;
using Toybox.Math;
using Toybox.Position;
using Toybox.Sensor;
using Toybox.System;
using Toybox.Time;

// Sporet fra et klokkeløp, tatt opp på klokka alene.
//
// De fleste løper uten telefon. Klokka tar derfor vare på hvert punkt i løpet
// selv, og sender sporet når den har forbindelse igjen — underveis om
// telefonen er med, ellers etterpå. Serveren fletter bitene inn i sporet til
// resultatet, og appen spiller det av. Se docs/avspilling-av-spor.md.
//
// Sporet går i biter på fem minutter. En bit er første punkt som tall og
// resten som forskjellen fra punktet før, i tegn (`kod`), om lag fem tegn per
// punkt. Hver bit står for seg i Storage («ls0», «ls1», …) med nøkkelen til
// løpet og forsøket, så den kan sendes selv om løpet er glemt eller et nytt
// har begynt. Biten som fylles, skrives hvert minutt, så et krasj eller et
// tomt batteri mister høyst det siste minuttet.
//
// Storage har et tak som varierer fra klokke til klokke. I simulatoren tar
// fēnix 5 og Forerunner 245 (128 kB til appen) 64 biter på 1,8 kB, om lag
// 118 kB, og de nyere over 100 (`lopssporTaketHolder` i LopssporTest.mc).
// Blir det mange biter som venter, tas det færre punkter (hvert andre, så
// hvert femte sekund), og kaster setValue, går klokka ned til det glisneste
// med en gang. Over `maksBiter` tas ingenting mer opp: et spor med et hull er
// bedre enn en klokke som stopper. Med telefonen med sendes bitene underveis,
// og ingenting av dette slår inn.
//
// Med ett punkt i sekundet er en bit om lag 1,5 kB, med hvert andre 0,75 og
// med hvert femte 0,3. Det gir rundt fem timer på en klokke med lite minne
// (om lag 47 kB) og over åtte på de andre (om lag 84 kB).
//
// Pulsen er en helseopplysning, og er bare med når løperen har sagt ja til det
// (`sendPuls`, spurt om én gang når løypa velges, og «Puls i sporet» i
// løpemenyen). Den tas hvert femte sekund og står for seg i biten, kodet som
// punktene: sekunder og slag fra målingen før. Det er rundt 0,13 kB per bit.
(:loper)
module Lopsspor {

    // Lengden på en bit, i sekunder (offline).
    const BIT_S = 300;
    // Når telefonen er tilkoblet og køen er tom, lukkes biten oftere så
    // tilskuere kan følge løpet i sanntid.
    const LIVE_BIT_S = 15;
    // Biten som fylles, skrives så ofte.
    const SKRIV_S = 60;
    // Så ofte tas pulsen, i sekunder. Den endrer seg sakte.
    const PULS_S = 5;
    // Flere biter som venter enn dette, og klokka tar færre punkter. Satt i
    // `last` etter minnet klokka gir appen, se Kartbilder.LITE_MINNE.
    var glisneBiter as Lang.Number = 36;
    var glisnestBiter as Lang.Number = 60;
    var maksBiter as Lang.Number = 100;

    const TEGN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    var tegn as Lang.Array<Lang.Char> or Null = null;

    // Den første biten som ikke er sendt, og den neste som skal lages.
    var forste as Lang.Number = 0;
    var neste as Lang.Number = 0;

    // Biten som fylles: første punkt (sekunder, grader ×1e6) og resten som tekst.
    var apen as Lang.Boolean = false;
    var t0 as Lang.Number = 0;
    var a0 as Lang.Number = 0;
    var o0 as Lang.Number = 0;
    var data as Lang.String = "";
    // Pulsen i biten, og målingen før (den første regnes fra t0 og null slag).
    var puls as Lang.String = "";
    var pulsT as Lang.Number = 0;
    var pulsSlag as Lang.Number = 0;
    // Om løperen vil ha pulsen med i sporet. `null` er ikke spurt ennå, og da
    // sendes den ikke. Bakgrunn.mc leser det samme fra Storage («lspuls»).
    var sendPuls as Lang.Boolean or Null = null;
    var sisteT as Lang.Number = 0;
    var sisteA as Lang.Number = 0;
    var sisteO as Lang.Number = 0;
    var skrevet as Lang.Number = 0;
    // Løpet biten hører til.
    var nokkel as Lang.String = "";
    var forsok as Lang.Number = 0;
    // Sekunder mellom punktene: 1 til Storage fylles.
    var intervall as Lang.Number = 1;
    var full as Lang.Boolean = false;

    function last() as Void {
        if (System.getSystemStats().totalMemory < 262144) {
            glisneBiter = 20;
            glisnestBiter = 32;
            maksBiter = 60;
        }
        var f = Application.Storage.getValue("lsf");
        var n = Application.Storage.getValue("lsn");
        forste = (f instanceof Lang.Number) ? f : 0;
        neste = (n instanceof Lang.Number) ? n : 0;
        var p = Application.Storage.getValue("lspuls");
        sendPuls = (p instanceof Lang.Boolean) ? p : null;
        // En bit som ble skrevet mens den ble fylt, og appen lukket: den er
        // ferdig nå, og sendes som de andre.
        while (Application.Storage.getValue("ls" + neste.toString()) != null) {
            neste++;
        }
        lagreTellere();
    }

    function lagreTellere() as Void {
        try {
            Application.Storage.setValue("lsf", forste);
            Application.Storage.setValue("lsn", neste);
        } catch (e) {
        }
    }

    // Løperen har svart på om pulsen skal være med. Det huskes på klokka. Etter
    // et nei sendes den heller ikke for biter som alt venter (`melding`).
    function settPuls(ja as Lang.Boolean) as Void {
        sendPuls = ja;
        try {
            Application.Storage.setValue("lspuls", ja);
        } catch (e) {
        }
        if (ja) {
            slaaPaaPuls();
        } else {
            nyPuls();
        }
    }

    // Slår på pulsmåleren, også et belte. Klokka har den gjerne på når
    // aktiviteten går, men løpet kan gå uten opptak. De nyere (Connect IQ 3.2)
    // kan slå på den ene uten å røre de andre sensorene.
    function slaaPaaPuls() as Void {
        if (sendPuls != true) {
            return;
        }
        try {
            if (Sensor has :enableSensorType) {
                Sensor.enableSensorType(Sensor.SENSOR_HEARTRATE);
            } else {
                Sensor.setEnabledSensors([ Sensor.SENSOR_HEARTRATE ] as Lang.Array<Sensor.SensorType>);
            }
        } catch (e) {
        }
    }

    // Pulsen nå, eller `null` når klokka ikke måler den.
    function pulsNaa() as Lang.Number or Null {
        var info = Activity.getActivityInfo();
        if (info != null && info.currentHeartRate != null) {
            return info.currentHeartRate;
        }
        return Sensor.getInfo().heartRate;
    }

    // Ingen puls i biten ennå.
    function nyPuls() as Void {
        puls = "";
        pulsT = t0;
        pulsSlag = 0;
    }

    // Legger en måling til biten. Utenfor 30–240 er det målingen som er feil,
    // som `gyldigPuls` i src/lib/sporfil.ts.
    function leggPuls(t as Lang.Number, slag as Lang.Number or Null) as Void {
        if (sendPuls != true || slag == null || slag < 30 || slag > 240) {
            return;
        }
        if (puls.length() > 0 && t - pulsT < PULS_S) {
            return;
        }
        puls = puls + kod(t - pulsT) + kod(slag - pulsSlag);
        pulsT = t;
        pulsSlag = slag;
    }

    // Biter som er ferdige og venter på å bli sendt.
    function venter() as Lang.Number {
        return neste - forste;
    }

    // Kalles for hver posisjon mens et klokkeløp er aktivt.
    function vedPosisjon(info as Position.Info) as Void {
        // Et privat spor tas ikke opp, så ingenting kan sendes.
        if (!Lop.iGang() || Lop.privat) {
            // Løpet er over (i mål, eller gitt opp): biten som fylles, er ferdig.
            if (apen) {
                lukk();
            }
            return;
        }
        var pos = info.position;
        if (pos == null || info.accuracy < Position.QUALITY_POOR || full) {
            return;
        }
        var naar = info.when;
        var t = naar != null ? naar.value() : Time.now().value();
        if (apen && t - sisteT < intervall) {
            return;
        }
        var grader = pos.toDegrees();
        var a = Math.round(grader[0].toDouble() * 1000000.0).toNumber();
        var o = Math.round(grader[1].toDouble() * 1000000.0).toNumber();
        var k = Lop.nokkel;
        if (apen && (t - t0 >= BIT_S || !nokkel.equals(k) || forsok != Lop.forsok)) {
            lukk();
        }
        if (!apen) {
            if (k == null || venter() >= maksBiter) {
                full = venter() >= maksBiter;
                return;
            }
            apen = true;
            nokkel = k as Lang.String;
            forsok = Lop.forsok;
            t0 = t;
            a0 = a;
            o0 = o;
            data = "";
            nyPuls();
            skrevet = t;
        } else {
            data = data + kod(t - sisteT) + kod(a - sisteA) + kod(o - sisteO);
        }
        sisteT = t;
        sisteA = a;
        sisteO = o;
        if (sendPuls == true) {
            leggPuls(t, pulsNaa());
        }
        if (t - skrevet >= SKRIV_S) {
            skriv();
        }
    }

    // Et tall i zigzag, som tegn: fem biter i hvert, og de 32 siste tegnene
    // sier at det kommer flere. Se `lesKlokkebit` i src/lib/lopsspor.ts.
    function kod(v as Lang.Number) as Lang.String {
        if (tegn == null) {
            tegn = TEGN.toCharArray();
        }
        var t = tegn as Lang.Array<Lang.Char>;
        var z = v >= 0 ? v * 2 : -v * 2 - 1;
        var s = "";
        while (z >= 32) {
            s = s + t[32 + z % 32];
            z = z / 32;
        }
        return s + t[z];
    }

    // Skriver biten som fylles, så den overlever at appen lukkes.
    function skriv() as Void {
        if (!apen) {
            return;
        }
        skrevet = sisteT;
        var bit = [ nokkel, forsok, t0, a0, o0, data, puls ] as Lang.Array<Application.Storage.ValueType>;
        try {
            try {
                Application.Storage.setValue("ls" + neste.toString(), bit);
            } catch (e) {
                // Sporet går foran kartet (Kartlager.mc): kast litt av det,
                // og prøv en gang til.
                slippKart();
                Application.Storage.setValue("ls" + neste.toString(), bit);
            }
        } catch (e) {
            // Storage er full: det som står, sendes, og resten tas glisnere.
            intervall = 5;
        }
    }

    // Biten er ferdig: den skrives og venter på å bli sendt.
    function lukk() as Void {
        if (!apen) {
            return;
        }
        skriv();
        apen = false;
        data = "";
        puls = "";
        neste++;
        lagreTellere();
        var v = venter();
        intervall = v >= glisnestBiter ? 5 : (v >= glisneBiter ? 2 : intervall);
    }

    // Lukker pågående bit tidlig for sanntidssporing når telefonen er
    // tilkoblet og forrige bit alt er sendt (`venter() == 0`), så Storage
    // ikke fylles med småbiter uten dekning.
    function lukkForLive() as Void {
        if (apen && venter() == 0 && sisteT - t0 >= LIVE_BIT_S) {
            lukk();
        }
    }

    // Appen lukkes: biten som fylles, er ferdig, så bakgrunnen kan sende den.
    // Fortsetter løpet når appen åpnes igjen, begynner en ny bit.
    function vedStopp() as Void {
        lukk();
    }

    // Den eldste biten som venter: [nøkkel, forsøk, t0, a0, o0, data, puls],
    // eller `null`. En bit fra en eldre versjon har ingen puls.
    function eldste() as Lang.Array or Null {
        while (forste < neste) {
            var b = Application.Storage.getValue("ls" + forste.toString());
            if (b instanceof Lang.Array && b.size() >= 6) {
                return b as Lang.Array;
            }
            // En bit som mangler eller er ødelagt, hoppes over.
            forste++;
            lagreTellere();
        }
        return null;
    }

    // Den eldste biten er sendt (eller avvist for godt): den slettes.
    function fjern() as Void {
        if (forste >= neste) {
            return;
        }
        Application.Storage.deleteValue("ls" + forste.toString());
        forste++;
        lagreTellere();
        if (venter() < glisneBiter) {
            intervall = 1;
            full = false;
        }
    }

    // Det som sendes for biten: forsøket, første punkt og resten, pluss pulsen
    // når løperen vil ha den med, og navn om satt.
    function melding(b as Lang.Array) as Lang.Dictionary<Lang.Object, Lang.Object> {
        var m = {
            "n" => b[1],
            "t" => b[2],
            "a" => b[3],
            "o" => b[4],
            "d" => b[5]
        } as Lang.Dictionary<Lang.Object, Lang.Object>;
        if (sendPuls == true && b.size() > 6 && b[6] instanceof Lang.String && (b[6] as Lang.String).length() > 0) {
            m.put("h", b[6] as Lang.String);
        }
        var nv = Modell.hentLopernavn();
        if (nv.length() > 0) {
            m.put("navn", nv);
        }
        return m;
    }
}
