import unittest
from unittest.mock import patch
import os
import sqlite3
import config

# Temporarily point DB to a test DB
TEST_DB_PATH = "test_posts.db"
config.DB_PATH = TEST_DB_PATH

import database
import content_planner
import main

class TestSocialMediaAgent(unittest.TestCase):
    
    def setUp(self):
        # Force fresh db setup
        if os.path.exists(TEST_DB_PATH):
            os.remove(TEST_DB_PATH)
        database.init_db()
        
    def tearDown(self):
        if os.path.exists(TEST_DB_PATH):
            os.remove(TEST_DB_PATH)
            
    def test_content_planner_and_database(self):
        # Generate post idea
        title, prompt = content_planner.generate_post_idea()
        self.assertIsNotNone(title)
        self.assertIn("your love story", prompt.lower())
        
        # Test add post idea
        post_id = database.add_post_idea(title, prompt)
        self.assertIsNotNone(post_id)
        
        # Verify duplicate prevention
        self.assertTrue(database.is_idea_exists(title))
        duplicate_id = database.add_post_idea(title, prompt)
        self.assertIsNone(duplicate_id)
        
        # Fetch next pending
        pending = database.get_next_pending_post()
        self.assertEqual(pending["id"], post_id)
        self.assertEqual(pending["status"], "PENDING")
        
    @patch("content_generator.generate_content")
    @patch("instagram_api_agent.publish_to_instagram")
    def test_pipeline_integration(self, mock_instagram, mock_content_gen):
        # Mock generator output
        mock_content_gen.return_value = {
            "image_url": "https://example.com/test_image.png",
            "image_path": "test_image.png",
            "caption": "This is a test caption",
            "hashtags": "#test #automation",
            "keywords": "test, keyword"
        }
        mock_instagram.return_value = True
        
        # Run orchestrator pipeline
        main.run_pipeline(dry_run=False)
        
        # Check database updates
        conn = sqlite3.connect(TEST_DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT status, image_path, image_url, caption, hashtags FROM posts WHERE id = 1")
        row = cursor.fetchone()
        conn.close()
        
        status, img_path, img_url, cap, tags = row
        self.assertEqual(status, "POSTED")
        self.assertEqual(img_path, "test_image.png")
        self.assertEqual(img_url, "https://example.com/test_image.png")
        self.assertEqual(cap, "This is a test caption")
        self.assertEqual(tags, "#test #automation")
        
        # Verify mock calls
        mock_content_gen.assert_called_once()
        mock_instagram.assert_called_once()

if __name__ == "__main__":
    unittest.main()
