"""Chat API endpoints"""
import json

from flask import Blueprint, request, jsonify, make_response
from app.services.assistant_service import (
    MAX_SPEECH_CHARS, AssistantError, get_assistant_service
)
from app.services.translation_service import get_translation_service
from app.utils.validators import get_language, sanitize_input
from app.utils.request_helpers import json_body, get_str
from app.services.language_data import REGIONAL_LANGUAGES, get_chat_suggestions
from app.utils.logger import logger
from app.utils.activity_helper import log_chat_interaction
from app.utils.auth import get_current_user_id
import time

chat_bp = Blueprint('chat_ai', __name__)

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # about 5 minutes of 16 kHz WAV
ALLOWED_AUDIO_TYPES = {
    'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/webm', 'audio/ogg',
    'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac', 'audio/flac',
}

def _history_from(value) -> list:
    """conversation_history arrives as a list (JSON body) or a JSON string (form data)"""
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return []
    return value if isinstance(value, list) else []


def _assistant_or_error():
    try:
        return get_assistant_service(), None
    except ValueError:
        return None, (jsonify({
            'success': False,
            'message': 'AI service is not configured. Please check GEMINI_API_KEY.'
        }), 500)


def _assistant_failure(error: AssistantError, busy_message: str = ''):
    """503 when the model is temporarily busy; 429 when the daily API quota is used up"""
    if error.quota_exhausted:
        return jsonify({
            'success': False,
            'code': 'quota_exhausted',
            'message': "The AI guide has reached today's usage limit for this API key. "
                       "Please try again later."
        }), 429
    return jsonify({
        'success': False,
        'message': busy_message or 'The AI guide is busy right now. Please try again in a moment.'
    }), 503


def _log_chat(query: str, response: str, language: str, started: float, success: bool):
    try:
        log_chat_interaction(
            user_id=get_current_user_id() or 'anonymous',
            query=query,
            response=response,
            language=language,
            duration_ms=(time.time() - started) * 1000,
            success=success
        )
    except Exception as log_error:
        logger.warning(f"Failed to log activity: {str(log_error)}")


@chat_bp.route('/message', methods=['POST'])
def send_message():
    """
    Send a typed chat message to the AI guide.

    The guide replies in the language the message is written in (English,
    Hindi, Garhwali or Kumaoni); "language" is only the fallback for messages
    with no clear language. The response's "language" is the reply language.

    Request body:
    {
        "message": "string",
        "language": "english|hindi|garhwali|kumaoni",
        "mode": "text|voice",            (optional; voice = short, speakable answer)
        "conversation_history": [{"role": "user|assistant", "content": "string"}]
    }
    """
    data = json_body()
    if not data:
        return jsonify({'success': False, 'message': 'Request body is required'}), 400

    message = sanitize_input(get_str(data, 'message'), max_length=1000)
    if not message:
        return jsonify({'success': False, 'message': 'Message is required'}), 400

    preferred_language = get_language(data.get('language'))
    mode = 'voice' if data.get('mode') == 'voice' else 'text'
    history = _history_from(data.get('conversation_history'))

    assistant, error = _assistant_or_error()
    if error:
        return error

    started = time.time()
    try:
        result = assistant.chat(message, preferred_language, history, mode)
    except AssistantError as e:
        logger.error(f"Error in send_message: {e}")
        _log_chat(message, '', preferred_language, started, False)
        return _assistant_failure(e)

    _log_chat(message, result['reply'], result['language'], started, True)
    return jsonify({
        'success': True,
        'response': result['reply'],
        'language': result['language']
    }), 200


