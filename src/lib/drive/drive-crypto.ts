function b64ToBytes(b64: string): Uint8Array {
  const clean = b64.trim();
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

async function importAesKey(base64Key: string): Promise<CryptoKey> {
  const raw = b64ToBytes(base64Key);
  // Normalize arbitrary secret strings to 32 bytes via SHA-256 if not exactly 32 raw bytes
  const keyBytes =
    raw.byteLength === 32
      ? raw
      : new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(base64Key))
        );
  const keyBuffer = new Uint8Array(keyBytes).buffer;
  return crypto.subtle.importKey("raw", keyBuffer, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptDriveToken(
  plaintext: string,
  secretKey: string
): Promise<string> {
  const key = await importAesKey(secretKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded)
  );
  return `v1.${bytesToB64(iv)}.${bytesToB64(cipher)}`;
}

export async function decryptDriveToken(
  payload: string,
  secretKey: string
): Promise<string> {
  const parts = payload.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted token format");
  }
  const key = await importAesKey(secretKey);
  const iv = new Uint8Array(b64ToBytes(parts[1]));
  const cipher = new Uint8Array(b64ToBytes(parts[2]));
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipher
  );
  return new TextDecoder().decode(plain);
}

export async function exchangeGoogleAuthCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
}): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
}> {
  const form = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: "postmessage",
    grant_type: "authorization_code",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || "Google OAuth code exchange failed"
    );
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: Number(data.expires_in || 3500),
  };
}

export async function refreshGoogleAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ accessToken: string; expiresIn: number }> {
  const form = new URLSearchParams({
    refresh_token: params.refreshToken,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || "Failed to refresh Google token"
    );
  }
  return {
    accessToken: data.access_token,
    expiresIn: Number(data.expires_in || 3500),
  };
}

export async function ensureGoogleDriveFolder(params: {
  accessToken: string;
  name: string;
  parentId?: string;
}): Promise<string> {
  const escaped = params.name.replace(/'/g, "\\'");
  const parentClause = params.parentId
    ? ` and '${params.parentId}' in parents`
    : " and 'root' in parents";
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${escaped}' and trashed = false${parentClause}`;

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name)&pageSize=1`;
  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  if (searchRes.ok) {
    const searchData = (await searchRes.json()) as {
      files?: Array<{ id: string }>;
    };
    if (searchData.files?.[0]?.id) {
      return searchData.files[0].id;
    }
  }

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: params.name,
      mimeType: "application/vnd.google-apps.folder",
      ...(params.parentId ? { parents: [params.parentId] } : {}),
    }),
  });
  if (!createRes.ok) {
    throw new Error("Could not create Google Drive folder");
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}
