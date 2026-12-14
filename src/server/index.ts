import express, { type Request, type Response } from "express";
import { randomInt, randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AMOUNT_MAX,
  AMOUNT_MIN,
  INSURERS,
  PROMO_CODES,
  TERMS,
  quote,
  validateDraft,
  type ApplicationDraft,
} from "../shared/loan.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === "production";

if (!isProd) {
  // Rebuild the browser bundle whenever client code changes.
  const { spawn } = await import("node:child_process");
  spawn(process.execPath, [path.join(root, "scripts/build-client.mjs"), "--watch"], {
    cwd: root,
    stdio: "inherit",
  });
}

// ---- demo data (in memory) -------------------------------------------------

/** Properties the signed-in demo customer already owns (shown for non-purchase purposes). */
const OWNED_PROPERTIES = [
  { id: "p1", address: "თბილისი, ვაჟა-ფშაველას გამზ. 45, ბ. 12", cadastral: "01.14.16.012.081" },
  { id: "p2", address: "თბილისი, ჭავჭავაძის გამზ. 12, ბ. 3", cadastral: "01.10.13.004.022.01.503" },
  { id: "p3", address: "მცხეთა, აღმაშენებლის ქ. 8", cadastral: "72.16.01.103.017" },
];

const CUSTOMER = { phone: "571 *** 385" };

interface OtpRequest {
  code: string;
  expires: number;
  attempts: number;
  clientId: string;
}

interface Application {
  id: string;
  clientId: string;
  createdAt: string;
  status: "submitted" | "review" | "approved" | "rejected";
  draft: ApplicationDraft;
}

const otps = new Map<string, OtpRequest>();
const applications = new Map<string, Application>();

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function clientIdOf(req: Request): string {
  const id = req.header("x-client-id");
  return id && /^[\w-]{8,64}$/.test(id) ? id : "anonymous";
}

// ---- app --------------------------------------------------------------------

const app = express();
app.use(express.json({ limit: "100kb" }));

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

app.post("/api/quote", async (req, res) => {
  const { amount, term, insurerId, promoCode } = req.body ?? {};
  if (typeof amount !== "number" || amount < AMOUNT_MIN || amount > AMOUNT_MAX || !TERMS.includes(term)) {
    res.status(400).json({ error: "თანხა ან ვადა არასწორია" });
    return;
  }
  const insurer = INSURERS.find((i) => i.id === insurerId) ?? INSURERS[0];
  const discount = typeof promoCode === "string" ? PROMO_CODES[promoCode.toUpperCase()] ?? 0 : 0;
  await delay(350);
  res.json(quote(amount, term, insurer.rate, discount));
});

app.post("/api/promo", async (req, res) => {
  const code = String(req.body?.code ?? "").trim().toUpperCase();
  await delay(300);
  if (!(code in PROMO_CODES)) {
    res.status(404).json({ error: "პრომოკოდი ვერ მოიძებნა" });
    return;
  }
  res.json({ code, discount: PROMO_CODES[code] });
});

app.post("/api/otp", async (req, res) => {
  const errors = validateDraft(req.body?.draft ?? {});
  if (errors.length) {
    res.status(400).json({ error: errors[0], errors });
    return;
  }
  const requestId = randomUUID();
  const code = String(randomInt(0, 10_000)).padStart(4, "0");
  otps.set(requestId, { code, expires: Date.now() + 3 * 60_000, attempts: 0, clientId: clientIdOf(req) });
  await delay(400);
  // There is no SMS gateway in this demo: the code is returned so the app can show it as an SMS banner.
  res.json({ requestId, phone: CUSTOMER.phone, demoCode: code, resendIn: 30 });
});

app.post("/api/applications", async (req: Request, res: Response) => {
  const { requestId, code, draft } = req.body ?? {};
  const otp = otps.get(requestId);
  await delay(600);
  if (!otp || otp.expires < Date.now()) {
    res.status(410).json({ error: "კოდს ვადა გაუვიდა, მოითხოვე ახალი" });
    return;
  }
  if (otp.code !== String(code)) {
    otp.attempts += 1;
    if (otp.attempts >= 3) otps.delete(requestId);
    res.status(401).json({ error: "კოდი არასწორია", attemptsLeft: Math.max(0, 3 - otp.attempts) });
    return;
  }
  otps.delete(requestId);

  const errors = validateDraft(draft ?? {});
  if (errors.length) {
    res.status(400).json({ error: errors[0], errors });
    return;
  }

  const clientId = clientIdOf(req);
  const active = [...applications.values()].find(
    (a) => a.clientId === clientId && (a.status === "submitted" || a.status === "review"),
  );
  if (active) {
    res.status(409).json({
      error: "დაფიქსირდა შეცდომა",
      message: "უკვე დაფიქსირებული გაქვს სესხზე განაცხადი, დამატებითი დეტალებისთვის დაგვიკავშირდი",
      applicationId: active.id,
    });
    return;
  }

  const application: Application = {
    id: "ML-" + String(randomInt(100_000, 999_999)),
    clientId,
    createdAt: new Date().toISOString(),
    status: "submitted",
    draft,
  };
  applications.set(application.id, application);
  // Demo: the bank picks the application up for review a little later.
  setTimeout(() => {
    if (application.status === "submitted") application.status = "review";
  }, 20_000);
  res.status(201).json({ id: application.id, status: application.status });
});

app.get("/api/applications", (req, res) => {
  const clientId = clientIdOf(req);
  res.json([...applications.values()].filter((a) => a.clientId === clientId).map(publicApplication));
});

app.get("/api/applications/:id", (req, res) => {
  const a = applications.get(req.params.id);
  if (!a || a.clientId !== clientIdOf(req)) {
    res.status(404).json({ error: "განაცხადი ვერ მოიძებნა" });
    return;
  }
  res.json(publicApplication(a));
});

app.delete("/api/applications/:id", (req, res) => {
  const a = applications.get(req.params.id);
  if (!a || a.clientId !== clientIdOf(req)) {
    res.status(404).json({ error: "განაცხადი ვერ მოიძებნა" });
    return;
  }
  applications.delete(a.id);
  res.status(204).end();
});

function publicApplication(a: Application) {
  const insurer = INSURERS.find((i) => i.id === a.draft.insurerId) ?? INSURERS[0];
  const discount = a.draft.promoCode ? PROMO_CODES[a.draft.promoCode.toUpperCase()] ?? 0 : 0;
  return {
    id: a.id,
    createdAt: a.createdAt,
    status: a.status,
    draft: a.draft,
    quote: quote(a.draft.amount, a.draft.term, insurer.rate, discount),
  };
}

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use(express.static(path.join(root, "public"), { index: "index.html" }));
// Single page app: every other path serves the app shell.
app.get(/^\/(?!api\/).*/, (_req, res) => {
  res.sendFile(path.join(root, "public/index.html"));
});

app.listen(PORT, () => {
  console.log(`იპოთეკის აპი: http://localhost:${PORT}`);
});
