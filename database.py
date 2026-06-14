import sqlite3
import datetime
from config import DB_PATH

def init_db():
    """Initializes the database and creates the necessary tables."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS posts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            idea_title TEXT UNIQUE NOT NULL,
            image_prompt TEXT NOT NULL,
            image_path TEXT,
            image_url TEXT,
            caption TEXT,
            hashtags TEXT,
            keywords TEXT,
            song TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            posted_at TIMESTAMP,
            status TEXT DEFAULT 'PENDING',
            error_message TEXT
        )
    ''')
    try:
        cursor.execute("ALTER TABLE posts ADD COLUMN image_url TEXT")
    except sqlite3.OperationalError:
        pass
    try:
        cursor.execute("ALTER TABLE posts ADD COLUMN song TEXT")
    except sqlite3.OperationalError:
        pass
    conn.commit()
    conn.close()

def add_post_idea(idea_title, image_prompt):
    """Adds a new post idea in PENDING state. Returns True if successful, False if duplicate."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO posts (idea_title, image_prompt, status) VALUES (?, ?, 'PENDING')",
            (idea_title, image_prompt)
        )
        conn.commit()
        return cursor.lastrowid
    except sqlite3.IntegrityError:
        # Prevent duplicates
        return None
    finally:
        conn.close()

def is_idea_exists(idea_title):
    """Checks if a post idea title already exists in the database."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM posts WHERE idea_title = ?", (idea_title,))
    result = cursor.fetchone()
    conn.close()
    return result is not None

def get_next_pending_post():
    """Retrieves the oldest post that is either PENDING or FAILED to try again."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute(
        "SELECT * FROM posts WHERE status IN ('PENDING', 'FAILED') ORDER BY created_at ASC LIMIT 1"
    )
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def get_next_unposted_generated_post():
    """Retrieves the oldest post that has been GENERATED but not yet POSTED."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute(
        "SELECT * FROM posts WHERE status = 'GENERATED' ORDER BY created_at ASC LIMIT 1"
    )
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def update_post_generation(post_id, image_path, caption, hashtags, keywords, image_url=None, song=None):
    """Updates the post details once ChatGPT generation finishes successfully."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        UPDATE posts
        SET image_path = ?, image_url = ?, caption = ?, hashtags = ?, keywords = ?, song = ?, status = 'GENERATED', error_message = NULL
        WHERE id = ?
    ''', (image_path, image_url, caption, hashtags, keywords, song, post_id))
    conn.commit()
    conn.close()

def mark_post_published(post_id):
    """Marks a post as successfully published to Instagram."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    now = datetime.datetime.now().isoformat()
    cursor.execute(
        "UPDATE posts SET status = 'POSTED', posted_at = ?, error_message = NULL WHERE id = ?",
        (now, post_id)
    )
    conn.commit()
    conn.close()

def mark_post_failed(post_id, error_message):
    """Marks a post as failed with the corresponding error message."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE posts SET status = 'FAILED', error_message = ? WHERE id = ?",
        (error_message, post_id)
    )
    conn.commit()
    conn.close()

# Initialize database on import/module run
init_db()
