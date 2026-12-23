import { KLEUREN, KLEURNAAM, TEKEN, WAARDENAAM, team, kaartnaam, naspelen, toegestaan, sorteer } from "./kaarten.js";
import { DEFAULT_SETTINGS, score, totalsOf, gameDoc } from "./telling.js";
import { nieuwPotje, deel, kiesTroef, speelKaart, magPassen, kanMelden, meldVerzaken, SpelFout, nieuwId } from "./spel.js";

// Verhoog samen met VERSIE in sw.js
const APP_VERSIE = "0.10";
const lokaal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const DEMO = lokaal && new URLSearchParams(location.search).get("demo");
const OEFEN = !DEMO && new URLSearchParams(location.search).has("oefenen");   // alleen tegen robots, zonder internet
const net = await import(DEMO ? "./net-lokaal.js" : OEFEN ? "./net-oefen.js" : "./net-firebase.js");
window.__klaar = true;

const $ = id => document.getElementById(id);
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Eigen sleutels: de scoreapp staat op hetzelfde adres en deelt de opslag van de browser
const PRE = "kjo-" + (OEFEN ? "oefen-" : DEMO ? "demo" + DEMO + "-" : "");
const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem(PRE + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch {} } };
const nu = () => new Date().toISOString();
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

let uid, mijn = LS.get("tafels", []);
let id = null, tafel = null, spel, hand = null, potjes = [], stops = [], stopHand = null, handVan = null;
let scherm = "laden", bericht = null;
let bod = null;   // afgelopen biedronde die nog even in beeld blijft: { tot, sinds, gepast, gaat, kleur, kaart }
let deling = null;   // begin van een ronde: { ronde, sinds } zolang de kaarten binnenkomen en omdraaien
let kleurVanaf = 0;  // moment waarop de gedraaide kleurkaart omdraait
let gekozen = null, bezig = false, vast = 0, vorigN = null, vorigeRonde = null, stoelForm = null, menuOpen = false, qrOpen = false, vraag = null;

// ---------- Hulp ----------
let toastT;
function toast(t) { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 3500); }
function mislukt(e) {
  if (e instanceof SpelFout) { toast(e.message); return; }
  console.warn(e);
  toast(!navigator.onLine ? "Geen internet. Probeer het zo opnieuw." : "Dat lukte niet" + (e.code ? " (" + e.code + ")" : "") + ". Probeer het opnieuw.");
}
const ikZit = () => { for (let s = 0; s < 4; s++) if (tafel?.seats?.[s]?.uid === uid) return s; return null; };
const naam = s => tafel.seats?.[s]?.n || "Leeg";
const koppel = t => (t === "w" ? [0, 2] : [1, 3]).map(naam).join(" & ");
const instellingen = () => ({ ...DEFAULT_SETTINGS, ...tafel.settings });
const eigenaar = () => tafel.owner === uid;
const link = () => location.origin + location.pathname + "?" + (DEMO ? "demo=" + DEMO + "&" : "") + "join=" + id + "-" + tafel.code;
function leesLink(s) { const m = /join=([A-Za-z0-9]{6,40})-([A-Za-z0-9]{12,64})/.exec(s || ""); return m && { id: m[1], code: m[2] }; }
function bewaarTafel(tid, n) { mijn = [{ id: tid, name: n }, ...mijn.filter(t => t.id !== tid)]; LS.set("tafels", mijn); }
function vergeetTafel(tid) { mijn = mijn.filter(t => t.id !== tid); LS.set("tafels", mijn); }
function zetAdres(q) { if (OEFEN) return; try { history.replaceState(null, "", location.pathname + (DEMO ? "?demo=" + DEMO + (q ? "&" + q : "") : q ? "?" + q : "")); } catch {} }
const optie = (v, l, nuV) => `<option value="${v}"${String(v) === String(nuV) ? " selected" : ""}>${l}</option>`;
const rood = k => k === "H" || k === "D";
// Draait een kaart om vanaf tijdstip t (ms). Bij opnieuw tekenen loopt de animatie door waar hij was.
const omdraai = t => (Date.now() < t + 500 ? { cls: "draait", stijl: `--draai:${Math.round(t - Date.now())}ms`, rug: '<u class="rug"></u>' } : { cls: "", stijl: "", rug: "" });
function kaartHtml(c, cls = "", tag = "span", attr = "", extra = "") {
  return `<${tag} class="kaart ${rood(c[0]) ? "rood" : ""} ${cls}" ${attr} aria-label="${kaartnaam(c)}"><i>${WAARDENAAM[c[1]]}<s>${TEKEN[c[0]]}</s></i><b>${TEKEN[c[0]]}</b>${extra}</${tag}>`;
}
const avatar = s => `<span class="av p${s}" aria-hidden="true">${tafel.seats?.[s] ? esc(naam(s).charAt(0).toUpperCase()) : "?"}</span>`;

