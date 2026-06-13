import os
from pathlib import Path

# Base directories
BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "generated_posts"
IMAGES_DIR = OUTPUT_DIR / "images"
CAPTIONS_DIR = OUTPUT_DIR / "captions"
HISTORY_DIR = OUTPUT_DIR / "history"

# Ensure target directories exist
for folder in [OUTPUT_DIR, IMAGES_DIR, CAPTIONS_DIR, HISTORY_DIR]:
    folder.mkdir(parents=True, exist_ok=True)

# Helper function to load environment variables from .env file manually
def load_env():
    env_path = BASE_DIR / ".env"
    if env_path.exists():
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                if "=" in line:
                    key, value = line.split("=", 1)
                    key = key.strip()
                    value = value.strip().strip("'").strip('"')
                    os.environ[key] = value

# Load from .env file if it exists
load_env()

# Niche & Brand configurations
NICHE = os.getenv("NICHE", "Interactive Romance Games")
BRAND_NAME = os.getenv("BRAND_NAME", "Your Love Story")
STYLE = os.getenv("STYLE", "Anime style romance illustration, cinematic lighting, beautiful visual novel artwork, emotional expression, high quality, gorgeous Webtoon aesthetic, 8k")
TARGET_AUDIENCE = os.getenv("TARGET_AUDIENCE", "fans of interactive visual novels, anime romance stories, and mobile gaming")

# API Keys
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
INSTAGRAM_BUSINESS_ACCOUNT_ID = os.getenv("INSTAGRAM_BUSINESS_ACCOUNT_ID", "")
FACEBOOK_PAGE_ACCESS_TOKEN = os.getenv("FACEBOOK_PAGE_ACCESS_TOKEN", "")
API_VERSION = os.getenv("API_VERSION", "v20.0")

# Database Path
DB_PATH = os.getenv("DB_PATH", str(BASE_DIR / "posts.db"))
