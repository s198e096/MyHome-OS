// Builds a report from the user's own data and opens it in a new tab,
// triggering the browser's print dialog ("Save as PDF") - the web equivalent
// of mobile's expo-print + share sheet. Nothing is generated or stored on a
// server, so producing a report costs nothing per use beyond the purchase.

import { CATEGORY_META, isBillCategory } from "../constants.js";
import { buildHomeSaleReport } from "./home-sale.js";
import { buildInsuranceReport } from "./insurance.js";
import { collectReportImages, loadReportImages } from "./images.js";
import { reportInfo } from "./catalog.js";

const helpers = {
  categoryLabel: (sys) => CATEGORY_META[sys.category]?.label || "System",
  isBill: isBillCategory,
};

// `onStatus` receives short progress messages ("Preparing photos (3/12)") for
// the screen to show while the report is assembled.
export async function printReport(type, data, onStatus = () => {}) {
  const info = reportInfo(type);
  if (!info) throw new Error("Unknown report");

  const generatedOn = new Date();
  let html;
  if (type === "insurance_inventory") {
    const wanted = collectReportImages(data);
    let images = {};
    if (wanted.length > 0) {
      onStatus(`Preparing photos (0/${wanted.length})`);
      images = await loadReportImages(wanted, (done, total) => onStatus(`Preparing photos (${done}/${total})`));
    }
    onStatus("Building your report…");
    html = buildInsuranceReport({ ...data, generatedOn, images }, helpers);
  } else {
    onStatus("Building your report…");
    html = buildHomeSaleReport({ ...data, generatedOn }, helpers);
  }

  // Opened before anything async below so the browser still attributes it to
  // this click (a popup opened later, after an await, gets blocked).
  const reportWindow = window.open("", "_blank");
  if (!reportWindow) throw new Error("Your browser blocked the report window. Allow pop-ups for this site and try again.");
  reportWindow.document.open();
  reportWindow.document.write(html);
  reportWindow.document.close();
  // Wait for images to finish laying out before the print dialog measures the
  // page - otherwise a photo can still be blank in the printed/saved PDF.
  await new Promise((resolve) => {
    if (reportWindow.document.readyState === "complete") resolve();
    else reportWindow.addEventListener("load", resolve, { once: true });
  });
  reportWindow.focus();
  reportWindow.print();
}
