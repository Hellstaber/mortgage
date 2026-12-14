// Mortgage flow, steps 6–8 (insurance, summary, terms) plus OTP, result and status screens.
import { CONSENTS, INSURERS, PROPERTY_TYPES, PURPOSES } from "../../shared/loan.js";
import { ApiError, api, type ApplicationView } from "../api.js";
import { onLeave, type Screen } from "../router.js";
import { resetFlow, save, state, toDraft } from "../state.js";
import {
  $,
  $$,
  el,
  esc,
  icon,
  inlineInfo,
  insurerLogo,
  money,
  navBar,
  openSheet,
  pct,
  primaryButton,
  secondaryButton,
  setEnabled,
  setLoading,
  smsBanner,
  toast,
} from "../ui.js";
import { bindBack, flowScreen } from "./flow-basics.js";
import { STATUS_LABEL } from "./home.js";

// ---- 6. insurance ----------------------------------------------------------------------

export const insuranceScreen: Screen = (ctx) => {
  const screen = flowScreen({
    step: 6,
    body: `
      <h2 class="title" id="ins-title">აირჩიე სიცოცხლის დაზღვევა</h2>
      <div class="insurers" role="radiogroup" aria-labelledby="ins-title">
        ${INSURERS.map(
          (i) => `
          <label class="insurer ${state.insurerId === i.id ? "is-selected" : ""}">
            ${insurerLogo(i.logo)}
            <span class="insurer__main">
              <span class="insurer__name">${esc(i.name)}</span>
              <span class="insurer__rate">სადაზღვეო პროცენტი ${i.rate}%</span>
              <a class="insurer__more" href="${i.url}" target="_blank" rel="noopener noreferrer">მეტის ნახვა<img src="/assets/icons/open-in-new.svg" width="20" height="20" alt=""></a>
            </span>
            <input type="radio" class="radio" name="insurer" value="${i.id}" ${state.insurerId === i.id ? "checked" : ""}>
          </label>`,
        ).join("")}
      </div>`,
    footer: primaryButton("გაგრძელება", "data-next"),
  });
  bindBack(screen, ctx, "/mortgage/details");
  screen.addEventListener("change", (e) => {
    const r = e.target as HTMLInputElement;
    if (r.name !== "insurer") return;
    state.insurerId = r.value;
    save();
    $$(screen, ".insurer").forEach((l) => l.classList.toggle("is-selected", l.contains(r)));
  });
  $(screen, "[data-next]").addEventListener("click", () => ctx.go("/mortgage/summary"));
  return screen;
};

// ---- 7. summary -------------------------------------------------------------------------

