/* 宇智速共用許願池（Firebase taipei-help-2026 / Firestore wishes） */
export const FB_CONFIG = {
  apiKey: "AIzaSyA1crUAoFHXy0S2WAGe1cOjyAs2CtcQtns",
  authDomain: "taipei-help-2026.firebaseapp.com",
  projectId: "taipei-help-2026",
  storageBucket: "taipei-help-2026.firebasestorage.app",
  messagingSenderId: "291934584307",
  appId: "1:291934584307:web:3f46dabad3ba16a29f6686",
};
export const LINE_URL = "https://lin.ee/sp7xKD6";

let dbPromise = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = Promise.all([
      import("https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js"),
    ]).then(([appMod, fsMod]) => {
      const existing = appMod.getApps().find((a) => a.name === "yzsu-shared-wish");
      const app = existing || appMod.initializeApp(FB_CONFIG, "yzsu-shared-wish");
      return { db: fsMod.getFirestore(app), fs: fsMod };
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function submitWish({ site, wish, contact = "", siteUrl = window.location.href, category = "wish" }) {
  let wishText = String(wish || "").trim();
  if (!wishText) throw new Error("請先填寫想許願的內容或建議");
  if (wishText.length > 1000) wishText = wishText.slice(0, 1000);
  const contactStr = String(contact || "").trim().slice(0, 120);
  const ctx = await getDb();
  const payload = {
    site: String(site || document.title || "宇智速網站").trim(),
    siteUrl: String(siteUrl || window.location.href),
    wish: wishText,
    contact: contactStr,
    category: category === "collab" ? "collab" : "wish",
    isPublic: false,
    createdAt: ctx.fs.serverTimestamp(),
  };
  return ctx.fs.addDoc(ctx.fs.collection(ctx.db, "wishes"), payload);
}