// ---------- Tafel openen, maken, lid worden ----------
function sluit() { stops.forEach(f => f()); stops = []; if (stopHand) stopHand(); stopHand = handVan = null; id = tafel = hand = null; spel = undefined; potjes = []; }
function open(tid) {
  sluit(); id = tid; scherm = "tafel"; vorigN = vorigeRonde = gekozen = stoelForm = vraag = null; menuOpen = false; vast = 0; bod = deling = null; kleurVanaf = 0;
  render();
  let poging = 0;
  const weg = e => {
    if (id !== tid) return;
    // Net lid geworden of even geen verbinding: een paar keer opnieuw proberen
    if (e && poging++ < 3) { setTimeout(() => { if (id === tid) volg(); }, 1000 * poging); return; }
    sluit(); scherm = "bericht";
    bericht = { kop: "Tafel niet beschikbaar", tekst: "De tafel is verwijderd, of deze telefoon is geen lid meer. Vraag om een nieuwe link." + (e?.code ? " (" + e.code + ")" : ""), wis: tid }; render();
  };
  const volg = () => {
    stops.forEach(f => f());
    stops = [
      net.volgTafel(tid, d => {
        if (!d || !d.members[uid]) { weg(); return; }
        tafel = d; bewaarTafel(tid, d.name);
        if (standalone) zetAdres(""); else zetAdres("join=" + tid + "-" + d.code);   // 'Zet op beginscherm' bewaart dit adres
        volgHand(); render();
      }, weg),
      net.volgSpel(tid, s => { const oud = spel; spel = s; nieuweStand(oud); render(); }, e => console.warn("spel", e)),
      net.volgPotjes(tid, l => { potjes = l; render(); }, e => console.warn("potjes", e))
    ];
  };
  volg();
}
function volgHand() {
  const s = ikZit();
  if (s === handVan) return;
  if (stopHand) stopHand();
  stopHand = null; hand = null; handVan = s;
  if (s === null) return;
  const tid = id;
  stopHand = net.volgHand(tid, s, h => { hand = h; render(); }, e => { console.warn("hand", e); setTimeout(() => { if (id === tid && handVan === s) { handVan = null; volgHand(); } }, 1500); });
}
// Een volle slag blijft even liggen voordat hij verdwijnt
const BODTIJD = 2200, DEELTIJD = 2700;
const gepasten = s => [0, 1, 2, 3].filter(x => (x - s.eerste + 4) % 4 < s.passes);
function nieuweStand(oud) {
  if (!spel) { vorigN = null; bod = deling = null; return; }
  if (oud?.phase === "delen" && spel.phase === "bieden") { bod = null; deling = { ronde: spel.ronde, sinds: null }; }
  else if (deling && deling.ronde !== spel.ronde) deling = null;
  // Iedereen paste, of iemand gaat: laat zien wie wat zei voordat het spel verdergaat
  if (oud?.phase === "bieden" && oud.ronde === spel.ronde && (spel.phase === "spelen" || spel.gedraaid?.length > oud.gedraaid?.length)) {
    const gaat = spel.phase === "spelen" ? spel.gaat : null;
    bod = { sinds: Date.now(), tot: Date.now() + BODTIJD, gaat, gepast: gepasten(oud).concat(gaat === null ? oud.turn : []).filter(s => s !== gaat), kleur: spel.trump, kaart: oud.gedraaid?.[oud.gedraaid.length - 1] };
    deling = null; kleurVanaf = bod.tot;
    setTimeout(render, BODTIJD + 20);
  } else if (bod && (oud?.ronde !== spel.ronde || spel.plays.length)) bod = null;
  const n = spel.plays.length;
  if (spel.ronde !== vorigeRonde) { gekozen = null; }
  else if (vorigN !== null && n > vorigN && n % 4 === 0) { vast = Date.now() + (n === 32 ? 2600 : 1900); setTimeout(render, vast - Date.now() + 20); }
  if (n !== vorigN && gekozen && spel.plays.includes(gekozen)) gekozen = null;
  vorigN = n; vorigeRonde = spel.ronde;
}
async function maak() {
  const n = $("nNaam").value.trim();
  if (!n) { toast("Geef de tafel een naam."); $("nNaam").focus(); return; }
  const tid = net.nieuwTafelId(), code = nieuwId() + nieuwId().slice(0, 8);
  await net.maakTafel(tid, { name: n, code, owner: uid, createdAt: nu(), lastActive: nu(), members: { [uid]: { code, at: nu() } }, seats: {}, settings: DEFAULT_SETTINGS });
  bewaarTafel(tid, n); open(tid);
}
async function wordLid(j) {
  if (mijn.some(t => t.id === j.id)) { open(j.id); return; }
  scherm = "laden"; render();
  try { await net.wijzigTafel(j.id, { ["members." + uid]: { code: j.code, at: nu() } }); }
  catch (e) {
    console.warn(e);
    // Al lid, maar de lijst op deze telefoon is leeg: gewoon openen. Lukt dat niet, dan volgt daar de melding.
    if (navigator.onLine && e.code === "permission-denied") { open(j.id); return; }
    scherm = "bericht"; bericht = { kop: "Deze link werkt niet", tekst: navigator.onLine ? "De link klopt niet meer. Vraag om de nieuwste." : "Je bent offline. Open de link opnieuw als je verbinding hebt." }; render(); return;
  }
  open(j.id);
}
function naarBegin() {
  if (OEFEN) { location.href = location.pathname; return; }
  sluit(); zetAdres(""); scherm = "begin"; menuOpen = false; render(); }