export const summaryScreen: Screen = async (ctx) => {
  const insurer = INSURERS.find((i) => i.id === state.insurerId) ?? INSURERS[0];
  const purpose = PURPOSES.find((p) => p.id === state.purpose)!;
  const screen = flowScreen({
    step: 7,
    className: "flow--summary",
    body: `
      <p class="overline">სესხის პირობები</p>
      <dl class="summary" data-summary>
        ${row("სესხის თანხა", money(state.amount ?? 0))}
        ${row("ყოველთვიური შესატანი", "…", "monthly")}
        ${row("წლიური საპროცენტო განაკვეთი", "…", "rate")}
        ${row("ეფექტური საპროცენტო განაკვეთი", "…", "effective")}
        ${row("სესხის ვადა", `${state.term} თვე`)}
        ${row("მიზნობრიობა", purpose.summary)}
        ${state.ownContribution ? row("თანამონაწილეობის თანხა", money(state.ownContribution)) : ""}
        ${row(
          state.properties.length > 1 ? "საკადასტრო კოდები" : "საკადასტრო კოდი",
          state.properties
            .map((p) => {
              const t = PROPERTY_TYPES.find((x) => x.id === p.type);
              return `${esc(p.cadastral)}${t ? ` · ${t.label}` : ""}${p.photos.length ? ` · ${p.photos.length} ფოტო` : ""}`;
            })
            .join("<br>"),
          undefined,
          true,
        )}
        <div class="summary__item summary__item--logo">
          <div><dt>სიცოცხლის დაზღვევა</dt><dd>${esc(insurer.name)}</dd></div>
          ${insurerLogo(insurer.logo, "sm")}
        </div>
      </dl>
      <div class="promo" data-promo></div>
      ${inlineInfo("სესხის ზუსტი პირობები განისაზღვრება შემოსავლებისა და ჯამური ვალდებულებების ანალიზის შემდგომ")}`,
    footer: `<div class="footer__stack">${secondaryButton("რედაქტირება", "data-edit")}${primaryButton("გაგრძელება", "data-next")}</div>`,
  });
  bindBack(screen, ctx, "/mortgage/insurance");
  const next = $<HTMLButtonElement>(screen, "[data-next]");

  async function loadQuote(): Promise<void> {
    setEnabled(next, false);
    try {
      const q = await api.quote(state.amount!, state.term, insurer.id, state.promoCode);
      $(screen, '[data-s="monthly"]').textContent = `${money(q.monthlyPayment)}-დან`;
      $(screen, '[data-s="rate"]').textContent = `${pct(q.annualRate)}-დან`;
      $(screen, '[data-s="effective"]').textContent = `${pct(q.effectiveRate)}-დან`;
      setEnabled(next, true);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  function renderPromo(): void {
    $(screen, "[data-promo]").innerHTML = state.promoCode
      ? `<span class="badge-chip is-applied"><img src="/assets/icons/sparkle.svg" width="20" height="20" alt="">პრომოკოდი: ${esc(state.promoCode)} (−${state.promoDiscount}%)
          <button class="badge-chip__x" data-promo-remove aria-label="პრომოკოდის მოხსნა">${icon.close}</button></span>`
      : `<button class="badge-chip" data-promo-open><img src="/assets/icons/sparkle.svg" width="20" height="20" alt="">პრომოკოდი</button>`;
  }

  screen.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-promo-open]")) openPromo();
    if (t.closest("[data-promo-remove]")) {
      state.promoCode = undefined;
      state.promoDiscount = 0;
      save();
      renderPromo();
      void loadQuote();
    }
  });

  function openPromo(): void {
    const sheet = openSheet({
      title: "პრომოკოდი",
      body: `
        <div class="field">
          <input class="field__input" autocomplete="off" autocapitalize="characters" placeholder=" " data-code aria-describedby="promo-err">
          <span class="field__label">შეიყვანე პრომოკოდი</span>
        </div>
        <p class="field__error" id="promo-err" hidden></p>
        <p class="caption">სატესტო კოდები: CREDO2026, HOME</p>
        ${primaryButton("გააქტიურება", "data-apply")}`,
    });
    const input = $<HTMLInputElement>(sheet.body, "[data-code]");
    const err = $(sheet.body, "#promo-err");
    const apply = $<HTMLButtonElement>(sheet.body, "[data-apply]");
    setEnabled(apply, false);
    input.addEventListener("input", () => {
      input.value = input.value.toUpperCase();
      err.hidden = true;
      input.closest(".field")!.classList.remove("is-invalid");
      setEnabled(apply, input.value.trim().length > 0);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !apply.disabled) apply.click();
    });
    apply.addEventListener("click", async () => {
      setLoading(apply, true);
      try {
        const r = await api.promo(input.value.trim());
        state.promoCode = r.code;
        state.promoDiscount = r.discount;
        save();
        renderPromo();
        void loadQuote();
        sheet.close();
        toast("პრომოკოდი გააქტიურდა");
      } catch (e2) {
        err.textContent = (e2 as Error).message;
        err.hidden = false;
        input.closest(".field")!.classList.add("is-invalid");
      } finally {
        setLoading(apply, false);
      }
    });
    setTimeout(() => input.focus(), 250);
  }

  $(screen, "[data-edit]").addEventListener("click", () => ctx.go("/mortgage/amount"));
  next.addEventListener("click", () => ctx.go("/mortgage/terms"));
  renderPromo();
  void loadQuote();
  return screen;
};

function row(label: string, value: string, key?: string, rawHtml = false): string {
  return `<div class="summary__item"><dt>${esc(label)}</dt><dd ${key ? `data-s="${key}"` : ""}>${rawHtml ? value : esc(value)}</dd></div>`;
}

// ---- 8. terms + OTP -------------------------------------------------------------------------

