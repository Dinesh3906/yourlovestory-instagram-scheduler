import random
from database import is_idea_exists
import config

# A rich set of viral templates to generate endless ideas across various niches
IDEA_TEMPLATES = [
    "Will you choose love or ambition in {brand}?",
    "Every choice you make writes a new memory in {brand}",
    "A secret encounter that changes everything in {brand}",
    "When your rival becomes your love interest in {brand}",
    "Which route will you play first in {brand}?",
    "Can you handle the drama in {brand}?",
    "A heart-fluttering moment from the latest episode of {brand}",
    "Behind the scenes of your favorite character in {brand}",
    "True love or a tragic choice? Decide your fate in {brand}"
]

# Visual/Conceptual metaphors for prompts to make DALL-E images highly cinematic
VISUAL_METAPHORS = [
    "A beautiful anime couple sharing an umbrella under a starry night sky, soft glowing lights, romantic tension.",
    "A dramatic visual novel choice screen style image with two stunning anime characters looking at each other intensely, cherry blossoms falling.",
    "A close-up of a handsome anime male lead offering a hand to the viewer, warm sunlight filtering through trees, heartwarming feel.",
    "A gorgeous anime female lead looking out of a window with a thoughtful expression, holding a love letter, soft aesthetic colors.",
    "An anime boy and girl walking hand-in-hand along a beach during a golden hour sunset, cinematic camera angle, emotional atmosphere.",
    "A beautiful anime library scene where two characters are reaching for the same book, eyes locked, cozy romantic mood."
]

def generate_post_idea():
    """
    Generates a unique post idea and its matching DALL-E image prompt.
    It automatically queries the database to ensure the idea title is unique.
    """
    niche = config.NICHE
    style = config.STYLE
    brand = config.BRAND_NAME
    audience = config.TARGET_AUDIENCE

    max_attempts = 100
    for _ in range(max_attempts):
        template = random.choice(IDEA_TEMPLATES)
        # Construct a title
        title = template.format(niche=niche, brand=brand)
        
        # Check database for duplicates
        if not is_idea_exists(title):
            # Choose a matching visual metaphor
            metaphor = random.choice(VISUAL_METAPHORS)
            
            # Construct a high-quality DALL-E 3 image prompt
            image_prompt = (
                f"A viral social media style, {style} image. "
                f"Subject: {metaphor} "
                f"The image should visually convey: '{title}'. "
                f"Make the aesthetic extremely premium, clean, cinematic lighting, "
                f"targeting {audience}. No text/letters in the image."
            )
            return title, image_prompt

    # Fallback if somehow all generated combinations exist
    fallback_title = f"Secret strategy for {niche} by {brand} - {random.randint(1000, 9999)}"
    fallback_prompt = (
        f"A premium social media style image, {style}. "
        f"Subject: A high-tech glowing object on a minimalist desk. "
        f"Visual representation of: {fallback_title}. Cinematic depth of field."
    )
    return fallback_title, fallback_prompt
