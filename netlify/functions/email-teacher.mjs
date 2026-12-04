// netlify/functions/email-teacher.mjs
//
// "Email Your Class Leader" relay. The box on the Class Discussion, Seminar
// Discussion and class portal pages posts here; this function checks the
// message and passes it to the BWU_EmailTeacher Google Apps Script, which
// looks up the teacher's address on the private "Teacher Emails" tab and
// sends the email. Teacher addresses never reach the website.
//
// Like relay-teacher.js, this function follows the Apps Script redirect
// itself (a POST to /exec answers with a redirect to the real result).
//
// IF THE APPS SCRIPT IS EVER REDEPLOYED WITH A NEW ADDRESS: replace
// APPS_SCRIPT_URL below with the "Web app" URL shown in the Apps Script
// editor under Deploy > Manage deployments. The script code is kept in
// apps-script/BWU_EmailTeacher.gs.

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwsYP3iMi23fB9Fea1UI_OHwwc5pdpl37GUxxkcD4OSRz9wGV4WCUHsf13_3lMDz_J7AQ/exec";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function text(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

async function followRedirects(response, hopsLeft) {
  const isRedirect = [301, 302, 303].includes(response.status);
  if (!isRedirect) return { status: response.status, body: await response.text() };
  if (hopsLeft <= 0) throw new Error("Too many redirects from Apps Script");
  const location = response.headers.get("location");
  if (!location) throw new Error("Apps Script redirect had no Location header");
  return followRedirects(await fetch(location, { method: "GET", redirect: "manual" }), hopsLeft - 1);
}

export default async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405);
  if (!APPS_SCRIPT_URL.startsWith("https://script.google.com/")) {
    return json({ ok: false, error: "Email Your Class Leader is not set up yet. Please try again soon." }, 503);
  }

  let data;
  try { data = await req.json(); } catch { return json({ ok: false, error: "Please fill in every box before sending." }, 400); }

  // Hidden "website" box: people never see it, so only automated spam fills it in.
  // Pretend success so the spammer learns nothing.
  if (text(data.website, 200)) return json({ ok: true });

  const message = {
    teacher: text(data.teacher, 100),
    className: text(data.className, 150),
    name: text(data.name, 100),
    email: text(data.email, 150),
    message: text(data.message, 4000)
  };
  if (!message.teacher || !message.name || !message.email || !message.message) {
    return json({ ok: false, error: "Please fill in every box before sending." }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)) {
    return json({ ok: false, error: "Please check your email address. Your class leader needs it to reply to you." }, 400);
  }

  try {
    const first = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
      redirect: "manual"
    });
    const result = await followRedirects(first, 3);
    let parsed;
    try { parsed = JSON.parse(result.body); } catch { throw new Error("Apps Script answered with status " + result.status); }
    return json(parsed, parsed.ok ? 200 : 400);
  } catch (error) {
    console.error("email-teacher relay failed:", error?.message || error);
    return json({ ok: false, error: "Your message could not be sent just now. Please try again later." }, 502);
  }
};

export const config = { path: "/api/email-teacher" };
