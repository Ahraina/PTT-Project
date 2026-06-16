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

import pg from "pg"
import dotenv from "dotenv"
import express from "express"
import cors from "cors"
import os from "os"
import { exec, spawn } from "child_process"
import { WebSocketServer } from "ws"
import fs from "fs"
import path from "path"

dotenv.config()


// ── Module-level state (survives across requests) ─────────────────────────────
const nativeFpsCache = {}  
const streamStats = {}  
const recordingProcesses = {}

// -- Postgresql connection pool
const { Pool } = pg
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "ptt_ai",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres123",
})
pool.connect()
  .then(() => {
    console.log("✅ PostgreSQL Connected")
  })
  .catch(err => {
    console.error("❌ PostgreSQL Error:", err)
  })

const app = express()

const PORT = process.env.PORT || 4000
const CAMERA_01_RTSP = process.env.CAMERA_101_RTSP
const CAMERA_02_RTSP = process.env.CAMERA_201_RTSP

console.log("CAMERA_01_RTSP =", CAMERA_01_RTSP)

app.use(cors())
app.use(express.json())
app.use(
  "/snapshots",
  express.static(
    path.join(process.cwd(), "snapshots")
  )
)
app.use("/recordings",
  express.static(
    path.join(process.cwd(),"recordings")
  )
)

app.use("/thumbnails",
  express.static(
    path.join(process.cwd(),"thumbnails")
  )
)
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
      "-timeout", "5000000",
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

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.get("/api/cameras", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        camera_name AS name,
        location,
        ip_address AS ip,
        rtsp_url AS "rtspUrl",
        hls_url AS "hlsUrl",
        username,
        password,
        status,
        active
      FROM cameras
      ORDER BY id
    `)

    res.json(result.rows)
  } catch (err) {
    console.error("GET /api/cameras error:", err)
    res.status(500).json({ message: "Failed to fetch cameras" })
  }
})


app.post("/api/cameras", async (req, res) => {
  try {
    const { name, location, ip, rtspUrl, hlsUrl, username, password, status, active } = req.body

    const result = await pool.query(
      `
      INSERT INTO cameras
      (camera_name, location, ip_address, rtsp_url, hls_url, username, password, status, active)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING
        id,
        camera_name AS name,
        location,
        ip_address AS ip,
        rtsp_url AS "rtspUrl",
        hls_url AS "hlsUrl",
        username,
        password,
        status,
        active
      `,
      [
        name,
        location,
        ip,
        rtspUrl,
        hlsUrl,
        username,
        password,
        status || "Offline",
        active ?? false,
      ]
    )

    res.status(201).json(result.rows[0])
  } catch (err) {
    console.error("POST /api/cameras error:", err)
    res.status(500).json({ message: "Failed to create camera" })
  }
})


app.get("/api/recordings", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        r.id,
        r.camera_id AS "cameraId",
        c.camera_name AS "cameraName",
        c.location,
        r.file_path AS "filePath",
        r.thumbnail_path AS "thumbnailPath",
        r.start_time AS "startTime",
        r.end_time AS "endTime",
        r.duration_seconds AS "durationSeconds",
        r.status,
        r.created_at AS "createdAt"
      FROM recordings r
      LEFT JOIN cameras c ON c.id = r.camera_id
      ORDER BY r.start_time DESC
    `)

    res.json(result.rows)
  } catch (err) {
    console.error("GET /api/recordings error:", err)
    res.status(500).json({ message: "Failed to fetch recordings" })
  }
})
app.put("/api/cameras/:id", async (req, res) => {
  try {
    const id = Number(req.params.id)
    const { name, location, ip, rtspUrl, hlsUrl, username, password, status, active } = req.body

    const result = await pool.query(
      `
      UPDATE cameras
      SET
        camera_name = $1,
        location = $2,
        ip_address = $3,
        rtsp_url = $4,
        hls_url = $5,
        username = $6,
        password = $7,
        status = $8,
        active = $9
      WHERE id = $10
      RETURNING
        id,
        camera_name AS name,
        location,
        ip_address AS ip,
        rtsp_url AS "rtspUrl",
        hls_url AS "hlsUrl",
        username,
        password,
        status,
        active
      `,
      [name, location, ip, rtspUrl, hlsUrl, username, password, status, active, id]
    )

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Camera not found" })
    }

    res.json(result.rows[0])
  } catch (err) {
    console.error("PUT /api/cameras/:id error:", err)
    res.status(500).json({ message: "Failed to update camera" })
  }
})
app.delete("/api/cameras/:id", async (req, res) => {
  try {
    const id = Number(req.params.id)

    const result = await pool.query(
      "DELETE FROM cameras WHERE id = $1 RETURNING id",
      [id]
    )

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Camera not found" })
    }

    res.json({ message: "Camera deleted", id })
  } catch (err) {
    console.error("DELETE /api/cameras/:id error:", err)
    res.status(500).json({ message: "Failed to delete camera" })
  }
})

