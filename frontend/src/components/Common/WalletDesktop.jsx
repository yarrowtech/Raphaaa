import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight, FiClock, FiEye, FiEyeOff, FiGift, FiHome, FiList, FiPlus, FiShoppingBag } from "react-icons/fi";
import { LuWallet } from "react-icons/lu";

const PRESETS = [500, 1000, 2000, 5000];
const MIN = 10;
const MAX = 100000;
const RECENT = 5;

const rupees = (n, decimals = 2) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/* A ledger entry -> how its row looks. */
const describe = ({ type, refType, refId, note }) => {
  if (type === "expire") return { title: "Credit Expired", detail: "This credit was not used in time", Icon: FiClock, tone: "bg-gray-100 text-gray-500", amount: "text-gray-500", sign: "-" };
  if (type === "redeem") {
    const orderId = note?.match(/order (\S+)$/)?.[1];
    return { title: "Order Payment", detail: orderId ? `Order ID: #${orderId.replace(/^#/, "")}` : note, Icon: FiShoppingBag, tone: "bg-red-50 text-red-600", amount: "text-red-600", sign: "-" };
  }
  const credit = { tone: "bg-green-50 text-green-600", amount: "text-green-600", sign: "+" };
  if (refType === "topup") return { ...credit, title: "Money Added to Wallet", detail: `Via Razorpay · Transaction ID: ${refId}`, Icon: FiPlus };
  return { ...credit, title: refType?.startsWith("referral") ? "Referral Bonus" : "Credit Added", detail: note, Icon: FiGift };
};

/* Laptop / desktop wallet: balance, transactions and Razorpay top-up. onAdd(amount) opens Razorpay. */
const WalletDesktop = ({ balance, ledger, loading, adding, onAdd }) => {
  const [hidden, setHidden] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [amount, setAmount] = useState("1000");
  const value = Number(amount);
  const valid = value >= MIN && value <= MAX;
  const failed = !loading && balance === null;
  const money = hidden ? "₹••••" : balance === null ? "—" : rupees(balance);
  const rows = showAll ? ledger : ledger.slice(0, RECENT);

  return (
    <div className="text-[#17181A]">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
        <Link to="/" className="flex items-center gap-1.5 hover:text-sky-600"><FiHome /> Home</Link> ›
        <Link to="/profile" className="hover:text-sky-600">My Account</Link> ›
        <span className="text-[#17181A]">RAPHAAA Wallet</span>
      </nav>
      <div className="mt-3 flex items-center gap-3">
        <LuWallet className="text-[28px] text-sky-600" />
        <div>
          <h1 className="text-xl font-extrabold leading-tight">RAPHAAA Wallet</h1>
          <p className="text-[13px] text-gray-600">Your prepaid balance and transactions – all in one place.</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_300px] items-start gap-4">
        <div className="space-y-4">
          <section aria-label="Wallet balance" className="flex items-center justify-between rounded-lg bg-linear-to-r from-sky-600 to-sky-500 px-5 py-4 text-white">
            <div>
              <p className="flex items-center gap-2 text-[13px]">Wallet Balance
                <button type="button" onClick={() => setHidden(!hidden)} aria-label={hidden ? "Show balance" : "Hide balance"} className="rounded p-0.5 text-base hover:bg-white/20">{hidden ? <FiEyeOff /> : <FiEye />}</button>
              </p>
              <p className="mt-0.5 text-[26px] font-extrabold leading-tight">{money}</p>
              <p className="mt-2 inline-block rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-green-700">Usable Balance: {money}</p>
            </div>
            <LuWallet aria-hidden="true" className="text-[64px] text-white/40" />
          </section>

          <section className="rounded-lg border border-gray-200">
            <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-2.5">
              <FiList className="text-base text-sky-600" />
              <h2 className="flex-1 text-sm font-bold">{showAll ? "All Transactions" : "Recent Transactions"}</h2>
              {ledger.length > RECENT && <button type="button" onClick={() => setShowAll(!showAll)} className="flex items-center gap-1 text-xs font-bold text-sky-600 hover:underline">{showAll ? "Show Less" : <>View All <FiArrowRight /></>}</button>}
            </div>
            {rows.length === 0 && <p className="py-10 text-center text-[13px] text-gray-500">{loading ? "Loading your wallet…" : failed ? "We couldn't load your wallet. Please refresh the page." : "No transactions yet."}</p>}
            <ul className="divide-y divide-gray-100 px-4">
              {rows.map((entry) => {
                const { title, detail, Icon, tone, amount: color, sign } = describe(entry);
                return (
                  <li key={entry._id} className="flex items-center gap-3 py-2.5">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm ${tone}`}><Icon /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold">{title}</p>
                      <p className="break-words text-[11px] text-gray-500">{detail}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-[13px] font-bold ${color}`}>{sign} {rupees(entry.amount)}</p>
                      <p className="text-[11px] text-gray-500">{when(entry.createdAt)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); if (valid && !adding) onAdd(value); }} className="rounded-lg border border-gray-200 p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold"><LuWallet className="text-base text-sky-600" /> Add Money to Wallet</h2>
          <label htmlFor="wallet-amount" className="mt-3 block text-xs font-semibold">Enter Amount</label>
          <div className="mt-1.5 grid grid-cols-4 gap-2">
            {PRESETS.map((p) => (
              <button key={p} type="button" aria-pressed={value === p} onClick={() => setAmount(String(p))} className={`h-8 rounded-md border text-xs font-semibold ${value === p ? "border-sky-500 bg-sky-50 text-sky-600" : "border-gray-300 hover:border-sky-500"}`}>{rupees(p, 0)}</button>
            ))}
          </div>
          <div className="mt-2.5 flex h-9 items-center rounded-md border border-gray-300 px-3 text-[13px] focus-within:border-sky-500">
            <span aria-hidden="true" className="mr-2">₹</span>
            <input id="wallet-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 6))} className="w-full bg-transparent outline-none" />
          </div>
          <p className={`mt-1 text-[11px] ${amount && !valid ? "text-red-600" : "text-gray-500"}`}>Min ₹10 · Max ₹1,00,000</p>
          <button type="submit" disabled={!valid || adding} className="mt-2.5 h-9 w-full rounded-md bg-sky-500 text-xs font-bold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50">{adding ? "Processing…" : valid ? `Add ${rupees(value, 0)} to Wallet` : "Add Money to Wallet"}</button>
          <p className="mt-2 text-center text-[11px] text-gray-500">Secure payment by Razorpay</p>
        </form>
      </div>
    </div>
  );
};

export default WalletDesktop;
