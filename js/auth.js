import { auth, db, initFirebaseMessaging } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

import {
  doc, setDoc, getDoc, updateDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

import { $, setText } from "./utils.js";
import { loadEgyptAdmin, fillSelect, renderVehicleGrid } from "./admin_data.js";
import { ensureNotificationPermission } from "./notify.js";

let isAuthProcessing = false;
let isRedirecting = false;
let adminInitialized = false;

// دالة ذكية: لو المدخل أرقام، بتحولها لإيميل وهمي، ولو إيميل بتسيبه زي ما هو
function formatEmailOrPhone(input) {
  const val = String(input || "").trim();
  if (/^[0-9]{10,15}$/.test(val)) {
    return val + "@meshwarko.com";
  }
  return val;
}

// ========== Custom Select Bottom Sheet ==========
function initCustomSelects() {
  const sheet = document.getElementById("customSelectSheet");
  const optionsEl = document.getElementById("customSelectOptions");
  const titleEl = document.getElementById("customSelectTitle");
  const closeBtn = document.getElementById("customSelectClose");
  if (!sheet || !optionsEl || !titleEl) return;

  const closeSheet = () => sheet.classList.add("hidden");
  closeBtn?.addEventListener("click", closeSheet);
  sheet.querySelector(".custom-select-backdrop")?.addEventListener("click", closeSheet);

  const openSheet = (selectEl, label) => {
    titleEl.textContent = label || "اختر";
    optionsEl.innerHTML = "";
    const currentVal = selectEl.value;
    [...selectEl.options].forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "custom-select-option" + (opt.value === currentVal ? " active" : "");
      btn.textContent = opt.textContent || opt.value || "—";
      btn.addEventListener("click", () => {
        selectEl.value = opt.value;
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        closeSheet();
      });
      optionsEl.appendChild(btn);
    });
    sheet.classList.remove("hidden");
  };

  document.querySelectorAll(".select-wrap").forEach((wrap) => {
    const select = wrap.querySelector("select");
    if (!select) return;
    select.addEventListener("mousedown", (e) => e.preventDefault());
    select.addEventListener("touchstart", (e) => {
      e.preventDefault();
      const label = wrap.closest(".form-row")?.querySelector(".label")?.textContent?.trim() || "اختر";
      openSheet(select, label);
    }, { passive: false });
    select.addEventListener("click", (e) => {
      e.preventDefault();
      const label = wrap.closest(".form-row")?.querySelector(".label")?.textContent?.trim() || "اختر";
      openSheet(select, label);
    });
  });
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCustomSelects);
} else {
  initCustomSelects();
}

// ========== استبدال alert() بواجهة مخصصة ==========
window.alert = function(message) {
  const modal = document.getElementById("customAlert");
  const msg = document.getElementById("customAlertMessage");
  if (!modal || !msg) {
    console.warn("Alert:", message);
    return;
  }
  msg.textContent = String(message);
  modal.classList.remove("hidden");
};

document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("customAlertBtn");
  const modal = document.getElementById("customAlert");
  if (btn && modal) {
    btn.addEventListener("click", () => modal.classList.add("hidden"));
    modal.querySelector(".custom-alert-backdrop")?.addEventListener("click", () => modal.classList.add("hidden"));
  }
});

const tabLogin = $("#tabLogin");
const tabRegister = $("#tabRegister");
const loginForm = $("#loginForm");
const registerForm = $("#registerForm");
const loginHint = $("#loginHint");
const regHint = $("#regHint");
const btnLogout = $("#btnLogout");

const rolePassenger = $("#rolePassenger");
const roleDriver = $("#roleDriver");
const roleHint = $("#roleHint");
const adminEntryBtn = $("#adminEntryBtn");

const passengerExtras = $("#passengerExtras");
const driverExtras = $("#driverExtras");
const passengerExtrasLogin = $("#passengerExtrasLogin");
const driverExtrasLogin = $("#driverExtrasLogin");

let role = "passenger";
let admin = null;

const pGov = $("#pGov");
const pCenter = $("#pCenter");

const pGovLogin = $("#pGovLogin");
const pCenterLogin = $("#pCenterLogin");

const dGov = $("#dGov");
const dCenter = $("#dCenter");
const dVehicles = $("#dVehicles");
const dAddress = $("#dAddress");
const dVehicleCode = $("#dVehicleCode");

const dGovLogin = $("#dGovLogin");
const dCenterLogin = $("#dCenterLogin");
const dAddressLogin = $("#dAddressLogin");
const dVehicleCodeLogin = $("#dVehicleCodeLogin");
const dVehiclesLogin = $("#dVehiclesLogin");