// ---------- Zetten ----------
async function doe(fn) {
  if (bezig) return;
  bezig = true;
  try {
    await net.zet(id, s => {
      const uit = fn(s), nieuw = uit.spel || uit;
      const res = { spel: nieuw, handen: uit.handen };
      if (nieuw.phase === "einde") res.potje = { id: nieuw.potje, doc: gameDoc(nieuw.rounds, nieuw.set, { w: koppel("w"), z: koppel("z") }, nu()) };
      return res;
    });
  } catch (e) { mislukt(e); }
  bezig = false; render();
}
function tikKaart(c) {
  const s = ikZit();
  if (!spel || spel.phase !== "spelen" || spel.turn !== s || bezig || Date.now() < vast || Date.now() < (bod?.tot || 0)) { gekozen = gekozen === c ? null : c; render(); return; }
  if (spel.set.verzaken === "app" && !toegestaan(mijnKaarten(), naspelen(spel).slag, spel.trump, spel.set.variant, s).includes(c)) { gekozen = null; toast("Die kaart mag nu niet."); render(); return; }
  if (gekozen !== c) { gekozen = c; render(); return; }
  doe(x => speelKaart(x, s, c, hand.cards));
}
const mijnKaarten = () => (hand && spel && hand.ronde === spel.ronde ? hand.cards.filter(c => !spel.plays.includes(c)) : []);

// ---------- Uiterlijk (alleen deze telefoon) ----------
const SKINS = { "": ["Groen laken", "#15543a"], strand: ["Strand", "#07485f"] };
const skin = () => document.documentElement.dataset.skin || "";
function zetSkin(v) {
  if (!SKINS[v]) v = "";
  if (v) document.documentElement.dataset.skin = v; else delete document.documentElement.dataset.skin;
  document.querySelector('meta[name="theme-color"]').content = SKINS[v][1];
  try { localStorage.setItem("kjo-skin", JSON.stringify(v)); } catch {}
  new Image().src = "skins/" + (v || "laken") + "-rug.svg";   // achterkant vast ophalen, anders is hij er bij de eerste deal te laat
}
zetSkin(skin());
const uiterlijk = () => `<div class="vak"><h2>Uiterlijk</h2><label class="veld">Alleen op deze telefoon<select class="txt" data-skinkeuze>${Object.entries(SKINS).map(([k, [n]]) => optie(k, n, skin())).join("")}</select></label></div>`;

