import React from "react";
import { Heading } from "../../components/Fulfillment/ui";
import ActivityPage from "../../components/Fulfillment/ActivityPage";

const FulfillmentActivity = () => (
  <div className="space-y-4 text-gray-800">
    <Heading title="Activity History" text="Everything you did. Entries can't be changed or deleted." />
    <ActivityPage base="/executive/orders" />
  </div>
);

export default FulfillmentActivity;
