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
      if (process.env.VERCEL === '1') {
        console.log(`[Upload API] Vercel Blob not connected. Falling back to tmpfiles.org...`);
        // Upload to tmpfiles.org dynamically
        const bytes = await file.arrayBuffer();
        const fileBlob = new Blob([bytes], { type: file.type || 'image/jpeg' });
        
        const uploadFormData = new FormData();
        uploadFormData.append('file', fileBlob, filename);

        const response = await fetch('https://tmpfiles.org/api/v1/upload', {
          method: 'POST',
          body: uploadFormData
        });

        if (!response.ok) {
          const errText = await response.text();
          throw new Error(`tmpfiles.org upload failed: ${errText}`);
        }

        const resData = await response.json();
        if (resData.status === 'success') {
          const viewUrl = resData.data.url;
          const downloadUrl = viewUrl.replace('https://tmpfiles.org/', 'https://tmpfiles.org/dl/');
          console.log(`[Upload API] Hosted temporarily on tmpfiles.org: ${downloadUrl}`);
          return NextResponse.json({ url: downloadUrl });
        } else {
          throw new Error(`tmpfiles.org returned unsuccessful status: ${JSON.stringify(resData)}`);
        }
      }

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
