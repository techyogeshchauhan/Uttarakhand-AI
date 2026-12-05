"""Itinerary API endpoints"""
from flask import Blueprint, request, jsonify
from app.services.gemini_service import get_gemini_service
from app.models.itinerary import get_itinerary_model
from app.utils.validators import validate_itinerary_request, validate_budget_for_duration, get_language, sanitize_input
from app.utils.request_helpers import json_body
from app.utils.logger import logger
from app.utils.activity_helper import log_itinerary_generation
from app.utils.auth import get_current_user_id, require_auth
import time

itinerary_bp = Blueprint('itinerary', __name__)

@itinerary_bp.route('/generate', methods=['POST'])
def generate_itinerary():
    """
    Generate AI-powered itinerary
    
    Request body:
    {
        "duration": 3,
        "budget": 50000,
        "interests": ["temples", "trekking"],
        "start_location": "Dehradun",
        "travel_style": "moderate",
        "language": "english"
    }
    """
    try:
        data = json_body()
        
        if not data:
            return jsonify({
                'success': False,
                'message': 'Request body is required'
            }), 400
        
        # Validate request
        is_valid, error_msg = validate_itinerary_request(data)
        if not is_valid:
            return jsonify({
                'success': False,
                'message': error_msg
            }), 400
        
        # Get language
        language = get_language(data.get('language'))
        
        # Prepare preferences
        duration = int(data['duration'])
        budget = float(data['budget'])
        
        # Budget validation (minimum daily cost lives in validators)
        budget_ok, _, min_total_budget = validate_budget_for_duration(budget, duration)
        if not budget_ok:
            return jsonify({
                'success': False,
                'message': f'यह बजट बहुत कम है। {duration} दिन की यात्रा के लिए कम से कम ₹{min_total_budget} की आवश्यकता है। कृपया अपना बजट बढ़ाएं।',
                'message_en': f'This budget is too low. For a {duration}-day trip, minimum ₹{min_total_budget} is required. Please increase your budget.',
                'minimum_budget': min_total_budget,
                'provided_budget': budget,
                'shortfall': min_total_budget - budget
            }), 400
        
        preferences = {
            'duration': duration,
            'budget': budget,
            'interests': [sanitize_input(i, max_length=100) for i in data['interests']],
            'start_location': sanitize_input(data.get('start_location'), max_length=100) or 'Dehradun',
            'travel_style': sanitize_input(data.get('travel_style'), max_length=50) or 'moderate',
            'accommodation_type': sanitize_input(data.get('accommodation_type'), max_length=50) or 'hotel',
            'transport_mode': sanitize_input(data.get('transport_mode'), max_length=50) or 'mixed'
        }
        
        # Get Gemini service
        try:
            gemini_service = get_gemini_service()
        except ValueError as e:
            return jsonify({
                'success': False,
                'message': 'AI service is not configured. Please check GEMINI_API_KEY.'
            }), 500
        
        # Track start time for activity logging
        start_time = time.time()
        
        # Generate itinerary
        result = gemini_service.generate_itinerary(
            preferences=preferences,
            language=language
        )
        
        # Calculate duration
        duration_ms = (time.time() - start_time) * 1000
        
        # The user is identified only by their token; a user_id in the request
        # body is never trusted.
        authenticated_user_id = get_current_user_id()
        user_id = authenticated_user_id or 'anonymous'
        try:
            log_itinerary_generation(
                user_id=user_id,
                preferences=preferences,
                result=result,
                duration_ms=duration_ms,
                language=language
            )
        except Exception as log_error:
            logger.warning(f"Failed to log activity: {str(log_error)}")
        
        if result.get('success'):
            itinerary_data = result.get('itinerary', {})
            
            # Optionally save to database
            # Saving needs an account so the itinerary has an owner.
            save_to_db = data.get('save') is True and authenticated_user_id is not None
            was_saved = False
            if save_to_db:
                itinerary_model = get_itinerary_model()
                saved = itinerary_model.create_itinerary({
                    'user_id': authenticated_user_id,
                    'duration': preferences['duration'],
                    'budget': preferences['budget'],
                    'preferences': preferences,
                    'itinerary': itinerary_data
                })
                if saved.get('success'):
                    itinerary_data['_id'] = saved['data']['_id']
                    was_saved = True
            
            return jsonify({
                'success': True,
                'itinerary': itinerary_data,
                'language': language,
                'saved': was_saved
            }), 200
        else:
            return jsonify({
                'success': False,
                'message': result.get('message', 'Failed to generate itinerary')
            }), 500
            
    except Exception as e:
        logger.error(f"Error in generate_itinerary: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Internal server error'
        }), 500

@itinerary_bp.route('/suggestions', methods=['GET'])
def get_suggestions():
    """
    Get quick itinerary suggestions
    
    Query params:
    - duration: optional, default 3
    - budget: optional, default 50000
    """
    try:
        suggestions = {
            'quick_trips': [
                {
                    'name': 'Char Dham Yatra',
                    'duration': 7,
                    'budget': 50000,
                    'description': 'Spiritual journey to four sacred shrines'
                },
                {
                    'name': 'Hill Station Tour',
                    'duration': 5,
                    'budget': 30000,
                    'description': 'Visit Mussoorie, Nainital, and Ranikhet'
                },
                {
                    'name': 'Adventure Trek',
                    'duration': 4,
                    'budget': 25000,
                    'description': 'Trekking in Garhwal Himalayas'
                }
            ],
            'interests': [
                'Temples & Spirituality',
                'Trekking & Adventure',
                'Wildlife & Nature',
                'Hill Stations',
                'Yoga & Wellness',
                'Photography',
                'Local Culture'
            ],
            'travel_styles': [
                'Budget',
                'Moderate',
                'Luxury',
                'Backpacker',
                'Family Friendly'
            ]
        }
        
        return jsonify({
            'success': True,
            'suggestions': suggestions
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_suggestions: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Failed to get suggestions'
        }), 500

@itinerary_bp.route('/<itinerary_id>', methods=['GET'])
@require_auth
def get_itinerary(itinerary_id: str, current_user):
    """Get one of the caller's saved itineraries by ID"""
    try:
        itinerary_model = get_itinerary_model()
        result = itinerary_model.get_itinerary(itinerary_id, current_user['user_id'])
        
        if result.get('success'):
            return jsonify(result), 200
        else:
            return jsonify(result), 404
            
    except Exception as e:
        logger.error(f"Error in get_itinerary: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Internal server error'
        }), 500

