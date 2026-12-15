function allowedOrigins() {
  return (Deno.env.get("ACADEMY_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function response(status: number, body: unknown, origin: string | null) {
  const allowed = origin && allowedOrigins().includes(origin) ? origin : "null";
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": allowed,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "vary": "Origin"
    }
  });
}

function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function verifyTurnstile(token: string, secret: string, expectedHostname: string) {
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body
  });
  if (!result.ok) return false;
  const payload = await result.json().catch(() => ({}));
  return payload.success === true && payload.hostname === expectedHostname;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  const origins = allowedOrigins();
  if (!origin || !origins.includes(origin)) {
    return response(403, { error: "Origin not allowed" }, null);
  }
  if (request.method === "OPTIONS") {
    return response(204, {}, origin);
  }
  if (request.method !== "POST") {
    return response(405, { error: "Method not allowed" }, origin);
  }

  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!turnstileSecret || !supabaseUrl || !serviceRoleKey) {
    return response(503, { error: "Application service unavailable" }, origin);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 8192) {
    return response(413, { error: "Request too large" }, origin);
  }

  let payload: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 8192) {
      return response(413, { error: "Request too large" }, origin);
    }
    payload = JSON.parse(raw);
  } catch {
    return response(400, { error: "Invalid request" }, origin);
  }

  const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const requestedScope = typeof payload.requestedScope === "string" ? payload.requestedScope.trim() : "";
  const motivation = typeof payload.motivation === "string" ? payload.motivation.trim() : "";
  const turnstileToken = typeof payload.turnstileToken === "string" ? payload.turnstileToken : "";

  if (fullName.length < 2 || fullName.length > 160 ||
      !validEmail(email) ||
      requestedScope.length < 1 || requestedScope.length > 120 ||
      motivation.length > 2000 ||
      turnstileToken.length < 1 || turnstileToken.length > 2048) {
    return response(400, { error: "Check the application fields and try again" }, origin);
  }

  try {
    const expectedHostname = new URL(origin).hostname;
    if (!await verifyTurnstile(turnstileToken, turnstileSecret, expectedHostname)) {
      return response(400, { error: "Application could not be verified" }, origin);
    }

    const result = await fetch(`${supabaseUrl}/rest/v1/rpc/academy_submit_access_application`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        p_full_name: fullName,
        p_email_normalized: email,
        p_requested_scope: requestedScope,
        p_motivation: motivation || null
      })
    });

    if (!result.ok) {
      return response(503, { error: "Application service unavailable" }, origin);
    }
    return response(202, { accepted: true }, origin);
  } catch {
    // Do not log names, addresses, motivations, challenge tokens or secrets.
    return response(503, { error: "Application service unavailable" }, origin);
  }
});
