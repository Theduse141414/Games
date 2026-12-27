/* Fertige Stapel zum Loslegen. Eine Zeile pro Karte: Vorderseite | Rückseite
 * type: basic | both | cloze (siehe cards.js), fl/bl: Sprache zum Vorlesen */
(function (root) {
  "use strict";
  const times = [];
  for (let a = 6; a <= 9; a++) for (let b = 3; b <= 9; b++) times.push(`${a} · ${b} | ${a * b}`);

  const LIBRARY = [
    { key: "spanisch", name: "Spanisch: erste Wörter", group: "Sprachen", color: "orange", type: "both", fl: "es-ES", bl: "de-DE",
      about: "Alltagswörter mit Artikel, in beide Richtungen", text: `
hola | hallo
adiós | auf Wiedersehen
por favor | bitte
gracias | danke
de nada | gern geschehen
sí | ja
no | nein
perdón | Entschuldigung
el agua | das Wasser
el pan | das Brot
la leche | die Milch
la manzana | der Apfel
el queso | der Käse
la carne | das Fleisch
el pescado | der Fisch
la cerveza | das Bier
el vino | der Wein
la casa | das Haus
la puerta | die Tür
la mesa | der Tisch
la silla | der Stuhl
la cama | das Bett
la cocina | die Küche
la ciudad | die Stadt
la calle | die Straße
la playa | der Strand
el mar | das Meer
la montaña | der Berg
el coche | das Auto
el tren | der Zug
el libro | das Buch
la escuela | die Schule
el trabajo | die Arbeit
el dinero | das Geld
el amigo | der Freund
la familia | die Familie
la madre | die Mutter
el padre | der Vater
el niño | das Kind
el perro | der Hund
el gato | die Katze
el día | der Tag
la noche | die Nacht
la semana | die Woche
el año | das Jahr
grande | groß
pequeño | klein
bueno | gut
malo | schlecht
caro | teuer
barato | billig
comer | essen
beber | trinken
hablar | sprechen
ir | gehen
tener | haben
querer | wollen
hoy | heute
mañana | morgen
ayer | gestern` },
    { key: "verben", name: "Englisch: unregelmäßige Verben", group: "Sprachen", color: "blau", type: "basic", fl: "de-DE", bl: "en-GB",
      about: "Grundform, Past Simple, Past Participle", text: `
sein | be – was/were – been
beginnen | begin – began – begun
brechen | break – broke – broken
bringen | bring – brought – brought
bauen | build – built – built
kaufen | buy – bought – bought
fangen | catch – caught – caught
wählen, aussuchen | choose – chose – chosen
kommen | come – came – come
schneiden | cut – cut – cut
tun, machen | do – did – done
zeichnen | draw – drew – drawn
trinken | drink – drank – drunk
fahren | drive – drove – driven
essen | eat – ate – eaten
fallen | fall – fell – fallen
fühlen | feel – felt – felt
finden | find – found – found
fliegen | fly – flew – flown
vergessen | forget – forgot – forgotten
bekommen | get – got – got
geben | give – gave – given
gehen | go – went – gone
haben | have – had – had
hören | hear – heard – heard
halten | hold – held – held
wissen, kennen | know – knew – known
verlassen | leave – left – left
verlieren | lose – lost – lost
machen, herstellen | make – made – made
treffen | meet – met – met
bezahlen | pay – paid – paid
setzen, stellen, legen | put – put – put
lesen | read – read – read
rennen | run – ran – run
sagen | say – said – said
sehen | see – saw – seen
verkaufen | sell – sold – sold
singen | sing – sang – sung
schlafen | sleep – slept – slept
sprechen | speak – spoke – spoken
schwimmen | swim – swam – swum
nehmen | take – took – taken
denken | think – thought – thought
schreiben | write – wrote – written` },
    { key: "freunde", name: "Englisch: falsche Freunde", group: "Sprachen", color: "rosa", type: "basic", fl: "en-GB", bl: "de-DE",
      about: "Wörter, die nicht heißen, wonach sie klingen", text: `
become | werden\\n(bekommen = get)
gift | Geschenk\\n(Gift = poison)
chef | Koch, Köchin\\n(Chef = boss)
actual | tatsächlich\\n(aktuell = current)
eventually | schließlich, am Ende\\n(eventuell = possibly)
brave | mutig\\n(brav = well-behaved)
sensible | vernünftig\\n(sensibel = sensitive)
sympathetic | mitfühlend\\n(sympathisch = likeable)
handy | praktisch\\n(Handy = mobile phone)
fabric | Stoff\\n(Fabrik = factory)
billion | Milliarde\\n(Billion = trillion)
map | Landkarte\\n(Mappe = folder)
rent | Miete\\n(Rente = pension)
sea | Meer\\n(See, der = lake)
spend | ausgeben, verbringen\\n(spenden = donate)
wink | zwinkern\\n(winken = wave)
wander | umherstreifen\\n(wandern = hike)
where | wo\\n(wer = who)
who | wer\\n(wo = where)
note | Notiz\\n(Schulnote = grade, mark)
novel | Roman\\n(Novelle = novella)
pathetic | erbärmlich\\n(pathetisch = solemn)
murder | Mord\\n(Mörder = murderer)
undertaker | Bestatter\\n(Unternehmer = entrepreneur)
mist | feiner Nebel\\n(Mist = dung)` },
    { key: "franzoesisch", name: "Französisch: erste Wörter", group: "Sprachen", color: "flieder", type: "both", fl: "fr-FR", bl: "de-DE",
      about: "Begrüßung, Essen, Unterwegs", text: `
bonjour | guten Tag
bonsoir | guten Abend
au revoir | auf Wiedersehen
s'il vous plaît | bitte
merci | danke
oui | ja
non | nein
excusez-moi | entschuldigen Sie
l'eau | das Wasser
le pain | das Brot
le lait | die Milch
le fromage | der Käse
la pomme | der Apfel
la viande | das Fleisch
le poisson | der Fisch
le vin | der Wein
la bière | das Bier
le petit-déjeuner | das Frühstück
la maison | das Haus
la porte | die Tür
la table | der Tisch
la chaise | der Stuhl
le lit | das Bett
la ville | die Stadt
la rue | die Straße
la gare | der Bahnhof
la voiture | das Auto
le livre | das Buch
l'école | die Schule
le travail | die Arbeit
l'argent | das Geld
la mère | die Mutter
le père | der Vater
l'enfant | das Kind
le chien | der Hund
le chat | die Katze
le jour | der Tag
la nuit | die Nacht
la semaine | die Woche
grand | groß
petit | klein
bon | gut
mauvais | schlecht
cher | teuer
manger | essen
boire | trinken
parler | sprechen
aller | gehen
aujourd'hui | heute
demain | morgen
hier | gestern` },
    { key: "hauptstaedte", name: "Hauptstädte Europas", group: "Wissen", color: "blau", type: "basic", fl: "de-DE", bl: "de-DE",
      about: "42 Länder, ohne Kleinstaaten mit gleichnamiger Hauptstadt", text: `
Albanien | Tirana
Andorra | Andorra la Vella
Belarus | Minsk
Belgien | Brüssel
Bosnien und Herzegowina | Sarajevo
Bulgarien | Sofia
Dänemark | Kopenhagen
Deutschland | Berlin
Estland | Tallinn
Finnland | Helsinki
Frankreich | Paris
Griechenland | Athen
Irland | Dublin
Island | Reykjavík
Italien | Rom
Kosovo | Pristina
Kroatien | Zagreb
Lettland | Riga
Liechtenstein | Vaduz
Litauen | Vilnius
Malta | Valletta
Moldau | Chișinău
Montenegro | Podgorica
Niederlande | Amsterdam
Nordmazedonien | Skopje
Norwegen | Oslo
Österreich | Wien
Polen | Warschau
Portugal | Lissabon
Rumänien | Bukarest
Russland | Moskau
Schweden | Stockholm
Schweiz | Bern (Bundesstadt)
Serbien | Belgrad
Slowakei | Bratislava
Slowenien | Ljubljana
Spanien | Madrid
Tschechien | Prag
Ukraine | Kyjiw
Ungarn | Budapest
Vereinigtes Königreich | London
Zypern | Nikosia` },
    { key: "bundeslaender", name: "Bundesländer und Landeshauptstädte", group: "Wissen", color: "gelb", type: "both", fl: "de-DE", bl: "de-DE",
      about: "Alle 13 Flächenländer, in beide Richtungen", text: `
Baden-Württemberg | Stuttgart
Bayern | München
Brandenburg | Potsdam
Hessen | Wiesbaden
Mecklenburg-Vorpommern | Schwerin
Niedersachsen | Hannover
Nordrhein-Westfalen | Düsseldorf
Rheinland-Pfalz | Mainz
Saarland | Saarbrücken
Sachsen | Dresden
Sachsen-Anhalt | Magdeburg
Schleswig-Holstein | Kiel
Thüringen | Erfurt` },
    { key: "jahreszahlen", name: "Wichtige Jahreszahlen", group: "Wissen", color: "rosa", type: "basic", fl: "de-DE", bl: "de-DE",
      about: "Von Caesar bis zum Euro", text: `
Ermordung Caesars | 44 v. Chr.
Ende des Weströmischen Reichs | 476
Kaiserkrönung Karls des Großen | 800
Schlacht bei Hastings | 1066
Kolumbus erreicht Amerika | 1492
Luthers 95 Thesen | 1517
Beginn des Dreißigjährigen Kriegs | 1618
Westfälischer Friede | 1648
Unabhängigkeitserklärung der USA | 1776
Beginn der Französischen Revolution | 1789
Schlacht bei Waterloo | 1815
Märzrevolution und Paulskirche | 1848
Gründung des Deutschen Kaiserreichs | 1871
Beginn des Ersten Weltkriegs | 1914
Novemberrevolution in Deutschland | 1918
Weimarer Verfassung | 1919
Börsencrash in New York | 1929
Hitler wird Reichskanzler | 1933
Beginn des Zweiten Weltkriegs | 1939
Ende des Zweiten Weltkriegs | 1945
Gründung von Bundesrepublik und DDR | 1949
Volksaufstand in der DDR | 1953
Bau der Berliner Mauer | 1961
Erste Mondlandung | 1969
Fall der Berliner Mauer | 1989
Deutsche Wiedervereinigung | 1990
Euro-Bargeld kommt | 2002` },
    { key: "grundrechte", name: "Grundgesetz: die Grundrechte", group: "Wissen", color: "flieder", type: "basic", fl: "de-DE", bl: "de-DE",
      about: "Welcher Artikel regelt was? Art. 1 bis 20", text: `
Art. 1 GG | Menschenwürde
Art. 2 GG | Freie Entfaltung der Persönlichkeit, Recht auf Leben und körperliche Unversehrtheit
Art. 3 GG | Gleichheit vor dem Gesetz
Art. 4 GG | Glaubens- und Gewissensfreiheit
Art. 5 GG | Meinungs-, Presse-, Kunst- und Wissenschaftsfreiheit
Art. 6 GG | Schutz von Ehe und Familie
Art. 7 GG | Schulwesen
Art. 8 GG | Versammlungsfreiheit
Art. 9 GG | Vereinigungsfreiheit
Art. 10 GG | Brief-, Post- und Fernmeldegeheimnis
Art. 11 GG | Freizügigkeit
Art. 12 GG | Berufsfreiheit
Art. 13 GG | Unverletzlichkeit der Wohnung
Art. 14 GG | Eigentum, Erbrecht und Enteignung
Art. 15 GG | Vergesellschaftung
Art. 16 GG | Schutz der Staatsangehörigkeit, Auslieferung
Art. 16a GG | Asylrecht
Art. 17 GG | Petitionsrecht
Art. 18 GG | Verwirkung von Grundrechten
Art. 19 GG | Einschränkung von Grundrechten, Rechtsweggarantie
Art. 20 GG | Staatsprinzipien (Demokratie, Rechts-, Sozial- und Bundesstaat), Widerstandsrecht` },
    { key: "zelle", name: "Biologie: die Zelle", group: "Schule", color: "gruen", type: "cloze", fl: "de-DE", bl: "de-DE",
      about: "Lückentexte zu Aufbau und Organellen", text: `
{{c1::Mitochondrien}} erzeugen {{c2::ATP}} und heißen deshalb „Kraftwerke der Zelle“. |
An den {{c1::Ribosomen}} findet die {{c2::Proteinbiosynthese}} statt. |
{{c1::Chloroplasten}} kommen in Pflanzenzellen und Algen vor. In ihnen läuft die {{c2::Fotosynthese}} ab. |
Das {{c1::raue}} endoplasmatische Retikulum ist mit Ribosomen besetzt, das {{c2::glatte}} nicht. |
Der {{c1::Golgi-Apparat}} verändert, sortiert und verpackt Proteine. |
{{c1::Lysosomen}} enthalten Verdauungsenzyme und bauen Zellbestandteile ab. |
Der {{c1::Zellkern}} enthält den größten Teil der {{c2::DNA}} einer eukaryotischen Zelle. |
{{c1::Prokaryoten}} haben keinen Zellkern, {{c2::Eukaryoten}} haben einen. | Bakterien und Archaeen gehören zu den Prokaryoten.
Die Zellmembran besteht aus einer {{c1::Phospholipid}}-Doppelschicht. |
Pflanzliche Zellwände bestehen vor allem aus {{c1::Cellulose}}, die von Pilzen enthalten {{c2::Chitin}}. |
Diffusion von Wasser durch eine halbdurchlässige Membran heißt {{c1::Osmose}}. |
Körperzellen teilen sich durch {{c1::Mitose}}, Keimzellen entstehen durch {{c2::Meiose}}. |` },
    { key: "elemente", name: "Chemische Elemente", group: "Schule", color: "gruen", type: "both", fl: "de-DE", bl: "de-DE",
      about: "Symbole der 44 wichtigsten Elemente", text: `
H | Wasserstoff
He | Helium
Li | Lithium
Be | Beryllium
B | Bor
C | Kohlenstoff
N | Stickstoff
O | Sauerstoff
F | Fluor
Ne | Neon
Na | Natrium
Mg | Magnesium
Al | Aluminium
Si | Silicium
P | Phosphor
S | Schwefel
Cl | Chlor
Ar | Argon
K | Kalium
Ca | Calcium
Sc | Scandium
Ti | Titan
V | Vanadium
Cr | Chrom
Mn | Mangan
Fe | Eisen
Co | Cobalt
Ni | Nickel
Cu | Kupfer
Zn | Zink
Ga | Gallium
Ge | Germanium
As | Arsen
Se | Selen
Br | Brom
Kr | Krypton
Ag | Silber
Sn | Zinn
I | Iod
Pt | Platin
Au | Gold
Hg | Quecksilber
Pb | Blei
U | Uran` },
    { key: "einmaleins", name: "Einmaleins: die schweren Reihen", group: "Schule", color: "gelb", type: "basic", fl: "", bl: "", mode: "tippen",
      about: "6er bis 9er, Ergebnis eintippen", text: times.join("\n") },
  ];
  for (const d of LIBRARY) {
    d.notes = d.text.trim().split("\n").map((l) => {
      const [front, back = ""] = l.split("|").map((x) => x.trim().replace(/\\n/g, "\n"));
      return { type: d.type, front, back };
    });
    delete d.text;
  }
  if (typeof module !== "undefined" && module.exports) module.exports = LIBRARY;
  else root.LIBRARY = LIBRARY;
})(typeof self !== "undefined" ? self : this);
