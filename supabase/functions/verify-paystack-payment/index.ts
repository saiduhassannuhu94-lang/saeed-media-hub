import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PAYSTACK_SECRET_KEY = Deno.env.get("PAYSTACK_SECRET_KEY") ?? "";
const ALLOWED_ORIGINS = new Set([
  "https://saeed-media-hub.vercel.app",
  "https://saeed-media-hub-git-fea-10c179-saiduhassannuhu94-langs-projects.vercel.app",
]);

function allowedOrigin(origin: string) {
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" &&
      /^saeed-media-[a-z0-9-]+-saiduhassannuhu94-langs-projects\.vercel\.app$/.test(url.hostname);
  } catch { return false; }
}

function respond(body: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
    },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (!allowedOrigin(origin)) return respond({ error: "Origin not allowed." }, 403, "");
  if (req.method === "OPTIONS") return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405, origin);
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY || !PAYSTACK_SECRET_KEY) {
    return respond({ error: "Payment verification is not configured. Ask the owner to configure the server secrets." }, 503, origin);
  }

  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || token.length > 4096) return respond({ error: "Staff sign-in required." }, 401, origin);

  const authResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: ANON_KEY, Authorization: "Bearer " + token },
  });
  if (!authResponse.ok) return respond({ error: "Staff session is invalid or expired." }, 401, origin);
  const user = await authResponse.json();
  if (!user?.id) return respond({ error: "Staff session is invalid." }, 401, origin);

  const managerResponse = await fetch(SUPABASE_URL + "/rest/v1/rpc/is_staff_manager", {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (!managerResponse.ok || await managerResponse.json() !== true) {
    return respond({ error: "Only an active owner or manager can verify and record a payment." }, 403, origin);
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return respond({ error: "Invalid JSON body." }, 400, origin); }
  const reference = typeof body.reference === "string" ? body.reference.trim() : "";
  const projectId = typeof body.project_id === "string" ? body.project_id.trim() : "";
  if (!/^[A-Za-z0-9._-]{6,120}$/.test(reference) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
    return respond({ error: "A valid Paystack reference and project are required." }, 422, origin);
  }

  const projectResponse = await fetch(
    SUPABASE_URL + "/rest/v1/projects?id=eq." + encodeURIComponent(projectId) + "&select=id,agreed_amount,enquiry_id&limit=1",
    { headers: { apikey: SERVICE_ROLE_KEY, Authorization: "Bearer " + SERVICE_ROLE_KEY } },
  );
  if (!projectResponse.ok) return respond({ error: "Could not confirm the project." }, 503, origin);
  const projects = await projectResponse.json();
  const project = projects[0];
  if (!project) return respond({ error: "Project not found." }, 404, origin);

  const verifyResponse = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
    headers: { Authorization: "Bearer " + PAYSTACK_SECRET_KEY, Accept: "application/json" },
  });
  if (!verifyResponse.ok) return respond({ error: "Paystack could not verify this reference. No payment was recorded." }, 502, origin);
  const verified = await verifyResponse.json();
  const tx = verified?.data;
  if (verified?.status !== true || tx?.status !== "success" || tx?.currency !== "NGN" ||
      !Number.isSafeInteger(tx?.amount) || tx.amount <= 0 ||
      tx?.reference !== reference) {
    return respond({ error: "Paystack did not return a successful NGN transaction. No payment was recorded." }, 422, origin);
  }

  const amount = tx.amount / 100;
  if (!Number.isFinite(amount) || amount <= 0) return respond({ error: "Invalid verified transaction amount." }, 422, origin);

  const duplicateResponse = await fetch(
    SUPABASE_URL + "/rest/v1/project_payments?payment_method=eq.paystack&payment_reference=eq." +
      encodeURIComponent(reference) + "&select=id,receipt_number&limit=1",
    { headers: { apikey: SERVICE_ROLE_KEY, Authorization: "Bearer " + SERVICE_ROLE_KEY } },
  );
  if (!duplicateResponse.ok) return respond({ error: "Could not check duplicate payment references." }, 503, origin);
  if ((await duplicateResponse.json()).length) return respond({ error: "This Paystack reference has already been recorded." }, 409, origin);

  const paidResponse = await fetch(
    SUPABASE_URL + "/rest/v1/project_payments?project_id=eq." + encodeURIComponent(projectId) + "&select=amount",
    { headers: { apikey: SERVICE_ROLE_KEY, Authorization: "Bearer " + SERVICE_ROLE_KEY } },
  );
  if (!paidResponse.ok) return respond({ error: "Could not calculate the project's remaining balance." }, 503, origin);
  const previousPaid = (await paidResponse.json()).reduce((sum: number, row: {amount: string|number}) => sum + Number(row.amount), 0);
  if (project.agreed_amount != null && amount > Math.max(0, Number(project.agreed_amount) - previousPaid) + 0.01) {
    return respond({ error: "The verified amount exceeds this project's remaining agreed balance. Review it before recording." }, 422, origin);
  }

  const insertResponse = await fetch(SUPABASE_URL + "/rest/v1/project_payments?select=id,receipt_number,amount,received_at,verification_status", {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: "Bearer " + SERVICE_ROLE_KEY,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      project_id: projectId,
      amount,
      currency: "NGN",
      payment_method: "paystack",
      payment_reference: reference,
      received_at: tx.paid_at ?? new Date().toISOString(),
      notes: "Paystack transaction verified server-side. Transaction ID: " + String(tx.id),
      recorded_by: user.id,
      verification_status: "gateway_verified",
    }),
  });
  if (!insertResponse.ok) {
    const details = await insertResponse.text();
    console.error("Verified payment insert failed:", details);
    return respond({ error: "Transaction verified, but the payment record could not be saved. Contact the owner before retrying." }, 503, origin);
  }
  const rows = await insertResponse.json();
  const payment = rows[0];
  if (!payment?.id || !payment?.receipt_number) return respond({ error: "Payment insert returned an incomplete record. Contact the owner." }, 503, origin);
  return respond({
    ok: true,
    receipt_number: payment.receipt_number,
    amount: payment.amount,
    currency: "NGN",
    verification_status: "gateway_verified",
  }, 201, origin);
});
