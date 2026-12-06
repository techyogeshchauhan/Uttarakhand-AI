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


def _csv(env_name: str, default: str) -> list:
    return [item.strip() for item in os.getenv(env_name, default).split(',') if item.strip()]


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
    # gemini-3.5-flash answers in ~2s; gemini-3.8-flash took ~30s in testing,
    # too slow for a voice assistant, so it is only a fallback.
    GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-3.5-flash')
    GEMINI_VISION_MODEL = os.getenv('GEMINI_VISION_MODEL', 'gemini-3.5-flash')
    # Tried in order when the main model is overloaded (comma separated)
    GEMINI_FALLBACK_MODELS = _csv('GEMINI_FALLBACK_MODELS', 'gemini-3.5-flash-lite,gemini-3.8-flash')
    GEMINI_CHAT_MODELS = list(dict.fromkeys([GEMINI_MODEL, *GEMINI_FALLBACK_MODELS]))
    GEMINI_VISION_MODELS = list(dict.fromkeys([GEMINI_VISION_MODEL, *GEMINI_FALLBACK_MODELS]))
    # Natural Indian-accent speech for the voice assistant
    GEMINI_TTS_MODELS = _csv('GEMINI_TTS_MODELS', 'gemini-3.8-flash-tts,gemini-3.1-flash-tts-preview')
    GEMINI_TTS_VOICE = os.getenv('GEMINI_TTS_VOICE', 'Kore')
    # Per-model timeout; a stalled model is abandoned for the next one
    GEMINI_TIMEOUT_MS = int(os.getenv('GEMINI_TIMEOUT_MS', '20000'))

    # Email (password reset). MAIL_BACKEND=console prints emails to the log
    # instead of sending them, which is the default until SMTP is configured.
    SMTP_HOST = os.getenv('SMTP_HOST', '')
    SMTP_PORT = int(os.getenv('SMTP_PORT', '587'))
    SMTP_SECURITY = os.getenv('SMTP_SECURITY', 'starttls').lower()  # starttls | ssl | none
    SMTP_USER = os.getenv('SMTP_USER', '')
    # Gmail shows app passwords in groups of four; spaces are not part of it
    SMTP_PASSWORD = os.getenv('SMTP_PASSWORD', '').replace(' ', '')
    MAIL_FROM = os.getenv('MAIL_FROM') or SMTP_USER
    MAIL_BACKEND = os.getenv('MAIL_BACKEND') or ('smtp' if SMTP_HOST else 'console')
    # Where the React app runs; used to build links in emails
    FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:5173').rstrip('/')
    PASSWORD_RESET_TTL_MINUTES = int(os.getenv('PASSWORD_RESET_TTL_MINUTES', '30'))

    # Database settings
    DB_NAME = os.getenv('MONGODB_DB_NAME') or os.getenv('MONGO_DB_NAME') or 'uttarakhand_tourism'
