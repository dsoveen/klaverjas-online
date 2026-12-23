import test from "node:test";
import assert from "node:assert/strict";
import { toegestaan, roemVan, winnaar, naspelen, verzakingen, schud, sorteer, alleKaarten, punten, team } from "../kaarten.js";
import { score, totalsOf, DEFAULT_SETTINGS } from "../telling.js";
import { nieuwPotje, deel, kiesTroef, speelKaart, magPassen, meldVerzaken, kanMelden, SpelFout } from "../spel.js";

const slag = (leider, ...k) => k.map((card, i) => ({ seat: (leider + i) % 4, card }));
const gelijk = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());
const A = "amsterdams", R = "rotterdams";

test("spel bevat 32 kaarten en 152 punten", () => {
  assert.equal(new Set(schud()).size, 32);
  assert.equal(alleKaarten().reduce((s, c) => s + punten(c, "H"), 0), 152);
});
test("bekennen is verplicht", () => { for (const v of [A, R]) gelijk(toegestaan(["H7", "HA", "SJ"], slag(0, "H9"), "S", v, 1), ["H7", "HA"]); });
test("troef gevraagd: over als het kan, ook boven je maat", () => {
  for (const v of [A, R]) {
    gelijk(toegestaan(["S7", "SJ", "HA"], slag(0, "SA", "S8"), "S", v, 2), ["SJ"]);
    gelijk(toegestaan(["S7", "S8", "HA"], slag(0, "SA"), "S", v, 1), ["S7", "S8"]);
    gelijk(toegestaan(["H7", "HA"], slag(0, "SA"), "S", v, 1), ["H7", "HA"]);
  }
});
test("slag aan de maat: Amsterdams vrij, Rotterdams troeven", () => {
  const h = ["S7", "C8"], s = slag(0, "HA", "H7");
  gelijk(toegestaan(h, s, "S", A, 2), ["S7", "C8"]);
  gelijk(toegestaan(h, s, "S", R, 2), ["S7"]);
});
test("slag aan de tegenpartij: beide troeven", () => { for (const v of [A, R]) gelijk(toegestaan(["S7", "C8"], slag(0, "HA"), "S", v, 1), ["S7"]); });
test("ondertroeven: Rotterdams moet, Amsterdams mag niet", () => {
  const s = slag(0, "HA", "SJ");
  gelijk(toegestaan(["S7", "C8"], s, "S", R, 2), ["S7"]);
  gelijk(toegestaan(["S7", "C8"], s, "S", A, 2), ["C8"]);
  gelijk(toegestaan(["S7", "S8"], s, "S", A, 2), ["S7", "S8"]);
  gelijk(toegestaan(["S7", "SJ", "C8"], slag(0, "HA", "H7", "S9"), "S", A, 3), ["SJ"]);
});
test("Amsterdams: maat heeft getroefd, dan niet ondertroeven", () => gelijk(toegestaan(["S7", "SJ", "C8"], slag(0, "HA", "S9", "H7"), "S", A, 3), ["SJ", "C8"]));
test("winnaar", () => {
  assert.equal(winnaar(slag(1, "HT", "HA", "S7", "HK"), "S"), 3);
  assert.equal(winnaar(slag(1, "HT", "HK", "CA", "H9"), "S"), 1);
  assert.equal(winnaar(slag(0, "SA", "S9", "SJ", "ST"), "S"), 2);
});
test("roem", () => {
  assert.equal(roemVan(["H7", "H8", "H9", "CA"], "S"), 20);
  assert.equal(roemVan(["H7", "H9", "H8", "HT"], "S"), 50);
  assert.equal(roemVan(["SK", "SQ", "H8", "HT"], "S"), 20);
  assert.equal(roemVan(["SK", "SQ", "SJ", "HT"], "S"), 40);
  assert.equal(roemVan(["SK", "SQ", "SJ", "ST"], "S"), 70);
  assert.equal(roemVan(["HK", "HQ", "H8", "HT"], "S"), 0);
  assert.equal(roemVan(["HA", "SA", "CA", "DA"], "S"), 100);
  assert.equal(roemVan(["HJ", "SJ", "CJ", "DJ"], "S"), 200);
  assert.equal(roemVan(["HJ", "SJ", "CJ", "DJ"], "S", 100), 100);
});
test("telling: nat, gehaald, pit, verzaken", () => {
  const r = x => ({ p: "w", w: 81, z: 81, rw: 0, rz: 0, v: null, ...x });
  assert.deepEqual(score(r()), { w: 0, z: 162, flag: "nat", who: "w" });
  assert.deepEqual(score(r({ w: 82, z: 80 })), { w: 82, z: 80, flag: null });
  assert.deepEqual(score(r({ w: 90, z: 72, rz: 20 })), { w: 0, z: 182, flag: "nat", who: "w" });
  assert.equal(score(r({ w: 162, z: 0, rw: 20, tw: 8, tz: 0 })).w, 282);
  assert.equal(score(r({ w: 0, z: 162, tw: 0, tz: 8 })).z, 262);
  assert.equal(score(r({ w: 162, z: 0, tw: 7, tz: 1 })).w, 162);
  assert.deepEqual(score(r({ w: 0, z: 162, tw: 1, tz: 7 })), { w: 0, z: 162, flag: "nat", who: "w" });
  assert.equal(score(r({ v: "w", rw: 20, rz: 50 })).z, 232);
  assert.equal(score(r({ v: "w", rw: 20, rz: 50 }), { verzRoem: "eigen" }).z, 212);
});
test("passen: na vier keer moet voorhand", () => {
  let s = deel(nieuwPotje({ ...DEFAULT_SETTINGS, troef: "passen" }, 3), 3).spel;
  assert.equal(s.turn, 0);
  for (let i = 0; i < 4; i++) s = kiesTroef(s, i, null);
  assert.equal(s.turn, 0); assert.equal(magPassen(s), false);
  assert.throws(() => kiesTroef(s, 0, null), SpelFout);
  s = kiesTroef(s, 0, "H"); assert.equal(s.phase, "spelen");
});
test("draaien: twee keer rond passen, dan moet voorhand op de derde kleur", () => {
  for (let i = 0; i < 300; i++) {
    let s = deel(nieuwPotje({ ...DEFAULT_SETTINGS, troef: "draaien" }, 1), 1).spel;
    for (let n = 1; n <= 2; n++) for (let j = 0; j < 4; j++) {
      assert.equal(s.gedraaid.length, n); assert.equal(s.turn, (2 + j) % 4); assert.ok(magPassen(s));
      const ander = ["S", "H", "C", "D"].find(k => k !== s.gedraaid.at(-1)[0]);
      assert.throws(() => kiesTroef(s, s.turn, ander), SpelFout);
      const g = kiesTroef(s, s.turn, s.gedraaid.at(-1)[0]); assert.equal(g.phase, "spelen"); assert.equal(g.gaat, s.turn); assert.equal(g.turn, 2);
      s = kiesTroef(s, s.turn, null);
    }
    assert.equal(s.gedraaid.length, 3); assert.equal(new Set(s.gedraaid).size, 3); assert.ok(s.gedraaid.every(c => /^[SHCD][2-6]$/.test(c)));
    assert.equal(s.turn, 2); assert.equal(magPassen(s), false); assert.throws(() => kiesTroef(s, 2, null), SpelFout);
    s = kiesTroef(s, 2, s.gedraaid[2][0]); assert.equal(s.trump, s.gedraaid[2][0]); assert.equal(s.gaat, 2);
  }
});
test("verplicht: passen kan niet, en alleen wie aan de beurt is mag iets doen", () => {
  const p = nieuwPotje({ ...DEFAULT_SETTINGS, troef: "verplicht" }, 0);
  assert.throws(() => deel(p, 1), SpelFout);
  const s = deel(p, 0).spel;
  assert.throws(() => kiesTroef(s, 1, null), SpelFout);
  assert.throws(() => kiesTroef(s, 2, "H"), SpelFout);
});

