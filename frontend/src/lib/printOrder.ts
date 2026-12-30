import type { Order } from "@/types";

export type ReceiptPrintLayout = "thermal" | "a4";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatCompactNum(amount: string | number | undefined | null): string {
  const num = Math.round(Number(amount || 0));
  return String(num).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function formatCompactDateTime(dateStr: string | undefined | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const SHARED_SHEET_CSS = `
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #000000;
    font-family: Arial, Helvetica, "DejaVu Sans", sans-serif;
  }
  .sheet {
    width: 100mm;
    min-height: 61mm;
    border: 1.5px solid #000000;
    display: flex;
    align-items: stretch;
    background: #ffffff;
    overflow: hidden;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .left-col {
    width: 34%;
    border-right: 1.3px solid #000000;
    padding: 2.2mm 2mm 2mm;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.5mm;
    width: 100%;
  }
  .brand-text {
    line-height: 1;
    text-align: center;
  }
  .brand-title {
    font-size: 9.5pt;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
  }
  .brand-sub {
    font-size: 5pt;
    font-weight: 700;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    margin-top: 0.5mm;
  }
  .qr-wrap {
    margin: 1.5mm 0 0.8mm;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .qr-wrap img {
    width: 26mm;
    height: 26mm;
    display: block;
    image-rendering: pixelated;
  }
  .qr-fallback {
    width: 26mm;
    height: 26mm;
    border: 1px dashed #000000;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    font-size: 7pt;
    font-weight: 700;
    padding: 1.5mm;
  }
  .site-url {
    font-size: 7pt;
    font-weight: 600;
    margin-bottom: 1.5mm;
    text-align: center;
  }
  .left-totals {
    width: 100%;
    font-size: 6.8pt;
    line-height: 1.3;
    text-align: left;
  }
  .left-totals .grand {
    font-weight: 800;
    margin-top: 0.4mm;
    white-space: nowrap;
  }
  .right-col {
    width: 66%;
    display: flex;
    flex-direction: column;
  }
  .top-row {
    display: flex;
    align-items: stretch;
    border-bottom: 1px solid #000000;
  }
  .top-id {
    padding: 1.15mm 1.8mm;
    border-right: 1px solid #000000;
    font-weight: 800;
    font-size: 7.6pt;
    white-space: nowrap;
    flex-shrink: 0;
    display: flex;
    align-items: center;
  }
  .top-date {
    padding: 1.15mm 1.5mm;
    font-size: 7.3pt;
    white-space: nowrap;
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .info-table {
    width: 100%;
    flex: 1;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 7.6pt;
    line-height: 1.25;
  }
  .info-table td {
    border-bottom: 1px solid #000000;
    padding: 1.15mm 1.8mm;
    vertical-align: middle;
    word-break: break-word;
  }
  .info-table tr:last-child td {
    border-bottom: none;
  }
  .info-table td.key {
    width: 31%;
    border-right: 1px solid #000000;
    font-weight: 500;
    white-space: nowrap;
  }
  .info-table td.val {
    width: 69%;
  }
  .val-center {
    text-align: center;
  }
  .val-address {
    text-align: center;
    font-weight: 700;
    font-size: 7.8pt;
  }
  .val-phone {
    text-align: center;
    font-weight: 800;
    font-size: 8.4pt;
    letter-spacing: 0.2px;
  }
  .val-total {
    text-align: center;
    font-weight: 800;
    font-size: 8.3pt;
  }
`;

function buildReceiptCardHtml(order: Order, printedBy?: string): string {
  const qrUrl = order.qr_code_image
    ? new URL(order.qr_code_image, window.location.origin).href
    : "";

  const addressParts = [
    order.delivery_region,
    order.delivery_city && order.delivery_city !== "Markaz / Boshqa"
      ? order.delivery_city
      : "",
    order.delivery_address,
    order.delivery_landmark,
  ].filter(Boolean);
  const addressText = Array.from(new Set(addressParts)).join(", ");

  const phoneText = order.customer_phone_secondary
    ? `${order.customer_phone} / ${order.customer_phone_secondary}`
    : order.customer_phone;

  const itemsHtml =
    order.items && order.items.length > 0
      ? order.items
          .map(
            (item) =>
              `<div>${escapeHtml(item.product_name_snapshot)} x ${
                item.quantity
              } = ${escapeHtml(formatCompactNum(item.total_price_snapshot))} so'm${
                item.barcode_code
                  ? `<div style="font-size:6.2pt;font-family:monospace;letter-spacing:0.4px;margin-top:0.3mm;">Kod: ${escapeHtml(
                      item.barcode_code
                    )}</div>`
                  : ""
              }</div>`
          )
          .join("")
      : `<div>${order.items_count} dona mahsulot</div>`;

  const operatorDisplay =
    (printedBy || "").trim() ||
    order.history?.[0]?.changed_by_name ||
    order.courier_name ||
    "RivoMall";

  const orderIdDisplay = order.order_number.replace(/^RM-/i, "");

  return `
  <div class="sheet">
    <div class="left-col">
      <div class="brand">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 7C5 4.23858 8.13401 2 12 2C15.866 2 19 4.23858 19 7H5Z" fill="#000000"/>
          <path d="M3 9H21L19.6 20.2C19.48 21.22 18.61 22 17.58 22H6.42C5.39 22 4.52 21.22 4.4 20.2L3 9Z" fill="#000000"/>
        </svg>
        <div class="brand-text">
          <div class="brand-title">RIVOMALL</div>
          <div class="brand-sub">MARKET</div>
        </div>
      </div>

      <div class="qr-wrap">
        ${
          qrUrl
            ? `<img src="${escapeHtml(qrUrl)}" alt="QR" />`
            : `<div class="qr-fallback">#${escapeHtml(order.order_number)}</div>`
        }
      </div>

      <div class="site-url">RivoMall.uz</div>

      <div class="left-totals">
        <div>Mahsulot : ${escapeHtml(formatCompactNum(order.total_products_amount))}</div>
        <div>Yetkazish : ${escapeHtml(formatCompactNum(order.delivery_fee))}</div>
        <div class="grand">Jami: ${escapeHtml(formatCompactNum(order.final_amount))} so'm</div>
      </div>
    </div>

    <div class="right-col">
      <div class="top-row">
        <div class="top-id">ID: ${escapeHtml(orderIdDisplay)}</div>
        <div class="top-date">${escapeHtml(formatCompactDateTime(order.created_at))}</div>
      </div>
      <table class="info-table">
        <tr>
          <td class="key">F.I.O:</td>
          <td class="val">${escapeHtml(order.customer_name)}</td>
        </tr>
        <tr>
          <td class="key">Manzil:</td>
          <td class="val val-address">${escapeHtml(addressText || order.delivery_address)}</td>
        </tr>
        <tr>
          <td class="key">Mahsulot:</td>
          <td class="val">${itemsHtml}</td>
        </tr>
        <tr>
          <td class="key">Izoh:</td>
          <td class="val">${escapeHtml(order.notes || "—")}</td>
        </tr>
        <tr>
          <td class="key">Telefon:</td>
          <td class="val val-phone">${escapeHtml(phoneText)}</td>
        </tr>
        <tr>
          <td class="key">Jami:</td>
          <td class="val val-total">${escapeHtml(formatCompactNum(order.final_amount))} so'm</td>
        </tr>
        <tr>
          <td class="key">Operator:</td>
          <td class="val val-center">${escapeHtml(operatorDisplay)}</td>
        </tr>
      </table>
    </div>
  </div>`;
}

function printHtmlDocument(html: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }

  let printed = false;
  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      if (iframe.contentWindow) {
        iframe.contentWindow.onafterprint = cleanup;
      }
      window.setTimeout(cleanup, 60000);
    }
  };

  doc.open();
  doc.write(html);
  doc.close();

  const images = Array.from(doc.images || []);
  if (images.length === 0) {
    window.setTimeout(triggerPrint, 100);
    return;
  }

  let pending = images.length;
  const onImageSettled = () => {
    pending -= 1;
    if (pending <= 0) {
      window.setTimeout(triggerPrint, 100);
    }
  };

  images.forEach((img) => {
    if (img.complete) {
      onImageSettled();
    } else {
      img.addEventListener("load", onImageSettled, { once: true });
      img.addEventListener("error", onImageSettled, { once: true });
    }
  });

  window.setTimeout(triggerPrint, 2500);
}

export function printOrderReceipt(
  order: Order,
  printedBy?: string,
  onStatusUpdated?: () => void
): void {
  // Automatically mark order as PREPARING once its receipt is printed
  if (
    typeof window !== "undefined" &&
    (order.status === "NEW" || order.status === "CONFIRMED")
  ) {
    import("@/lib/api")
      .then(({ apiRequest }) =>
        apiRequest("/orders/admin/mark-printed/", {
          method: "POST",
          body: { order_ids: [order.id] },
        })
      )
      .then(() => onStatusUpdated?.())
      .catch(() => {
        // Never block printing if background status update fails
      });
  }

  const html = `<!DOCTYPE html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <title>Chek #${escapeHtml(order.order_number)}</title>
  <style>
    @page {
      size: 105mm 68mm;
      margin: 2.5mm;
    }
    ${SHARED_SHEET_CSS}
  </style>
</head>
<body>
  ${buildReceiptCardHtml(order, printedBy)}
</body>
</html>`;

  printHtmlDocument(html);
}

export interface BatchPrintOptions {
  printedBy?: string;
  layout?: ReceiptPrintLayout;
  title?: string;
  onStatusUpdated?: () => void;
}

export function printBatchOrderReceipts(
  orders: Order[],
  options: BatchPrintOptions = {}
): void {
  if (!orders || orders.length === 0) return;

  const {
    printedBy,
    layout = "thermal",
    title = "Buyurtmalar cheki",
    onStatusUpdated,
  } = options;

  // Automatically transition any NEW/CONFIRMED printed orders to PREPARING
  const toPrepareIds = orders
    .filter((o) => o.status === "NEW" || o.status === "CONFIRMED")
    .map((o) => o.id);
  if (typeof window !== "undefined" && toPrepareIds.length > 0) {
    import("@/lib/api")
      .then(({ apiRequest }) =>
        apiRequest("/orders/admin/mark-printed/", {
          method: "POST",
          body: { order_ids: toPrepareIds },
        })
      )
      .then(() => onStatusUpdated?.())
      .catch(() => {
        // Never block printing if background status update fails
      });
  }

  const layoutCss =
    layout === "a4"
      ? `
    @page {
      size: A4 portrait;
      margin: 6mm;
    }
    .batch-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 9pt;
      font-weight: 700;
      padding: 0 0 3mm;
      margin-bottom: 3mm;
      border-bottom: 1px dashed #9ca3af;
    }
    .batch-grid {
      display: grid;
      grid-template-columns: repeat(2, 96mm);
      gap: 4mm;
      justify-content: center;
    }
    .batch-grid .sheet {
      width: 96mm;
      min-height: 58mm;
    }
  `
      : `
    @page {
      size: 105mm 68mm;
      margin: 2.5mm;
    }
    .batch-header {
      display: none;
    }
    .thermal-item {
      page-break-after: always;
      break-after: page;
    }
    .thermal-item:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  `;

  const cardsHtml = orders
    .map((ord) =>
      layout === "thermal"
        ? `<div class="thermal-item">${buildReceiptCardHtml(ord, printedBy)}</div>`
        : buildReceiptCardHtml(ord, printedBy)
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} (${orders.length} ta)</title>
  <style>
    ${SHARED_SHEET_CSS}
    ${layoutCss}
  </style>
</head>
<body>
  <div class="batch-header">
    <span>${escapeHtml(title)}</span>
    <span>Jami: ${orders.length} ta chek</span>
  </div>
  <div class="${layout === "a4" ? "batch-grid" : "thermal-list"}">
    ${cardsHtml}
  </div>
</body>
</html>`;

  printHtmlDocument(html);
}
