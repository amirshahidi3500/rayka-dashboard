// ingest-buoy-sms  —  دریافت پیامک بویه از اپ واسط
//
//  پیامک‌هایی که این تابع می‌فهمد (همه با پیشوند RAYKA: و فیلدهای جدا شده با کاما):
//    تلمتری عادی   RAYKA:ID=<id>,LAT=..,LON=..,BAT=..,...,LEAK=0,TS=yymmddhhmm
//    هشدار نشتی    RAYKA:ID=<id>,ALERT=LEAK,LAT=..,LON=..,BAT=..,...,LEAK=1,TS=...      (هر لحظه، خارج از بازهٔ ارسال)
//    هشدار باتری   RAYKA:ID=<id>,ALERT=BATT,LAT=..,LON=..,BAT=5.9,...,TS=...
//    تأیید فرمان   RAYKA:ID=<id>,ACK=<SEQ>      (فرمان اعمال شد)
//    رد فرمان      RAYKA:ID=<id>,NACK=<SEQ>     (فرمان قابل اجرا نبود)
//    تأیید اتصال   RAYKA:ID=<id>,PAIR=OK  |  PAIR=FAIL
//
//  • اپ واسط با هدر  X-Relay-Key  (کلید اختصاصی میزبان) احراز هویت می‌کند.
//  • بویه با فیلد ID داخل پیامک شناسایی می‌شود (فقط بین بویه‌های همان میزبان).
//  • تا وقتی میزبان کد ایمیل را تأیید نکرده (pending_host) هیچ داده‌ای ذخیره نمی‌شود.
//  • هشدار باتری با BAT < 6 ولت (قابل تغییر با متغیر LOW_BAT_V) حتی بدون فیلد ALERT هم ساخته می‌شود.
//  • v21: CORS اضافه شد تا داشبورد (مرورگر/PWA) بتواند پیامک‌های ثبت‌شده در حالت آفلاین را بعد از اتصال به
//    اینترنت مستقیم به این تابع بفرستد. احراز هویت با هدر X-Relay-Key است (نه کوکی)، پس Origin=* خطری ندارد.
//
//  تنظیمات: «Enforce JWT Verification» را خاموش کنید.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
declare const EdgeRuntime: any;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// حالت انتقالی: اپ واسط قدیمی هنوز با رمز مشترک کار می‌کند. بعد از آپدیت اپ، این دو را حذف کنید.
const LEGACY_SECRET = Deno.env.get("TASKER_SHARED_SECRET") ?? "";
const ALLOW_LEGACY = (Deno.env.get("ALLOW_LEGACY_SECRET") ?? "true") === "true";
// باتری دو سلولی: ۱۰۰٪ = ۸.۵ ولت. زیر این مقدار بویه خودش خاموش می‌شود و هشدار ثبت می‌شود.
const LOW_BAT_V = Number(Deno.env.get("LOW_BAT_V") ?? "6");
// اگر نشتی/باتری بدون فیلد ALERT از تلمتری عادی تشخیص داده شود، تا این مدت (دقیقه) بعد از هشدار قبلی دوباره هشدار نمی‌سازد
const ALERT_REARM_MIN = Number(Deno.env.get("ALERT_REARM_MIN") ?? "15");

// هشدار جدید که ساخته شد، فوراً (حتی با برنامهٔ بسته) به گوشی میزبان اعلان Web Push می‌رود: تابع push-alerts.
// بدون CRON_SECRET این کار انجام نمی‌شود (هشدار همچنان ساخته می‌شود و درون برنامه نشان داده می‌شود).
const CRON_SECRET = (Deno.env.get("CRON_SECRET") ?? "").trim();

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-relay-key, x-tasker-secret, authorization, apikey, x-client-info",
  "Access-Control-Max-Age": "86400",
};

