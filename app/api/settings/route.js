import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const settings = await db.getSettings();
    
    // Fallback to environment variables if database settings are empty
    const instagram_business_account_id = settings.instagram_business_account_id || process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || '';
    const facebook_page_access_token = settings.facebook_page_access_token || process.env.FACEBOOK_PAGE_ACCESS_TOKEN || '';
    const groq_api_key = settings.groq_api_key || process.env.GROQ_API_KEY || '';
    const api_version = settings.api_version || process.env.API_VERSION || 'v20.0';
    const cron_secret = settings.cron_secret || process.env.CRON_SECRET || '';

    return NextResponse.json({ 
      settings: {
        instagram_business_account_id,
        facebook_page_access_token,
        groq_api_key,
        api_version,
        cron_secret
      }
    });
  } catch (error) {
    console.error('[Settings API] GET Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const settings = await request.json();
    
    // Save settings
    await db.saveSettings(settings);
    
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    console.error('[Settings API] POST Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
