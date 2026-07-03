from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr


class UserOut(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: Literal["user", "admin"] = "user"


class AuthRequest(BaseModel):
    email: EmailStr
    password: str
    name: str | None = None


class AuthResponse(BaseModel):
    user: UserOut
    access_token: str


class SessionOut(BaseModel):
    id: str
    title: str
    createdAt: datetime
    updatedAt: datetime
    messageCount: int


class SessionCreate(BaseModel):
    title: str = "New Chat"


class MessageOut(BaseModel):
    id: str
    sessionId: str
    role: Literal["user", "assistant"]
    content: str
    createdAt: datetime
    tokens: int = 0


class ChatRequest(BaseModel):
    sessionId: str
    content: str


class ContextFileOut(BaseModel):
    id: str
    name: str
    type: Literal["pdf", "docx", "txt", "md", "json", "csv", "code"]
    status: Literal["pending", "processing", "ready", "error"]
    tokenCount: int
    usageCount: int
    isGloballyLoaded: bool
    lastUpdated: datetime
    size: int


class SessionContextFileOut(ContextFileOut):
    isSelected: bool


class MetricsOut(BaseModel):
    gpuName: str
    totalVRAM: float
    usedVRAM: float
    freeVRAM: float
    modelMemory: float
    kvCacheMemory: float
    activeSessions: int
    loadedContextTokens: int
    prefixCacheHitRate: float
    tokensPerSecond: float
    averageLatency: float
    timestamp: datetime

