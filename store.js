/**
 * store.js
 * 資料層：有設定 Firebase 就多人即時同步，否則存在 localStorage。
 * 身分使用 Firebase 匿名登入；旅團以邀請碼當作文件 ID。
 */
import { firebaseConfig } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.0";
const SESSION_KEY = "TRAVEL_APP_SESSION"; // { code, name }
const LOCAL_KEY = "TRAVEL_APP_LOCAL_DATA";

export const isOnline = Boolean(firebaseConfig.apiKey);
let fs, db, uid = "local";

export async function initStore() {
    if (!isOnline) return;
    const [{ initializeApp }, auth, firestore] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-auth.js`),
        import(`${SDK}/firebase-firestore.js`)
    ]);
    const app = initializeApp(firebaseConfig);
    const authInstance = auth.getAuth(app);
    await authInstance.authStateReady();
    const user = authInstance.currentUser || (await auth.signInAnonymously(authInstance)).user;
    uid = user.uid;
    fs = firestore;
    db = fs.getFirestore(app);
}

export function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; }
}
const setSession = (s) => localStorage.setItem(SESSION_KEY, JSON.stringify(s));
export const leaveGroup = () => localStorage.removeItem(SESSION_KEY);

/* ---------- 單機模式 ---------- */
const listeners = new Set();
function readLocal() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch { return {}; }
}
function writeLocal(data) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
    listeners.forEach((fn) => fn());
}
function watchLocal(pick, callback) {
    const emit = () => callback(pick(readLocal()));
    listeners.add(emit);
    emit();
    return () => listeners.delete(emit);
}
window.addEventListener("storage", () => listeners.forEach((fn) => fn()));

/* ---------- 旅團 ---------- */
function newCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return [...crypto.getRandomValues(new Uint8Array(8))].map((n) => chars[n % chars.length]).join("");
}

export async function createGroup({ name, ...info }) {
    const code = newCode();
    const group = { ...info, members: [uid], names: { [uid]: name } };
    if (isOnline) await fs.setDoc(fs.doc(db, "groups", code), group);
    else writeLocal({ ...readLocal(), [code]: { group, itinerary: {}, expenses: {} } });
    setSession({ code, name });
}

export async function joinGroup(code, name) {
    if (isOnline) {
        const ref = fs.doc(db, "groups", code);
        const snap = await fs.getDoc(ref);
        if (!snap.exists()) throw new Error("NOT_FOUND");
        if (snap.data().members.includes(uid)) await fs.updateDoc(ref, { [`names.${uid}`]: name });
        else await fs.updateDoc(ref, { members: fs.arrayUnion(uid), [`names.${uid}`]: name });
    } else {
        const data = readLocal();
        if (!data[code]) throw new Error("NOT_FOUND");
        data[code].group.names[uid] = name;
        writeLocal(data);
    }
    setSession({ code, name });
}

export function watchGroup(code, callback, onError) {
    if (!isOnline) return watchLocal((d) => d[code]?.group || null, callback);
    return fs.onSnapshot(fs.doc(db, "groups", code), (s) => callback(s.exists() ? s.data() : null), onError);
}

/* ---------- 行程 (itinerary) 與費用 (expenses) ---------- */
export function watchList(code, kind, callback, onError) {
    if (!isOnline) {
        return watchLocal((d) => Object.entries(d[code]?.[kind] || {}).map(([id, v]) => ({ ...v, id })), callback);
    }
    return fs.onSnapshot(fs.collection(db, "groups", code, kind),
        (s) => callback(s.docs.map((x) => ({ ...x.data(), id: x.id }))), onError);
}

export async function addEntry(code, kind, entry) {
    if (isOnline) return fs.addDoc(fs.collection(db, "groups", code, kind), entry);
    const data = readLocal();
    data[code][kind][newCode()] = entry;
    writeLocal(data);
}

export async function removeEntry(code, kind, id) {
    if (isOnline) return fs.deleteDoc(fs.doc(db, "groups", code, kind, id));
    const data = readLocal();
    delete data[code][kind][id];
    writeLocal(data);
}

export async function updateEntry(code, kind, id, patch) {
    if (isOnline) return fs.updateDoc(fs.doc(db, "groups", code, kind, id), patch);
    const data = readLocal();
    Object.assign(data[code][kind][id], patch);
    writeLocal(data);
}

export async function updateGroup(code, patch) {
    if (isOnline) return fs.updateDoc(fs.doc(db, "groups", code), patch);
    const data = readLocal();
    Object.assign(data[code].group, patch);
    writeLocal(data);
}
