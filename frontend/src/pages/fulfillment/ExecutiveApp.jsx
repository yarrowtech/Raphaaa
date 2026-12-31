import React, { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import ProtectedRoute from "../../components/Common/ProtectedRoute";
import ExecutiveLayout from "../../components/Fulfillment/ExecutiveLayout";
import FulfillmentOrders, { LISTS } from "./FulfillmentOrders";

const Dashboard = lazy(() => import("./FulfillmentDashboard"));
const Order = lazy(() => import("./FulfillmentOrder"));
const Pickups = lazy(() => import("./FulfillmentPickups"));
const Returns = lazy(() => import("./FulfillmentReturns"));
const Activity = lazy(() => import("./FulfillmentActivity"));
const Profile = lazy(() => import("../UpdateProfile"));

/* Only the page waits for its code; the menu stays. */
const page = (element) => <Suspense fallback={null}>{element}</Suspense>;

/* Everything under /executive. The server checks the role again on every request. */
const ExecutiveApp = () => (
  <ProtectedRoute role={["fulfillment_executive", "admin"]}>
    <Helmet><title>Fulfillment | Raphaaa</title><meta name="robots" content="noindex, nofollow" /></Helmet>
    <Routes>
      <Route element={<ExecutiveLayout />}>
        <Route index element={page(<Dashboard />)} />
        {Object.entries(LISTS).map(([tab, { path }]) => <Route key={tab} path={path} element={<FulfillmentOrders tab={tab} />} />)}
        <Route path="orders/:id" element={page(<Order back="/executive" />)} />
        <Route path="pickups" element={page(<Pickups />)} />
        <Route path="returns" element={page(<Returns />)} />
        <Route path="activity" element={page(<Activity />)} />
        <Route path="profile" element={page(<Profile />)} />
        <Route path="*" element={<Navigate to="/executive" replace />} />
      </Route>
    </Routes>
  </ProtectedRoute>
);

export default ExecutiveApp;
