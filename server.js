// server.js
// Simple backend for PTT AI Monitor POC.
// Run:
//   npm run server
//
// Endpoints:
//   GET /api/cameras
//   GET /api/dashboard/summary
//   GET /api/system/status
//   GET /api/streams/:id     (MJPEG stream via FFmpeg)
//   GET /api/streams/:id/stats
//   WS  /ws

import dotenv from "dotenv"
import express from "express"
import cors from "cors"
import os from "os"
import { exec, spawn } from "child_process"
import { WebSocketServer } from "ws"

dotenv.config()

// ── Module-level state (survives across requests) ─────────────────────────────
const nativeFpsCache = {}   // { [camId]: number }  — native FPS from ffprobe
const streamStats = {}      // { [camId]: { fps, outputFps, bytes, bitrateKbps, lastTime, status } }

const app = express()

const PORT = process.env.PORT || 4000
const CAMERA_01_RTSP = process.env.CAMERA_101_RTSP
const CAMERA_02_RTSP = process.env.CAMERA_201_RTSP

console.log("CAMERA_01_RTSP =", CAMERA_01_RTSP)

app.use(cors())
app.use(express.json())

// ── Camera list ───────────────────────────────────────────────────────────────
const cameras = [
  { id: 1, name: "Camera 01", location: "Infra Plus",  ip: "rcms-rtsp.infra-corp.co", rtspUrl: CAMERA_01_RTSP, status: "Online",  active: true  },
  { id: 2, name: "Camera 02", location: "Infra Plus",  ip: "rcms-rtsp.infra-corp.co", rtspUrl: CAMERA_02_RTSP, status: "Online",  active: true  },
  { id: 3, name: "Camera 03", location: "Zone ",       ip: "192.168.101.187",          rtspUrl: "",             status: "Offline", active: false },
  { id: 4, name: "Camera 04", location: "Zone ",       ip: "192.168.101.188",          rtspUrl: "",             status: "Offline", active: false },
  { id: 5, name: "Camera 05", location: "Zone ",       ip: "192.168.101.189",          rtspUrl: "",             status: "Offline", active: false },
  { id: 6, name: "Camera 06", location: "Zone ",       ip: "192.168.101.190",          rtspUrl: "",             status: "Offline", active: false },
]

// ── System helpers ────────────────────────────────────────────────────────────
let lastCpu = snapshotCpu()
const netHistory = []
const cpuHistory = []
const ramHistory = []

function snapshotCpu() {
  const cpus = os.cpus()
  let idle = 0, total = 0
  for (const cpu of cpus) {
    idle  += cpu.times.idle
    total += Object.values(cpu.times).reduce((s, v) => s + v, 0)
  }
  return { idle, total }
}

function getCpuUsage() {
  const current   = snapshotCpu()
  const idleDiff  = current.idle  - lastCpu.idle
  const totalDiff = current.total - lastCpu.total
  lastCpu = current
  if (totalDiff <= 0) return 0
  return Math.round((1 - idleDiff / totalDiff) * 100)
}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return `${d} days ${h}:${String(m).padStart(2, "0")}`
}

function getNetworkMbps() {
  // Placeholder — replace with real /proc/net/dev sampling for production.
  return Math.round(20 + Math.random() * 80)
}

function getDiskInfo() {
  return new Promise(resolve => {
    if (os.platform() === "win32") {
      exec("wmic logicaldisk where DeviceID='C:' get Size,FreeSpace /value", (err, stdout) => {
        if (err) return resolve({ total: 500, free: 250, used: 250 })
        const freeMatch = stdout.match(/FreeSpace=(\d+)/)
        const sizeMatch = stdout.match(/Size=(\d+)/)
        const free  = freeMatch ? Number(freeMatch[1]) / 1024 ** 3 : 250
        const total = sizeMatch ? Number(sizeMatch[1]) / 1024 ** 3 : 500
        resolve({ total: Math.round(total), free: Math.round(free), used: Math.round(total - free) })
      })
      return
    }
    exec("df -k / | tail -1", (err, stdout) => {
      if (err) return resolve({ total: 500, free: 250, used: 250 })
      const p = stdout.trim().split(/\s+/)
      const total = Number(p[1]) / 1024 / 1024
      const used  = Number(p[2]) / 1024 / 1024
      const free  = Number(p[3]) / 1024 / 1024
      resolve({ total: Math.round(total), used: Math.round(used), free: Math.round(free) })
    })
  })
}

function pushHistory(arr, value, limit = 24) {
  arr.push(value)
  if (arr.length > limit) arr.shift()
  return arr
}

