import React from "react";
import { Routes, Route } from "react-router-dom";
import Shell from "./components/layout/Shell.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Management from "./pages/Management.jsx";
import LiveMonitoring from "./pages/LiveMonitoring.jsx";
import SystemResources from "./pages/SystemResources.jsx";

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/management" element={<Management />} />
        <Route path="/live-monitoring" element={<LiveMonitoring />} />
        <Route path="/system-resources" element={<SystemResources />} />
      </Routes>
    </Shell>
  );
}
