import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os

# 加载环境变量
load_dotenv()

# 导入路由
from routes import auth, billing, english_reading_writing, games, user, leaderboard, monkey_chat, notifications
from database import engine, init_db
from services.course_notifications import reminder_loop
from services.membership_rewards import membership_reward_loop


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    reminders = asyncio.create_task(reminder_loop())
    rewards = asyncio.create_task(membership_reward_loop())
    try:
        yield
    finally:
        reminders.cancel()
        rewards.cancel()
        await asyncio.gather(reminders, rewards, return_exceptions=True)


app = FastAPI(
    lifespan=lifespan,
    title="Main Page API",
    description="主页面后端 API - DeepBrain Tech",
    version="1.0.0"
)

# 配置 CORS - 允许前端访问
# 从环境变量读取允许的源，支持 Docker 环境
cors_origins_str = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000"
)
# Regex covers every game subdomain so they can send the shared HttpOnly cookie
# to the portal API. Override via CORS_ORIGIN_REGEX in production if needed.
cors_regex = os.getenv(
    "CORS_ORIGIN_REGEX",
    r"^https://([a-z0-9-]+\.)*deepbraintechnology\.com$",
)
cors_origins = [origin.strip() for origin in cors_origins_str.split(",") if origin.strip()]

if "http://localhost:3000" not in cors_origins:
    cors_origins.append("http://localhost:3000")
if "http://127.0.0.1:3000" not in cors_origins:
    cors_origins.append("http://127.0.0.1:3000")

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=cors_regex if cors_regex else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# 注册路由
app.include_router(auth.router)
app.include_router(billing.router)
app.include_router(games.router)
app.include_router(user.router)
app.include_router(leaderboard.router)
app.include_router(monkey_chat.router)
app.include_router(notifications.router)
app.include_router(english_reading_writing.router)


@app.get("/")
async def root():
    """根路径 - 健康检查"""
    return {
        "message": "Welcome to DeepBrain Tech API",
        "status": "running",
        "version": "1.0.0"
    }


@app.get("/api/health")
def health_check():
    """健康检查端点"""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except SQLAlchemyError as error:
        raise HTTPException(status_code=503, detail="database_unavailable") from error
    return {
        "status": "healthy",
        "service": "main-page-api"
    }
