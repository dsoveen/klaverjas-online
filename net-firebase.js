// Verbinding met Firestore.
//   tafels/{id}             naam, code, leden, plaatsen, spelregels
//   tafels/{id}/spel/nu     het lopende potje (openbaar voor de tafel)
//   tafels/{id}/handen/{n}  kaarten van plaats n: alleen leesbaar voor wie daar zit
//   tafels/{id}/potjes/{id} afgelopen potjes
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, collection, setDoc, updateDoc, onSnapshot, getDocs, writeBatch, runTransaction, deleteField
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { FIREBASE } from "./config.js";

export const WEG = Symbol("weg");
let db;
const tafel = id => doc(db, "tafels", id), spelDoc = id => doc(db, "tafels", id, "spel", "nu");

export function start() {
  const app = initializeApp({ ...FIREBASE, authDomain: FIREBASE.projectId + ".firebaseapp.com" });
  // Bewust geen opslag op het toestel: online spelen kan niet zonder verbinding, en zo blijven er geen kaarten achter
  db = getFirestore(app);
  const auth = getAuth(app);
  return new Promise((ok, mis) => {
    const stop = onAuthStateChanged(auth, u => { if (u) { stop(); ok(u.uid); } else signInAnonymously(auth).catch(mis); }, mis);
  });
}
export const nieuwTafelId = () => doc(collection(db, "tafels")).id;
export const maakTafel = (id, data) => setDoc(tafel(id), data);
export function wijzigTafel(id, patch) {
  const p = {};
  for (const k in patch) p[k] = patch[k] === WEG ? deleteField() : patch[k];
  return updateDoc(tafel(id), p);
}
// Eigen wijzigingen pas melden als de server ze heeft. Anders vraagt de app bijvoorbeeld de kaarten op
// voordat de server weet dat je op die plaats zit, en wordt dat geweigerd.
const een = (ref, cb, mis) => onSnapshot(ref, { includeMetadataChanges: true }, s => { if (s.metadata.hasPendingWrites || (!s.exists() && s.metadata.fromCache)) return; cb(s.exists() ? s.data() : null); }, mis);
export const volgTafel = (id, cb, mis) => een(tafel(id), cb, mis);
export const volgSpel = (id, cb, mis) => een(spelDoc(id), cb, mis);
export const volgHand = (id, seat, cb, mis) => een(doc(db, "tafels", id, "handen", String(seat)), cb, mis);
export const volgPotjes = (id, cb, mis) => onSnapshot(collection(db, "tafels", id, "potjes"), q => cb(q.docs.map(d => ({ id: d.id, ...d.data() }))), mis);

// Eén zet: lees de stand, reken de nieuwe uit, schrijf alles in één keer. Twee telefoons tegelijk kan dus niet misgaan.
export const zet = (id, fn) => runTransaction(db, async tx => {
  const s = await tx.get(spelDoc(id)), uit = fn(s.exists() ? s.data() : null);
  tx.set(spelDoc(id), uit.spel);
  if (uit.handen) uit.handen.forEach((h, i) => tx.set(doc(db, "tafels", id, "handen", String(i)), h));
  if (uit.potje) tx.set(doc(db, "tafels", id, "potjes", uit.potje.id), uit.potje.doc);
});
export async function wisTafel(id) {
  // De tafel zelf gaat als laatste: de regels hebben hem nodig om te zien wie eigenaar is
  const p = await getDocs(collection(db, "tafels", id, "potjes"));
  for (let i = 0; i < p.docs.length; i += 400) { const b = writeBatch(db); p.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
  const b = writeBatch(db);
  for (let i = 0; i < 4; i++) b.delete(doc(db, "tafels", id, "handen", String(i)));
  b.delete(spelDoc(id)); b.delete(tafel(id));
  await b.commit();
}
