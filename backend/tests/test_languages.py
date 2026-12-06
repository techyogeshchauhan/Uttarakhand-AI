"""Tests for the Garhwali / Kumaoni language data, API and prompt wiring"""
import os
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.services.language_data import (  # noqa: E402
    REGIONAL_LANGUAGES,
    build_language_guide,
    get_chat_suggestions,
    get_language_data,
    list_languages,
    response_language_instruction,
)

DEVANAGARI = range(0x0900, 0x0980)
PHRASE_CATEGORIES = {'greetings', 'questions', 'travel', 'food', 'help', 'words', 'numbers'}


def has_devanagari(text):
    return any(ord(ch) in DEVANAGARI for ch in text)


@pytest.fixture(scope='module')
def client():
    from app import create_app
    app = create_app()
    app.config['TESTING'] = True
    return app.test_client()


# ---------------------------------------------------------------- data files

@pytest.mark.parametrize('code', REGIONAL_LANGUAGES)
def test_language_file_has_required_sections(code):
    data = get_language_data(code)
    assert data['code'] == code
    for key in ('name', 'native_name', 'iso_639_3', 'region', 'speakers', 'districts',
                'dialects', 'grammar', 'phrasebook', 'chat_suggestions', 'sources'):
        assert key in data, f'{code}: missing {key}'
    assert data['iso_639_3'] == {'garhwali': 'gbm', 'kumaoni': 'kfy'}[code]
    assert has_devanagari(data['native_name'])
    assert data['sources'], 'every language file must cite sources'


@pytest.mark.parametrize('code', REGIONAL_LANGUAGES)
def test_phrasebook_entries_are_complete_and_sourced(code):
    data = get_language_data(code)
    source_ids = set(data['sources'])
    assert len(data['phrasebook']) >= 30
    for entry in data['phrasebook']:
        assert entry['category'] in PHRASE_CATEGORIES, entry
        assert entry['english'].strip(), entry
        assert has_devanagari(entry['text']), entry
        assert entry['roman'].strip(), entry
        assert entry['source'] in source_ids, f"unknown source {entry['source']!r}"


@pytest.mark.parametrize('code', REGIONAL_LANGUAGES)
def test_chat_suggestions_are_devanagari_and_flagged_for_review(code):
    suggestions = get_language_data(code)['chat_suggestions']
    assert 'review' in suggestions['review_status']
    assert len(suggestions['items']) >= 4
    assert all(has_devanagari(item) for item in suggestions['items'])


def test_unknown_language_returns_none():
    assert get_language_data('klingon') is None
    assert get_chat_suggestions('klingon') is None
    assert build_language_guide('english') == ''


def test_list_languages_summaries():
    summaries = list_languages()
    assert [s['code'] for s in summaries] == list(REGIONAL_LANGUAGES)
    for s in summaries:
        assert s['speakers'] > 1_000_000
        assert s['phrase_count'] == len(get_language_data(s['code'])['phrasebook'])


# ---------------------------------------------------------------- prompt guidance

def test_language_guides_use_each_languages_own_words():
    garhwali = build_language_guide('garhwali')
    kumaoni = build_language_guide('kumaoni')
    # Garhwali "where" is कख, Kumaoni "where" is काँ - the old prompts mixed these up
    assert 'कख' in garhwali and 'कख' not in kumaoni
    assert 'काँ' in kumaoni
    assert 'Attested phrases' in garhwali and 'Attested phrases' in kumaoni


def test_response_language_instruction():
    assert 'Garhwali' in response_language_instruction('garhwali')
    assert 'Kumaoni' in response_language_instruction('kumaoni')
    assert 'Hindi' in response_language_instruction('hindi')
    assert response_language_instruction('english') == ''


def test_assistant_instruction_includes_both_regional_guides():
    from app.services.assistant_service import build_system_instruction
    prompt = build_system_instruction('kumaoni')
    for code in REGIONAL_LANGUAGES:
        assert build_language_guide(code) in prompt
    assert "preferred language: kumaoni" in prompt


def test_vision_prompt_uses_regional_language_instruction():
    from app.services.gemini_service import GeminiService
    service = GeminiService.__new__(GeminiService)  # skip API key / model setup
    assert 'Respond in Garhwali' in service._get_vision_prompt('garhwali')


def test_translation_prompt_includes_language_notes():
    from app.services.translation_service import TranslationService
    service = TranslationService.__new__(TranslationService)
    captured = {}

    class FakeModel:
        def generate_content(self, prompt):
            captured['prompt'] = prompt

            class Response:
                text = 'नमस्कार'
            return Response()

    service.gemini_service = type('FakeGemini', (), {'chat_model': FakeModel()})()
    service.supported_languages = {'english': 'English', 'garhwali': 'Garhwali'}
    result = service.translate('Hello', 'english', 'Garhwali')
    assert result['success'] is True
    assert 'Notes on the target language' in captured.get('prompt', '')


# ---------------------------------------------------------------- API

def test_languages_endpoint(client):
    res = client.get('/api/languages')
    assert res.status_code == 200
    body = res.get_json()
    assert body['success'] is True
    assert {l['code'] for l in body['languages']} == set(REGIONAL_LANGUAGES)


def test_language_detail_endpoint_with_category_filter(client):
    res = client.get('/api/languages/garhwali?category=greetings')
    assert res.status_code == 200
    lang = res.get_json()['language']
    assert lang['phrasebook'], 'expected greetings'
    assert all(p['category'] == 'greetings' for p in lang['phrasebook'])
    assert 'greetings' in lang['categories'] and len(lang['categories']) > 1


def test_language_detail_is_case_insensitive(client):
    assert client.get('/api/languages/Kumaoni').status_code == 200


def test_unknown_language_endpoint_404(client):
    res = client.get('/api/languages/klingon')
    assert res.status_code == 404
    assert res.get_json()['success'] is False


def test_chat_suggestions_come_from_language_files(client):
    res = client.get('/api/chat/suggestions?language=kumaoni')
    assert res.status_code == 200
    assert res.get_json()['suggestions'] == get_chat_suggestions('kumaoni')