// ---------- Download Button ------------ //
app.get("/api/recordings/:id/download", async (req, res) => {
  const result = await pool.query(
    "SELECT * FROM recordings WHERE id = $1",
    [Number(req.params.id)]
  )

  const record = result.rows[0]

  if (!record) {
    return res.status(404).json({
      message: "Recording not found"
    })
  }

  const filePath = path.join(
    process.cwd(),
    record.file_path.replace(/^\/+/, "")
  )

  res.download(filePath)
})

app.post("/api/cameras/:id/snapshot", async (req, res) => {
  try {
    const cameraId = Number(req.params.id)

    const result = await pool.query(
      `
      SELECT
        id,
        camera_name,
        rtsp_url
      FROM cameras
      WHERE id = $1
      `,
      [cameraId]
    )

    const camera = result.rows[0]

    if (!camera || !camera.rtsp_url) {
      return res.status(404).json({
        message: "Camera not found"
      })
    }

    const snapshotsDir = path.join(process.cwd(), "snapshots")

    if (!fs.existsSync(snapshotsDir)) {
      fs.mkdirSync(snapshotsDir, { recursive: true })
    }

    const filename = `camera-${cameraId}-${Date.now()}.jpg`

    const filepath = path.join(
      snapshotsDir,
      filename
    )

    const ffmpeg = spawn("ffmpeg", [
      "-rtsp_transport",
      "tcp",
      "-i",
      camera.rtsp_url,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      filepath
    ])

    ffmpeg.on("close", code => {
      if (code !== 0) {
        return res.status(500).json({
          message: "Screenshot failed"
        })
      }

      res.json({
        success: true,
        file: filename,
        path: `/snapshots/${filename}`
      })
    })

  } catch (err) {
    console.error(err)

    res.status(500).json({
      message: "Snapshot error"
    })
  }
})

app.get("/api/dashboard/summary", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*)::int AS "totalCamera",
        COUNT(*) FILTER (WHERE active = true)::int AS "activeCamera"
      FROM cameras
    `)

    const onlineCamera = Object.values(streamStats)
      .filter(s => s.status === "streaming")
      .length

    res.json({
      ...result.rows[0],
      onlineCamera,
      detectionsToday: 0,
    })

  } catch (err) {
    console.error(err)
    res.status(500).json({
      message: "Failed to fetch dashboard summary"
    })
  }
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

function buildRtspUrl(rtspUrl, username, password) {
  if (!rtspUrl) return ""

  // ถ้า URL มี user:pass อยู่แล้ว ไม่ต้องทำซ้ำ
  if (rtspUrl.includes("@")) return rtspUrl

  if (!username || !password) return rtspUrl

  return rtspUrl.replace("rtsp://", `rtsp://${encodeURIComponent(username)}:${encodeURIComponent(password)}@`)
}

