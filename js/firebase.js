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

  const saveToUser = async (extra = {}) => {
    try {
      await updateDoc(doc(db, "users", uid), {
        ...extra,
        fcmUpdatedAt: serverTimestamp()
      });
    } catch (e) {
      console.warn("saveToUser error:", e?.message);
    }
  };

  // استقبال التوكن لو الجسر يرسله عبر callback
  window.onFCMToken = async (t) => {
    if (t) {
      console.log("FCM token from callback:", t);
      await saveToUser({ fcmToken: String(t) });
    }
  };
  window.onFcmToken = window.onFCMToken;

  // جمع معلومات الجسر للتشخيص
  const debug = {
    hasNativeBridge: !!window.NativeBridge,
    hasFlutterWebView: !!window.FlutterWebView,
    hasAndroid: !!window.Android,
    hasMedian: !!window.median,
    keys: []
  };
  try {
    if (window.NativeBridge) debug.keys = Object.keys(window.NativeBridge);
  } catch (_) {}
  try {
    if (window.FlutterWebView) {
      debug.keys.push(...Object.keys(window.FlutterWebView).map(k => "FlutterWebView." + k));
    }
  } catch (_) {}

  let token = null;

  const tryGetToken = async () => {
    try {
      if (window.NativeBridge) {
        const nb = window.NativeBridge;
        if (typeof nb.getFCMToken === "function") token = await nb.getFCMToken();
        else if (typeof nb.getFcmToken === "function") token = await nb.getFcmToken();
        else if (typeof nb.getFirebaseToken === "function") token = await nb.getFirebaseToken();
        else if (typeof nb.getPushToken === "function") token = await nb.getPushToken();
        else if (typeof nb.getToken === "function") token = await nb.getToken();
      }
      if (!token && window.median?.messaging?.getToken) {
        token = await window.median.messaging.getToken();
      }
      if (!token && window.fcmToken) token = window.fcmToken;
    } catch (e) {
      console.warn("get token err:", e?.message || e);
    }
    return token;
  };

  token = await tryGetToken();

  // نحاول كذا مرة خلال 8 ثواني لو الجسر لسه بيجهز
  for (let i = 0; i < 8 && !token; i++) {
    await new Promise(r => setTimeout(r, 1000));
    token = await tryGetToken();
  }

  // طلب إذن الإشعارات من الجسر إن وجد
  try {
    if (window.NativeBridge?.requestNotificationPermission) {
      await window.NativeBridge.requestNotificationPermission();
    }
  } catch (_) {}

  // حفظ النتيجة + معلومات التشخيص في Firestore
  await saveToUser({
    fcmToken: token || null,
    bridgeDebug: JSON.stringify(debug).slice(0, 1500)
  });

  console.log("FCM init done. token:", token ? "OK" : "null", debug);
  return token;
}