// ---------- Schermen ----------
function render() {
  if (scherm === "tafel" && tafel && spel !== undefined && spel) renderSpel();
  else if (!document.activeElement?.closest?.("#app input, #app select") || scherm === "laden") {
    $("app").innerHTML = '<div class="pagina">' + (scherm === "begin" ? begin() : scherm === "bericht" ? berichtHtml() : scherm === "tafel" && tafel && spel === null ? lobby() : '<p class="stil">Laden…</p>') + "</div>";
  }
  renderMenu();
}
function berichtHtml() { return `<div class="vak"><h2>${esc(bericht.kop)}</h2><p>${esc(bericht.tekst)}</p><button class="btn hoofd" data-doe="berichtOk">Verder</button></div>`; }
function begin() {
  return `<h1>Klaverjas online</h1><p>Met z'n vieren aan tafel, ieder op de eigen telefoon.</p>` +
    (mijn.length ? `<div class="vak"><h2>Mijn tafels</h2>${mijn.map(t => `<button class="btn" data-doe="open" data-v="${esc(t.id)}">${esc(t.name || "Tafel")}</button>`).join("")}</div>` : "") +
    `<div class="vak"><h2>Even oefenen?</h2><p class="stil">Speel in je eentje een potje met drie robots.</p><button class="btn" data-doe="oefen">Oefenen met robots</button></div>` +
    `<div class="vak"><h2>Nieuwe tafel</h2><label class="veld">Naam van de tafel<input class="txt" id="nNaam" maxlength="30" autocomplete="off"></label><button class="btn hoofd" data-doe="maak">Tafel maken</button></div>` +
    `<div class="vak"><h2>Uitgenodigd?</h2><p class="stil">Open de link die je kreeg, of plak hem hier.</p><div class="rij"><input class="txt groei" id="nLink" aria-label="Uitnodigingslink" autocomplete="off"><button class="btn" data-doe="plak">Aanschuiven</button></div></div>` +
    uiterlijk() + `<p class="stil">Versie ${APP_VERSIE}</p>`;
}
function uitnodiging() {
  if (OEFEN) return "";
  let qr = "";
  if (qrOpen && window.qrcode) { const q = window.qrcode(0, "M"); q.addData(link()); q.make(); qr = `<div class="qr" role="img" aria-label="QR-code met de uitnodigingslink">${q.createSvgTag({ cellSize: 6, margin: 3, scalable: true })}</div>`; }
  return `<div class="vak"><h2>Uitnodigen</h2><p class="stil">Wie de link opent, kan aan tafel gaan zitten.</p><div class="rij"><button class="btn hoofd groei" data-doe="deelLink">Link delen</button><button class="btn" data-doe="qr">${qrOpen ? "Verberg QR" : "QR-code"}</button></div>${qr}</div>`;
}
function stoelen(tijdensSpel) {
  const ik = ikZit(), gebied = ["z", "w", "n", "o"];
  let h = `<div class="zaal"><div class="tafelblad">Tegenover elkaar<br>speel je samen</div>`;
  for (let s = 0; s < 4; s++) {
    const b = tafel.seats?.[s];
    h += `<button class="stoel ${b ? "bezet" : ""} ${ik === s ? "ik" : ""}" style="grid-area:${gebied[s]}" data-doe="stoel" data-v="${s}">` +
      (b ? avatar(s) + `<span>${esc(b.n)}</span><small>${ik === s ? (OEFEN ? "naam wijzigen" : "jij") : ik === null ? "Ben jij dit?" : "&nbsp;"}</small>` : "<span>Ga zitten</span>") + "</button>";
  }
  h += "</div>";
  if (stoelForm !== null) {
    const b = tafel.seats?.[stoelForm];
    h += `<div class="vak"><h3>${b ? (b.uid === uid ? "Je naam wijzigen" : "Deze plaats overnemen") : "Hier gaan zitten"}</h3>` +
      (b && b.uid !== uid ? `<p class="stil">Doe dit alleen als jij ${esc(b.n)} bent, bijvoorbeeld op een andere telefoon of via het beginscherm. De andere telefoon kijkt daarna alleen nog mee.</p>` : "") +
      `<label class="veld">Je naam<input class="txt" id="sNaam" maxlength="14" autocomplete="off" value="${esc(b ? b.n : LS.get("naam", ""))}"></label><div class="rij"><button class="btn" data-doe="stoelNee">Annuleer</button><button class="btn hoofd groei" data-doe="stoelJa">${b && b.uid === uid ? "Opslaan" : "Ga zitten"}</button></div>` +
      (b && b.uid === uid && !tijdensSpel && !OEFEN ? '<button class="link" data-doe="opstaan">Opstaan van deze plaats</button>' : "") + "</div>";
  }
  return h;
}
function regels(tijdensSpel) {
  const s = instellingen(), sel = (k, l, o) => `<label class="veld">${l}<select class="txt" data-set="${k}">${o.map(([v, t]) => optie(v, t, s[k])).join("")}</select></label>`;
  return `<div class="vak"><h2>Spelregels</h2>${tijdensSpel ? '<p class="stil">Een wijziging geldt vanaf het volgende potje.</p>' : ""}` +
    sel("variant", "Troeven", [["rotterdams", "Rotterdams"], ["amsterdams", "Amsterdams"]]) +
    `<p class="stil">${s.variant === "amsterdams" ? "Kun je niet bekennen en is de slag aan je maat, dan hoef je niet te troeven." : "Kun je niet bekennen, dan moet je altijd troeven, ook als de slag aan je maat is."}</p>` +
    sel("troef", "Troef kiezen", [["draaien", "Kleur draaien: gaan of passen"], ["passen", "Zelf een kleur kiezen of passen"], ["verplicht", "Links van de deler moet kiezen"]]) +
    `<p class="stil">${{ draaien: "Na vier keer pas komt er een nieuwe kleur. Na weer vier keer pas moet de speler links van de deler gaan op de derde kleur.", passen: "Past iedereen, dan moet de speler links van de deler kiezen.", verplicht: "Passen kan niet." }[s.troef]}</p>` +
    sel("rounds", "Aantal rondes", [4, 8, 12, 16, 20, 24].map(n => [n, n])) +
    sel("verzaken", "Verzaken", [["app", "Kan niet, de app let op"], ["melden", "Kan wel, tegenpartij meldt het"]]) +
    (s.verzaken === "melden" ? sel("verzRoem", "Bij verzaken krijgt de tegenpartij 162 plus", [["alle", "alle roem"], ["eigen", "alleen de eigen roem"]]) : "") +
    sel("boeren", "Roem voor vier boeren", [[200, 200], [100, 100]]) + "</div>";
}
function lobby() {
  const vol = [0, 1, 2, 3].every(s => tafel.seats?.[s]), over = 4 - [0, 1, 2, 3].filter(s => tafel.seats?.[s]).length;
  return `<div class="rij"><h1 class="groei">${esc(tafel.name)}</h1><button class="btn" data-doe="begin">${OEFEN ? "Stoppen" : "Tafels"}</button></div>` +
    (OEFEN ? "<p>Je speelt samen met Piet tegen Anouk en Marieke. Dat zijn robots. Tik op een kaart om hem te kiezen en nog een keer om hem te spelen.</p>" : "") + stoelen(false) +
    (vol ? (ikZit() !== null ? '<button class="btn hoofd" data-doe="start">Potje beginnen</button>' : '<p>De tafel is vol. Je kijkt mee.</p>') : `<p class="stil">Nog ${over} ${over === 1 ? "speler" : "spelers"} nodig.${ikZit() === null ? " Tik op een lege plaats om te gaan zitten." : ""}</p>` + uitnodiging()) + regels(false) + uiterlijk() + beheer();
}
function beheer() {
  let h = "";
  if (spel && ikZit() !== null) h += vraag === "nieuw" ? `<p>Het lopende potje stopt en telt niet mee.</p><div class="rij"><button class="btn" data-doe="vraag" data-v="">Nee</button><button class="btn gevaar" data-doe="nieuw">Opnieuw beginnen</button></div>` : '<button class="link" data-doe="vraag" data-v="nieuw">Potje stoppen en opnieuw beginnen</button>';
  if (eigenaar()) h += '<button class="link" data-doe="nieuweLink">Nieuwe uitnodigingslink maken (de oude werkt dan niet meer)</button>';
  if (OEFEN) return h && `<div class="vak">${h}</div>`;
  const w = eigenaar() ? "verwijderen" : "verlaten";
  h += vraag === "weg" ? `<p>${eigenaar() ? "De tafel en alle potjes verdwijnen voor iedereen." : "Je plaats aan tafel komt vrij."}</p><div class="rij"><button class="btn" data-doe="vraag" data-v="">Nee</button><button class="btn gevaar" data-doe="weg">Tafel ${w}</button></div>` : `<button class="link" data-doe="vraag" data-v="weg">Tafel ${w}</button>`;
  return `<div class="vak">${h}</div>`;
}

