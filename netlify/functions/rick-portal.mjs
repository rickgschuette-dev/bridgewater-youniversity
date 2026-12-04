// Protected data service for Rick Schuette's class portal.
//
// Set these two Netlify environment variables with the Functions scope before
// deploying:
//   RICK_PORTAL_PASSWORD       the shared password for the class portal
//   RICK_PORTAL_SESSION_SECRET a unique, long random string used to sign sessions
//
// The public Google Sheet has more contact data than the portal needs. This
// function intentionally returns names only, and only after authentication.

import { createHmac, timingSafeEqual } from "node:crypto";

const ROSTER_CSV_URL = "https://docs.google.com/spreadsheets/d/1kIgiwfR0OZMovRl5sLm5x5ndI_7g0sARnx2IBzm7aJI/export?format=csv&gid=1845712122";
const COOKIE_PREFIX = "bwu_rick_";
const SESSION_SECONDS = 60 * 60 * 12;

// "Stay signed in on this device": when the box is ticked, the sign-in lasts
// until the end of the Winter '27 semester instead of 12 hours. Change this
// date each semester. If the date has already passed, the box has no effect
// and sign-ins last the normal 12 hours.
const REMEMBER_UNTIL = Date.parse("2027-03-15T23:59:59-04:00");

function sessionSeconds(remember) {
  const untilEnd = Math.floor((REMEMBER_UNTIL - Date.now()) / 1000);
  return remember && untilEnd > SESSION_SECONDS ? untilEnd : SESSION_SECONDS;
}

const CLASSES = [
  // Older discussion records used "Western" in the title. Keep it as a
  // read-only alias so those records continue to match the official title.
  { slug: "fundamentals-of-art-history", title: "Fundamentals of Art History", rosterTitles: ["Fundamentals of Art History", "Fundamentals of Western Art History"] },
  { slug: "comparative-religions", title: "Comparative Religions", rosterTitles: ["Comparative Religions"] },
  { slug: "fundamentals-of-ai", title: "Fundamentals of AI", rosterTitles: ["Fundamentals of AI"] },
  { slug: "learn-your-smartphone", title: "Learn Your Smartphone", rosterTitles: ["Learn Your Smartphone"] }
];

function env(name) {
  // Netlify.env is used in production. The fallback makes local checks possible
  // without putting any secret in source control.
  return globalThis.Netlify?.env?.get?.(name) || process.env[name] || "";
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

function normalize(value) {
  return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function readRosters(csv, courses) {
  const requested = new Map();
  courses.forEach((course) => course.rosterTitles.forEach((title) => requested.set(normalize(title), course.title)));

  const rosters = new Map(courses.map((course) => [course.title, []]));
  let activeTitle = "";
  for (const row of parseCsv(csv)) {
    const first = String(row[0] || "").trim();
    const heading = /^(.+?)\s*\|\s*\d+\s+Registered$/i.exec(first);
    if (heading) {
      activeTitle = requested.get(normalize(heading[1])) || "";
      continue;
    }
    if (!activeTitle || normalize(first) === "first name") continue;
    const last = String(row[1] || "").trim();
    const name = [first, last].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    if (name) rosters.get(activeTitle).push(name);
  }

  return courses.map((course) => ({
    title: course.title,
    registrants: rosters.get(course.title)
  }));
}

function sign(value, secret) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function cookieName(course) {
  return COOKIE_PREFIX + course.slug;
}

function sessionSignature(name, expiresAt, secret) {
  return sign(`${name}:${expiresAt}`, secret);
}

function validSession(req, secret, course) {
  const cookie = req.headers.get("cookie") || "";
  const name = cookieName(course);
  const token = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(name + "="))?.slice(name.length + 1);
  if (!token) return false;
  const [expiresAt, suppliedSignature] = token.split(".");
  if (!expiresAt || !suppliedSignature || !/^\d+$/.test(expiresAt) || Number(expiresAt) < Date.now()) return false;
  const expectedSignature = sessionSignature(name, expiresAt, secret);
  const received = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function sessionCookie(secret, course, remember) {
  const seconds = sessionSeconds(remember);
  const expiresAt = String(Date.now() + seconds * 1000);
  const name = cookieName(course);
  return `${name}=${expiresAt}.${sessionSignature(name, expiresAt, secret)}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
}

function clearCookie(course) {
  return `${cookieName(course)}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

async function login(req, password, secret, course) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "Please enter the portal password." }, 400); }
  const supplied = String(body?.password || "");
  const expected = Buffer.from(password);
  const received = Buffer.from(supplied);
  const matches = received.length === expected.length && timingSafeEqual(received, expected);
  if (!matches) return json({ error: "That password is not correct. Please try again." }, 401);
  return json({ ok: true, course: course.title }, 200, { "set-cookie": sessionCookie(secret, course, body?.remember === true) });
}

async function rosterData(course) {
  const response = await fetch(ROSTER_CSV_URL, { headers: { accept: "text/csv" } });
  if (!response.ok) throw new Error(`Roster request failed with ${response.status}`);
  return { className: course.title, classes: readRosters(await response.text(), [course]), updatedAt: new Date().toISOString() };
}

export default async (req) => {
  const password = env("RICK_PORTAL_PASSWORD");
  const secret = env("RICK_PORTAL_SESSION_SECRET");
  if (!password || !secret) return json({ error: "The class portal is not configured yet. Please contact Bridgewater YOU." }, 503);

  const courseSlug = new URL(req.url).searchParams.get("class") || "";
  const course = CLASSES.find((item) => item.slug === courseSlug);
  if (!course) return json({ error: "That class portal could not be found." }, 404);

  if (req.method === "POST") {
    const action = new URL(req.url).searchParams.get("action") || "login";
    if (action === "logout") return json({ ok: true }, 200, { "set-cookie": clearCookie(course) });
    return action === "login" ? login(req, password, secret, course) : json({ error: "Unknown request." }, 400);
  }

  if (req.method !== "GET") return json({ error: "Method not allowed." }, 405);
  if (!validSession(req, secret, course)) return json({ error: "Please enter the portal password." }, 401);
  try {
    return json(await rosterData(course));
  } catch (error) {
    console.error("rick-portal roster error:", error?.message || error);
    return json({ error: "The class roster could not be loaded. Please try again shortly." }, 502);
  }
};

export const config = { path: "/api/rick-portal" };

