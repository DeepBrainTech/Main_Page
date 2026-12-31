"""
数据库连接和会话管理
"""
from fastapi import Request
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
from dotenv import load_dotenv

load_dotenv()

# 主数据库连接（用户认证数据库）
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/main_page_db"
)

# 创建数据库引擎
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,  # 自动重连
    pool_size=10,
    max_overflow=20
)

# 创建会话工厂
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# 创建基础模型类
Base = declarative_base()


def get_db(request: Request):
    """
    获取数据库会话（依赖注入）
    """
    db = SessionLocal()
    db.info["user_timezone"] = request.headers.get("X-User-Timezone", "").strip()
    # Nested routers can expose only a partial path. Identify the handler
    # without recording any request parameters.
    endpoint = request.scope.get("endpoint")
    if endpoint is not None:
        db.info["route"] = f"{endpoint.__module__}.{endpoint.__name__}"
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Bootstrap empty installations and reject incompatible existing schemas."""
    from db_migrations import initialize

    initialize(engine)