const TANDWIEL = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="5.4" stroke-width="3.4"/><circle cx="12" cy="12" r="8.6" stroke-width="3.2" stroke-dasharray="3.5 3.254" stroke-dashoffset="1.75"/></svg>';
function renderSpel() {
  const ik = ikZit(), basis = ik ?? 0, n = naspelen(spel), t = totalsOf(spel.rounds, spel.set);
  const houdt = Date.now() < vast, laatste = n.slagen[n.slagen.length - 1];
  // Tijdens het vasthouden van de laatste slag de oude stand tonen, anders verklapt het bord de uitslag
  const speelt = spel.phase === "spelen" || (houdt && n.klaar);
  if (houdt && n.klaar) { const v = totalsOf(spel.rounds.slice(0, -1), spel.set); t.w = v.w; t.z = v.z; }
  const b = Date.now() < (bod?.tot || 0) ? bod : null;
  // De animatie start pas als je kaarten er zijn; die komen los van de stand binnen
  if (deling && !deling.sinds && (ik === null || mijnKaarten().length)) { deling.sinds = Date.now(); kleurVanaf = deling.sinds + DEELTIJD; setTimeout(render, DEELTIJD + 20); }
  const d = deling && (!deling.sinds || Date.now() < deling.sinds + DEELTIJD) ? deling : null;
  const ballon = s => {
    const t = b ? (s === b.gaat ? "Ik ga!" : b.gepast.includes(s) ? "Pas" : "") : !d && spel.phase === "bieden" && gepasten(spel).includes(s) ? "Pas" : "";
    return t && `<span class="ballon ${s === b?.gaat ? "gaat" : ""} ${b ? "weg" : ""}"${b ? ` style="animation-delay:-${Date.now() - b.sinds}ms"` : ""}>${t}</span>`;
  };
  const wij = team(basis), zij = wij === "w" ? "z" : "w";
  const rondeNr = Math.min(spel.set.rounds, spel.rounds.length + (houdt && n.klaar ? 0 : 1));
  // De deler doet er alleen toe tot er is uitgekomen
  const deler = spel.phase === "spelen" && spel.plays.length || houdt || spel.phase === "einde" ? null : spel.dealer;
  const beurt = houdt || b || d || spel.phase === "einde" ? null : spel.turn;
  const live = tm => (speelt ? `<small>${n.pts[tm]}${n.roem[tm] ? " + " + n.roem[tm] : ""}</small>` : "");

  let h = `<div class="tafel"><button class="stand" data-doe="menu" aria-label="Stand bekijken"><span><span class="naam">${esc(koppel(wij))}</span><span class="groot">${t[wij]}${live(wij)}</span></span>` +
    `<span class="mid"><b>${spel.phase === "einde" && !houdt ? "Afgelopen" : "Ronde " + rondeNr + "/" + spel.set.rounds}</b></span>` +
    `<span><span class="naam">${esc(koppel(zij))}</span><span class="groot">${live(zij)}${t[zij]}</span></span></button><div class="laken">` +
    (speelt && spel.trump && !b ? `<div class="troefvlag ${rood(spel.trump) ? "rood" : ""}"><b>${TEKEN[spel.trump]}</b><span>${KLEURNAAM[spel.trump]}<small>${spel.gaat === ik ? "jij gaat" : esc(naam(spel.gaat)) + " gaat"}</small></span></div>` : "") +
    `<button class="tandwiel" data-doe="menu" aria-label="Menu">${TANDWIEL}</button>`;
  for (let p = ik === null ? 0 : 1; p < 4; p++) {
    const s = (basis + p) % 4, rol = [s === deler && "deler"].filter(Boolean).join(", ");
    h += `<div class="wie plek${p} ${beurt === s ? "beurt" : ""}" ${p ? "" : 'style="bottom:2px;left:4px"'}>${avatar(s)}<div class="nm">${esc(naam(s))}<div class="rol">${rol}</div></div>${ballon(s)}</div>`;
  }
  if (ik !== null && ballon(ik)) h += `<div class="mijnballon">${ballon(ik)}</div>`;
  const slag = houdt ? laatste.kaarten : speelt ? n.slag : [];
  if (slag.length) {
    const w = houdt ? laatste.winnaar : null;
    h += '<div class="slag">' + slag.map((x, i) => kaartHtml(x.card, `op${(x.seat - basis + 4) % 4} ${x.seat === w ? "wint" : ""} ${i === slag.length - 1 && !houdt ? "nieuw" : ""}`)).join("") + "</div>";
    if (houdt && laatste.roem) h += `<div class="roemvlag">${laatste.roem} roem</div>`;
  }
  if (spel.phase === "spelen" && !houdt && laatste) h += '<button class="vorige" data-doe="menu" data-v="slag">Laatste slag</button>';
  const vrij = vrijePlaats();
  if (b) {
    const beeld = b.kaart ? kaartHtml(b.kaart) : b.kleur ? `<span class="grootteken ${rood(b.kleur) ? "rood" : ""}">${TEKEN[b.kleur]}</span>` : "";
    h += `<div class="midden licht weg" style="animation-delay:-${Date.now() - b.sinds}ms"><div class="gedraaid">${beeld}</div><p>${b.gaat === null ? "Iedereen past" : (b.gaat === ik ? "Jij gaat" : esc(naam(b.gaat)) + " gaat") + " op " + KLEURNAAM[b.kleur]}</p></div>`;
  }
  if (!houdt && vrij !== null && vrij !== spel.turn) h += `<button class="vrijvlag ${ik === null ? "kijker" : ""}" ${ik === null ? `data-doe="gaZitten" data-v="${vrij}"` : 'data-doe="deelLink"'}>Plaats vrij: ${ik === null ? "ga zitten" : "nodig iemand uit"}</button>`;
  if (d) h += `<div class="midden licht rondetitel" style="animation-delay:${d.sinds ? d.sinds - Date.now() : 0}ms"><h2>Ronde ${spel.rounds.length + 1}</h2><p>${spel.dealer === ik ? "Jij deelt" : esc(naam(spel.dealer)) + " deelt"}</p></div>`;
  if (!houdt && !b && !d) h += middenHtml(ik);
  h += "</div>";

  if (ik !== null) {
    const kaarten = mijnKaarten(), aan = beurt === ik && !bezig;
    const mag = aan && spel.phase === "spelen" ? (spel.set.verzaken === "app" ? toegestaan(kaarten, n.slag, spel.trump, spel.set.variant, ik) : kaarten) : null;
    let hint = "";
    if (houdt) hint = laatste.winnaar === ik ? "Slag voor jou" : "Slag voor " + esc(naam(laatste.winnaar));
    else if (b || d) hint = "";
    else if (spel.turn === vrij && vrij !== null) hint = "Wachten op een speler";
    else if (spel.phase === "spelen") hint = spel.turn === ik ? (gekozen ? "Tik nog een keer om te spelen" : n.slag.length ? "Jij bent aan de beurt" : "Jij komt uit") : esc(naam(spel.turn)) + (n.slag.length ? " is aan de beurt" : " komt uit");
    const rol = [ik === deler && (hint ? "jij bent deler" : "Jij bent deler")].filter(Boolean).join(", ");
    h += `<div class="hand"><div class="hint ${beurt === ik ? "aan" : ""}" role="status">${hint}${rol ? `<span> ${hint ? "· " : ""}${rol}</span>` : ""}</div><div class="waaier">` +
      sorteer(kaarten, spel.trump).map((c, i) => {
        const o = d ? omdraai(d.sinds + 1100 + i * 110) : { cls: "", stijl: "", rug: "" };
        return kaartHtml(c, (d ? "komt " + o.cls + " " : "") + (mag ? (mag.includes(c) ? "kan" : "niet") : "") + (gekozen === c ? " op" : ""), "button", `data-doe="kaart" data-v="${c}"` + (d ? ` style="--komt:${Math.round(d.sinds + i * 85 - Date.now())}ms;${o.stijl}"` : ""), o.rug);
      }).join("") + "</div></div>";
  } else h += '<div class="hand"><div class="hint">Je kijkt mee. Zit je hier? Neem je plaats over via het menu.</div></div>';
  $("app").innerHTML = h + "</div>";
}
// Is iemand van tafel gegaan? Dan wacht het spel zodra die plaats aan de beurt is.
function vrijePlaats() {
  if (spel.phase === "einde") return null;
  if (!tafel.seats?.[spel.turn]) return spel.turn;
  const s = [0, 1, 2, 3].find(x => !tafel.seats?.[x]);
  return s ?? null;
}
function vrijHtml(ik, s) {
  const waar = ik === null ? "Er is een plaats vrij" : ["", "De plaats links van je is vrij", "De plaats tegenover je is vrij", "De plaats rechts van je is vrij"][(s - ik + 4) % 4];
  return `<h2>${waar}</h2><p>Het spel wacht tot daar iemand gaat zitten. De kaarten en de stand blijven bewaard.</p>` +
    (ik === null ? `<button class="btn hoofd" data-doe="gaZitten" data-v="${s}">Ga hier zitten</button>` : '<button class="btn hoofd" data-doe="deelLink">Uitnodiging delen</button>');
}
function middenHtml(ik) {
  const vrij = vrijePlaats(), wacht = vrij !== null && vrij === spel.turn;
  if (wacht && !(spel.phase === "delen" && spel.rounds.length)) return `<div class="midden ${spel.phase === "spelen" ? "laag" : ""}">${vrijHtml(ik, vrij)}</div>`;
  if (spel.phase === "bieden" && spel.set.troef === "draaien") {
    const c = spel.gedraaid[spel.gedraaid.length - 1], k = KLEURNAAM[c[0]], nr = spel.gedraaid.length, moet = !magPassen(spel);
    const o = omdraai(kleurVanaf);
    const kop = `<div class="gedraaid">${kaartHtml(c, o.cls, "span", `style="${o.stijl}"`, o.rug)}</div><p class="stil">${["Eerste", "Tweede", "Derde"][nr - 1]} kleur${nr > 1 && !spel.passes ? ": iedereen paste" : ""}</p>`;
    if (spel.turn !== ik) return `<div class="midden licht">${kop}<p>${esc(naam(spel.turn))} ${moet ? "moet gaan op " + k : "denkt na over " + k}…</p></div>`;
    return `<div class="midden smal">${kop}<h2>${moet ? "Je moet gaan op " + k : "Ga je op " + k + "?"}</h2><div class="rij">${moet ? "" : '<button class="btn groei" data-doe="troef" data-v="">Pas</button>'}<button class="btn hoofd groei" data-doe="troef" data-v="${c[0]}">Ik ga</button></div></div>`;
  }
  if (spel.phase === "bieden") {
    const passen = magPassen(spel), gepast = spel.passes ? `<p class="stil">${spel.passes === 4 ? "Iedereen heeft gepast" : spel.passes + "× gepast"}</p>` : "";
    if (spel.turn !== ik) return `<div class="midden licht"><p>${esc(naam(spel.turn))} kiest troef…</p></div>`;
    return `<div class="midden smal"><h2>${passen ? "Wil je spelen?" : "Kies troef"}</h2>${gepast}<div class="troeven">${KLEUREN.map(k => `<button class="${rood(k) ? "rood" : ""}" data-doe="troef" data-v="${k}" aria-label="${KLEURNAAM[k]}">${TEKEN[k]}</button>`).join("")}</div>${passen ? '<button class="btn" data-doe="troef" data-v="">Pas</button>' : ""}</div>`;
  }
  if (spel.phase !== "delen" && spel.phase !== "einde") return "";
  const einde = spel.phase === "einde", r = spel.rounds[spel.rounds.length - 1];
  const knop = einde ? (ik !== null ? '<button class="btn hoofd" data-doe="nieuw">Nieuw potje</button>' : "")
    : wacht ? vrijHtml(ik, vrij) : spel.turn === ik ? '<button class="btn hoofd" data-doe="deel">Delen</button>' : `<p class="stil">${esc(naam(spel.turn))} ${OEFEN ? "deelt" : "moet delen"}</p>` + (OEFEN ? '<button class="btn hoofd" data-doe="deel">Verder</button>' : "");
  if (!r) return `<div class="midden"><h2>${spel.turn === ik ? "Jij bent de eerste deler" : esc(naam(spel.turn)) + " is de eerste deler"}</h2>${knop}</div>`;
  const s = score(r, spel.set), t = totalsOf(spel.rounds, spel.set), a = team(ik ?? 0), b = a === "w" ? "z" : "w";
  const wieG = [0, 2].includes(r.gaat) ? "w" : "z";
  let kop = koppel(wieG) + " halen het";
  if (s.flag === "nat") kop = koppel(s.who) + " zijn nat"; if (s.flag === "pit") kop = koppel(s.who) + " spelen pit"; if (s.flag === "verz") kop = koppel(s.who) + " hebben verzaakt";
  const eind = einde ? `<h2>${t.w === t.z ? "Gelijkspel!" : esc(koppel(t.w > t.z ? "w" : "z")) + " winnen!"}</h2><p>${esc(kop)}</p>` : `<h2>${esc(kop)}</h2>`;
  return `<div class="midden">${eind}<div class="uitslag"><span></span><b>${ik === null ? "A" : "Wij"}</b><b>${ik === null ? "B" : "Zij"}</b><span>Kaartpunten</span><span>${r[a]}</span><span>${r[b]}</span><span>Roem</span><span>${r["r" + a]}</span><span>${r["r" + b]}</span>` +
    `<span>Deze ronde</span><span>${s[a]}</span><span>${s[b]}</span><span class="tel">Stand</span><span class="tel">${t[a]}</span><span class="tel">${t[b]}</span></div>` +
    (kanMelden(spel) && ik !== null ? '<button class="btn" data-doe="verzaakt">Tegenpartij heeft verzaakt</button>' : "") + knop + "</div>";
}

