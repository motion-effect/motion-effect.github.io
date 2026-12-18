/* Motion Effect Firebase core — shared web client. */
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, collection, getDocs, deleteDoc,
  serverTimestamp, query, orderBy
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAAq0yCK5oy7wrkkR11xRJXIMcOgWdSMeU",
  authDomain: "motion-effect-546f7.firebaseapp.com",
  projectId: "motion-effect-546f7",
  appId: "1:808064851735:web:b76be7bd5583c9297ba152"
};
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
export async function ensureUserProfile(user) {
  if (!user) return null;
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  const base = {
    uid: user.uid,
    email: user.email || "",
    displayName: user.displayName || "",
    photoURL: user.photoURL || "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  if (!snap.exists()) await setDoc(ref, base);
  else await setDoc(ref, {
    email: user.email || "",
    displayName: user.displayName || "",
    photoURL: user.photoURL || "",
    updatedAt: serverTimestamp()
  }, { merge: true });
  return (await getDoc(ref)).data();
}
export async function saveCloudProject(user, project) {
  if (!user) throw new Error("Silakan masuk ke akun Motion Effect terlebih dahulu.");
  if (!project || project.id == null || !project.name) throw new Error("Data proyek tidak valid.");
  const id = String(project.id).replaceAll("/", "_");
  const ref = doc(db, "users", user.uid, "projects", id);
  await setDoc(ref, {
    ownerUid: user.uid,
    projectId: String(project.id),
    name: String(project.name),
    data: project,
    updatedAt: serverTimestamp()
  }, { merge: true });
  return id;
}
export async function listCloudProjects(user) {
  if (!user) throw new Error("Silakan masuk ke akun Motion Effect terlebih dahulu.");
  const ref = collection(db, "users", user.uid, "projects");
  const snap = await getDocs(query(ref, orderBy("updatedAt", "desc")));
  return snap.docs.map(item => ({ cloudId: item.id, ...item.data() }));
}
export async function deleteCloudProject(user, id) {
  if (!user) throw new Error("Silakan masuk ke akun Motion Effect terlebih dahulu.");
  await deleteDoc(doc(db, "users", user.uid, "projects", String(id)));
}

export async function loadUserProfile(user) {
  if (!user) return null;
  const snap = await getDoc(doc(db, "users", user.uid));
  return snap.exists() ? snap.data() : null;
}
export async function saveUserProfile(user, profile) {
  if (!user) throw new Error("Silakan masuk terlebih dahulu.");
  const payload = { ...profile, uid: user.uid, email: user.email || "", updatedAt: serverTimestamp() };
  await setDoc(doc(db, "users", user.uid), payload, { merge: true });
  return payload;
}
