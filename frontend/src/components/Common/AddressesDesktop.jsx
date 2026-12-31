import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FiCheckCircle, FiEdit2, FiHome, FiMapPin, FiPhone, FiPlus, FiTrash2 } from "react-icons/fi";
import { LuBriefcase } from "react-icons/lu";
import AddressFormDesktop from "./AddressFormDesktop";

const LIST = "/profile?tab=address";
const OUTLINE = "flex h-8 items-center gap-1.5 rounded-md border border-sky-500 bg-white px-3.5 text-xs font-bold text-sky-600 hover:bg-sky-50";

/* Laptop / desktop "Addresses": the list, or the form at ?form=new / ?form=<address id>. */
const AddressesDesktop = ({ user, addresses, loading, onDelete }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [deleting, setDeleting] = useState(null);
  const form = params.get("form");
  const editIndex = addresses.findIndex((a) => a._id === form);
  const defaultIndex = Math.max(0, addresses.findIndex((a) => a.isDefault));
  const showForm = form === "new" || editIndex >= 0;
  const formTitle = form === "new" ? "Add New Address" : "Edit Address";

  return (
    <div className="text-[#17181A]">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
        <Link to="/" className="flex items-center gap-1.5 hover:text-sky-600"><FiHome /> Home</Link> ›
        <Link to="/profile" className="hover:text-sky-600">My Account</Link> ›
        {showForm ? <><Link to={LIST} className="hover:text-sky-600">My Addresses</Link> › <span className="text-[#17181A]">{formTitle}</span></> : <span className="text-[#17181A]">My Addresses</span>}
      </nav>

      {showForm ? (
        <AddressFormDesktop key={form} title={formTitle} user={user} index={editIndex} address={addresses[editIndex]} isDefault={form === "new" ? !addresses.length : editIndex === defaultIndex} onClose={() => navigate(LIST)} />
      ) : (
        <>
          <div className="mt-3 flex items-center gap-3">
            <FiMapPin className="text-[28px] text-sky-600" />
            <div className="flex-1">
              <h1 className="text-xl font-extrabold leading-tight">My Addresses</h1>
              <p className="text-[13px] text-gray-600">Manage your saved delivery addresses for a faster checkout.</p>
            </div>
            <Link to={`${LIST}&form=new`} className="flex h-9 items-center gap-1.5 rounded-md bg-sky-500 px-4 text-xs font-bold text-white hover:bg-sky-600"><FiPlus className="text-base" /> Add New Address</Link>
          </div>

          {addresses.length === 0 && <p className="py-16 text-center text-[13px] text-gray-500">{loading ? "Loading your addresses…" : "You have no saved addresses yet."}</p>}
          <ul className="mt-4 space-y-3">
            {addresses.map((a, i) => {
              const main = i === defaultIndex;
              const Icon = a.addressType === "Work" ? LuBriefcase : a.addressType === "Other" ? FiMapPin : FiHome;
              return (
                <li key={a._id || i} className="flex items-center gap-4 rounded-lg border border-gray-200 px-4 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-lg bg-gray-100 text-xl"><Icon /></span>
                  <div className="min-w-0 flex-1 text-xs text-gray-700">
                    <p className="flex items-center gap-2 text-sm font-bold text-[#17181A]">
                      {a.addressType === "Work" ? "Office" : a.addressType || "Home"}
                      {main && <span className="flex items-center gap-1 rounded bg-green-100 px-1.5 py-0.5 text-[10px] text-green-700"><FiCheckCircle /> Default</span>}
                    </p>
                    <p className="mt-0.5 break-words">{[a.address, a.landmark].filter(Boolean).join(", ")}</p>
                    <p>{a.city} – {a.postalCode}, {[a.state, a.country].filter(Boolean).join(", ")}</p>
                    <p className="mt-1 flex items-center gap-1.5"><FiPhone /> +91 {String(a.phone || "").replace(/^\+?91(?=\d{10}$)/, "")} <span className="text-gray-500">· {[a.firstName, a.lastName].filter(Boolean).join(" ") || user?.name}</span></p>
                  </div>
                  <Link to={`${LIST}&form=${a._id}`} className={OUTLINE}><FiEdit2 /> Edit</Link>
                  <button type="button" onClick={() => setDeleting(i)} className={OUTLINE}><FiTrash2 /> Delete</button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {deleting !== null && (
        <div role="dialog" aria-modal="true" aria-label="Delete address" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={() => setDeleting(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold">Delete this address?</h3>
            <p className="mt-1 text-xs text-gray-600">{addresses[deleting]?.address}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} className="h-8 rounded-md border border-gray-200 px-4 text-xs font-bold">Cancel</button>
              <button type="button" onClick={() => { onDelete(deleting); setDeleting(null); }} className="h-8 rounded-md bg-sky-500 px-4 text-xs font-bold text-white hover:bg-sky-600">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AddressesDesktop;
