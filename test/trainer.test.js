import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, score } from "../telling.js";
import { nieuwPotje, deel, kiesTroef, speelKaart } from "../spel.js";
import { naspelen, toegestaan, team } from "../kaarten.js";
import { kiest, kiestKaart } from "../robot.js";
import { adviesNu, uitgesloten, kennis, keuzesVan, oordeel, uitlegBod, uitlegKaart, onthoud, opties } from "../trainer.js";
const naam = s => ["Jij", "Anouk", "Piet", "Marieke"][s];
function ronde(set, deler, kies0) {
  const d = deel(nieuwPotje({ ...DEFAULT_SETTINGS, ...set }, deler), deler), log = []; let s = d.spel;
  const rest = p => d.handen[p].cards.filter(c => !s.plays.includes(c));
  while (s.phase === "bieden") { const p = s.turn, v = p === 0 && kies0 ? kies0(s, rest(0)) : kiest(s, d.handen[p].cards); if (p === 0) log.push([s, rest(0), v]); s = kiesTroef(s, p, v); }
  while (s.phase === "spelen") { const p = s.turn, v = p === 0 && kies0 ? kies0(s, rest(0)) : kiestKaart(s, p, d.handen[p].cards); if (p === 0) log.push([s, rest(0), v]); s = speelKaart(s, p, v, d.handen[p].cards); }
  return { s, d, log };
}
for (const variant of ["rotterdams", "amsterdams"]) for (const troef of ["draaien", "passen", "verplicht"])
  test(`trainer: afleidingen, terugkijken en uitleg kloppen (${variant}, ${troef})`, () => {
    for (let g = 0; g < 150; g++) {
      const { s, d, log } = ronde({ variant, troef }, g % 4);
      for (let n = 0; n < 32; n++) {   // nooit een kaart uitsluiten die iemand echt heeft
        const st = { ...s, phase: "spelen", plays: s.plays.slice(0, n) }, uit = uitgesloten(st);
        d.handen.forEach((h, p) => h.cards.forEach(c => { if (!st.plays.includes(c)) assert.ok(!uit[p].has(c), `${c} bij ${p}`); }));
      }
      const k = keuzesVan(s, 0); assert.equal(k.length, log.length);
      k.forEach((x, i) => {
        const [st, h, v] = log[i];
        assert.equal(x.gedaan, v); assert.deepEqual(x.hand.slice().sort(), h.slice().sort());
        for (const f of ["phase", "turn", "eerste", "trump", "gaat", "passes", "plays", "gedraaid"]) assert.deepEqual(x.stand[f], st[f], f);
        if (g < 8) {
          const a = adviesNu(st, h, 0, 6), b = adviesNu(x.stand, x.hand, 0, 6);
          assert.equal(a.beste, b.beste); assert.ok(opties(st, h, 0).includes(a.beste)); assert.equal(oordeel(x, { ...a, keuzes: a.keuzes }).oordeel !== undefined, true);
          const t = st.phase === "bieden" ? uitlegBod(st, h, a) : uitlegKaart(st, h, 0, a.beste, naam) + " " + onthoud(st, h, 0, naam);
          assert.ok(t.length > 10 && !/undefined|NaN|null/.test(t), t);
        }
      });
    }
  });