// ── ffprobe: get native FPS from RTSP source ─────────────────────────────────
function getCameraNativeFps(rtspUrl) {
  return new Promise(resolve => {
    const ffprobe = spawn("ffprobe", [
      "-v", "error",
      "-rtsp_transport", "tcp",
      "-stimeout", "5000000",
      "-select_streams", "v:0",
      "-show_entries", "stream=avg_frame_rate,r_frame_rate",
      "-of", "json",
      rtspUrl,
    ])

    let output = ""
    ffprobe.stdout.on("data", chunk => { output += chunk.toString() })
    ffprobe.stderr.on("data", chunk => { console.log("FFPROBE:", chunk.toString()) })

    ffprobe.on("close", () => {
      try {
        const data   = JSON.parse(output)
        const stream = data.streams?.[0]
        const rate   = stream?.avg_frame_rate || stream?.r_frame_rate
        if (!rate || rate === "0/0") return resolve(0)
        const [num, den] = rate.split("/").map(Number)
        resolve(Number((den ? num / den : num).toFixed(1)))
      } catch {
        resolve(0)
      }
    })
  })
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.get("/api/cameras", (_req, res) => res.json(cameras))

app.get("/api/dashboard/summary", (_req, res) => {
  res.json({
    totalCamera:     cameras.length,
    activeCamera:    cameras.filter(c => c.active).length,
    onlineCamera:    cameras.filter(c => c.status === "Online").length,
    detectionsToday: 0,
  })
})

app.get("/api/system/status", async (_req, res) => {
  const cpu      = getCpuUsage()
  const totalMem = os.totalmem()
  const freeMem  = os.freemem()
  const ram      = Math.round(((totalMem - freeMem) / totalMem) * 100)
  const network  = getNetworkMbps()
  const disk     = await getDiskInfo()

  res.json({
    serverName: os.hostname(),
    os:         `${os.type()} ${os.release()}`,
    cpuModel:   os.cpus()[0]?.model || "Unknown CPU",
    cpuCores:   os.cpus().length,
    ram_gb:     `${Math.round(totalMem / 1024 ** 3)} GB`,
    uptime:     formatUptime(os.uptime()),

    totalCamera:     cameras.length,
    activeCamera:    cameras.filter(c => c.active).length,
    onlineCamera:    cameras.filter(c => c.status === "Online").length,
    detectionsToday: 0,

    cpu, ram, network,
    networkMax: 1000,

    storageUsed:  disk.used,
    storageFree:  disk.free,
    storageTotal: disk.total,

    cpuHistory: pushHistory(cpuHistory, cpu),
    ramHistory: pushHistory(ramHistory, ram),
    netHistory: pushHistory(netHistory, network),
  })
})

// ── Stream stats (must be registered BEFORE /:id to avoid Express matching "stats" as an id) ──
app.get("/api/streams/:id/stats", (req, res) => {
  const id   = Number(req.params.id)
  const stat = streamStats[id]

  res.json({
    fps:         stat?.fps         ?? 0,   // native FPS from camera
    outputFps:   stat?.outputFps   ?? 0,   // actual FPS delivered to client
    bitrateKbps: stat?.bitrateKbps ?? 0,
    status:      stat?.status      ?? "offline",
  })
})

// ── MJPEG stream ──────────────────────────────────────────────────────────────
app.get("/api/streams/:id", (req, res) => {
  const id     = Number(req.params.id)
  const camera = cameras.find(c => c.id === id)

  if (!camera || !camera.rtspUrl) {
    return res.status(404).json({ message: "Camera stream not found" })
  }

  // Initialise per-stream stats
  streamStats[id] = {
    fps:         nativeFpsCache[id] ?? 0,   // native FPS from camera (filled async)
    outputFps:   0,                          // actual FPS delivered to client
    bytes:       0,
    bitrateKbps: 0,
    frameCount:  0,
    lastTime:    Date.now(),
    status:      "streaming",
  }

  // Fetch native FPS if not cached yet
  if (nativeFpsCache[id]) {
    streamStats[id].fps = nativeFpsCache[id]
  } else {
    getCameraNativeFps(camera.rtspUrl).then(nativeFps => {
      nativeFpsCache[id] = nativeFps
      if (streamStats[id]) streamStats[id].fps = nativeFps
      console.log(`Camera ${id} native FPS =`, nativeFps)
    })
  }

  res.writeHead(200, {
    "Content-Type": "multipart/x-mixed-replace; boundary=ffmpeg",
    "Cache-Control": "no-cache",
    "Connection":    "close",
    "Pragma":        "no-cache",
  })

  const ffmpeg = spawn("ffmpeg", [
    "-rtsp_transport", "tcp",
    "-i", camera.rtspUrl,
    "-an",
    "-vf", "scale=1280:-1",
    "-f", "mpjpeg",
    "-q:v", "5",
    "pipe:1",
  ])

  // Count JPEG frames delivered to client for accurate output-FPS measurement
  ffmpeg.stdout.on("data", chunk => {
    streamStats[id].bytes += chunk.length

    // Each JPEG starts with SOI marker FF D8
    let pos = 0
    while (pos < chunk.length - 1) {
      if (chunk[pos] === 0xff && chunk[pos + 1] === 0xd8) {
        streamStats[id].frameCount++
        pos += 2
      } else {
        pos++
      }
    }

    res.write(chunk)
  })

  ffmpeg.stderr.on("data", data => { console.log("FFMPEG:", data.toString()) })
  ffmpeg.on("close", code => { console.log("FFMPEG EXIT CODE:", code) })

  // Every second: compute outputFps + bitrate, then reset counters
  const fpsTimer = setInterval(() => {
    const now     = Date.now()
    const elapsed = (now - streamStats[id].lastTime) / 1000

    if (elapsed > 0) {
      streamStats[id].outputFps   = Math.round(streamStats[id].frameCount / elapsed)
      streamStats[id].bitrateKbps = Math.round((streamStats[id].bytes * 8) / elapsed / 1000)
      streamStats[id].frameCount  = 0
      streamStats[id].bytes       = 0
      streamStats[id].lastTime    = now
    }
  }, 1000)

  req.on("close", () => {
    clearInterval(fpsTimer)
    if (streamStats[id]) streamStats[id].status = "offline"
    ffmpeg.kill("SIGKILL")
  })
})

// ── HTTP + WebSocket server ───────────────────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log(`API server running at http://localhost:${PORT}`)
})

const wss = new WebSocketServer({ server, path: "/ws" })

wss.on("connection", ws => {
  const timer = setInterval(() => {
    if (ws.readyState !== ws.OPEN) return
    ws.send(JSON.stringify({ status: "streaming", fps: 0, bitrateKbps: 0, detections: [] }))
  }, 1000)

  ws.on("close", () => clearInterval(timer))
})