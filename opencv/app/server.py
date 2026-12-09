from pathlib import Path
import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse

app = FastAPI(title="OpenCV + Ultralytics Web Server")

HTML_PATH = Path(__file__).parent / "index.html"
MODELS_DIR = Path("/data/models")

_yolo_models: dict[str, object] = {}


def get_yolo_model(model_name: str):
    """Lazy-load and cache YOLO models inside /data/models."""
    if model_name not in _yolo_models:
        from ultralytics import YOLO

        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        model_path = MODELS_DIR / model_name
        _yolo_models[model_name] = YOLO(str(model_path))
    return _yolo_models[model_name]


def detect_motion(frame: np.ndarray, subtractor: cv2.BackgroundSubtractor) -> np.ndarray:
    """Detect moving regions using MOG2 background subtraction and draw bounding boxes."""
    blurred = cv2.GaussianBlur(frame, (5, 5), 0)
    fg_mask = subtractor.apply(blurred)

    # Remove sombras (valor 127 no MOG2) mantendo apenas movimento forte (255)
    _, thresh = cv2.threshold(fg_mask, 200, 255, cv2.THRESH_BINARY)
    dilated = cv2.dilate(thresh, None, iterations=2)

    contours, _ = cv2.findContours(dilated, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    output = frame.copy()
    motion_detected = False

    for contour in contours:
        if cv2.contourArea(contour) < 1200:
            continue
        motion_detected = True
        x, y, w, h = cv2.boundingRect(contour)
        cv2.rectangle(output, (x, y), (x + w, y + h), (0, 255, 0), 2)

    label = "MOVIMENTO DETECTADO" if motion_detected else "Sem movimento"
    color = (0, 0, 255) if motion_detected else (0, 200, 120)
    cv2.putText(output, label, (16, 32), cv2.FONT_HERSHEY_SIMPLEX, 0.85, color, 2, cv2.LINE_AA)
    return output


def run_yolo(frame: np.ndarray, mode: str) -> np.ndarray:
    """Run Ultralytics YOLO inference (detect, pose, or track) on a BGR frame."""
    if mode == "yolo_pose":
        model = get_yolo_model("yolo11n-pose.pt")
        results = model(frame, imgsz=480, conf=0.4, verbose=False)
        return results[0].plot()

    if mode == "yolo_track":
        model = get_yolo_model("yolo11n.pt")
        results = model.track(frame, imgsz=480, conf=0.4, persist=True, verbose=False)
        return results[0].plot()

    model = get_yolo_model("yolo11n.pt")
    results = model(frame, imgsz=480, conf=0.4, verbose=False)
    return results[0].plot()


def process_frame(
    frame: np.ndarray,
    mode: str,
    subtractor: cv2.BackgroundSubtractor | None = None,
) -> np.ndarray:
    """Apply an OpenCV filter or AI detector to a BGR frame based on the selected mode."""
    if mode.startswith("yolo_"):
        return run_yolo(frame, mode)
    if mode == "motion" and subtractor is not None:
        return detect_motion(frame, subtractor)
    if mode == "gray":
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        return cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
    if mode == "canny":
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        edges = cv2.Canny(gray, 80, 180)
        return cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)
    if mode == "blur":
        return cv2.GaussianBlur(frame, (21, 21), 0)
    return frame


@app.get("/", response_class=HTMLResponse)
async def index() -> HTMLResponse:
    return HTMLResponse(HTML_PATH.read_text(encoding="utf-8"))


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "opencv": cv2.__version__}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, mode: str = "normal") -> None:
    await websocket.accept()
    subtractor = (
        cv2.createBackgroundSubtractorMOG2(history=300, varThreshold=25, detectShadows=True)
        if mode == "motion"
        else None
    )
    try:
        while True:
            data = await websocket.receive_bytes()
            np_arr = np.frombuffer(data, dtype=np.uint8)
            frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if frame is None:
                continue

            processed = process_frame(frame, mode, subtractor)
            ok, encoded = cv2.imencode(".jpg", processed, [cv2.IMWRITE_JPEG_QUALITY, 80])
            if ok:
                await websocket.send_bytes(encoded.tobytes())
    except WebSocketDisconnect:
        pass
