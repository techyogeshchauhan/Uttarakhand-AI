"""Emergency API endpoints"""
import re
from flask import Blueprint, request, jsonify
from app.services.gemini_service import get_gemini_service
from app.services.weather_service import get_weather_service
from app.utils.validators import get_language, sanitize_input
from app.utils.request_helpers import json_body, get_str
from app.config.database import get_database
from datetime import date
from app.utils.logger import logger
from app.utils.activity_helper import get_activity_logger
from app.utils.auth import get_current_user_id

emergency_bp = Blueprint('emergency', __name__)

# Emergency contacts data
EMERGENCY_CONTACTS = {
    'police': {
        'name': 'Police',
        'number': '100',
        'description': 'Emergency police assistance'
    },
    'ambulance': {
        'name': 'Ambulance',
        'number': '108',
        'description': 'Medical emergency'
    },
    'fire': {
        'name': 'Fire Department',
        'number': '101',
        'description': 'Fire emergency'
    },
    'disaster': {
        'name': 'Disaster Management',
        'number': '1070',
        'description': 'Natural disaster assistance'
    },
    'women_helpline': {
        'name': 'Women Helpline',
        'number': '1091',
        'description': 'Women safety and support'
    },
    'child_helpline': {
        'name': 'Child Helpline',
        'number': '1098',
        'description': 'Child protection services'
    },
    'tourist_helpline': {
        'name': 'Tourist Helpline',
        'number': '1363',
        'description': 'Tourism assistance and information'
    },
    'dehradun_police': {
        'name': 'Dehradun Police Control',
        'number': '0135-2656666',
        'description': 'Dehradun district police'
    },
    'nainital_police': {
        'name': 'Nainital Police Control',
        'number': '05942-231100',
        'description': 'Nainital district police'
    },
    'haridwar_police': {
        'name': 'Haridwar Police Control',
        'number': '01334-223344',
        'description': 'Haridwar district police'
    }
}

def _load_active_alerts(location: str = ''):
    """Return travel alerts from the `alerts` collection that have not expired.

    Alerts used to be a hardcoded list (with dates that had long passed) shown
    as live safety warnings. They now come from the database, so they can be
    maintained without a deploy, and expired ones are never returned. Each
    document looks like:
        {id, type, severity (low|moderate|high), title, message,
         location, valid_until: 'YYYY-MM-DD'}
    """
    try:
        today = date.today().isoformat()
        query = {'valid_until': {'$gte': today}}
        if location:
            query['location'] = {'$regex': re.escape(location), '$options': 'i'}
        docs = get_database().alerts.find(query).sort('valid_until', 1).limit(50)
        alerts = []
        for doc in docs:
            doc.pop('_id', None)
            alerts.append(doc)
        return alerts
    except Exception as e:
        logger.error(f"Could not load alerts: {e}")
        return []


@emergency_bp.route('/contacts', methods=['GET'])
def get_contacts():
    """
    Get emergency contact numbers
    
    Query params:
    - category: optional filter (police, ambulance, fire, etc.)
    """
    try:
        category = request.args.get('category', '').lower()
        
        if category:
            # Filter by category
            filtered = {k: v for k, v in EMERGENCY_CONTACTS.items() if category in k.lower()}
            contacts = list(filtered.values())
        else:
            contacts = list(EMERGENCY_CONTACTS.values())
        
        # Log activity
        user_id = get_current_user_id() or 'anonymous'
        try:
            activity_logger = get_activity_logger()
            activity_logger.log(
                user_id=user_id,
                service_type='emergency',
                action='contacts_lookup',
                details={
                    'description': f'Viewed emergency contacts',
                    'category': category or 'all'
                },
                request_data={'category': category},
                response_data={'success': True, 'count': len(contacts)}
            )
        except Exception as log_error:
            logger.warning(f"Failed to log activity: {str(log_error)}")
        
        return jsonify({
            'success': True,
            'contacts': contacts,
            'count': len(contacts)
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_contacts: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Failed to get contacts'
        }), 500

