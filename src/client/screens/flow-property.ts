// Mortgage flow, steps 4–5: own contribution & cadastral codes, then photos / link per property.
import {
  ALLOWED_LINK_DOMAINS,
  CADASTRAL_RE,
  MAX_PHOTOS,
  PROPERTY_TYPES,
  formatCadastral,
  isValidLink,
  type PropertyType,
} from "../../shared/loan.js";
import { api, type OwnedProperty } from "../api.js";
import type { Screen } from "../router.js";
import { save, state, type PropertyState } from "../state.js";
import {
  $,
  esc,
  groupDigits,
  icon,
  inlineInfo,
  openSheet,
  parseAmount,
  primaryButton,
  secondaryButton,
  setEnabled,
  toast,
} from "../ui.js";
import { bindBack, flowScreen } from "./flow-basics.js";

// ---- 4. own contribution & cadastral codes ------------------------------------------

export const propertyScreen: Screen = async (ctx) => {
  const isPurchase = state.purpose === "purchase";
  const owned: OwnedProperty[] = isPurchase ? [] : (await api.config()).ownedProperties;

  const manual = state.properties.filter((p) => !p.ownedId).map((p) => p.cadastral);
  if (manual.length === 0) manual.push("");
  const chosen = new Set(state.properties.filter((p) => p.ownedId).map((p) => p.ownedId!));

  const screen = flowScreen({
    step: 4,
    body: `
      <section class="stack">
        <h2 class="title"><label for="own">გაქვს თუ არა თანამონაწილეობის თანხა?</label></h2>
        <div>
          <div class="field">
            <input id="own" class="field__input" inputmode="decimal" autocomplete="off" placeholder=" "
              value="${state.ownContribution ? groupDigits(String(state.ownContribution)) : ""}">
            <span class="field__label">თანამონაწილეობის თანხა</span>
            <span class="field__suffix">${icon.lari}</span>
          </div>
          <p class="field__help">არასავალდებულო</p>
        </div>
      </section>
      <section class="stack">
        <h2 class="title">მიუთითე ქონების საკადასტრო კოდი</h2>
        <div class="codes" data-codes></div>
        <button class="text-btn" data-add-code>${icon.plus}<span>სხვა საკადასტრო კოდის დამატება</span></button>
        ${
          isPurchase
            ? ""
            : `<div class="divider"><span>ან/და</span></div>
               <button class="select" data-pick-owned aria-haspopup="dialog">
                 <span class="select__text" data-owned-label>აირჩიე უძრავი ქონება</span>${icon.chevronDown}
               </button>
               <ul class="owned-list" data-owned-list></ul>`
        }
        ${inlineInfo(
          isPurchase
            ? "მიუთითე შესაძენი ქონების საკადასტრო კოდი. ფორმატი: 01.14.16.012.081"
            : "მიუთითე ან აირჩიე იპოთეკით დასატვირთი ქონების საკადასტრო კოდი. ფორმატი: 01.14.16.012.081",
        )}
      </section>`,
    footer: primaryButton("გაგრძელება", "data-next"),
  });
  bindBack(screen, ctx, "/mortgage/amount");

  const codesBox = $(screen, "[data-codes]");
  const next = $<HTMLButtonElement>(screen, "[data-next]");
  const own = $<HTMLInputElement>(screen, "#own");

  own.addEventListener("input", () => {
    own.value = groupDigits(own.value);
    state.ownContribution = own.value ? parseAmount(own.value) : undefined;
    save();
  });

  function renderCodes(): void {
    codesBox.innerHTML = manual
      .map(
        (code, i) => `
        <div class="code-item">
          <div class="field">
            <input class="field__input" data-code="${i}" inputmode="numeric" autocomplete="off" placeholder=" "
              value="${esc(code)}" aria-describedby="code-err-${i}" maxlength="23">
            <span class="field__label">მიუთითე საკადასტრო კოდი</span>
            ${
              code || manual.length > 1
                ? `<button class="field__clear" data-clear="${i}" aria-label="${code ? "გასუფთავება" : "წაშლა"}">${icon.close}</button>`
                : ""
            }
          </div>
          <p class="field__error" id="code-err-${i}" hidden>საკადასტრო კოდის ფორმატი: 01.14.16.012.081</p>
          <p class="field__error" id="code-dup-${i}" hidden>ეს საკადასტრო კოდი უკვე დამატებულია</p>
        </div>`,
      )
      .join("");
    update();
  }

  function codeList(): string[] {
    const fromOwned = owned.filter((o) => chosen.has(o.id)).map((o) => o.cadastral);
    return [...manual.filter((c) => CADASTRAL_RE.test(c)), ...fromOwned];
  }

  /** A typed code is a duplicate if an earlier field or a chosen own property has it. */
  function isDuplicate(i: number): boolean {
    const code = manual[i];
    if (!CADASTRAL_RE.test(code)) return false;
    return manual.slice(0, i).includes(code) || owned.some((o) => chosen.has(o.id) && o.cadastral === code);
  }

  function update(): void {
    const anyInvalid = manual.some((c) => c !== "" && !CADASTRAL_RE.test(c));
    let anyDuplicate = false;
    manual.forEach((_c, i) => {
      const dup = isDuplicate(i);
      anyDuplicate ||= dup;
      const err = codesBox.querySelector<HTMLElement>(`#code-dup-${i}`);
      if (err) err.hidden = !dup;
      const input = codesBox.querySelector<HTMLInputElement>(`[data-code="${i}"]`);
      if (input) {
        const formatBad = !$(codesBox, `#code-err-${i}`).hidden;
        input.closest(".field")!.classList.toggle("is-invalid", dup || formatBad);
        input.setAttribute("aria-describedby", dup ? `code-dup-${i}` : `code-err-${i}`);
      }
    });
    setEnabled(next, codeList().length > 0 && !anyInvalid && !anyDuplicate);
    if (!isPurchase) {
      const label = $(screen, "[data-owned-label]");
      label.textContent = chosen.size ? `არჩეულია ${chosen.size} ქონება` : "აირჩიე უძრავი ქონება";
      $(screen, "[data-owned-list]").innerHTML = owned
        .filter((o) => chosen.has(o.id))
        .map(
          (o) => `<li class="owned-chip"><div><p class="owned-chip__addr">${esc(o.address)}</p><p class="owned-chip__code">${esc(o.cadastral)}</p></div>
            <button class="field__clear" data-unpick="${o.id}" aria-label="ამოშლა">${icon.close}</button></li>`,
        )
        .join("");
    }
  }

  codesBox.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    const i = Number(input.dataset.code);
    if (Number.isNaN(i)) return;
    input.value = formatCadastral(input.value);
    manual[i] = input.value;
    const err = $(codesBox, `#code-err-${i}`);
    if (CADASTRAL_RE.test(input.value) || input.value === "") err.hidden = true;
    const clear = input.parentElement!.querySelector(".field__clear");
    if (!!input.value !== !!clear && manual.length === 1) {
      renderCodes();
      const again = $<HTMLInputElement>(codesBox, `[data-code="${i}"]`);
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
      return;
    }
    update();
  });
  codesBox.addEventListener(
    "blur",
    (e) => {
      const input = e.target as HTMLInputElement;
      const i = Number(input.dataset.code);
      if (Number.isNaN(i)) return;
      const bad = input.value !== "" && !CADASTRAL_RE.test(input.value);
      $(codesBox, `#code-err-${i}`).hidden = !bad;
      update();
    },
    true,
  );
  codesBox.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-clear]");
    if (!btn) return;
    const i = Number(btn.dataset.clear);
    // A filled field is cleared first; an empty extra field is removed.
    if (manual[i]) manual[i] = "";
    else manual.splice(i, 1);
    renderCodes();
    $<HTMLInputElement>(codesBox, `[data-code="${Math.min(i, manual.length - 1)}"]`).focus();
  });

  $(screen, "[data-add-code]").addEventListener("click", () => {
    if (manual.some((c) => c === "")) {
      $<HTMLInputElement>(codesBox, `[data-code="${manual.indexOf("")}"]`).focus();
      return;
    }
    manual.push("");
    renderCodes();
    $<HTMLInputElement>(codesBox, `[data-code="${manual.length - 1}"]`).focus();
  });

  if (!isPurchase) {
    $(screen, "[data-pick-owned]").addEventListener("click", () => {
      const draft = new Set(chosen);
      const sheet = openSheet({
        title: "აირჩიე უძრავი ქონება",
        body: `
          <ul class="check-list">
            ${owned
              .map(
                (o) => `<li><label class="check-row">
                  <span class="check-row__text"><span>${esc(o.address)}</span><small>${esc(o.cadastral)}</small></span>
                  <input type="checkbox" class="checkbox" value="${o.id}" ${draft.has(o.id) ? "checked" : ""}>
                </label></li>`,
              )
              .join("")}
          </ul>
          ${primaryButton("არჩევა", "data-choose")}`,
      });
      sheet.body.addEventListener("change", (e) => {
        const cb = e.target as HTMLInputElement;
        if (cb.checked) draft.add(cb.value);
        else draft.delete(cb.value);
      });
      $(sheet.body, "[data-choose]").addEventListener("click", () => {
        chosen.clear();
        draft.forEach((id) => chosen.add(id));
        update();
        sheet.close();
      });
    });
    $(screen, "[data-owned-list]").addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-unpick]");
      if (!b) return;
      chosen.delete(b.dataset.unpick!);
      update();
    });
  }

  next.addEventListener("click", () => {
    const prev = new Map(state.properties.map((p) => [p.cadastral, p]));
    const rows: PropertyState[] = [];
    const seen = new Set<string>();
    for (const code of manual.filter((c) => CADASTRAL_RE.test(c))) {
      if (seen.has(code)) continue;
      seen.add(code);
      rows.push({ ...(prev.get(code) ?? { photos: [], open: false }), cadastral: code, ownedId: undefined });
    }
    for (const o of owned.filter((o) => chosen.has(o.id))) {
      if (seen.has(o.cadastral)) continue;
      seen.add(o.cadastral);
      rows.push({ ...(prev.get(o.cadastral) ?? { photos: [], open: false }), cadastral: o.cadastral, ownedId: o.id });
    }
    rows.forEach((r, i) => (r.open = i === 0));
    state.properties = rows;
    save();
    ctx.go("/mortgage/details");
  });

  renderCodes();
  return screen;
};