function background(p: PromiseLike<unknown>) {
  const run = Promise.resolve(p).catch((e) => console.error("background task failed:", e));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(run);
}
async function triggerPush(): Promise<void> {
  if (!CRON_SECRET) return;
  await fetch(`${SUPABASE_URL}/functions/v1/push-alerts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Cron-Secret": CRON_SECRET },
    body: JSON.stringify({ action: "tick" }),
  });
}

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS } });

function normalizePhone(raw: string): string {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("98") && digits.length > 10) digits = "0" + digits.slice(2);
  digits = digits.replace(/^0+/, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function parseRaykaSms(raw: string) {
  const body = raw.trim().replace(/^RA[IY]KA:/i, "");
  const kv: Record<string, string> = {};
  body.split(",").forEach((part) => {
    const i = part.indexOf("=");
    if (i === -1) return;
    kv[part.slice(0, i).trim().toUpperCase()] = part.slice(i + 1).trim();
  });

  const num = (s?: string) => (s === undefined || s === "" ? null : parseFloat(s.replace(/[^\d.\-]/g, "")));
  const boolFlag = (s?: string) => (s === undefined || s === "" ? null : s === "1");

  const serverNow = Date.now();
  const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;

  let deviceTs = new Date(serverNow).toISOString();
  if (kv.TS && /^\d{10}$/.test(kv.TS)) {
    const yy = 2000 + parseInt(kv.TS.slice(0, 2), 10);
    const mo = parseInt(kv.TS.slice(2, 4), 10) - 1;
    const dd = parseInt(kv.TS.slice(4, 6), 10);
    const hh = parseInt(kv.TS.slice(6, 8), 10);
    const mi = parseInt(kv.TS.slice(8, 10), 10);
    const candidate = Date.UTC(yy, mo, dd, hh, mi);
    if (candidate <= serverNow + FUTURE_TOLERANCE_MS) deviceTs = new Date(candidate).toISOString();
  }

  const row = {
    lat: num(kv.LAT),
    lon: num(kv.LON),
    alt: num(kv.ALT),
    battery_voltage: num(kv.BAT),
    solar_voltage: num(kv.SOLAR),
    current_ma: num(kv.CURR),
    temp_ext: num(kv.TEMP_EXT),
    hum_int: num(kv.HUM_INT),
    leak: boolFlag(kv.LEAK),
    skt: kv.SKT !== undefined ? parseInt(kv.SKT, 10) : null,
    op: kv.OP !== undefined ? parseInt(kv.OP, 10) : null,
    gps_fix: kv.GPS_FIX ?? null,
    rssi: num(kv.RSSI),
    device_ts: deviceTs,
    raw_sms: raw,
    source: "relay_sms",
  };
  return {
    id: (kv.ID ?? "").trim().toUpperCase(),
    pair: (kv.PAIR ?? "").trim().toUpperCase(),     // "OK" | "FAIL" | ""
    ack: (kv.ACK ?? "").trim().toUpperCase(),       // شمارهٔ فرمانی که بویه اعمال کرد
    nack: (kv.NACK ?? "").trim().toUpperCase(),     // شمارهٔ فرمانی که بویه نپذیرفت
    alert: (kv.ALERT ?? "").trim().toUpperCase(),   // "LEAK" | "BATT"
    hasTelemetry: row.lat !== null || row.battery_voltage !== null,
    row,
  };
}

type Parsed = ReturnType<typeof parseRaykaSms>;
type AlertKind = "leak" | "battery";

// کدام هشدارها در این پیامک هست؟  explicit = خود بویه فیلد ALERT فرستاده
function detectAlerts(p: Parsed): { kind: AlertKind; explicit: boolean }[] {
  const out: { kind: AlertKind; explicit: boolean }[] = [];
  const has = (k: AlertKind) => out.some((x) => x.kind === k);
  if (p.alert === "LEAK") out.push({ kind: "leak", explicit: true });
  if (["BATT", "BATTERY", "LOWBAT", "LOW_BAT"].includes(p.alert)) out.push({ kind: "battery", explicit: true });
  if (p.row.leak === true && !has("leak")) out.push({ kind: "leak", explicit: false });
  const v = p.row.battery_voltage;
  if (v !== null && v > 0 && v < LOW_BAT_V && !has("battery")) out.push({ kind: "battery", explicit: false });
  return out;
}

async function raiseAlert(
  kind: AlertKind,
  explicit: boolean,
  buoy: { id: string; owner_id: string },
  row: Parsed["row"],
): Promise<boolean> {
  const snap: Record<string, unknown> = {
    lat: row.lat, lon: row.lon,
    battery_voltage: row.battery_voltage, solar_voltage: row.solar_voltage,
    temp_ext: row.temp_ext, hum_int: row.hum_int, rssi: row.rssi,
    device_ts: row.device_ts, raw_sms: row.raw_sms,
  };

  // پیامک هشدار موقعیت نداشت؟ آخرین موقعیت شناخته‌شدهٔ بویه را بگذار
  if (snap.lat === null || snap.lon === null) {
    const { data } = await admin.from("telemetry").select("lat, lon").eq("buoy_id", buoy.id)
      .not("lat", "is", null).not("lon", "is", null).order("device_ts", { ascending: false }).limit(1).maybeSingle();
    if (data) { snap.lat = data.lat; snap.lon = data.lon; }
  }

  // هشدار بازِ تأییدنشده: فقط داده‌هایش را تازه کن (نه هشدار تکراری)
  const { data: open } = await admin.from("buoy_alerts").select("id").eq("buoy_id", buoy.id).eq("kind", kind)
    .is("acked_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (open) {
    const upd: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const [k, v] of Object.entries(snap)) if (v !== null && v !== undefined) upd[k] = v;
    await admin.from("buoy_alerts").update(upd).eq("id", open.id);
    return false;
  }

  // هشدارِ استنباط‌شده از تلمتری عادی: بعد از هشدار قبلی مدتی ساکت بماند
  if (!explicit) {
    const since = new Date(Date.now() - ALERT_REARM_MIN * 60_000).toISOString();
    const { data: recent } = await admin.from("buoy_alerts").select("id").eq("buoy_id", buoy.id).eq("kind", kind)
      .gte("created_at", since).limit(1).maybeSingle();
    if (recent) return false;
  }

  const { error } = await admin.from("buoy_alerts").insert({ owner_id: buoy.owner_id, buoy_id: buoy.id, kind, ...snap });
  if (error) throw new Error(`DB error (alert): ${error.message}`);
  return true;
}

// تأیید (ACK) یا رد (NACK) فرمان توسط بویه
async function handleCommandAck(buoyId: string, seq: string, ok: boolean): Promise<void> {
  const { data: cmds, error } = await admin.from("commands").select("id, status, error")
    .eq("buoy_id", buoyId).eq("seq", seq).in("status", ["queued", "sent", "expired"])
    .order("created_at", { ascending: false }).limit(3);
  if (error) throw new Error(`DB error (ack lookup): ${error.message}`);
  const cmd = (cmds ?? []).find((c) => !(c.status === "expired" && c.error === "superseded"));
  if (!cmd) return;

  if (ok) {
    const { error: e1 } = await admin.from("commands")
      .update({ status: "acked", acked_at: new Date().toISOString(), error: null }).eq("id", cmd.id);
    if (e1) throw new Error(`DB error (ack): ${e1.message}`);
    // تغییر فقط حالا روی تنظیمات بویه اعمال می‌شود (در payload.patch)
    const { error: e2 } = await admin.rpc("apply_command_patch", { p_cmd: cmd.id });
    if (e2) throw new Error(`DB error (apply patch): ${e2.message}`);
  } else {
    await admin.from("commands").update({ status: "rejected", error: "buoy rejected the command" }).eq("id", cmd.id);
  }
}

Deno.serve(async (req) => {
  // پاسخ به preflight مرورگر (بدون آن، درخواست POST با هدر X-Relay-Key از مرورگر مسدود می‌شود)
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "POST") return text("Method not allowed", 405);

  // ---------- احراز هویت: کلید واسط (یا حالت انتقالی) ----------
  const relayKey = (req.headers.get("X-Relay-Key") ?? "").trim();
  let ownerId: string | null = null;
  let legacy = false;

  if (relayKey) {
    const { data, error } = await admin.from("relay_keys").select("owner_id").eq("relay_key", relayKey).maybeSingle();
    if (error) return text(`DB error (relay key): ${error.message}`, 500);
    if (!data) return text("Unauthorized", 401);
    ownerId = data.owner_id;
  } else if (ALLOW_LEGACY && LEGACY_SECRET && req.headers.get("X-Tasker-Secret") === LEGACY_SECRET) {
    legacy = true;
  } else {
    return text("Unauthorized", 401);
  }

  // ---------- بدنه ----------
  const rawBody = await req.text();
  let payload: { sms?: string; sender?: string };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return text(`Invalid JSON. Raw body was: [${rawBody}]`, 400);
  }

  const parsed = parseRaykaSms(payload.sms ?? "");
  if (!parsed.id && !parsed.pair && !parsed.ack && !parsed.nack && !parsed.alert && !parsed.hasTelemetry) {
    return text("Could not parse SMS body", 400);
  }

  // ---------- پیدا کردن بویه ----------
  const cols = "id, owner_id, sim_number, pair_status";
  let buoy: { id: string; owner_id: string; sim_number: string | null; pair_status: string } | null = null;

  if (parsed.id) {
    let q = admin.from("buoys").select(cols).eq("id", parsed.id);
    if (!legacy) q = q.eq("owner_id", ownerId!);
    const { data, error } = await q.maybeSingle();
    if (error) return text(`DB error (buoy lookup): ${error.message}`, 500);
    buoy = data;
  }

  if (!buoy) {
    // پشتیبانی موقت از بویه‌های قدیمی که ID کامل نمی‌فرستند: تطبیق با شمارهٔ فرستنده، فقط بین بویه‌های همان میزبان
    const senderNorm = normalizePhone(payload.sender ?? "");
    if (senderNorm) {
      let q = admin.from("buoys").select(cols);
      if (!legacy) q = q.eq("owner_id", ownerId!);
      const { data, error } = await q;
      if (error) return text(`DB error (buoys lookup): ${error.message}`, 500);
      buoy = (data ?? []).find((b) => normalizePhone(b.sim_number ?? "") === senderNorm) ?? null;
    }
  }

  // 202 = پذیرفته شد ولی نادیده گرفته شد (اپ واسط دوباره تلاش نمی‌کند)
  if (!buoy) return text("IGNORED: unknown buoy for this relay key", 202);

  // ---------- وضعیت اتصال ----------
  if (buoy.pair_status === "pending_host") {
    return text("IGNORED: buoy not confirmed by host yet", 202);
  }

  if (buoy.pair_status === "pending_buoy") {
    if (parsed.pair === "FAIL") {
      await admin.from("buoys").update({ pair_error: "rejected" }).eq("id", buoy.id);
      return text("OK: pairing rejected by buoy", 200);
    }
    if (parsed.pair === "OK" || parsed.hasTelemetry || parsed.alert) {
      const { error } = await admin.from("buoys").update({
        pair_status: "connected",
        pair_error: null,
        paired_at: new Date().toISOString(),
      }).eq("id", buoy.id);
      if (error) return text(`DB error (connect): ${error.message}`, 500);
      // رمز و پیامک‌های اتصال معلق دیگر لازم نیستند
      await Promise.all([
        admin.from("buoy_pair_secrets").delete().eq("buoy_id", buoy.id),
        admin.from("commands").delete().eq("buoy_id", buoy.id).eq("kind", "pair").eq("status", "queued"),
      ]);
      buoy.pair_status = "connected";
    } else {
      return text("IGNORED: waiting for buoy pairing reply", 202);
    }
  }

  // ---------- از اینجا بویه «متصل» است: کارها هم‌زمان انجام می‌شوند ----------
  const jobs: Promise<unknown>[] = [];

  if (parsed.ack || parsed.nack) {
    jobs.push(handleCommandAck(buoy.id, parsed.ack || parsed.nack, !!parsed.ack));
  }

  if (parsed.hasTelemetry) {
    jobs.push((async () => {
      const { error } = await admin.from("telemetry")
        .upsert({ ...parsed.row, buoy_id: buoy!.id }, { onConflict: "buoy_id,device_ts" });
      if (error) throw new Error(`DB error: ${error.message}`);
    })());
  }

  const alertJobs = detectAlerts(parsed).map((a) =>
    raiseAlert(a.kind, a.explicit, { id: buoy!.id, owner_id: buoy!.owner_id }, parsed.row)
  );

  const results = await Promise.allSettled(jobs);
  const alertResults = await Promise.allSettled(alertJobs);
  const failed = [...results, ...alertResults].find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
  if (failed) return text(String(failed.reason?.message ?? failed.reason), 500);

  // یک هشدار تازه ساخته شد: همین حالا اعلان بفرست (تکرارها را pg_cron انجام می‌دهد)
  if (alertResults.some((r) => r.status === "fulfilled" && r.value === true)) background(triggerPush());
  return text("OK", 200);
});