export const termsScreen: Screen = (ctx) => {
  const screen = flowScreen({
    step: 8,
    className: "flow--terms",
    body: `
      <p class="overline">წესები და პირობები</p>
      <article class="terms-text" tabindex="0" aria-label="წესები და პირობები">
        <h3>თანხმობა მონაცემების დამუშავებაზე</h3>
        <p>ვადასტურებ, რომ სს „კრედო ბანკს“ ვაძლევ თანხმობას, საქართველოს კანონმდებლობით დადგენილი წესით და პირობებით, დაამუშაოს ჩემი პერსონალური მონაცემები სესხის განაცხადის განხილვის მიზნით, მათ შორის მოითხოვოს და მიიღოს ინფორმაცია საკრედიტო საინფორმაციო ბიუროდან, შემოსავლების, ვალდებულებებისა და უძრავი ქონების შესახებ.</p>
        <p>ინფორმირებული ვარ, რომ მაქვს საქართველოს კანონმდებლობით გათვალისწინებული უფლებები: მოვითხოვო ჩემი მონაცემების გასწორება, განახლება, დამატება, დაბლოკვა ან წაშლა, თუ ისინი არასრულია, არაზუსტია ან დამუშავებულია კანონის მოთხოვნების დარღვევით.</p>
        <p>თანხმობა მოქმედებს ხელმოწერიდან/დადასტურებიდან 30 სამუშაო დღის განმავლობაში (იურიდიული პირის შემთხვევაში 60 სამუშაო დღის განმავლობაში).</p>
      </article>
      <label class="check-row check-row--all">
        <input type="checkbox" class="checkbox" data-all>
        <span>ყველას მონიშვნა</span>
      </label>
      <ul class="consents">
        ${CONSENTS.map(
          (c, i) => `<li><label class="check-row check-row--left">
            <input type="checkbox" class="checkbox" data-consent="${i}" ${state.consents[i] ? "checked" : ""}>
            <span>${esc(c)}</span></label></li>`,
        ).join("")}
      </ul>`,
    footer: primaryButton("გაგზავნა", "data-submit"),
  });
  bindBack(screen, ctx, "/mortgage/summary");
  const submit = $<HTMLButtonElement>(screen, "[data-submit]");
  const all = $<HTMLInputElement>(screen, "[data-all]");

  function sync(): void {
    const every = state.consents.every(Boolean);
    all.checked = every;
    all.indeterminate = !every && state.consents.some(Boolean);
    setEnabled(submit, every);
  }

  screen.addEventListener("change", (e) => {
    const cb = e.target as HTMLInputElement;
    if (cb.hasAttribute("data-all")) {
      state.consents = state.consents.map(() => cb.checked);
      $$<HTMLInputElement>(screen, "[data-consent]").forEach((x) => (x.checked = cb.checked));
    } else if (cb.dataset.consent) {
      state.consents[Number(cb.dataset.consent)] = cb.checked;
    }
    save();
    sync();
  });

  submit.addEventListener("click", async () => {
    setLoading(submit, true);
    try {
      const otp = await api.requestOtp(toDraft());
      openOtp(otp);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(submit, false);
    }
  });

  function openOtp(first: { requestId: string; phone: string; demoCode: string; resendIn: number }): void {
    let requestId = first.requestId;
    let countdown: number | undefined;
    smsBanner(`ერთჯერადი კოდი: ${first.demoCode}`);
    const sheet = openSheet({
      title: "ოპერაციის დადასტურება",
      className: "sheet-layer--otp",
      onClose: () => clearInterval(countdown),
      body: `
        <div class="otp">
          <h3 class="otp__title">შეიყვანე ერთჯერადი კოდი</h3>
          <p class="otp__sub">რომელიც გამოგზავნილია ნომერზე:</p>
          <span class="otp__phone">${esc(first.phone)}</span>
          <label class="otp__boxes">
            <input class="otp__input" inputmode="numeric" autocomplete="one-time-code" maxlength="4" pattern="\\d{4}" aria-label="ერთჯერადი კოდი" aria-describedby="otp-err">
            <span class="otp__box"></span><span class="otp__box"></span><span class="otp__box"></span><span class="otp__box"></span>
          </label>
          <p class="field__error otp__error" id="otp-err" hidden></p>
          <p class="otp__resend" data-resend></p>
          ${primaryButton("დადასტურება", "data-confirm")}
        </div>`,
    });
    const input = $<HTMLInputElement>(sheet.body, ".otp__input");
    const boxes = $$(sheet.body, ".otp__box");
    const err = $(sheet.body, "#otp-err");
    const confirm = $<HTMLButtonElement>(sheet.body, "[data-confirm]");
    const resend = $(sheet.body, "[data-resend]");

    function paint(): void {
      const v = input.value;
      boxes.forEach((b, i) => {
        b.textContent = v[i] ?? "";
        b.classList.toggle("is-active", document.activeElement === input && i === Math.min(v.length, 3));
        b.classList.toggle("is-error", !err.hidden);
      });
      setEnabled(confirm, v.length === 4);
    }

    function startTimer(seconds: number): void {
      clearInterval(countdown);
      let left = seconds;
      const tick = () => {
        if (left <= 0) {
          clearInterval(countdown);
          resend.innerHTML = `<button class="link-btn" data-again>კოდის თავიდან გაგზავნა</button>`;
          return;
        }
        resend.textContent = `თავიდან გაგზავნა 00:${String(left).padStart(2, "0")}`;
        left -= 1;
      };
      tick();
      countdown = window.setInterval(tick, 1000);
    }

    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 4);
      err.hidden = true;
      paint();
      if (input.value.length === 4) confirm.click();
    });
    input.addEventListener("focus", paint);
    input.addEventListener("blur", paint);

    resend.addEventListener("click", async (e) => {
      if (!(e.target as HTMLElement).closest("[data-again]")) return;
      try {
        const again = await api.requestOtp(toDraft());
        requestId = again.requestId;
        smsBanner(`ერთჯერადი კოდი: ${again.demoCode}`);
        input.value = "";
        paint();
        startTimer(again.resendIn);
        input.focus();
      } catch (e2) {
        toast((e2 as Error).message, "error");
      }
    });

    confirm.addEventListener("click", async () => {
      if (input.value.length !== 4 || confirm.classList.contains("is-loading")) return;
      setLoading(confirm, true);
      try {
        const res = await api.submit(requestId, input.value, toDraft());
        clearInterval(countdown);
        state.lastApplicationId = res.id;
        resetFlow();
        ctx.go(`/result/success/${encodeURIComponent(res.id)}`, { replace: true });
      } catch (e2) {
        const apiErr = e2 as ApiError;
        if (apiErr.status === 409) {
          clearInterval(countdown);
          ctx.go("/result/error", { replace: true });
          return;
        }
        err.textContent =
          apiErr.status === 401 && typeof apiErr.body.attemptsLeft === "number"
            ? `${apiErr.message}. დარჩენილი მცდელობა: ${apiErr.body.attemptsLeft}`
            : apiErr.message;
        err.hidden = false;
        input.value = "";
        paint();
        input.focus();
      } finally {
        setLoading(confirm, false);
      }
    });

    startTimer(first.resendIn);
    paint();
    setTimeout(() => input.focus(), 250);
  }

  sync();
  return screen;
};

