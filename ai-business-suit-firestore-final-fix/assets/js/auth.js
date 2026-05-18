import { auth, db, googleProvider } from './firebase-config.js';
import {
  setPersistence,
  browserLocalPersistence,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  updateProfile,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

import {
  doc,
  setDoc,
  addDoc,
  collection,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.warn("Firebase persistence setup failed:", error);
});

function toast(message, type = "info") {
  let box = document.querySelector("#appToast");
  if (!box) {
    box = document.createElement("div");
    box.id = "appToast";
    box.style.cssText = `
      position:fixed;right:22px;bottom:22px;z-index:99999;max-width:420px;
      padding:14px 16px;border-radius:16px;color:white;font-weight:800;
      font-family:Inter,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.35);
      background:#111827;border:1px solid rgba(255,255,255,.15);
      transform:translateY(20px);opacity:0;transition:.25s ease;line-height:1.4;
    `;
    document.body.appendChild(box);
  }

  box.textContent = message;
  box.style.background =
    type === "success" ? "linear-gradient(135deg,#059669,#10b981)" :
    type === "error" ? "linear-gradient(135deg,#dc2626,#f97316)" :
    "linear-gradient(135deg,#2563eb,#7c3aed)";

  requestAnimationFrame(() => {
    box.style.opacity = "1";
    box.style.transform = "translateY(0)";
  });

  clearTimeout(window.__authToast);
  window.__authToast = setTimeout(() => {
    box.style.opacity = "0";
    box.style.transform = "translateY(20px)";
  }, 4500);
}

function firebaseError(error) {
  const code = error?.code || "";
  const messages = {
    "auth/invalid-email": "Invalid email address.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/user-not-found": "No account found with this email.",
    "auth/wrong-password": "Incorrect password.",
    "auth/invalid-credential": "Wrong email or password.",
    "auth/email-already-in-use": "This email is already registered. Please login.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/popup-closed-by-user": "Google login popup was closed.",
    "auth/operation-not-allowed": "Enable this sign-in method in Firebase Authentication.",
    "permission-denied": "Firestore permission denied. Publish Firestore rules and login again."
  };
  return messages[code] || error?.message || "Something went wrong.";
}

function withTimeout(promise, ms = 5000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore timeout. Login will continue.")), ms))
  ]);
}

async function createUserWorkspace(user, extra = {}) {
  if (!user) throw new Error("No logged-in user found.");

  // Make sure Firestore receives a fresh authenticated token.
  await user.getIdToken(true);

  await setDoc(doc(db, "users", user.uid), {
    uid: user.uid,
    name: extra.name || user.displayName || "Business User",
    email: user.email || "",
    company: extra.company || "AI Business Suit",
    role: extra.role || "Admin",
    plan: "Free",
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });

  await addDoc(collection(db, "users", user.uid, "activities"), {
    type: "AUTH",
    text: `${user.email || "User"} logged in`,
    title: "Login successful",
    message: `${user.email || "User"} logged in`,
    at: new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }),
    userId: user.uid,
    userEmail: user.email || "",
    createdAt: serverTimestamp()
  });
}

async function safeCreateUserWorkspace(user, extra = {}) {
  try {
    await withTimeout(createUserWorkspace(user, extra), 5000);
    console.log("Firestore workspace created/updated:", user.uid);
    return true;
  } catch (error) {
    console.error("Firestore workspace write failed:", error);
    toast(`Login worked, but Firestore did not save: ${firebaseError(error)}`, "error");
    return false;
  }
}

function setLoading(button, loading, text = "Please wait...") {
  if (!button) return;

  if (loading) {
    button.dataset.oldText = button.textContent || "Login";
    button.textContent = text;
    button.disabled = true;
    button.style.opacity = ".7";
    button.style.cursor = "not-allowed";
  } else {
    button.textContent = button.dataset.oldText || "Login";
    button.disabled = false;
    button.style.opacity = "1";
    button.style.cursor = "pointer";
  }
}

function goToDashboard(delay = 300) {
  setTimeout(() => {
    window.location.href = "dashboard.html";
  }, delay);
}

