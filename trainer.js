// Trainer voor de oefenmodus: tips tijdens het spelen en een evaluatie achteraf.
// Werkwijze: verdeel de kaarten die je niet ziet vele keren over de anderen, passend bij wat er al is gebeurd,
// speel elke keuze daarmee uit zoals de robots spelen, en vergelijk het gemiddelde rondeverschil.
// Alles telt voor het team: het gaat om wij min zij, en ook de uitleg gaat uit van jou en je maat samen.
// Er wordt nooit gekeken naar kaarten die de speler niet kan kennen. Zelfde situatie = zelfde advies (vast toeval).
import { KLEUREN, KLEURNAAM, team, punten, verslaat, winnaar, toegestaan, roemVan, naspelen, alleKaarten, kaartnaam, WAARDENAAM } from "./kaarten.js";
import { score } from "./telling.js";
import { magPassen } from "./spel.js";
import { sterkte, kiest, kiesUit } from "./robot.js";

const ALLE = alleKaarten();
export const AANTAL = 300;               // aantal verdelingen per advies
const KLEIN = 8, GROOT = 25;             // puntenverschil: tot KLEIN is het even goed, vanaf GROOT een echte misser

function toeval(tekst) {
  let h = 1779033703;
  for (let i = 0; i < tekst.length; i++) h = Math.imul(h ^ tekst.charCodeAt(i), 3432918353), h = h << 13 | h >>> 19;
  return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Wat is af te leiden uit de gespeelde kaarten? Per plaats de kaarten die daar niet meer kunnen zitten.
export function uitgesloten(spel) {
  const n = naspelen(spel), T = spel.trump, uit = [new Set(), new Set(), new Set(), new Set()];
  n.slagen.map(s => s.kaarten).concat([n.slag]).forEach(slag => slag.forEach((x, i) => {
    if (!i) return;
    const voor = slag.slice(0, i), g = voor[0].card[0], c = x.card, weg = f => ALLE.forEach(k => f(k) && uit[x.seat].add(k));
    const top = voor.map(y => y.card).filter(k => k[0] === T).reduce((a, k) => (!a || verslaat(k, a, T, T) ? k : a), null);
    const hoger = k => k[0] === T && (!top || verslaat(k, top, T, T));
    if (c[0] !== g) weg(k => k[0] === g);
    if (c[0] === T) { if (top && !hoger(c)) weg(hoger); }
    else if (g !== T && c[0] !== g) {
      if (spel.set.variant === "rotterdams") weg(k => k[0] === T);
      else if (team(winnaar(voor, T)) !== team(x.seat)) weg(hoger);
    }
  }));
  return uit;
}

// Wie paste, is vermoedelijk zwak; wie vrijwillig ging, sterk. Telt hoe vaak een verdeling daar niet bij past.
function vreemd(spel, vol, ik) {
  let n = 0;
  const draaien = spel.set.troef === "draaien", past = (s, i) => (draaien ? sterkte(vol[s], spel.gedraaid[i][0]) >= 5 : KLEUREN.some(k => sterkte(vol[s], k) >= 5));
  const laatste = draaien ? spel.gedraaid.length - 1 : 0;
  for (let i = 0; i <= laatste; i++) for (let s = 0; s < 4; s++) if (s !== ik && (i < laatste || (s - spel.eerste + 4) % 4 < spel.passes) && past(s, i)) n++;
  if (spel.gaat !== null && spel.gaat !== ik && magPassen({ ...spel, phase: "bieden" }) && sterkte(vol[spel.gaat], spel.trump) < 5) n++;
  return n;
}

// Wat houdt de speler bij? Tips en nabespreking gebruiken nooit meer dan dit.
// De volgorde volgt uit metingen: elk niveau voegt één ding toe dat merkbaar betere keuzes geeft (verlies per ronde
// ten opzichte van alles weten ongeveer 14, 12, 12, 8, 5, 2 en 0 punten). Azen en tienen apart onthouden leverde weinig op.
export const NIVEAUS = { 1: "Niks, ik speel op vuistregels", 2: "Hoeveel troeven er nog in het spel zijn", 3: "Ook welke troeven dat zijn", 4: "Ook de hoogste kaart van elke kleur", 5: "Ook wie een kleur of troef niet meer heeft", 6: "Ook hoeveel kaarten er per kleur nog zijn", 7: "Alles, elke kaart" };
// Onderdelen: n aantal troeven, t welke troeven, l wie geen troef heeft, z azen, h tienen, k wie een kleur niet heeft,
// b de hoogste kaart per kleur, c hoeveel kaarten per kleur, p wie paste of ging, a alle kaarten, o wie niet kon overtroeven
const ALLES = "ntlzhkbcpao", WEET = { 1: "", 2: "n", 3: "nt", 4: "ntb", 5: "ntblk", 6: "ntblkc", 7: ALLES };
const weetjes = niveau => (typeof niveau === "string" ? niveau : WEET[niveau]);
// zeker: kaarten waarvan de speler weet dat ze nog bij de anderen zitten; elders: alles wat daar volgens hem nog kan zitten.
// In de eerste slag ligt alles wat gespeeld is nog op tafel, dus dan is er niets te onthouden.
export function kennis(spel, hand, ik, niveau = 7) {
  const T = spel.trump, n = naspelen(spel), w = spel.plays.length < 4 ? ALLES : weetjes(niveau), weetik = x => w.includes(x), open = n.slag.map(x => x.card), eigen = n.slagen.map(s => s.kaarten.find(x => x.seat === ik).card);
  const echt = ALLE.filter(c => !spel.plays.includes(c) && !hand.includes(c)), kan = ALLE.filter(c => !hand.includes(c) && !open.includes(c) && !eigen.includes(c)), troeven = echt.filter(c => c[0] === T);
  const top = weetik("b") ? KLEUREN.filter(k => k !== T).map(k => echt.filter(c => c[0] === k).reduce((a, c) => (!a || verslaat(c, a, k, T) ? c : a), null)) : [];
  const teHoog = c => weetik("b") && c[0] !== T && !top.some(t => t && t[0] === c[0] && (t === c || verslaat(t, c, c[0], T)));   // hoger dan de hoogste die er nog is
  const weet = c => weetik("a") || top.includes(c) || teHoog(c) || (c[0] === T ? weetik("t") : (c[1] === "A" && weetik("z")) || (c[1] === "T" && weetik("h")));
  const zeker = echt.filter(weet), aantal = weetik("n") ? troeven.length : null;
  const tel = Object.fromEntries(KLEUREN.map(k => [k, weetik(k === T ? "n" : "c") ? echt.filter(c => c[0] === k).length : null]));
  const misschien = kan.filter(c => !weet(c) && tel[c[0]] !== 0);
  const leeg = (u, k) => ALLE.every(c => c[0] !== k || u.has(c));
  const vol = uitgesloten(spel), uit = weetik("o") ? vol : vol.map((u, s) => new Set(s === ik ? [] : KLEUREN.filter(k => weetik(k === T ? "l" : "k") && leeg(u, k)).flatMap(k => ALLE.filter(c => c[0] === k))));
  return { weetik, n, uit, zeker, misschien, elders: zeker.concat(misschien), tel, aantal, totaal: echt.length };
}

function verdeler(spel, hand, ik, rnd, niveau) {
  const T = spel.trump, { weetik, n, uit, zeker, misschien, tel, totaal } = kennis(spel, hand, ik, niveau), gespeeld = [[], [], [], []], anderen = [0, 1, 2, 3].filter(s => s !== ik);
  n.slagen.map(s => s.kaarten).concat([n.slag]).forEach(sl => sl.forEach(x => gespeeld[x.seat].push(x.card)));
  const trek = (l, k) => l.map(c => [rnd(), c]).sort((a, b) => a[0] - b[0]).slice(0, k).map(x => x[1]);
  // Welke kaarten zijn er nog? Wat de speler niet heeft bijgehouden, wordt geloot.
  const buiten = () => {
    if (weetik("a")) return zeker;
    const uitKleur = KLEUREN.filter(k => tel[k] !== null).flatMap(k => trek(misschien.filter(c => c[0] === k), tel[k] - zeker.filter(c => c[0] === k).length));
    return zeker.concat(uitKleur, trek(misschien.filter(c => tel[c[0]] === null), totaal - zeker.length - uitKleur.length));
  };
  const eens = streng => {
    const h = [[], [], [], []], vrij = gespeeld.map(l => 8 - l.length); h[ik] = hand.slice();
    const kan = c => (streng ? anderen.filter(s => !uit[s].has(c)) : anderen);
    const rij = buiten().map(c => [c, kan(c).length, rnd()]).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    for (const [c] of rij) {
      const o = kan(c).filter(s => vrij[s] > 0); if (!o.length) return null;
      let r = rnd() * o.reduce((t, s) => t + vrij[s], 0), s = o[0];
      for (const x of o) { s = x; r -= vrij[x]; if (r < 0) break; }
      h[s].push(c); vrij[s]--;
    }
    return h;
  };
  return () => {
    let beste = null, min = 99;
    for (let i = 0; i < 60 && min; i++) {
      const h = eens(true); if (!h) continue;
      if (!weetik("p")) return h;
      // Wie niet alle kaarten onthoudt, kan alleen van de resterende kaarten zeggen of ze bij een pas horen
      const v = weetik("a") ? vreemd(spel, h.map((l, s) => l.concat(gespeeld[s])), ik) : vreemd({ ...spel, gaat: null }, h, ik);
      if (v < min) { min = v; beste = h; }
      if (i > 10 && beste) break;
    }
    while (!beste) beste = eens(false);
    return beste;
  };
}

// Speelt een ronde uit met de robots en geeft de ronde terug. eerst: de kaart die nu wordt gespeeld
function speelUit(spel, n, handen, eerst) {
  const h = handen.map(l => l.slice()), over = new Set(handen.flat()), weg = new Set(ALLE.filter(c => !over.has(c))), pts = { w: 0, z: 0 }, roem = { ...n.roem }, aantal = { ...n.aantal };
  let slag = n.slag.slice(), nr = n.slagen.length, beurt = n.turn;
  while (nr < 8) {
    const c = eerst || kiesUit(spel, slag, beurt, h[beurt], weg); eerst = null;
    h[beurt].splice(h[beurt].indexOf(c), 1); weg.add(c); slag.push({ seat: beurt, card: c }); beurt = (beurt + 1) % 4;
    if (slag.length < 4) continue;
    const w = winnaar(slag, spel.trump), t = team(w); nr++;
    pts[t] += slag.reduce((s, x) => s + punten(x.card, spel.trump), 0) + (nr === 8 ? 10 : 0);
    roem[t] += roemVan(slag.map(x => x.card), spel.trump, spel.set.boeren); aantal[t]++;
    beurt = w; slag = [];
  }
  // De stand staat op het scherm, dus wat er nog te halen valt is bekend. Bij gelote kaarten klopt de som niet precies: naar rato verdelen.
  const rest = 162 - n.pts.w - n.pts.z, som = pts.w + pts.z, w = n.pts.w + (som ? Math.round(pts.w * rest / som) : 0);
  return { p: team(spel.gaat), w, z: 162 - w, rw: roem.w, rz: roem.z, tw: aantal.w, tz: aantal.z, v: null, trump: spel.trump, gaat: spel.gaat };
}
// Speelt het bieden uit vanaf een bod
function biedUit(spel, handen, bod, rnd) {
  let s = spel;
  for (;;) {
    if (bod === undefined) bod = kiest(s, handen[s.turn]);
    if (bod !== null) return { ...s, phase: "spelen", trump: bod, gaat: s.turn, turn: s.eerste };
    if (s.set.troef === "draaien" && s.passes === 3) {
      const rest = KLEUREN.flatMap(k => [..."23456"].map(w => k + w)).filter(c => !s.gedraaid.includes(c));
      s = { ...s, passes: 0, gedraaid: s.gedraaid.concat(rest[Math.floor(rnd() * rest.length)]), turn: s.eerste };
    } else s = { ...s, passes: s.passes + 1, turn: (s.turn + 1) % 4 };
    bod = undefined;
  }
}

export const opties = (spel, hand, ik) => spel.phase === "bieden"
  ? (spel.set.troef === "draaien" ? [spel.gedraaid[spel.gedraaid.length - 1][0]] : KLEUREN).concat(magPassen(spel) ? [null] : [])
  : toegestaan(hand, naspelen(spel).slag, spel.trump, spel.set.variant, ik);

const wegVolgens = (spel, hand, ik, niveau) => { const e = new Set(kennis(spel, hand, ik, niveau).elders); return new Set(ALLE.filter(c => !e.has(c) && !hand.includes(c))); };
// hand: de kaarten die de speler nu nog heeft. Geeft { beste, keuzes: [{ v, gem, verlies, oordeel, kans }] }
function* reken(spel, hand, ik, aantal, niveau) {
  hand = hand.slice().sort();   // de volgorde in de hand mag het advies niet veranderen
  const bieden = spel.phase === "bieden", mag = opties(spel, hand, ik), wij = team(ik), zij = wij === "w" ? "z" : "w";
  const voorkeur = mag.length === 1 ? mag[0] : bieden ? kiest(spel, hand) : kiesUit(spel, naspelen(spel).slag, ik, hand, wegVolgens(spel, hand, ik, niveau));
  if (mag.length === 1) return { beste: mag[0], gedwongen: true, keuzes: [{ v: mag[0], verlies: 0, oordeel: "goed" }] };
  const rnd = toeval(spel.ronde + "|" + spel.plays.length + "|" + spel.passes + "|" + (spel.gedraaid || []).join("") + "|" + ik), deel = verdeler(spel, hand, ik, rnd, niveau);
  const uit = mag.map(() => []), gehaald = mag.map(() => 0), n = naspelen(spel);
  for (let i = 0; i < aantal; i++) {
    const h = deel();
    mag.forEach((v, k) => {
      const s = bieden ? biedUit(spel, h, v, rnd) : spel, r = speelUit(s, bieden ? naspelen(s) : n, h, bieden ? null : v), p = score(r, spel.set);
      uit[k].push(p[wij] - p[zij]); if (p.flag !== "nat" && r.p === wij) gehaald[k]++;
    });
    yield i;
  }
  const gem = l => l.reduce((a, b) => a + b, 0) / l.length, g = uit.map(gem);
  const verschil = (a, b) => { const d = uit[a].map((x, i) => x - uit[b][i]), m = gem(d); return { m, se: Math.sqrt(gem(d.map(x => (x - m) ** 2)) / d.length) }; };
  const top = g.indexOf(Math.max(...g)), gelijk = k => { const { m, se } = verschil(top, k); return m < KLEIN || m < 2 * se; };
  const vk = mag.indexOf(voorkeur), beste = vk >= 0 && gelijk(vk) ? vk : top;   // bij gelijke stand de gewone zet: die is het best uit te leggen
  return { beste: mag[beste], gedwongen: false, keuzes: mag.map((v, k) => {
    const m = Math.max(0, g[beste] - g[k]);
    return { v, gem: g[k], verlies: Math.round(m), oordeel: k === beste || m < KLEIN || gelijk(k) ? "goed" : m < GROOT ? "beter" : "misser", kans: gehaald[k] / aantal };
  }) };
}
export function adviesNu(spel, hand, ik, aantal = AANTAL, niveau = 7) { const g = reken(spel, hand, ik, aantal, niveau); let x; do x = g.next(); while (!x.done); return x.value; }
// In stukjes, zodat het scherm blijft reageren
export async function advies(spel, hand, ik, niveau = 7, aantal = AANTAL) {
  const g = reken(spel, hand, ik, aantal, niveau);
  for (;;) {
    const t = Date.now(); let x;
    do x = g.next(); while (!x.done && Date.now() - t < 10);
    if (x.done) return x.value;
    await new Promise(r => setTimeout(r, 0));
  }
}

// ---------- Uitleg ----------
const en = l => (l.length > 1 ? l.slice(0, -1).join(", ") + " en " + l[l.length - 1] : l[0] || "");
const Hoofd = t => t.charAt(0).toUpperCase() + t.slice(1);
export function uitlegBod(spel, hand, adv) {
  const k = adv.beste, bied = k ?? (spel.set.troef === "draaien" ? spel.gedraaid[spel.gedraaid.length - 1][0] : KLEUREN.slice().sort((a, b) => sterkte(hand, b) - sterkte(hand, a))[0]);
  const tr = hand.filter(c => c[0] === bied), azen = hand.filter(c => c[0] !== bied && c[1] === "A").length, top = [["J", "de boer"], ["9", "de 9"], ["A", "de aas"]].filter(([w]) => tr.includes(bied + w)).map(x => x[1]);
  const heb = tr.length ? `${tr.length} ${tr.length === 1 ? "troef" : "troeven"}${top.length ? " met " + en(top) : ", zonder boer, 9 of aas"}` : "geen enkele troef";
  const ernaast = azen ? `${azen} ${azen === 1 ? "aas" : "azen"} ernaast` : "geen aas ernaast";
  const kans = adv.keuzes.find(x => x.v === bied)?.kans, pct = kans === undefined ? "" : ` Ga je, dan halen jullie het ${kans > .95 ? "bijna altijd" : kans < .05 ? "bijna nooit" : `in ongeveer ${Math.min(9, Math.max(1, Math.round(kans * 10)))} van de 10 keer`}.`;
  const zin = `In ${KLEURNAAM[bied]} heb je ${heb}, en ${ernaast}.`;
  if (adv.gedwongen) return "Je hebt geen keus: je moet nu gaan. " + zin;
  const twijfel = adv.keuzes.some(x => (x.v === null) !== (k === null) && x.oordeel === "goed");
  if (twijfel) return zin + pct + " Het is een twijfelgeval: gaan en passen zijn hier ongeveer even goed.";
  if (k === null) return zin + pct + (kans > .5 ? " Toch is passen gemiddeld beter: er kan een mooiere kleur komen, of de tegenpartij gaat en wordt nat." : " Passen is gemiddeld beter: als jullie nat gaan, krijgt de tegenpartij alle punten.");
  return zin + pct + (magPassen(spel) ? " Gaan is gemiddeld beter dan passen." : " Passen kan niet meer, en dit is je beste kleur.");
}
export function uitlegKaart(spel, hand, ik, c, naam, niveau = 7) {
  const T = spel.trump, { weetik, n, uit, zeker, elders } = kennis(spel, hand, ik, niveau), slag = n.slag, p = punten(c, T), vuist = t => { if (!weetik("n")) zinnen.push("Vuistregel: " + t); };
  const kanNog = weetik("a") ? "kan er nog overheen" : "kan er misschien nog overheen", anderen = [0, 1, 2, 3].filter(s => s !== ik);
  const troefBuiten = elders.filter(k => k[0] === T).length, vast = k => !elders.some(e => e[0] === k[0] && verslaat(e, k, k[0], T));
  const mag = toegestaan(hand, slag, T, spel.set.variant, ik), wijGaan = team(spel.gaat) === team(ik), kleur = KLEURNAAM[c[0]], maat = naam((ik + 2) % 4), tegen = anderen.filter(s => team(s) !== team(ik));
  const tegenTroef = tegen.some(s => elders.some(k => k[0] === T && !uit[s].has(k)));   // troef bij je maat is geen gevaar
  const zinnen = [], hogerZeker = zeker.some(e => e[0] === c[0] && verslaat(e, c, c[0], T));
  if (hand.length === 1) return "Dit is je laatste kaart.";
  if (!slag.length) {
    if (c[0] === T) {
      if (!troefBuiten) zinnen.push("Alleen jij hebt nog troef, dus deze slag is zeker voor jullie.");
      else if (vast(c)) zinnen.push(`Dit is de hoogste troef die er nog is. De slag is voor jullie${tegenTroef ? ` en je haalt troeven weg bij de tegenpartij${wijGaan ? ", zodat jullie azen daarna veiliger zijn" : ""}` : ""}.`);
      else if (!weetik("n") && wijGaan) vuist("gaan jullie, vraag dan eerst troef. Zo haal je troeven weg bij de tegenpartij.");
      else zinnen.push(wijGaan ? "Jullie gaan. Door troef te vragen haal je troeven weg bij de tegenpartij." : "Door troef te vragen kan de tegenpartij later minder introeven.");
    } else if (vast(c)) {
      const gevaar = tegen.filter(s => ALLE.filter(k => k[0] === c[0]).every(k => uit[s].has(k)) && !elders.filter(k => k[0] === T).every(k => uit[s].has(k)));
      zinnen.push(`Dit is de hoogste ${kleur} die er nog is.`);
      if (!tegenTroef) zinnen.push("De tegenpartij heeft geen troef meer, dus deze slag is zeker voor jullie.");
      else if (gevaar.length) zinnen.push(`Let op: ${en(gevaar.map(naam))} ${gevaar.length > 1 ? "hebben" : "heeft"} geen ${kleur} meer en ${gevaar.length > 1 ? "kunnen" : "kan"} introeven.`);
      else if (!weetik("k") && n.slagen.length) zinnen.push("Speel zulke kaarten vroeg: hoe later in de ronde, hoe groter de kans dat de tegenpartij introeft.");
      else zinnen.push(n.slagen.some(s => s.kaarten[0].card[0] === c[0]) ? "Alleen als de tegenpartij introeft, raken jullie de slag kwijt." : `${Hoofd(kleur)} is nog niet gevraagd, dus de kans dat de tegenpartij introeft is nu het kleinst.`);
    } else if (p >= 10) zinnen.push(`${hogerZeker ? `Er is nog een hogere ${kleur} in het spel` : `Misschien is er nog een hogere ${kleur}`}, dus dit is een gok, maar wel een die gemiddeld het best uitpakt.`);
    else zinnen.push(`${hogerZeker ? "Er is nog een hogere kaart in deze kleur." : "Waarschijnlijk is er nog een hogere kaart in deze kleur."} ${p ? `Met ${p} punten` : "Zonder punten"} geef je weinig weg, en ${maat} kan de slag misschien voor jullie pakken.`);
  } else {
    const g = slag[0].card[0], w = winnaar(slag, T), top = slag.find(x => x.seat === w).card, laatste = slag.length === 3, wint = verslaat(c, top, g, T), pot = slag.reduce((s, x) => s + punten(x.card, T), 0) + p + (n.slagen.length === 7 ? 10 : 0);
    const eigen = team(w) === team(ik), na = [1, 2, 3].slice(0, 3 - slag.length).map(i => (ik + i) % 4).filter(s => team(s) !== team(ik));
    const kanOver = (q, k) => elders.some(e => !uit[q].has(e) && verslaat(e, k, g, T)), over = k => na.filter(q => kanOver(q, k)), veilig = k => !over(k).length;
    const m = (ik + 2) % 4, maatNog = slag.length === 1;   // je maat moet deze slag nog spelen
    if (c[0] !== g) zinnen.push(c[0] === T ? `Je hebt geen ${KLEURNAAM[g]}, dus je ${mag.every(k => k[0] === T) ? "moet" : "kunt"} troeven.` : `Je hebt geen ${KLEURNAAM[g]}${mag.some(k => k[0] === T) ? "" : hand.some(k => k[0] === T) ? "" : " en geen troef"}, dus je mag iets weggooien.`);
    if (mag.length === 1) { zinnen.push(c[0] === g ? "Je moet bekennen en dit is de enige kaart die mag." : "Dit is de enige kaart die mag."); return zinnen.join(" "); }
    const roem = laatste ? roemVan(slag.map(x => x.card).concat(c), T, spel.set.boeren) : 0;
    // Hoe vaak valt er met deze kaart nog roem, over alle kaarten die er nog bij kunnen komen?
    const roemKans = k => {
      const l = slag.map(x => x.card).concat(k), later = [1, 2, 3].slice(0, 4 - l.length).map(i => (ik + i) % 4), kan = later.map(q => elders.filter(e => !uit[q].has(e)));
      const sets = kan.length === 1 ? kan[0].map(a => [a]) : kan.length === 2 ? kan[0].flatMap(a => kan[1].filter(b => b !== a).map(b => [a, b])) : [];
      return sets.length ? sets.filter(x => roemVan(l.concat(x), T, spel.set.boeren)).length / sets.length : 0;
    };
    const laagste = mag.slice().sort((a, b) => punten(a, T) - punten(b, T))[0];
    if (eigen && !wint) {
      if (roem) zinnen.push(`De slag is voor ${maat}, en met deze kaart erbij levert hij jullie ${roem} roem op.`);
      else if (laatste) zinnen.push(`De slag is voor ${maat}. ${p ? `Geef er punten bij: deze is ${p} waard.` : "Je bewaart je andere kaarten voor later."}`);
      else if (veilig(top)) zinnen.push(`${maat} heeft nu de hoogste kaart en de tegenpartij kan er niet meer overheen. ${p >= 10 ? `Geef er dus punten bij: deze is ${p} waard.` : "Je bewaart je sterkere kaarten."}`);
      else zinnen.push(`${maat} heeft nu de hoogste kaart, maar ${en(over(top).map(naam))} ${kanNog}. ${p >= 10 ? "Toch loont het gemiddeld om hier punten te geven." : "Geef daarom nog niet te veel punten weg."}`);
    } else if (wint) {
      if (eigen) zinnen.push(`${maat} had de hoogste kaart, jij gaat eroverheen.`);
      if (laatste) zinnen.push(`Je speelt als laatste, dus de slag is zeker voor jullie: ${pot} punten.`);
      else if (veilig(c)) zinnen.push("De tegenpartij kan hier niet meer overheen, dus de slag is voor jullie.");
      else zinnen.push(c[0] === T && g !== T ? `Jij hebt nu de hoogste kaart. Alleen met een hogere troef kan ${en(over(c).map(naam))} er nog overheen.` : `Jij hebt nu de hoogste kaart. Het is niet zeker: ${en(over(c).map(naam))} ${kanNog}.`);
    } else {
      const kon = mag.some(k => verslaat(k, top, g, T));
      const hoopMaat = maatNog && kanOver(m, top);
      zinnen.push(kon ? `Je kunt er wel overheen, maar gemiddeld levert dat jullie niet meer op.${hoopMaat ? ` ${maat} moet nog en kan de slag misschien pakken.` : ""}` : hoopMaat ? `Jij komt hier niet overheen, maar ${maat} moet nog en kan de slag misschien pakken.` : "Deze slag is voor de tegenpartij.");
      zinnen.push(p === Math.min(...mag.map(k => punten(k, T))) ? (hoopMaat ? "Zeker is dat niet, dus leg zo weinig mogelijk punten bij." : "Geef dus zo weinig mogelijk punten weg.") : roemKans(laagste) > 1.5 * roemKans(c) ? `Met ${kaartnaam(laagste)} geef je minder punten weg, maar dan is de kans groter dat er roem valt voor de tegenpartij.` : "Je houdt zo je andere kaarten, die later meer waard zijn.");
    }
    if (eigen && !wint && p >= 10 && !roem) vuist("is de slag van je maat, geef dan punten. Is hij van de tegenpartij, houd ze dan.");
    if (roem && (wint || !eigen)) zinnen.push(wint ? `En het levert jullie ${roem} roem op.` : `Helaas krijgt de tegenpartij er ${roem} roem bij.`);
  }
  return zinnen.join(" ");
}
// Wat een oplettende speler nu kan weten
export function onthoud(spel, hand, ik, naam, niveau = 7) {
  const T = spel.trump, { uit, zeker, tel, aantal } = kennis(spel, hand, ik, niveau), houdt = x => weetjes(niveau).includes(x), maat = (ik + 2) % 4, zin = [];
  if (!houdt("n")) return "";
  const van = k => sterkEerst(zeker.filter(c => c[0] === k), T), w = l => en(l.map(c => WAARDENAAM[c[1]]));
  const heeft = s => !houdt("l") || van(T).some(k => !uit[s].has(k)), bijTegen = heeft((ik + 1) % 4) || heeft((ik + 3) % 4), waar = !bijTegen ? "Bij " + naam(maat) : !heeft(maat) ? "Bij de tegenpartij" : "Bij de anderen";
  zin.push(aantal ? `${waar} ${aantal === 1 ? "is nog 1 troef" : `zijn nog ${aantal} troeven`} in het spel${houdt("t") ? ": " + w(van(T)) : ""}.` : "De anderen hebben geen troef meer.");
  const rest = KLEUREN.filter(k => k !== T), nog = rest.filter(k => van(k).length), op = rest.filter(k => !van(k).length).map(k => KLEURNAAM[k]);
  if (houdt("a")) { if (nog.length) zin.push(`Verder nog ${nog.map(k => KLEURNAAM[k] + " " + w(van(k))).join("; ")}.`); }
  else if (houdt("c")) { if (nog.length) zin.push(`Verder nog ${en(nog.map(k => `${tel[k]} ${KLEURNAAM[k]} (hoogste: ${WAARDENAAM[van(k)[0][1]]})`))}.`); }
  else if (houdt("b") && nog.length) zin.push(`De hoogste kaarten bij de anderen: ${en(nog.map(k => kaartnaam(van(k)[0])))}.`);
  if (houdt("b") && op.length) zin.push(`Bij de anderen is geen ${op.join(" of ")} meer.`);
  if (houdt("k")) for (const k of KLEUREN) { const l = [1, 2, 3].map(i => (ik + i) % 4).filter(s => van(k).length && van(k).every(c => uit[s].has(c))); if (l.length) zin.push(`${en(l.map(naam))} ${l.length > 1 ? "hebben" : "heeft"} geen ${KLEURNAAM[k]} meer.`); }
  return zin.join(" ");
}
const sterkEerst = (l, T) => l.slice().sort((a, b) => (verslaat(a, b, a[0], T) ? -1 : 1));

// ---------- Achteraf ----------
// Alle momenten in een gespeelde ronde waarop deze speler iets koos, met de stand en hand van toen
export function keuzesVan(spel, ik) {
  const n = naspelen(spel), uit = [], mijn = n.slagen.map(s => s.kaarten.find(x => x.seat === ik).card), pos = (ik - spel.eerste + 4) % 4;
  const basis = { ...spel, plays: [], rounds: [], trump: null, gaat: null, phase: "bieden", turn: ik };
  const bod = (gedraaid, passes, gedaan) => uit.push({ soort: "bod", stand: { ...basis, gedraaid, passes }, hand: mijn, gedaan });
  if (spel.set.troef === "draaien") spel.gedraaid.forEach((c, i) => {
    const laatste = i === spel.gedraaid.length - 1;
    if (!laatste || pos < spel.passes) bod(spel.gedraaid.slice(0, i + 1), pos, null); else if (spel.gaat === ik) bod(spel.gedraaid, spel.passes, spel.trump);
  });
  else { if (pos < spel.passes) bod([], pos, null); if (spel.gaat === ik) bod([], spel.passes, spel.trump); }
  n.slagen.forEach((s, i) => {
    const plek = s.kaarten.findIndex(x => x.seat === ik);
    uit.push({ soort: "kaart", slag: i, stand: { ...spel, rounds: [], phase: "spelen", turn: ik, plays: spel.plays.slice(0, i * 4 + plek) }, hand: mijn.slice(i), gedaan: mijn[i] });
  });
  return uit;
}
export const sleutel = (stand, ik, niveau) => [niveau, stand.ronde, stand.phase, stand.plays.length, stand.passes, (stand.gedraaid || []).join(""), ik].join("|");
export function oordeel(k, adv) {
  const x = adv.keuzes.find(y => y.v === k.gedaan);
  return x ? { oordeel: x.oordeel, verlies: x.verlies } : { oordeel: "verzaakt", verlies: 0 };
}
