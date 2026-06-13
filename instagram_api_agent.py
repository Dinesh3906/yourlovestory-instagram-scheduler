import time
import requests
import config
from pathlib import Path

def upload_to_tmpfiles(local_path):
    """
    Uploads a local image file anonymously to tmpfiles.org and returns a direct download URL.
    This bypasses Meta's strict image extension and content-type requirements.
    
    Args:
        local_path (str): Path to the local image file.
        
    Returns:
        str: Direct image download URL.
    """
    file_path = Path(local_path)
    if not file_path.exists():
        raise FileNotFoundError(f"Local image file not found: {local_path}")
        
    print(f"[Instagram API Agent] Uploading local image {file_path.name} to tmpfiles.org...")
    
    url = "https://tmpfiles.org/api/v1/upload"
    try:
        with open(file_path, "rb") as f:
            files = {"file": f}
            response = requests.post(url, files=files, timeout=30)
            res_data = response.json()
            
            if response.status_code == 200 and res_data.get("status") == "success":
                # Convert standard view URL to direct raw download URL
                view_url = res_data["data"]["url"]
                download_url = view_url.replace("https://tmpfiles.org/", "https://tmpfiles.org/dl/")
                print(f"[Instagram API Agent] Image hosted successfully: {download_url}")
                return download_url
            else:
                raise RuntimeError(f"tmpfiles.org upload failed: {res_data}")
    except Exception as e:
        raise RuntimeError(f"Failed to host image anonymously: {e}")

def publish_to_instagram(post_id, image_path, caption_text):
    """
    Publishes an image with a caption directly to Instagram via official Meta Graph API.
    
    Args:
        post_id (int): Database record ID.
        image_path (str): Path to the local image file on disk.
        caption_text (str): Full text caption with hashtags.
        
    Returns:
        bool: True if publishing succeeded.
    """
    if not config.INSTAGRAM_BUSINESS_ACCOUNT_ID or not config.FACEBOOK_PAGE_ACCESS_TOKEN:
        raise ValueError(
            "Instagram credentials not set. Please set INSTAGRAM_BUSINESS_ACCOUNT_ID "
            "and FACEBOOK_PAGE_ACCESS_TOKEN in your .env file."
        )
        
    print(f"[Instagram API Agent] Starting direct publication for post {post_id}...")
    print(f"[Instagram API Agent] Target Business ID: {config.INSTAGRAM_BUSINESS_ACCOUNT_ID}")
    
    # Step 0: Upload the local image to get a direct public URL
    image_url = upload_to_tmpfiles(image_path)
    
    # Define endpoints
    base_url = f"https://graph.facebook.com/{config.API_VERSION}"
    media_url = f"{base_url}/{config.INSTAGRAM_BUSINESS_ACCOUNT_ID}/media"
    publish_url = f"{base_url}/{config.INSTAGRAM_BUSINESS_ACCOUNT_ID}/media_publish"
    
    # Step 1: Create Media Container
    print("[Instagram API Agent] Step 1: Creating media container on Instagram...")
    payload = {
        "image_url": image_url,
        "caption": caption_text,
        "access_token": config.FACEBOOK_PAGE_ACCESS_TOKEN
    }
    
    try:
        response = requests.post(media_url, data=payload, timeout=30)
        res_data = response.json()
        if response.status_code != 200:
            error_msg = res_data.get("error", {}).get("message", "Unknown Meta API error")
            raise RuntimeError(f"Meta API Media Container creation failed: {error_msg}")
            
        creation_id = res_data.get("id")
        print(f"[Instagram API Agent] Container created successfully. ID: {creation_id}")
    except Exception as e:
        raise RuntimeError(f"Failed to create media container: {e}")
        
    # Step 2: Poll Container Status (Instagram downloads the image and processes it)
    print("[Instagram API Agent] Step 2: Polling container processing status...")
    status_url = f"{base_url}/{creation_id}"
    status_params = {
        "fields": "status_code,status",
        "access_token": config.FACEBOOK_PAGE_ACCESS_TOKEN
    }
    
    processed = False
    for attempt in range(12): # Poll for up to 60 seconds (12 * 5s)
        time.sleep(5)
        try:
            status_res = requests.get(status_url, params=status_params, timeout=15)
            status_data = status_res.json()
            status_code = status_data.get("status_code", "")
            
            print(f"[Instagram API Agent] Processing status: {status_code} (attempt {attempt+1}/12)")
            
            if status_code == "FINISHED":
                processed = True
                break
            elif status_code == "ERROR":
                error_desc = status_data.get("error", "Unknown processing error")
                raise RuntimeError(f"Instagram media processing failed: {error_desc}")
        except Exception as poll_err:
            if "processing failed" in str(poll_err):
                raise poll_err
            print(f"[Instagram API Agent] Polling warning: {poll_err}")
            
    if not processed:
        raise TimeoutError("Instagram media container processing timed out on Meta servers.")
        
    # Step 3: Publish Media Container
    print("[Instagram API Agent] Step 3: Publishing post to Instagram feed...")
    publish_payload = {
        "creation_id": creation_id,
        "access_token": config.FACEBOOK_PAGE_ACCESS_TOKEN
    }
    
    try:
        pub_response = requests.post(publish_url, data=publish_payload, timeout=30)
        pub_data = pub_response.json()
        if pub_response.status_code != 200:
            error_msg = pub_data.get("error", {}).get("message", "Unknown Meta API publish error")
            raise RuntimeError(f"Meta API Publish failed: {error_msg}")
            
        published_id = pub_data.get("id")
        print(f"[Instagram API Agent] SUCCESS! Post published successfully. Media ID: {published_id}")
        return True
    except Exception as pub_err:
        raise RuntimeError(f"Failed to publish media: {pub_err}")
