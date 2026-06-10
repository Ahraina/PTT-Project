// src/pages/Dashboard.jsx
import React, { useEffect, useState , useRef } from "react"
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
  const boxRef = useRef(null)
  const { fps, outputFps, status, streamUrl, camera } = useCameraStream(cam?.id)

  const displayName = camera?.name || cam?.name || "Camera"
  const currentFps = outputFps || fps || 0
  const hasRtsp = !!cam?.rtspUrl
  const hasHttps = !!cam?.hlsUrl

  const handleFullscreen = async () => {
  try {
    if (!document.fullscreenElement) {
      await boxRef.current?.requestFullscreen()
    } else {
      await document.exitFullscreen()
    }
  } catch (err) {
    console.error(err)
  }
}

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

      <div
        ref={boxRef}
        className="relative bg-black h-[360px] flex items-center justify-center overflow-hidden"
      >
            {hasRtsp ? (
              <img
                src={`${import.meta.env.VITE_API_BASE_URL}/streams/${cam.id}`}
                alt={displayName}
                className="absolute inset-0 w-full h-full object-contain bg-black"
              />
            ) : hasHttps ? (
              <iframe
                src={cam.hlsUrl}
                className="absolute inset-0 w-full h-full border-0"
                title={displayName}
                allowFullScreen
              />
            ) : (
          <div className="flex flex-col items-center gap-2 opacity-40">
            <FaVideo className="w-10 h-10 text-gray-400" />
            <span className="text-xs text-gray-500">
              {status === "connecting" ? "Connecting..." : status === "offline" ? "Offline" : "No signal"}
            </span>
          </div>
        )}

        <div
          className={`absolute top-2 right-2 z-20 text-xs px-2 py-1 rounded font-medium ${
            currentFps >= 20
              ? "bg-green-500/80 text-white"
              : currentFps >= 10
                ? "bg-yellow-500/80 text-white"
                : "bg-red-500/80 text-white"
          }`}
        >
          ● {currentFps || "—"} FPS
        </div>

        <button
          onClick={handleFullscreen}
          className="absolute bottom-2 right-2 z-20 text-white border border-white/40 rounded px-2 py-1 text-xs bg-black/50 hover:bg-black/70"
        >
          {document.fullscreenElement ? "🗗" : "⛶"}
        </button>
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
