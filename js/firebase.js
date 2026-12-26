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

  // 1. الاستماع لحدث FlutterFcmToken
  window.addEventListener("FlutterFcmToken", (event) => {
    const token = event.detail?.token || event.detail || window.FlutterFcm;
    if (token) saveToken(String(token));
  });

  // 2. قراءة المتغير العام FlutterFcm فورًا
  if (window.FlutterFcm) {
    saveToken(String(window.FlutterFcm));
  }

  // 3. طلب التوكن من التطبيق الأصلي
  try {
    if (window.FlutterWebView?.postMessage) {
      window.FlutterWebView.postMessage(JSON.stringify({ type: "getFcmToken" }));
    }
  } catch (_) {}

  // 4. التشخيص
  const debug = {
    hasNativeBridge: !!window.NativeBridge,
    hasFlutterWebView: !!window.FlutterWebView,
    notifEnabled: null,
    notifPermState: null,
    deviceInfo: null,
    appInfo: null,
    bgRunning: null,
    flutterFcm: !!window.FlutterFcm,
  };

  try {
    if (window.NativeBridge) {
      try { debug.notifEnabled = await window.NativeBridge.areNotificationsEnabled?.(); } catch (_) {}
      try { debug.notifPermState = await window.NativeBridge.getNotificationPermissionState?.(); } catch (_) {}
      try { debug.deviceInfo = await window.NativeBridge.getDeviceInfo?.(); } catch (_) {}
      try { debug.appInfo = await window.NativeBridge.getAppInfo?.(); } catch (_) {}
      try { debug.bgRunning = await window.NativeBridge.isBackgroundServiceRunning?.(); } catch (_) {}
      try { await window.NativeBridge.requestNotificationPermission?.(); } catch (_) {}
      try { await window.NativeBridge.startBackgroundService?.(); } catch (_) {}
    }
  } catch (_) {}

  try {
    await updateDoc(doc(db, "users", uid), {
      bridgeDebug: JSON.stringify(debug).slice(0, 1800),
      fcmUpdatedAt: serverTimestamp()
    });
  } catch (e) {
    console.warn("bridgeDebug save err:", e?.message);
  }

  return null;
}
