import React, { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import axios from "axios";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) return toast.error("Please enter your email");

    setLoading(true);
    try {
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/users/forgot-password`,
        { email }
      );
      toast.success(data.message || "Reset link sent to your email");
      setEmail("");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send reset link");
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
        className="p-8 rounded-2xl max-w-md w-full bg-white shadow-sm"
      >
        <h2
          className="text-3xl font-bold mb-2 text-center"
          style={{ color: "#1C1A17" }}
        >
          Forgot Password
        </h2>
        <p className="text-sm mb-6 text-center" style={{ color: "#6E645B" }}>
          Enter your registered email and we'll send you a reset link.
        </p>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your registered email"
          className="bg-white w-full mb-4 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sky-400"
          required
        />
        <button
          type="submit"
          disabled={loading}
          className={`w-full bg-gradient-to-r from-sky-500 to-blue-600 text-white py-2.5 rounded-lg font-semibold transition ${
            loading ? "opacity-70 cursor-not-allowed" : "hover:opacity-90"
          }`}
        >
          {loading ? "Sending..." : "Send Reset Link"}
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

export default ForgotPassword;
