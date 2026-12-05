import React, { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { FaEye, FaEyeSlash } from "react-icons/fa"; // 👁️ icons added

const ResetPasswordUser = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [loading, setLoading] = useState(false);

  // 👁️ State for password visibility
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6)
      return toast.error("Password must be at least 6 characters");
    if (form.password !== form.confirmPassword)
      return toast.error("Passwords do not match");

    setLoading(true);
    try {
      const { data } = await axios.put(
        `${import.meta.env.VITE_BACKEND_URL}/api/users/reset-password/${token}`,
        { password: form.password }
      );
      toast.success(data.message || "Password reset successful");
      setTimeout(() => navigate("/login"), 1000);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="h-[75vh] flex justify-center items-center p-6"
      style={{ background: "#F6F1EA", fontFamily: "Manrope, sans-serif" }}
    >
      <form
        onSubmit={handleSubmit}
        className="p-8 rounded-2xl max-w-md w-full relative bg-white shadow-sm"
      >
        <h2
          className="text-3xl font-bold mb-6 text-center"
          style={{ color: "#1C1A17" }}
        >
          Reset Password
        </h2>

        {/* Password field with eye toggle */}
        <div className="relative mb-1">
          <input
            type={showPassword ? "text" : "password"}
            name="password"
            placeholder="New Password"
            value={form.password}
            onChange={handleChange}
            className="bg-white w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sky-400 pr-10"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-2.5 text-gray-500 hover:text-gray-700"
          >
            {showPassword ? <FaEyeSlash /> : <FaEye />}
          </button>
        </div>
        <p className="text-xs mb-4" style={{ color: "#6E645B" }}>
          At least 6 characters
        </p>

        {/* Confirm Password field with eye toggle */}
        <div className="relative mb-6">
          <input
            type={showConfirm ? "text" : "password"}
            name="confirmPassword"
            placeholder="Confirm Password"
            value={form.confirmPassword}
            onChange={handleChange}
            className="bg-white w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sky-400 pr-10"
            required
          />
          <button
            type="button"
            onClick={() => setShowConfirm(!showConfirm)}
            className="absolute right-3 top-2.5 text-gray-500 hover:text-gray-700"
          >
            {showConfirm ? <FaEyeSlash /> : <FaEye />}
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className={`w-full bg-gradient-to-r from-sky-500 to-blue-600 text-white py-2.5 rounded-lg font-semibold transition ${
            loading ? "opacity-70 cursor-not-allowed" : "hover:opacity-90"
          }`}
        >
          {loading ? "Resetting..." : "Reset Password"}
        </button>
        <p className="text-sm text-center mt-5" style={{ color: "#6E645B" }}>
          <Link to="/login" style={{ color: "#1C1A17", fontWeight: 600 }}>
            Back to login
          </Link>
        </p>
      </form>
    </div>
  );
};

export default ResetPasswordUser;
