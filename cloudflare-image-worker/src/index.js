const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400"
};

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
  });
}

function decodeBase64Url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

async function verifyFirebaseToken(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid login token");
  const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
  if (header.alg !== "RS256" || !header.kid) throw new Error("Invalid token algorithm");
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== env.FIREBASE_PROJECT_ID ||
      claims.iss !== "https://securetoken.google.com/" + env.FIREBASE_PROJECT_ID ||
      !claims.sub || claims.sub !== env.ADMIN_UID ||
      claims.exp <= now || claims.iat > now || claims.auth_time > now) {
    throw new Error("Admin login required");
  }
  const jwksResponse = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!jwksResponse.ok) throw new Error("Login verification temporarily unavailable");
  const jwks = await jwksResponse.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid && key.alg === "RS256");
  if (!jwk) throw new Error("Login key not recognized");
  const key = await crypto.subtle.importKey("jwk", jwk, {
    name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"
  }, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", key,
    decodeBase64Url(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!valid) throw new Error("Invalid login token");
  return claims;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return reply({ error: "Use POST" }, 405);
    try {
      const auth = request.headers.get("Authorization") || "";
      if (!auth.startsWith("Bearer ")) return reply({ error: "Admin login required" }, 401);
      await verifyFirebaseToken(auth.slice(7), env);
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return reply({ error: "Image file missing" }, 400);
      if (!file.type.startsWith("image/")) return reply({ error: "Only image files are allowed" }, 415);
      if (file.size > 5 * 1024 * 1024) return reply({ error: "Image must be 5 MB or smaller" }, 413);
      const imageKitForm = new FormData();
      imageKitForm.append("file", file, file.name || "aman-store-image.jpg");
      imageKitForm.append("fileName", (file.name || "aman-store-image").replace(/[^a-zA-Z0-9._-]/g, "_"));
      imageKitForm.append("folder", "/aman-shoe-store");
      imageKitForm.append("useUniqueFileName", "true");
      const credentials = btoa(env.IMAGEKIT_PRIVATE_KEY + ":");
      const uploaded = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
        method: "POST",
        headers: { "Authorization": "Basic " + credentials },
        body: imageKitForm
      });
      const result = await uploaded.json();
      if (!uploaded.ok) return reply({ error: result.message || "Image upload failed" }, 502);
      return reply({ url: result.url, fileId: result.fileId, name: result.name });
    } catch (error) {
      return reply({ error: error.message || "Upload failed" }, 400);
    }
  }
};
