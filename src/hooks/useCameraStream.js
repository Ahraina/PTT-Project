import { useEffect, useState } from "react"
import { API_BASE_URL, CAMERAS, fetchCameras, getStreamUrl, subscribeDetections } from "../services/api"

export function useCameraStream(camId) {
  const [state, setState] = useState({
    detections:  [],
    fps:         0,
    outputFps:   0,
    bitrateKbps: 0,
    status:      "connecting",
    streamUrl:   null,
    camera:      null,
  })

  useEffect(() => {
    if (!camId) {
      setState(prev => ({ ...prev, status: "offline", camera: null, streamUrl: null }))
      return
    }

    let mounted    = true
    let unsubscribe = () => {}
    let statsTimer  = null

    async function init() {
      try {
        const cameras = await fetchCameras().catch(() => CAMERAS)
        const camera  = cameras.find(c => Number(c.id) === Number(camId))

        if (!mounted) return

        if (!camera) {
          setState(prev => ({ ...prev, status: "offline", camera: null, streamUrl: null }))
          return
        }

        const streamUrl     = getStreamUrl(camId)
        const initialStatus = camera.status === "Online" ? "streaming" : "offline"

        setState(prev => ({ ...prev, camera, streamUrl, status: initialStatus }))

        // WebSocket: detections + status
        unsubscribe = subscribeDetections(camId, payload => {
          if (!mounted) return
          setState(prev => ({
            ...prev,
            camera,
            streamUrl,
            detections:  payload.detections  ?? [],
            bitrateKbps: payload.bitrateKbps ?? prev.bitrateKbps,
            status:      payload.status      ?? prev.status,
          }))
        })

        // Poll /stats every second for fps / outputFps / bitrateKbps
        statsTimer = setInterval(async () => {
          try {
            const res   = await fetch(`${API_BASE_URL}/streams/${camId}/stats`)
            const stats = await res.json()
            if (!mounted) return
            setState(prev => ({
              ...prev,
              fps:         stats.fps         ?? prev.fps,
              outputFps:   stats.outputFps   ?? prev.outputFps,
              bitrateKbps: stats.bitrateKbps ?? prev.bitrateKbps,
              status:      stats.status      ?? prev.status,
            }))
          } catch (err) {
            console.error("Stats poll error:", err)
          }
        }, 1000)

      } catch (err) {
        console.error(err)
        if (mounted) setState(prev => ({ ...prev, status: "error" }))
      }
    }

    init()

    return () => {
      mounted = false
      unsubscribe()
      if (statsTimer) clearInterval(statsTimer)
    }
  }, [camId])

  return state
}