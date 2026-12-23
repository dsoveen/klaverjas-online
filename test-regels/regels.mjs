// Test firestore.rules in de Firestore-emulator (heeft Java nodig): npm install && npm test
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds as mag, assertFails as magNiet } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, runTransaction, writeBatch, deleteField, setLogLevel } from "firebase/firestore";
import { nieuwPotje, deel, kiesTroef, speelKaart, meldVerzaken } from "../spel.js";
import { naspelen, toegestaan, verzakingen, team } from "../kaarten.js";
import { DEFAULT_SETTINGS, gameDoc } from "../telling.js";
setLogLevel("silent");
const env = await initializeTestEnvironment({ projectId: "demo-klaverjas", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8085 } });
let goed = 0, fout = 0;
async function test(n, f) { try { await f(); goed++; console.log("ok   " + n); } catch (e) { fout++; console.log("FOUT " + n + "\n     " + String(e.message).slice(0, 400)); } }
const CODE = "geheimecode12345", U = ["a", "b", "c", "d"], db = Object.fromEntries([...U, "x", "k"].map(u => [u, env.authenticatedContext(u).firestore()]));
const T = u => doc(db[u], "tafels/t1"), SP = u => doc(db[u], "tafels/t1/spel/nu"), HA = (u, s) => doc(db[u], "tafels/t1/handen/" + s), PO = (u, p) => doc(db[u], "tafels/t1/potjes/" + p);
const tafel = () => ({ name: "T", code: CODE, owner: "a", lastActive: "", members: { a: { code: CODE, at: "" } }, seats: {}, settings: DEFAULT_SETTINGS });
const lees = async u => (await getDoc(SP(u))).data();
const zet = (u, fn) => runTransaction(db[u], async tx => { const s = await tx.get(SP(u)), r = fn(s.data()); tx.set(SP(u), r.spel || r); if (r.handen) r.handen.forEach((h, i) => tx.set(HA(u, i), h)); if (r.spel && r.potje) tx.set(PO(u, r.potje.id), r.potje.doc); });
const lid = (u, code = CODE) => updateDoc(T(u), { ["members." + u]: { code, at: "" } });
const zit = (u, s) => updateDoc(T(u), { ["seats." + s]: { uid: u, n: u }, lastActive: "1" });

