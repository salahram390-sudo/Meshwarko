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
      try { debug.deviceInfo = await window.NativeBridge.getDeviceInfo?.(); } catch (_) {}
      try { debug.appInfo = await window.NativeBridge.getAppInfo?.(); } catch (_) {}
    }
  } catch (_) {}

  // طلب إذن الإشعارات من النظام
  try {
    if (window.NativeBridge?.requestNotificationPermission) {
      await window.NativeBridge.requestNotificationPermission();
    }
  } catch (e) { console.warn("requestNotificationPermission err:", e?.message); }

  // تشغيل الخدمة في الخلفية
  try {
    if (window.NativeBridge?.startBackgroundService) {
      await window.NativeBridge.startBackgroundService();
    }
  } catch (e) { console.warn("startBackgroundService err:", e?.message); }

  // حفظ التشخيص فقط بدون مسح التوكن لو مش موجود
  try {
    await updateDoc(doc(db, "users", uid), {
      bridgeDebug: JSON.stringify(debug).slice(0, 1500),
      fcmUpdatedAt: serverTimestamp()
    });
  } catch (e) {
    console.warn("bridgeDebug save err:", e?.message);
  }

  return null;
}