// ---------- Menu ----------
function renderMenu() {
  const el = $("blad");
  if (!menuOpen || !spel || !tafel) { el.hidden = true; return; }
  if (!el.hidden && document.activeElement?.closest?.("#blad input")) return;
  const pos = el.hidden ? 0 : el.scrollTop, n = naspelen(spel), l = n.slagen[n.slagen.length - 1];
  let h = `<div class="pagina"><div class="bladkop"><h1>${esc(tafel.name)}</h1><button class="btn" data-doe="menuDicht">Terug</button></div>`;
  if (spel.phase === "spelen" && l) h += `<div class="vak"><h2>Laatste slag</h2><div class="klein">${l.kaarten.map(x => `<figure class="${x.seat === l.winnaar ? "wint" : ""}">${kaartHtml(x.card)}<figcaption>${esc(naam(x.seat))}</figcaption></figure>`).join("")}</div><p class="stil">Slag voor ${esc(naam(l.winnaar))}: ${l.punten} punten${l.roem ? " en " + l.roem + " roem" : ""}.</p></div>`;
  if (spel.rounds.length) {
    const t = totalsOf(spel.rounds, spel.set), tags = { nat: "nat", pit: "pit", verz: "verz." };
    h += `<div class="vak"><h2>Dit potje</h2><table><tr><th>Ronde</th><th>${esc(koppel("w"))}</th><th>${esc(koppel("z"))}</th></tr>` +
      spel.rounds.map((r, i) => { const s = score(r, spel.set), c = x => (s.flag && s.who === x ? `<span class="tag ${s.flag}">${tags[s.flag]}</span> ` : "") + s[x]; return `<tr><td>${i + 1} · ${esc(naam(r.gaat))} ${TEKEN[r.trump]}</td><td>${c("w")}</td><td>${c("z")}</td></tr>`; }).join("") +
      `<tr><td><b>Totaal</b></td><td><b>${t.w}</b></td><td><b>${t.z}</b></td></tr></table></div>`;
  }
  if (potjes.length) h += `<div class="vak"><h2>Alle potjes</h2><table>${potjes.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 30).map(p => `<tr><td>${new Date(p.at).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}</td><td>${esc(p.names.w)} – ${esc(p.names.z)}</td><td><b>${p.score.w} – ${p.score.z}</b></td></tr>`).join("")}</table></div>`;
  h += stoelen(true) + uitnodiging() + regels(true) + uiterlijk() + beheer() + '<button class="btn" data-doe="begin">' + (OEFEN ? "Stoppen met oefenen" : "Naar mijn tafels") + "</button>" + `<p class="stil">Versie ${APP_VERSIE}</p></div>`;
  el.innerHTML = h; el.hidden = false; el.scrollTop = pos;
}

