import argparse
import logging
import random
import sys
import time
import traceback
from datetime import datetime
import schedule

import config
import database
import content_planner
import content_generator
import instagram_api_agent

if sys.platform.startswith("win"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except AttributeError:
        pass

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(config.BASE_DIR / "automation.log", encoding="utf-8")
    ]
)
logger = logging.getLogger("SocialMediaAgent")

def human_delay(min_seconds=5, max_seconds=15):
    """Introduces a random sleep delay to mimic human behavior (optional for APIs but good for spacing)."""
    delay = random.uniform(min_seconds, max_seconds)
    logger.info(f"Mimicking human spacing: sleeping for {delay:.2f} seconds...")
    time.sleep(delay)

def execute_planning_phase():
    """Generates a new post idea and adds it to the queue."""
    logger.info("--- Starting Content Planning Phase ---")
    try:
        title, prompt = content_planner.generate_post_idea()
        logger.info(f"Planned new post idea: '{title}'")
        logger.info(f"Generated image generation prompt: '{prompt}'")
        
        post_id = database.add_post_idea(title, prompt)
        if post_id:
            logger.info(f"Added post idea to database with ID: {post_id}")
            return post_id
        else:
            logger.warning("Idea already exists or database insert failed.")
            return None
    except Exception as e:
        logger.error(f"Error during planning phase: {e}")
        logger.error(traceback.format_exc())
        return None

def execute_generation_phase(post_id):
    """Generates the image and caption/hashtags using the content generator."""
    logger.info(f"--- Starting Content Generation Phase for Post ID {post_id} ---")
    
    # Retrieve the post detail
    conn = database.sqlite3.connect(config.DB_PATH)
    conn.row_factory = database.sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM posts WHERE id = ?", (post_id,))
    post = cursor.fetchone()
    conn.close()
    
    if not post:
        logger.error(f"Post with ID {post_id} not found in database.")
        return False
        
    try:
        # Generate image and text
        result = content_generator.generate_content(post_id, post["image_prompt"])
        
        # Save generated assets in SQLite
        database.update_post_generation(
            post_id=post_id,
            image_path=result["image_path"],
            caption=result["caption"],
            hashtags=result["hashtags"],
            keywords=result["keywords"],
            image_url=result["image_url"],
            song=result.get("song")
        )
        logger.info(f"Content generation success for Post ID {post_id}!")
        return True
    except Exception as e:
        error_msg = f"Content generation failed: {e}"
        logger.error(error_msg)
        logger.error(traceback.format_exc())
        database.mark_post_failed(post_id, error_msg)
        return False

def execute_instagram_phase(post_id, dry_run=False):
    """Directly publishes the post to Instagram using the Graph API."""
    logger.info(f"--- Starting Instagram Publishing Phase for Post ID {post_id} ---")
    
    # Retrieve generated post details
    conn = database.sqlite3.connect(config.DB_PATH)
    conn.row_factory = database.sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM posts WHERE id = ?", (post_id,))
    post = cursor.fetchone()
    conn.close()
    
    if not post or post["status"] != "GENERATED":
        logger.error(f"Post ID {post_id} has invalid status or is missing.")
        return False
        
    # Combine caption and hashtags for Instagram upload
    full_caption = f"{post['caption']}\n\n{post['hashtags']}"
    if "song" in post.keys() and post["song"]:
        full_caption += f"\n\n🎵 Suggested Song: {post['song']}"
    
    if dry_run:
        logger.info("[DRY RUN] Skipping actual Instagram post upload.")
        logger.info(f"[DRY RUN] Image URL to post: {post['image_url']}")
        logger.info(f"[DRY RUN] Caption to post:\n{full_caption}")
        return True
        
    try:
        # Post via Graph API
        success = instagram_api_agent.publish_to_instagram(
            post_id=post_id,
            image_path=post["image_path"],
            caption_text=full_caption
        )
        if success:
            database.mark_post_published(post_id)
            logger.info(f"Post ID {post_id} successfully shared to Instagram!")
            
            # Save history record
            history_file = config.HISTORY_DIR / f"post_{post_id}_shared.txt"
            with open(history_file, "w", encoding="utf-8") as f:
                f.write(f"Post ID: {post_id}\n")
                f.write(f"Published At: {datetime.now().isoformat()}\n")
                f.write(f"Image URL: {post['image_url']}\n")
                f.write(f"Image Path: {post['image_path']}\n\n")
                f.write(f"Caption:\n{full_caption}\n")
            return True
        else:
            raise Exception("Instagram API publishing returned False status.")
    except Exception as e:
        error_msg = f"Instagram publishing failed: {e}"
        logger.error(error_msg)
        logger.error(traceback.format_exc())
        database.mark_post_failed(post_id, error_msg)
        return False

def run_pipeline(dry_run=False):
    """Orchestrates the entire content flow: plan, generate, publish."""
    logger.info("=" * 60)
    logger.info(f"RUNNING AUTOMATION PIPELINE (Dry-Run: {dry_run})")
    logger.info("=" * 60)
    
    # Check if there are any failed/pending posts we should retry first
    retry_post = database.get_next_pending_post()
    
    if retry_post:
        post_id = retry_post["id"]
        logger.info(f"Found existing pending/failed post ID {post_id} in queue. Resuming/Retrying...")
    else:
        # Create a new plan
        post_id = execute_planning_phase()
        
    if not post_id:
        logger.error("Pipeline aborted during planning phase.")
        return
        
    human_delay(2, 5)
    
    # Check status of the post. If it's pending/failed, we run generation
    conn = database.sqlite3.connect(config.DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT status FROM posts WHERE id = ?", (post_id,))
    status = cursor.fetchone()[0]
    conn.close()
    
    if status in ("PENDING", "FAILED"):
        gen_success = execute_generation_phase(post_id)
        if not gen_success:
            logger.error("Pipeline failed at content generation step.")
            return
            
    human_delay(3, 8)
    
    # Upload to Instagram
    execute_instagram_phase(post_id, dry_run=dry_run)
    logger.info("Pipeline run execution completed.")

def main():
    parser = argparse.ArgumentParser(description="AI Social Media Automation Agent")
    parser.add_argument("--now", action="store_true", help="Run the automation pipeline immediately once.")
    parser.add_argument("--dry-run", action="store_true", help="Generate planning and assets without uploading to Instagram.")
    args = parser.parse_args()

    if args.now or args.dry_run:
        run_pipeline(dry_run=args.dry_run)
        sys.exit(0)

    # Scheduler Mode
    logger.info("=" * 60)
    logger.info("STARTING SOCIAL MEDIA AUTOMATION AGENT SCHEDULER")
    logger.info("Posting Times: 09:00 AM, 12:00 PM, 09:00 PM (Daily)")
    logger.info("=" * 60)
    
    # Schedule daily posts
    schedule.every().day.at("09:00").do(run_pipeline, dry_run=False)
    schedule.every().day.at("12:00").do(run_pipeline, dry_run=False)
    schedule.every().day.at("21:00").do(run_pipeline, dry_run=False)
    
    logger.info("Scheduler started successfully. Waiting for triggers...")
    while True:
        try:
            schedule.run_pending()
            time.sleep(30)
        except KeyboardInterrupt:
            logger.info("Scheduler stopped by user.")
            sys.exit(0)
        except Exception as e:
            logger.error(f"Error in scheduler loop: {e}")
            time.sleep(60)

if __name__ == "__main__":
    main()
