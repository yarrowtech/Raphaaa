import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FiCheck, FiCheckCircle, FiCreditCard, FiDownload, FiFileText, FiHeadphones, FiMapPin, FiPackage, FiPhone, FiRefreshCw, FiShoppingBag, FiTruck, FiX, FiXCircle } from "react-icons/fi";
import { fetchMyReturnRequests } from "../../redux/slices/orderSlice";
import { courierOf } from "../../utils/courier";
import { isDelivered, rupees, shortDate, statusLabel, STOPPED } from "../../utils/orderStatus";
import AccountPageLayout from "./AccountPageLayout";
import OrderProgress from "./OrderProgress";
import { BackToOrders, CopyButton, OrderItem } from "./OrderParts";
import { StoppedNote } from "./OrderStatus";
import ReturnRequestModal from "./ReturnRequestModal";
import ReturnStatus from "./ReturnStatus";
import { canAskReturn, returnsOf } from "../../utils/returns";

const CARD = "rounded-lg border border-gray-200 bg-white px-4";
const ACTION = "inline-flex h-9 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-sky-500 bg-white px-3 text-xs font-bold text-sky-600 hover:bg-sky-50 disabled:opacity-60";
const day = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const Title = ({ icon: Icon, children }) => (
  <h2 className="flex items-center gap-2 border-b border-gray-100 py-2.5 text-[13px] font-bold"><Icon className="text-base text-sky-600" /> {children}</h2>
);
const Row = ({ label, children, className = "" }) => (
  <div className="flex justify-between gap-4"><dt className="shrink-0 text-gray-600">{label}</dt><dd className={`min-w-0 break-words text-right font-semibold ${className}`}>{children}</dd></div>
);

/* What the customer paid, worked out the same way as on the invoice. */
const summaryOf = (order) => {
  const sum = (price) => order.orderItems.reduce((n, it) => n + price(it) * it.quantity, 0);
  const subtotal = sum((it) => it.price);
  const mrp = sum((it) => Math.max(Number(it.productId?.price || 0), it.price));
  const coupon = Number(order.couponSnapshot?.totalDiscount || 0);
  const wallet = Number(order.walletApplied || 0);
  const rest = Math.round((order.totalPrice + wallet + coupon - subtotal) * 100) / 100;
  // Old orders did not save their discount, so what is missing is shown as one.
  return { mrp, discount: mrp - subtotal + Math.max(0, -rest), coupon, wallet, shipping: Math.max(0, rest), total: order.totalPrice + wallet };
};

