// Mortgage flow, steps 1–3: intro, purpose, amount & term.
import { AMOUNT_MAX, AMOUNT_MIN, INSURERS, PURPOSES, TERMS, type Quote } from "../../shared/loan.ts";
import { api } from "../api.ts";
import { onLeave, type Ctx, type Screen } from "../router.ts";
import { save, state } from "../state.ts";
import { $, $$, el, esc, groupDigits, money, navBar, parseAmount, pct, primaryButton, setEnabled, setLoading } from "../ui.ts";

export const TITLE = "იპოთეკური სესხი";
export const TOTAL_STEPS = 8;

/** Common layout of a flow step. */
export function flowScreen(opts: { step: number; body: string; footer?: string; className?: string }): HTMLElement {
  const screen = el(`
    <div class="flow ${opts.className ?? ""}">
      ${navBar({ title: TITLE, step: opts.step, total: TOTAL_STEPS })}
      <main class="content">${opts.body}</main>
      ${opts.footer ? `<footer class="footer">${opts.footer}</footer>` : ""}
    </div>`);
  return screen;
}

export function bindBack(screen: HTMLElement, ctx: Ctx, fallback: string): void {
  screen.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest('[data-action="back"]')) ctx.back(fallback);
  });
}

// ---- 1. intro ------------------------------------------------------------------

export const introScreen: Screen = (ctx) => {
  const screen = flowScreen({
    step: 1,
    className: "flow--intro",
    body: `
      <h2 class="title">იპოთეკური სესხი</h2>
      <div class="intro-art" aria-hidden="true">
        <img src="/assets/intro/background-complete.svg" style="left:0;top:0;width:238.67px;height:165.38px" alt="">
        <img src="/assets/intro/background-simple.svg" style="left:27.3px;top:12.54px;width:180.2px;height:126.86px" alt="">
        <img src="/assets/intro/shadow.svg" style="left:26.78px;top:165.19px;width:185.1px;height:10.81px" alt="">
        <img src="/assets/intro/building.svg" style="left:28.44px;top:49.31px;width:61.47px;height:121.17px" alt="">
        <img src="/assets/intro/clipboard.svg" style="left:74.86px;top:72.73px;width:74.77px;height:97.79px" alt="">
        <img src="/assets/intro/character.svg" style="left:153.61px;top:35.12px;width:38.05px;height:135.56px" alt="">
      </div>
      <p class="body1">კრედო ბანკი გთავაზობს უძრავი ქონების ყიდვის, გარემონტების ან აშენების შესაძლებლობას, შენს ინდივიდუალურ საჭიროებებსა და შემოსავლებზე მორგებული პირობებით</p>`,
    footer: primaryButton("გაგრძელება", 'data-next data-autofocus'),
  });
  bindBack(screen, ctx, "/loans");
  $(screen, "[data-next]").addEventListener("click", () => ctx.go("/mortgage/purpose"));
  return screen;
};

// ---- 2. purpose ----------------------------------------------------------------

export const purposeScreen: Screen = (ctx) => {
  const screen = flowScreen({
    step: 2,
    body: `
      <h2 class="title">რისთვის გსურს თანხა?</h2>
      <ul class="list" role="list">
        ${PURPOSES.map(
          (p) => `<li><button class="list-row ${state.purpose === p.id ? "is-selected" : ""}" data-purpose="${p.id}">
              <span class="list-slot"><img src="${p.icon}" width="20" height="20" alt=""></span>
              <span class="list-row__label">${esc(p.label)}</span>
              <img class="list-row__chev" src="/assets/icons/chevron-right.svg" width="24" height="24" alt="">
            </button></li>`,
        ).join("")}
      </ul>`,
  });
  bindBack(screen, ctx, "/mortgage/intro");
  screen.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-purpose]");
    if (!btn) return;
    const purpose = btn.dataset.purpose as typeof state.purpose;
    if (state.purpose !== purpose) {
      // Owned properties are only offered for non-purchase purposes, and links only for purchase.
      if (purpose === "purchase") state.properties = state.properties.filter((p) => !p.ownedId);
      else state.properties.forEach((p) => (p.link = undefined));
    }
    state.purpose = purpose;
    save();
    ctx.go("/mortgage/amount");
  });
  return screen;
};

// ---- 3. amount & term ------------------------------------------------------------

