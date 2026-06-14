import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const posts = await db.getAllPosts();
    return NextResponse.json({ posts });
  } catch (error) {
    console.error('[Queue API] GET Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { imageUrl, caption, hashtags, keywords, song, scheduledAt } = await request.json();

    if (!imageUrl || !scheduledAt) {
      return NextResponse.json({ error: 'Image URL and Scheduled At date are required' }, { status: 400 });
    }

    const post = await db.addPost({
      image_url: imageUrl,
      caption,
      hashtags,
      keywords,
      song,
      scheduled_at: scheduledAt
    });

    return NextResponse.json({ success: true, post });
  } catch (error) {
    console.error('[Queue API] POST Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const { id, ...updates } = await request.json();

    if (!id) {
      return NextResponse.json({ error: 'Post ID is required for updating' }, { status: 400 });
    }

    const post = await db.updatePost(id, updates);
    return NextResponse.json({ success: true, post });
  } catch (error) {
    console.error('[Queue API] PUT Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Post ID is required' }, { status: 400 });
    }

    await db.deletePost(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Queue API] DELETE Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
