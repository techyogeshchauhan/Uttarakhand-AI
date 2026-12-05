"""Validation utilities for request data"""
import math
import re
import unicodedata
from typing import Optional, Dict, Any
from app.utils.logger import logger

def validate_email(email: str) -> bool:
    """Validate email format"""
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return bool(re.match(pattern, email))

def validate_phone(phone: str) -> bool:
    """Validate Indian phone number format"""
    pattern = r'^[6-9]\d{9}$'
    return bool(re.match(pattern, phone.replace(' ', '').replace('-', '')))

def validate_language(language: str) -> bool:
    """Validate supported language"""
    supported = ['english', 'hindi', 'garhwali', 'kumaoni']
    return isinstance(language, str) and language.lower() in supported

def get_language(value: Any, default: str = 'english') -> str:
    """Normalise a client-supplied language to a supported code"""
    if isinstance(value, str) and validate_language(value):
        return value.lower()
    return default

def validate_image_format(filename: str) -> bool:
    """Validate image file format"""
    allowed = ['.jpg', '.jpeg', '.png', '.webp', '.gif']
    return any(filename.lower().endswith(ext) for ext in allowed)

def validate_budget_for_duration(budget: float, duration: int) -> tuple[bool, Optional[str], Optional[int]]:
    """
    Validate if budget is sufficient for the trip duration
    
    Args:
        budget: Total budget in rupees
        duration: Trip duration in days
        
    Returns:
        (is_valid, error_message, minimum_required_budget)
    """
    # Minimum daily costs breakdown:
    # - Accommodation: ₹800 (budget hotel/guesthouse)
    # - Meals: ₹600 (₹200 breakfast + ₹200 lunch + ₹200 dinner)
    # - Transport: ₹500 (local transport/shared taxi)
    # Total minimum per day: ₹1900
    
    min_budget_per_day = 1900
    min_total_budget = min_budget_per_day * duration
    
    if budget < min_total_budget:
        return False, f"Budget too low. Minimum ₹{min_total_budget} required for {duration} days", min_total_budget
    
    return True, None, min_total_budget

def validate_itinerary_request(data: Dict[str, Any]) -> tuple[bool, Optional[str]]:
    """
    Validate itinerary generation request
    
    Returns:
        (is_valid, error_message)
    """
    required_fields = ['duration', 'budget', 'interests', 'start_location']
    
    for field in required_fields:
        if field not in data:
            return False, f"Missing required field: {field}"
    
    # Validate duration
    try:
        if isinstance(data['duration'], bool):
            raise TypeError
        duration = int(data['duration'])
        if duration < 1 or duration > 30:
            return False, "Duration must be between 1 and 30 days"
    except (ValueError, TypeError):
        return False, "Duration must be a valid number"
    
    # Validate budget (NaN and infinity compare oddly, so reject them explicitly)
    try:
        if isinstance(data['budget'], bool):
            raise TypeError
        budget = float(data['budget'])
        if not math.isfinite(budget) or budget <= 0:
            return False, "Budget must be a positive number"
    except (ValueError, TypeError):
        return False, "Budget must be a valid number"
    
    # Validate interests (a non-empty list of short strings)
    interests = data['interests']
    if not isinstance(interests, list) or len(interests) == 0:
        return False, "Interests must be a non-empty list"
    if len(interests) > 20 or not all(isinstance(i, str) and i.strip() and len(i) <= 100 for i in interests):
        return False, "Interests must be up to 20 short text values"
    
    if not isinstance(data['start_location'], str) or not data['start_location'].strip():
        return False, "Start location must be text"
    
    return True, None

KEEP_WHITESPACE = (chr(10), chr(9))


def sanitize_input(text: str, max_length: int = 1000) -> str:
    """Normalise user text before it is used in a prompt or stored.

    Strips control characters (keeping newlines and tabs), trims whitespace and
    enforces a length limit. This does not make text safe against prompt
    injection; it only keeps input well-formed and bounded.
    """
    if not isinstance(text, str) or not text:
        return ""
    
    # Drop control characters (Unicode category C*), but keep newline and tab
    text = ''.join(
        ch for ch in text
        if ch in KEEP_WHITESPACE or not unicodedata.category(ch).startswith('C')
    )
    text = text.strip()
    
    if len(text) > max_length:
        text = text[:max_length]
    
    return text
