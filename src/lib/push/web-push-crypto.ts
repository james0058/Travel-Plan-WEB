function b64UrlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64UrlDecode(str: string): Uint8Array<ArrayBuffer> {
  const clean = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? "" : "=".repeat(4 - (clean.length % 4));
  const bin = atob(clean + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

async function hkdfDerive(
  salt: Uint8Array<ArrayBuffer>,
  ikmBytes: Uint8Array<ArrayBuffer>,
  infoText: Uint8Array<ArrayBuffer>,
  lengthBytes: number
): Promise<Uint8Array<ArrayBuffer>> {
  const baseKey = await crypto.subtle.importKey("raw", ikmBytes, "HKDF", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info: infoText,
    },
    baseKey,
    lengthBytes * 8
  );
  return new Uint8Array(bits);
}

export async function createVapidJwt(
  endpointUrl: string,
  subject: string,
  privateJwkJson: string
): Promise<string> {
  const u = new URL(endpointUrl);
  const audience = u.origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const enc = new TextEncoder();

  const headerB64 = b64UrlEncode(
    enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))
  );
  const claimsB64 = b64UrlEncode(
    enc.encode(JSON.stringify({ aud: audience, exp, sub: subject }))
  );
  const signingInput = `${headerB64}.${claimsB64}`;

  const jwk = JSON.parse(privateJwkJson) as JsonWebKey;
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      enc.encode(signingInput)
    )
  );
  return `${signingInput}.${b64UrlEncode(sig)}`;
}

export async function encryptWebPushPayload(
  p256dhB64: string,
  authB64: string,
  payloadJson: string
): Promise<Uint8Array<ArrayBuffer>> {
  const enc = new TextEncoder();
  const uaPublicBytes = b64UrlDecode(p256dhB64);
  const authSecret = b64UrlDecode(authB64);

  const uaPublicKey = await crypto.subtle.importKey(
    "raw",
    uaPublicBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const localKp = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  )) as CryptoKeyPair;

  const asPublicBytes = new Uint8Array(
    await crypto.subtle.exportKey("raw", localKp.publicKey)
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: uaPublicKey },
      localKp.privateKey,
      256
    )
  );

  const keyInfo = concatBytes(
    enc.encode("WebPush: info\0"),
    uaPublicBytes,
    asPublicBytes
  );
  const ikm = await hkdfDerive(authSecret, sharedSecret, keyInfo, 32);

  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);

  const cekBytes = await hkdfDerive(
    salt,
    ikm,
    concatBytes(enc.encode("Content-Encoding: aes128gcm\0")),
    16
  );
  const nonceBytes = await hkdfDerive(
    salt,
    ikm,
    concatBytes(enc.encode("Content-Encoding: nonce\0")),
    12
  );

  const cek = await crypto.subtle.importKey("raw", cekBytes, "AES-GCM", false, [
    "encrypt",
  ]);
  const plaintextPadded = concatBytes(
    enc.encode(payloadJson),
    new Uint8Array([0x02])
  );
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonceBytes },
      cek,
      plaintextPadded
    )
  );

  const header = new Uint8Array(new ArrayBuffer(21));
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = asPublicBytes.length;

  return concatBytes(header, asPublicBytes, ciphertext);
}

export async function sendWebPushMessage(
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: Record<string, unknown>,
  vapidPublicKey: string,
  vapidPrivateJwk: string,
  subject = "mailto:kingofgun0058@gmail.com"
): Promise<{ ok: boolean; status: number; gone: boolean }> {
  const jwt = await createVapidJwt(
    subscription.endpoint,
    subject,
    vapidPrivateJwk
  );
  const body = await encryptWebPushPayload(
    subscription.p256dh,
    subscription.auth,
    JSON.stringify(payload)
  );

  const res = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapidPublicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "high",
    },
    body,
  });

  return {
    ok: res.ok,
    status: res.status,
    gone: res.status === 404 || res.status === 410,
  };
}
