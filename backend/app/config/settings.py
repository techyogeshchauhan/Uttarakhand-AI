import os
import secrets
from dotenv import load_dotenv

load_dotenv()


def secret_from_env(env_name: str) -> str:
    """Read a secret from the environment, or generate a per-process one.

    A generated secret keeps the app safe by default, but tokens signed with it
    stop working on restart (and differ between workers), so set the variable
    explicitly in .env for anything beyond local development.
    """
    value = os.getenv(env_name)
    if value:
        return value
    print(f"Warning: {env_name} is not set; using a temporary random value. "
          f"Set {env_name} in backend/.env to keep sessions valid across restarts.")
    return secrets.token_urlsafe(48)


def _mongo_uri() -> str:
    # MONGO_URI is what the setup scripts write; MONGODB_URI is what the docs
    # describe. Accept both so either name works.
    return (os.getenv('MONGO_URI')
            or os.getenv('MONGODB_URI')
            or 'mongodb://localhost:27017/')


class Config:
    """Application configuration"""
    SECRET_KEY = secret_from_env('SECRET_KEY')
    MONGO_URI = _mongo_uri()
    GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
    WEATHER_API_KEY = os.getenv('WEATHER_API_KEY')

    # Application settings
    DEBUG = os.getenv('FLASK_ENV') == 'development'
    HOST = os.getenv('FLASK_HOST', '127.0.0.1')
    PORT = int(os.getenv('FLASK_PORT', '5000'))
    UPLOAD_FOLDER = 'uploads'
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16MB max request size

    # Gemini settings
    GEMINI_MODEL = 'gemini-2.0-flash'
    GEMINI_VISION_MODEL = 'gemini-2.0-flash'

    # Database settings
    DB_NAME = os.getenv('MONGODB_DB_NAME') or os.getenv('MONGO_DB_NAME') or 'uttarakhand_tourism'
