// Loan rules shared by the server (validation) and the client (live preview).

export type Purpose = "purchase" | "construction" | "renovation" | "refinance";

export const PURPOSES: { id: Purpose; label: string; summary: string; icon: string }[] = [
  { id: "purchase", label: "უძრავი ქონების შეძენა", summary: "უძრავი ქონების შეძენა", icon: "/assets/purpose/purchase.svg" },
  { id: "construction", label: "მშენებლობა", summary: "მშენებლობა", icon: "/assets/purpose/construction.svg" },
  { id: "renovation", label: "რემონტი", summary: "რემონტი", icon: "/assets/purpose/renovation.svg" },
  { id: "refinance", label: "იპოთეკური სესხის რეფინანსირება", summary: "რეფინანსირება", icon: "/assets/purpose/refinance.svg" },
];

export const AMOUNT_MIN = 10_000;
export const AMOUNT_MAX = 500_000;
export const TERMS = [12, 24, 36, 48, 60, 84, 120, 180, 240];
export const DEFAULT_TERM = 60;
export const MAX_PHOTOS = 12;

export type PropertyType = "apartment" | "house" | "land";
export const PROPERTY_TYPES: { id: PropertyType; label: string }[] = [
  { id: "apartment", label: "ბინა" },
  { id: "house", label: "კერძო სახლი" },
  { id: "land", label: "მიწის ნაკვეთი" },
];

export const ALLOWED_LINK_DOMAINS = [
  "ss.ge",
  "myhome.ge",
  "livo.ge",
  "korter.ge",
  "housing.ge",
  "allhome.ge",
  "binebi.ge",
];

export interface Insurer {
  id: string;
  name: string;
  rate: number; // annual, percent of the outstanding balance
  logo: "aldagi" | "imedi" | "euronis";
  url: string;
}

export const INSURERS: Insurer[] = [
  { id: "aldagi", name: "ალდაგი", rate: 0.78, logo: "aldagi", url: "https://aldagi.ge" },
  { id: "imedi", name: "Imedi L", rate: 0.78, logo: "imedi", url: "https://imedil.ge" },
  { id: "euronis", name: "Euronis", rate: 0.78, logo: "euronis", url: "https://euronis.ge" },
];

/** Promo codes the demo server accepts, with the rate discount in percentage points. */
export const PROMO_CODES: Record<string, number> = {
  CREDO2026: 0.5,
  HOME: 0.25,
};

export const SERVICE_FEE = 0.01; // one-off, share of the loan amount

/** Annual nominal rate (percent) for a term, before promo discounts. */
export function baseRate(term: number): number {
  if (term <= 60) return 13.65;
  if (term <= 120) return 12.9;
  return 12.4;
}

export interface Quote {
  amount: number;
  term: number;
  annualRate: number; // percent
  effectiveRate: number; // percent
  monthlyPayment: number; // principal + interest + insurance
}

function annuity(principal: number, monthlyRate: number, months: number): number {
  if (monthlyRate === 0) return principal / months;
  return (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
}

/** Effective annual rate from the cash flows: fee taken up front, insurance added monthly. */
function effectiveRate(amount: number, payment: number, months: number): number {
  const received = amount * (1 - SERVICE_FEE);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const pv = payment * ((1 - Math.pow(1 + mid, -months)) / mid);
    if (pv > received) lo = mid;
    else hi = mid;
  }
  return (Math.pow(1 + (lo + hi) / 2, 12) - 1) * 100;
}

export function quote(amount: number, term: number, insuranceRate = 0.78, promoDiscount = 0): Quote {
  const annualRate = Math.max(0, baseRate(term) - promoDiscount);
  const base = annuity(amount, annualRate / 100 / 12, term);
  const insurance = (amount * insuranceRate) / 100 / 12;
  const monthlyPayment = base + insurance;
  return {
    amount,
    term,
    annualRate: round2(annualRate),
    effectiveRate: round2(effectiveRate(amount, monthlyPayment, term)),
    monthlyPayment: round2(monthlyPayment),
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Cadastral code: 01.14.16.012.081, optionally followed by a unit part such as .01.502 */
export const CADASTRAL_RE = /^\d{2}\.\d{2}\.\d{2}\.\d{3}\.\d{3}(\.\d{2}\.\d{3})?$/;

/** Formats free typing into the cadastral mask: digits only, dots inserted automatically. */
export function formatCadastral(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 18);
  const groups = [2, 2, 2, 3, 3, 2, 3];
  const parts: string[] = [];
  let i = 0;
  for (const g of groups) {
    if (i >= digits.length) break;
    parts.push(digits.slice(i, i + g));
    i += g;
  }
  return parts.join(".");
}

export function isValidLink(url: string): boolean {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_LINK_DOMAINS.some((d) => host === d || host.endsWith("." + d));
  } catch {
    return false;
  }
}

export interface PropertyInfo {
  cadastral: string;
  type?: PropertyType;
  photos: number;
  link?: string;
}

export interface ApplicationDraft {
  purpose: Purpose;
  amount: number;
  term: number;
  ownContribution?: number;
  properties: PropertyInfo[];
  insurerId: string;
  promoCode?: string;
  consents: boolean[];
}

export const CONSENTS = [
  "თანხმობა მონაცემების დამუშავებაზე",
  "თანხმობა შსს-ს მონაცემების დამუშავებაზე",
  "თანხმობა მოვალეთა რეესტრის მონაცემების დამუშავებაზე",
  "თანხმობა საგადასახადო დავალიანების მონაცემების დამუშავებაზე",
  "თანხმობა ფულადი გზავნილების გადამოწმებაზე კრედიტინფოდან",
  "წავიკითხე და ვეთანხმები წესებს და პირობებს",
];

/** Returns a list of problems; empty means the draft can be submitted. */
export function validateDraft(d: Partial<ApplicationDraft>): string[] {
  const errors: string[] = [];
  if (!PURPOSES.some((p) => p.id === d.purpose)) errors.push("მიზნობრიობა არ არის არჩეული");
  if (typeof d.amount !== "number" || d.amount < AMOUNT_MIN || d.amount > AMOUNT_MAX)
    errors.push(`თანხა უნდა იყოს ${AMOUNT_MIN.toLocaleString("en-US")}-დან ${AMOUNT_MAX.toLocaleString("en-US")} ₾-მდე`);
  if (!TERMS.includes(d.term as number)) errors.push("ვადა არასწორია");
  if (d.ownContribution != null && (d.ownContribution < 0 || !Number.isFinite(d.ownContribution)))
    errors.push("თანამონაწილეობის თანხა არასწორია");
  if (!d.properties?.length) errors.push("მიუთითე მინიმუმ ერთი საკადასტრო კოდი");
  for (const p of d.properties ?? []) {
    if (!CADASTRAL_RE.test(p.cadastral)) errors.push(`საკადასტრო კოდი არასწორია: ${p.cadastral}`);
    if (p.photos > MAX_PHOTOS) errors.push("მაქსიმუმ 12 ფოტო");
    if (p.link && !isValidLink(p.link)) errors.push("ბმული დაშვებული საიტიდან უნდა იყოს");
  }
  if (!INSURERS.some((i) => i.id === d.insurerId)) errors.push("დაზღვევა არ არის არჩეული");
  if (d.promoCode && !(d.promoCode.toUpperCase() in PROMO_CODES)) errors.push("პრომოკოდი არასწორია");
  if (!d.consents || d.consents.length !== CONSENTS.length || d.consents.some((c) => !c))
    errors.push("ყველა თანხმობა სავალდებულოა");
  return errors;
}
