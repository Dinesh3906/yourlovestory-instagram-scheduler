import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const term = searchParams.get('term') || '';

    if (!term || term.trim().length < 2) {
      return NextResponse.json({ results: [] });
    }

    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&limit=10&media=music`;
    const response = await fetch(itunesUrl);
    
    if (!response.ok) {
      console.error('[Songs API] iTunes API error:', response.statusText);
      return NextResponse.json({ results: [] });
    }

    const data = await response.json();
    const results = (data.results || []).map(track => ({
      id: track.trackId,
      name: `${track.trackName} - ${track.artistName}`
    }));

    return NextResponse.json({ results });
  } catch (error) {
    console.error('[Songs API] General Error:', error);
    return NextResponse.json({ results: [] });
  }
}