// ---- 5. photos & link ------------------------------------------------------------------

const TYPE_ICON: Record<PropertyType, string> = {
  apartment: "/assets/purpose/purchase.svg",
  house: icon.house,
  land: "/assets/purpose/construction.svg",
};

export const detailsScreen: Screen = (ctx) => {
  const isPurchase = state.purpose === "purchase";
  const screen = flowScreen({
    step: 5,
    body: `
      <header class="stack stack--tight">
        <h2 class="title">${isPurchase ? "დამატებითი ინფორმაცია" : "ატვირთე უძრავი ქონების ფოტოები (არასავალდებულო)"}</h2>
        <p class="body2 muted">${
          isPurchase
            ? "ატვირთე უძრავი ქონების ფოტოები ან/და მიუთითე ლინკი, რისი შეძენაც გსურს"
            : `შეგიძლია ატვირთო მაქსიმუმ ${MAX_PHOTOS} ფოტო`
        }</p>
      </header>
      <div class="accordions" data-list></div>
      <input type="file" accept="image/*" multiple hidden data-file>`,
    footer: `<div class="footer__stack">${secondaryButton("გამოტოვება", "data-skip")}${primaryButton("გაგრძელება", "data-next")}</div>`,
  });
  bindBack(screen, ctx, "/mortgage/property");

  const list = $(screen, "[data-list]");
  const fileInput = $<HTMLInputElement>(screen, "[data-file]");
  const next = $<HTMLButtonElement>(screen, "[data-next]");
  let uploadTarget = 0;

  function hasData(): boolean {
    return state.properties.some((p) => p.photos.length || p.link || p.type);
  }

  function render(): void {
    list.innerHTML = state.properties
      .map((p, i) => {
        const type = PROPERTY_TYPES.find((t) => t.id === p.type);
        return `
        <section class="accordion ${p.open ? "is-open" : ""}">
          <button class="accordion__head" data-toggle="${i}" aria-expanded="${p.open}">
            <span><span class="caption">საკადასტრო კოდი</span><span class="accordion__value">${esc(p.cadastral)}</span></span>
            <img src="/assets/icons/${p.open ? "chevron-up" : "chevron-down"}.svg" width="20" height="20" alt="">
          </button>
          ${
            p.open
              ? `<div class="accordion__body">
              <button class="kv-row" data-type="${i}">
                <span><span class="caption">უძრავი ქონების ტიპი</span><span class="kv-row__value ${type ? "" : "is-link"}">${type ? type.label : "აირჩიე"}</span></span>
                ${icon.chevronRight}
              </button>
              <div class="photos" role="list">
                ${
                  p.photos.length < MAX_PHOTOS
                    ? `<button class="photo-add" data-upload="${i}" aria-label="ფოტოს ატვირთვა"><img src="/assets/icons/add-photo.svg" width="20" height="20" alt=""></button>`
                    : ""
                }
                ${p.photos
                  .map(
                    (ph) => `<div class="photo" role="listitem"><img src="${ph.url}" alt="${esc(ph.name)}">
                      <button class="photo__remove" data-remove="${i}:${ph.id}" aria-label="ფოტოს წაშლა"><img src="/assets/icons/close-small.svg" width="16" height="16" alt=""></button></div>`,
                  )
                  .join("")}
              </div>
              <p class="caption">${p.photos.length} / ${MAX_PHOTOS} ფოტო</p>
              ${
                isPurchase
                  ? `<div class="kv-row kv-row--static">
                  <span class="kv-row__main"><span class="caption">უძრავი ქონების ბმული</span>
                  ${
                    p.link
                      ? `<a class="kv-row__link" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">${esc(p.link)}</a>`
                      : `<button class="link-btn" data-link="${i}">დაამატე</button>`
                  }</span>
                  ${p.link ? `<button class="icon-btn" data-link="${i}" aria-label="ბმულის შეცვლა"><img src="/assets/icons/edit.svg" width="24" height="24" alt=""></button>` : ""}
                </div>`
                  : ""
              }
            </div>`
              : ""
          }
        </section>`;
      })
      .join("");
    setEnabled(next, hasData());
  }

  list.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const toggle = t.closest<HTMLElement>("[data-toggle]");
    const upload = t.closest<HTMLElement>("[data-upload]");
    const remove = t.closest<HTMLElement>("[data-remove]");
    const link = t.closest<HTMLElement>("[data-link]");
    const type = t.closest<HTMLElement>("[data-type]");
    if (toggle) {
      const i = Number(toggle.dataset.toggle);
      state.properties.forEach((p, j) => (p.open = j === i ? !p.open : false));
      save();
      render();
    } else if (upload) {
      uploadTarget = Number(upload.dataset.upload);
      fileInput.click();
    } else if (remove) {
      const [i, id] = remove.dataset.remove!.split(":");
      const p = state.properties[Number(i)];
      const ph = p.photos.find((x) => x.id === id);
      if (ph) URL.revokeObjectURL(ph.url);
      p.photos = p.photos.filter((x) => x.id !== id);
      render();
    } else if (link) {
      openLinkSheet(Number(link.dataset.link));
    } else if (type) {
      openTypeSheet(Number(type.dataset.type));
    }
  });

  fileInput.addEventListener("change", () => {
    const p = state.properties[uploadTarget];
    const files = [...(fileInput.files ?? [])].filter((f) => f.type.startsWith("image/"));
    const room = MAX_PHOTOS - p.photos.length;
    if (files.length > room) toast(`მაქსიმუმ ${MAX_PHOTOS} ფოტო, დაემატა ${room}`);
    for (const f of files.slice(0, room)) {
      p.photos.push({ id: crypto.randomUUID(), url: URL.createObjectURL(f), name: f.name });
    }
    fileInput.value = "";
    render();
  });

  function openTypeSheet(i: number): void {
    const sheet = openSheet({
      title: "აირჩიე უძრავი ქონების ტიპი",
      body: `<ul class="list list--sheet">
        ${PROPERTY_TYPES.map((t) => {
          const ic = TYPE_ICON[t.id];
          return `<li><button class="list-row ${state.properties[i].type === t.id ? "is-selected" : ""}" data-pick="${t.id}">
            <span class="list-slot list-slot--sm">${ic.startsWith("/") ? `<img src="${ic}" width="16" height="16" alt="">` : ic}</span>
            <span class="list-row__label">${t.label}</span>
            <img class="list-row__chev" src="/assets/icons/chevron-right.svg" width="24" height="24" alt="">
          </button></li>`;
        }).join("")}
      </ul>`,
    });
    sheet.body.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]");
      if (!b) return;
      state.properties[i].type = b.dataset.pick as PropertyType;
      save();
      render();
      sheet.close();
    });
  }

  function openLinkSheet(i: number): void {
    const current = state.properties[i].link ?? "";
    const sheet = openSheet({
      title: "დაამატე ბმული",
      body: `
        <p class="body2 muted">ლინკის გამოყენება შეიძლება მხოლოდ ამ საიტებიდან:</p>
        <ul class="domains">${ALLOWED_LINK_DOMAINS.map(
          (d) => `<li><a href="https://${d}" target="_blank" rel="noopener noreferrer">${d}<img src="/assets/icons/open-in-new.svg" width="16" height="16" alt=""></a></li>`,
        ).join("")}</ul>
        <div class="field">
          <input class="field__input" type="url" inputmode="url" autocomplete="off" placeholder=" " value="${esc(current)}" data-url aria-describedby="url-err">
          <span class="field__label">მიუთითე უძრავი ქონების ბმული</span>
          <button class="field__clear" data-clear-url aria-label="გასუფთავება">${icon.close}</button>
        </div>
        <p class="field__error" id="url-err" hidden>ბმული უნდა იყოს ჩამოთვლილი საიტებიდან</p>
        <div class="sheet__actions">
          ${current ? `<button class="btn btn--secondary" data-remove-link><span class="btn__label">ბმულის წაშლა</span></button>` : ""}
          ${primaryButton("დამატება", "data-save")}
        </div>`,
    });
    const input = $<HTMLInputElement>(sheet.body, "[data-url]");
    const err = $(sheet.body, "#url-err");
    const saveBtn = $<HTMLButtonElement>(sheet.body, "[data-save]");
    const check = () => setEnabled(saveBtn, input.value.trim() !== "");
    input.addEventListener("input", () => {
      err.hidden = true;
      input.closest(".field")!.classList.remove("is-invalid");
      check();
    });
    $(sheet.body, "[data-clear-url]").addEventListener("click", () => {
      input.value = "";
      input.focus();
      check();
    });
    sheet.body.querySelector("[data-remove-link]")?.addEventListener("click", () => {
      state.properties[i].link = undefined;
      save();
      render();
      sheet.close();
    });
    saveBtn.addEventListener("click", () => {
      let url = input.value.trim();
      if (!/^https?:\/\//i.test(url)) url = "https://" + url;
      if (!isValidLink(url)) {
        err.hidden = false;
        input.closest(".field")!.classList.add("is-invalid");
        return;
      }
      state.properties[i].link = url;
      save();
      render();
      sheet.close();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") saveBtn.click();
    });
    check();
    setTimeout(() => input.focus(), 250);
  }

  $(screen, "[data-skip]").addEventListener("click", () => ctx.go("/mortgage/insurance"));
  next.addEventListener("click", () => {
    save();
    ctx.go("/mortgage/insurance");
  });

  render();
  return screen;
};
