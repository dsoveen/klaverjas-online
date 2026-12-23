// Nepverbinding voor het testen op je eigen computer (zie test/vier.html). Alles staat in localStorage.
export const WEG = Symbol("weg");
const sp = new URLSearchParams(location.search), SL = "kjo-demo-";
const lees = k => JSON.parse(localStorage.getItem(SL + k) || "null");
const luister = new Set();
const meld = () => setTimeout(() => luister.forEach(f => f()), 0);
const schrijf = (k, v) => { v == null ? localStorage.removeItem(SL + k) : localStorage.setItem(SL + k, JSON.stringify(v)); meld(); };
addEventListener("storage", meld);
function volg(k, cb) { let oud; const f = () => { const v = localStorage.getItem(SL + k); if (v !== oud) { oud = v; cb(JSON.parse(v)); } }; luister.add(f); setTimeout(() => { if (luister.has(f)) { oud = undefined; f(); } }, 0); return () => luister.delete(f); }

export const start = async () => "demo" + sp.get("demo");
export const nieuwTafelId = () => "demotafel" + Date.now();
export const maakTafel = async (id, d) => schrijf(id, d);
export async function wijzigTafel(id, patch) {
  const t = lees(id); if (!t) throw new Error("tafel bestaat niet");
  for (const k in patch) { const d = k.split("."), l = d.pop(); let o = t; d.forEach(x => { o = o[x] = o[x] || {}; }); if (patch[k] === WEG) delete o[l]; else o[l] = patch[k]; }
  schrijf(id, t);
}
export const volgTafel = (id, cb) => volg(id, cb);
export const volgSpel = (id, cb) => volg(id + "/spel", cb);
export const volgHand = (id, s, cb) => volg(id + "/hand" + s, cb);
export const volgPotjes = (id, cb) => volg(id + "/potjes", v => cb(v || []));
export async function zet(id, fn) {
  const uit = fn(lees(id + "/spel"));
  if (uit.handen) uit.handen.forEach((h, i) => schrijf(id + "/hand" + i, h));
  schrijf(id + "/spel", uit.spel);
  if (uit.potje) schrijf(id + "/potjes", (lees(id + "/potjes") || []).filter(p => p.id !== uit.potje.id).concat({ id: uit.potje.id, ...uit.potje.doc }));
}
export async function wisTafel(id) { ["/spel", "/hand0", "/hand1", "/hand2", "/hand3", "/potjes", ""].forEach(x => schrijf(id + x, null)); }
