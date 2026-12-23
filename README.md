# Klaverjas online

Klaverjassen met z'n vieren, ieder op de eigen telefoon. Eén speler maakt een tafel en stuurt de link rond; de anderen gaan zitten en het potje kan beginnen. De app schudt, deelt, bewaakt de regels en telt de punten. Geen accounts.

In je eentje oefenen tegen drie robots kan ook: `https://dsoveen.github.io/klaverjas-online/?oefenen`. Dat speelt zich helemaal op het toestel af, zonder Firebase.

Zusje van [klaverjas-score](https://github.com/dsoveen/klaverjas-score): de telling, het inloggen, de uitnodigingslink en de kleuren komen daarvandaan.

## In gebruik nemen

**1. Firestore-regels toevoegen.** De app gebruikt hetzelfde Firebase-project als de scoreapp (`klaverjas-score-database`), in een eigen verzameling `tafels`.
1. Open Firebase → **Firestore → Regels**. Kopieer de huidige regels eerst naar een veilige plek.
2. Kopieer uit `firestore.rules` alles tussen `BEGIN Klaverjas online` en `EINDE Klaverjas online`.
3. Plak dat in de bestaande regels, direct na de regel `match /databases/{database}/documents {`. **Laat de rest staan**, anders werkt de scoreapp niet meer.
4. Klik op **Publiceren**.

**2. Op GitHub zetten.** Maak op github.com een lege repository `klaverjas-online` en push deze map. Kies daarna **Settings → Pages → Deploy from a branch → main, / (root)**. De app staat dan op `https://dsoveen.github.io/klaverjas-online/`.

## Bestanden

| Bestand | Wat het doet |
|---|---|
| `kaarten.js` | Kaarten, wat je mag spelen (Amsterdams en Rotterdams), roem |
| `telling.js` | Nat, pit, roem en verzaken (uit de scoreapp) |
| `spel.js` | Verloop: delen, troef kiezen, spelen, verzaken melden |
| `app.js`, `stijl.css`, `index.html` | Het scherm |
| `skins/` | Uiterlijk per telefoon; een skin toevoegen staat bovenin `skins.css` |
| `net-firebase.js`, `config.js` | Verbinding met Firebase |
| `robot.js`, `net-oefen.js` | Oefenen tegen drie robots |
| `trainer.js` | Tips tijdens het oefenen en evaluatie per ronde, op zeven niveaus van kaarten tellen |
| `net-lokaal.js`, `test/vier.html` | Testen zonder Firebase |
| `firestore.rules` | Wie wat mag lezen en schrijven |

## Goed om te weten

- **Kaarten blijven geheim.** Je hand is alleen op te vragen door wie op die plaats zit. Er is geen server, dus de telefoon van de deler schudt. De app toont die kaarten niet, maar een deler met technische kennis zou ze kunnen onderscheppen. Voor spelen met bekenden is dat prima; voor spelen met vreemden is een server nodig (Firebase Cloud Functions, betaald abonnement).
- **Plaats overnemen.** De app op het beginscherm van een iPhone telt als een andere telefoon dan Safari. Tik dan op je eigen naam en kies **Ga zitten**. Dat werkt ook midden in een potje, bijvoorbeeld bij een lege batterij.
- **Troef** kies je per tafel op een van drie manieren. Standaard wordt er gedraaid: een kaart uit de rest van het dek (2 t/m 6) bepaalt de kleur en om de beurt ga je of pas je. Na vier keer pas komt er een nieuwe kaart, na weer vier keer pas moet de speler links van de deler gaan op de derde.
- **Pit** telt hier alleen bij alle acht slagen. De scoreapp kijkt alleen naar 162 punten.
- **Roem** telt de app vanzelf; je hoeft niet te kloppen.

## Testen

    npm test
    python3 -m http.server 8123 --bind 127.0.0.1

Open daarna `http://localhost:8123/test/vier.html` voor vier telefoons naast elkaar (`?opnieuw` begint opnieuw).

De Firestore-regels testen kan met de emulator (heeft Java nodig). Doe dit na elke wijziging in `firestore.rules`:

    cd test-regels && npm install && npm test

## Iets aanpassen

Verhoog bij elke wijziging `APP_VERSIE` in `app.js` en `VERSIE` in `sw.js`.
