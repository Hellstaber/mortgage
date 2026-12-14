// Application draft kept in sessionStorage so a reload keeps the user's progress.
import { DEFAULT_TERM, CONSENTS, type ApplicationDraft, type PropertyType, type Purpose } from "../shared/loan.js";

export interface PhotoItem {
  id: string;
  url: string; // object URL of the chosen file
  name: string;
}

export interface PropertyState {
  cadastral: string;
  ownedId?: string; // chosen from the customer's own properties
  type?: PropertyType;
  photos: PhotoItem[];
  link?: string;
  open: boolean;
}

export interface FlowState {
  purpose?: Purpose;
  amount?: number;
  term: number;
  ownContribution?: number;
  properties: PropertyState[];
  insurerId: string;
  promoCode?: string;
  promoDiscount: number;
  consents: boolean[];
  lastApplicationId?: string;
}

const KEY = "mortgage-flow";

function fresh(): FlowState {
  return {
    term: DEFAULT_TERM,
    properties: [],
    insurerId: "aldagi",
    promoDiscount: 0,
    consents: CONSENTS.map(() => false),
  };
}

function load(): FlowState {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw) as FlowState;
    // Object URLs do not survive a reload.
    s.properties.forEach((p) => (p.photos = []));
    return { ...fresh(), ...s };
  } catch {
    return fresh();
  }
}

export const state: FlowState = load();

export function save(): void {
  sessionStorage.setItem(KEY, JSON.stringify(state));
}

export function resetFlow(): void {
  const keepId = state.lastApplicationId;
  state.properties.forEach((p) => p.photos.forEach((ph) => URL.revokeObjectURL(ph.url)));
  for (const k of Object.keys(state)) delete (state as unknown as Record<string, unknown>)[k];
  Object.assign(state, fresh(), { lastApplicationId: keepId });
  save();
}

export function toDraft(): ApplicationDraft {
  return {
    purpose: state.purpose as Purpose,
    amount: state.amount ?? 0,
    term: state.term,
    ownContribution: state.ownContribution,
    properties: state.properties.map((p) => ({
      cadastral: p.cadastral,
      type: p.type,
      photos: p.photos.length,
      link: p.link,
    })),
    insurerId: state.insurerId,
    promoCode: state.promoCode,
    consents: state.consents,
  };
}

/** A stable id for this browser, so the demo server can tell customers apart. */
export function clientId(): string {
  let id = localStorage.getItem("client-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("client-id", id);
  }
  return id;
}
