import { CADASTRAL_RE } from "../shared/loan.ts";
import { route, startRouter } from "./router.ts";
import { amountScreen, introScreen, purposeScreen } from "./screens/flow-basics.ts";
import { errorScreen, insuranceScreen, statusScreen, successScreen, summaryScreen, termsScreen } from "./screens/flow-final.ts";
import { detailsScreen, propertyScreen } from "./screens/flow-property.ts";
import { loansScreen, newProductScreen, productsScreen } from "./screens/home.ts";
import { state } from "./state.ts";
import { $, setPhoneRoot } from "./ui.ts";

// Guards: a step needs the answers of the steps before it (e.g. after a reload mid-flow).
const needPurpose = () => (state.purpose ? undefined : "/mortgage/purpose");
const needAmount = () => needPurpose() ?? (state.amount ? undefined : "/mortgage/amount");
const needProperty = () =>
  needAmount() ?? (state.properties.some((p) => CADASTRAL_RE.test(p.cadastral)) ? undefined : "/mortgage/property");

route("/", productsScreen);
route("/new", newProductScreen);
route("/loans", loansScreen);
route("/mortgage/intro", introScreen);
route("/mortgage/purpose", purposeScreen);
route("/mortgage/amount", amountScreen, needPurpose);
route("/mortgage/property", propertyScreen, needAmount);
route("/mortgage/details", detailsScreen, needProperty);
route("/mortgage/insurance", insuranceScreen, needProperty);
route("/mortgage/summary", summaryScreen, needProperty);
route("/mortgage/terms", termsScreen, needProperty);
route("/result/success/:id", successScreen);
route("/result/error", errorScreen);
route("/status/:id", statusScreen);

// Live clock in the (desktop-only) status bar.
function tick(): void {
  const t = document.querySelector("[data-clock]");
  if (t) t.textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
tick();
setInterval(tick, 15_000);

const phone = $(document, "#phone");
setPhoneRoot(phone);
startRouter($(phone, "#screens"));
