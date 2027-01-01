import {
  allowedOrigins,
  corsResponse,
  getAuthenticatedUser,
  readJsonBody,
  validUuid
} from "../_shared/access-code.ts";

const BUCKET = "academy-private-assets";
const SIGNED_URL_TTL_SECONDS = 60;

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
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !publicApiKey || !serviceRoleKey) {
    return corsResponse(503, { error: "Asset delivery unavailable" }, origin);
  }

  try {
    const authorization = request.headers.get("authorization");
    const user = await getAuthenticatedUser(authorization, supabaseUrl, publicApiKey);
    if (!user) {
      return corsResponse(401, { error: "A confirmed learner account is required" }, origin);
    }

    const payload = await readJsonBody(request, 1024);
    const assetId = payload?.asset_id;
    if (!validUuid(assetId)) {
      return corsResponse(400, { error: "A valid asset_id is required" }, origin);
    }

    // Evaluate access in the caller's JWT context. Never accept a user ID,
    // bucket name, object path, or entitlement scope from the request body.
    const authorizationCheck = await fetch(
      supabaseUrl + "/rest/v1/rpc/academy_can_download_asset",
      {
        method: "POST",
        headers: {
          apikey: publicApiKey,
          authorization: authorization as string,
          "content-type": "application/json"
        },
        body: JSON.stringify({ p_asset_id: assetId })
      }
    );
    if (!authorizationCheck.ok || await authorizationCheck.json().catch(() => false) !== true) {
      return corsResponse(403, { error: "Asset access denied" }, origin);
    }

    // Only after caller-context authorization, fetch trusted storage metadata
    // with the service role. The client never supplies or chooses the path.
    const assetResponse = await fetch(
      supabaseUrl +
        "/rest/v1/academy_content_assets?id=eq." + encodeURIComponent(assetId) +
        "&select=id,content_id,delivery_type,storage_bucket,storage_path,file_name&limit=1",
      {
        headers: {
          apikey: serviceRoleKey,
          authorization: "Bearer " + serviceRoleKey
        }
      }
    );
    if (!assetResponse.ok) {
      return corsResponse(503, { error: "Asset delivery unavailable" }, origin);
    }
    const assets = await assetResponse.json().catch(() => []);
    const asset = Array.isArray(assets) ? assets[0] : null;
    if (
      !asset ||
      asset.delivery_type !== "SUPABASE_STORAGE" ||
      asset.storage_bucket !== BUCKET ||
      typeof asset.content_id !== "string" ||
      typeof asset.storage_path !== "string" ||
      !asset.storage_path.startsWith(asset.content_id + "/") ||
      asset.storage_path.split("/").some((part: string) => !part || part === "." || part === "..")
    ) {
      return corsResponse(404, { error: "Asset not found" }, origin);
    }

    const encodedPath = asset.storage_path
      .split("/")
      .map((part: string) => encodeURIComponent(part))
      .join("/");
    const signResponse = await fetch(
      supabaseUrl + "/storage/v1/object/sign/" + BUCKET + "/" + encodedPath,
      {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          authorization: "Bearer " + serviceRoleKey,
          "content-type": "application/json"
        },
        body: JSON.stringify({ expiresIn: SIGNED_URL_TTL_SECONDS })
      }
    );
    if (!signResponse.ok) {
      return corsResponse(503, { error: "Asset delivery unavailable" }, origin);
    }

    const signed = await signResponse.json().catch(() => null);
    if (!signed || typeof signed.signedURL !== "string") {
      return corsResponse(503, { error: "Asset delivery unavailable" }, origin);
    }

    const signedUrl = signed.signedURL.startsWith("http")
      ? signed.signedURL
      : supabaseUrl + (signed.signedURL.startsWith("/") ? "" : "/") + signed.signedURL;

    return corsResponse(200, {
      signed_url: signedUrl,
      expires_in: SIGNED_URL_TTL_SECONDS
    }, origin);
  } catch {
    return corsResponse(503, { error: "Asset delivery unavailable" }, origin);
  }
});
