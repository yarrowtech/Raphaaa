import { useEffect, useRef, useState } from "react";
import axios from "axios";

const URL = `${import.meta.env.VITE_BACKEND_URL}/api/paymentRoutes/qr`;
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("userToken")}` });

/* UPI in the checkout modal. `start()` prepares a payment, which Checkout then
   opens in Razorpay's popup (status "open"). Our server places the order once
   Razorpay confirms the payment, even if this page is closed by then.
   Status: idle → loading → open → confirming, or back to idle when dismissed. */
export default function useUpiPayment({ getOrder, onPaid, onError }) {
  const [state, setState] = useState({ status: "idle" });
  const latest = useRef({});
  latest.current = { getOrder, onPaid, onError };
  const { status, id = "" } = state;

  useEffect(() => {
    if (status !== "loading") return undefined;
    let alive = true;
    let retry;
    const load = () =>
      axios
        .post(URL, latest.current.getOrder(), { headers: headers() })
        .then(({ data }) => {
          if (!alive) return;
          if (data.status === "paid") latest.current.onPaid(data.orderId);
          // An earlier payment is just being confirmed.
          else if (!data.razorpayOrderId) retry = setTimeout(load, 3000);
          else setState({ ...data, status: "open" });
        })
        .catch((err) => {
          if (!alive) return;
          setState({ status: "idle" });
          latest.current.onError(err?.response?.data?.message);
        });
    load();
    return () => { alive = false; clearTimeout(retry); };
  }, [status]);

  /* Razorpay tells the page when it is paid (`confirming`). The slow check is a
     backup, and also covers a scan that is paid after the popup was closed. */
  const confirming = status === "confirming";
  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    let timer;
    const every = confirming ? 2500 : 20000;
    const check = async () => {
      try {
        const { data } = await axios.get(`${URL}/${id}`, { headers: headers() });
        if (alive && data.status === "paid") { latest.current.onPaid(data.orderId); return; }
      } catch { /* try again on the next round */ }
      if (alive) timer = setTimeout(check, every);
    };
    timer = setTimeout(check, confirming ? 0 : every);
    return () => { alive = false; clearTimeout(timer); };
  }, [id, confirming]);

  const idRef = useRef("");
  idRef.current = id;
  return {
    ...state,
    start: () => setState({ status: "loading" }),
    confirm: () => setState((s) => ({ ...s, status: "confirming" })),
    dismiss: () => setState((s) => (s.status === "open" ? { ...s, status: "idle" } : s)),
    // The order was placed another way: stop accepting this payment.
    cancel: () => { if (idRef.current) axios.post(`${URL}/${idRef.current}/close`, {}, { headers: headers() }).catch(() => {}); },
  };
}
