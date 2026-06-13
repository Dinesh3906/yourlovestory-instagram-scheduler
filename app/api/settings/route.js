import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const settings = await db.getSettings();
    // Return settings (filter out sensitive tokens if needed, but since it's a private local/single-user admin app, returning them directly is fine)
    return NextResponse.json({ settings });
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
