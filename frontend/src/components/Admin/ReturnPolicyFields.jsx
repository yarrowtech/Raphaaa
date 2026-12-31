import React from "react";

export const DEFAULT_RETURN_POLICY = { eligible: true, days: 7 };

/* Product form: can this product be returned, and for how many days after delivery. */
const ReturnPolicyFields = ({ value, onChange }) => {
  const policy = { ...DEFAULT_RETURN_POLICY, ...value };
  return (
    <div className="flex flex-wrap items-end gap-6">
      <label className="flex cursor-pointer items-center gap-3">
        <input type="checkbox" checked={policy.eligible} onChange={(e) => onChange({ ...policy, eligible: e.target.checked })} className="h-4 w-4 accent-violet-600" />
        <span>
          <span className="block text-sm font-semibold text-gray-800">Can be returned or exchanged</span>
          <span className="block text-xs text-gray-400">Turn off for products that are not returnable</span>
        </span>
      </label>
      {policy.eligible && (
        <label className="text-xs font-semibold text-gray-600">
          Days after delivery
          <input type="number" min="1" max="60" value={policy.days} onChange={(e) => onChange({ ...policy, days: e.target.value === "" ? "" : Math.min(60, Math.max(1, Math.round(Number(e.target.value)))) })} className="mt-1 block h-10 w-28 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-violet-500" />
        </label>
      )}
    </div>
  );
};

/* What is saved with the product; an empty number of days means the usual 7. */
export const cleanReturnPolicy = (value) => {
  const policy = { ...DEFAULT_RETURN_POLICY, ...value };
  return { ...policy, eligible: policy.eligible !== false, days: Number(policy.days) || DEFAULT_RETURN_POLICY.days };
};

export default ReturnPolicyFields;
