// Verloop van een potje. Elke functie krijgt de huidige stand en geeft de nieuwe terug, of gooit een SpelFout.
// fase: delen -> bieden -> spelen -> delen ... -> einde. turn is altijd de plaats die iets moet doen.
import { team, schud, draai, toegestaan, naspelen, verzakingen, KLEUREN } from "./kaarten.js";

export class SpelFout extends Error {}
const eis = (ok, tekst) => { if (!ok) throw new SpelFout(tekst); };
export const nieuwId = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join(""); };

export function nieuwPotje(set, deler) {
  return { potje: nieuwId(), ronde: nieuwId(), phase: "delen", dealer: deler, turn: deler, eerste: (deler + 1) % 4,
    trump: null, gaat: null, passes: 0, gedraaid: [], plays: [], rounds: [], set };
}

export function deel(spel, seat) {
  eis(spel.phase === "delen", "Er hoeft nu niet gedeeld te worden.");
  eis(seat === spel.turn, "Jij bent niet de deler.");
  const k = schud(), ronde = nieuwId(), voorhand = (spel.dealer + 1) % 4;
  const handen = [0, 1, 2, 3].map(s => ({ ronde, cards: k.slice(s * 8, s * 8 + 8) }));
  return { spel: { ...spel, ronde, phase: "bieden", eerste: voorhand, turn: voorhand, trump: null, gaat: null, passes: 0, gedraaid: spel.set.troef === "draaien" ? [draai()] : [], plays: [] }, handen };
}

// Voorhand (links van de deler) moet: altijd bij 'verplicht', bij 'passen' als iedereen heeft gepast,
// en bij 'draaien' op de derde gedraaide kaart
export const magPassen = spel => spel.phase === "bieden" &&
  ((spel.set.troef === "passen" && spel.passes < 4) || (spel.set.troef === "draaien" && spel.gedraaid.length < 3));

export function kiesTroef(spel, seat, kleur) {
  eis(spel.phase === "bieden", "Er wordt nu geen troef gekozen.");
  eis(seat === spel.turn, "Je bent niet aan de beurt.");
  if (kleur === null) {
    eis(magPassen(spel), spel.set.troef === "draaien" ? "Je moet nu gaan." : "Je moet nu troef kiezen.");
    if (spel.set.troef === "draaien" && spel.passes === 3) return { ...spel, passes: 0, gedraaid: spel.gedraaid.concat(draai(spel.gedraaid)), turn: spel.eerste };
    return { ...spel, passes: spel.passes + 1, turn: (seat + 1) % 4 };   // na vier keer passen is voorhand weer aan de beurt
  }
  eis(KLEUREN.includes(kleur), "Onbekende kleur.");
  if (spel.set.troef === "draaien") eis(kleur === spel.gedraaid[spel.gedraaid.length - 1][0], "Je kunt alleen op de gedraaide kleur gaan.");
  return { ...spel, phase: "spelen", trump: kleur, gaat: seat, turn: spel.eerste };
}

export function speelKaart(spel, seat, card, hand) {
  eis(spel.phase === "spelen", "Er wordt nu niet gespeeld.");
  eis(seat === spel.turn, "Je bent niet aan de beurt.");
  const over = hand.filter(c => !spel.plays.includes(c));
  eis(over.includes(card), "Die kaart heb je niet.");
  if (spel.set.verzaken === "app") eis(toegestaan(over, naspelen(spel).slag, spel.trump, spel.set.variant, seat).includes(card), "Die kaart mag nu niet.");
  const next = { ...spel, plays: spel.plays.concat(card) }, n = naspelen(next);
  if (!n.klaar) return { ...next, turn: n.turn };
  const r = { p: team(spel.gaat), w: n.pts.w, z: n.pts.z, rw: n.roem.w, rz: n.roem.z, tw: n.aantal.w, tz: n.aantal.z, v: null, trump: spel.trump, gaat: spel.gaat };
  const rounds = spel.rounds.concat(r), deler = (spel.dealer + 1) % 4;
  return { ...next, rounds, phase: rounds.length >= spel.set.rounds ? "einde" : "delen", dealer: deler, turn: deler };
}

// Kan er over de laatste ronde nog verzaken worden gemeld? Tot er opnieuw is gedeeld.
export function kanMelden(spel) {
  const l = spel.rounds[spel.rounds.length - 1];
  return spel.set.verzaken === "melden" && (spel.phase === "delen" || spel.phase === "einde") && spel.plays.length === 32 && !!l && !l.v;
}
export function meldVerzaken(spel, seat) {
  eis(kanMelden(spel), "Verzaken melden kan nu niet.");
  const ander = team(seat) === "w" ? "z" : "w";
  eis(verzakingen(spel).some(x => team(x.seat) === ander), "Er is niet verzaakt door de tegenpartij.");
  const rounds = spel.rounds.slice();
  rounds[rounds.length - 1] = { ...rounds[rounds.length - 1], v: ander };
  return { ...spel, rounds };
}
