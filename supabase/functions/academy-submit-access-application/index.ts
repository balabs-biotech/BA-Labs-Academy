function allowedOrigins() {
  return (Deno.env.get("ACADEMY_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function response(status: number, body: unknown, origin: string | null, extraHeaders: Record<string, string> = {}) {
  const allowed = origin && allowedOrigins().includes(origin) ? origin : "null";
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": allowed,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "authorization, apikey, content-type",
      "vary": "Origin",
      ...extraHeaders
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


function trustedClientIp(request: Request): string | null {
  // Accept only the platform ingress client-IP header; never trust forwarding fallbacks.
  // Verify header spoof resistance on the deployed Supabase route before public activation.
  const ip = request.headers.get("cf-connecting-ip")?.trim() ?? "";
  if (!ip || ip.length > 64 || ip.includes(",")) return null;

  const ipv4 = ip.split(".");
  if (ipv4.length === 4 && ipv4.every((part) =>
    /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255
  )) return ip;

  if (ip.includes(":")) {
    try {
      new URL(`http://[${ip}]/`);
      return ip;
    } catch {
      return null;
    }
  }
  return null;
}

async function hmacIp(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(ip)
  );
  return Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

async function consumeSubmissionRateLimit(
  ipHash: string,
  supabaseUrl: string,
  serviceRoleKey: string
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const result = await fetch(
    `${supabaseUrl}/rest/v1/rpc/academy_consume_access_submission_rate_limit`,
    {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        p_ip_hash: ipHash,
        p_window_seconds: 3600,
        p_max_requests: 10
      })
    }
  );
  if (!result.ok) throw new Error("Rate limiter unavailable");
  const payload = await result.json();
  return {
    allowed: payload?.allowed === true,
    retryAfterSeconds: Number.isInteger(payload?.retry_after_seconds)
      ? Math.max(1, payload.retry_after_seconds)
      : 3600
  };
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
  const rateLimitSecret = Deno.env.get("RATE_LIMIT_HMAC_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!turnstileSecret || !rateLimitSecret || rateLimitSecret.length < 32 || !supabaseUrl || !serviceRoleKey) {
    return response(503, { error: "Application service unavailable" }, origin);
  }

  const clientIp = trustedClientIp(request);
  if (!clientIp) {
    return response(503, { error: "Application service unavailable" }, origin);
  }

  try {
    const ipHash = await hmacIp(clientIp, rateLimitSecret);
    const limit = await consumeSubmissionRateLimit(ipHash, supabaseUrl, serviceRoleKey);
    if (!limit.allowed) {
      return response(429, { error: "Too many applications. Try again later." }, origin, {
        "retry-after": String(limit.retryAfterSeconds)
      });
    }
  } catch {
    // Fail closed if the persistent limiter or its HMAC cannot be used.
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
