"""Google Gemini AI service integration"""
import os
import json
import hashlib
import io
import re
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore, Lock
from time import monotonic
import google.generativeai as genai
from google import genai as google_genai
from google.genai import errors as genai_errors, types as genai_types
from PIL import Image, ImageEnhance
from typing import Dict, Iterator, List, Optional, Any
from app.config.settings import Config
from app.utils.logger import logger
from app.services.language_data import response_language_instruction

# When all slots are busy, keep the normal sequential path instead of queuing images.
_verification_pool = ThreadPoolExecutor(max_workers=4, thread_name_prefix='vision-check')
_verification_slots = BoundedSemaphore(4)
_identified_prefix = re.compile(r'^\s*\{\s*"identified"\s*:\s*true\s*,')
# Errors after which the next vision model is tried
_NEXT_MODEL_STATUS = {404, 429, 500, 502, 503, 504}
# A model that runs out of quota is skipped for this long
QUOTA_COOLDOWN_SECONDS = 10 * 60


class VisionQuotaExhausted(Exception):
    """Every vision model returned 429: the API key's quota is used up"""

class GeminiService:
    """Service for interacting with Google Gemini API"""
    
    def __init__(self):
        """Initialize Gemini service with API key"""
        api_key = Config.GEMINI_API_KEY
        if not api_key:
            logger.warning("GEMINI_API_KEY not found in environment variables")
            raise ValueError("GEMINI_API_KEY is required")
        
        genai.configure(api_key=api_key)
        self.chat_model = genai.GenerativeModel(Config.GEMINI_MODEL)
        # Place recognition uses the google-genai SDK, which (unlike the older
        # SDK) can switch off thinking; thinking made each check take 7-20s.
        # One attempt per model: moving on to the next model is faster than retrying.
        self.client = google_genai.Client(
            api_key=api_key,
            http_options=genai_types.HttpOptions(
                timeout=Config.GEMINI_TIMEOUT_MS,
                retry_options=genai_types.HttpRetryOptions(attempts=1),
            ),
        )
        self.vision_models = Config.GEMINI_VISION_MODELS
        self._quota_blocked_until: Dict[str, float] = {}
        self._vision_cache = OrderedDict()
        self._vision_cache_lock = Lock()
        logger.info("Gemini service initialized successfully")
    
    def analyze_image(
        self, 
        image_data: bytes, 
        language: str = 'english',
        use_enhanced_recognition: bool = True
    ) -> Dict[str, Any]:
        """
        Analyze uploaded image to identify place and provide information
        
        Args:
            image_data: Image file bytes
            language: Language for response
            use_enhanced_recognition: Use multi-pass recognition for better accuracy
            
        Returns:
            Dictionary with place information
        """
        try:
            key = (hashlib.sha256(image_data).digest(), language, use_enhanced_recognition)
            with self._vision_cache_lock:
                cached = self._vision_cache.get(key)
                if cached and monotonic() < cached[0]:
                    self._vision_cache.move_to_end(key)
                    return cached[1]

            with Image.open(io.BytesIO(image_data)) as original:
                image = self._enhance_image_for_recognition(original)
                # Both checks use the same immutable image bytes. Passing the PIL
                # object makes the SDK perform lossless WebP encoding on each call.
                encoded = io.BytesIO()
                image.save(encoded, format='JPEG', quality=90)
            payload = genai_types.Part.from_bytes(data=encoded.getvalue(), mime_type='image/jpeg')

            if use_enhanced_recognition:
                result = self._multi_pass_recognition(payload, language)
            else:
                result = self._single_pass_recognition(payload, language)

            if result.get('identified'):
                with self._vision_cache_lock:
                    self._vision_cache[key] = (monotonic() + 600, result)
                    self._vision_cache.move_to_end(key)
                    if len(self._vision_cache) > 64:
                        self._vision_cache.popitem(last=False)
            return result
            
        except VisionQuotaExhausted:
            logger.warning("Place recognition provider quota reached")
            return {'success': False, 'identified': False, 'status': 429,
                    'message': 'The place recognition quota has been reached. Please try again later.'}
        except Exception as e:
            logger.error(f"Error in analyze_image: {str(e)}")
            return {
                'success': False,
                'identified': False,
                'error': str(e),
                'message': 'Failed to analyze image. Please try again.'
            }
    
    def _enhance_image_for_recognition(self, image):
        """Enhance image quality for better recognition"""
        # Convert to RGB if needed
        if image.mode != 'RGB':
            image = image.convert('RGB')
        
        # Resize if too large (max 2048px on longest side)
        max_size = 2048
        if max(image.size) > max_size:
            ratio = max_size / max(image.size)
            new_size = tuple(int(dim * ratio) for dim in image.size)
            image = image.resize(new_size, Image.Resampling.LANCZOS)
        
        # Enhance contrast slightly for better feature detection
        enhancer = ImageEnhance.Contrast(image)
        image = enhancer.enhance(1.2)
        
        # Enhance sharpness
        enhancer = ImageEnhance.Sharpness(image)
        image = enhancer.enhance(1.3)
        
        return image
    
    _VISION_CONFIG = genai_types.GenerateContentConfig(
        response_mime_type='application/json',
        temperature=0.1,
        max_output_tokens=3072,
        # Wrong guesses are stopped by the evidence rules and the second,
        # independent check, not by thinking
        thinking_config=genai_types.ThinkingConfig(thinking_budget=0),
    )

    def _vision_stream(self, image, prompt: str) -> Iterator[str]:
        """
        Yield the model's reply as it arrives. A model that fails before
        replying (quota, overload, timeout) is replaced by the next one.
        """
        # Skip models whose quota recently ran out instead of waiting for another refusal
        now = monotonic()
        models = [m for m in self.vision_models if self._quota_blocked_until.get(m, 0) <= now]
        if not models:
            raise VisionQuotaExhausted()
        last_error: Optional[Exception] = None
        quota_errors = 0
        for model in models:
            config = self._VISION_CONFIG
            for attempt in range(2):
                replied = False
                try:
                    for chunk in self.client.models.generate_content_stream(
                            model=model, contents=[prompt, image], config=config):
                        if chunk.text:
                            replied = True
                            yield chunk.text
                    return
                except genai_errors.APIError as e:
                    if replied:
                        raise
                    last_error = e
                    # A model that requires thinking rejects the budget: retry with its default
                    if e.code == 400 and attempt == 0:
                        config = config.model_copy(update={'thinking_config': None})
                        continue
                    if e.code not in _NEXT_MODEL_STATUS:
                        raise
                    if e.code == 429:
                        quota_errors += 1
                        self._quota_blocked_until[model] = monotonic() + QUOTA_COOLDOWN_SECONDS
                        logger.warning(f"Vision model {model} is out of quota; skipping it for "
                                       f"{QUOTA_COOLDOWN_SECONDS // 60} minutes")
                        break
                except Exception as e:  # network errors, timeouts
                    if replied:
                        raise
                    last_error = e
                logger.warning(f"Vision model {model} unavailable ({last_error}), trying next model")
                break
        if quota_errors == len(models):
            raise VisionQuotaExhausted()
        raise RuntimeError(f"All vision models failed: {last_error}")

    def _vision_text(self, image, prompt: str) -> str:
        return ''.join(self._vision_stream(image, prompt))

    @staticmethod
    def _parse_vision_result(text: str) -> dict:
        text = text.strip()
        if text.startswith('```') and text.endswith('```'):
            text = text[3:-3].strip()
            text = text.removeprefix('json').strip()
        try:
            data = json.loads(text)
        except ValueError:
            data = None
        if not isinstance(data, dict):
            raise ValueError('Incomplete place recognition response')
        return data

    @staticmethod
    def _has_landmark(data: dict) -> bool:
        name = data.get('landmark_name')
        evidence = data.get('visual_evidence')
        return (
            data.get('identified') is True
            and data.get('identification_confidence') == 'high'
            and data.get('evidence_type') in ('readable_place_sign', 'distinctive_landmark')
            and isinstance(name, str) and bool(name.strip())
            and name.strip().casefold() not in ('unknown', 'unknown place', 'none')
            and isinstance(evidence, str) and bool(evidence.strip())
        )

    @staticmethod
    def _no_landmark() -> Dict[str, Any]:
        return {'success': True, 'identified': False, 'confidence': 'low', 'data': {}}

    def _multi_pass_recognition(self, image, language: str) -> Dict[str, Any]:
        # Start independent verification while the detail response is arriving.
        # A negative result requires just one call. The prefix schedules work;
        # only the two fully parsed responses can authorize an identification.
        check_prompt = self._get_vision_prompt(language, details=False)
        verification = None
        text = ''
        try:
            for piece in self._vision_stream(image, self._get_vision_prompt(language)):
                text += piece
                if verification is None and _identified_prefix.match(text) and _verification_slots.acquire(blocking=False):
                    try:
                        verification = _verification_pool.submit(self._vision_text, image, check_prompt)
                    except Exception:
                        _verification_slots.release()
                        raise
                    verification.add_done_callback(lambda _: _verification_slots.release())
            data = self._parse_vision_result(text)
            if not self._has_landmark(data):
                return self._no_landmark()
            checked = verification.result() if verification else self._vision_text(image, check_prompt)
            observation = self._parse_vision_result(checked)
            if not self._has_landmark(observation):
                return self._no_landmark()
            return self._place_result(data, observation['landmark_name'])
        finally:
            if verification is not None:
                verification.cancel()

    def _single_pass_recognition(self, image, language: str) -> Dict[str, Any]:
        data = self._parse_vision_result(self._vision_text(image, self._get_vision_prompt(language)))
        return self._place_result(data)

    def _place_result(self, data: dict, expected_name: Optional[str] = None) -> Dict[str, Any]:
        if not self._has_landmark(data):
            return self._no_landmark()
        name = ' '.join(data['landmark_name'].split())
        if expected_name and name.casefold() != ' '.join(expected_name.split()).casefold():
            return self._no_landmark()

        # Only publish travel fields with the types that clients can render.
        fields = ('name', 'description', 'history', 'district', 'location', 'altitude',
                  'best_time_to_visit', 'how_to_reach', 'crowd_level', 'entry_fee', 'timings')
        place = {key: data[key].strip() for key in fields if isinstance(data.get(key), str)}
        place['name'] = place.get('name') or name
        for key in ('nearby_places', 'dos_and_donts', 'activities', 'famous_for', 'visible_text'):
            values = data.get(key)
            place[key] = [v.strip() for v in values if isinstance(v, str) and v.strip()] if isinstance(values, list) else []

        from app.services.place_matcher import get_place_matcher
        match = get_place_matcher().match_place(name)
        if match:
            place.update(verified_name=match['name'], verified_district=match.get('district'),
                         place_type=match.get('type'))
            if match.get('altitude'):
                place['altitude'] = f"{match['altitude']} meters"
        place.update(matched_database=bool(match), identification_confidence='high',
                     visual_evidence=data['visual_evidence'])
        return {'success': True, 'identified': True, 'confidence': 'high', 'data': place,
                'database_matched': bool(match), 'landmarks_detected': 1}

    def analyze_image_base64(
        self, 
        base64_data: str, 
        language: str = 'english',
        use_enhanced_recognition: bool = True
    ) -> Dict[str, Any]:
        """
        Analyze image from base64 string
        
        Args:
            base64_data: Base64 encoded image string
            language: Language for response
            
        Returns:
            Dictionary with place information
        """
        try:
            import base64
            
            # Decode base64
            image_bytes = base64.b64decode(base64_data.split(',')[-1])
            return self.analyze_image(image_bytes, language, use_enhanced_recognition)
            
        except Exception as e:
            logger.error(f"Error in analyze_image_base64: {str(e)}")
            return {
                'success': False,
                'identified': False,
                'error': str(e),
                'message': 'Failed to decode or analyze image.'
            }
    
    def generate_itinerary(
        self, 
        preferences: Dict[str, Any],
        language: str = 'english'
    ) -> Dict[str, Any]:
        """
        Generate AI-powered itinerary based on preferences
        
        Args:
            preferences: User preferences (duration, budget, interests, etc.)
            language: Language for response
            
        Returns:
            Complete itinerary dictionary
        """
        try:
            prompt = self._get_itinerary_prompt(preferences, language)
            
            response = self.chat_model.generate_content(
                prompt,
                generation_config={
                    'temperature': 0.8,
                    'top_p': 0.9,
                    'top_k': 40,
                    'max_output_tokens': 8192,  # model maximum; long trips are large
                }
            )
            
            response_text = response.text.strip()
            
            # Try to parse JSON response
            try:
                if '{' in response_text:
                    start = response_text.find('{')
                    end = response_text.rfind('}') + 1
                    json_str = response_text[start:end]
                    itinerary_data = json.loads(json_str)
                    
                    return {
                        'success': True,
                        'itinerary': itinerary_data,
                        'raw_response': response_text
                    }
            except json.JSONDecodeError:
                pass
            
            # The reply was not valid JSON (most often because a long trip was
            # cut off at the token limit). Returning placeholder days as a
            # success would look like a real plan, so report a failure instead.
            logger.error("Itinerary response could not be parsed as JSON")
            return {
                'success': False,
                'message': 'The itinerary could not be generated in full. '
                           'Please try again, or try a shorter trip.',
                'raw_response': response_text
            }
            
        except Exception as e:
            logger.error(f"Error in generate_itinerary: {str(e)}")
            return {
                'success': False,
                'error': str(e),
                'message': 'Failed to generate itinerary. Please try again.'
            }
    
    def get_emergency_advice(
        self, 
        situation: str, 
        location: Optional[str] = None,
        language: str = 'english'
    ) -> Dict[str, Any]:
        """
        Get emergency advice using AI
        
        Args:
            situation: Emergency situation description
            location: Current location (optional)
            language: Language for response
            
        Returns:
            Emergency advice dictionary
        """
        try:
            prompt = self._get_emergency_prompt(situation, location, language)
            
            response = self.chat_model.generate_content(
                prompt,
                generation_config={
                    'temperature': 0.3,
                    'top_p': 0.8,
                    'top_k': 40,
                    'max_output_tokens': 1024,
                }
            )
            
            return {
                'success': True,
                'advice': response.text.strip(),
                'language': language
            }
            
        except Exception as e:
            logger.error(f"Error in get_emergency_advice: {str(e)}")
            return {
                'success': False,
                'error': str(e),
                'message': 'Failed to get emergency advice.'
            }
    
    def _get_vision_prompt(self, language: str, details: bool = True) -> str:
        prompt = """Decide whether this photo independently identifies a specific Uttarakhand landmark.
The photo could have been taken anywhere. A portrait, selfie, group photo, ordinary bridge,
road, mountain view or building alone cannot establish a location. If people are present,
only identify the place if the background itself clearly establishes it. Do not identify people.
Require either a legible sign naming the place or unmistakable, site-specific visual features.
A steel truss, prayer flags, clothing or scenery shared by many sites are insufficient.
When uncertain return only {"identified": false}. Never estimate or invent a place.
When certain put "identified": true first in the JSON object, followed by landmark_name (conventional English
place name), identification_confidence ("high"), evidence_type ("readable_place_sign" or
"distinctive_landmark"), and visual_evidence (quote the sign or describe the distinctive feature).
Keep all field names, English landmark_name and enum values unchanged."""
        if details:
            prompt += """
For an identified place also return name, location, district, description, history, altitude,
best_time_to_visit, how_to_reach, entry_fee, timings and crowd_level as short plain strings,
and nearby_places, activities, famous_for, visible_text and dos_and_donts as arrays of strings.
Omit unknown details. Use at most one short sentence per string and up to three items per list.
No Markdown or nested JSON strings."""
            if language != 'english':
                prompt += f"\nLocalize user-facing descriptions only. {response_language_instruction(language)}"
        return prompt

    def _get_itinerary_prompt(self, preferences: Dict[str, Any], language: str) -> str:
        """Get itinerary generation prompt"""
        duration = preferences.get('duration', 3)
        budget = preferences.get('budget', 0)
        interests = ', '.join(str(i) for i in preferences.get('interests', []))
        start_location = preferences.get('start_location', 'Dehradun')
        travel_style = preferences.get('travel_style', 'moderate')
        
        prompt = f"""Generate a detailed {duration}-day itinerary for Uttarakhand tourism with the following preferences:
- Duration: {duration} days
- Budget: ₹{budget}
- Interests: {interests}
- Start Location: {start_location}
- Travel Style: {travel_style}

IMPORTANT BUDGET GUIDELINES:
- Calculate realistic costs for each activity, meal, and accommodation
- Ensure the total cost stays within the budget of ₹{budget}
- Typical daily costs in Uttarakhand:
  * Budget accommodation: ₹800-1500 per night
  * Mid-range accommodation: ₹1500-3000 per night
  * Meals: ₹150-300 per meal (breakfast/lunch/dinner)
  * Local transport: ₹300-800 per day
  * Entry fees: ₹50-500 per place
  * Activities: ₹500-2000 per activity
- Distribute the budget wisely across all {duration} days
- Include a daily cost breakdown that adds up correctly

Provide a JSON response with this structure:
{{
  "duration": {duration},
  "budget": {budget},
  "total_estimated_cost": 0,
  "days": [
    {{
      "day": 1,
      "date": "Day 1",
      "places": [
        {{
          "name": "Place name",
          "time": "9:00 AM - 12:00 PM",
          "description": "What to do",
          "cost": 500
        }}
      ],
      "accommodation": {{
        "name": "Hotel name",
        "cost": 2000
      }},
      "meals": {{
        "breakfast": 200,
        "lunch": 300,
        "dinner": 400
      }},
      "transport": {{
        "description": "Local transport",
        "cost": 500
      }},
      "total_cost": 3900
    }}
  ],
  "packing_list": ["Item 1", "Item 2"],
  "travel_tips": ["Tip 1", "Tip 2"],
  "budget_breakdown": {{
    "accommodation": 0,
    "meals": 0,
    "transport": 0,
    "activities": 0,
    "miscellaneous": 0
  }}
}}

Make sure all costs are realistic and the sum of daily costs equals total_estimated_cost."""
        
        if language != 'english':
            prompt += f"\n\n{response_language_instruction(language)}"
        
        return prompt
    
    def _get_emergency_prompt(self, situation: str, location: Optional[str], language: str) -> str:
        """Get emergency advice prompt"""
        prompt = f"""Provide emergency advice for this situation in Uttarakhand: {situation}"""
        if location:
            prompt += f"\nLocation: {location}"
        prompt += "\n\nInclude: immediate actions, emergency contacts, nearest help points, and safety tips."
        
        if language != 'english':
            prompt += f"\n\n{response_language_instruction(language)}"
        
        return prompt

# Singleton instance
_gemini_service: Optional[GeminiService] = None

def get_gemini_service() -> GeminiService:
    """Get or create Gemini service instance"""
    global _gemini_service
    if _gemini_service is None:
        _gemini_service = GeminiService()
    return _gemini_service

