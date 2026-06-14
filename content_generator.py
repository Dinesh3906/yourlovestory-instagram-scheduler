import os
import requests
import urllib.parse
from pathlib import Path
from openai import OpenAI
from PIL import Image, ImageDraw
import config

def generate_romantic_fallback_image(path, prompt):
    """
    Generates a beautiful abstract romantic visual novel style fallback image
    when the public API is rate-limited or busy.
    """
    print(f"[Content Generator] Generating dynamic romantic fallback image at {path}...")
    try:
        # Create a 1024x1024 canvas with a beautiful dark romantic gradient approximation
        img = Image.new("RGB", (1024, 1024), color=(35, 20, 50)) # Deep violet
        draw = ImageDraw.Draw(img)
        
        # Draw soft glowing romantic circles/orbs
        draw.ellipse([50, 50, 700, 700], fill=(70, 30, 90))      # Dark purple glow
        draw.ellipse([300, 300, 950, 950], fill=(130, 50, 110))  # Medium magenta glow
        draw.ellipse([200, 250, 800, 850], fill=(180, 70, 120))  # Soft rose pink glow
        draw.ellipse([450, 200, 650, 400], fill=(230, 130, 160)) # Bright highlight
        
        # Save as high-quality JPEG
        img.save(path, "JPEG", quality=90)
        print("[Content Generator] Fallback image generated successfully.")
    except Exception as e:
        print(f"[Content Generator] Fallback generation failed: {e}")
        # Absolute basic fallback
        img = Image.new("RGB", (1024, 1024), color=(255, 192, 203))
        img.save(path, "JPEG")

def generate_content(post_id, image_prompt):
    """
    Generates content using either OpenAI (if API key is set) or free Pollinations AI (default).
    Downloads the image, converts it to standard JPEG format (Meta API requirement),
    and saves it locally.
    
    Returns:
        dict: containing 'image_url' (public URL for Instagram), 'image_path' (local archive),
              'caption', 'hashtags', and 'keywords'.
    """
    use_openai = bool(config.OPENAI_API_KEY)
    local_image_path = config.IMAGES_DIR / f"post_{post_id}.jpg"
    temp_download_path = config.IMAGES_DIR / f"temp_download_{post_id}"
    image_url = ""
    
    if use_openai:
        print(f"[Content Generator] Using OpenAI API (Paid) for post {post_id}...")
        client = OpenAI(api_key=config.OPENAI_API_KEY)
        
        # 1. Generate DALL-E 3 Image
        print("[Content Generator] Generating DALL-E 3 image...")
        try:
            image_response = client.images.generate(
                model="dall-e-3",
                prompt=image_prompt,
                size="1024x1024",
                quality="standard",
                n=1
            )
            image_url = image_response.data[0].url
        except Exception as img_err:
            raise RuntimeError(f"DALL-E 3 generation failed: {img_err}")
            
        # 2. Download and convert to JPEG
        print(f"[Content Generator] Downloading and converting image to JPEG: {local_image_path}...")
        try:
            img_data = requests.get(image_url, timeout=30).content
            with open(temp_download_path, "wb") as f:
                f.write(img_data)
            
            with Image.open(temp_download_path) as img:
                img.convert("RGB").save(local_image_path, "JPEG", quality=95)
            print("[Content Generator] Paid image successfully converted and saved as JPEG.")
        except Exception as dl_err:
            print(f"[Content Generator] Warning: Failed to process image ({dl_err}). Using fallback...")
            generate_romantic_fallback_image(local_image_path, image_prompt)
            
        # 3. Generate Caption
        print("[Content Generator] Generating caption with GPT-4o-mini...")
        copy_prompt = get_copy_prompt(image_prompt)
        try:
            chat_response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": "You are a professional social media manager and creative strategist."},
                    {"role": "user", "content": copy_prompt}
                ],
                temperature=0.8
            )
            response_text = chat_response.choices[0].message.content
        except Exception as chat_err:
            raise RuntimeError(f"GPT-4o-mini generation failed: {chat_err}")
            
    else:
        print(f"[Content Generator] Using free Pollinations AI (No API Key) for post {post_id}...")
        
        # 1. Generate Free Image URL
        encoded_prompt = urllib.parse.quote(image_prompt)
        image_url = f"https://image.pollinations.ai/prompt/{encoded_prompt}?width=1024&height=1024&nologo=true&private=true"
        print(f"[Content Generator] Free image URL created: {image_url[:100]}...")
        
        # 2. Download and convert to JPEG (checking status code to avoid rate limit blocks)
        print(f"[Content Generator] Downloading free image and converting to JPEG: {local_image_path}...")
        try:
            r = requests.get(image_url, timeout=45)
            if r.status_code == 200 and "image" in r.headers.get("Content-Type", ""):
                with open(temp_download_path, "wb") as f:
                    f.write(r.content)
                
                with Image.open(temp_download_path) as img:
                    img.convert("RGB").save(local_image_path, "JPEG", quality=95)
                print("[Content Generator] Free image successfully converted and saved as JPEG.")
            else:
                print(f"[Content Generator] API returned status {r.status_code}. Generating fallback image...")
                generate_romantic_fallback_image(local_image_path, image_prompt)
        except Exception as dl_err:
            print(f"[Content Generator] Warning: Failed to download image ({dl_err}). Using fallback...")
            generate_romantic_fallback_image(local_image_path, image_prompt)
            
        # 3. Generate Free Caption
        print("[Content Generator] Generating free caption via Pollinations Text API...")
        copy_prompt = get_copy_prompt(image_prompt)
        try:
            text_url = "https://text.pollinations.ai/"
            payload = {
                "messages": [
                    {"role": "system", "content": "You are a professional social media manager and creative strategist."},
                    {"role": "user", "content": copy_prompt}
                ],
                "model": "openai"
            }
            r_text = requests.post(text_url, json=payload, timeout=25)
            if r_text.status_code == 200:
                response_text = r_text.text
            else:
                print("[Content Generator] Post request rate-limited. Trying GET fallback...")
                encoded_prompt = urllib.parse.quote(copy_prompt)
                fallback_url = f"https://text.pollinations.ai/prompt/{encoded_prompt}?model=llama"
                r_fallback = requests.get(fallback_url, timeout=25)
                if r_fallback.status_code == 200:
                    response_text = r_fallback.text
                else:
                    raise RuntimeError(f"Free text API returned status code {r_fallback.status_code}")
        except Exception as chat_err:
            print(f"[Content Generator] Warning: Free text API failed ({chat_err}). Using fallback static caption.")
            response_text = get_fallback_static_caption(image_prompt)
            
    # Clean up temp file
    if temp_download_path.exists():
        try:
            os.remove(temp_download_path)
        except:
            pass
            
    # 4. Parse the generated text
    import re
    caption = ""
    song = ""
    hashtags = ""
    keywords = ""
    
    try:
        caption_match = re.search(r"===CAPTION===\n?(.*?)(?====SONG===|===HASHTAGS===|$)", response_text, re.DOTALL | re.IGNORECASE)
        song_match = re.search(r"===SONG===\n?(.*?)(?====HASHTAGS===|$)", response_text, re.DOTALL | re.IGNORECASE)
        hashtags_match = re.search(r"===HASHTAGS===\n?(.*?)(?====KEYWORDS===|$)", response_text, re.DOTALL | re.IGNORECASE)
        keywords_match = re.search(r"===KEYWORDS===\n?(.*?)$", response_text, re.DOTALL | re.IGNORECASE)
        
        caption = caption_match.group(1).strip() if caption_match else ""
        song = song_match.group(1).strip() if song_match else ""
        hashtags = hashtags_match.group(1).strip() if hashtags_match else ""
        keywords = keywords_match.group(1).strip() if keywords_match else ""
        
        caption = re.sub(r"^\[|\]$", "", caption).strip()
        song = re.sub(r"^\[|\]$", "", song).strip()
        hashtags = re.sub(r"^\[|\]$", "", hashtags).strip()
        keywords = re.sub(r"^\[|\]$", "", keywords).strip()
    except Exception as parse_err:
        print(f"[Content Generator] Parsing warning: {parse_err}. Saving full response as caption.")
        caption = response_text
        
    if not caption:
        caption = response_text
        
    # Programmatically append fixed "The link is in bio" text to the caption
    if caption:
        caption = caption.strip() + "\n\n🔗 The link is in bio!"
        
    # Save text file locally
    caption_file = config.CAPTIONS_DIR / f"post_{post_id}_caption.txt"
    with open(caption_file, "w", encoding="utf-8") as f:
        f.write(f"Caption:\n{caption}\n\nSong:\n{song}\n\nHashtags:\n{hashtags}\n\nKeywords:\n{keywords}")
    print("[Content Generator] Caption successfully saved to disk.")
    
    return {
        "image_url": image_url,
        "image_path": str(local_image_path.resolve()),
        "caption": caption,
        "song": song,
        "hashtags": hashtags,
        "keywords": keywords
    }

