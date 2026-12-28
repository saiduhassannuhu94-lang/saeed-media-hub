const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const SERVICE_ROLE_KEY = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED_ORIGINS = new Set([
  "https://saeed-media-hub.vercel.app",
  "https://saeed-media-hub-git-fea-10c179-saiduhassannuhu94-langs-projects.vercel.app",
]);

function isAllowedOrigin(origin: string) {
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" &&
      /^saeed-media-[a-z0-9-]+-saiduhassannuhu94-langs-projects\.vercel\.app$/.test(parsed.hostname);
  } catch {
    return false;
  }
}

const json = (body: unknown, status = 200, origin = "") =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
    },
  });

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (!isAllowedOrigin(origin)) return json({ error: "Origin not allowed." }, 403);

  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "apikey, content-type",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin",
      },
    });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: "Enquiry service is not configured yet." }, 503, origin);
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return json({ error: "Could not read request." }, 400, origin);
  }
  if (new TextEncoder().encode(raw).length > 12000) {
    return json({ error: "Request is too large." }, 413, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid request body." }, 400, origin);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Invalid request body." }, 400, origin);
  }

  if (clean(body.website, 120)) return json({ ok: true, reference: "received" }, 200, origin);

  const startedAt = Number(body.formStartedAt);
  const elapsed = Date.now() - startedAt;
  if (!Number.isFinite(startedAt) || elapsed < 1800 || elapsed > 2 * 60 * 60 * 1000) {
    return json({ error: "Please reload the form and try again." }, 400, origin);
  }

  const customer_name = clean(body.customerName, 80);
  const phone = clean(body.phone, 40);
  const emailValue = clean(body.customerEmail, 120);
  const customer_type = clean(body.customerType, 60);
  const business_name = clean(body.brandName, 100);
  const service = clean(body.service, 120);
  const project_brief = clean(body.projectBrief, 1200);
  const deliverables = clean(body.deliverables, 240);
  const target_audience = clean(body.targetAudience, 160);
  const project_goal = clean(body.projectGoal, 100);
  const usage = clean(body.usage, 100);
  const deadline = clean(body.deadline, 10);
  const budget_range = clean(body.budget, 60);
  const reference_url = clean(body.reference, 300);

  if (!customer_name || customer_name.length < 2 || !phone || phone.length < 7 ||
      !service || !project_brief || project_brief.length < 10) {
    return json({ error: "Please complete your name, contact number, service and a fuller project brief." }, 422, origin);
  }
  if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
    return json({ error: "Please enter a valid email address." }, 422, origin);
  }
  if (reference_url) {
    try {
      const parsed = new URL(reference_url);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Invalid protocol");
    } catch {
      return json({ error: "Reference links must start with http:// or https://." }, 422, origin);
    }
  }
  if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    return json({ error: "Please choose a valid deadline." }, 422, origin);
  }

  const ip = req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (!ip) return json({ error: "We could not verify this request. Please try again." }, 400, origin);

  const restHeaders = {
    "apikey": SERVICE_ROLE_KEY,
    "Content-Type": "application/json",
    "Accept": "application/json",
  };
  const ip_hash = await sha256(ip + ":" + SERVICE_ROLE_KEY);
  let limitResponse: Response;
  try {
    limitResponse = await fetch(SUPABASE_URL + "/rest/v1/rpc/consume_public_enquiry_limit", {
      method: "POST",
      headers: restHeaders,
      body: JSON.stringify({ p_ip_hash: ip_hash, p_max_count: 5, p_window_seconds: 3600 }),
    });
  } catch (error) {
    console.error("Rate limit request failed:", String(error));
    return json({ error: "We could not accept the enquiry right now. Please try again shortly." }, 503, origin);
  }
  if (!limitResponse.ok) {
    console.error("Rate limit check failed:", await limitResponse.text());
    return json({ error: "We could not accept the enquiry right now. Please try again shortly." }, 503, origin);
  }
  const allowed = await limitResponse.json();
  if (allowed !== true) {
    return json({ error: "Too many submissions from this connection. Please try again later or contact us on WhatsApp." }, 429, origin);
  }

  let insertResponse: Response;
  try {
    insertResponse = await fetch(SUPABASE_URL + "/rest/v1/customer_enquiries?select=id", {
      method: "POST",
      headers: { ...restHeaders, "Prefer": "return=representation" },
      body: JSON.stringify({
        customer_name,
        phone,
        email: emailValue || null,
        customer_type: customer_type || null,
        business_name: business_name || null,
        service,
        project_brief,
        deliverables: deliverables || null,
        target_audience: target_audience || null,
        project_goal: project_goal || null,
        usage: usage || null,
        deadline: deadline || null,
        budget_range: budget_range || null,
        reference_url: reference_url || null,
        source: "website",
        status: "new",
      }),
    });
  } catch (error) {
    console.error("Enquiry insert request failed:", String(error));
    return json({ error: "Your request could not be saved. Please try again or contact us on WhatsApp." }, 503, origin);
  }

  if (!insertResponse.ok) {
    console.error("Enquiry insert failed:", await insertResponse.text());
    return json({ error: "Your request could not be saved. Please try again or contact us on WhatsApp." }, 503, origin);
  }
  const inserted = await insertResponse.json();
  const enquiryId = Array.isArray(inserted) ? inserted[0]?.id : null;
  if (!enquiryId) {
    return json({ error: "Your request could not be saved. Please try again or contact us on WhatsApp." }, 503, origin);
  }

  const reference = "SMH-" + String(enquiryId).replaceAll("-", "").slice(0, 8).toUpperCase();
  return json({ ok: true, reference }, 201, origin);
});