await test("tafel maken; niet op andermans naam", async () => { await magNiet(setDoc(T("x"), tafel())); await mag(setDoc(T("a"), tafel())); });
await test("niet-lid leest niets; tafels zijn niet op te sommen", async () => { await magNiet(getDoc(T("x"))); await magNiet(getDocs(collection(db.x, "tafels"))); await magNiet(getDocs(collection(db.a, "tafels"))); await magNiet(getDoc(doc(env.unauthenticatedContext().firestore(), "tafels/t1"))); });
await test("lid worden alleen met de juiste code, alleen voor jezelf", async () => { await magNiet(lid("x", "verkeerdecode1234")); await magNiet(updateDoc(T("x"), { "members.x": { code: CODE }, name: "gekaapt" })); await magNiet(updateDoc(T("x"), { "members.x": { code: CODE }, "members.y": { code: CODE } })); for (const u of ["b", "c", "d", "k"]) await mag(lid(u)); });
await test("potje beginnen kan niet zonder plaats", () => magNiet(zet("a", () => nieuwPotje(DEFAULT_SETTINGS, 0))));
await test("gaan zitten; niet een ander neerzetten, wegsturen of twee plaatsen", async () => {
  for (let i = 0; i < 4; i++) await mag(zit(U[i], i));
  await magNiet(zit("a", 1)); await magNiet(updateDoc(T("k"), { "seats.1": { uid: "x", n: "x" } })); await magNiet(updateDoc(T("k"), { "seats.1": deleteField() })); await magNiet(zit("x", 1)); await magNiet(updateDoc(T("a"), { "seats.4": { uid: "a", n: "a" } }));
});
await test("opstaan en van plaats wisselen", async () => { await mag(updateDoc(T("d"), { "seats.3": deleteField(), lastActive: "" })); await mag(zit("d", 3)); });
await test("instellingen door leden, code alleen door eigenaar", async () => { await mag(updateDoc(T("b"), { "settings.rounds": 4, lastActive: "" })); await magNiet(updateDoc(T("b"), { code: "x" })); await magNiet(updateDoc(T("b"), { owner: "b" })); await magNiet(updateDoc(T("x"), { name: "x" })); });
await test("kijker kan geen potje beginnen, speler wel", async () => { await magNiet(zet("k", () => nieuwPotje(DEFAULT_SETTINGS, 0))); await mag(zet("b", () => nieuwPotje({ ...DEFAULT_SETTINGS, rounds: 2, troef: "passen", verzaken: "melden" }, 0))); });
await test("alleen de deler deelt", async () => { const s = await lees("b"); await magNiet(zet("b", () => deel(s, 0))); await magNiet(setDoc(HA("b", 1), { ronde: "z", cards: [] })); await mag(zet("a", x => deel(x, 0))); });
await test("iedereen leest alleen de eigen hand", async () => { for (let i = 0; i < 4; i++) for (let s = 0; s < 4; s++) await (i === s ? mag : magNiet)(getDoc(HA(U[i], s))); await magNiet(getDoc(HA("k", 0))); await magNiet(getDoc(HA("x", 0))); await magNiet(getDocs(collection(db.a, "tafels/t1/handen"))); });
await test("na het delen verandert niemand handen", async () => { for (const u of U) await magNiet(setDoc(HA(u, U.indexOf(u)), { ronde: "z", cards: ["SJ"] })); });
await test("niet-lid ziet het spel niet, kijker wel", async () => { await magNiet(getDoc(SP("x"))); await mag(getDoc(SP("k"))); });
await test("troef: niet voor je beurt, passen mag, uitslag blijft staan", async () => { const s = await lees("b"); await magNiet(setDoc(SP("c"), kiesTroef(s, 1, "H"))); await magNiet(setDoc(SP("b"), { ...kiesTroef(s, 1, "H"), rounds: [{ p: "w" }] })); await mag(zet("b", x => kiesTroef(x, 1, null))); await mag(zet("c", x => kiesTroef(x, 2, "H"))); });

