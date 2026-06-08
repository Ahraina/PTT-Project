// src/pages/LiveMonitoring.jsx
import React from "react";
import { useEffect, useState } from "react"
import { CAMERAS, fetchCameras } from "../services/api"
import { useCameraStream } from "../hooks/useCameraStream"

const DISPLAY_MODES = [
  { cols: 1, label: "1" },
  { cols: 2, label: "2" },
  { cols: 3, label: "3" },
]

function LiveFeed({ cam }) {
  const { detections, outputFps, bitrateKbps, status, streamUrl } = useCameraStream(cam.id)
  const hasAlert = false

  return (
    <div className="bg-white rounded-lg overflow-hidden border border-gray-200 flex flex-col">
      {/* Header */}
      <div className="bg-[#2d3448] px-4 py-2.5 flex items-center justify-between">
        <span className="text-white text-sm font-medium">{cam.name}</span>
      </div>

      {/* Feed area */}
      <div className="relative bg-gray-100 flex-1 flex items-center justify-center min-h-[260px]">
        {streamUrl && status === "streaming" && (
          <img src={`http://localhost:4000/api/streams/${cam.id}`} className="absolute inset-0 w-full h-full object-cover" alt={cam.name}/>
        )}
        {(!streamUrl || status !== "streaming") && (
          <div className="text-gray-300 text-sm">
            {status === "connecting" ? "Connecting..." : status === "offline" ? "Offline" : "No signal"}
          </div>
        )}

        {/* Detection overlay */}
        {hasAlert && detections.map((d,i) => (
          <div key={i} className="absolute border-2 border-red-500 z-10"
            style={{ left:"18%",top:"20%",width:"38%",height:"44%" }}>
            <div className="absolute -top-5 left-0 bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-sm">
              {d.label} {(d.conf*100).toFixed(0)}%
            </div>
          </div>
        ))}
        {hasAlert && (
          <div className="absolute bottom-0 left-0 right-0 bg-red-500 text-white text-xs font-semibold px-3 py-1 z-20">
            ⚠ {detections.map(d=>d.label).join(", ")}
          </div>
        )}
      </div>

      {/* Footer bar with fullscreen btn */}
      <div className="bg-[#2d3448] px-4 py-2 flex justify-end">
        <button className="text-white text-xs px-3 py-1 border border-white/30 rounded hover:bg-white/10 transition-colors">
          Fullscreen
        </button>
      </div>
    </div>
  )
}

export default function LiveMonitoring() {
  const [cameras, setCameras] = useState(CAMERAS)
  const [selectedCams, setSelectedCams] = useState([])
  const [displayMode, setDisplayMode] = useState(2)
  const [showCamPicker, setShowCamPicker] = useState(false)

  useEffect(() => {
    fetchCameras().then(cams => {
      setCameras(cams)
      setSelectedCams(cams.filter(c => c.active).slice(0, 2))
    }).catch(console.error)
  }, [])

  const { detections: d1, fps: fps1, bitrateKbps: br1, status: s1 } = useCameraStream(selectedCams[0]?.id)
  const { detections: d2, fps: fps2, bitrateKbps: br2, status: s2 } = useCameraStream(selectedCams[1]?.id)

  const toggleCam = (cam) => {
    setSelectedCams(prev => {
      const exists = prev.find(c => c.id === cam.id)
      if (exists) return prev.filter(c => c.id !== cam.id)
      if (prev.length >= displayMode) return [...prev.slice(1), cam]
      return [...prev, cam]
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Controls bar */}
      <div className="flex items-center gap-3">
        {/* Select Camera */}
        <div className="relative">
          <button
            onClick={() => setShowCamPicker(v => !v)}
            className="px-5 py-2.5 bg-[#2d3448] text-white text-sm rounded-lg hover:bg-[#3a4261] transition-colors"
          >
            Select Camera
          </button>

          {showCamPicker && (
            <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-50 w-56">
              {cameras.map(cam => (
                <label key={cam.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!selectedCams.find(c => c.id === cam.id)}
                    onChange={() => toggleCam(cam)}
                    className="rounded"
                  />
                  <span className="text-sm text-gray-700">{cam.name}</span>
                  <span className={`ml-auto text-xs px-1.5 py-0.5 rounded ${
                    cam.status === "Online" ? "bg-green-100 text-green-600" : "bg-red-100 text-red-500"
                  }`}>{cam.status}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Display Mode */}
        <div className="flex items-center gap-2 px-4 py-2 bg-[#2d3448] rounded-lg">
          <span className="text-white text-sm mr-1">Display Mode</span>
          {DISPLAY_MODES.map(m => (
            <button
              key={m.cols}
              onClick={() => setDisplayMode(m.cols)}
              className={`w-8 h-7 text-xs rounded transition-colors ${
                displayMode === m.cols ? "bg-white text-[#2d3448] font-bold" : "bg-white/20 text-white hover:bg-white/30"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Feed grid */}
      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: `repeat(${Math.min(displayMode, selectedCams.length)}, 1fr)` }}
        onClick={() => setShowCamPicker(false)}
      >
        {selectedCams.slice(0, displayMode).map(cam => (
          <LiveFeed key={cam.id} cam={cam} />
        ))}
      </div>

      {/* Camera Status table */}
<div className="bg-white border border-gray-200 rounded-lg p-5">
  <p className="text-base font-semibold text-gray-800 mb-4">Camera Status</p>

  <div className="flex flex-col gap-3">
    {[
      { cam: selectedCams[0], fps: fps1, br: br1, status: s1 },
      { cam: selectedCams[1], fps: fps2, br: br2, status: s2 },
    ].filter(r => r.cam).map(({ cam, fps, br, status }) => (
      <div
        key={cam.id}
        className="grid grid-cols-[2fr_120px_100px_160px] gap-6 items-center border-b border-gray-100 last:border-0 pb-3 last:pb-0"
      >
        <div>
          <p className="text-sm font-medium text-gray-700">{cam.name}</p>
          <p className="text-xs text-gray-500">{cam.ip || "—"}</p>
        </div>

        <span className={`inline-flex items-center justify-center px-3 py-1 rounded text-sm font-medium w-fit ${
          cam.status === "Online"
            ? "bg-green-100 text-green-700 border border-green-200"
            : "bg-red-100 text-red-600 border border-red-200"
        }`}>
          {cam.status}
        </span>

        <div>
          <p className="text-xs text-gray-500">FPS</p>
          <p className="text-sm font-semibold text-gray-800">{fps || "—"}</p>
        </div>

        <div>
          <p className="text-xs text-gray-500">bitrateKbps</p>
          <p className="text-sm font-semibold text-gray-800">{br ? `${br} kbps` : "—"}</p>
        </div>
      </div>
    ))}
  </div>
</div>
    </div>
  )
}
