import { refreshCaniemail } from "../dist/compat/refresh.js";

const result = await refreshCaniemail();
if (result.changed) {
  console.log(`Updated Can I email data to ${result.lastUpdateDate}.`);
} else {
  console.log(`Can I email data is already current (${result.lastUpdateDate}).`);
}