const hand = async s => (await getDoc(HA(U[s], s))).data().cards;
await test("vals spelen wordt geweigerd", async () => {
  const s = await lees("b"), h = await hand(1), ander = await hand(2);
  await magNiet(setDoc(SP("c"), { ...s, plays: [ander[0]], turn: 2 }));                     // voor je beurt
  await magNiet(setDoc(SP("b"), { ...s, plays: [ander[0]], turn: 2 }));                     // kaart van een ander
  await magNiet(setDoc(SP("b"), { ...s, plays: [h[0], h[1]], turn: 2 }));                   // twee kaarten
  await magNiet(setDoc(SP("b"), { ...s, plays: [h[0]], turn: 2, trump: "S" }));             // troef wijzigen
  await magNiet(setDoc(SP("b"), { ...s, plays: [h[0]], turn: 2, rounds: [{ p: "z" }] }));   // stand wijzigen
  await magNiet(setDoc(SP("b"), { ...s, phase: "einde" }));
});
async function speelRonde() {
  for (;;) {
    const s = await lees("k"); if (s.phase !== "spelen") return s;
    const i = s.turn, h = await hand(i), over = h.filter(c => !s.plays.includes(c)), kaart = over[Math.floor(Math.random() * over.length)];
    if (s.plays.length === 5) await magNiet(setDoc(SP(U[i]), { ...s, plays: ["H7", ...s.plays.slice(1), kaart].map((c, j) => (j === 0 ? (s.plays[0] === "H7" ? "H8" : "H7") : c)) }));   // geschiedenis herschrijven
    if (s.plays.length === 9) { const oud = h.find(c => s.plays.includes(c)); await magNiet(setDoc(SP(U[i]), { ...s, plays: [...s.plays, oud] })); }      // kaart nog eens spelen
    await mag(zet(U[i], x => { const n = speelKaart(x, i, kaart, h); return n.phase === "einde" ? { spel: n, potje: { id: n.potje, doc: gameDoc(n.rounds, n.set, { w: "w", z: "z" }, "") } } : n; }));
  }
}
await test("ronde 1 helemaal spelen", async () => { const s = await speelRonde(); if (s.phase !== "delen" || s.rounds.length !== 1) throw Error(s.phase); });
await test("verzaken melden: spelers wel, kijker niet, geen extra ronde", async () => { const s = await lees("b"); await magNiet(setDoc(SP("k"), { ...s, rounds: [{ ...s.rounds[0], v: "w" }] })); await magNiet(setDoc(SP("b"), { ...s, rounds: [...s.rounds, s.rounds[0]] })); const v = verzakingen(s)[0]; if (v) await mag(zet(U[(v.seat + 1) % 4], x => meldVerzaken(x, (v.seat + 1) % 4))); else console.log("     (deze keer niet verzaakt)"); });
await test("ronde 2 en einde, met opgeslagen potje", async () => { await mag(zet("b", x => deel(x, 1))); await mag(zet("c", x => kiesTroef(x, 2, "S"))); const s = await speelRonde(); if (s.phase !== "einde") throw Error(s.phase); await mag(getDoc(PO("k", s.potje))); await mag(getDocs(collection(db.k, "tafels/t1/potjes"))); await magNiet(getDocs(collection(db.x, "tafels/t1/potjes"))); await magNiet(setDoc(PO("k", "nep"), {})); });
await test("nieuw potje door een speler, niet door een kijker", async () => { const s = await lees("b"); await magNiet(setDoc(SP("k"), nieuwPotje(s.set, 2))); await mag(zet("d", x => nieuwPotje({ ...x.set, troef: "draaien" }, x.dealer))); });
await test("plaats overnemen: nieuwe telefoon leest de hand, oude niet meer", async () => { const s = await lees("a"); await mag(zet(U[s.turn], x => deel(x, s.turn))); await mag(zit("k", 3)); await mag(getDoc(HA("k", 3))); await magNiet(getDoc(HA("d", 3))); });
await test("troef draaien: twee keer rond passen en dan verplicht gaan", async () => { const wie = ["a", "b", "c", "k"]; for (let i = 0; i < 8; i++) { const s = await lees("a"); await magNiet(setDoc(SP(wie[(s.turn + 1) % 4]), kiesTroef(s, s.turn, null))); await mag(zet(wie[s.turn], x => kiesTroef(x, s.turn, null))); } const s = await lees("a"); if (s.gedraaid.length !== 3) throw Error("gedraaid " + s.gedraaid); await mag(zet(wie[s.turn], x => kiesTroef(x, s.turn, s.gedraaid[2][0]))); });
await test("vertrekken maakt je plaats vrij; je mag niet blijven zitten of een ander meenemen", async () => { await magNiet(updateDoc(T("k"), { "members.k": deleteField() })); await magNiet(updateDoc(T("k"), { "members.k": deleteField(), "seats.3": deleteField(), "members.b": deleteField() })); await mag(updateDoc(T("k"), { "members.k": deleteField(), "seats.3": deleteField() })); await magNiet(getDoc(T("k"))); });
await test("tafel wissen: alleen de eigenaar, alles in één keer", async () => {
  await magNiet(deleteDoc(T("b"))); await magNiet(deleteDoc(SP("b")));
  const p = await getDocs(collection(db.a, "tafels/t1/potjes")); let b = writeBatch(db.a); p.docs.forEach(d => b.delete(d.ref)); await mag(b.commit());
  b = writeBatch(db.a); for (let i = 0; i < 4; i++) b.delete(HA("a", i)); b.delete(SP("a")); b.delete(T("a")); await mag(b.commit());
});
await test("andere verzamelingen blijven dicht", () => magNiet(getDoc(doc(db.a, "groups/g1"))));
console.log(`\n${goed} goed, ${fout} fout`);
await env.cleanup(); process.exit(fout ? 1 : 0);
