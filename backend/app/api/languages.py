"""Regional language (Garhwali / Kumaoni) information and phrasebook API"""
from flask import Blueprint, jsonify, request
from app.services.language_data import get_language_data, list_languages

languages_bp = Blueprint('languages', __name__)


@languages_bp.route('', methods=['GET'])
def get_languages():
    """List the regional languages with short summaries"""
    return jsonify({'success': True, 'languages': list_languages()}), 200


@languages_bp.route('/<code>', methods=['GET'])
def get_language(code: str):
    """
    Full information for one language: facts, dialects, grammar notes,
    phrasebook and sources.

    Query params:
    - category: optional, only return phrasebook entries in this category
    """
    data = get_language_data(code.lower())
    if not data:
        return jsonify({'success': False, 'message': 'Unknown language'}), 404

    category = request.args.get('category', '').strip().lower()
    phrasebook = data['phrasebook']
    if category:
        phrasebook = [p for p in phrasebook if p['category'] == category]

    categories = []
    for entry in data['phrasebook']:
        if entry['category'] not in categories:
            categories.append(entry['category'])

    return jsonify({
        'success': True,
        'language': {**data, 'phrasebook': phrasebook, 'categories': categories}
    }), 200
