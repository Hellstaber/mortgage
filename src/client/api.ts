import type { ApplicationDraft, Insurer, Quote } from "../shared/loan.ts";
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
  if (!res.ok) throw new ApiError(data.error ?? "დაფიქსირდა შეცდომა", res.status, data);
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

export const api = {
  config: () => (configPromise ??= call<Config>("GET", "/api/config")),
  quote: (amount: number, term: number, insurerId: string, promoCode?: string) =>
    call<Quote>("POST", "/api/quote", { amount, term, insurerId, promoCode }),
  promo: (code: string) => call<{ code: string; discount: number }>("POST", "/api/promo", { code }),
  requestOtp: (draft: ApplicationDraft) =>
    call<{ requestId: string; phone: string; demoCode: string; resendIn: number }>("POST", "/api/otp", { draft }),
  submit: (requestId: string, code: string, draft: ApplicationDraft) =>
    call<{ id: string; status: string }>("POST", "/api/applications", { requestId, code, draft }),
  applications: () => call<ApplicationView[]>("GET", "/api/applications"),
  application: (id: string) => call<ApplicationView>("GET", `/api/applications/${encodeURIComponent(id)}`),
  cancel: (id: string) => call<void>("DELETE", `/api/applications/${encodeURIComponent(id)}`),
};
