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


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str
    resetToken: str | None = None
    resetUrl: str | None = None


class ResetPasswordRequest(BaseModel):
    token: str
    password: str


class UserProfileUpdate(BaseModel):
    name: str
    email: EmailStr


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
    selectedFileIds: list[str] | None = None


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
    runningRequests: int = 0
    waitingRequests: int = 0
    activeRequests: int = 0
    activeSessions: int
    promptTokensTotal: int = 0
    generationTokensTotal: int = 0
    loadedContextTokens: int
    prefixCacheHitRate: float
    tokensPerSecond: float
    averageLatency: float
    timestamp: datetime
