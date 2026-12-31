import React, { useEffect, useState } from "react";
import { load } from "../../utils/fulfillment";
import FulfillmentOrder from "./FulfillmentOrder";

/* The order page for admins: the same, and the order can be given to another executive. */
const AdminFulfillmentOrder = () => {
  const [executives, setExecutives] = useState([]);
  useEffect(() => { load("/overview").then((d) => setExecutives(d.executives)).catch(() => {}); }, []);
  return <FulfillmentOrder back="/admin/fulfillment?tab=orders" executives={executives} />;
};

export default AdminFulfillmentOrder;