/* Laptop / desktop view of /order/:id, inside the account layout. */
const OrderDetailsDesktop = ({ order, onCancel, onInvoice, invoiceBusy }) => {
  const dispatch = useDispatch();
  const { user } = useSelector((s) => s.auth);
  const { returnRequests } = useSelector((s) => s.orders);
  const [returning, setReturning] = useState(false);
  useEffect(() => { dispatch(fetchMyReturnRequests()); }, [dispatch]);

  const courier = courierOf(order);
  const delivered = isDelivered(order);
  const stopped = STOPPED.includes(order.status);
  const items = order.orderItems || [];
  const count = items.reduce((n, it) => n + it.quantity, 0);
  const address = order.shippingAddress || {};
  const bill = summaryOf(order);
  const cod = order.paymentMethod === "cash_on_delivery";
  const free = order.paymentMethod === "Replacement";
  const byWallet = order.paymentMethod === "Wallet";
  const method = cod ? "Cash on Delivery" : free ? "Free replacement" : byWallet ? "Wallet" : "Online";
  const transaction = order.paymentResult?.id;
  const requests = returnsOf(order, returnRequests);

  const StatusIcon = delivered ? FiCheck : stopped ? FiX : ["Processing", "Packed", "Transfer", "Pickup Scheduled"].includes(order.status) ? FiPackage : FiTruck;
  const note = delivered ? (order.deliveredAt ? `on ${shortDate(order.deliveredAt, "numeric")}` : "")
    : stopped ? ""
    : courier.expected ? `Expected by ${day(courier.expected)}` : "Delivery date will show here soon";

  return (
    <AccountPageLayout user={user} title="Order Details">
      <div className="mt-3 flex items-center gap-3">
        <BackToOrders />
        <div className="flex-1">
          <h1 className="text-xl font-extrabold leading-tight">Order Details</h1>
          <p className="text-[13px] text-gray-600">Complete information about your order #{order.orderId}</p>
        </div>
        <div className="text-right text-xs">
          <p className="flex items-center justify-end gap-2">Order ID: <strong className="text-[13px]">#{order.orderId}</strong> <CopyButton text={order.orderId} label="Order ID" /></p>
          <p className="mt-0.5 text-[11px] text-gray-600">Placed on: {shortDate(order.createdAt, "numeric")}</p>
        </div>
      </div>

      <section aria-label="Order status" className="mt-4 flex overflow-hidden rounded-lg border border-gray-200">
        <div className={`flex w-60 shrink-0 items-center gap-3 px-4 py-4 ${stopped ? "bg-red-50" : "bg-green-50"}`}>
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl ${stopped ? "bg-red-100 text-red-600" : "bg-green-200/70 text-green-700"}`}><StatusIcon /></span>
          <div>
            <p className="text-[15px] font-extrabold leading-tight">{delivered ? "Delivered" : statusLabel(order.status)}</p>
            {note && <p className="mt-0.5 text-[11px] text-gray-700">{note}</p>}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 items-center px-3 py-4">
          {stopped ? <StoppedNote order={order} /> : <OrderProgress order={order} showPacked expected={courier.expected ? day(courier.expected) : ""} />}
        </div>
      </section>

      {requests.length > 0 && <div className="mt-3 space-y-3">{requests.map((r) => <ReturnStatus key={r._id} request={r} />)}</div>}

      <div className="mt-3 grid grid-cols-3 items-start gap-3">
        <div className="col-span-2 space-y-3">
          <section className={CARD}>
            <Title icon={FiShoppingBag}>Items in this Order ({count})</Title>
            <ul className="divide-y divide-gray-100">{items.map((it, i) => <OrderItem key={i} item={it} showTotal />)}</ul>
          </section>
          <div className="grid grid-cols-2 gap-3">
            <section className={CARD}>
              <Title icon={FiMapPin}>Delivery Address</Title>
              <div className="space-y-1 py-2.5 text-xs text-gray-600">
                <p className="font-bold text-[#17181A]">{order.user?.name || order.guestName}</p>
                <p className="break-words">{address.address}</p>
                <p>{address.city} - {address.postalCode}, {address.country}</p>
                {address.phone && <p className="flex items-center gap-1.5 pt-1"><FiPhone /> +91 {String(address.phone).replace(/^\+?91(?=\d{10}$)/, "")}</p>}
              </div>
            </section>
            <section className={CARD}>
              <Title icon={FiCreditCard}>Payment Details</Title>
              <dl className="space-y-1.5 py-2.5 text-xs">
                <Row label="Payment Method">{method}</Row>
                <Row label="Payment Status" className={order.isPaid ? "text-green-700" : "text-amber-700"}>{order.isPaid ? "Paid ✓" : "Not paid"}</Row>
                {order.isPaid && order.paidAt && <Row label="Paid On">{shortDate(order.paidAt, "numeric")}</Row>}
                {transaction && <Row label="Transaction ID" className="break-all">{transaction}</Row>}
              </dl>
            </section>
          </div>
        </div>

        <section className={CARD}>
          <Title icon={FiFileText}>Order Summary</Title>
          <dl className="space-y-2 py-2.5 text-xs">
            <Row label={`Item Total (${count} item${count > 1 ? "s" : ""})`}>{rupees(bill.mrp)}</Row>
            {bill.discount > 0 && <Row label="Discount" className="text-red-600">-{rupees(bill.discount)}</Row>}
            {bill.coupon > 0 && <Row label="Coupon Discount" className="text-red-600">-{rupees(bill.coupon)}</Row>}
            <Row label="Shipping" className={bill.shipping ? "" : "text-green-700"}>{bill.shipping ? rupees(bill.shipping) : "Free"}</Row>
          </dl>
          <p className="flex justify-between border-t border-gray-200 py-2.5 text-[15px] font-extrabold"><span>{order.isPaid ? "Total Paid" : "Order Total"}</span><span>{rupees(bill.total)}</span></p>
          {bill.wallet > 0 && !byWallet && (
            <dl className="space-y-2 pb-2.5 text-xs">
              <Row label="From Wallet">{rupees(bill.wallet)}</Row>
              <Row label={cod ? (order.isPaid ? "Paid on Delivery" : "To Pay on Delivery") : order.isPaid ? "Paid Online" : "To Pay Online"}>{rupees(order.totalPrice)}</Row>
            </dl>
          )}
          <div className={`mb-3 flex items-center gap-2.5 rounded-md px-3 py-2 ${order.isPaid ? "bg-green-50" : "bg-sky-50"}`}>
            {order.isPaid ? <FiCheckCircle className="shrink-0 text-lg text-green-700" /> : <FiCreditCard className="shrink-0 text-lg text-sky-600" />}
            <div className="min-w-0 text-[11px] text-gray-600">
              <p className="text-xs font-bold text-[#17181A]">{order.isPaid ? (cod ? "Paid (Cash on Delivery)" : free ? method : byWallet ? "Paid from Wallet" : "Paid Online") : method}</p>
              {order.isPaid ? transaction && <p className="break-all">Transaction ID: {transaction}</p>
                : <p>{stopped ? "No payment was taken" : cod && !delivered ? "Pay when your order arrives" : "Payment is pending"}</p>}
            </div>
          </div>
        </section>
      </div>

      <div className="mt-3 flex gap-3 rounded-lg bg-gray-50 p-2.5">
        {!delivered && !stopped && <Link to={`/track/${order._id}`} className={ACTION}><FiTruck /> Track Order</Link>}
        <button type="button" disabled={invoiceBusy} onClick={onInvoice} className={ACTION}><FiDownload /> {invoiceBusy ? "Preparing…" : "Download Invoice"}</button>
        {canAskReturn(order, returnRequests) && <button type="button" onClick={() => setReturning(true)} className={ACTION}><FiRefreshCw /> Return / Exchange</button>}
        {onCancel && <button type="button" onClick={onCancel} className={ACTION}><FiXCircle /> Cancel Order</button>}
        <Link to="/profile?tab=complaint" className={ACTION}><FiHeadphones /> Need Help? Contact Support</Link>
      </div>
      {returning && <ReturnRequestModal order={order} onClose={() => setReturning(false)} />}
    </AccountPageLayout>
  );
};

export default OrderDetailsDesktop;