export const amountScreen: Screen = (ctx) => {
  const insurer = INSURERS.find((i) => i.id === state.insurerId) ?? INSURERS[0];
  const screen = flowScreen({
    step: 3,
    className: "flow--amount",
    body: `
      <div class="amount">
        <label class="amount__label" for="amount">თანხა</label>
        <div class="amount__field">
          <input id="amount" class="amount__input" inputmode="decimal" autocomplete="off" placeholder="0.00"
            value="${state.amount ? groupDigits(String(state.amount)) : ""}" aria-describedby="amount-hint" data-autofocus>
          <span class="amount__currency">₾</span>
        </div>
        <p id="amount-hint" class="amount__hint">${groupDigits(String(AMOUNT_MIN))} ₾-დან ${groupDigits(String(AMOUNT_MAX))} ₾-მდე</p>
      </div>
      <p class="chips__label" id="term-label">აირჩიე ვადა</p>
      <div class="chips" role="radiogroup" aria-labelledby="term-label">
        ${TERMS.map(
          (t) => `<button class="chip ${t === state.term ? "is-active" : ""}" role="radio" aria-checked="${t === state.term}" data-term="${t}">${t} თვე</button>`,
        ).join("")}
      </div>
      <section class="quote" aria-live="polite" hidden>
        ${quoteRow("monthly", "ყოველთვიური შესატანი")}
        ${quoteRow("rate", "წლიური საპროცენტო განაკვეთი")}
        ${quoteRow("effective", "ეფექტური საპროცენტო განაკვეთი")}
      </section>`,
    footer: primaryButton("გაგრძელება", "data-next"),
  });
  bindBack(screen, ctx, "/mortgage/purpose");

  const input = $<HTMLInputElement>(screen, "#amount");
  const hint = $(screen, "#amount-hint");
  const quoteBox = $(screen, ".quote");
  const next = $<HTMLButtonElement>(screen, "[data-next]");
  const chips = $(screen, ".chips");
  let latest: Quote | undefined;
  let seq = 0;
  let timer: number | undefined;

  const valid = (n: number) => n >= AMOUNT_MIN && n <= AMOUNT_MAX;

  function fitFont(): void {
    const len = input.value.length;
    input.style.fontSize = len > 9 ? "36px" : len > 7 ? "42px" : "48px";
    input.style.width = `${Math.max(4, len || 4) * 0.62}em`;
  }

  async function refresh(): Promise<void> {
    const amount = parseAmount(input.value);
    const ok = valid(amount);
    hint.classList.toggle("is-error", !ok && input.value !== "");
    latest = undefined;
    setEnabled(next, false);
    if (!ok) {
      quoteBox.hidden = true;
      return;
    }
    state.amount = amount;
    save();
    quoteBox.hidden = false;
    quoteBox.classList.add("is-loading");
    const my = ++seq;
    try {
      const q = await api.quote(amount, state.term, insurer.id, state.promoCode);
      if (my !== seq) return;
      latest = q;
      $(quoteBox, '[data-q="monthly"]').textContent = money(q.monthlyPayment);
      $(quoteBox, '[data-q="rate"]').textContent = `${pct(q.annualRate)}-დან`;
      $(quoteBox, '[data-q="effective"]').textContent = `${pct(q.effectiveRate)}-დან`;
      setEnabled(next, true);
    } catch (err) {
      if (my === seq) $(quoteBox, '[data-q="monthly"]').textContent = (err as Error).message;
    } finally {
      if (my === seq) quoteBox.classList.remove("is-loading");
    }
  }

  input.addEventListener("input", () => {
    const caretFromEnd = input.value.length - (input.selectionStart ?? input.value.length);
    input.value = groupDigits(input.value);
    const pos = Math.max(0, input.value.length - caretFromEnd);
    input.setSelectionRange(pos, pos);
    fitFont();
    clearTimeout(timer);
    timer = window.setTimeout(refresh, 350);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !next.disabled) next.click();
  });
  // The whole amount block focuses the input, like tapping it in the app.
  $(screen, ".amount").addEventListener("click", () => input.focus());

  chips.addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>("[data-term]");
    if (!chip) return;
    state.term = Number(chip.dataset.term);
    save();
    $$(chips, ".chip").forEach((c) => {
      const on = c === chip;
      c.classList.toggle("is-active", on);
      c.setAttribute("aria-checked", String(on));
    });
    chip.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    void refresh();
  });

  next.addEventListener("click", () => {
    if (!latest) return;
    setLoading(next, true);
    setTimeout(() => {
      setLoading(next, false);
      ctx.go("/mortgage/property");
    }, 200);
  });

  fitFont();
  setEnabled(next, false);
  if (state.amount) void refresh();
  requestAnimationFrame(() => $(chips, ".is-active").scrollIntoView({ inline: "center", block: "nearest" }));
  onLeave(screen, () => clearTimeout(timer));
  return screen;
};

function quoteRow(key: string, label: string): string {
  return `<div class="quote__row">
    <img src="/assets/icons/sparkle-green.svg" width="20" height="20" alt="" class="quote__icon">
    <div><p class="quote__label">${label}</p><p class="quote__value" data-q="${key}">—</p></div>
  </div>`;
}