for (const variant of [A, R]) for (const troef of ["verplicht", "passen", "draaien"]) for (const verzaken of ["app", "melden"])
  test(`willekeurige potjes: ${variant}, ${troef}, ${verzaken}`, () => {
    const kies = l => l[Math.floor(Math.random() * l.length)];
    for (let g = 0; g < 25; g++) {
      let s = nieuwPotje({ ...DEFAULT_SETTINGS, variant, troef, verzaken, rounds: 8 }, kies([0, 1, 2, 3])), deler = s.dealer, n = 0;
      while (s.phase !== "einde") {
        assert.equal(s.turn, (deler + n) % 4);
        const d = deel(s, s.turn); s = d.spel;
        while (s.phase === "bieden") s = kiesTroef(s, s.turn, magPassen(s) && Math.random() < .7 ? null : s.gedraaid.length ? s.gedraaid.at(-1)[0] : kies(["S", "H", "C", "D"]));
        while (s.phase === "spelen") {
          const seat = s.turn, over = d.handen[seat].cards.filter(c => !s.plays.includes(c));
          const mag = toegestaan(over, naspelen(s).slag, s.trump, variant, seat);
          assert.ok(mag.length > 0);
          const fout = over.filter(c => !mag.includes(c));
          if (verzaken === "app" && fout.length) assert.throws(() => speelKaart(s, seat, fout[0], d.handen[seat].cards), SpelFout);
          s = speelKaart(s, seat, kies(verzaken === "app" ? mag : over), d.handen[seat].cards);
        }
        n++;
        const r = s.rounds.at(-1);
        assert.equal(r.w + r.z, 162); assert.equal(r.tw + r.tz, 8);
        const v = verzakingen(s);
        if (verzaken === "app") { assert.equal(v.length, 0); assert.equal(kanMelden(s), false); }
        else {
          const zFout = v.some(x => team(x.seat) === "z");
          if (zFout) assert.equal(meldVerzaken(s, 0).rounds.at(-1).v, "z"); else assert.throws(() => meldVerzaken(s, 0), SpelFout);
        }
      }
      assert.equal(s.rounds.length, 8);
      const t = totalsOf(s.rounds, s.set); assert.ok(t.w + t.z >= 8 * 162);
    }
  });
test("sorteren houdt alle kaarten", () => { for (let i = 0; i < 200; i++) { const h = schud().slice(0, 8); gelijk(sorteer(h, "H"), h); } });
