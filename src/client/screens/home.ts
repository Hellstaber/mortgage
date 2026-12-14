// Entry screens from the current app: Products → New product → Loans.
import { api, type ApplicationView } from "../api.ts";
import type { Screen } from "../router.ts";
import { resetFlow } from "../state.ts";
import { $, el, esc, icon, money, navBar, toast } from "../ui.ts";

export const STATUS_LABEL: Record<ApplicationView["status"], string> = {
  submitted: "გაგზავნილია",
  review: "განხილვაში",
  approved: "დამტკიცებულია",
  rejected: "უარყოფილია",
};

const TABS = [
  { id: "home", label: "მთავარი", icon: icon.homeTab },
  { id: "products", label: "პროდუქტები", icon: icon.layers },
  { id: "operations", label: "ოპერაციები", icon: icon.transfer },
  { id: "services", label: "ჩემი სერვისი", icon: icon.services },
  { id: "more", label: "მეტი", icon: icon.grid },
];

export const productsScreen: Screen = (ctx) => {
  const screen = el(`
    <div class="home">
      <div class="home__head">
        <h1>პროდუქტები</h1>
        <button class="text-btn" data-go="/new">${icon.plus}<span>დამატება</span></button>
      </div>
      <main class="content content--home">
        <div class="tiles">
          <button class="tile tile--blue" data-soon>
            <span class="tile__icon">${icon.card}</span>
            <span class="tile__label">ანგარიშები და ბარათები</span>
            <strong class="tile__value">0.00 ₾</strong>
          </button>
          <div class="tile-slot" data-apps></div>
        </div>
      </main>
      <div class="home__cta">
        <button class="btn btn--soft" data-go="/new"><span class="btn__label">ახალი პროდუქტის მოთხოვნა</span>${icon.plus}</button>
      </div>
      <nav class="tabbar" aria-label="მთავარი მენიუ">
        ${TABS.map(
          (t) => `<button class="tabbar__item ${t.id === "products" ? "is-active" : ""}" ${t.id === "products" ? 'aria-current="page"' : "data-soon"}>
            <span class="tabbar__icon">${t.icon}</span><span>${t.label}</span></button>`,
        ).join("")}
      </nav>
    </div>`);

  screen.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const go = t.closest<HTMLElement>("[data-go]");
    if (go) ctx.go(go.dataset.go!);
    else if (t.closest("[data-soon]")) toast("ეს განყოფილება დემოში არ არის");
  });

  api
    .applications()
    .then((apps) => {
      const slot = $(screen, "[data-apps]");
      slot.replaceWith(
        ...apps.map((a) =>
          el(`<button class="tile tile--app" data-go="/status/${esc(a.id)}">
              <span class="tile__icon">${icon.house}</span>
              <span class="tile__label">იპოთეკური სესხი</span>
              <strong class="tile__value">${money(a.draft.amount)}</strong>
              <span class="badge badge--${a.status}">${STATUS_LABEL[a.status]}</span>
            </button>`),
        ),
      );
    })
    .catch(() => undefined);

  return screen;
};

export const newProductScreen: Screen = (ctx) => {
  const items = [
    { label: "ანგარიშები და ბარათები", icon: icon.card, tint: "blue" },
    { label: "სესხები", icon: icon.loan, tint: "sky", go: "/loans" },
    { label: "ანაბრები", icon: icon.deposit, tint: "green" },
    { label: "საკრედიტო ბარათი", icon: icon.wallet, tint: "yellow" },
    { label: "დაზღვევა", icon: icon.shield, tint: "green" },
    { label: "განვადების ლიმიტი", icon: icon.limit, tint: "sky" },
  ];
  const screen = el(`
    <div>
      ${navBar({ title: "ახალი პროდუქტი" })}
      <main class="content">
        <h2 class="section-title">პროდუქტები</h2>
        <ul class="card-list">
          ${items
            .map(
              (i) => `<li><button class="card-row" ${i.go ? `data-go="${i.go}"` : "data-soon"}>
                <span class="card-row__icon tint-${i.tint}">${i.icon}</span>
                <span class="card-row__label">${i.label}</span>
                <span class="card-row__chev">${icon.chevronRight}</span>
              </button></li>`,
            )
            .join("")}
        </ul>
      </main>
    </div>`);
  bindList(screen, ctx);
  return screen;
};

export const loansScreen: Screen = (ctx) => {
  const items = [
    { label: "სესხი ციფრულად", icon: icon.wallet },
    { label: "ავტო სესხი", icon: icon.car },
    { label: "საკრედიტო ისტორიის გასაუმჯობესებელი სესხი", icon: icon.chart },
    { label: "იპოთეკური სესხი", icon: icon.house, go: "/mortgage/intro" },
    { label: "სტარტაპ სესხი", icon: icon.rocket },
    { label: "ანაბრით უზრუნველყოფილი სესხი", icon: icon.deposit },
    { label: "სტუდენტური სესხი", icon: icon.cap },
  ];
  const screen = el(`
    <div>
      ${navBar({ title: "სესხები" })}
      <main class="content">
        <ul class="card-list card-list--soft">
          ${items
            .map(
              (i) => `<li><button class="card-row" ${i.go ? `data-go="${i.go}" data-start` : "data-soon"}>
                <span class="card-row__icon tint-sky">${i.icon}</span>
                <span class="card-row__label">${i.label}</span>
                <span class="card-row__chev">${icon.chevronRight}</span>
              </button></li>`,
            )
            .join("")}
        </ul>
      </main>
    </div>`);
  bindList(screen, ctx);
  return screen;
};

function bindList(screen: HTMLElement, ctx: Parameters<Screen>[0]): void {
  screen.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-action="back"]')) return ctx.back();
    const go = t.closest<HTMLElement>("[data-go]");
    if (go) {
      if (go.hasAttribute("data-start")) resetFlow();
      ctx.go(go.dataset.go!);
    } else if (t.closest("[data-soon]")) toast("ეს პროდუქტი დემოში არ არის");
  });
}
