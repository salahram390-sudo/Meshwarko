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
export async function initFirebaseMessaging(uid) {
  if (!uid) return null;

  const saveToken = async (token) => {
    if (!token || typeof token !== "string" || token.length < 20) return;
    try {
      await updateDoc(doc(db, "users", uid), {
        fcmToken: token,
        fcmUpdatedAt: serverTimestamp()
      });
      console.log("✅ FCM Token saved:", token);
    } catch (e) {
      console.warn("saveToken error:", e?.message);
    }
  };

  // 1) استقبال التوكن لو WebToApp بينده على دالة في الصفحة
  window.onFCMToken = async (t) => { if (t) await saveToken(String(t)); };
  window.onFcmToken = window.onFCMToken;

  // 2) استقبال حدث FlutterFcmToken (لو مدعوم)
  window.addEventListener("FlutterFcmToken", (event) => {
    const token = event.detail?.token || event.detail || window.FlutterFcm;
    if (token) saveToken(String(token));
  });

  // 3) تشخيص الجسر
  const debug = {
    hasNativeBridge: !!window.NativeBridge,
    hasFlutterWebView: !!window.FlutterWebView,
    hasAndroid: !!window.Android,
    hasMedian: !!window.median,
  };

  try {
    if (window.NativeBridge) {
      try { debug.notifEnabled = await window.NativeBridge.areNotificationsEnabled?.(); } catch (_) {}
      try { debug.notifPermState = await window.NativeBridge.getNotificationPermissionState?.(); } catch (_) {}
    }
  } catch (_) {}

  // 4) طلب إذن الإشعارات وتشغيل خدمة الخلفية
  try {
    if (window.NativeBridge?.requestNotificationPermission) {
      await window.NativeBridge.requestNotificationPermission();
    }
  } catch (e) { console.warn("requestNotificationPermission err:", e?.message); }

  try {
    if (window.NativeBridge?.startBackgroundService) {
      await window.NativeBridge.startBackgroundService();
    }
  } catch (e) { console.warn("startBackgroundService err:", e?.message); }

  // 5) محاولات إضافية لجلب التوكن لو متاح مباشرة
  try {
    if (window.FlutterWebView?.postMessage) {
      window.FlutterWebView.postMessage(JSON.stringify({ type: "getFcmToken" }));
    }
    if (window.WebToApp?.call) {
      const t = await window.WebToApp.call("getFcmToken");
      if (t) await saveToken(String(t));
    }
    if (window.fcmToken) await saveToken(String(window.fcmToken));
  } catch (_) {}

  // 6) حفظ التشخيص فقط بدون مسح التوكن
  try {
    await updateDoc(doc(db, "users", uid), {
      bridgeDebug: JSON.stringify(debug).slice(0, 1500)
    });
  } catch (e) {
    console.warn("bridgeDebug save err:", e?.message);
  }

  return null;
}
