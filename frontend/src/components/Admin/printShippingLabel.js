import JsBarcode from "jsbarcode";

// Seller / return address printed on every label.
const SELLER = {
  name: "Raphaaa - By CitiMart",
  address: "Esplanade, Kolkata, West Bengal, India",
  phone: "+91 99323 63636",
  web: "www.raphaaa.com",
};

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const barcodeSvg = (value, height = 50) => {
  if (!value) return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, String(value), {
      format: "CODE128",
      height,
      width: 1.6,
      fontSize: 13,
      margin: 0,
      displayValue: true,
    });
    return svg.outerHTML;
  } catch {
    return `<div class="mono">${esc(value)}</div>`;
  }
};

const labelHtml = (order) => {
  const ship = order.shippingAddress || {};
  const sr = order.shiprocket || {};
  const orderId = order.orderId || order._id;
  const awb = sr.awbCode || "";
  const isCOD = /cod|cash/i.test(order.paymentMethod || "") && !order.isPaid;
  const name =
    order.attribution?.customerName || order.user?.name || order.guestName || "Customer";
  const date = new Date(order.createdAt).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const items = order.orderItems || [];
  const qty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);

  return `
  <section class="label">
    <div class="row top">
      <div class="brand">${esc(SELLER.name)}</div>
      <div class="pay ${isCOD ? "cod" : ""}">
        ${isCOD ? `COD<br><small>Collect ${inr(order.totalPrice)}</small>` : "PREPAID"}
      </div>
    </div>

    <div class="row">
      <div class="cell grow">
        <div class="h">Courier</div>
        <div class="big">${esc(sr.courierName || "—")}</div>
      </div>
      <div class="cell">
        <div class="h">Order Date</div>
        <div>${esc(date)}</div>
      </div>
    </div>

    <div class="cell center">
      <div class="h">AWB No.</div>
      ${awb ? barcodeSvg(awb, 60) : `<div class="warn">AWB not assigned yet</div>`}
    </div>

    <div class="cell">
      <div class="h">Deliver To</div>
      <div class="big">${esc(name)}</div>
      <div>${esc(ship.address)}</div>
      <div>${esc(ship.city)}${ship.country ? `, ${esc(ship.country)}` : ""}</div>
      <div class="pin">PIN: ${esc(ship.postalCode)}</div>
      <div>Phone: ${esc(ship.phone)}</div>
    </div>

    <div class="cell center">
      <div class="h">Order ID</div>
      ${barcodeSvg(orderId, 40)}
    </div>

    <table>
      <thead><tr><th>Item</th><th>Size</th><th>Qty</th><th>Amount</th></tr></thead>
      <tbody>
        ${items
          .map(
            (i) => `<tr>
              <td>${esc(i.name)}${i.color ? ` (${esc(i.color)})` : ""}</td>
              <td>${esc(i.size || "-")}</td>
              <td>${esc(i.quantity)}</td>
              <td>${inr(Number(i.price) * Number(i.quantity))}</td>
            </tr>`
          )
          .join("")}
      </tbody>
      <tfoot><tr><td colspan="2">Total (${qty} item${qty !== 1 ? "s" : ""})</td><td></td><td>${inr(order.totalPrice)}</td></tr></tfoot>
    </table>

    <div class="cell small">
      <div class="h">If undelivered, return to</div>
      <div><b>${esc(SELLER.name)}</b>, ${esc(SELLER.address)}</div>
      <div>Phone: ${esc(SELLER.phone)} · ${esc(SELLER.web)}</div>
    </div>
  </section>`;
};

/** Opens a print window with 4x6" shipping labels for the given order(s). */
export const printShippingLabel = (orders) => {
  const list = Array.isArray(orders) ? orders : [orders];
  const win = window.open("", "_blank", "width=520,height=800");
  if (!win) {
    alert("Please allow pop-ups to print the shipping label.");
    return;
  }
  win.document.write(`<!DOCTYPE html><html><head><title>Shipping Label</title>
  <style>
    @page { size: 4in 6in; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; }
    .label { width: 4in; height: 6in; padding: 6px; border: 2px solid #000; page-break-after: always; overflow: hidden; display: flex; flex-direction: column; }
    .row { display: flex; border-bottom: 1px solid #000; }
    .top { align-items: center; justify-content: space-between; padding-bottom: 4px; }
    .brand { font-size: 15px; font-weight: 800; }
    .pay { border: 2px solid #000; padding: 3px 8px; font-weight: 800; font-size: 14px; text-align: center; line-height: 1.1; }
    .pay.cod { background: #000; color: #fff; }
    .pay small { font-size: 10px; }
    .cell { padding: 4px 2px; border-bottom: 1px solid #000; }
    .row .cell { border-bottom: 0; }
    .row .cell + .cell { border-left: 1px solid #000; padding-left: 6px; }
    .grow { flex: 1; }
    .center { text-align: center; }
    .center svg { max-width: 100%; }
    .h { font-size: 9px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px; }
    .big { font-size: 13px; font-weight: 800; }
    .pin { font-size: 14px; font-weight: 800; margin: 2px 0; }
    .warn { font-weight: 700; padding: 10px 0; }
    .mono { font-family: monospace; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5px; border-bottom: 1px solid #000; }
    th, td { text-align: left; padding: 2px; border-bottom: 1px dotted #999; }
    th:nth-child(n+2), td:nth-child(n+2) { text-align: right; white-space: nowrap; }
    tfoot td { font-weight: 800; border-bottom: 0; }
    .small { font-size: 9px; border-bottom: 0; margin-top: auto; }
  </style></head><body>
  ${list.map(labelHtml).join("")}
  <script>window.onload = () => { window.focus(); window.print(); };</script>
  </body></html>`);
  win.document.close();
};