test("trainer: het advies kijkt niet in andermans kaarten", () => {
  const { log } = ronde({}, 0);
  for (const [st, h] of log) assert.deepEqual(adviesNu(st, h, 0, 5), adviesNu(JSON.parse(JSON.stringify(st)), h.slice(), 0, 5));
});
test("trainer: uitleg noemt roem als reden", () => {
  const set = { ...DEFAULT_SETTINGS }, stand = plays => ({ ronde: "x", phase: "spelen", trump: "D", gaat: 3, eerste: 3, turn: 0, passes: 2, gedraaid: ["D3"], plays, rounds: [], set });
  assert.match(uitlegKaart(stand(["DJ"]), ["DA", "DT", "S9", "S8", "HT", "H8", "H7", "C8"], 0, "DA", naam), /ruiten 10 .*roem/);
  assert.match(uitlegKaart({ ...stand(["S8", "ST", "SJ"]), eerste: 1 }, ["SA", "S9", "H7", "H8", "C7", "C8", "CK", "HK"], 0, "S9", naam), /Piet|roem/);
});
test("trainer: wat de uitleg over de slag belooft, klopt voor het team", () => {
  const tel = { zeker: 0, zij: 0, maat: 0 };
  for (const variant of ["rotterdams", "amsterdams"]) for (let g = 0; g < 700; g++) {
    const { s, log } = ronde({ variant }, g % 4), n = naspelen(s);
    for (const [st, h, v] of log) {
      if (st.phase !== "spelen") continue;
      const nr = st.plays.length >> 2, wij = team(n.slagen[nr].winnaar) === "w", niv = 1 + (g + nr) % 7, t = uitlegKaart(st, h, 0, v, naam, niv), over = /jij gaat eroverheen/.test(t);
      assert.ok(!/voor jou\b|lig(t|gen) (nu |hiermee )?voor|lag al voor|kunt deze slag niet winnen|undefined/.test(t), t);
      if (/zeker voor jullie|niet meer overheen|slag is voor (jullie|Piet)/.test(t)) { tel.zeker++; assert.ok(wij, t); }
      if (/Deze slag is voor de tegenpartij/.test(t)) { tel.zij++; assert.ok(!wij, t); }
      if (/Piet moet/.test(t)) { tel.maat++; assert.equal(st.plays.length % 4, 1, t); }
      if (over) assert.ok(st.plays.length % 4 >= 2);
      const o = onthoud(st, h, 0, naam, niv); assert.ok(!/undefined/.test(o), o);
    }
  }
  assert.ok(tel.zeker > 100 && tel.zij > 100 && tel.maat > 20, JSON.stringify(tel));
});
test("trainer: een lager niveau weet niet meer dan het zegt", () => {
  let gezien = 0;
  for (let g = 0; g < 250; g++) {
    const { s, d, log } = ronde({}, g % 4), T = s.trump;
    for (const [st, h] of log) {
      if (st.phase !== "spelen" || st.plays.length < 4) continue;
      const buiten = d.handen.slice(1).flatMap(x => x.cards).filter(c => !st.plays.includes(c));
      for (let v = 1; v <= 7; v++) {
        const k = kennis(st, h, 0, v); assert.ok(buiten.every(c => k.elders.includes(c)) && k.zeker.every(c => buiten.includes(c)));
        d.handen.forEach((x, p) => x.cards.forEach(c => assert.ok(st.plays.includes(c) || !k.uit[p].has(c))));
        if (v === 1) assert.equal(k.aantal, null); if (v < 3) assert.equal(k.zeker.length, 0); if (v < 5) assert.ok(k.uit.every(u => !u.size));
        if (v === 7) assert.equal(k.elders.length, buiten.length);
      }
      // Ruil een oude, waardeloze bijkaart met een die nog in het spel is: dat mag niets uitmaken voor wie die kaart niet bijhoudt
      const oud = st.plays.length >> 2 << 2, i = st.plays.findIndex((c, i) => i < oud && c[0] !== T && "789".includes(c[1]) && !d.handen[0].cards.includes(c)), c = st.plays[i];
      const e = c && buiten.find(x => x[0] === c[0] && "789".includes(x[1])); if (!e || gezien > 60) continue;
      const plays = st.plays.slice(); plays[i] = e; const st2 = { ...st, plays }, n1 = naspelen(st), n2 = naspelen(st2);
      if (JSON.stringify([n1.pts, n1.roem, n1.turn, n1.slagen.map(x => x.winnaar)]) !== JSON.stringify([n2.pts, n2.roem, n2.turn, n2.slagen.map(x => x.winnaar)])) continue;
      gezien++;
      for (const v of [1, 2, 3, 4, 5, 6]) {
        const gelijk = JSON.stringify(kennis(st, h, 0, v).zeker) === JSON.stringify(kennis(st2, h, 0, v).zeker);   // vanaf niveau 4 kan het juist de hoogste kaart zijn
        assert.ok(gelijk || v > 3); if (!gelijk) continue;
        const a = adviesNu(st, h, 0, 12, v); assert.deepEqual(a, adviesNu(st2, h, 0, 12, v));
        assert.equal(uitlegKaart(st, h, 0, a.beste, naam, v) + onthoud(st, h, 0, naam, v), uitlegKaart(st2, h, 0, a.beste, naam, v) + onthoud(st2, h, 0, naam, v));
      }
    }
  }
  assert.ok(gezien > 40, gezien);
});
export { ronde };
