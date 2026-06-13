import { put } from '@vercel/blob';
import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

// Helper to check if Vercel Blob is available
const useBlob = () => {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
};

export async function POST(request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const filename = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

    if (useBlob()) {
      console.log(`[Upload API] Uploading to Vercel Blob: ${filename}...`);
      // Upload to Vercel Blob
      const blob = await put(filename, file, { access: 'public' });
      return NextResponse.json({ url: blob.url });
    } else {
      console.log(`[Upload API] Saving locally: ${filename}...`);
      // Save locally to public/uploads
      const publicDir = path.join(process.cwd(), 'public');
      const uploadsDir = path.join(publicDir, 'uploads');

      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const filePath = path.join(uploadsDir, filename);

      fs.writeFileSync(filePath, buffer);

      // Return local URL (served by Next.js static file server)
      const localUrl = `/uploads/${filename}`;
      return NextResponse.json({ url: localUrl });
    }
  } catch (error) {
    console.error('[Upload API] Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
