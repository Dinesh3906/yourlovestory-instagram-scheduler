import { db } from '@/lib/db';
import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

// Helper to upload a local file to tmpfiles.org and return a direct raw download URL
async function uploadToTmpfiles(imageUrl) {
  const filePath = path.join(process.cwd(), 'public', imageUrl);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Local image file not found at: ${filePath}`);
  }

  console.log(`[Cron Publish] Uploading local image to tmpfiles.org: ${filePath}...`);
  const fileBuffer = fs.readFileSync(filePath);
  
  // Create Form Data
  const formData = new FormData();
  const fileBlob = new Blob([fileBuffer], { type: imageUrl.endsWith('.png') ? 'image/png' : 'image/jpeg' });
  formData.append('file', fileBlob, path.basename(filePath));

  const response = await fetch('https://tmpfiles.org/api/v1/upload', {
    method: 'POST',
    body: formData
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`tmpfiles.org upload failed: ${errText}`);
  }

  const resData = await response.json();
  if (resData.status === 'success') {
    const viewUrl = resData.data.url;
    // Convert view URL to direct download URL (replace domain path)
    const downloadUrl = viewUrl.replace('https://tmpfiles.org/', 'https://tmpfiles.org/dl/');
    console.log(`[Cron Publish] Image hosted successfully: ${downloadUrl}`);
    return downloadUrl;
  } else {
    throw new Error(`tmpfiles.org returned unsuccessful status: ${JSON.stringify(resData)}`);
  }
}

// Helper for polling container status
async function pollContainerStatus(creationId, accessToken, apiVersion = 'v20.0') {
  const statusUrl = `https://graph.facebook.com/${apiVersion}/${creationId}?fields=status_code,status&access_token=${accessToken}`;
  
  for (let attempt = 0; attempt < 12; attempt++) {
    // Wait 5 seconds
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    console.log(`[Cron Publish] Polling status (attempt ${attempt + 1}/12)...`);
    const res = await fetch(statusUrl);
    if (!res.ok) {
      console.warn(`[Cron Publish] Polling warning: status returned ${res.status}`);
      continue;
    }
    
    const data = await res.json();
    const statusCode = data.status_code;
    console.log(`[Cron Publish] Status: ${statusCode}`);
    
    if (statusCode === 'FINISHED') {
      return true;
    } else if (statusCode === 'ERROR') {
      const errMsg = data.error || 'Unknown container processing error';
      throw new Error(`Instagram media processing failed: ${JSON.stringify(errMsg)}`);
    }
  }
  
  throw new Error('Instagram media container processing timed out on Meta servers.');
}

export async function GET(request) {
  return await processCron(request);
}

export async function POST(request) {
  return await processCron(request);
}

async function processCron(request) {
  // 1. Authenticate the request if CRON_SECRET is set and not running in development
  const isDev = process.env.NODE_ENV === 'development';
  const cronSecret = process.env.CRON_SECRET;
  
  if (cronSecret && !isDev) {
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      console.warn('[Cron Publish] Unauthorized cron request attempt.');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  console.log('[Cron Publish] Cron job triggered.');

  try {
    // 2. Fetch Settings
    const settings = await db.getSettings();
    const instagramAccountId = settings.instagram_business_account_id || process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
    const accessToken = settings.facebook_page_access_token || process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
    const apiVersion = settings.api_version || process.env.API_VERSION || 'v20.0';

    if (!instagramAccountId || !accessToken) {
      console.error('[Cron Publish] Instagram account credentials not set in Settings/Env.');
      return NextResponse.json({ 
        error: 'Credentials not configured. Please set them in the settings panel.' 
      }, { status: 400 });
    }

    // 3. Find next queued post or a specific post if id parameter is provided
    const { searchParams } = new URL(request.url);
    const specificId = searchParams.get('id');
    
    let post;
    if (specificId) {
      post = await db.getPost(specificId);
    } else {
      post = await db.getNextPostToPublish();
    }
    
    if (!post) {
      console.log('[Cron Publish] No pending posts found to publish.');
      return NextResponse.json({ message: 'No pending posts found to publish.' });
    }

    console.log(`[Cron Publish] Found post to publish: ID ${post.id}`);
    
    // 4. Mark status as processing to prevent concurrent triggers from double-posting
    await db.updatePost(post.id, { status: 'processing', error_message: null });

    try {
      // 5. Host image if it is stored locally
      let finalImageUrl = post.image_url;
      if (post.image_url.startsWith('/uploads/')) {
        finalImageUrl = await uploadToTmpfiles(post.image_url);
      }

      // 6. Meta API - Step 1: Create Media Container
      console.log('[Cron Publish] Step 1: Creating media container...');
      const mediaUrl = `https://graph.facebook.com/${apiVersion}/${instagramAccountId}/media`;
      let fullCaption = `${post.caption}\n\n${post.hashtags}`;
      if (post.song) {
        fullCaption += `\n\n🎵 Suggested Song: ${post.song}`;
      }
      
      const containerRes = await fetch(mediaUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: finalImageUrl,
          caption: fullCaption,
          access_token: accessToken
        })
      });

      const containerData = await containerRes.json();
      if (!containerRes.ok) {
        const errorMsg = containerData.error?.message || 'Unknown Meta API error during container creation';
        throw new Error(`Meta API Container Creation failed: ${errorMsg}`);
      }

      const creationId = containerData.id;
      console.log(`[Cron Publish] Container created. ID: ${creationId}`);

      // 7. Meta API - Step 2: Poll status
      console.log('[Cron Publish] Step 2: Polling status...');
      await pollContainerStatus(creationId, accessToken, apiVersion);

      // 8. Meta API - Step 3: Publish container
      console.log('[Cron Publish] Step 3: Publishing media...');
      const publishUrl = `https://graph.facebook.com/${apiVersion}/${instagramAccountId}/media_publish`;
      
      const publishRes = await fetch(publishUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creation_id: creationId,
          access_token: accessToken
        })
      });

      const publishData = await publishRes.json();
      if (!publishRes.ok) {
        const errorMsg = publishData.error?.message || 'Unknown Meta API error during media publication';
        throw new Error(`Meta API Publication failed: ${errorMsg}`);
      }

      const mediaId = publishData.id;
      console.log(`[Cron Publish] Post published successfully. Media ID: ${mediaId}`);

      // 9. Update DB status as posted
      await db.updatePost(post.id, {
        status: 'posted',
        posted_at: new Date().toISOString(),
        error_message: null
      });

      return NextResponse.json({ success: true, mediaId });
    } catch (publishError) {
      console.error(`[Cron Publish] Publishing error for post ${post.id}:`, publishError);
      
      // Update DB status to failed
      await db.updatePost(post.id, {
        status: 'failed',
        error_message: publishError.message
      });
      
      return NextResponse.json({ error: publishError.message }, { status: 500 });
    }
  } catch (error) {
    console.error('[Cron Publish] General Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