let driverVehicleLogin = "sedan";
let driverVehicle = "sedan";

function setRole(next) {
  role = next;

  rolePassenger.classList.toggle("active", role === "passenger");
  roleDriver.classList.toggle("active", role === "driver");

  setText(
    roleHint,
    role === "passenger" ? "التسجيل كـ راكب." : "التسجيل كـ سائق."
  );

  passengerExtras?.classList.toggle("hidden", role !== "passenger");
  driverExtras?.classList.toggle("hidden", role !== "driver");

  passengerExtrasLogin?.classList.toggle("hidden", role !== "passenger");
  driverExtrasLogin?.classList.toggle("hidden", role !== "driver");
}

function showTab(tab) {
  const isLogin = tab === "login";
  tabLogin?.classList.toggle("active", isLogin);
  tabRegister?.classList.toggle("active", !isLogin);
  loginForm?.classList.toggle("hidden", !isLogin);
  registerForm?.classList.toggle("hidden", isLogin);
  setText(loginHint, "");
  setText(regHint, "");
}

rolePassenger?.addEventListener("click", () => setRole("passenger"));
roleDriver?.addEventListener("click", () => setRole("driver"));

tabLogin?.addEventListener("click", () => showTab("login"));
tabRegister?.addEventListener("click", () => showTab("register"));

setRole("passenger");
showTab("login");

async function initAdmin() {
  if (adminInitialized) return;
  adminInitialized = true;
  try {
    admin = await loadEgyptAdmin();

    const govs = admin.governorates.map((g) => g.name);

    fillSelect(pGov, govs);
    fillSelect(pGovLogin, govs);
    fillSelect(dGov, govs);
    fillSelect(dGovLogin, govs);

    const setCenters = (govName, centerSelect) => {
      const g = admin.governorates.find((x) => x.name === govName);
      fillSelect(centerSelect, g?.centers || ["—"]);
    };

    setCenters(pGov?.value, pCenter);
    setCenters(pGovLogin?.value, pCenterLogin);
    setCenters(dGov?.value, dCenter);
    setCenters(dGovLogin?.value, dCenterLogin);

    pGov?.addEventListener("change", () => setCenters(pGov.value, pCenter));
    pGovLogin?.addEventListener("change", () => setCenters(pGovLogin.value, pCenterLogin));
    dGov?.addEventListener("change", () => setCenters(dGov.value, dCenter));
    dGovLogin?.addEventListener("change", () => setCenters(dGovLogin.value, dCenterLogin));

    const vehicles = admin.vehicleTypes;

    const render = () => {
      renderVehicleGrid(dVehicles, vehicles, driverVehicle, (id) => {
        driverVehicle = id;
        render();
      });

      renderVehicleGrid(dVehiclesLogin, vehicles, driverVehicleLogin, (id) => {
        driverVehicleLogin = id;
        render();
      });
    };

    render();
  } catch (e) {
    adminInitialized = false;
    throw e;
  }
}

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  ensureNotificationPermission(true).catch(() => {});
  isAuthProcessing = true;
  setText(loginHint, "جارٍ تسجيل الدخول...");

  try {
    const emailInput = $("#loginEmail")?.value.trim();
    const email = formatEmailOrPhone(emailInput);
    const pass = $("#loginPass")?.value;

    if (!email || !pass) {
      setText(loginHint, "أدخل الإيميل وكلمة المرور.");
      return;
    }

    if (role === "passenger") {
      const gov = pGovLogin?.value.trim();
      const center = pCenterLogin?.value.trim();

      if (!gov || !center) {
        alert("اكمل المحافظة والمركز قبل الدخول");
        return;
      }
    }

    if (role === "driver") {
      const gov = dGovLogin?.value.trim();
      const center = dCenterLogin?.value.trim();
      const vehicleCode = dVehicleCodeLogin?.value.trim();

      if (!gov || !center || !driverVehicleLogin || !vehicleCode) {
        alert("اكمل بيانات السائق قبل الدخول");
        return;
      }
    }

    const cred = await signInWithEmailAndPassword(auth, email, pass);

    const u = auth.currentUser;
    if (!u) {
      setText(loginHint, "تعذر إكمال تسجيل الدخول.");
      return;
    }

    const snap = await getDoc(doc(db, "users", u.uid));

    if (!snap.exists()) {
      alert("الحساب تم حذفه، يرجى إنشاء حساب جديد");
      await signOut(auth);
      return;
    }

    if (role === "passenger") {
      const gov = pGovLogin?.value.trim();
      const center = pCenterLogin?.value.trim();

      await updateDoc(doc(db, "users", u.uid), {
        governorate: gov,
        center,
        updatedAt: serverTimestamp(),
      });
    }

    if (role === "driver") {
      const gov = dGovLogin?.value.trim();
      const center = dCenterLogin?.value.trim();
      const address = dAddressLogin?.value.trim();
      const vehicleCode = dVehicleCodeLogin?.value.trim();

      await updateDoc(doc(db, "users", u.uid), {
        governorate: gov,
        center,
        vehicleType: driverVehicleLogin,
        address,
        vehicleCode,
        updatedAt: serverTimestamp(),
      });
    }

    const profile = snap.data();

    if (profile?.status === "blocked") {
      await signOut(auth);
      setText(loginHint, "هذا الحساب محظور من الإدارة.");
      return;
    }

    await redirectLoggedUser(u);

  } catch (err) {
    setText(loginHint, "خطأ: " + (err.code || "unknown"));
  } finally {
    isAuthProcessing = false;
  }
});

registerForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  ensureNotificationPermission(true).catch(() => {});
  isAuthProcessing = true;
  setText(regHint, "جارٍ إنشاء الحساب...");

  try {
    const name = $("#regName")?.value.trim();
    const phone = $("#regPhone")?.value.trim();

    const emailInput = $("#regEmail")?.value.trim();
    const email = formatEmailOrPhone(emailInput);

    const pass = $("#regPass")?.value;

    if (!name || !phone || !email || !pass) {
      setText(regHint, "أكمل جميع البيانات المطلوبة.");
      return;
    }

    const cred = await createUserWithEmailAndPassword(auth, email, pass);

    const common = {
      uid: cred.user.uid,
      role,
      name,
      phone,
      email,
      createdAt: serverTimestamp(),
      status: "active",
      walletBalance: 0,
      totalEarnings: 0,
      completedTrips: 0,
      ratingAvg: 0,
      ratingCount: 0
    };

    let profile = {};
    if (role === "passenger") {
      profile = {
        governorate: pGov?.value || "",
        center: pCenter?.value || "",
      };
    } else {
      profile = {
        governorate: dGov?.value || "",
        center: dCenter?.value || "",
        vehicleType: driverVehicle,
        address: (dAddress?.value || "").trim(),
        vehicleCode: (dVehicleCode?.value || "").trim()
      };
    }

    await setDoc(doc(db, "users", cred.user.uid), { ...common, ...profile });

    try {
      const adminCfg = await getDoc(doc(db, "config", "admins"));
      const adminUids = adminCfg.exists() ? (adminCfg.data()?.uids || []) : [];

      if (adminUids.length > 0) {
        await fetch("https://meshwarko-push.salahram390.workers.dev", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${await auth.currentUser.getIdToken()}`
          },
          body: JSON.stringify({
            driverUids: adminUids,
            title: role === "driver" ? "سائق جديد 🚗" : "راكب جديد 👤",
            body: `${name} سجل في التطبيق (${role === "driver" ? "سائق" : "راكب"})`,
            data: { type: "new_user", userId: cred.user.uid, role: role }
          })
        });
      }
    } catch (e) {
      console.warn("فشل إشعار الأدمن:", e?.message);
    }

    await redirectLoggedUser(cred.user);
  } catch (err) {
    setText(regHint, friendlyAuthError(err));
  } finally {
    isAuthProcessing = false;
  }
});

btnLogout?.addEventListener("click", async () => {
  localStorage.removeItem("lastRole");
  localStorage.removeItem("lastAppPage");
  await signOut(auth);
});

async function redirectLoggedUser(user) {
  if (!user) return;

  const snap = await getDoc(doc(db, "users", user.uid));
  if (!snap.exists()) {
    await signOut(auth);
    return;
  }

  const profile = snap.data();

  if (profile?.status === "blocked") {
    await signOut(auth);
    alert("هذا الحساب محظور من الإدارة.");
    return;
  }

  const targetPage = getSafeTargetPage(profile);
  safeRedirect(targetPage);
}

function safeRedirect(targetPage) {
  if (isRedirecting) return;
  isRedirecting = true;
  location.replace(`./${targetPage}`);
}

function getSafeTargetPage(profile) {
  if (profile?.role === "admin") return "admin.html";
  if (profile?.role === "driver") return "driver.html";
  return "passenger.html";
}

onAuthStateChanged(auth, async (user) => {
  if (isAuthProcessing) return;
  if (isRedirecting) return;

  const appRootEl = document.getElementById("appRoot");
  const currentPage = location.pathname.split("/").pop() || "index.html";
  const isIndexPage = (currentPage === "index.html" || currentPage === "" || currentPage === "Meshwarko");

  if (user) {
    btnLogout?.classList.remove("hidden");

    // لو مسجل دخول وعلى صفحة البداية: نخفي شاشة الدخول ونعرض لودر تحويل
    if (isIndexPage) {
      if (appRootEl) appRootEl.classList.add("app-hidden");
      if (!document.getElementById("bootLoader")) {
        const loader = document.createElement("div");
        loader.id = "bootLoader";
        loader.style.cssText = "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0b0f14;color:#FFD700;font-family:sans-serif;font-size:18px;z-index:9999;";
        loader.textContent = "جارٍ التحويل...";
        document.body.appendChild(loader);
      }
    } else if (appRootEl) {
      appRootEl.classList.remove("app-hidden");
    }

    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      const profile = snap.exists() ? snap.data() : null;

      try {
        localStorage.setItem("lastRole", profile?.role || "passenger");
      } catch (_) {}

      if (!snap.exists()) {
        await signOut(auth);
        document.documentElement.classList.add("ready");
        return;
      }

      if (profile?.status === "blocked") {
        await signOut(auth);
        alert("هذا الحساب محظور من الإدارة.");
        document.documentElement.classList.add("ready");
        return;
      }

      const isAdmin = !!profile && profile.role === "admin" && profile.status !== "blocked";
      adminEntryBtn?.classList.toggle("hidden", !isAdmin);

      const targetPage = getSafeTargetPage(profile);

      if (isIndexPage) {
        safeRedirect(targetPage);
        return;
      }

      try {
        await ensureNotificationPermission(true);

        window.OneSignalDeferred = window.OneSignalDeferred || [];
        window.OneSignalDeferred.push(async function (OneSignal) {
          try {
            await OneSignal.login(user.uid);
          } catch (e) {
            console.warn("OneSignal login error:", e);
          }
        });

        await initFirebaseMessaging(user.uid);
      } catch (err) {
        console.warn("Notification init warning:", err?.message || err);
      }
    } catch (err) {
      console.warn("AUTH STATE ERROR:", err?.message || err);
      adminEntryBtn?.classList.add("hidden");
      if (isIndexPage && appRootEl) appRootEl.classList.remove("app-hidden");
      const loader = document.getElementById("bootLoader");
      if (loader) loader.remove();
    }
  } else {
    if (appRootEl) appRootEl.classList.remove("app-hidden");
    btnLogout?.classList.add("hidden");
    adminEntryBtn?.classList.add("hidden");
    initAdmin().catch(() => {});
  }

  document.documentElement.classList.add("ready");
});

function friendlyAuthError(err) {
  const code = err?.code || "";
  if (code.includes("auth/invalid-email")) return "الإيميل غير صحيح.";
  if (code.includes("auth/wrong-password")) return "كلمة المرور غير صحيحة.";
  if (code.includes("auth/user-not-found")) return "لا يوجد حساب بهذا الإيميل.";
  if (code.includes("auth/email-already-in-use")) return "الإيميل مستخدم بالفعل.";
  if (code.includes("auth/weak-password")) return "الباسورد ضعيف (6 أحرف على الأقل).";
  if (code.includes("permission-denied") || code.includes("insufficient-permission")) return "صلاحيات Firestore تمنع العملية. عدّل Rules ثم أعد المحاولة.";
  return "حدث خطأ. حاول مرة أخرى.";
}

// ============ Fail-safe: إظهار الواجهة بعد 3 ثواني ============
setTimeout(() => {
  document.documentElement.style.visibility = "visible";
  const root = document.getElementById("appRoot");
  const hasLoader = !!document.getElementById("bootLoader");
  if (root && root.classList.contains("app-hidden") && !hasLoader) {
    root.classList.remove("app-hidden");
  }
}, 3000);

// ============ زرار نسيت كلمة المرور ============
const resetBtn = document.getElementById("resetPasswordBtn");

resetBtn?.addEventListener("click", async () => {
  const input = prompt("اكتب الإيميل أو رقم الموبايل بتاعك");
  if (!input) return;

  const isPhone = /^[0-9]{10,15}$/.test(input.trim());

  if (isPhone) {
    alert("عذراً، أنت مسجل برقم الهاتف. لا يمكن استرجاع كلمة المرور عبر الإيميل. يرجى التواصل مع الدعم الفني أو إنشاء حساب جديد.");
    return;
  }

  const email = formatEmailOrPhone(input);
  try {
    await sendPasswordResetEmail(auth, email);
    alert("تم إرسال رابط تغيير كلمة المرور على بريدك الإلكتروني.");
  } catch (err) {
    alert("خطأ: " + (err.code || err.message));
  }
});
