import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

// Helper to convert local or remote image to base64 data URL
async function getBase64Image(imageUrl) {
  if (imageUrl.startsWith('/uploads/')) {
    // Local file
    const filePath = path.join(process.cwd(), 'public', imageUrl);
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found at ${filePath}`);
    }
    const fileBuffer = fs.readFileSync(filePath);
    const mimeType = imageUrl.endsWith('.png') ? 'image/png' : 'image/jpeg';
    return `data:${mimeType};base64,${fileBuffer.toString('base64')}`;
  } else if (imageUrl.startsWith('http')) {
    // Remote URL
    const response = await fetch(imageUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch remote image from ${imageUrl}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    return `data:${contentType};base64,${buffer.toString('base64')}`;
  } else {
    throw new Error(`Invalid image URL format: ${imageUrl}`);
  }
}

export async function POST(request) {
  try {
    const { imageUrl, groqApiKey } = await request.json();

    if (!imageUrl) {
      return NextResponse.json({ error: 'Image URL is required' }, { status: 400 });
    }

    // Determine the Groq API Key (from request body or fallback to env)
    const apiKey = groqApiKey || process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ 
        error: 'Groq API Key not found. Please provide it in the settings or set GROQ_API_KEY in .env file.' 
      }, { status: 400 });
    }

    console.log('[Analyze API] Converting image to base64...');
    const base64Data = await getBase64Image(imageUrl);

    console.log('[Analyze API] Querying Groq Vision API...');
    const payload = {
      model: 'meta-llama/llama-4-scout-17b-16e-instruct',
      messages: [
        {
          role: 'system',
          content: 'You are a professional social media manager and creative strategist for the visual novel anime romance game "Your Love Story". You must analyze images and respond ONLY with a valid JSON object. Do not include markdown code block formatting (like ```json ... ```) or any pre/post text. Just return raw JSON.'
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Analyze this image and generate:\n' +
                    '1. An extremely viral, high-engagement Instagram caption for the game "Your Love Story". It MUST start with a shocking or high-emotion hook (e.g. a cliffhanger, dilemma, or character drama like "I thought he loved me... until I saw the text.") and end with an interactive question/choice that drives comments (e.g., "Would you confront him or stay silent? A or B?").\n' +
                    '2. A matching trending background song from the internet suitable for this anime romance scene, in the format "Song Title - Artist" (e.g., "Sparkle - Radwimps" or "Lover - Taylor Swift").\n' +
                    '3. Exactly 5 highly optimized, space-separated hashtags (e.g. "#YourLoveStory #AnimeRomance ...").\n' +
                    '4. SEO keywords separated by commas.\n\n' +
                    'Respond strictly in the following JSON format:\n' +
                    '{\n' +
                    '  "caption": "Your generated caption here",\n' +
                    '  "song": "Suggested Song - Artist",\n' +
                    '  "hashtags": "exactly 5 space-separated hashtags here",\n' +
                    '  "keywords": "seo keywords here"\n' +
                    '}'
            },
            {
              type: 'image_url',
              image_url: {
                url: base64Data
              }
            }
          ]
        }
      ],
      temperature: 0.7,
      max_tokens: 500,
      response_format: { type: 'json_object' }
    };

    const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload)
    });

    if (!groqResponse.ok) {
      const errorText = await groqResponse.text();
      console.error('[Analyze API] Groq API error:', errorText);
      return NextResponse.json({ error: `Groq API returned: ${errorText}` }, { status: groqResponse.status });
    }

    const data = await groqResponse.json();
    const resultText = data.choices[0].message.content.trim();
    
    // Parse the JSON returned by the model
    try {
      const parsedData = JSON.parse(resultText);
      // Append the fixed CTA text
      if (parsedData.caption) {
        parsedData.caption = parsedData.caption.trim() + "\n\n🔗 The link is in bio!";
      }
      return NextResponse.json(parsedData);
    } catch (parseError) {
      console.error('[Analyze API] Failed to parse JSON from response content:', resultText);
      const fallbackCaption = resultText.trim() + "\n\n🔗 The link is in bio!";
      return NextResponse.json({ 
        caption: fallbackCaption,
        song: 'Sparkle - Radwimps',
        hashtags: '#YourLoveStory #AnimeRomance #VisualNovel #OtomeGame #MobileGaming',
        keywords: 'anime love story, romance game, visual novel, interactive choices'
      });
    }
  } catch (error) {
    console.error('[Analyze API] Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
