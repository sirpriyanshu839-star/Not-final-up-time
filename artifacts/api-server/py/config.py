import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL: str = os.environ["DATABASE_URL"]
PORT: int = int(os.environ.get("PORT", "8080"))

GOOGLE_CLIENT_ID: str = os.environ.get("GOOGLE_CLIENT_ID", "")
GOOGLE_CLIENT_SECRET: str = os.environ.get("GOOGLE_CLIENT_SECRET", "")
GOOGLE_REDIRECT_URI: str = os.environ.get("GOOGLE_REDIRECT_URI", "")

TELEGRAM_BOT_TOKEN: str = os.environ.get("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_BOT_USERNAME: str = os.environ.get("TELEGRAM_BOT_USERNAME", "Cortexuptime_bot")

ADMIN_EMAILS: list[str] = [
    e.strip() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()
]
ADMIN_ACCESS_KEY: str = os.environ.get("ADMIN_ACCESS_KEY", "")
DOCS_ACCESS_KEY: str = os.environ.get("DOCS_ACCESS_KEY", "")
DOCS_ALLOWED_EMAILS: list[str] = [
    e.strip() for e in os.environ.get("DOCS_ALLOWED_EMAILS", "").split(",") if e.strip()
]

SESSION_SECRET: str = os.environ.get("SESSION_SECRET", "change-me-in-production")

# Bot check result: UptimeWatchBot/1.0 honest user-agent
BOT_USER_AGENT = "UptimeWatchBot/1.0 (+https://uptimewatch.app/bot)"