def get_copy_prompt(image_prompt):
    return (
        f"Create an extremely viral, high-engagement Instagram caption, background song recommendation, "
        f"exactly 5 optimized hashtags, and SEO keywords for an image described as: '{image_prompt}'.\n"
        f"The niche is {config.NICHE} and the brand is '{config.BRAND_NAME}'.\n"
        f"Target audience: {config.TARGET_AUDIENCE}.\n\n"
        f"Requirements:\n"
        f"1. CAPTION: Must start with a shocking or high-emotion hook (cliffhanger, question, drama) to capture attention, "
        f"and end with an interactive question or choice (e.g. 'A or B?') to drive comments.\n"
        f"2. SONG: Suggest a perfect, trending background song/audio from the internet that fits this scene's mood (format: 'Song Title - Artist').\n"
        f"3. HASHTAGS: Exactly 5 space-separated, optimized hashtags.\n"
        f"4. KEYWORDS: SEO keywords separated by commas.\n\n"
        f"Format your response EXACTLY as follows:\n"
        f"===CAPTION===\n"
        f"[Write the caption here]\n"
        f"===SONG===\n"
        f"[Suggested Song - Artist]\n"
        f"===HASHTAGS===\n"
        f"[Exactly 5 optimized hashtags, space-separated]\n"
        f"===KEYWORDS===\n"
        f"[SEO keywords, separated by commas]"
    )

def get_fallback_static_caption(image_prompt):
    return (
        "===CAPTION===\n"
        "Every choice you make writes a new memory... 💖\n"
        "Can you handle the drama and decide your own fate? Play the routes now! 🎮✨\n\n"
        "===SONG===\n"
        "Sparkle - Radwimps\n"
        "===HASHTAGS===\n"
        "#YourLoveStory #AnimeRomance #ChoiceGame #VisualNovel #MobileGaming\n\n"
        "===KEYWORDS===\n"
        "anime love story, romance game, interactive story, choices matter, dating game"
    )