@chat_bp.route('/voice', methods=['POST'])
def voice_message():
    """
    Ask the AI guide by voice.

    The recording is transcribed and answered in one model call, in the
    language that was spoken (English, Hindi, Garhwali or Kumaoni).

    multipart/form-data:
    - audio: the recording (WAV preferred; webm/ogg/mp3 also accepted)
    - language: preferred language, used when the speech has no clear language
    - conversation_history: JSON string, same shape as for /message
    """
    audio_file = request.files.get('audio')
    if audio_file is None:
        return jsonify({'success': False, 'message': 'Audio is required'}), 400

    mime_type = (audio_file.mimetype or '').split(';')[0].strip().lower()
    if mime_type not in ALLOWED_AUDIO_TYPES:
        return jsonify({'success': False, 'message': f'Unsupported audio type: {mime_type or "unknown"}'}), 400

    audio = audio_file.read(MAX_AUDIO_BYTES + 1)
    if not audio:
        return jsonify({'success': False, 'message': 'The recording is empty'}), 400
    if len(audio) > MAX_AUDIO_BYTES:
        return jsonify({'success': False, 'message': 'The recording is too long'}), 413

    preferred_language = get_language(request.form.get('language'))
    history = _history_from(request.form.get('conversation_history'))

    assistant, error = _assistant_or_error()
    if error:
        return error

    started = time.time()
    try:
        result = assistant.voice_chat(audio, mime_type, preferred_language, history)
    except AssistantError as e:
        logger.error(f"Error in voice_message: {e}")
        return _assistant_failure(e)

    if not result['transcript'] or not result['reply']:
        return jsonify({
            'success': False,
            'code': 'no_speech',
            'message': "I couldn't hear that clearly. Please try again."
        }), 422

    _log_chat(result['transcript'], result['reply'], result['language'], started, True)
    return jsonify({
        'success': True,
        'transcript': result['transcript'],
        'response': result['reply'],
        'language': result['language']
    }), 200


@chat_bp.route('/speak', methods=['POST'])
def speak():
    """
    Natural Indian-accent speech for a short piece of text (a sentence or two).

    Request body: {"text": "string", "language": "english|hindi|garhwali|kumaoni"}
    Returns audio/wav.
    """
    data = json_body() or {}
    text = sanitize_input(get_str(data, 'text'), max_length=MAX_SPEECH_CHARS)
    if not text:
        return jsonify({'success': False, 'message': 'Text is required'}), 400

    assistant, error = _assistant_or_error()
    if error:
        return error

    try:
        wav = assistant.synthesize_speech(text, get_language(data.get('language')))
    except AssistantError as e:
        logger.error(f"Error in speak: {e}")
        return _assistant_failure(e, 'Speech is not available right now')

    response = make_response(wav)
    response.headers['Content-Type'] = 'audio/wav'
    response.headers['Cache-Control'] = 'private, max-age=3600'
    return response


@chat_bp.route('/translate', methods=['POST'])
def translate():
    """
    Translate text between supported languages
    
    Request body:
    {
        "text": "string",
        "source_language": "english|hindi|garhwali|kumaoni",
        "target_language": "english|hindi|garhwali|kumaoni"
    }
    """
    try:
        data = json_body()
        
        if not data:
            return jsonify({
                'success': False,
                'message': 'Request body is required'
            }), 400
        
        text = sanitize_input(get_str(data, 'text'), max_length=5000)
        if not text:
            return jsonify({
                'success': False,
                'message': 'Text is required'
            }), 400
        
        source_language = get_language(data.get('source_language'), 'english')
        target_language = get_language(data.get('target_language'), 'hindi')
        
        # Get translation service
        translation_service = get_translation_service()
        
        # Translate
        result = translation_service.translate(
            text=text,
            source_language=source_language,
            target_language=target_language
        )
        
        return jsonify(result), 200 if result.get('success') else 500
        
    except Exception as e:
        logger.error(f"Error in translate: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Translation failed'
        }), 500

@chat_bp.route('/suggestions', methods=['GET'])
def get_suggestions():
    """
    Get quick suggestion chips for chat
    
    Query params:
    - language: optional, default 'english'
    """
    try:
        language = get_language(request.args.get('language'))
        
        suggestions = {
            'english': [
                "Best places to visit in Uttarakhand",
                "Adventure activities",
                "Best time to visit",
                "Local food recommendations",
                "Trekking routes",
                "Temple information",
                "Weather conditions"
            ],
            'hindi': [
                "उत्तराखंड में घूमने की जगहें",
                "रोमांचक गतिविधियाँ",
                "सबसे अच्छा समय",
                "स्थानीय भोजन",
                "ट्रेकिंग रूट",
                "मंदिर जानकारी",
                "मौसम की स्थिति"
            ]
        }
        # Garhwali and Kumaoni suggestions come from the language data files
        for code in REGIONAL_LANGUAGES:
            suggestions[code] = get_chat_suggestions(code)
        
        return jsonify({
            'success': True,
            'suggestions': suggestions.get(language, suggestions['english']),
            'language': language
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_suggestions: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Failed to get suggestions'
        }), 500

