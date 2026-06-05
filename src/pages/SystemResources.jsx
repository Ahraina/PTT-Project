// src/pages/SystemResources.jsx
import React from "react";
import { useEffect, useState, useRef } from "react"
import { fetchSystemStatus } from "../services/api"

// Simple SVG sparkline
function Sparkline({ data = [], color = "#1a1a2e", height = 60 }) {
  if (!data.length) return null
  const w = 300, h = height
  const min = Math.min(...data), max = Math.max(...data)
  const range = max - min || 1
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w
    const y = h - ((v - min) / range) * (h - 8) - 4
    return `${x},${y}`
  }).join(" ")
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{height}}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

// Donut chart for storage
function Donut({ pct = 56, size = 120 }) {
  const r = 45, cx = 60, cy = 60
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  return (
    <svg width={size} height={size} viewBox="0 0 120 120">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e5e7eb" strokeWidth="18" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#2d3448" strokeWidth="18"
        strokeDasharray={`${dash} ${circ}`}
        strokeDashoffset={circ * 0.25}
        strokeLinecap="round" />
      <text x={cx} y={cy+5} textAnchor="middle" fontSize="16" fontWeight="bold" fill="#1f2937">{pct}%</text>
    </svg>
  )
}

function UsageCard({ title, value, unit, subLabel, history, color }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col gap-2">
      <p className="text-lg font-bold text-gray-800">{title}</p>
      <p className="text-4xl font-bold text-gray-900">{value} <span className="text-2xl">{unit}</span></p>
      <p className="text-sm text-gray-400">{subLabel}</p>
      <div className="mt-2">
        <Sparkline data={history} color={color} height={56} />
      </div>
    </div>
  )
}

export default function SystemResources() {
  const [sys, setSys] = useState(null)

  useEffect(() => {
    fetchSystemStatus().then(setSys)
    // refresh every 5s
    const t = setInterval(() => fetchSystemStatus().then(setSys), 5000)
    return () => clearInterval(t)
  }, [])

  if (!sys) return <div className="text-gray-400 text-sm">Loading...</div>

  const storagePct = Math.round((sys.storageUsed / sys.storageTotal) * 100)

  return (
    <div className="flex flex-col gap-5">

      {/* Top row: CPU, RAM, Network */}
      <div className="grid grid-cols-3 gap-5">
        <UsageCard
          title="CPU Usage"
          value={sys.cpu} unit="%"
          subLabel={`of 100%`}
          history={sys.cpuHistory}
          color="#2d3448"
        />
        <UsageCard
          title="RAM Usage"
          value={sys.ram} unit="%"
          subLabel={`of 100%`}
          history={sys.ramHistory}
          color="#2d3448"
        />
        <UsageCard
          title="Network Usage"
          value={sys.network} unit="Mbps"
          subLabel={`of ${sys.networkMax} Mbps`}
          history={sys.netHistory}
          color="#2d3448"
        />
      </div>

      {/* Bottom row: Server Info + Storage */}
      <div className="grid grid-cols-2 gap-5">

        {/* Server Info */}
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <p className="text-base font-bold text-gray-800 mb-4">Server Information</p>
          <div className="flex flex-col gap-2.5 text-sm text-gray-700">
            <p><span className="font-medium">Server name :</span> {sys.serverName}</p>
            <p><span className="font-medium">OS :</span> {sys.os}</p>
            <p><span className="font-medium">CPU :</span> {sys.cpuModel}</p>
            <p><span className="font-medium">RAM :</span> {sys.ram_gb}</p>
            <p><span className="font-medium">Uptime :</span> {sys.uptime}</p>
          </div>
        </div>

        {/* Storage */}
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <p className="text-base font-bold text-gray-800 mb-4">Storage Usage</p>
          <div className="flex items-center gap-8">
            <Donut pct={storagePct} size={130} />
            <div className="flex flex-col gap-2 text-sm text-gray-700">
              <p><span className="font-medium">Used :</span> {sys.storageUsed} GB</p>
              <p><span className="font-medium">Free :</span> {sys.storageFree} GB</p>
              <p><span className="font-medium">Total :</span> {sys.storageTotal / 1000} TB</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
