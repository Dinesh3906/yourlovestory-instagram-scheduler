// Simple database verification script
// Run with: node test_app.js
import { db } from './lib/db.js';

async function runTests() {
  console.log("=========================================");
  console.log("RUNNING DATABASE ABSTRACTION LAYER TESTS");
  console.log("=========================================");

  try {
    // 1. Test Settings
    console.log("\n[Test 1] Testing Settings API...");
    const testSettings = {
      instagram_business_account_id: '1234567890',
      facebook_page_access_token: 'test_token_abcdef',
      api_version: 'v20.0',
      groq_api_key: 'gsk_test_123'
    };
    
    console.log("Saving settings:", testSettings);
    await db.saveSettings(testSettings);
    
    const retrievedSettings = await db.getSettings();
    console.log("Retrieved settings:", retrievedSettings);
    
    if (retrievedSettings.instagram_business_account_id === testSettings.instagram_business_account_id &&
        retrievedSettings.facebook_page_access_token === testSettings.facebook_page_access_token &&
        retrievedSettings.groq_api_key === testSettings.groq_api_key) {
      console.log("✅ Test 1 Passed: Settings saved and retrieved successfully!");
    } else {
      throw new Error("Settings mismatch");
    }

    // 2. Test Queue Post Add
    console.log("\n[Test 2] Testing Add Post to Queue...");
    const now = new Date();
    // Schedule a post in the past (to test getNextPostToPublish)
    const pastDate = new Date(now.getTime() - 10 * 60 * 1000).toISOString(); // 10 minutes ago
    
    const postData = {
      image_url: '/uploads/test-image.jpg',
      caption: 'Test Caption: Choose your destiny! 💖',
      hashtags: '#YourLoveStory #Anime',
      keywords: 'anime romance, visual novel',
      scheduled_at: pastDate
    };
    
    console.log("Adding post to queue:", postData);
    const addedPost = await db.addPost(postData);
    console.log("Added post result:", addedPost);
    
    if (addedPost.id && addedPost.image_url === postData.image_url && addedPost.status === 'queued') {
      console.log("✅ Test 2 Passed: Post added successfully!");
    } else {
      throw new Error("Add post failed");
    }

    // 3. Test Retrieve Next Post To Publish
    console.log("\n[Test 3] Testing getNextPostToPublish...");
    const nextPost = await db.getNextPostToPublish();
    console.log("Next post to publish:", nextPost);
    
    if (nextPost && nextPost.id === addedPost.id) {
      console.log("✅ Test 3 Passed: Next post to publish retrieved successfully!");
    } else {
      throw new Error("Failed to retrieve correct next post to publish");
    }

    // 4. Test Update Post Status
    console.log("\n[Test 4] Testing Update Post...");
    console.log("Updating post status to 'posted'...");
    const updatedPost = await db.updatePost(addedPost.id, { 
      status: 'posted',
      posted_at: new Date().toISOString(),
      error_message: null
    });
    console.log("Updated post result:", updatedPost);
    
    if (updatedPost.status === 'posted' && updatedPost.posted_at) {
      console.log("✅ Test 4 Passed: Post updated successfully!");
    } else {
      throw new Error("Post update failed");
    }

    // 5. Test Delete Post
    console.log("\n[Test 5] Testing Delete Post...");
    console.log("Deleting post ID:", addedPost.id);
    await db.deletePost(addedPost.id);
    
    const deletedPostCheck = await db.getPost(addedPost.id);
    console.log("Retrieved deleted post (should be undefined/null):", deletedPostCheck);
    
    if (!deletedPostCheck) {
      console.log("✅ Test 5 Passed: Post deleted successfully!");
    } else {
      throw new Error("Delete post failed");
    }

    console.log("\n=========================================");
    console.log("🎉 ALL DATABASE TESTS PASSED SUCCESSFULLY!");
    console.log("=========================================");
  } catch (error) {
    console.error("\n❌ TEST FAILED:", error);
    process.exit(1);
  }
}

runTests();
