import {
  allowedOrigins,
  corsResponse,
  createAccessCode,
  getAuthenticatedUser,
  hmacHex,
  readJsonBody,
  validUuid
} from "../_shared/access-code.ts";

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  const origins = allowedOrigins();
  if (!origin || !origins.includes(origin)) {
    return new Response("Origin not allowed", { status: 403 });
  }
  if (request.method === "OPTIONS") return corsResponse(204, {}, origin);
  if (request.method !== "POST") {
    return corsResponse(405, { error: "Method not allowed" }, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const hmacSecret = Deno.env.get("ACCESS_CODE_HMAC_SECRET");
  const ttlRaw = Deno.env.get("ACCESS_CODE_TTL_HOURS");
  const ttlHours = Number(ttlRaw);
  if (!supabaseUrl || !serviceRoleKey || !hmacSecret || hmacSecret.length < 32 ||
      !Number.isInteger(ttlHours) || ttlHours < 1 || ttlHours > 720) {
    return corsResponse(503, { error: "Access code service unavailable" }, origin);
  }

  try {
    const authorization = request.headers.get("authorization");
    const user = await getAuthenticatedUser(authorization, supabaseUrl, serviceRoleKey);
    if (!user) return corsResponse(401, { error: "Authentication required" }, origin);

    const payload = await readJsonBody(request, 4096);
    if (!payload || !validUuid(payload.applicationId)) {
      return corsResponse(400, { error: "Invalid application request" }, origin);
    }

    const code = createAccessCode();
    const codeHash = await hmacHex(code, hmacSecret);
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();

    const result = await fetch(supabaseUrl + "/rest/v1/rpc/academy_register_access_code", {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        authorization: "Bearer " + serviceRoleKey,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        p_actor_user_id: String(user.id),
        p_application_id: payload.applicationId,
        p_code_hash: codeHash,
        p_expires_at: expiresAt
      })
    });

    if (result.status === 403) {
      return corsResponse(403, { error: "Administrator permission required" }, origin);
    }
    if (!result.ok) {
      return corsResponse(400, { error: "Code could not be issued for this application" }, origin);
    }

    // The plaintext code is returned once. It is never persisted or logged.
    return corsResponse(202, { code, expiresAt }, origin);
  } catch {
    return corsResponse(503, { error: "Access code service unavailable" }, origin);
  }
});
