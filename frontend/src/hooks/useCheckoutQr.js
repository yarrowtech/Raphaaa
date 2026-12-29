import { useEffect, useRef, useState } from "react";
import axios from "axios";

const URL = `${import.meta.env.VITE_BACKEND_URL}/api/paymentRoutes/qr`;
const POLL_MS = 4000;
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("userToken")}` });

/* The payment QR in the checkout modal. `orderKey` identifies what is being
   bought (empty while it can't be paid yet): a new one loads a new QR.
   `onPaid(orderId)` runs once Razorpay confirms the payment. */
export default function useCheckoutQr({ orderKey, getOrder, onPaid }) {
  const [qr, setQr] = useState({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({});
  latest.current = { getOrder, onPaid };

  useEffect(() => {
    if (!orderKey) { setQr({ status: "idle" }); return undefined; }
    let alive = true;
    let retry;
    setQr({ status: "loading" });
    const load = () =>
      axios
        .post(URL, latest.current.getOrder(), { headers: headers() })
        .then(({ data }) => {
          if (!alive) return;
          if (data.status === "paid") latest.current.onPaid(data.orderId);
          // A payment for the previous QR is just being confirmed.
          else if (!data.image) retry = setTimeout(load, POLL_MS);
          else setQr({ ...data, status: "open" });
        })
        .catch(() => { if (alive) setQr({ status: "error" }); });
    // Wait for quick changes (quantity, coupon, note) to settle.
    const timer = setTimeout(load, 900);
    return () => { alive = false; clearTimeout(timer); clearTimeout(retry); };
  }, [orderKey, attempt]);

  const id = qr.status === "open" ? qr.id : "";
  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    let timer;
    const check = async () => {
      try {
        const { data } = await axios.get(`${URL}/${id}`, { headers: headers() });
        if (!alive) return;
        if (data.status === "paid") { latest.current.onPaid(data.orderId); return; }
        if (data.status === "closed") { setQr({ status: "expired" }); return; }
      } catch { /* try again on the next round */ }
      if (alive) timer = setTimeout(check, POLL_MS);
    };
    timer = setTimeout(check, POLL_MS);
    return () => { alive = false; clearTimeout(timer); };
  }, [id]);

  return {
    ...qr,
    reload: () => setAttempt((n) => n + 1),
    // The order was placed another way: this QR must not be payable any more.
    cancel: () => { if (id) axios.post(`${URL}/${id}/close`, {}, { headers: headers() }).catch(() => {}); },
  };
}
