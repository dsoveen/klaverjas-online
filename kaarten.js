// Kaarten en spelregels. Een kaart is twee tekens: kleur (S H C D) en waarde (7 8 9 T J Q K A).
// Plaatsen 0..3 met de klok mee; 0 en 2 zijn koppel "w", 1 en 3 koppel "z".
export const KLEUREN = ["S", "H", "C", "D"];
export const KLEURNAAM = { S: "schoppen", H: "harten", C: "klaver", D: "ruiten" };
export const TEKEN = { S: "♠\uFE0E", H: "♥\uFE0E", C: "♣\uFE0E", D: "♦\uFE0E" };
export const WAARDENAAM = { 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8", 9: "9", T: "10", J: "B", Q: "V", K: "H", A: "A" };
const VOLUIT = { 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8", 9: "9", T: "10", J: "boer", Q: "vrouw", K: "heer", A: "aas" };
export const VOLGORDE = "789TJQKA";            // volgorde voor roem
const STERK = "789JQKTA", STERK_TROEF = "78QKTA9J";
const PUNT = { 7: 0, 8: 0, 9: 0, J: 2, Q: 3, K: 4, T: 10, A: 11 };
const PUNT_TROEF = { 7: 0, 8: 0, Q: 3, K: 4, T: 10, A: 11, 9: 14, J: 20 };

export const team = seat => (seat % 2 === 0 ? "w" : "z");
export const kaartnaam = c => KLEURNAAM[c[0]] + " " + VOLUIT[c[1]];
export const punten = (c, troef) => (c[0] === troef ? PUNT_TROEF : PUNT)[c[1]];
const kracht = (c, troef) => (c[0] === troef ? STERK_TROEF : STERK).indexOf(c[1]);
export const alleKaarten = () => KLEUREN.flatMap(k => [...VOLGORDE].map(w => k + w));

// Eerlijk schudden: Fisher-Yates met cryptografisch toeval, zonder modulo-voorkeur
function willekeurig(n) {
  const a = new Uint32Array(1), grens = Math.floor(2 ** 32 / n) * n;
  do { crypto.getRandomValues(a); } while (a[0] >= grens);
  return a[0] % n;
}
// Troef draaien: een kaart uit de rest van het dek (2 t/m 6), dus dezelfde kleur kan vaker komen
export function draai(gehad = []) {
  const rest = KLEUREN.flatMap(k => [..."23456"].map(w => k + w)).filter(c => !gehad.includes(c));
  return rest[willekeurig(rest.length)];
}
export function schud() {
  const k = alleKaarten();
  for (let i = k.length - 1; i > 0; i--) { const j = willekeurig(i + 1); [k[i], k[j]] = [k[j], k[i]]; }
  return k;
}

export function verslaat(a, b, gevraagd, troef) {
  if (a[0] === b[0]) return kracht(a, troef) > kracht(b, troef);
  if (a[0] === troef) return true;
  if (b[0] === troef) return false;
  return a[0] === gevraagd;
}
export function winnaar(slag, troef) {
  return slag.reduce((beste, x) => (verslaat(x.card, beste.card, slag[0].card[0], troef) ? x : beste)).seat;
}

// Welke kaarten mag deze speler spelen? slag: [{ seat, card }] tot nu toe
export function toegestaan(hand, slag, troef, variant, seat) {
  if (!slag.length) return hand.slice();
  const gevraagd = slag[0].card[0];
  const troeven = hand.filter(c => c[0] === troef);
  const opTafel = slag.map(x => x.card).filter(c => c[0] === troef);
  const hoogste = Math.max(-1, ...opTafel.map(c => kracht(c, troef)));
  const hoger = troeven.filter(c => kracht(c, troef) > hoogste);

  if (gevraagd === troef) return hoger.length ? hoger : troeven.length ? troeven : hand.slice();
  const bekennen = hand.filter(c => c[0] === gevraagd);
  if (bekennen.length) return bekennen;
  if (!troeven.length) return hand.slice();
  if (variant === "rotterdams") return hoger.length ? hoger : troeven;   // altijd troeven, zo nodig ondertroeven

  // Amsterdams: ligt de slag aan je maat, dan hoef je niet te troeven. Ondertroeven alleen als je niets anders hebt.
  const rest = hand.filter(c => c[0] !== troef);
  if (team(winnaar(slag, troef)) === team(seat)) { const mag = rest.concat(hoger); return mag.length ? mag : hand.slice(); }
  if (hoger.length) return hoger;
  return rest.length ? rest : hand.slice();
}

// Roem in een volle slag
export function roemVan(kaarten, troef, boeren = 200) {
  if (kaarten.every(c => c[1] === kaarten[0][1])) return kaarten[0][1] === "J" ? boeren : 100;
  let roem = 0;
  for (const k of KLEUREN) {
    const ix = kaarten.filter(c => c[0] === k).map(c => VOLGORDE.indexOf(c[1])).sort((a, b) => a - b);
    let rij = 1, langste = 1;
    for (let i = 1; i < ix.length; i++) { rij = ix[i] === ix[i - 1] + 1 ? rij + 1 : 1; langste = Math.max(langste, rij); }
    if (langste === 4) roem += 50; else if (langste === 3) roem += 20;
  }
  if (kaarten.includes(troef + "K") && kaarten.includes(troef + "Q")) roem += 20;   // stuk
  return roem;
}

// Speelt de ronde na uit de lijst gespeelde kaarten. Alles volgt hieruit, dus er hoeft niets dubbel te worden bewaard.
export function naspelen(spel) {
  const { plays, trump, eerste, set } = spel;
  const slagen = [], pts = { w: 0, z: 0 }, roem = { w: 0, z: 0 }, aantal = { w: 0, z: 0 };
  let leider = eerste, slag = [];
  plays.forEach(card => {
    slag.push({ seat: (leider + slag.length) % 4, card });
    if (slag.length < 4) return;
    const w = winnaar(slag, trump), t = team(w);
    const p = slag.reduce((s, x) => s + punten(x.card, trump), 0) + (slagen.length === 7 ? 10 : 0);
    const r = roemVan(slag.map(x => x.card), trump, set && set.boeren);
    pts[t] += p; roem[t] += r; aantal[t]++;
    slagen.push({ kaarten: slag, winnaar: w, punten: p, roem: r });
    leider = w; slag = [];
  });
  return { slagen, slag, turn: (leider + slag.length) % 4, pts, roem, aantal, klaar: slagen.length === 8 };
}

// Na afloop is van iedereen de hele hand bekend. Dan is na te gaan wie wanneer een kaart speelde die niet mocht.
export function verzakingen(spel) {
  const n = naspelen(spel), uit = [];
  if (!n.klaar) return uit;
  const hand = [[], [], [], []];
  n.slagen.forEach(s => s.kaarten.forEach(x => hand[x.seat].push(x.card)));
  n.slagen.forEach((s, slagNr) => s.kaarten.forEach((x, i) => {
    if (!toegestaan(hand[x.seat], s.kaarten.slice(0, i), spel.trump, spel.set.variant, x.seat).includes(x.card)) uit.push({ seat: x.seat, slag: slagNr, card: x.card });
    hand[x.seat] = hand[x.seat].filter(c => c !== x.card);
  }));
  return uit;
}

// Hand sorteren: rood en zwart om en om, troef links, hoog naar laag
export function sorteer(hand, troef) {
  const heeft = KLEUREN.filter(k => hand.some(c => c[0] === k));
  const rood = heeft.filter(k => k === "H" || k === "D"), zwart = heeft.filter(k => k === "S" || k === "C");
  if (heeft.includes(troef)) [rood, zwart].forEach(l => { if (l.includes(troef)) l.sort((a, b) => (b === troef) - (a === troef)); });
  let a = rood, b = zwart;
  if (zwart[0] === troef || (rood[0] !== troef && zwart.length > rood.length)) { a = zwart; b = rood; }
  const orde = [];
  for (let i = 0; i < 2; i++) { if (a[i]) orde.push(a[i]); if (b[i]) orde.push(b[i]); }
  return hand.slice().sort((x, y) => orde.indexOf(x[0]) - orde.indexOf(y[0]) || kracht(y, troef) - kracht(x, troef));
}