// ---------- Knoppen ----------
const blur = () => document.activeElement?.blur?.();
const acties = {
  berichtOk() { if (bericht.wis) vergeetTafel(bericht.wis); naarBegin(); },
  open: v => open(v), maak,
  plak() { const j = leesLink($("nLink").value); if (!j) { toast("Dit is geen uitnodigingslink van Klaverjas online."); return; } blur(); return wordLid(j); },
  begin: naarBegin,
  async deelLink() {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: "Klaverjas online", text: "Kom klaverjassen aan tafel " + tafel.name, url: link() }); } catch {} return; }
    try { await navigator.clipboard.writeText(link()); toast("Link gekopieerd."); } catch { prompt("Kopieer de link:", link()); }
  },
  qr() { qrOpen = !qrOpen; render(); },
  stoel(v) {
    const s = +v, b = tafel.seats?.[s], ik = ikZit();
    if (b && b.uid !== uid && ik !== null) { toast("Hier zit " + b.n + "."); return; }
    if (!b && spel && ik !== null) return;
    stoelForm = s; render(); $("sNaam")?.focus();
  },
  stoelNee() { stoelForm = null; blur(); render(); },
  async stoelJa() {
    const n = $("sNaam").value.trim(), s = stoelForm, ik = ikZit();
    if (!n) { toast("Vul je naam in."); return; }
    LS.set("naam", n); blur();
    const p = { ["seats." + s]: { uid, n }, lastActive: nu() };
    if (ik !== null && ik !== s) p["seats." + ik] = net.WEG;
    stoelForm = null; await net.wijzigTafel(id, p); if (ik === null) menuOpen = false; render();
  },
  async opstaan() { const s = ikZit(); stoelForm = null; blur(); await net.wijzigTafel(id, { ["seats." + s]: net.WEG, lastActive: nu() }); },
  gaZitten(v) { menuOpen = true; vraag = null; stoelForm = +v; $("blad").hidden = true; render(); $("sNaam")?.focus(); },
  start: () => doe(s => s || nieuwPotje(instellingen(), Math.floor(Math.random() * 4))),
  nieuw() {
    vraag = null; menuOpen = false; const van = spel.potje;
    return doe(s => { if (s.potje !== van) throw new SpelFout("Er is al een nieuw potje."); return nieuwPotje(instellingen(), s.dealer); });
  },
  deel: () => doe(s => deel(s, OEFEN ? s.turn : ikZit())),   // bij oefenen deelt de speler ook namens de robots
  oefen() { location.href = location.pathname + "?oefenen"; },
  troef: v => doe(s => kiesTroef(s, ikZit(), v || null)),
  kaart: tikKaart,
  verzaakt: () => doe(s => meldVerzaken(s, ikZit())),
  menu(v) { menuOpen = true; vraag = stoelForm = null; $("blad").hidden = true; render(); },
  menuDicht() { menuOpen = false; stoelForm = null; blur(); render(); },
  vraag(v) { vraag = v || null; render(); },
  async nieuweLink() { await net.wijzigTafel(id, { code: nieuwId() + nieuwId().slice(0, 8) }); toast("Nieuwe link gemaakt."); },
  async weg() {
    const tid = id, s = ikZit();
    if (eigenaar()) { stops.forEach(f => f()); stops = []; await net.wisTafel(tid); }
    else { const p = { ["members." + uid]: net.WEG }; if (s !== null) p["seats." + s] = net.WEG; stops.forEach(f => f()); stops = []; await net.wijzigTafel(tid, p); }
    vraag = null; vergeetTafel(tid); naarBegin();
  }
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-doe]"); if (!b || b.disabled) return;
  try { await acties[b.dataset.doe](b.dataset.v); } catch (x) { mislukt(x); }
});
document.addEventListener("change", e => {
  if (e.target.matches?.("[data-skinkeuze]")) { zetSkin(e.target.value); e.target.blur(); toast(skin() === "strand" ? "Zeilen op, de wind staat goed!" : "Terug op het groene laken."); return; }
  const k = e.target.dataset?.set; if (!k) return;
  const v = k === "rounds" || k === "boeren" ? +e.target.value : e.target.value;
  e.target.blur();
  net.wijzigTafel(id, { ["settings." + k]: v, lastActive: nu() }).catch(mislukt);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && menuOpen) acties.menuDicht();
  if (e.key === "Enter") { const a = { nNaam: "maak", nLink: "plak", sNaam: "stoelJa" }[e.target.id]; if (a) Promise.resolve(acties[a]()).catch(mislukt); }
});
// Scherm aan houden tijdens het spelen
let slot = null;
async function houdWakker() { if (document.visibilityState !== "visible" || !spel || slot) return; try { slot = await navigator.wakeLock.request("screen"); slot.addEventListener("release", () => { slot = null; }); } catch { slot = null; } }
document.addEventListener("visibilitychange", houdWakker); document.addEventListener("pointerup", houdWakker);

// ---------- Opstarten ----------
try {
  uid = await net.start();
  const j = leesLink(location.search);
  if (OEFEN) open(net.TAFEL); else if (j) await wordLid(j); else if (mijn.length === 1) open(mijn[0].id); else { scherm = "begin"; render(); }
} catch (e) {
  console.warn(e);
  scherm = "bericht"; bericht = { kop: "Opstarten lukt niet", tekst: navigator.onLine ? "De verbinding met Firebase werd geweigerd (" + (e.code || e.message) + ")." : "Je hebt internet nodig om te spelen." }; render();
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
