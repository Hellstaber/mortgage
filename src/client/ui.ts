// Small DOM helpers and the shared building blocks of the design system.

export function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild as T;
}

export function $<T extends Element = HTMLElement>(root: ParentNode, sel: string): T {
  const found = root.querySelector<T>(sel);
  if (!found) throw new Error(`Missing element ${sel}`);
  return found;
}

export function $$<T extends Element = HTMLElement>(root: ParentNode, sel: string): T[] {
  return [...root.querySelectorAll<T>(sel)];
}

const moneyFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (n: number) => `${moneyFmt.format(n)} ₾`;
export const pct = (n: number) => `${n.toFixed(2)}%`;

export function parseAmount(raw: string): number {
  const n = Number(raw.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Groups thousands while typing: "150000" → "150,000". Keeps up to 2 decimals. */
export function groupDigits(raw: string): string {
  const clean = raw.replace(/[^\d.]/g, "");
  const [int = "", ...rest] = clean.split(".");
  const dec = rest.join("").slice(0, 2);
  const intPart = int.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return clean.includes(".") ? `${intPart || "0"}.${dec}` : intPart;
}

// ---- icons (inline, so they take the text colour) ----------------------------

export const icon = {
  check: `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2.5 7.2 5.6 10.2 11.5 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  plus: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  chevronRight: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m8 5 5 5-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  chevronDown: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  close: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  backspace: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7 6-7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m12 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  lari: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 17h10M7.5 16.5A6 6 0 1 1 15.5 9M8.5 3.5v6M11.5 3.5v6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  trash: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  card: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M2.5 8h15" stroke="currentColor" stroke-width="1.5"/></svg>`,
  loan: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="2.2" stroke="currentColor" stroke-width="1.5"/></svg>`,
  deposit: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="5" width="14" height="10" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M10 7.5v5M7.5 10h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  shield: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.5 4 5v4.5c0 3.7 2.6 6.9 6 8 3.4-1.1 6-4.3 6-8V5l-6-2.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 7.5v5M7.5 10h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  limit: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="4" y="2.5" width="12" height="15" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M7 7h6M7 10.5h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  wallet: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 6.5A2 2 0 0 1 5 4.5h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7Z" stroke="currentColor" stroke-width="1.5"/><path d="M13 10h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  car: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 12.5 5.5 7.5A2 2 0 0 1 7.4 6h5.2a2 2 0 0 1 1.9 1.5L16 12.5M3 12.5h14v3H3v-3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  chart: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="3" width="14" height="14" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M7 13V10M10 13V7M13 13V9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  house: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 9 10 3.5 16.5 9v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V9Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 17v-4.5h4V17" stroke="currentColor" stroke-width="1.5"/></svg>`,
  rocket: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M11.5 3c2.5 0 5.5 0 5.5 0s0 3-0 5.5L11 14.5 5.5 9 11.5 3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.5 9 3 9.5 5 7.5M11 14.5 10.5 17l2-2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  cap: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m2.5 8 7.5-3.5L17.5 8 10 11.5 2.5 8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.5 9.5V13c1.3 1.3 2.8 2 4.5 2s3.2-.7 4.5-2V9.5" stroke="currentColor" stroke-width="1.5"/></svg>`,
  layers: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><path d="m11 3 8 4.5-8 4.5-8-4.5L11 3Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m3 11.5 8 4.5 8-4.5M3 15l8 4.5 8-4.5" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  transfer: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><path d="M4 7.5h13l-3.5-3.5M18 14.5H5l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  services: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><rect x="4" y="3.5" width="14" height="15" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 8h7M7.5 11h7M7.5 14h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  grid: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><g fill="currentColor"><circle cx="5" cy="5" r="1.7"/><circle cx="11" cy="5" r="1.7"/><circle cx="17" cy="5" r="1.7"/><circle cx="5" cy="11" r="1.7"/><circle cx="11" cy="11" r="1.7"/><circle cx="17" cy="11" r="1.7"/><circle cx="5" cy="17" r="1.7"/><circle cx="11" cy="17" r="1.7"/><circle cx="17" cy="17" r="1.7"/></g></svg>`,
  homeTab: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><path d="M3.5 9.5 11 3.5l7.5 6V18a1 1 0 0 1-1 1h-4v-5h-5v5h-4a1 1 0 0 1-1-1V9.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
};

// ---- building blocks ----------------------------------------------------------

export function navBar(opts: { title: string; step?: number; total?: number; back?: boolean; close?: boolean }): string {
  const { title, step, total, back = true, close = false } = opts;
  const progress = step && total ? (step / total) * 100 : 0;
  return `
  <header class="navbar">
    <div class="navbar__row">
      <div class="navbar__slot">
        ${back ? `<button class="icon-btn" data-action="back" aria-label="უკან"><img src="/assets/icons/back.svg" width="20" height="20" alt=""></button>` : ""}
      </div>
      <div class="navbar__title">
        <h1>${esc(title)}</h1>
        ${step && total ? `<p class="navbar__step"><span class="pos">${step}</span> <span>/ ${total}</span></p>` : ""}
      </div>
      <div class="navbar__slot navbar__slot--right">
        ${close ? `<button class="circle-btn" data-action="close" aria-label="დახურვა">${icon.close}</button>` : ""}
      </div>
    </div>
    ${step && total ? `<div class="progress"><div class="progress__bar" style="width:${progress}%"></div></div>` : ""}
  </header>`;
}

export function primaryButton(label: string, attrs = ""): string {
  return `<button class="btn btn--primary" ${attrs}><span class="btn__label">${esc(label)}</span><span class="spinner" aria-hidden="true"></span></button>`;
}

export function secondaryButton(label: string, attrs = ""): string {
  return `<button class="btn btn--secondary" ${attrs}><span class="btn__label">${esc(label)}</span></button>`;
}

export function setLoading(btn: HTMLButtonElement, loading: boolean): void {
  btn.classList.toggle("is-loading", loading);
  btn.disabled = loading || btn.dataset.disabled === "true";
  btn.setAttribute("aria-busy", String(loading));
}

export function setEnabled(btn: HTMLButtonElement, enabled: boolean): void {
  btn.dataset.disabled = String(!enabled);
  if (!btn.classList.contains("is-loading")) btn.disabled = !enabled;
}

export function inlineInfo(text: string): string {
  return `<div class="inline-info" role="note"><img src="/assets/icons/info.svg" width="20" height="20" alt=""><p>${esc(text)}</p></div>`;
}

export function insurerLogo(logo: string, size: "lg" | "sm" = "lg"): string {
  return `<span class="ins-logo ins-logo--${logo} ins-logo--${size}" aria-hidden="true"><img src="/assets/insurance/${logo}.png" alt=""></span>`;
}

// ---- overlays -------------------------------------------------------------------

let phoneRoot: HTMLElement;
export function setPhoneRoot(root: HTMLElement): void {
  phoneRoot = root;
}

export interface Sheet {
  el: HTMLElement;
  body: HTMLElement;
  close: () => void;
}

/** Opens a bottom sheet inside the phone frame. */
export function openSheet(opts: { title: string; body: string; onClose?: () => void; className?: string }): Sheet {
  const wrap = el(`
    <div class="sheet-layer ${opts.className ?? ""}" role="dialog" aria-modal="true" aria-label="${esc(opts.title)}">
      <div class="sheet-backdrop" data-sheet-close></div>
      <section class="sheet">
        <header class="sheet__head">
          <h2>${esc(opts.title)}</h2>
          <button class="circle-btn" data-sheet-close aria-label="დახურვა">${icon.close}</button>
        </header>
        <div class="sheet__body">${opts.body}</div>
      </section>
    </div>`);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    wrap.classList.add("is-leaving");
    document.removeEventListener("keydown", onKey);
    setTimeout(() => wrap.remove(), 220);
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
  };
  wrap.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("[data-sheet-close]")) close();
  });
  document.addEventListener("keydown", onKey);
  phoneRoot.appendChild(wrap);
  void wrap.offsetWidth;
  wrap.classList.add("is-open");
  return { el: wrap, body: $(wrap, ".sheet__body"), close };
}

export function toast(message: string, kind: "info" | "error" = "info"): void {
  const t = el(`<div class="toast toast--${kind}" role="status">${esc(message)}</div>`);
  phoneRoot.appendChild(t);
  void t.offsetWidth;
  t.classList.add("is-visible");
  setTimeout(() => {
    t.classList.remove("is-visible");
    setTimeout(() => t.remove(), 300);
  }, 2600);
}

/** iOS-style notification banner, used to show the demo SMS code. */
export function smsBanner(text: string): void {
  const b = el(`
    <div class="sms-banner" role="status">
      <div class="sms-banner__icon" aria-hidden="true">SMS</div>
      <div><p class="sms-banner__from">Credo Bank</p><p class="sms-banner__text">${esc(text)}</p></div>
    </div>`);
  phoneRoot.appendChild(b);
  void b.offsetWidth;
  b.classList.add("is-visible");
  setTimeout(() => {
    b.classList.remove("is-visible");
    setTimeout(() => b.remove(), 400);
  }, 6000);
}
