import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  initializeFirestore, getFirestore, doc, updateDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { getAuth, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBY72SkEi6HX4R9fSYAQhnYCLVbPu-W4Ko",
  authDomain: "meshwarkomm.firebaseapp.com",
  projectId: "meshwarkomm",
  storageBucket: "meshwarkomm.firebasestorage.app",
  messagingSenderId: "889669815551",
  appId: "1:889669815551:web:b47e9dcf775e4c1eff10ca",
  measurementId: "G-SDWD0EMRRF",
};

export const app = initializeApp(firebaseConfig);

let db;
try {
  db = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
    useFetchStreams: false,
  });
} catch (_) {
  db = getFirestore(app);
}

export const auth = getAuth(app);

setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn("Auth persistence warning:", err?.message || err);
});

export { db };

window.__auth = auth;
window.__db = db;

// ================= FCM Native (WebToApp) =================

// متغير عام لتخزين التوكن فور وصوله
window.__fcmToken = window.__fcmToken || null;
window.__fcmTokenPromise = window.__fcmTokenPromise || new Promise((resolve) => {
  // إذا كان التوكن موجوداً مسبقاً
  if (window.FlutterFcm) {
    window.__fcmToken = String(window.FlutterFcm);
    resolve(window.__fcmToken);
    return;
  }

  // الاستماع لحدث FlutterFcmToken
  window.addEventListener("FlutterFcmToken", (event) => {
    const token = event.detail?.token || event.detail || window.FlutterFcm;
    if (token) {
      window.__fcmToken = String(token);
      resolve(window.__fcmToken);
    }
  });

  // فحص دوري احتياطي للمتغير العام
  const interval = setInterval(() => {
    if (window.FlutterFcm) {
      window.__fcmToken = String(window.FlutterFcm);
      clearInterval(interval);
      resolve(window.__fcmToken);
    }
  }, 500);
});

export async function initFirebaseMessaging(uid) {
  if (!uid) return null;

  const saveToken = async (token) => {
    if (!token || typeof token !== "string" || token.length < 20) return;
    await updateDoc(doc(db, "users", uid), {
      fcmToken: token,
      fcmUpdatedAt: serverTimestamp()
    });
  };

  // محاولة الحصول على التوكن من أداة Website 2 APK Builder
  let token = null;
  try {
    if (window.Website2APK && typeof window.Website2APK.getFirebaseDeviceToken === "function") {
      token = window.Website2APK.getFirebaseDeviceToken();
    }
  } catch (e) {
    console.warn("Website2APK token error:", e);
  }

  if (token) {
    await saveToken(token);
  } else {
    console.warn("لم يتم العثور على توكن من Website2APK");
  }

  // حفظ التشخيص
  try {
    await updateDoc(doc(db, "users", uid), {
      bridgeDebug: JSON.stringify({
        hasWebsite2APK: !!window.Website2APK,
        tokenReceived: !!token
      }).slice(0, 1500)
    });
  } catch (_) {}

  return token;
}
