// The HTTP API. It keeps no state in memory, so it runs the same locally and as a
// Vercel serverless function (where every request may land on a fresh instance):
// one-time codes and applications travel as signed tokens instead.
import express, { type Request } from "express";
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import {
  AMOUNT_MAX,
  AMOUNT_MIN,
  INSURERS,
  PROMO_CODES,
  TERMS,
  quote,
  validateDraft,
  type ApplicationDraft,
} from "../shared/loan.js";

/** Set APP_SECRET in production (Vercel → Settings → Environment Variables). */
const SECRET = process.env.APP_SECRET ?? "dev-only-secret-change-me";
const OTP_TTL_MS = 3 * 60_000;
const REVIEW_AFTER_MS = 20_000; // demo: the bank "picks up" an application after 20 s

/** Properties the signed-in demo customer already owns (shown for non-purchase purposes). */
const OWNED_PROPERTIES = [
  { id: "p1", address: "თბილისი, ვაჟა-ფშაველას გამზ. 45, ბ. 12", cadastral: "01.14.16.012.081" },
  { id: "p2", address: "თბილისი, ჭავჭავაძის გამზ. 12, ბ. 3", cadastral: "01.10.13.004.022.01.503" },
  { id: "p3", address: "მცხეთა, აღმაშენებლის ქ. 8", cadastral: "72.16.01.103.017" },
];
const CUSTOMER = { phone: "571 *** 385" };

// ---- signed tokens -----------------------------------------------------------------

function sign(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function verify<T>(token: unknown): T | undefined {
  if (typeof token !== "string") return undefined;
  const [body, mac] = token.split(".");
  if (!body || !mac) return undefined;
  const expected = createHmac("sha256", SECRET).update(body).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString()) as T;
  } catch {
    return undefined;
  }
}

const hash = (s: string) => createHash("sha256").update(s).digest("base64url");

interface OtpToken {
  kind: "otp";
  exp: number;
  client: string;
  codeHash: string; // hash of code + nonce, so the token itself doesn't reveal the code
  nonce: string;
}

interface ApplicationToken {
  kind: "app";
  id: string;
  client: string;
  createdAt: string;
  draft: ApplicationDraft;
}

type Status = "submitted" | "review" | "approved" | "rejected";

function statusOf(a: ApplicationToken): Status {
  return Date.now() - Date.parse(a.createdAt) < REVIEW_AFTER_MS ? "submitted" : "review";
}

function view(a: ApplicationToken) {
  const insurer = INSURERS.find((i) => i.id === a.draft.insurerId) ?? INSURERS[0];
  const discount = a.draft.promoCode ? PROMO_CODES[a.draft.promoCode.toUpperCase()] ?? 0 : 0;
  return {
    id: a.id,
    createdAt: a.createdAt,
    status: statusOf(a),
    draft: a.draft,
    quote: quote(a.draft.amount, a.draft.term, insurer.rate, discount),
  };
}

function clientIdOf(req: Request): string {
  const id = req.header("x-client-id");
  return id && /^[\w-]{8,64}$/.test(id) ? id : "anonymous";
}

/** Verifies the application tokens a client holds; drops forged ones and other clients'. */
function ownApplications(req: Request, tokens: unknown): ApplicationToken[] {
  if (!Array.isArray(tokens)) return [];
  const client = clientIdOf(req);
  return tokens
    .slice(0, 20)
    .map((t) => verify<ApplicationToken>(t))
    .filter((a): a is ApplicationToken => a?.kind === "app" && a.client === client);
}

// ---- routes ------------------------------------------------------------------------

export const app = express();
app.use(express.json({ limit: "200kb" }));

app.get("/api/config", (_req, res) => {
  res.json({
    amountMin: AMOUNT_MIN,
    amountMax: AMOUNT_MAX,
    terms: TERMS,
    insurers: INSURERS,
    ownedProperties: OWNED_PROPERTIES,
    customer: CUSTOMER,
  });
});

app.post("/api/quote", (req, res) => {
  const { amount, term, insurerId, promoCode } = req.body ?? {};
  if (typeof amount !== "number" || amount < AMOUNT_MIN || amount > AMOUNT_MAX || !TERMS.includes(term)) {
    res.status(400).json({ error: "თანხა ან ვადა არასწორია" });
    return;
  }
  const insurer = INSURERS.find((i) => i.id === insurerId) ?? INSURERS[0];
  const discount = typeof promoCode === "string" ? PROMO_CODES[promoCode.toUpperCase()] ?? 0 : 0;
  res.json(quote(amount, term, insurer.rate, discount));
});

app.post("/api/promo", (req, res) => {
  const code = String(req.body?.code ?? "").trim().toUpperCase();
  if (!(code in PROMO_CODES)) {
    res.status(404).json({ error: "პრომოკოდი ვერ მოიძებნა" });
    return;
  }
  res.json({ code, discount: PROMO_CODES[code] });
});

app.post("/api/otp", (req, res) => {
  const errors = validateDraft(req.body?.draft ?? {});
  if (errors.length) {
    res.status(400).json({ error: errors[0], errors });
    return;
  }
  const code = String(randomInt(0, 10_000)).padStart(4, "0");
  const nonce = randomUUID();
  const token: OtpToken = {
    kind: "otp",
    exp: Date.now() + OTP_TTL_MS,
    client: clientIdOf(req),
    codeHash: hash(code + nonce),
    nonce,
  };
  // There is no SMS gateway in this demo: the code is returned so the app can show it as an SMS banner.
  res.json({ requestId: sign(token), phone: CUSTOMER.phone, demoCode: code, resendIn: 30 });
});

app.post("/api/applications", (req, res) => {
  const { requestId, code, draft, existing } = req.body ?? {};
  const otp = verify<OtpToken>(requestId);
  if (!otp || otp.kind !== "otp" || otp.client !== clientIdOf(req) || otp.exp < Date.now()) {
    res.status(410).json({ error: "კოდს ვადა გაუვიდა, მოითხოვე ახალი" });
    return;
  }
  if (hash(String(code) + otp.nonce) !== otp.codeHash) {
    res.status(401).json({ error: "კოდი არასწორია" });
    return;
  }
  const errors = validateDraft(draft ?? {});
  if (errors.length) {
    res.status(400).json({ error: errors[0], errors });
    return;
  }
  const active = ownApplications(req, existing).find((a) => {
    const s = statusOf(a);
    return s === "submitted" || s === "review";
  });
  if (active) {
    res.status(409).json({
      error: "დაფიქსირდა შეცდომა",
      message: "უკვე დაფიქსირებული გაქვს სესხზე განაცხადი, დამატებითი დეტალებისთვის დაგვიკავშირდი",
      applicationId: active.id,
    });
    return;
  }
  const application: ApplicationToken = {
    kind: "app",
    id: "ML-" + String(randomInt(100_000, 999_999)),
    client: clientIdOf(req),
    createdAt: new Date().toISOString(),
    draft,
  };
  res.status(201).json({ id: application.id, status: statusOf(application), token: sign(application) });
});

/** Returns the current state of the applications whose tokens the client holds. */
app.post("/api/applications/lookup", (req, res) => {
  res.json(ownApplications(req, req.body?.tokens).map(view));
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});
