import json
import os
import subprocess
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path

import cv2
import numpy as np
import paho.mqtt.client as mqtt
from fastapi import FastAPI
from fastapi.responses import HTMLResponse, JSONResponse, Response

MQTT_HOST = os.getenv("MQTT_HOST", "mosquitto")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
RTSP_URL = os.getenv("RTSP_URL", "rtsp://mediamtx:8554/portao")
VIDEO_PATH = Path("/media/portao.mp4")

state = {
    "portao": "OFF",
    "motion": "OFF",
    "sirene": "OFF",
    "luz_garagem": "OFF",
    "luz_portao": "OFF",
}

mqtt_client: mqtt.Client | None = None
stop_event = threading.Event()


def generate_sample_video(path: Path) -> None:
    """Create a synthetic gate camera MP4 if none exists in /media."""
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    width, height, fps, seconds = 640, 360, 15, 8
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(path), fourcc, fps, (width, height))

    total_frames = fps * seconds
    for i in range(total_frames):
        frame = np.zeros((height, width, 3), dtype=np.uint8)
        frame[:] = (35, 38, 45)

        # Desenha linha do portão
        cv2.line(frame, (320, 40), (320, 320), (0, 180, 255), 3)
        cv2.putText(frame, "PORTAO (CAM SIMULADA)", (20, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (220, 220, 220), 2)

        # Figura simples atravessando o portão
        x = int((i / total_frames) * (width - 80)) + 40
        cv2.circle(frame, (x, 160), 16, (0, 220, 120), -1)
        cv2.rectangle(frame, (x - 14, 180), (x + 14, 245), (0, 220, 120), -1)

        writer.write(frame)
    writer.release()


def rtsp_loop() -> None:
    """Keep streaming /media/portao.mp4 in a loop to MediaMTX."""
    generate_sample_video(VIDEO_PATH)
    cmd = [
        "ffmpeg",
        "-re",
        "-stream_loop",
        "-1",
        "-i",
        str(VIDEO_PATH),
        "-an",
        "-vf",
        "setpts=N/FRAME_RATE/TB",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-tune",
        "zerolatency",
        "-g",
        "15",
        "-keyint_min",
        "15",
        "-pix_fmt",
        "yuv420p",
        "-f",
        "rtsp",
        "-rtsp_transport",
        "tcp",
        RTSP_URL,
    ]
    while not stop_event.is_set():
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        while proc.poll() is None and not stop_event.is_set():
            time.sleep(1)
        if stop_event.is_set():
            proc.terminate()
            break
        err = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
        if err:
            print(f"[RTSP ffmpeg] encerrou ({proc.returncode}): {err[-300:]}")
        time.sleep(2)


def publish_discovery(client: mqtt.Client) -> None:
    """Publish Home Assistant MQTT Discovery payloads for simulated Zigbee & camera entities."""
    device = {
        "identifiers": ["smarthome_lab_sim"],
        "name": "Laboratório SmartHome",
        "manufacturer": "Simulador Local",
        "model": "Zigbee + Câmera Virtual",
    }

    configs = [
        (
            "homeassistant/binary_sensor/sim_portao/config",
            {
                "name": "Sensor Portão (Zigbee Simulado)",
                "unique_id": "sim_portao_zigbee",
                "state_topic": "smarthome/zigbee/portao/state",
                "device_class": "door",
                "device": device,
            },
        ),
        (
            "homeassistant/binary_sensor/sim_cam_motion/config",
            {
                "name": "Movimento Câmera Portão",
                "unique_id": "sim_cam_portao_motion",
                "state_topic": "smarthome/camera/portao/motion",
                "device_class": "motion",
                "device": device,
            },
        ),
        (
            "homeassistant/switch/sim_sirene/config",
            {
                "name": "Sirene Portão (Zigbee Simulado)",
                "unique_id": "sim_sirene_zigbee",
                "command_topic": "smarthome/zigbee/sirene/set",
                "state_topic": "smarthome/zigbee/sirene/state",
                "device": device,
            },
        ),
        (
            "homeassistant/switch/sim_luz_garagem/config",
            {
                "name": "Luz Garagem (Zigbee Simulado)",
                "unique_id": "sim_luz_garagem_zigbee",
                "command_topic": "smarthome/zigbee/luz_garagem/set",
                "state_topic": "smarthome/zigbee/luz_garagem/state",
                "device": device,
            },
        ),
        (
            "homeassistant/light/sim_luz_portao/config",
            {
                "name": "Luz Portão (Zigbee Simulado)",
                "unique_id": "sim_luz_portao_zigbee",
                "command_topic": "smarthome/zigbee/luz_portao/set",
                "state_topic": "smarthome/zigbee/luz_portao/state",
                "device": device,
            },
        ),
    ]

    for topic, payload in configs:
        client.publish(topic, json.dumps(payload), retain=True)

    publish_all_states(client)


def publish_all_states(client: mqtt.Client) -> None:
    client.publish("smarthome/zigbee/portao/state", state["portao"], retain=True)
    client.publish("smarthome/camera/portao/motion", state["motion"], retain=True)
    client.publish("smarthome/zigbee/sirene/state", state["sirene"], retain=True)
    client.publish("smarthome/zigbee/luz_garagem/state", state["luz_garagem"], retain=True)
    client.publish("smarthome/zigbee/luz_portao/state", state["luz_portao"], retain=True)


def on_connect(client: mqtt.Client, userdata, flags, reason_code, properties=None) -> None:
    client.subscribe("smarthome/zigbee/+/set")
    publish_discovery(client)


def on_message(client: mqtt.Client, userdata, msg: mqtt.MQTTMessage) -> None:
    value = msg.payload.decode("utf-8", errors="ignore").strip().upper()
    if value not in ("ON", "OFF"):
        return
    if msg.topic == "smarthome/zigbee/sirene/set":
        state["sirene"] = value
        client.publish("smarthome/zigbee/sirene/state", value, retain=True)
    elif msg.topic == "smarthome/zigbee/luz_garagem/set":
        state["luz_garagem"] = value
        client.publish("smarthome/zigbee/luz_garagem/state", value, retain=True)
    elif msg.topic == "smarthome/zigbee/luz_portao/set":
        state["luz_portao"] = value
        client.publish("smarthome/zigbee/luz_portao/state", value, retain=True)


def mqtt_loop() -> None:
    global mqtt_client
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    mqtt_client = client

    while not stop_event.is_set():
        try:
            client.connect(MQTT_HOST, MQTT_PORT, keepalive=60)
            client.loop_forever()
        except Exception:
            time.sleep(2)


@asynccontextmanager
async def lifespan(app: FastAPI):
    threading.Thread(target=mqtt_loop, daemon=True).start()
    threading.Thread(target=rtsp_loop, daemon=True).start()
    yield
    stop_event.set()


app = FastAPI(title="SmartHome Simulator", lifespan=lifespan)


@app.get("/", response_class=HTMLResponse)
async def index() -> HTMLResponse:
    return HTMLResponse(
        """<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Simulador SmartHome</title>
  <style>
    :root { color-scheme: dark; }
    body { font-family: system-ui, sans-serif; background: #0f1115; color: #e6e8ec; max-width: 720px; margin: 40px auto; padding: 0 20px; }
    .card { background: #161a22; border: 1px solid #262c38; border-radius: 12px; padding: 16px; margin-bottom: 16px; }
    .row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #232834; }
    .row:last-child { border-bottom: none; }
    button { background: #2563eb; color: #fff; border: none; border-radius: 8px; padding: 8px 14px; cursor: pointer; font-size: 14px; }
    .badge { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .on { background: #14532d; color: #4ade80; }
    .off { background: #27272a; color: #a1a1aa; }
    code { background: #1c212b; padding: 3px 6px; border-radius: 6px; }
  </style>
</head>
<body>
  <h1>Simulador Zigbee + Câmera RTSP</h1>
  <div class="card">
    <p><strong>Home Assistant:</strong> <a href="http://localhost:8123" target="_blank">http://localhost:8123</a></p>
    <p><strong>Câmera RTSP simulada:</strong> <code>rtsp://localhost:8554/portao</code></p>
  </div>
  <div class="card" id="devices"></div>
  <script>
    const labels = {
      portao: "Sensor Portão (Zigbee)",
      motion: "Movimento Câmera Portão",
      sirene: "Sirene Portão (Zigbee)",
      luz_garagem: "Luz Garagem (Zigbee)",
      luz_portao: "Luz Portão (Zigbee)"
    };
    async function refresh() {
      const res = await fetch("/api/state");
      const data = await res.json();
      const el = document.getElementById("devices");
      el.innerHTML = Object.entries(data).map(([k, v]) => `
        <div class="row">
          <span>${labels[k] || k}</span>
          <div>
            <span class="badge ${v === 'ON' ? 'on' : 'off'}">${v}</span>
            <button onclick="toggle('${k}')">Alternar</button>
          </div>
        </div>
      `).join("");
    }
    async function toggle(key) {
      await fetch("/api/toggle/" + key, { method: "POST" });
      refresh();
    }
    refresh();
    setInterval(refresh, 2000);
  </script>
</body>
</html>"""
    )


@app.get("/snapshot.jpg")
async def snapshot() -> Response:
    """Return a single JPEG frame from the simulated gate video for instant previews."""
    cap = cv2.VideoCapture(str(VIDEO_PATH))
    ok, frame = cap.read()
    cap.release()
    if not ok or frame is None:
        return Response(status_code=404)
    ok_enc, encoded = cv2.imencode(".jpg", frame)
    if not ok_enc:
        return Response(status_code=500)
    return Response(content=encoded.tobytes(), media_type="image/jpeg")


@app.get("/api/state")
async def get_state() -> JSONResponse:
    return JSONResponse(state)


@app.post("/api/toggle/{device}")
async def toggle_device(device: str) -> JSONResponse:
    if device not in state:
        return JSONResponse({"error": "dispositivo inválido"}, status_code=404)
    state[device] = "OFF" if state[device] == "ON" else "ON"
    if mqtt_client is not None:
        publish_all_states(mqtt_client)
    return JSONResponse(state)
