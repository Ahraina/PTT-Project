// src/pages/Dashboard.jsx
import React, { useEffect, useState } from "react"
import { FaVideo } from "react-icons/fa"
import { MdVideocam } from "react-icons/md"
import { HiOutlineStatusOnline } from "react-icons/hi"
import { BsRobot } from "react-icons/bs"
import { fetchCameras, fetchDashboardSummary } from "../services/api"
import { useCameraStream } from "../hooks/useCameraStream"


function StatCard({ icon: Icon, label, value, tone = "blue" }) {
  const toneClass = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-green-50 text-green-600",
    emerald: "bg-emerald-50 text-emerald-600",
    purple: "bg-purple-50 text-purple-600",
  }[tone] || "bg-blue-50 text-blue-600"

  return (
    <div className="bg-white border border-gray-200 rounded-lg flex items-center gap-4 px-5 py-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${toneClass}`}>
        <Icon size={26} />
      </div>

      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-3xl font-bold text-gray-900 leading-tight">{value}</p>
      </div>
    </div>
  )
}

function CamSlot({ cam }) {
  const { fps, outputFps, bitrateKbps, status, streamUrl, camera } = useCameraStream(cam?.id)
  console.log({
  fps,
  outputFps
})
  const hasAlert = false
  const displayName = camera?.name || cam?.name || "Camera"

  return (
    <div className="bg-white rounded-lg overflow-hidden border border-gray-200 flex flex-col">
      <div className="bg-[#2d3448] px-4 py-2.5 flex items-center justify-between">
        <span className="text-white text-sm font-medium">{displayName}</span>
        <span className={`text-[10px] px-2 py-0.5 rounded-full ${
          status === "streaming" ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"
        }`}>
          {status}
        </span>
      </div>

      <div className="relative bg-gray-100 h-[360px] flex items-center justify-center overflow-hidden">
              {cam?.active ? (
            <img
              src={streamUrl}
              alt={displayName}
              className="absolute inset-0 w-full h-full object-contain bg-black"/>
          ) : streamUrl && status === "streaming" ? (
            <img
              src={streamUrl}
              alt={displayName}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 opacity-40">
              <FaVideo className="w-10 h-10 text-gray-400" />
              {status === "connecting" && <span className="text-xs text-gray-500">Connecting...</span>}
              {status === "offline" && <span className="text-xs text-gray-500">Offline</span>}
              {status === "streaming" && <span className="text-xs text-gray-500">Mock Stream</span>}
            </div>
          )}

            {cam?.active && (
            <div className="absolute top-2 right-2 bg-black/60 text-white text-[10px] px-2 py-1 rounded z-10">
               FPS: {outputFps || fps || "—"}
            </div>
          )}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [sys, setSys] = useState(null)
  const [cameras, setCameras] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const camsPerPage = 4

  useEffect(() => {
    Promise.all([fetchDashboardSummary(), fetchCameras()])
      .then(([summary, cams]) => {
        setSys(summary)
        setCameras(cams)
      })
      .catch(console.error)
  }, [])

  const activeCams = cameras.filter(c => c.active)
  const totalPages = Math.ceil(activeCams.length / camsPerPage)

  const startIndex = (currentPage - 1) * camsPerPage
  const displayCams = activeCams.slice(startIndex, startIndex + camsPerPage)

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-4 gap-4">
        <StatCard icon={FaVideo} label="Total Camera" value={sys?.totalCamera ?? "—"} tone="blue" />
        <StatCard icon={MdVideocam} label="Active Camera" value={sys?.activeCamera ?? "—"} tone="green" />
        <StatCard icon={HiOutlineStatusOnline} label="Online Camera" value={sys?.onlineCamera ?? "—"} tone="emerald" />
        <StatCard icon={BsRobot} label="Detections Today" value={sys?.detectionsToday ?? "—"} tone="purple" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {displayCams.map(cam => <CamSlot key={cam.id} cam={cam} />)}
      </div>
      <div className="flex justify-center gap-2">
        {Array.from({ length: totalPages }, (_, i) => (
          <button
            key={i + 1}
            onClick={() => setCurrentPage(i + 1)}
            className={`px-3 py-1 rounded-md ${
              currentPage === i + 1 ? "bg-blue-500 text-white" : "bg-gray-200 text-gray-700"
            }`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {totalPages > 1 && (
  <div className="flex justify-center items-center gap-3 mt-4">
    <button
      onClick={() => setCurrentPage(1)}
      disabled={currentPage === 1}
      className="w-12 h-12 rounded-full bg-white border disabled:opacity-40"
    >
      «
    </button>

    <button
      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
      disabled={currentPage === 1}
      className="w-12 h-12 rounded-full bg-white border disabled:opacity-40"
    >
      ‹
    </button>

    {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
      <button
        key={page}
        onClick={() => setCurrentPage(page)}
        className={`w-12 h-12 rounded-full border ${
          currentPage === page
            ? "bg-blue-500 text-white"
            : "bg-white text-gray-700"
        }`}
      >
        {page}
      </button>
    ))}

    <button
      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
      disabled={currentPage === totalPages}
      className="w-12 h-12 rounded-full bg-white border disabled:opacity-40"
    >
      ›
    </button>

    <button
      onClick={() => setCurrentPage(totalPages)}
      disabled={currentPage === totalPages}
      className="w-12 h-12 rounded-full bg-white border disabled:opacity-40"
    >
      »
    </button>
  </div>
)}
    </div>
  )
}
