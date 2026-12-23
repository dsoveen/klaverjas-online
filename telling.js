// Telling van een ronde. Overgenomen uit klaverjas-score (app.js, score en totalsOf).
// Ronde: { p: wie gaat, w/z: kaartpunten, rw/rz: roem, v: wie verzaakte, tw/tz: aantal slagen }
// Verschil met de scoreapp: hier is het aantal slagen bekend. Pit is daarom pas pit bij alle acht
// slagen; 162 punten halen terwijl de ander een slag van 0 punten heeft, is geen pit.
export const DEFAULT_SETTINGS = { rounds: 16, verzRoem: "alle", variant: "amsterdams", troef: "verplicht", verzaken: "app", boeren: 200 };

export function score(r, set) {
  const st = set || DEFAULT_SETTINGS;
  const o = r.p === "w" ? "z" : "w";
  const roemAll = r.rw + r.rz;
  const out = { w: 0, z: 0, flag: null };
  if (r.v) {
    const other = r.v === "w" ? "z" : "w";
    out[other] = 162 + (st.verzRoem === "eigen" ? (other === "w" ? r.rw : r.rz) : roemAll);
    out.flag = "verz"; out.who = r.v;
    return out;
  }
  const pts = { w: r.w, z: r.z }, roem = { w: r.rw, z: r.rz };
  const pit = t => pts[t] === 162 && (r["t" + t] === undefined || r["t" + t] === 8);
  if (pit(o)) { out[o] = 162 + roemAll + 100; out.flag = "pit"; out.who = o; return out; }
  const total = 162 + roemAll;
  if ((pts[r.p] + roem[r.p]) * 2 > total) {
    out.w = pts.w + roem.w; out.z = pts.z + roem.z;
    if (pit(r.p)) { out[r.p] += 100; out.flag = "pit"; out.who = r.p; }
    return out;
  }
  out[o] = total; out.flag = "nat"; out.who = r.p;
  return out;
}

export function totalsOf(list, set) {
  let w = 0, z = 0;
  list.forEach(r => { const s = score(r, set); w += s.w; z += s.z; });
  return { w, z };
}

// Samenvatting van een afgelopen potje, zelfde vorm als in de scoreapp
export function gameDoc(list, set, names, at) {
  const c = { pit: { w: 0, z: 0 }, nat: { w: 0, z: 0 }, roem: { w: 0, z: 0 } };
  list.forEach(r => {
    const s = score(r, set);
    if (s.flag === "pit") c.pit[s.who]++;
    if (s.flag === "nat") c.nat[s.who]++;
    if (!r.v) { c.roem.w += r.rw; c.roem.z += r.rz; }
  });
  return { at, names, score: totalsOf(list, set), pit: c.pit, nat: c.nat, roem: c.roem, rounds: list, settings: set };
}
