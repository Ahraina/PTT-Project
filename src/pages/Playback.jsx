import React, { useEffect, useState } from "react"
import { fetchRecordings } from "../services/api"
import { FiDownload } from "react-icons/fi"
import { FiTrash2 } from "react-icons/fi"

const ITEMS_PER_PAGE = 4


export default function Playback() {
  const [recordings, setRecordings] = useState([])
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    fetchRecordings()
      .then(setRecordings)
      .catch(console.error)
  }, [])

  const totalPages = Math.ceil(recordings.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const displayRecords = recordings.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  const [selectedVideo, setSelectedVideo] = useState(null)

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-white rounded-xl border p-4 flex items-center justify-between gap-4">
        <div className="flex flex-wrap gap-3 items-center">
          <input type="date" className="border rounded px-3 py-2" />
          <input type="time" className="border rounded px-3 py-2" />
          <input type="time" className="border rounded px-3 py-2" />

          <button className="bg-blue-500 text-white px-4 py-2 rounded">
            Search
          </button>

          <button className="bg-gray-200 px-4 py-2 rounded">
            Clear
          </button>
        </div>

        <div className="bg-gray-50 rounded-xl px-5 py-3 border min-w-[130px]">
          <p className="text-sm text-gray-500">Total Record</p>
          <p className="text-3xl font-bold">{recordings.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {displayRecords.map(record => (
          <div
            key={record.id}
            className="bg-white rounded-xl overflow-hidden border border-gray-200 shadow-sm"
          >
            <div className="relative">
              <img
                src={`${import.meta.env.VITE_API_BASE_URL.replace("/api","")}${record.thumbnailPath}`}
                className="w-full h-36 object-cover cursor-pointer"
                onClick={() => setSelectedVideo(record)}
              />
              <button
                onClick={() => {
                  window.location.href =
                     `${import.meta.env.VITE_API_BASE_URL}/recordings/${record.id}/download`
                }}
                className="absolute top-2 right-12
                            w-8 h-8
                            flex items-center justify-center
                            bg-white/90
                            border border-gray-200
                            rounded-lg
                            text-gray-700
                            hover:bg-blue-50
                            hover:text-blue-600
                            transition"
              >
                <FiDownload size={16} />
              </button>

                <button
                onClick={async () => {
                  const ok = confirm(
                    `Delete recording from ${record.cameraName}?`
                  )

                  if (!ok) return

                  try {
                    const res = await fetch(
                      `${import.meta.env.VITE_API_BASE_URL}/recordings/${record.id}`,
                      {
                        method: "DELETE"
                      }
                    )

                    if (!res.ok) {
                      throw new Error("Delete failed")
                    }

                    setRecordings(prev =>
                      prev.filter(r => r.id !== record.id)
                    )

                  } catch (err) {
                    console.error(err)
                    alert("Delete failed")
                  }
                }}
                className="absolute top-2 right-2
                            w-8 h-8
                            flex items-center justify-center
                            bg-white/90
                            border border-gray-200
                            rounded-lg
                            text-gray-700
                            hover:bg-red-50
                            hover:text-red-600
                            transition"
              >
                <FiTrash2 size={16} />
              </button>

              <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white px-3 py-2">
                <p className="font-semibold text-sm">{record.cameraName}</p>
                <p className="text-xs opacity-90">
                  {new Date(record.startTime).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-gray-500">Location</p>
                <p className="font-medium text-sm">{record.location}</p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Duration</p>
                <p className="font-medium text-sm">
                  {Math.floor(record.durationSeconds / 60)} min
                </p>
              </div>

              <span className="bg-green-100 text-green-700 border border-green-200 px-2 py-1 rounded text-xs">
                {record.status}
              </span>
            </div>
          </div>
        ))}
      </div>

      {recordings.length === 0 && (
        <div className="bg-white rounded-xl border py-20 text-center text-gray-400">
          No recordings found
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-3 mt-4">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            className="w-10 h-10 rounded-full bg-white border disabled:opacity-40"
          >
            «
          </button>

          <button
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="w-10 h-10 rounded-full bg-white border disabled:opacity-40"
          >
            ‹
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
            <button
              key={page}
              onClick={() => setCurrentPage(page)}
              className={`w-10 h-10 rounded-full border ${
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
            className="w-10 h-10 rounded-full bg-white border disabled:opacity-40"
          >
            ›
          </button>

          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages}
            className="w-10 h-10 rounded-full bg-white border disabled:opacity-40"
          >
            »
          </button>
        </div>
      )}
      {selectedVideo && (
  <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
    <div className="bg-white rounded-xl w-[900px] overflow-hidden">

      <div className="flex justify-between items-center p-4 border-b">
        <h2 className="font-semibold">
          {selectedVideo.cameraName}
        </h2>

        <button
          onClick={() => setSelectedVideo(null)}
          className="text-xl"
        >
          ✕
        </button>
      </div>

      <video
        controls
        autoPlay
        className="w-full bg-black"
        src={`${import.meta.env.VITE_API_BASE_URL.replace("/api","")}${selectedVideo.filePath}`}
      />

      <div className="p-4 text-sm text-gray-600">
        <p>Location: {selectedVideo.location}</p>

        <p>
          Start:
          {" "}
          {new Date(selectedVideo.startTime).toLocaleString()}
        </p>

        <p>
          Duration:
          {" "}
          {Math.floor(selectedVideo.durationSeconds / 60)}
          {" "}
          min
        </p>
      </div>

    </div>
  </div>
)}
    </div>
  )
}