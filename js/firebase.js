// Firebase 초기화 + 인증 + Firestore 헬퍼
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut, updateProfile,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getFirestore, doc, setDoc, getDoc, deleteDoc, collection, addDoc,
  getDocs, query, orderBy, limit, serverTimestamp, writeBatch,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

const MAX_SEARCHES = 20; // 사용자별 최근 검색 보관 개수

// ---------------- 인증 ----------------
export async function signUp(name, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  await setDoc(doc(db, 'users', cred.user.uid), {
    name, email, createdAt: serverTimestamp(),
  });
  return cred.user;
}

export function signIn(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function logout() {
  return signOut(auth);
}

// 로그인 상태가 확인될 때까지 기다린 뒤 user(또는 null)를 돌려줌
export function waitForUser() {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => { unsub(); resolve(user); });
  });
}

// 로그인 필요 페이지: 비로그인이면 login.html로 이동
export async function requireAuth() {
  const user = await waitForUser();
  if (!user) {
    location.replace('login.html');
    throw new Error('로그인이 필요합니다.');
  }
  return user;
}

export async function getProfile(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

// ---------------- 북마크 ----------------
// 문서 ID = "nx_ny" → 같은 격자 지역은 한 번만 저장
const bmId = (nx, ny) => `${nx}_${ny}`;

export async function addBookmark(uid, region) {
  await setDoc(doc(db, 'users', uid, 'bookmarks', bmId(region.nx, region.ny)), {
    name: region.name, nx: region.nx, ny: region.ny, createdAt: serverTimestamp(),
  });
}

export function removeBookmark(uid, nx, ny) {
  return deleteDoc(doc(db, 'users', uid, 'bookmarks', bmId(nx, ny)));
}

export async function isBookmarked(uid, nx, ny) {
  const snap = await getDoc(doc(db, 'users', uid, 'bookmarks', bmId(nx, ny)));
  return snap.exists();
}

export async function listBookmarks(uid) {
  const q = query(collection(db, 'users', uid, 'bookmarks'), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ---------------- 최근 검색 기록 ----------------
// entry: { page: 'outfit' | 'activity', name, nx, ny, filters: {...} }
export async function addSearch(uid, entry) {
  const col = collection(db, 'users', uid, 'searches');
  await addDoc(col, { ...entry, createdAt: serverTimestamp() });

  // 오래된 기록 정리 (MAX_SEARCHES 초과분 삭제)
  const snap = await getDocs(query(col, orderBy('createdAt', 'desc')));
  if (snap.size > MAX_SEARCHES) {
    const batch = writeBatch(db);
    snap.docs.slice(MAX_SEARCHES).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

export async function listSearches(uid, max = MAX_SEARCHES) {
  const q = query(collection(db, 'users', uid, 'searches'), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export function deleteSearch(uid, id) {
  return deleteDoc(doc(db, 'users', uid, 'searches', id));
}

export async function clearSearches(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'searches'));
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
