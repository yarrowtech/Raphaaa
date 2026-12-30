import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { FiCamera, FiX } from "react-icons/fi";
import StarInput from "./StarInput";

const MAX_PHOTOS = 5;
const MAX_SIZE = 10 * 1024 * 1024;

/* Feedback for one product of a delivered order; saved as its product review. */
const FeedbackModal = ({ items, initialRating = 0, onClose, onSaved }) => {
  const [productId, setProductId] = useState(items[0].id);
  const [rating, setRating] = useState(initialRating);
  const [comment, setComment] = useState("");
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const close = () => !busy && onClose();

  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const addPhotos = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const good = files.filter((f) => f.type.startsWith("image/") && f.size <= MAX_SIZE);
    if (good.length < files.length) toast.error("Please choose images up to 10 MB");
    if (photos.length + good.length > MAX_PHOTOS) toast.error(`You can add up to ${MAX_PHOTOS} photos`);
    const added = good.slice(0, MAX_PHOTOS - photos.length).map((file) => ({ file, url: URL.createObjectURL(file) }));
    urls.current.push(...added.map((p) => p.url));
    setPhotos([...photos, ...added]);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) { toast.error("Please choose a star rating"); return; }
    if (!comment.trim()) { toast.error("Please write your feedback"); return; }
    const form = new FormData();
    form.append("rating", rating);
    form.append("comment", comment.trim());
    photos.forEach((p) => form.append("image", p.file));
    setBusy(true);
    try {
      await axios.post(`${import.meta.env.VITE_BACKEND_URL}/api/reviews/${productId}`, form, { headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } });
      toast.success("Thank you for your feedback");
      onSaved(productId, rating);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not send your feedback");
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Give feedback" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-full w-full max-w-md space-y-3 overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">Give Feedback</h3>
          <button type="button" aria-label="Close" onClick={close} className="text-lg hover:text-sky-600"><FiX /></button>
        </div>
        <div className="space-y-2">
          {items.map((it) => (
            <button key={it.id} type="button" disabled={items.length === 1} aria-pressed={productId === it.id} onClick={() => setProductId(it.id)} className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left text-[13px] font-semibold ${items.length > 1 && productId === it.id ? "border-sky-500 bg-sky-50" : "border-gray-200"}`}>
              <img src={it.image || "/no-image.png"} alt="" className="h-12 w-11 rounded-md object-cover object-top" />
              <span className="min-w-0 flex-1 truncate">{it.name}</span>
            </button>
          ))}
        </div>
        <StarInput value={rating} onChange={setRating} className="text-2xl" />
        <textarea aria-label="Your feedback" value={comment} onChange={(e) => setComment(e.target.value)} rows={4} placeholder="Write your feedback about the product" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-sky-500" />
        <div>
          <p className="mb-1.5 text-xs font-semibold">Product photos <span className="font-normal text-gray-500">(optional)</span></p>
          <div className="flex flex-wrap gap-2">
            {photos.map((p) => (
              <span key={p.url} className="relative h-16 w-16">
                <img src={p.url} alt="Your photo" className="h-full w-full rounded-lg object-cover" />
                <button type="button" aria-label="Remove photo" onClick={() => setPhotos(photos.filter((x) => x !== p))} className="absolute -right-1.5 -top-1.5 rounded-full border border-gray-200 bg-white p-0.5 text-xs shadow"><FiX /></button>
              </span>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-sky-400 text-[10px] font-semibold text-sky-600 focus-within:bg-sky-50 hover:bg-sky-50">
                <FiCamera className="text-lg" /> Add photo
                <input type="file" aria-label="Add photo" multiple accept="image/*" onChange={addPhotos} className="sr-only" />
              </label>
            )}
          </div>
        </div>
        <button type="submit" disabled={busy} className="h-9 w-full rounded-lg bg-sky-500 text-[13px] font-bold text-white hover:bg-sky-600 disabled:opacity-60">{busy ? "Sending…" : "Submit Feedback"}</button>
      </form>
    </div>
  );
};

export default FeedbackModal;
