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

function linkOneSignalUser(uid) {
  try {
    // 1) جسر تطبيق AppMint / WebToApk
    if (window.WebToApk) {
      if (typeof window.WebToApk.setOneSignalUser === "function") {
        window.WebToApk.setOneSignalUser(uid);
        console.log("✅ WebToApk OneSignal user linked:", uid);
      }
      if (typeof window.WebToApk.setPushUser === "function") {
        window.WebToApk.setPushUser(uid);
        console.log("✅ WebToApk Push user linked:", uid);
      }
    }

    // 2) احتياطي لو OneSignal Web موجود
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async function (OneSignal) {
      try {
        if (OneSignal?.login) await OneSignal.login(uid);
      } catch (_) {}
    });
  } catch (e) {
    console.warn("OneSignal link error:", e);
  }
}

async function linkPushUser(uid) {
  try {
    if (!window.WebToApk) return;

    // 1) طلب إذن الإشعارات
    try {
      if (typeof window.WebToApk.requestNotificationPermission === "function") {
        await window.WebToApk.requestNotificationPermission();
      }
    } catch (_) {}

    // 2) تفعيل الإشعارات
    try {
      if (typeof window.WebToApk.enableNotifications === "function") {
        await window.WebToApk.enableNotifications();
      }
    } catch (_) {}

    // 3) ربط المستخدم بالإشعارات
    try {
      if (typeof window.WebToApk.setPushUser === "function") {
        await window.WebToApk.setPushUser(String(uid));
        console.log("✅ WebToApk setPushUser:", uid);
      }
    } catch (e) {
      console.warn("setPushUser error:", e);
    }
  } catch (e) {
    console.warn("linkPushUser error:", e);
  }
}

export async function initFirebaseMessaging(uid) {
  if (!uid) return null;

  const debug = {
    hasWebToApk: !!window.WebToApk,
    notifPermState: null,
    notifEnabled: null,
    pushUser: null,
    pushTags: null,
    requested: false,
  };

  if (window.WebToApk) {
    try {
      try { debug.notifPermState = await window.WebToApk.getNotificationPermission?.(); } catch (_) {}
      try { debug.notifEnabled = await window.WebToApk.getNotificationState?.(); } catch (_) {}

      await linkPushUser(uid);
      debug.requested = true;

      try { debug.notifPermState = await window.WebToApk.getNotificationPermission?.(); } catch (_) {}
      try { debug.notifEnabled = await window.WebToApk.getNotificationState?.(); } catch (_) {}
      try { debug.pushUser = await window.WebToApk.getPushUser?.(); } catch (_) {}
      try { debug.pushTags = await window.WebToApk.getPushTags?.(); } catch (_) {}
    } catch (e) {
      console.warn("WebToApk init error:", e);
    }
  }

  try {
    await updateDoc(doc(db, "users", uid), {
      bridgeDebug: JSON.stringify(debug),
      fcmUpdatedAt: serverTimestamp()
    });
  } catch (_) {}

  return null;
}
