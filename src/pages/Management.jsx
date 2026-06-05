// src/pages/Management.jsx
import React from "react";
import { useEffect, useState } from "react"
import { fetchCameras } from "../services/api"

export default function Management() {
  const [search, setSearch] = useState("")
  const [cameras, setCameras] = useState([])

  useEffect(() => {
    fetchCameras().then(setCameras).catch(console.error)
  }, [])

  const filtered = cameras.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.location.toLowerCase().includes(search.toLowerCase()) ||
    c.ip.includes(search)
  )

  const handleDelete = (id) => {
    if (confirm("Delete this camera?")) setCameras(p => p.filter(c => c.id !== id))
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Search bar */}
      <div className="bg-[#2d3448] rounded-lg px-6 py-4">
        <input
          type="text"
          placeholder="Search cameras ..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full bg-transparent text-white placeholder-gray-400 text-base outline-none"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[60px_1fr_1fr_1fr_120px_140px] px-6 py-3 border-b border-gray-200">
          {["No.","Camera name","Location","IP Address","Status","Action"].map(h => (
            <span key={h} className="text-sm font-medium text-gray-700">{h}</span>
          ))}
        </div>

        {/* Rows */}
        {filtered.map((cam, i) => (
          <div
            key={cam.id}
            className={`grid grid-cols-[60px_1fr_1fr_1fr_120px_140px] px-6 py-4 items-center ${
              i % 2 === 0 ? "bg-gray-50" : "bg-white"
            } border-b border-gray-100 last:border-0`}
          >
            <span className="text-gray-700">{cam.id}</span>
            <span className="text-gray-700">{cam.name}</span>
            <span className="text-gray-600">{cam.location}</span>
            <span className="text-gray-600 font-mono text-sm">{cam.ip || "—"}</span>

            {/* Status pill */}
            <span className={`inline-flex items-center justify-center px-3 py-1 rounded text-sm font-medium w-fit ${
              cam.status === "Online"
                ? "bg-green-100 text-green-700 border border-green-200"
                : "bg-red-100 text-red-600 border border-red-200"
            }`}>
              {cam.status}
            </span>

            {/* Actions */}
            <div className="flex gap-2">
              <button className="px-4 py-1.5 bg-blue-400 hover:bg-blue-500 text-white text-sm rounded transition-colors">
                Edit
              </button>
              <button
                onClick={() => handleDelete(cam.id)}
                className="px-4 py-1.5 bg-red-400 hover:bg-red-500 text-white text-sm rounded transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="py-12 text-center text-gray-400">No cameras found</div>
        )}
      </div>
    </div>
  )
}
