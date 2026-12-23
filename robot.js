// Eenvoudige robotspeler. Kijkt alleen naar de eigen hand en wat er open op tafel is gekomen.
import { KLEUREN, team, punten, verslaat, winnaar, alleKaarten, naspelen, toegestaan } from "./kaarten.js";
import { magPassen } from "./spel.js";

// Hoe sterk is deze hand met kleur k als troef? Vanaf ongeveer 5 is gaan verstandig.
export function sterkte(hand, k) {
  return hand.reduce((s, c) => s + (c[0] === k ? 1 + ({ J: 2.5, 9: 1.8, A: .6 }[c[1]] || 0) : c[1] === "A" ? .7 : 0), 0);
}
export function kiest(spel, hand) {
  const mag = spel.set.troef === "draaien" ? [spel.gedraaid[spel.gedraaid.length - 1][0]] : KLEUREN;
  const beste = mag.slice().sort((a, b) => sterkte(hand, b) - sterkte(hand, a))[0];
  return magPassen(spel) && sterkte(hand, beste) < 5 ? null : beste;
}

const ALLE = alleKaarten();
export const kiestKaart = (spel, seat, alleMijn) => kiesUit(spel, naspelen(spel).slag, seat, alleMijn.filter(c => !spel.plays.includes(c)), new Set(spel.plays));
// Los van de spelstand, zodat de trainer er snel veel potjes mee kan naspelen. weg: alle gespeelde kaarten
export function kiesUit(spel, slag, seat, hand, weg) {
  const T = spel.trump, n = { slag };
  const mag = toegestaan(hand, slag, T, spel.set.variant, seat);
  if (mag.length === 1) return mag[0];
  const p = c => punten(c, T), laag = l => l.slice().sort((a, b) => p(a) - p(b) || (a[0] === T) - (b[0] === T))[0], hoog = l => l.slice().sort((a, b) => p(b) - p(a))[0];
  const elders = ALLE.filter(c => !weg.has(c) && !hand.includes(c));   // nog bij de anderen
  const vast = c => !elders.some(e => e[0] === c[0] && verslaat(e, c, c[0], T));            // hoogste die er nog is in die kleur

  if (!n.slag.length) {
    const troefBuiten = elders.some(c => c[0] === T);
    const troef = mag.filter(c => c[0] === T && vast(c));
    if (team(spel.gaat) === team(seat) && troefBuiten && troef.length) return hoog(troef);
    const azen = mag.filter(c => c[0] !== T && vast(c));
    if (azen.length) return hoog(azen);
    const bij = mag.filter(c => c[0] !== T);
    return laag(bij.length ? bij : mag);
  }
  const gevraagd = n.slag[0].card[0], w = winnaar(n.slag, T), top = n.slag.find(x => x.seat === w).card, laatste = n.slag.length === 3;
  const blijft = c => laatste || (vast(c) && (c[0] === T || !elders.some(e => e[0] === T)));
  if (team(w) === team(seat)) {
    const rest = mag.filter(c => c[0] !== T);
    return laatste || vast(top) ? hoog(rest.length ? rest : mag) : laag(rest.length ? rest : mag);   // punten bij de maat
  }
  const slaat = mag.filter(c => verslaat(c, top, gevraagd, T)), zeker = slaat.filter(blijft);
  if (laatste && slaat.length) return slaat.some(c => c[0] !== T) ? hoog(slaat.filter(c => c[0] !== T)) : laag(slaat);
  if (zeker.length) return hoog(zeker);
  if (slaat.length && slaat.every(c => c[0] === T)) return laag(slaat);
  return laag(mag);
}
