import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, totalsOf } from "../telling.js";
import { nieuwPotje, deel, kiesTroef, speelKaart, magPassen } from "../spel.js";
import { naspelen, toegestaan } from "../kaarten.js";
import { kiest, kiestKaart } from "../robot.js";
const kies = l => l[Math.floor(Math.random() * l.length)];
for (const variant of ["amsterdams", "rotterdams"]) for (const troef of ["draaien", "passen", "verplicht"])
  test(`robots spelen geldig en beter dan willekeurig: ${variant}, ${troef}`, () => {
    let w = 0, z = 0;
    for (let g = 0; g < 40; g++) {
      let s = nieuwPotje({ ...DEFAULT_SETTINGS, variant, troef, rounds: 8 }, g % 4);
      while (s.phase !== "einde") {
        const d = deel(s, s.turn); s = d.spel;
        while (s.phase === "bieden") s = kiesTroef(s, s.turn, s.turn % 2 === 0 ? kiest(s, d.handen[s.turn].cards) : magPassen(s) ? null : s.gedraaid.at(-1)?.[0] || kies(["S", "H", "C", "D"]));
        while (s.phase === "spelen") {
          const h = d.handen[s.turn].cards, over = h.filter(c => !s.plays.includes(c));
          s = speelKaart(s, s.turn, s.turn % 2 === 0 ? kiestKaart(s, s.turn, h) : kies(toegestaan(over, naspelen(s).slag, s.trump, variant, s.turn)), h);
        }
      }
      const t = totalsOf(s.rounds, s.set); w += t.w; z += t.z;
    }
    console.log(variant, troef, w, z);
    assert.ok(w > z * 1.2, w + " tegen " + z);
  });