// ---- results -------------------------------------------------------------------------------

function resultScreen(opts: { ok: boolean; title: string; text: string; actions: string }): HTMLElement {
  return el(`
    <div class="result">
      <div class="result__top"><button class="circle-btn" data-home aria-label="დახურვა">${icon.close}</button></div>
      <main class="result__body">
        <img src="/assets/icons/${opts.ok ? "result-check" : "result-error"}.svg" width="144" height="144" alt="">
        <h1 class="result__title">${esc(opts.title)}</h1>
        <p class="result__text">${esc(opts.text)}</p>
      </main>
      <footer class="result__actions">${opts.actions}</footer>
    </div>`);
}

function actionButton(iconSrc: string, label: string, attrs: string): string {
  return `<button class="btn btn--secondary btn--sm btn--icon" ${attrs}><img src="${iconSrc}" width="20" height="20" alt=""><span class="btn__label">${esc(label)}</span></button>`;
}

export const successScreen: Screen = (ctx) => {
  const screen = resultScreen({
    ok: true,
    title: "სესხზე მოთხოვნა წარმატებით გაიგზავნა",
    text: "ბანკის წარმომადგენელი უმოკლეს დროში დაგიკავშირდებათ",
    actions:
      actionButton("/assets/icons/sticky-note.svg", "სესხის სტატუსის ნახვა", "data-status") +
      actionButton("/assets/icons/home.svg", "მთავარზე დაბრუნება", "data-home"),
  });
  screen.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-status]")) ctx.go(`/status/${encodeURIComponent(ctx.params.id)}`, { replace: true });
    else if (t.closest("[data-home]")) ctx.go("/", { replace: true });
  });
  return screen;
};

