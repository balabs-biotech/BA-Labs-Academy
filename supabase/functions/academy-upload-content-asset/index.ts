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

async function hasExpectedSignature(file: File, mimeType: string): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const starts = (...signature: number[]) => signature.every((value, index) => bytes[index] === value);
  switch (mimeType) {
    case "application/pdf":
      return starts(0x25, 0x50, 0x44, 0x46, 0x2d); // %PDF-
    case "image/png":
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/jpeg":
      return starts(0xff, 0xd8, 0xff);
    case "image/webp":
      return starts(0x52, 0x49, 0x46, 0x46) &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    case "video/mp4":
      return bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
    case "video/webm":
      return starts(0x1a, 0x45, 0xdf, 0xa3);
    default:
      return false;
  }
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
    const metadataChecks = {
      assetCode: /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(assetCode),
      assetKind: ALLOWED_ASSET_KINDS.has(assetKind),
      title: title.length >= 1 && title.length <= 200,
      languageCode: /^[a-z]{2}(-[A-Z]{2})?$/.test(languageCode),
      sortOrder: /^-?\\d+$/.test(sortOrderRaw) && Number.isSafeInteger(Number(sortOrderRaw))
    };
    if (Object.values(metadataChecks).some((valid) => !valid)) {
      console.error("Invalid asset metadata", JSON.stringify({
        assetCode, assetKind, titleLength: title.length, languageCode, sortOrderRaw, metadataChecks
      }));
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
    if (!(await hasExpectedSignature(file, mimeType))) {
      return jsonError(415, "File contents do not match the declared type", origin);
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
      const rpcError = await rpcResponse.text().catch(() => "");
      console.error("academy_save_content_assets failed", rpcResponse.status, rpcError.slice(0, 1000));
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
