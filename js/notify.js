import { $, escapeHtml } from "./utils.js";

let requestLoopAudio = null;

export async function ensureNotificationPermission(ask = true) {
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      return "granted";
    }
    if (!ask) {
      return ("Notification" in window) ? Notification.permission : "unsupported";
    }

    if (window.OneSignal && window.OneSignal.Notifications &&
        typeof window.OneSignal.Notifications.requestPermission === "function") {
      const ok = await window.OneSignal.Notifications.requestPermission();
      return ok ? "granted" : "denied";
    }

    if (!("Notification" in window)) return "unsupported";
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return ("Notification" in window) ? Notification.permission : "unsupported";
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

export async function notify({ 
  title, 
  body, 
  tag = "mashwark", 
  vibrate = true, 
  sound = true,
  icon = "./logo.png"
}) {
  toast(title, body);

  if (sound) {
    if (tag.includes("request") || tag === "new-ride-request") {
      startRequestSound();
    } else {
      playSound("notify");
    }
  }

  if (vibrate && navigator.vibrate) navigator.vibrate([80, 40, 80]);
}
