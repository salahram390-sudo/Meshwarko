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

function linkPushUser(uid, debug) {
  if (!window.WebToApk) return;

  // استخدام AppMint helper إذا كان متاحاً
  if (window.AppMint && typeof window.AppMint.enableNotifications === "function") {
    window.AppMint.enableNotifications().then(res => {
      debug.enableNotificationsResult = JSON.stringify(res);
    }).catch(e => {
      debug.enableNotificationsError = String(e?.message || e);
    });
  }

  // ربط المستخدم عبر WebToApk (يعمل فقط إذا كان AppMint Push مفعلاً في البناء)
  if (typeof window.WebToApk.setPushUser === "function") {
    const res = window.WebToApk.setPushUser(String(uid));
    debug.setPushUserResult = String(res);
  }

  // قراءة الحالة
  debug.pushUser = window.WebToApk.getPushUser?.() || "";
  debug.pushTags = window.WebToApk.getPushTags?.() || "{}";
}
async function initNativeOneSignal(uid, debug) {
  try {
    if (!window.cordova && !window.Capacitor) return;

    if (!window.plugins?.OneSignal && window.cordova) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 3000);
        document.addEventListener("deviceready", () => { clearTimeout(t); resolve(); }, { once: true });
      });
    }

    const Geo = window.Capacitor?.Plugins?.Geolocation;
    if (Geo?.requestPermissions) {
      try { await Geo.requestPermissions({ permissions: ["location", "coarseLocation"] }); } catch (_) {}
    }

    const nativeOS = window.plugins?.OneSignal;
    if (!nativeOS) return;

    if (!window.__osNativeInit) {
      if (typeof nativeOS.initialize === "function") {
        nativeOS.initialize("e4c91cce-d41e-4553-8de6-f7a9651a1a76");
      }
      try {
        nativeOS.Notifications?.requestPermission?.(true);
        nativeOS.Notifications?.addEventListener?.("foregroundWillDisplay", (event) => {
          try { event.preventDefault(); event.notification.display(); } catch (_) {}
        });
      } catch (_) {}
      window.__osNativeInit = true;
    }

    if (uid && typeof nativeOS.login === "function") {
      await nativeOS.login(String(uid));
      debug.nativeOneSignalLogin = "ok";
    }
  } catch (e) {
    debug.nativeOneSignalError = String(e?.message || e);
  }
}

export async function initFirebaseMessaging(uid) {
  if (!uid) return null;

  const debug = {
    hasWebToApk: !!window.WebToApk,
    hasCapacitor: !!window.Capacitor,
    hasCordova: !!window.cordova,
    nativeOneSignalLogin: null,
    nativeOneSignalError: null,
  };

  await initNativeOneSignal(uid, debug);

  try {
    await updateDoc(doc(db, "users", uid), {
      bridgeDebug: JSON.stringify(debug),
      fcmUpdatedAt: serverTimestamp()
    });
  } catch (_) {}

  return null;
}
export async function sendPushToUser(userId, title, body) {
  if (window.AppMint && typeof window.AppMint.notifyUser === "function") {
    try {
      const result = await window.AppMint.notifyUser(userId, { title, body });
      console.log("✅ Notification sent:", result);
    } catch (error) {
      console.warn("❌ Failed to send notification:", error);
    }
  } else {
    console.warn("AppMint.notifyUser is not available.");
  }
}