// ── MJPEG stream ──────────────────────────────────────────────────────────────
app.get("/api/streams/:id", async (req, res) => {
  const id = Number(req.params.id)

  const result = await pool.query(
    `
    SELECT
      id,
      camera_name AS name,
      location,
      ip_address AS ip,
      rtsp_url AS "rtspUrl",
      hls_url AS "hlsUrl",
      username,
      password,
      status,
      active
    FROM cameras
    WHERE id = $1
    `,
    [id]
  )

  const camera = result.rows[0]

const streamSource = camera?.rtspUrl
  ? buildRtspUrl(camera.rtspUrl, camera.username, camera.password)
  : camera?.hlsUrl

if (!camera || !streamSource) {
  return res.status(404).json({
    message: "Camera stream not found"
  })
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
    getCameraNativeFps(streamSource).then(nativeFps => {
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
    "-i", streamSource,
    "-an",
    "-vf", "scale=1280:-1",
    "-f", "mpjpeg",
    "-q:v", "5",
    "-progress", "pipe:2",
    "pipe:1",
  ])

  ffmpeg.stdout.on("data", chunk => {
  streamStats[id].bytes += chunk.length

  // นับจำนวน frame จาก MJPEG boundary
  const text = chunk.toString("binary")
  const matches = text.match(/--ffmpeg/g)
  if (matches) {
    streamStats[id].frameCount += matches.length
  }

  res.write(chunk)
})

  // Parse ffmpeg -progress lines from stderr for accurate fps + bitrate
  // e.g. "fps=25.00" or "bitrate=1234.5kbits/s"
  let stderrBuf = ""
  ffmpeg.stderr.on("data", data => {
    stderrBuf += data.toString()
    const lines = stderrBuf.split("\n")
    stderrBuf = lines.pop()

    for (const line of lines) {
      const fpsMath = line.match(/^fps=\s*([\d.]+)/)
      if (fpsMath) {
        const val = parseFloat(fpsMath[1])
        if (val > 0) streamStats[id].outputFps = Math.round(val)
      }
      const bitMath = line.match(/^bitrate=\s*([\d.]+)kbits/)
      if (bitMath) {
        const val = parseFloat(bitMath[1])
        if (val > 0) streamStats[id].bitrateKbps = Math.round(val)
      }
    }
  })

  ffmpeg.on("close", code => { console.log("FFMPEG EXIT CODE:", code) })

  // Fallback bitrate calc from byte count
  const fpsTimer = setInterval(() => {
  const now = Date.now()
  const elapsed = (now - streamStats[id].lastTime) / 1000

  if (elapsed > 0) {
    streamStats[id].outputFps = Math.round(streamStats[id].frameCount / elapsed)

    streamStats[id].bitrateKbps = Math.round((streamStats[id].bytes * 8) / elapsed / 1000)
  }

  streamStats[id].frameCount = 0
  streamStats[id].bytes = 0
  streamStats[id].lastTime = now
}, 1000)

  req.on("close", () => {
    clearInterval(fpsTimer)
    if (streamStats[id]) streamStats[id].status = "offline"
    ffmpeg.kill("SIGKILL")
  })
})
app.delete("/api/recordings/:id", async (req, res) => {
  try {
    const id = Number(req.params.id)

    const result = await pool.query(
      `
      SELECT *
      FROM recordings
      WHERE id = $1
      `,
      [id]
    )

    const record = result.rows[0]

    if (!record) {
      return res.status(404).json({
        message: "Recording not found"
      })
    }

    // ลบไฟล์ mp4
    if (record.file_path) {
      const filePath = path.join(
        process.cwd(),
        record.file_path.replace(/^\/+/, "")
      )

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath)
      }
    }

    // ลบ thumbnail
    if (record.thumbnail_path) {
      const thumbPath = path.join(
        process.cwd(),
        record.thumbnail_path.replace(/^\/+/, "")
      )

      if (fs.existsSync(thumbPath)) {
        fs.unlinkSync(thumbPath)
      }
    }

    await pool.query(
      `DELETE FROM recordings WHERE id = $1`,
      [id]
    )

    res.json({
      success: true
    })

  } catch (err) {
    console.error(err)

    res.status(500).json({
      message: "Delete recording failed"
    })
  }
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

const VALID_DIRECTIONS = ["up", "down", "left", "right", "upleft", "upright", "downleft", "downright", "stop"]

async function getCameraById(id) {
  const result = await pool.query(
    `SELECT id, camera_name AS name, ip_address AS ip,
            username, password, status, active
     FROM cameras WHERE id = $1`,
    [Number(id)]
  )
  return result.rows[0] || null
}

function basicAuth(username, password) {
  return "Basic " + Buffer.from(`${username}:${password}`).toString("base64")
}

app.post("/api/cameras/:id/ptz/move", async (req, res) => {
  try {
    const { direction, speed = 5 } = req.body

    if (!VALID_DIRECTIONS.includes(direction)) {
      return res.status(400).json({ message: `Invalid direction: ${direction}` })
    }

    const cam = await getCameraById(req.params.id)
    if (!cam) return res.status(404).json({ message: "Camera not found" })
    if (!cam.ip || !cam.username || !cam.password) {
      return res.status(400).json({ message: "Missing camera credentials" })
    }

    const url = `http://${cam.ip}/cgi-bin/ptz.cgi?action=move&direction=${direction}&speed=${speed}`
    const r = await fetch(url, {
      headers: { Authorization: basicAuth(cam.username, cam.password) },
      signal: AbortSignal.timeout(3000),   // timeout 3 วิ ไม่ค้างรอ
    })

    const text = await r.text()
    res.json({ ok: r.ok, status: r.status, url, response: text })

  } catch (err) {
    if (err.name === "TimeoutError") {
      return res.status(504).json({ message: "Camera timeout — ตรวจสอบ IP และ network" })
    }
    console.error("PTZ move error:", err)
    res.status(500).json({ message: "PTZ move failed" })
  }
})

app.post("/api/cameras/:id/ptz/stop", async (req, res) => {
  try {
    const cam = await getCameraById(req.params.id)
    if (!cam) return res.status(404).json({ message: "Camera not found" })

    const url = `http://${cam.ip}/cgi-bin/ptz.cgi?action=stop`
    const r = await fetch(url, {
      headers: { Authorization: basicAuth(cam.username, cam.password) },
      signal: AbortSignal.timeout(3000),
    })

    res.json({ ok: r.ok, status: r.status })
  } catch (err) {
    res.status(500).json({ message: "PTZ stop failed" })
  }
})


// ---- API Start Record ----- //
app.post("/api/cameras/:id/record/start", async (req, res) => {
  try {
    const cameraId = Number(req.params.id)

    if (recordingProcesses[cameraId]) {
      return res.status(400).json({ message: "Camera is already recording" })
    }

    const result = await pool.query(
      `
      SELECT
        id,
        camera_name AS name,
        rtsp_url AS "rtspUrl",
        username,
        password
      FROM cameras
      WHERE id = $1
      `,
      [cameraId]
    )

    const camera = result.rows[0]

    if (!camera || !camera.rtspUrl) {
      return res.status(404).json({ message: "Camera RTSP not found" })
    }

    const streamSource = buildRtspUrl(
      camera.rtspUrl,
      camera.username,
      camera.password
    )

    const recordingsDir = path.join(process.cwd(), "recordings")
    ensureDir(recordingsDir)

    const startTime = new Date()
    const safeName = camera.name.replace(/\s+/g, "-").toLowerCase()
    const filename = `${safeName}-${Date.now()}.mp4`
    const fileFullPath = path.join(recordingsDir, filename)
    const filePath = `/recordings/${filename}`

    const insert = await pool.query(
      `
      INSERT INTO recordings
      (camera_id, file_path, start_time, status)
      VALUES ($1, $2, $3, 'recording')
      RETURNING id
      `,
      [cameraId, filePath, startTime]
    )

    const recordingId = insert.rows[0].id

    const ffmpeg = spawn("ffmpeg", [
      "-rtsp_transport", "tcp",
      "-fflags", "+genpts",
      "-use_wallclock_as_timestamps", "1",
      "-i", streamSource,

      "-an",
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-tune", "zerolatency",
      "-pix_fmt", "yuv420p",

      "-reset_timestamps", "1",
      "-avoid_negative_ts", "make_zero",
      "-movflags", "+faststart",

      fileFullPath,
    ])

    recordingProcesses[cameraId] = {
      process: ffmpeg,
      recordingId,
      startTime,
      fileFullPath,
      filePath,
    }

    ffmpeg.stderr.on("data", data => {
      console.log(`RECORD ${cameraId}:`, data.toString())
    })

    ffmpeg.on("close", async () => {
  const rec = recordingProcesses[cameraId]
  if (!rec) return

  const endTime = new Date()

  const durationSeconds = Math.max(
    1,
    Math.round((endTime - rec.startTime) / 1000)
  )

  // ===== สร้าง Thumbnail =====

  const thumbnailsDir = path.join(process.cwd(), "thumbnails")
  ensureDir(thumbnailsDir)

  const thumbFilename = `thumb-${rec.recordingId}.jpg`
  const thumbFullPath = path.join(thumbnailsDir, thumbFilename)
  const thumbPath = `/thumbnails/${thumbFilename}`

  await new Promise((resolve) => {
    const thumb = spawn("ffmpeg", [
      "-i",
      rec.fileFullPath,
      "-ss",
      "00:00:00.5",
      "-frames:v",
      "1",
      "-q:v",
      "2",
      thumbFullPath,
    ])

    thumb.on("close", resolve)
  })

  // ===== update DB =====

  await pool.query(
    `
    UPDATE recordings
    SET
      end_time = $1,
      duration_seconds = $2,
      status = 'completed',
      thumbnail_path = $3
    WHERE id = $4
    `,
    [
      endTime,
      durationSeconds,
      thumbPath,
      rec.recordingId,
    ]
  )

  delete recordingProcesses[cameraId]
})
 res.json({
      success: true,
      recordingId,
      filePath,
      status: "recording",
    })

  } catch (err) {
    console.error("Start recording error:", err)
    res.status(500).json({ message: "Start recording failed" })
  }
})

// ------- API STOP Recording ------- //
app.post("/api/cameras/:id/record/stop", async (req, res) => {
  try {
    const cameraId = Number(req.params.id)
    const rec = recordingProcesses[cameraId]

    if (!rec) {
      return res.status(404).json({ message: "No active recording" })
    }

    rec.process.kill("SIGINT")

    res.json({
      success: true,
      recordingId: rec.recordingId,
      message: "Stopping recording",
    })

  } catch (err) {
    console.error("Stop recording error:", err)
    res.status(500).json({ message: "Stop recording failed" })
  }
})