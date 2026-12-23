// Oefenen tegen drie robots (?oefenen). Alles blijft op dit toestel; er is geen internet of Firebase bij nodig.
import { team, verzakingen } from "./kaarten.js";
import { kiesTroef, speelKaart, kanMelden, meldVerzaken } from "./spel.js";
import { DEFAULT_SETTINGS, gameDoc } from "./telling.js";
import { kiest, kiestKaart } from "./robot.js";

export const WEG = Symbol("weg"), TAFEL = "oefentafel";
const SL = "kjo-oefen-stand", IK = "ik";
let st;
try { st = JSON.parse(localStorage.getItem(SL)); } catch {}
if (!st?.tafel) st = { spel: null, handen: [null, null, null, null], potjes: [], tafel: {
  name: "Oefenen", code: "", owner: "", members: { [IK]: {} }, settings: { ...DEFAULT_SETTINGS, rounds: 4 },
  seats: { 0: { uid: IK, n: "Jij" }, 1: { uid: "r1", n: "Anouk" }, 2: { uid: "r2", n: "Piet" }, 3: { uid: "r3", n: "Marieke" } } } };

const luister = new Set();
function volg(lees, cb) { let oud; const f = () => { const v = JSON.stringify(lees()); if (v !== oud) { oud = v; cb(JSON.parse(v)); } }; luister.add(f); setTimeout(() => luister.has(f) && f(), 0); return () => luister.delete(f); }
function bewaar() { try { localStorage.setItem(SL, JSON.stringify(st)); } catch {} luister.forEach(f => f()); robots(); }

let klok = null;
function robots() {
  clearTimeout(klok);
  const s = st.spel; if (!s) return;
  const n = s.plays.length, naSlag = s.phase === "spelen" && n && n % 4 === 0;
  // Delen doet een robot pas als de speler op Verder tikt, zodat je de uitslag rustig kunt lezen
  if (kanMelden(s) && verzakingen(s).some(x => team(x.seat) === "w")) { klok = setTimeout(() => zetRobot(meldVerzaken(s, 1)), 3500); return; }
  if (s.turn === 0 || (s.phase !== "bieden" && s.phase !== "spelen")) return;
  klok = setTimeout(() => {
    const hand = st.handen[s.turn].cards;
    zetRobot(s.phase === "bieden" ? kiesTroef(s, s.turn, kiest(s, hand)) : speelKaart(s, s.turn, kiestKaart(s, s.turn, hand), hand));
  // Na een biedronde blijft die ruim twee seconden in beeld (BODTIJD in app.js) en het delen duurt 2,7 s (DEELTIJD); robots wachten daarop
  }, naSlag ? 2700 : s.phase === "bieden" ? (s.passes ? 1900 : s.gedraaid.length > 1 ? 4200 : 4700) : n ? 850 : 3200);
}
function zetRobot(spel) {
  st.spel = spel;
  if (spel.phase === "einde") { const n = t => (t === "w" ? [0, 2] : [1, 3]).map(i => st.tafel.seats[i].n).join(" & "); potje({ id: spel.potje, doc: gameDoc(spel.rounds, spel.set, { w: n("w"), z: n("z") }, new Date().toISOString()) }); }
  bewaar();
}
function potje(p) { st.potjes = st.potjes.filter(x => x.id !== p.id).concat({ id: p.id, ...p.doc }).slice(-30); }

export async function start() { setTimeout(robots, 600); return IK; }
export async function wijzigTafel(_, patch) {
  for (const k in patch) { const d = k.split("."), l = d.pop(); let o = st.tafel; d.forEach(x => { o = o[x] = o[x] || {}; }); if (patch[k] === WEG) delete o[l]; else o[l] = patch[k]; }
  bewaar();
}
export const volgTafel = (_, cb) => volg(() => st.tafel, cb);
export const volgSpel = (_, cb) => volg(() => st.spel, cb);
export const volgHand = (_, s, cb) => volg(() => st.handen[s], cb);
export const volgPotjes = (_, cb) => volg(() => st.potjes, cb);
export async function zet(_, fn) {
  const uit = fn(st.spel);
  if (uit.handen) st.handen = uit.handen;
  if (uit.potje) potje(uit.potje);
  st.spel = uit.spel; bewaar();
}