export const errorScreen: Screen = (ctx) => {
  const screen = resultScreen({
    ok: false,
    title: "დაფიქსირდა შეცდომა",
    text: "უკვე დაფიქსირებული გაქვს სესხზე განაცხადი, დამატებითი დეტალებისთვის დაგვიკავშირდი",
    actions:
      `<a class="btn btn--secondary btn--sm btn--icon" href="tel:+995322424242">${phoneIcon}<span class="btn__label">დახმარება</span></a>` +
      actionButton("/assets/icons/home.svg", "მთავარზე დაბრუნება", "data-home"),
  });
  screen.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("[data-home]")) ctx.go("/", { replace: true });
  });
  return screen;
};

const phoneIcon = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10a6 6 0 1 1 12 0v3a2 2 0 0 1-2 2h-1v-5h3M4 10v3a2 2 0 0 0 2 2h1v-5H4" stroke="#1E6E91" stroke-width="1.5" stroke-linejoin="round"/></svg>`;

// ---- status ----------------------------------------------------------------------------------

const TIMELINE: { key: ApplicationView["status"][]; label: string }[] = [
  { key: ["submitted", "review", "approved", "rejected"], label: "განაცხადი გაიგზავნა" },
  { key: ["review", "approved", "rejected"], label: "განხილვაშია" },
  { key: ["approved", "rejected"], label: "გადაწყვეტილება" },
];

export const statusScreen: Screen = (ctx) => {
  const screen = el(`
    <div class="flow">
      ${navBar({ title: "სესხის სტატუსი" })}
      <main class="content" data-body><div class="skeleton"></div></main>
      <footer class="footer" data-footer hidden></footer>
    </div>`);
  screen.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest('[data-action="back"]')) ctx.back("/");
  });
  const body = $(screen, "[data-body]");
  const footer = $(screen, "[data-footer]");
  let poll: number | undefined;

  async function load(): Promise<void> {
    try {
      const a = await api.application(ctx.params.id);
      draw(a);
    } catch (err) {
      clearInterval(poll);
      body.innerHTML = `<p class="empty">${esc((err as Error).message)}</p>`;
      footer.hidden = true;
    }
  }

  function draw(a: ApplicationView): void {
    const purpose = PURPOSES.find((p) => p.id === a.draft.purpose);
    const insurer = INSURERS.find((i) => i.id === a.draft.insurerId);
    body.innerHTML = `
      <section class="status-card">
        <div class="status-card__head">
          <div><p class="caption">განაცხადის ნომერი</p><p class="status-card__id">${esc(a.id)}</p></div>
          <span class="badge badge--${a.status}">${STATUS_LABEL[a.status]}</span>
        </div>
        <ol class="timeline">
          ${TIMELINE.map((t) => `<li class="${t.key.includes(a.status) ? "is-done" : ""}"><span class="timeline__dot">${icon.check}</span>${t.label}</li>`).join("")}
        </ol>
        <p class="caption">გაგზავნილია ${new Date(a.createdAt).toLocaleString("ka-GE")}</p>
      </section>
      <p class="overline">სესხის პირობები</p>
      <dl class="summary">
        ${row("სესხის თანხა", money(a.draft.amount))}
        ${row("ყოველთვიური შესატანი", `${money(a.quote.monthlyPayment)}-დან`)}
        ${row("წლიური საპროცენტო განაკვეთი", `${pct(a.quote.annualRate)}-დან`)}
        ${row("სესხის ვადა", `${a.draft.term} თვე`)}
        ${row("მიზნობრიობა", purpose?.summary ?? "")}
        ${row("სიცოცხლის დაზღვევა", insurer?.name ?? "")}
      </dl>`;
    footer.hidden = false;
    footer.innerHTML = secondaryButton("განაცხადის გაუქმება", "data-cancel");
  }

  footer.addEventListener("click", (e) => {
    if (!(e.target as HTMLElement).closest("[data-cancel]")) return;
    const sheet = openSheet({
      title: "განაცხადის გაუქმება",
      body: `<p class="body2">ნამდვილად გსურს განაცხადის გაუქმება? ამის შემდეგ შეძლებ ახალი განაცხადის გაგზავნას.</p>
        <div class="sheet__actions">${secondaryButton("არა", "data-sheet-close")}${primaryButton("გაუქმება", "data-yes")}</div>`,
    });
    $(sheet.body, "[data-yes]").addEventListener("click", async () => {
      await api.cancel(ctx.params.id);
      sheet.close();
      toast("განაცხადი გაუქმდა");
      ctx.go("/", { replace: true });
    });
  });

  void load();
  poll = window.setInterval(load, 5000);
  onLeave(screen, () => clearInterval(poll));
  return screen;
};
