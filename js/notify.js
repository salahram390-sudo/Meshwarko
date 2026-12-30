import { $, escapeHtml } from "./utils.js";

let requestLoopAudio = null;

export async function ensureNotificationPermission(ask = true) {
  try {
    if (window.Capacitor) return "granted";

    const webToApk = window.WebToApk;

    if (webToApk) {
      try {
        if (typeof webToApk.requestNotificationPermission === "function") {
          await webToApk.requestNotificationPermission();
        }

        if (typeof webToApk.enableNotifications === "function") {
          await webToApk.enableNotifications();
        }
      } catch (e) {
        console.warn("WebToApk permission error:", e);
      }
    }

    if (window.OneSignal?.Notifications?.requestPermission && ask) {
      const ok = await window.OneSignal.Notifications.requestPermission();
      return ok ? "granted" : "denied";
    }

    if (!("Notification" in window)) {
      return webToApk ? "granted" : "unsupported";
    }

    if (Notification.permission === "granted") return "granted";
    if (!ask) return Notification.permission;

    return await Notification.requestPermission();

  } catch (err) {
    console.error("Notification permission error:", err);
    return ("Notification" in window)
      ? Notification.permission
      : "unsupported";
  }
}

export function playSound(type = "notify") {
  let file = "./assets/sounds/notify.mp3";
  if (type === "request") file = "./assets/sounds/request.mp3";
  else if (type === "success") file = "./assets/sounds/success.mp3";
  else if (type === "offer") file = "./assets/sounds/offer.mp3";
  else if (type === "accepted") file = "./assets/sounds/accepted.mp3";
  else if (type === "arrived") file = "./assets/sounds/arrived.mp3";
  else if (type === "started") file = "./assets/sounds/started.mp3";
  else if (type === "cancel") file = "./assets/sounds/cancel.mp3";
  else if (type === "message") file = "./assets/sounds/message.mp3";

  if (window.median && window.median.android && window.median.android.audio) {
    try { window.median.android.audio.requestFocus(); } catch (_) {}
  }

  const audio = new Audio(file);
  audio.volume = 1.0;
  audio.play().catch(() => {});
}

export function startRequestSound() {
  try {
    stopRequestSound();
    requestLoopAudio = new Audio("./assets/sounds/request.mp3");
    requestLoopAudio.loop = true;
    requestLoopAudio.volume = 0.9;
    requestLoopAudio.play().catch(e => console.warn("Request sound failed", e));
  } catch (e) {
    console.warn("startRequestSound failed:", e);
  }
}

export function stopRequestSound() {
  try {
    if (requestLoopAudio) {
      requestLoopAudio.pause();
      requestLoopAudio.currentTime = 0;
      requestLoopAudio = null;
    }
  } catch (e) {
    console.warn("stopRequestSound error:", e);
    requestLoopAudio = null;
  }
}

export function toast(title, message, ms = 3500) {
  const root = document.getElementById("toastRoot");
  if (!root) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `
    <div>
      <b>${escapeHtml(title)}</b>
      <div class="muted small">${escapeHtml(message)}</div>
    </div>
    <button class="x" aria-label="close">×</button>
  `;
  el.querySelector(".x").onclick = () => el.remove();
  root.appendChild(el);
  setTimeout(() => { if (el.isConnected) el.remove(); }, ms);
}

// ============ إشعار أندرويد أصلي عبر WebToApk ============
function nativeNotify(title, body, tag) {
  const w = window.WebToApk;
  if (!w) return;

  const payload = {
    id: String(tag || Date.now()),
    title: String(title || ""),
    body: String(body || ""),
    tag: String(tag || "")
  };

  const safeCall = (fn) => {
    try { return fn(); } catch (e) { console.warn("nativeNotify call failed:", e); return undefined; }
  };

  // 1) showNotification
  if (typeof w.showNotification === "function") {
    if (w.showNotification.length >= 2) {
      safeCall(() => w.showNotification(payload.title, payload.body, payload.tag));
    } else {
      let r = safeCall(() => w.showNotification(payload));
      if (r === undefined) safeCall(() => w.showNotification(JSON.stringify(payload)));
    }
  }

  // 2) notify
  if (typeof w.notify === "function") {
    if (w.notify.length >= 2) {
      safeCall(() => w.notify(payload.title, payload.body));
    } else {
      let r = safeCall(() => w.notify(payload));
      if (r === undefined) safeCall(() => w.notify(JSON.stringify(payload)));
    }
  }

  // 3) wbNotify
  if (typeof w.wbNotify === "function") {
    if (w.wbNotify.length >= 2) {
      safeCall(() => w.wbNotify(payload.title, payload.body));
    } else {
      let r = safeCall(() => w.wbNotify(payload));
      if (r === undefined) safeCall(() => w.wbNotify(JSON.stringify(payload)));
    }
  }
}

export async function notify({
  title,
  body,
  tag = "mashwark",
  vibrate = true,
  sound = true,
  icon = "./logo.png"
}) {
  // 1) توست داخل الصفحة
  toast(title, body);

  // 2) إشعار أندرويد أصلي (يظهر في شريط الإشعارات والشاشة المقفولة)
  nativeNotify(title, body, tag);

  // 3) الصوت
  if (sound) {
    if (tag.includes("request") || tag === "new-ride-request") {
      startRequestSound();
    } else {
      playSound("notify");
    }
  }

  // 4) الاهتزاز
  if (vibrate && navigator.vibrate) navigator.vibrate([80, 40, 80]);
}
