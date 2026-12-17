import { useEffect } from "react";
import { useParams } from "react-router-dom";

// www.raphaaa.com/invoice/:token → opens the signed invoice PDF on the API.
// Lets the WhatsApp "Download Invoice" button use the main website domain.
const InvoiceRedirect = () => {
  const { token } = useParams();
  useEffect(() => {
    window.location.replace(
      `${import.meta.env.VITE_BACKEND_URL}/api/orders/public-invoice/${encodeURIComponent(token)}`
    );
  }, [token]);
  return (
    <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
      Opening your invoice…
    </div>
  );
};

export default InvoiceRedirect;
