import React, { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { FaSearch, FaBoxOpen, FaChevronDown, FaChevronUp } from "react-icons/fa";

const BACKEND = import.meta.env.VITE_BACKEND_URL;
const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem("userToken")}` });

const STATUS_BADGE = {
  open:   "bg-amber-50 text-amber-700 border border-amber-200",
  ready:  "bg-emerald-50 text-emerald-700 border border-emerald-200",
  closed: "bg-gray-100 text-gray-500 border border-gray-200",
};

const AdminPrebookings = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [limitDrafts, setLimitDrafts] = useState({}); // productId -> draft limit while adding

  const [expandedId, setExpandedId] = useState(null);
  const [bookers, setBookers] = useState({}); // productId -> [bookings]
  const [busyId, setBusyId] = useState(null);

  const [expandedHistoryId, setExpandedHistoryId] = useState(null);
  const [history, setHistory] = useState({}); // productId -> [{ round, firstBookedAt, readyAt, bookers }]

  const [view, setView] = useState("bookings"); // bookings | products
  const [activeBookings, setActiveBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(true);
  const [bookingQuery, setBookingQuery] = useState("");
  const [bookingStatus, setBookingStatus] = useState("all");
  const [confirmReady, setConfirmReady] = useState(null); // product awaiting "mark ready" confirmation

  const loadActiveBookings = async () => {
    setBookingsLoading(true);
    try {
      const { data } = await axios.get(`${BACKEND}/api/prebookings/admin/bookings`, { headers: authHeader() });
      setActiveBookings(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load active prebookings");
    } finally {
      setBookingsLoading(false);
    }
  };

  const loadPrebookingProducts = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${BACKEND}/api/prebookings/admin/products`, {
        headers: authHeader(),
      });
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load prebooking products");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPrebookingProducts();
    loadActiveBookings();
  }, []);

  useEffect(() => {
    if (!searchTerm.trim()) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await axios.get(`${BACKEND}/api/products`, {
          params: { search: searchTerm, includeUnpublished: true, limit: 10 },
          headers: authHeader(),
        });
        const list = Array.isArray(data) ? data : data?.products || [];
        setSearchResults(list);
      } catch {
        toast.error("Search failed");
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const enablePrebooking = async (productId) => {
    const limit = Number(limitDrafts[productId] || 0);
    if (limit <= 0) {
      toast.error("Set a prebooking slot limit greater than 0");
      return;
    }
    setBusyId(productId);
    try {
      await axios.put(
        `${BACKEND}/api/prebookings/admin/config/${productId}`,
        { enabled: true, limit },
        { headers: authHeader() }
      );
      toast.success("Prebooking enabled for this product");
      setSearchTerm("");
      setSearchResults([]);
      loadPrebookingProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to enable prebooking");
    } finally {
      setBusyId(null);
    }
  };

  const updateLimit = async (productId, newLimit) => {
    setBusyId(productId);
    try {
      const { data } = await axios.put(
        `${BACKEND}/api/prebookings/admin/config/${productId}`,
        { limit: Number(newLimit) || 0 },
        { headers: authHeader() }
      );
      setProducts((prev) => prev.map((p) => (p._id === productId ? data.product : p)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update limit");
    } finally {
      setBusyId(null);
    }
  };

  const disablePrebooking = async (productId) => {
    setBusyId(productId);
    try {
      await axios.put(
        `${BACKEND}/api/prebookings/admin/config/${productId}`,
        { enabled: false },
        { headers: authHeader() }
      );
      toast.success("Prebooking disabled");
      loadPrebookingProducts();
      loadActiveBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to disable prebooking");
    } finally {
      setBusyId(null);
    }
  };

  const markReady = async (productId) => {
    setConfirmReady(null);
    setBusyId(productId);
    try {
      const { data } = await axios.post(
        `${BACKEND}/api/prebookings/admin/mark-ready/${productId}`,
        {},
        { headers: authHeader() }
      );
      toast.success(`Marked ready — ${data.notified} customer(s) notified`);
      loadPrebookingProducts();
      loadActiveBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to mark ready");
    } finally {
      setBusyId(null);
    }
  };

  const toggleBookers = async (productId) => {
    if (expandedId === productId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(productId);
    if (!bookers[productId]) {
      try {
        const { data } = await axios.get(
          `${BACKEND}/api/prebookings/admin/products/${productId}/bookings`,
          { headers: authHeader() }
        );
        setBookers((prev) => ({ ...prev, [productId]: data }));
      } catch {
        toast.error("Failed to load bookers");
      }
    }
  };

  const toggleHistory = async (productId) => {
    if (expandedHistoryId === productId) {
      setExpandedHistoryId(null);
      return;
    }
    setExpandedHistoryId(productId);
    if (!history[productId]) {
      try {
        const { data } = await axios.get(
          `${BACKEND}/api/prebookings/admin/products/${productId}/history`,
          { headers: authHeader() }
        );
        setHistory((prev) => ({ ...prev, [productId]: data }));
      } catch {
        toast.error("Failed to load prebooking history");
      }
    }
  };

  const formatDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

  const alreadyEnabledIds = new Set(products.map((p) => p._id));

  const q = bookingQuery.trim().toLowerCase();
  const filteredBookings = activeBookings.filter((b) => {
    if (bookingStatus !== "all" && b.status !== bookingStatus) return false;
    if (!q) return true;
    return [b.user?.name, b.user?.email, b.user?.mobile, b.user?.phone, b.product?.name, b.size, b.color]
      .some((v) => String(v || "").toLowerCase().includes(q));
  });
  const totalSlots = products.reduce((n, p) => n + (Number(p.prebooking?.limit) || 0), 0);
  const totalBooked = products.reduce((n, p) => n + (Number(p.prebooking?.bookedCount) || 0), 0);
  const readyCount = activeBookings.filter((b) => b.status === "ready").length;
  const contactOf = (u) => {
    const email = String(u?.email || "");
    return {
      email: /@(phone|otp)\.raphaaa/i.test(email) ? "" : email,
      phone: u?.mobile || u?.phone || "",
    };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-1">
        <FaBoxOpen className="text-violet-600" />
        <h1 className="text-2xl font-bold text-gray-800">Prebookings</h1>
      </div>
      <p className="text-sm text-gray-500 mb-8">
        Let customers reserve a product before it's in stock, with a limited number of slots.
      </p>

      {/* Add product to prebooking */}
      <div className="border border-gray-200 rounded-2xl p-5 mb-8">
        <h2 className="text-sm font-bold text-gray-700 uppercase tracking-widest mb-3">
          Add a product to prebooking
        </h2>
        <div className="relative">
          <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search products by name…"
            className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-200"
          />
        </div>

        {searching && <p className="text-xs text-gray-400 mt-2">Searching…</p>}

        {searchResults.length > 0 && (
          <div className="mt-3 space-y-2">
            {searchResults.map((p) => (
              <div
                key={p._id}
                className="flex items-center gap-3 p-3 border border-gray-100 rounded-xl"
              >
                <img
                  src={p.images?.[0]?.url || "/placeholder.png"}
                  alt={p.name}
                  className="w-12 h-12 rounded-lg object-cover bg-gray-100"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-800 truncate">{p.name}</p>
                  <p className="text-xs text-gray-400">₹{p.price}</p>
                </div>
                {alreadyEnabledIds.has(p._id) ? (
                  <span className="text-xs font-semibold text-emerald-600">Already enabled</span>
                ) : (
                  <>
                    <input
                      type="number"
                      min={1}
                      placeholder="Slot limit"
                      value={limitDrafts[p._id] || ""}
                      onChange={(e) =>
                        setLimitDrafts((prev) => ({ ...prev, [p._id]: e.target.value }))
                      }
                      className="w-24 px-2 py-1.5 text-xs border border-gray-200 rounded-lg"
                    />
                    <button
                      onClick={() => enablePrebooking(p._id)}
                      disabled={busyId === p._id}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-lg transition disabled:opacity-50"
                    >
                      Enable
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Active products", value: products.length },
          { label: "Active prebookings", value: activeBookings.length },
          { label: "Slots booked", value: `${totalBooked}/${totalSlots}` },
          { label: "Ready to buy", value: readyCount },
        ].map((st) => (
          <div key={st.label} className="rounded-2xl border border-gray-200 bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{st.label}</p>
            <p className="mt-1 text-2xl font-extrabold text-gray-900">{st.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        {[
          { key: "bookings", label: `Active Prebookings (${activeBookings.length})` },
          { key: "products", label: `Products (${products.length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setView(t.key)}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition ${
              view === t.key ? "bg-linear-to-r from-[#0284C7] to-[#4F46E5] text-white shadow" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view === "bookings" ? (
        <div className="border border-gray-200 rounded-2xl bg-white overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 p-4 border-b border-gray-100">
            <div className="relative flex-1 min-w-[220px]">
              <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
              <input
                value={bookingQuery}
                onChange={(e) => setBookingQuery(e.target.value)}
                placeholder="Search customer, phone, email or product…"
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-200"
              />
            </div>
            <div className="flex gap-1.5">
              {["all", "booked", "ready"].map((st) => (
                <button
                  key={st}
                  onClick={() => setBookingStatus(st)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold capitalize border ${
                    bookingStatus === st ? "bg-sky-50 border-sky-300 text-sky-700" : "border-gray-200 text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button onClick={loadActiveBookings} className="text-xs font-semibold text-sky-700 hover:underline">Refresh</button>
          </div>

          {bookingsLoading ? (
            <p className="p-6 text-sm text-gray-400">Loading…</p>
          ) : filteredBookings.length === 0 ? (
            <p className="p-6 text-sm text-gray-400">No active prebookings found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr className="text-left text-[11px] text-gray-500 uppercase tracking-wider">
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Colour</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3">Booked On</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((b, i) => {
                    const c = contactOf(b.user);
                    return (
                      <tr key={b._id} className="border-t border-gray-100 hover:bg-sky-50/40">
                        <td className="px-4 py-3 text-gray-400">{i + 1}</td>
                        <td className="px-4 py-3 font-semibold text-gray-800">{b.user?.name || "—"}</td>
                        <td className="px-4 py-3 text-xs text-gray-600">
                          {c.phone && <div>{c.phone}</div>}
                          {c.email && <div className="text-gray-400">{c.email}</div>}
                          {!c.phone && !c.email && "—"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <img src={b.product?.images?.[0]?.url || "/placeholder.png"} alt="" className="w-10 h-10 rounded-lg object-cover bg-gray-100" />
                            <span className="font-medium text-gray-800 line-clamp-2">{b.product?.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{b.color || "—"}</td>
                        <td className="px-4 py-3 text-gray-700">{b.size || "—"}</td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(b.createdAt)}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${
                            b.status === "ready" ? STATUS_BADGE.ready : STATUS_BADGE.open
                          }`}>
                            {b.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : products.length === 0 ? (
        <p className="text-sm text-gray-400">No products have prebooking enabled yet.</p>
      ) : (
        <div className="border border-gray-200 rounded-2xl bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr className="text-left text-[11px] text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Booked / Slots</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
          {products.map((p) => {
            const pb = p.prebooking || {};
            const badge = STATUS_BADGE[pb.status] || STATUS_BADGE.open;
            const pct = pb.limit ? Math.min(100, Math.round(((pb.bookedCount || 0) / pb.limit) * 100)) : 0;
            return (
              <React.Fragment key={p._id}>
                <tr className="border-t border-gray-100 align-middle">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3 min-w-[200px]">
                      <img src={p.images?.[0]?.url || "/placeholder.png"} alt={p.name} className="w-12 h-12 rounded-xl object-cover bg-gray-100" />
                      <div>
                        <p className="font-semibold text-gray-800">{p.name}</p>
                        <p className="text-xs text-gray-400">₹{p.discountPrice || p.price}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${badge}`}>
                      {pb.status === "ready" ? "Ready" : pb.status === "closed" ? "Closed" : "Open"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <span className="font-semibold text-gray-800">{pb.bookedCount || 0}</span>
                      <span>/</span>
                      <input
                        type="number"
                        min={pb.bookedCount || 0}
                        defaultValue={pb.limit}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== pb.limit) updateLimit(p._id, e.target.value);
                        }}
                        className="w-16 px-2 py-1 text-xs border border-gray-200 rounded-lg"
                      />
                    </div>
                    <div className="mt-1.5 h-1.5 w-28 rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full bg-linear-to-r from-[#0284C7] to-[#4F46E5]" style={{ width: `${pct}%` }} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <button onClick={() => toggleBookers(p._id)} className="flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-700">
                        Bookers {expandedId === p._id ? <FaChevronUp /> : <FaChevronDown />}
                      </button>
                      <button onClick={() => toggleHistory(p._id)} className="flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-700">
                        History {expandedHistoryId === p._id ? <FaChevronUp /> : <FaChevronDown />}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2 whitespace-nowrap">
                      {pb.status === "open" && (
                        <button
                          onClick={() => setConfirmReady(p)}
                          disabled={busyId === p._id}
                          className="px-3 py-2 text-xs font-semibold text-white bg-linear-to-r from-[#0284C7] to-[#4F46E5] rounded-full hover:opacity-90 transition disabled:opacity-50"
                        >
                          Mark Ready &amp; Notify
                        </button>
                      )}
                      <button
                        onClick={() => disablePrebooking(p._id)}
                        disabled={busyId === p._id}
                        className="px-3 py-2 text-xs font-semibold text-red-600 border border-red-200 rounded-full hover:bg-red-50 transition disabled:opacity-50"
                      >
                        Disable
                      </button>
                    </div>
                  </td>
                </tr>
                {(expandedId === p._id || expandedHistoryId === p._id) && (
                  <tr>
                    <td colSpan={5} className="p-0">
                        {expandedId === p._id && (
                          <div className="border-t border-gray-100 bg-gray-50 p-4">
                            {!bookers[p._id] ? (
                              <p className="text-xs text-gray-400">Loading bookers…</p>
                            ) : bookers[p._id].length === 0 ? (
                              <p className="text-xs text-gray-400">No one has prebooked this yet.</p>
                            ) : (
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="text-left text-gray-400 uppercase tracking-widest">
                                    <th className="py-1">Name</th>
                                    <th className="py-1">Email</th>
                                    <th className="py-1">Color</th>
                                    <th className="py-1">Size</th>
                                    <th className="py-1">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {bookers[p._id].map((b) => (
                                    <tr key={b._id} className="border-t border-gray-100">
                                      <td className="py-1.5">{b.user?.name || "—"}</td>
                                      <td className="py-1.5">{b.user?.email || "—"}</td>
                                      <td className="py-1.5">{b.color || "—"}</td>
                                      <td className="py-1.5">{b.size || "—"}</td>
                                      <td className="py-1.5 capitalize">{b.status}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}

                        {expandedHistoryId === p._id && (
                          <div className="border-t border-gray-100 bg-gray-50 p-4">
                            {!history[p._id] ? (
                              <p className="text-xs text-gray-400">Loading history…</p>
                            ) : history[p._id].length === 0 ? (
                              <p className="text-xs text-gray-400">No prebooking rounds yet.</p>
                            ) : (
                              <div className="space-y-4">
                                {history[p._id].map((r) => (
                                  <div key={r.round} className="border border-gray-200 rounded-xl bg-white p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                      <span className="text-xs font-bold text-gray-700">
                                        Round {r.round}{r.round === (p.prebooking?.round || 1) ? " (current)" : ""}
                                      </span>
                                      <span className="text-[11px] text-gray-500">
                                        Prebooked from {formatDate(r.firstBookedAt)}
                                        {" · "}
                                        {r.readyAt ? `Marked ready on ${formatDate(r.readyAt)}` : "Not yet marked ready"}
                                      </span>
                                    </div>
                                    <table className="w-full text-xs">
                                      <thead>
                                        <tr className="text-left text-gray-400 uppercase tracking-widest">
                                          <th className="py-1">Name</th>
                                          <th className="py-1">Email</th>
                                          <th className="py-1">Color</th>
                                          <th className="py-1">Size</th>
                                          <th className="py-1">Booked On</th>
                                          <th className="py-1">Status</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {r.bookers.map((b) => (
                                          <tr key={b._id} className="border-t border-gray-100">
                                            <td className="py-1.5">{b.user?.name || "—"}</td>
                                            <td className="py-1.5">{b.user?.email || "—"}</td>
                                            <td className="py-1.5">{b.color || "—"}</td>
                                            <td className="py-1.5">{b.size || "—"}</td>
                                            <td className="py-1.5">{formatDate(b.bookedAt)}</td>
                                            <td className="py-1.5 capitalize">{b.status}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
            </tbody>
          </table>
        </div>
      )}

      {confirmReady && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 p-4" onClick={() => setConfirmReady(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-900">Mark product ready?</h3>
            <p className="mt-2 text-sm text-gray-500">
              Everyone who prebooked <span className="font-semibold text-gray-800">{confirmReady.name}</span> will be notified immediately.
            </p>
            <div className="mt-5 flex gap-3">
              <button onClick={() => setConfirmReady(null)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700">Cancel</button>
              <button onClick={() => markReady(confirmReady._id)} className="flex-1 py-2.5 rounded-xl bg-linear-to-r from-[#0284C7] to-[#4F46E5] text-white text-sm font-semibold">Mark Ready</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPrebookings;
