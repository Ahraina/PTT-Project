// src/pages/LiveMonitoring.jsx
import React, { useEffect, useRef, useState } from "react"
import { CAMERAS, fetchCameras } from "../services/api"
import { useCameraStream } from "../hooks/useCameraStream"
import { FiCamera } from "react-icons/fi"
import { MdPhotoCamera } from "react-icons/md"

const LAYOUTS = {
  "1x2": { label: "1×2", slots: 2 },
  "1+2": { label: "1+2", slots: 3 },
  "2x2": { label: "2×2", slots: 4 },
  "3x3": { label: "3×3", slots: 9 },
}

function LiveSlot({ slotIndex, cam, cameras, onChangeCamera }) {
  const boxRef = useRef(null)
  const { detections, outputFps } = useCameraStream(cam?.id)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const hasRtsp = !!cam?.rtspUrl
  const hasHttps = !!cam?.hlsUrl

const handleRecord = async () => {
  if (!cam?.id) return

  try {
    const endpoint = isRecording
      ? `/cameras/${cam.id}/record/stop`
      : `/cameras/${cam.id}/record/start`

    const res = await fetch(
      `${import.meta.env.VITE_API_BASE_URL}${endpoint}`,
      { method: "POST" }
    )

    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.message || "Record API failed")
    }

    setIsRecording(prev => !prev)
  } catch (err) {
    console.error(err)
    alert(err.message || "Record failed")
  }
}

const handleScreenshot = async () => {
  if (!cam?.id) return

  try {
    const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/cameras/${cam.id}/snapshot`, {
      method: "POST",
    })

    if (!res.ok) throw new Error("Snapshot failed")

    const data = await res.json()
    alert(`Snapshot saved: ${data.path}`)
  } catch (err) {
    console.error(err)
    alert("Snapshot failed")
  }
}
  const hasAlert = false

  useEffect(() => {
    const handler = () => {
      setIsFullscreen(document.fullscreenElement === boxRef.current)
    }

    document.addEventListener("fullscreenchange", handler)

    return () => {
      document.removeEventListener("fullscreenchange", handler)
    }
  }, [])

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
    <div
      ref={boxRef}
      className="relative h-full bg-black overflow-hidden border border-gray-300"
    >
            {hasRtsp ? (
          <img
            src={`${import.meta.env.VITE_API_BASE_URL}/streams/${cam.id}`}
            className="absolute inset-0 w-full h-full object-cover"
            alt={cam.name}
          />
        ) : hasHttps ? (
          <iframe
            src={cam.hlsUrl}
            className="absolute inset-0 w-full h-full border-0"
            title={cam.name}
            allowFullScreen
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm">
            Select camera
          </div>
        )}

      <div
        className={`absolute top-2 right-2 z-20 text-xs px-2 py-1 rounded font-medium ${
          outputFps >= 20
            ? "bg-green-500/80 text-white"
            : outputFps >= 10
              ? "bg-yellow-500/80 text-white"
              : "bg-red-500/80 text-white"
        }`}
      >
        ● {outputFps || "—"} FPS
      </div>
            <div className="absolute bottom-0 left-0 right-0 z-20 bg-black/60 px-2 py-1 flex items-center gap-2">
          <select
            value={cam?.id || ""}
            onChange={e => onChangeCamera(slotIndex, Number(e.target.value))}
            className="bg-white/80 text-black text-xs rounded px-2 py-1 max-w-[180px]"
          >
            <option value="">Select Camera</option>
            {cameras.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleRecord}
            className={`text-white border border-white/40 rounded px-2 py-1 text-xs ${
              isRecording
                ? "bg-red-500 hover:bg-red-600"
                : "bg-black/50 hover:bg-black/70"
            }`}
          >
            {isRecording ? "■ Stop" : "● Record"}
          </button>

          <button
            onClick={handleScreenshot}
            className="text-white border border-white/40 rounded px-2 py-1 bg-black/50 hover:bg-black/70"
          >
            <FiCamera size={16} />
          </button>

          <button
            onClick={handleFullscreen}
            className="ml-auto text-white border border-white/40 rounded px-2 py-1 text-xs bg-black/50 hover:bg-black/70"
          >
            {isFullscreen ? "🗗" : "⛶"}
          </button>
        </div>

      {hasAlert && detections.map((d, i) => (
        <div
          key={i}
          className="absolute border-2 border-red-500 z-10"
          style={{ left: "18%", top: "20%", width: "38%", height: "44%" }}
        />
      ))}
    </div>
  )
}

export default function LiveMonitoring() {
  const [cameras, setCameras] = useState(CAMERAS)
  const [layout, setLayout] = useState("2x2")
  const [slots, setSlots] = useState([])

  useEffect(() => {
    fetchCameras()
      .then(cams => {
        setCameras(cams)

        const active = cams.filter(c => c.active)
        const slotCount = LAYOUTS[layout].slots

        setSlots(
          Array.from(
            { length: slotCount },
            (_, i) => active[i % active.length] || null
          )
        )
      })
      .catch(console.error)
  }, [])

  useEffect(() => {
    const slotCount = LAYOUTS[layout].slots

    setSlots(prev =>
      Array.from(
        { length: slotCount },
        (_, i) => prev[i] || cameras[i % cameras.length] || null
      )
    )
  }, [layout, cameras])

  const changeSlotCamera = (slotIndex, cameraId) => {
    const selected = cameras.find(c => c.id === cameraId) || null

    setSlots(prev => {
      const next = [...prev]
      next[slotIndex] = selected
      return next
    })
  }

  const getGridClass = () => {
    if (layout === "1x2") return "grid-cols-2"
    if (layout === "1+2") return "grid-cols-2"
    if (layout === "2x2") return "grid-cols-2"
    if (layout === "3x3") return "grid-cols-3"
    return "grid-cols-2"
  }

  const getSlotClass = (index) => {
    if (layout === "1+2") {
      return index === 0 ? "col-span-2 h-[420px]" : "h-[260px]"
    }

    if (layout === "3x3") {
      return "h-[190px]"
    }

    return "h-[260px]"
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 px-4 py-2 bg-[#2d3448] rounded-lg">
          <span className="text-white text-sm mr-1">Layout</span>

          <select
            value={layout}
            onChange={e => setLayout(e.target.value)}
            className="text-sm rounded px-3 py-1"
          >
            {Object.entries(LAYOUTS).map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        className={`grid ${getGridClass()} gap-2 bg-white border border-gray-200 rounded-lg p-3`}
      >
        {slots.map((cam, index) => (
          <div key={index} className={getSlotClass(index)}>
            <LiveSlot
              slotIndex={index}
              cam={cam}
              cameras={cameras}
              onChangeCamera={changeSlotCamera}
            />
          </div>
        ))}
      </div>
    </div>
  )
}