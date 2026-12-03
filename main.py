import os
import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from db.postgres import init_db
from mqtt.subscriber import MQTTSubscriberService
from api.routes import router as api_router, ws_manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("ecotrack.main")

load_dotenv()

mqtt_service = None


def broadcast_sync(message_dict):
    """Bridge sync (MQTT/simulator thread) events into the async WebSocket pool."""
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            asyncio.run_coroutine_threadsafe(ws_manager.broadcast(message_dict), loop)
    except Exception:
        pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    global mqtt_service
    logger.info("Initializing EcoTrack Platform Database...")
    init_db()

    logger.info("Starting MQTT Telemetry Subscriber Service...")
    mqtt_service = MQTTSubscriberService(websocket_broadcast_callback=broadcast_sync)
    mqtt_service.start()

    yield

    logger.info("Shutting down EcoTrack services...")
    if mqtt_service:
        mqtt_service.stop()


app = FastAPI(
    title="EcoTrack - Smart Waste Management Platform",
    description="Real-time IoT bin monitoring, MQTT ingestion, InfluxDB time-series, "
                 "PostgreSQL metadata, and an AI agent for fill prediction and route optimization.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

base_dir = os.path.dirname(os.path.abspath(__file__))
static_path = os.path.join(base_dir, "static")
templates_path = os.path.join(base_dir, "templates")
os.makedirs(static_path, exist_ok=True)
os.makedirs(templates_path, exist_ok=True)

app.mount("/static", StaticFiles(directory=static_path), name="static")
templates = Jinja2Templates(directory=templates_path)

app.include_router(api_router)


@app.websocket("/ws/telemetry")
async def websocket_telemetry_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    logger.info("Client connected to real-time telemetry WebSocket stream.")
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
        logger.info("Client disconnected from WebSocket stream.")


@app.get("/")
def render_dashboard(request: Request):
    return templates.TemplateResponse(request=request, name="index.html")


if __name__ == "__main__":
    # pyrefly: ignore [missing-import]
    import uvicorn
    port = int(os.getenv("APP_PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
