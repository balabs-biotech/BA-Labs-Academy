import {
  allowedOrigins,
  corsResponse,
  getAuthenticatedUser
} from "../_shared/access-code.ts";

const BUCKET = "academy-private-assets";
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm"
]);
const ALLOWED_ASSET_KINDS = new Set([
  "DOCUMENT", "VIDEO", "IMAGE", "DATASET", "PROTOCOL",
  "SIMULATION", "PRACTICAL_ACTIVITY", "PRESENTATION", "OTHER"
]);

function jsonError(status: number, error: string, origin: string): Response {
  return corsResponse(status, { error }, origin);
}

function safeFilename(value: string): string {
  const leaf = value.split(/[\\/]/).pop() ?? "asset";
  const normalized = leaf.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_");
  return normalized.slice(-120) || "asset";
}

async function restJson(url: string, key: string, path: string, init: RequestInit = {}) {
  return fetch(url + path, {
    ...init,
    headers: {
      apikey: key,
      authorization: "Bearer " + key,
      ...(init.headers ?? {})
    }
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  const origins = allowedOrigins();
  if (!origin || !origins.includes(origin)) {
    return new Response("Origin not allowed", { status: 403 });
  }
  if (request.method === "OPTIONS") return corsResponse(204, {}, origin);
  if (request.method !== "POST") return jsonError(405, "Method not allowed", origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const publicApiKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
    Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publicApiKey || !serviceRoleKey) {
    return jsonError(503, "Asset upload unavailable", origin);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_FILE_BYTES + 1024 * 1024) {
    return jsonError(413, "Request exceeds the 50 MiB upload limit", origin);
  }

  let uploadedPath: string | null = null;
  try {
    const authorization = request.headers.get("authorization");
    const user = await getAuthenticatedUser(authorization, supabaseUrl, publicApiKey);
    if (!user) return jsonError(401, "A confirmed editor account is required", origin);

    const membershipResponse = await restJson(
      supabaseUrl,
      serviceRoleKey,
      "/rest/v1/academy_memberships?user_id=eq." + encodeURIComponent(String(user.id)) +
        "&membership_status=eq.ACTIVE&role=in.(OWNER,ADMIN,EDITOR)&select=role&limit=1"
    );
    if (!membershipResponse.ok) return jsonError(503, "Editor authorization unavailable", origin);
    const memberships = await membershipResponse.json().catch(() => []);
    if (!Array.isArray(memberships) || memberships.length === 0) {
      return jsonError(403, "Active editorial permission required", origin);
    }

    const form = await request.formData();
    const contentId = String(form.get("content_id") ?? "");
    const assetCode = String(form.get("asset_code") ?? "");
    const assetKind = String(form.get("asset_kind") ?? "DOCUMENT");
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "");
    const languageCode = String(form.get("language_code") ?? "fr");
    const licenseCode = String(form.get("license_code") ?? "");
    const attribution = String(form.get("attribution") ?? "");
    const sortOrderRaw = String(form.get("sort_order") ?? "0");
    const file = form.get("file");

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contentId)) {
      return jsonError(400, "A valid content_id is required", origin);
    }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(assetCode) ||
        !ALLOWED_ASSET_KINDS.has(assetKind) || title.length < 1 || title.length > 200 ||
        !/^[a-z]{2}(-[A-Z]{2})?$/.test(languageCode) ||
        !/^-?\\d+$/.test(sortOrderRaw) || !Number.isSafeInteger(Number(sortOrderRaw))) {
      return jsonError(400, "Invalid asset metadata", origin);
    }
    if (!(file instanceof File)) return jsonError(400, "A file is required", origin);
    if (file.size < 1 || file.size > MAX_FILE_BYTES) {
      return jsonError(413, "File must be between 1 byte and 50 MiB", origin);
    }
    const mimeType = file.type.toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return jsonError(415, "Unsupported file type", origin);
    }

    const contentResponse = await restJson(
      supabaseUrl,
      serviceRoleKey,
      "/rest/v1/content_items?id=eq." + encodeURIComponent(contentId) +
        "&select=id,status,editorial_status&limit=1"
    );
    if (!contentResponse.ok) return jsonError(503, "Content validation unavailable", origin);
    const contentRows = await contentResponse.json().catch(() => []);
    const content = Array.isArray(contentRows) ? contentRows[0] : null;
    if (!content || content.status !== "DRAFT" ||
        !["PLANNED", "OUTLINE", "DRAFT"].includes(content.editorial_status)) {
      return jsonError(409, "Assets can only be uploaded to an editable content draft", origin);
    }

    // The object key is server-generated. The RPC determines the canonical
    // asset_version, avoiding a race between concurrent uploads.
    const objectPath = contentId + "/" + assetCode + "/" + crypto.randomUUID() +
      "/" + safeFilename(file.name);
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    const uploadResponse = await restJson(
      supabaseUrl,
      serviceRoleKey,
      "/storage/v1/object/" + BUCKET + "/" + encodedPath,
      {
        method: "POST",
        headers: {
          "content-type": mimeType,
          "x-upsert": "false"
        },
        body: file
      }
    );
    if (!uploadResponse.ok) return jsonError(502, "Private file upload failed", origin);
    uploadedPath = objectPath;

    const rpcResponse = await fetch(supabaseUrl + "/rest/v1/rpc/academy_save_content_assets", {
      method: "POST",
      headers: {
        apikey: publicApiKey,
        authorization: authorization as string,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        p_content_id: contentId,
        p_assets: [{
          asset_code: assetCode,
          asset_kind: assetKind,
          delivery_type: "SUPABASE_STORAGE",
          title,
          description,
          storage_bucket: BUCKET,
          storage_path: objectPath,
          mime_type: mimeType,
          file_name: safeFilename(file.name),
          file_size_bytes: file.size,
          language_code: languageCode,
          license_code: licenseCode || null,
          attribution: attribution || null,
          sort_order: Number(sortOrderRaw)
        }]
      })
    });
    if (!rpcResponse.ok) {
      const cleanup = await restJson(
        supabaseUrl,
        serviceRoleKey,
        "/storage/v1/object/" + BUCKET + "/" + encodedPath,
        { method: "DELETE" }
      );
      uploadedPath = null;
      if (!cleanup.ok) {
        return jsonError(500, "Asset metadata failed and orphan cleanup needs review", origin);
      }
      return jsonError(400, "Asset metadata could not be saved", origin);
    }

    const savedCount = await rpcResponse.json().catch(() => null);
    uploadedPath = null;
    return corsResponse(201, {
      saved: true,
      asset_count: savedCount,
      file_name: safeFilename(file.name),
      file_size_bytes: file.size,
      mime_type: mimeType
    }, origin);
  } catch {
    if (uploadedPath) {
      const encodedPath = uploadedPath.split("/").map(encodeURIComponent).join("/");
      await restJson(
        supabaseUrl,
        serviceRoleKey,
        "/storage/v1/object/" + BUCKET + "/" + encodedPath,
        { method: "DELETE" }
      ).catch(() => null);
    }
    return jsonError(503, "Asset upload unavailable", origin);
  }
});
