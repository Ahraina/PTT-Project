# PTT AI Monitor POC

## Run frontend only with mock data
```powershell
npm install
npm run dev
```

## Run with real backend API for system resources
Create `.env` from `.env.example` and set:

```env
VITE_USE_MOCK=false
```

Then open 2 terminals:

Terminal 1:
```powershell
npm run server
```

Terminal 2:
```powershell
npm run dev
```

Open:
```text
http://localhost:5173
```

## API endpoints
- GET `/api/cameras`
- GET `/api/dashboard/summary`
- GET `/api/system/status`
- GET `/api/streams/:id` placeholder
- WS `/ws/detections/:id`

## Important RTSP note
Browser cannot open raw RTSP directly. Backend must convert RTSP to MJPEG/HLS/WebRTC before the frontend can display it.