@emergency_bp.route('/advice', methods=['POST'])
def get_advice():
    """
    Get emergency advice using AI
    
    Request body:
    {
        "situation": "string",
        "location": "string (optional)",
        "language": "english|hindi|garhwali|kumaoni"
    }
    """
    try:
        data = json_body()
        
        if not data:
            return jsonify({
                'success': False,
                'message': 'Request body is required'
            }), 400
        
        situation = sanitize_input(get_str(data, 'situation'), max_length=2000)
        if not situation:
            return jsonify({
                'success': False,
                'message': 'Situation description is required'
            }), 400
        
        location = sanitize_input(get_str(data, 'location'), max_length=200)
        language = get_language(data.get('language'))
        
        # Get Gemini service
        try:
            gemini_service = get_gemini_service()
        except ValueError as e:
            return jsonify({
                'success': False,
                'message': 'AI service is not configured. Please check GEMINI_API_KEY.'
            }), 500
        
        # Get advice
        result = gemini_service.get_emergency_advice(
            situation=situation,
            location=location,
            language=language
        )
        
        # Log activity
        user_id = get_current_user_id() or 'anonymous'
        try:
            activity_logger = get_activity_logger()
            activity_logger.log(
                user_id=user_id,
                service_type='emergency',
                action='advice_request',
                details={
                    'description': 'Requested emergency advice',
                    'situation_preview': situation[:100]
                },
                request_data={
                    'situation_length': len(situation),
                    'location': location,
                    'language': language
                },
                response_data={
                    'success': result.get('success', False),
                    'advice_length': len(result.get('advice', ''))
                },
                metadata={'language': language}
            )
        except Exception as log_error:
            logger.warning(f"Failed to log activity: {str(log_error)}")
        
        if result.get('success'):
            return jsonify({
                'success': True,
                'advice': result.get('advice', ''),
                'language': language
            }), 200
        else:
            return jsonify({
                'success': False,
                'message': result.get('message', 'Failed to get advice')
            }), 500
            
    except Exception as e:
        logger.error(f"Error in get_advice: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Internal server error'
        }), 500

@emergency_bp.route('/weather', methods=['GET'])
def get_weather():
    """
    Get weather information for a location
    
    Query params:
    - location: required, city name in Uttarakhand
    """
    try:
        location = request.args.get('location', '').strip()
        
        if not location:
            return jsonify({
                'success': False,
                'message': 'Location is required'
            }), 400
        
        # Get weather service
        weather_service = get_weather_service()
        
        # Get weather data
        result = weather_service.get_weather(location)
        
        # Log activity
        user_id = get_current_user_id() or 'anonymous'
        try:
            activity_logger = get_activity_logger()
            activity_logger.log(
                user_id=user_id,
                service_type='weather',
                action='query',
                details={
                    'description': f'Checked weather for {location}',
                    'location': location
                },
                request_data={'location': location},
                response_data={
                    'success': result.get('success', False),
                    'temperature': result.get('data', {}).get('temperature') if result.get('success') else None
                }
            )
        except Exception as log_error:
            logger.warning(f"Failed to log activity: {str(log_error)}")
        
        return jsonify(result), 200 if result.get('success') else 500
        
    except Exception as e:
        logger.error(f"Error in get_weather: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Internal server error'
        }), 500

@emergency_bp.route('/alerts', methods=['GET'])
def get_alerts():
    """
    Get active travel alerts and warnings
    
    Query params:
    - location: optional, filter by location
    """
    try:
        location = request.args.get('location', '').strip()
        
        alerts = _load_active_alerts(location)
        
        # Log activity
        user_id = get_current_user_id() or 'anonymous'
        try:
            activity_logger = get_activity_logger()
            activity_logger.log(
                user_id=user_id,
                service_type='emergency',
                action='alerts_check',
                details={
                    'description': 'Checked travel alerts',
                    'location': location or 'all'
                },
                request_data={'location': location},
                response_data={'success': True, 'alerts_count': len(alerts)}
            )
        except Exception as log_error:
            logger.warning(f"Failed to log activity: {str(log_error)}")
        
        return jsonify({
            'success': True,
            'alerts': alerts,
            'count': len(alerts)
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_alerts: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Failed to get alerts'
        }), 500

