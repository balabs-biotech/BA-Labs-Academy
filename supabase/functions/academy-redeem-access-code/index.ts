import {
  allowedOrigins,
  corsResponse,
  getAuthenticatedUser,
  hmacHex,
  readJsonBody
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
  const publicApiKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
    Deno.env.get("SUPABASE_ANON_KEY");
  const hmacSecret = Deno.env.get("ACCESS_CODE_HMAC_SECRET");
  if (!supabaseUrl || !publicApiKey || !hmacSecret || hmacSecret.length < 32) {
    return corsResponse(503, { error: "Access activation service unavailable" }, origin);
  }

  try {
    const authorization = request.headers.get("authorization");
    const user = await getAuthenticatedUser(authorization, supabaseUrl, publicApiKey);
    if (!user) return corsResponse(401, { error: "A confirmed learner account is required" }, origin);

    const payload = await readJsonBody(request, 2048);
    const code = typeof payload?.code === "string" ? payload.code.trim() : "";
    if (!/^[A-Za-z0-9_-]{32}$/.test(code)) {
      return corsResponse(400, { error: "Invalid or unavailable access code" }, origin);
    }

    const codeHash = await hmacHex(code, hmacSecret);
    const result = await fetch(supabaseUrl + "/rest/v1/rpc/academy_redeem_access_code", {
      method: "POST",
      headers: {
        apikey: publicApiKey,
        authorization: authorization as string,
        "content-type": "application/json"
      },
      body: JSON.stringify({ p_code_hash: codeHash })
    });

    if (!result.ok) {
      return corsResponse(400, { error: "Invalid or unavailable access code" }, origin);
    }

    const redemption = await result.json().catch(() => null);
    if (!redemption || redemption.status !== "ACTIVE") {
      return corsResponse(409, { error: "Access could not be activated" }, origin);
    }
    return corsResponse(200, { status: redemption.status }, origin);
  } catch {
    return corsResponse(503, { error: "Access activation service unavailable" }, origin);
  }
});
