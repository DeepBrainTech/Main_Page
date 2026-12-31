from datetime import datetime

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String

from database import Base


class ReadingProgress(Base):
    __tablename__ = "english_reading_progress"

    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    lesson = Column(String(16), primary_key=True)
    active = Column(String(1))
    preferred = Column(String(1), nullable=False)
    completed = Column(JSON, nullable=False, default=list)
    sessions = Column(JSON, nullable=False, default=dict)
    grades = Column(JSON, nullable=False, default=dict)
    revision = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow)
