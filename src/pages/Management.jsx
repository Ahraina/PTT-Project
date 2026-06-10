// src/pages/Management.jsx
import React from "react"
import { useEffect, useState } from "react"
import { fetchCameras } from "../services/api"

export default function Management() {
  const [search, setSearch] = useState("")
  const [cameras, setCameras] = useState([])
  const [editing, setEditing] = useState(null)
  const [adding, setAdding] = useState(false)
  const [newCamera, setNewCamera] = useState({
    name: "",
    location: "",
    ip: "",
    rtspUrl: "",
    hlsUrl: "",
    username: "",
    password: "",
    status: "Online",
    active: true,
  })

  useEffect(() => {
    fetchCameras().then(setCameras).catch(console.error)
  }, [])

  const filtered = cameras.filter(c =>
    (c.name || "").toLowerCase().includes(search.toLowerCase()) ||
    (c.location || "").toLowerCase().includes(search.toLowerCase()) ||
    (c.ip || "").includes(search)
  )

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this camera?")) return

    try {
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/cameras/${id}`, {
        method: "DELETE",
      })

      if (!res.ok) throw new Error("Delete failed")

      setCameras(prev => prev.filter(camera => camera.id !== id))
    } catch (err) {
      console.error(err)
      alert("Delete failed")
    }
  }

  const handleSave = async () => {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/cameras/${editing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      })

      if (!res.ok) throw new Error("Update failed")

      const updated = await res.json()
      setCameras(prev => prev.map(c => c.id === updated.id ? updated : c))
      setEditing(null)
    } catch (err) {
      console.error(err)
      alert("Update failed")
    }
  }

  const handleAddCamera = async () => {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/cameras`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newCamera),
      })

      if (!res.ok) throw new Error("Add camera failed")

      const created = await res.json()
      setCameras(prev => [...prev, created])
      setAdding(false)

      setNewCamera({
        name: "",
        location: "",
        ip: "",
        rtspUrl: "",
        username: "",
        password: "",
        status: "Online",
        active: true,
      })
    } catch (err) {
      console.error(err)
      alert("Add camera failed")
    }
  }

  const gridCols = "grid-cols-[60px_1fr_1fr_120px_1fr_120px_1.2fr_170px]"

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-[#2d3448] rounded-lg px-6 py-4">
        <input
          type="text"
          placeholder="Search cameras ..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full bg-transparent text-white placeholder-gray-400 text-base outline-none"
        />
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className={`grid ${gridCols} px-6 py-3 border-b border-gray-200 items-center`}>
          {["No.", "Camera name", "Location", "Status", "Username", "Password", "IP Address"].map(h => (
            <span key={h} className="text-sm font-medium text-gray-700">{h}</span>
          ))}

          <div className="flex justify-end">
            <button
              onClick={() => setAdding(true)}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded text-sm"
            >
              + Add Camera
            </button>
          </div>
        </div>

        {filtered.map((cam, i) => (
          <div
            key={cam.id}
            className={`grid ${gridCols} px-6 py-4 items-center ${
              i % 2 === 0 ? "bg-gray-50" : "bg-white"
            } border-b border-gray-100 last:border-0`}
          >
            <span className="text-gray-700">{cam.id}</span>
            <span className="text-gray-700">{cam.name}</span>
            <span className="text-gray-600">{cam.location}</span>

            <span className={`inline-flex items-center justify-center px-3 py-1 rounded text-sm font-medium w-fit ${
              cam.status === "Online"
                ? "bg-green-100 text-green-700 border border-green-200"
                : "bg-red-100 text-red-600 border border-red-200"
            }`}>
              {cam.status}
            </span>

            <span className="text-gray-600">{cam.username || "—"}</span>
            <span className="text-gray-600">{"••••••"}</span>
            <span className="text-gray-600 font-mono text-sm truncate pr-4">
              {cam.ip || "—"}
            </span>

            <div className="flex gap-2">
              <button
                onClick={() => setEditing(cam)}
                className="px-4 py-1.5 bg-blue-400 hover:bg-blue-500 text-white text-sm rounded transition-colors"
              >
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

      {adding && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg w-[420px]">
            <h2 className="text-lg font-semibold mb-4">Add Camera</h2>

            <input
              className="w-full border p-2 mb-3"
              placeholder="Camera name"
              value={newCamera.name}
              onChange={e => setNewCamera({ ...newCamera, name: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="Location"
              value={newCamera.location}
              onChange={e => setNewCamera({ ...newCamera, location: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="IP Address"
              value={newCamera.ip}
              onChange={e => setNewCamera({ ...newCamera, ip: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="RTSP URL"
              value={newCamera.rtspUrl}
              onChange={e => setNewCamera({ ...newCamera, rtspUrl: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="Stream URL"
              value={newCamera.hlsUrl || ""}
              onChange={e =>
                setNewCamera({
                  ...newCamera,
                  hlsUrl: e.target.value,
                })
              }
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="Username"
              value={newCamera.username}
              onChange={e => setNewCamera({ ...newCamera, username: e.target.value })}
            />

            <input
              type="password"
              className="w-full border p-2 mb-3"
              placeholder="Password"
              value={newCamera.password}
              onChange={e => setNewCamera({ ...newCamera, password: e.target.value })}
            />

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setAdding(false)}
                className="px-4 py-2 rounded border"
              >
                Cancel
              </button>

              <button
                onClick={handleAddCamera}
                className="bg-blue-500 text-white px-4 py-2 rounded"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg w-[420px]">
            <h2 className="text-lg font-semibold mb-4">Edit Camera</h2>

            <input
              className="w-full border p-2 mb-3"
              placeholder="Camera name"
              value={editing.name || ""}
              onChange={e => setEditing({ ...editing, name: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="Location"
              value={editing.location || ""}
              onChange={e => setEditing({ ...editing, location: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="IP Address"
              value={editing.ip || ""}
              onChange={e => setEditing({ ...editing, ip: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="RTSP URL"
              value={editing.rtspUrl || ""}
              onChange={e => setEditing({ ...editing, rtspUrl: e.target.value })}
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="Stream URL"
              value={editing.hlsUrl || ""}
              onChange={e =>
                setEditing({
                  ...editing,
                  hlsUrl: e.target.value,
                })
              }
            />

            <input
              className="w-full border p-2 mb-3"
              placeholder="Username"
              value={editing.username || ""}
              onChange={e => setEditing({ ...editing, username: e.target.value })}
            />

            <input
              type="password"
              className="w-full border p-2 mb-3"
              placeholder="Password"
              value={editing.password || ""}
              onChange={e => setEditing({ ...editing, password: e.target.value })}
            />

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded border"
              >
                Cancel
              </button>

              <button
                onClick={handleSave}
                className="bg-blue-500 text-white px-4 py-2 rounded"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}