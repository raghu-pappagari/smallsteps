// worker/index.js — 5-min window matching + zero KV.list() (devices:index)

const DEVICE_INDEX_KEY = "devices:index";
const CRON_WINDOW_MINUTES = 5;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// --- Base64URL Helpers ---
function base64UrlToUint8Array(base64Url) {
  const clean = String(base64Url).trim();
  const padding = "=".repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function uint8ArrayToBase64Url(arr) {
  let binary = "";
  for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concatUint8Arrays(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    result.set(a, offset);
    offset += a.length;
  }
  return result;
}

// --- KV Device Index Helpers (avoids KV.list() completely) ---
async function readDeviceIndex(env) {
  const raw = await env.ATOMS_KV.get(DEVICE_INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === "string" && id.length > 0)
      : [];
  } catch {
    return [];
  }
}

// --- VAPID JWT Signer (ES256) ---
async function createVapidJwt(audience, subject, publicKeyB64, privateKeyB64) {
  const pubBytes = base64UrlToUint8Array(publicKeyB64);
  const x = uint8ArrayToBase64Url(pubBytes.slice(1, 33));
  const y = uint8ArrayToBase64Url(pubBytes.slice(33, 65));

  const jwk = {
    kty: "EC",
    crv: "P-256",
    x,
    y,
    d: String(privateKeyB64).trim(),
  };

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );

  const enc = new TextEncoder();
  const header = uint8ArrayToBase64Url(
    enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))
  );
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = uint8ArrayToBase64Url(
    enc.encode(JSON.stringify({ aud: audience, exp, sub: subject }))
  );

  const unsignedToken = `${header}.${payload}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    enc.encode(unsignedToken)
  );

  return `${unsignedToken}.${uint8ArrayToBase64Url(new Uint8Array(signature))}`;
}

// --- RFC 8291 Web Push Payload Encryption (aes128gcm) ---
async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, dataBytes));
}

async function hkdfExpand(prk, info, length) {
  const infoWithCounter = concatUint8Arrays(info, new Uint8Array([1]));
  const okm = await hmacSha256(prk, infoWithCounter);
  return okm.slice(0, length);
}

async function encryptPushPayload(subscription, payloadString) {
  const enc = new TextEncoder();
  const clientPublicKeyBytes = base64UrlToUint8Array(subscription.keys.p256dh);
  const authSecret = base64UrlToUint8Array(subscription.keys.auth);

  const clientPublicKey = await crypto.subtle.importKey(
    "raw",
    clientPublicKeyBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const serverKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
  const serverPublicKeyBytes = new Uint8Array(
    await crypto.subtle.exportKey("raw", serverKeys.publicKey)
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: clientPublicKey },
      serverKeys.privateKey,
      256
    )
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  const keyInfo = concatUint8Arrays(
    enc.encode("WebPush: info\0"),
    clientPublicKeyBytes,
    serverPublicKeyBytes
  );
  const prkKey = await hmacSha256(authSecret, sharedSecret);
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);

  const prk = await hmacSha256(salt, ikm);
  const cek = await hkdfExpand(prk, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdfExpand(prk, enc.encode("Content-Encoding: nonce\0"), 12);

  const plaintext = concatUint8Arrays(enc.encode(payloadString), new Uint8Array([2]));

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, plaintext)
  );

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const idlen = new Uint8Array([serverPublicKeyBytes.length]);

  return concatUint8Arrays(salt, rs, idlen, serverPublicKeyBytes, ciphertext);
}

// --- Send Push Helper ---
async function sendWebPush(subscription, payloadObj, env) {
  const endpointUrl = new URL(subscription.endpoint);
  const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;
  const subject = env.VAPID_SUBJECT || "mailto:admin@example.com";
  const publicKey = String(env.VAPID_PUBLIC_KEY).trim();
  const privateKey = String(env.VAPID_PRIVATE_KEY).trim();

  const jwt = await createVapidJwt(audience, subject, publicKey, privateKey);

  const encryptedBody = await encryptPushPayload(
    subscription,
    JSON.stringify(payloadObj)
  );

  return fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${publicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "300",
      Urgency: "high",
    },
    body: encryptedBody,
  });
}

// --- Timezone-Aware 5-Minute Window Helper ---
// Returns the 5 local (HH:MM, dayOfWeek) slots ending at anchorDate (inclusive),
// covering midnight/weekday rollovers and DST transitions accurately.
function getTimeWindowSlots(anchorDate, timeZone, windowMinutes = CRON_WINDOW_MINUTES) {
  const roundedMs = Math.round(anchorDate.getTime() / 60000) * 60000;
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  let formatter = null;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
  } catch {
    formatter = null;
  }

  const slots = [];
  for (let offset = 0; offset < windowMinutes; offset += 1) {
    const d = new Date(roundedMs - offset * 60000);
    if (formatter) {
      const parts = formatter.formatToParts(d);
      let hour = parts.find((p) => p.type === "hour")?.value || "00";
      if (hour === "24") hour = "00";
      const minute = parts.find((p) => p.type === "minute")?.value || "00";
      const weekdayStr = parts.find((p) => p.type === "weekday")?.value || "Sun";
      slots.push({
        hhmm: `${hour}:${minute}`,
        dayOfWeek: dayMap[weekdayStr] ?? 0,
      });
    } else {
      slots.push({
        hhmm: d.toISOString().slice(11, 16),
        dayOfWeek: d.getUTCDay(),
      });
    }
  }

  return slots;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    // Sync subscription + habit schedules and register deviceId in devices:index
    if (url.pathname === "/api/sync" && request.method === "POST") {
      try {
        const body = await request.json();
        const { deviceId, subscription, habits, timezone } = body;

        if (!deviceId || !subscription) {
          return new Response(
            JSON.stringify({ error: "Missing deviceId or subscription" }),
            {
              status: 400,
              headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
            }
          );
        }

        const record = {
          subscription,
          habits: Array.isArray(habits) ? habits : [],
          timezone: timezone || "America/Los_Angeles",
          updatedAt: Date.now(),
        };

        await env.ATOMS_KV.put(`device:${deviceId}`, JSON.stringify(record));

        const index = await readDeviceIndex(env);
        if (!index.includes(deviceId)) {
          index.push(deviceId);
          await env.ATOMS_KV.put(DEVICE_INDEX_KEY, JSON.stringify(index));
        }

        return new Response(JSON.stringify({ ok: true, count: record.habits.length }), {
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }
    }

    if (url.pathname === "/api/test" && request.method === "POST") {
      try {
        const { subscription } = await request.json();
        const res = await sendWebPush(
          subscription,
          {
            title: "SmallSteps Ready",
            body: "iOS Web Push notifications are working.",
            url: "/",
          },
          env
        );
        const detail = res.ok ? null : await res.text();
        return new Response(
          JSON.stringify({ ok: res.ok, status: res.status, detail }),
          {
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }
    }

    return new Response("Not found", { status: 404, headers: CORS_HEADERS });
  },

  // Cron Trigger (runs every 5 min, matches past 5-min window, 0 KV.list() calls)
  async scheduled(event, env, ctx) {
    const now = new Date(event.scheduledTime || Date.now());
    const deviceIds = await readDeviceIndex(env);
    if (deviceIds.length === 0) return;

    const tasks = [];
    const expiredIds = new Set();

    for (const deviceId of deviceIds) {
      const raw = await env.ATOMS_KV.get(`device:${deviceId}`);
      if (!raw) continue;

      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        continue;
      }

      const { subscription, habits, timezone } = data;
      if (!subscription || !Array.isArray(habits)) continue;

      const windowSlots = getTimeWindowSlots(now, timezone, CRON_WINDOW_MINUTES);

      for (const habit of habits) {
        if (!habit.reminderEnabled || !habit.reminderTime) continue;

        const reminderTime = String(habit.reminderTime).trim();
        const hasDayFilter = Array.isArray(habit.reminderDays);
        const isDue = windowSlots.some(
          (slot) =>
            slot.hhmm === reminderTime &&
            (!hasDayFilter || habit.reminderDays.includes(slot.dayOfWeek))
        );
        if (!isDue) continue;

        const payload = {
          title: habit.name || "Habit Reminder",
          body:
            habit.reminderMessage ||
            `Time for your 2-minute version: ${habit.twoMin || habit.name}`,
          url: "/",
        };

        tasks.push(
          sendWebPush(subscription, payload, env)
            .then((res) => {
              if (res.status === 404 || res.status === 410) {
                expiredIds.add(deviceId);
              }
            })
            .catch((err) => console.error("Web Push error:", err))
        );
      }
    }

    if (tasks.length > 0) {
      ctx.waitUntil(
        Promise.allSettled(tasks).then(async () => {
          if (expiredIds.size === 0) return;
          for (const id of expiredIds) {
            await env.ATOMS_KV.delete(`device:${id}`);
          }
          const latest = await readDeviceIndex(env);
          const next = latest.filter((id) => !expiredIds.has(id));
          if (next.length !== latest.length) {
            await env.ATOMS_KV.put(DEVICE_INDEX_KEY, JSON.stringify(next));
          }
        })
      );
    }
  },
};
