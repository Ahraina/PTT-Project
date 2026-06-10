// src/services/api.js
// Central API layer for POC.
// Frontend calls only this file, so later backend integration will be easier.
//
// Mock mode:
//   VITE_USE_MOCK=true npm run dev
//
// Real backend mode:
//   VITE_USE_MOCK=false npm run dev
//   npm run server
//
// IMPORTANT: Browsers cannot display RTSP URLs directly.
// A backend service must convert RTSP -> MJPEG/HLS/WebRTC before <img>/<video> can show it.

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api"
export const WS_BASE_URL =
  import.meta.env.VITE_WS_BASE_URL ||
  `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`
  

export const USE_MOCK = String(import.meta.env.VITE_USE_MOCK ?? "true") === "true"

export const MOCK_CAMERAS = [
  { id: 1, name: "Camera 01", location: "Yak Asok", ip: "192.168.101.185", status: "Online",  active: true  },
  { id: 2, name: "Camera 02", location: "Infra plus", ip: "192.168.101.186", status: "Online",  active: true  },
  { id: 3, name: "Camera 03", location: "Zone B - Gas Pipeline East",  ip: "192.168.101.187", status: "Offline", active: false },
  { id: 4, name: "Camera 04", location: "Zone B - Gas Pipeline West",  ip: "192.168.101.188", status: "Offline",  active: false },
  { id: 5, name: "Camera 05", location: "Zone C - Entrance Gate",       ip: "192.168.101.189", status: "offline",  active: false },
  { id: 6, name: "Camera 06", location: "Zone C - Control Room",        ip: "192.168.101.190", status: "offline",  active: false },
]

// Backward compatibility for existing pages.
// Later this can be removed after all pages use fetchCameras().
export const CAMERAS = MOCK_CAMERAS

async function apiGet(path) {
  const res = await fetch(`${API_BASE_URL}${path}`)
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`)
  return res.json()
}

export async function fetchCameras() {
  if (USE_MOCK) return MOCK_CAMERAS
  return apiGet("/cameras")
}

export async function fetchSystemStatus() {
  if (USE_MOCK) return makeMockSystemStatus()
  return apiGet("/system/status")
}

export async function fetchDashboardSummary() {
  if (USE_MOCK) {
    const cameras = MOCK_CAMERAS
    return {
      totalCamera: cameras.length,
      activeCamera: cameras.filter(c => c.active).length,
      onlineCamera: cameras.filter(c => c.status === "Online").length,
      detectionsToday: 5,
    }
  }
  return apiGet("/dashboard/summary")
}

export async function fetchRecordings() {
  if (USE_MOCK) {
    return [
      {
        id: 1,
        cameraId: 3,
        cameraName: "Camera 101",
        location: "Yak Asok",
        filePath: "/recordings/cam-101-demo.mp4",
        startTime: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        endTime: new Date().toISOString(),
        durationSeconds: 600,
        status: "completed",
      },
    ]
  }

  return apiGet("/recordings")
}


export function getStreamUrl(id) {
  return `${API_BASE_URL}/streams/${id}`
}
export function subscribeDetections(camId, cb) {
  if (USE_MOCK) return mockDetectionStream(camId, cb)

  const ws = new WebSocket(WS_BASE_URL)

  ws.onmessage = (event) => {
    try {
      cb(JSON.parse(event.data))
    } catch {
      cb({ detections: [], fps: 0, bitrateKbps: 0, status: "error" })
    }
  }

  ws.onerror = () => {
    cb({ detections: [], fps: 0, bitrateKbps: 0, status: "error" })
  }

  return () => ws.close()
}
// ── Mock internals ────────────────────────────────────────
const LABELS = ["excavator", "dump truck", "crane", "bulldozer", "backhoe"]

function makeMockSystemStatus() {
  const cpu = Math.round(45 + Math.random() * 20)
  const ram = Math.round(50 + Math.random() * 18)
  const network = Math.round(120 + Math.random() * 80)

  return {
    serverName: "AI-Monitor-POC",
    os: "Windows / Linux",
    cpuModel: "POC Server CPU",
    cpuCores: 8,
    ram_gb: "32 GB",
    uptime: "Mock mode",

    totalCamera: MOCK_CAMERAS.length,
    activeCamera: MOCK_CAMERAS.filter(c => c.active).length,
    onlineCamera: MOCK_CAMERAS.filter(c => c.status === "Online").length,
    detectionsToday: 5,

    cpu,
    ram,
    network,
    networkMax: 1000,

    storageUsed: 120,
    storageFree: 380,
    storageTotal: 500,

    cpuHistory: Array.from({ length: 24 }, (_, i) => Math.round(cpu + 10 * Math.sin(i / 3) + Math.random() * 5)),
    ramHistory: Array.from({ length: 24 }, (_, i) => Math.round(ram + 8 * Math.sin(i / 4) + Math.random() * 5)),
    netHistory: Array.from({ length: 24 }, (_, i) => Math.round(network + 30 * Math.sin(i / 2.5) + Math.random() * 10)),
  }
}

function mockDetectionStream(camId, cb) {
  let frame = 0
  const timer = setInterval(() => {
    frame += 1
    const cam = MOCK_CAMERAS.find(c => c.id === camId)

    if (!cam || cam.status !== "Online") {
      cb({ detections: [], fps: 0, bitrateKbps: 0, status: "offline" })
      return
    }

    const detections = frame % 120 < 10
      ? [{
          label: LABELS[Math.floor(Math.random() * LABELS.length)],
          conf: 0.72 + Math.random() * 0.25,
          bbox: [80, 60, 180, 140],
        }]
      : []

    cb({
      detections,
      fps: (20 + Math.random() * 5).toFixed(1),
      bitrateKbps: 1800 + Math.floor(Math.random() * 500),
      status: "streaming",
    })
  }, 800)

  return () => clearInterval(timer)
}
