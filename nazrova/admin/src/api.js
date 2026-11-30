// fetch wrapper for the admin. Uses its own login token (separate from the shop's).
const KEY = "nazrova_admin_token";

export const session = {
  get token() { return localStorage.getItem(KEY); },
  set token(t) { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); },
};

export async function api(path, { method = "GET", body, query } = {}) {
  const qs = query ? "?" + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== "" && v !== null)) : "";
  const res = await fetch("/api" + path + qs, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(session.token ? { Authorization: "Bearer " + session.token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    if (path !== "/auth/login") window.dispatchEvent(new Event("admin-logout"));
  }
  if (!res.ok) throw new Error(data.error || "Network problem. Please try again.");
  return data;
}

/** Download a file that needs the login token (e.g. CSV export). */
export async function download(path, filename) {
  const res = await fetch("/api" + path, { headers: { Authorization: "Bearer " + session.token } });
  if (!res.ok) throw new Error("Download failed");
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export const money = (n) => "Rs " + Math.round(Number(n) || 0).toLocaleString("en-PK");
export const date = (s) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" }) : "");
export const dateTime = (s) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleString("en-PK", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

/** Upload an image (Blob/File) for a product. Returns its URL (/api/uploads/…). */
export async function uploadImage(blob) {
  const res = await fetch("/api/admin/uploads", {
    method: "POST",
    headers: { "Content-Type": blob.type, Authorization: "Bearer " + session.token },
    body: blob,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) window.dispatchEvent(new Event("admin-logout"));
  if (!res.ok) throw new Error(data.error || "Upload failed. Please try again.");
  return data.url;
}
