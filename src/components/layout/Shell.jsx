import React from "react";
import { useState } from "react"
import { NavLink, useLocation } from "react-router-dom"

const NAV = [
  { to: "/",                 label: "Dashboard"        },
  { to: "/live-monitoring",  label: "Live Monitoring"  },
  { to: "/playback",         label: "Playback"         },
  { to: "/system-resources", label: "System Resources" },
  { to: "/management",       label: "Management"       },
]

export default function Shell({ children }) {
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()

  const pageTitle = NAV.find(n => n.to === location.pathname)?.label ?? "Dashboard"

  return (
    <div className="flex h-screen bg-gray-100 font-sans overflow-hidden">

      {/* ── Sidebar ── */}
      <aside className="w-56 bg-[#2d3448] flex flex-col shrink-0">
        {/* Hamburger */}
        <div className="h-20 flex items-center px-6">
          <button onClick={() => setCollapsed(c => !c)} className="text-white">
            <div className="space-y-1.5">
              <span className="block w-7 h-0.5 bg-white" />
              <span className="block w-7 h-0.5 bg-white" />
              <span className="block w-7 h-0.5 bg-white" />
            </div>
          </button>
        </div>

        {/* Nav links */}
        <nav className="flex-1 flex flex-col px-4 gap-1 pt-4">
          {NAV.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `px-4 py-3 rounded-lg text-lg transition-colors ${
                  isActive
                    ? "text-white font-semibold"
                    : "text-gray-400 hover:text-white"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Logout */}
        <div className="px-4 pb-8">
          <button className="w-full px-4 py-3 text-left text-lg text-gray-400 hover:text-white transition-colors rounded-lg">
            Logout
          </button>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Top bar */}
        <header className="h-20 bg-white flex items-center px-8 justify-between shrink-0 border-b border-gray-200">
          <h1 className="text-2xl font-bold text-gray-900">{pageTitle}</h1>
          {/* User avatar */}
          <div className="w-12 h-12 rounded-full bg-gray-300 flex items-center justify-center text-gray-600 font-medium text-sm">
            User
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