// Remove old auto-login banner if an older login.html still has it.
const alreadyLoggedIn = document.querySelector("#alreadyLoggedIn");
if (alreadyLoggedIn) alreadyLoggedIn.remove();

const loginForm = document.querySelector("#loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = loginForm.querySelector("button[type='submit']");
    const email = document.querySelector("#loginEmail")?.value.trim();
    const password = document.querySelector("#loginPassword")?.value;

    if (!email || !password) {
      toast("Please enter email and password.", "error");
      return;
    }

    try {
      setLoading(button, true, "Logging in...");

      const credential = await signInWithEmailAndPassword(auth, email, password);

      // Firestore save runs safely. Login never gets stuck forever here.
      await safeCreateUserWorkspace(credential.user);

      toast("Login successful. Opening dashboard...", "success");
      goToDashboard(400);
    } catch (error) {
      console.error("Login error:", error);
      toast(firebaseError(error), "error");
      setLoading(button, false);
    }
  });
}

const registerForm = document.querySelector("#registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = registerForm.querySelector("button[type='submit']");
    const name =
      document.querySelector("#registerName")?.value.trim() ||
      document.querySelector("#fullName")?.value.trim() ||
      document.querySelector("#name")?.value.trim() ||
      "";
    const company =
      document.querySelector("#registerCompany")?.value.trim() ||
      document.querySelector("#companyName")?.value.trim() ||
      document.querySelector("#company")?.value.trim() ||
      "";
    const email =
      document.querySelector("#registerEmail")?.value.trim() ||
      document.querySelector("#email")?.value.trim();
    const password =
      document.querySelector("#registerPassword")?.value ||
      document.querySelector("#password")?.value;
    const confirm = document.querySelector("#registerConfirm")?.value || password;

    if (!email || !password) {
      toast("Please enter email and password.", "error");
      return;
    }
    if (password.length < 6) {
      toast("Password must be at least 6 characters.", "error");
      return;
    }
    if (password !== confirm) {
      toast("Passwords do not match.", "error");
      return;
    }

    try {
      setLoading(button, true, "Creating account...");

      const credential = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(credential.user, { displayName: name });

      await safeCreateUserWorkspace(credential.user, { name, company, role: "Admin" });

      toast("Account created successfully. Opening dashboard...", "success");
      goToDashboard(500);
    } catch (error) {
      console.error("Register error:", error);
      toast(firebaseError(error), "error");
      setLoading(button, false);
    }
  });
}

document.querySelectorAll("[data-google-login]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      setLoading(button, true, "Opening Google...");

      const credential = await signInWithPopup(auth, googleProvider);
      await safeCreateUserWorkspace(credential.user);

      toast("Google login successful. Opening dashboard...", "success");
      goToDashboard(400);
    } catch (error) {
      console.error("Google login error:", error);
      toast(firebaseError(error), "error");
      setLoading(button, false);
    }
  });
});

const forgotPassword = document.querySelector("#forgotPassword");
if (forgotPassword) {
  forgotPassword.addEventListener("click", async (event) => {
    event.preventDefault();

    const email = document.querySelector("#loginEmail")?.value.trim();
    if (!email) {
      toast("Enter your email first, then click forgot password.", "error");
      return;
    }

    try {
      await sendPasswordResetEmail(auth, email);
      toast("Password reset email sent.", "success");
    } catch (error) {
      console.error("Reset password error:", error);
      toast(firebaseError(error), "error");
    }
  });
}

document.querySelectorAll("[data-logout]").forEach((button) => {
  button.addEventListener("click", async () => {
    await signOut(auth);
    window.location.href = "login.html";
  });
});

onAuthStateChanged(auth, async (user) => {
  const page = location.pathname.split("/").pop() || "index.html";
  const protectedPages = ["dashboard.html"];

  if (!user && protectedPages.includes(page)) {
    window.location.href = "login.html";
    return;
  }

  // Important: login.html and register.html should show the normal form.
  // No "You are logged in" banner and no forced redirect.
  if (user && protectedPages.includes(page)) {
    safeCreateUserWorkspace(user);
  }
});

export { auth, db };
