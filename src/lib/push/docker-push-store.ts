import fs from "fs";
import path from "path";
import { computeStatePushEvents } from "@/lib/push/push-events";
import { sendWebPushMessage } from "@/lib/push/web-push-crypto";
import type { SharedTripDatabase } from "@/lib/store/seed-demo";

export interface StoredPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
  userId: string;
  userEmail: string;
  platform: string;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const SUBS_FILE = path.join(DATA_DIR, "push-subscriptions.json");
const VAPID_FILE = path.join(DATA_DIR, "vapid-keys.json");

export async function getServerVapidKeys(): Promise<{
  publicKey: string;
  privateJwk: string;
}> {
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const envPriv = process.env.VAPID_PRIVATE_JWK?.trim() || "";
  if (envPub && envPriv) {
    return { publicKey: envPub, privateJwk: envPriv };
  }

  try {
    if (fs.existsSync(VAPID_FILE)) {
      const saved = JSON.parse(fs.readFileSync(VAPID_FILE, "utf8")) as {
        publicKey?: string;
        privateJwk?: string;
      };
      if (saved.publicKey && saved.privateJwk) {
        return { publicKey: saved.publicKey, privateJwk: saved.privateJwk };
      }
    }
  } catch {
    // Regenerate below
  }

  const kp = (await globalThis.crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  )) as CryptoKeyPair;
  const jwk = await globalThis.crypto.subtle.exportKey("jwk", kp.privateKey);
  const rawPub = new Uint8Array(
    await globalThis.crypto.subtle.exportKey("raw", kp.publicKey)
  );
  const generated = {
    publicKey: Buffer.from(rawPub).toString("base64url"),
    privateJwk: JSON.stringify(jwk),
  };

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(VAPID_FILE, JSON.stringify(generated), "utf8");
  } catch {
    // Ignore read-only fs
  }
  return generated;
}

export function readPushSubscriptions(): StoredPushSubscription[] {
  try {
    if (!fs.existsSync(SUBS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(SUBS_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writePushSubscriptions(list: StoredPushSubscription[]) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SUBS_FILE, JSON.stringify(list), "utf8");
  } catch {
    // Ignore read-only fs
  }
}

export function upsertPushSubscription(sub: StoredPushSubscription) {
  const list = readPushSubscriptions().filter((s) => s.endpoint !== sub.endpoint);
  list.push(sub);
  writePushSubscriptions(list);
}

export function removePushSubscription(endpoint: string) {
  const list = readPushSubscriptions().filter((s) => s.endpoint !== endpoint);
  writePushSubscriptions(list);
}

export async function dispatchPushForStateDiffDocker(
  prevState: Partial<SharedTripDatabase> | null | undefined,
  nextState: Partial<SharedTripDatabase> | null | undefined
) {
  const jobs = computeStatePushEvents(prevState, nextState);
  if (jobs.length === 0) return;

  const subs = readPushSubscriptions();
  if (subs.length === 0) return;

  const { publicKey, privateJwk } = await getServerVapidKeys();
  const goneEndpoints = new Set<string>();

  for (const job of jobs) {
    const idSet = new Set(job.targetUserIds);
    const emailSet = new Set(job.targetEmails.map((e) => e.toLowerCase()));
    const matched = subs.filter(
      (s) =>
        idSet.has(s.userId) ||
        (s.userEmail && emailSet.has(s.userEmail.toLowerCase()))
    );
    for (const target of matched) {
      try {
        const res = await sendWebPushMessage(
          target,
          {
            title: job.title,
            body: job.body,
            tag: job.tag,
            url: job.url,
          },
          publicKey,
          privateJwk
        );
        if (res.gone) goneEndpoints.add(target.endpoint);
      } catch {
        // Ignore single push error
      }
    }
  }

  if (goneEndpoints.size > 0) {
    writePushSubscriptions(
      subs.filter((s) => !goneEndpoints.has(s.endpoint))
    );
  }
}
