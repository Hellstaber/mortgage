import { INSURERS, PROMO_CODES, quote, type ApplicationDraft, type Insurer, type Quote } from "../shared/loan.ts";
import { clientId } from "./state.ts";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: Record<string, unknown>,
  ) {
    super(message);
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json", "x-client-id": clientId() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `სერვერთან კავშირი ვერ მოხერხდა (${res.status})`, res.status, data);
  return data as T;
}

export interface OwnedProperty {
  id: string;
  address: string;
  cadastral: string;
}

export interface Config {
  amountMin: number;
  amountMax: number;
  terms: number[];
  insurers: Insurer[];
  ownedProperties: OwnedProperty[];
  customer: { phone: string };
}

export interface ApplicationView {
  id: string;
  createdAt: string;
  status: "submitted" | "review" | "approved" | "rejected";
  draft: ApplicationDraft;
  quote: Quote;
}

let configPromise: Promise<Config> | undefined;

/**
 * Loan quote from the server. The formula is shared with the client, so if the server
 * can't be reached or answers badly, the same numbers are computed here instead of
 * leaving the user stuck on an error.
 */
async function quoteWithFallback(amount: number, term: number, insurerId: string, promoCode?: string): Promise<Quote> {
  try {
    return await call<Quote>("POST", "/api/quote", { amount, term, insurerId, promoCode });
  } catch (err) {
    console.warn("Quote request failed, computing locally", err);
    const insurer = INSURERS.find((i) => i.id === insurerId) ?? INSURERS[0];
    const discount = promoCode ? PROMO_CODES[promoCode.toUpperCase()] ?? 0 : 0;
    return quote(amount, term, insurer.rate, discount);
  }
}

export const api = {
  config: () => (configPromise ??= call<Config>("GET", "/api/config")),
  quote: quoteWithFallback,
  promo: (code: string) => call<{ code: string; discount: number }>("POST", "/api/promo", { code }),
  requestOtp: (draft: ApplicationDraft) =>
    call<{ requestId: string; phone: string; demoCode: string; resendIn: number }>("POST", "/api/otp", { draft }),
  submit: (requestId: string, code: string, draft: ApplicationDraft) =>
    call<{ id: string; status: string }>("POST", "/api/applications", { requestId, code, draft }),
  applications: () => call<ApplicationView[]>("GET", "/api/applications"),
  application: (id: string) => call<ApplicationView>("GET", `/api/applications/${encodeURIComponent(id)}`),
  cancel: (id: string) => call<void>("DELETE", `/api/applications/${encodeURIComponent(id)}`),
};
