// Hash router with slide transitions between screens.

export interface Ctx {
  params: Record<string, string>;
  go: (path: string, opts?: { replace?: boolean }) => void;
  back: (fallback?: string) => void;
}

/** A screen builds its element; it may return a cleanup function through `onLeave`. */
export type Screen = (ctx: Ctx) => HTMLElement | Promise<HTMLElement>;

interface Route {
  pattern: RegExp;
  keys: string[];
  screen: Screen;
  guard?: () => string | undefined; // returns a redirect path when the screen can't be shown yet
}

const routes: Route[] = [];
let host: HTMLElement;
let current: HTMLElement | undefined;
let pendingDirection: "forward" | "back" | "none" | undefined;
let depth = Number(history.state?.depth ?? 0);

export function route(path: string, screen: Screen, guard?: () => string | undefined): void {
  const keys: string[] = [];
  const pattern = new RegExp(
    "^" + path.replace(/:(\w+)/g, (_m, k) => (keys.push(k), "([^/]+)")) + "$",
  );
  routes.push({ pattern, keys, screen, guard });
}

const cleanups = new WeakMap<HTMLElement, () => void>();
export function onLeave(screen: HTMLElement, fn: () => void): void {
  cleanups.set(screen, fn);
}

export const ctx: Ctx = {
  params: {},
  go(path, opts) {
    pendingDirection = opts?.replace ? "none" : "forward";
    if (opts?.replace) {
      history.replaceState({ depth }, "", "#" + path);
      void render();
    } else {
      depth += 1;
      history.pushState({ depth }, "", "#" + path);
      void render();
    }
  },
  back(fallback = "/") {
    if (depth > 0) history.back();
    else ctx.go(fallback, { replace: true });
  },
};

function currentPath(): string {
  return location.hash.replace(/^#/, "") || "/";
}

async function render(): Promise<void> {
  const path = currentPath();
  const match = routes.find((r) => r.pattern.test(path));
  if (!match) {
    ctx.go("/", { replace: true });
    return;
  }
  const redirect = match.guard?.();
  if (redirect && redirect !== path) {
    ctx.go(redirect, { replace: true });
    return;
  }
  const values = match.pattern.exec(path)!.slice(1);
  ctx.params = Object.fromEntries(match.keys.map((k, i) => [k, decodeURIComponent(values[i])]));

  const direction = pendingDirection ?? "back";
  pendingDirection = undefined;

  const next = await match.screen(ctx);
  next.classList.add("screen");
  const prev = current;
  current = next;
  if (prev) cleanups.get(prev)?.();
  document.querySelectorAll(".sheet-layer").forEach((s) => s.remove());

  if (!prev || direction === "none") {
    prev?.remove();
    host.appendChild(next);
  } else {
    next.classList.add(direction === "forward" ? "enter-from-right" : "enter-from-left");
    prev.classList.add(direction === "forward" ? "leave-to-left" : "leave-to-right");
    host.appendChild(next);
    void next.offsetWidth; // commit the start position before animating
    next.classList.remove("enter-from-right", "enter-from-left");
    setTimeout(() => prev.remove(), 300);
  }
  const focusTarget = next.querySelector<HTMLElement>("[data-autofocus]");
  if (focusTarget) setTimeout(() => focusTarget.focus(), direction === "none" ? 0 : 320);
}

export function startRouter(root: HTMLElement): void {
  host = root;
  if (!history.state) history.replaceState({ depth: 0 }, "", location.hash || "#/");
  window.addEventListener("popstate", (e) => {
    const newDepth = Number(e.state?.depth ?? 0);
    pendingDirection = newDepth < depth ? "back" : "forward";
    depth = newDepth;
    void render();
  });
  void render();
}
