from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # Database
    database_url: str = "sqlite:///./recipes.db"
    
    # Security
    secret_key: str = "your-secret-key-change-in-production"
    algorithm: str = "HS256"
    # Token expiry: default 30 days so logins persist across sessions (override with ACCESS_TOKEN_EXPIRE_MINUTES in .env)
    access_token_expire_minutes: int = 43200  # 30 days
    
    # File Upload
    upload_dir: str = "./uploads"
    max_upload_size: int = 10 * 1024 * 1024  # 10MB
    allowed_image_extensions: list = [".jpg", ".jpeg", ".png", ".gif", ".webp"]
    
    # CORS
    cors_origins: list = ["http://localhost:3000", "http://localhost:5173"]

    # LLM / OCR (OpenAI integration, same setup as diet-tracker)
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_vision_model: str = "gpt-5.6-luna"
    
    class Config:
        env_file = ".env"


settings = Settings()
