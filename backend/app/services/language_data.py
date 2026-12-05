"""Researched data about Uttarakhand's regional languages (Garhwali, Kumaoni).

The data lives in app/data/languages/<code>.json so it can be reviewed and
corrected by native speakers without touching code. Each phrasebook entry
records the source it was taken from.
"""
import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / 'data' / 'languages'

REGIONAL_LANGUAGES = ('garhwali', 'kumaoni')


@lru_cache(maxsize=None)
def get_language_data(code: str) -> Optional[Dict[str, Any]]:
    """Return the data for a regional language, or None if unknown"""
    if code not in REGIONAL_LANGUAGES:
        return None
    with open(DATA_DIR / f'{code}.json', encoding='utf-8') as f:
        return json.load(f)


def list_languages() -> List[Dict[str, Any]]:
    """Short summaries of all regional languages"""
    summaries = []
    for code in REGIONAL_LANGUAGES:
        data = get_language_data(code)
        summaries.append({
            'code': data['code'],
            'name': data['name'],
            'native_name': data['native_name'],
            'iso_639_3': data['iso_639_3'],
            'region': data['region'],
            'speakers': data['speakers'].get('total'),
            'phrase_count': len(data['phrasebook']),
        })
    return summaries


def get_chat_suggestions(code: str) -> Optional[List[str]]:
    """Suggestion chips for the chat UI in a regional language"""
    data = get_language_data(code)
    if not data:
        return None
    return list(data['chat_suggestions']['items'])


def _phrase_examples(data: Dict[str, Any], categories=('greetings', 'questions', 'travel'), limit=12) -> str:
    lines = []
    for entry in data['phrasebook']:
        if entry['category'] in categories:
            lines.append(f"- {entry['text']} = {entry['english']}")
        if len(lines) >= limit:
            break
    return '\n'.join(lines)


def _mapping(values: Dict[str, str]) -> str:
    return ', '.join(f'{meaning}: {word}' for meaning, word in values.items())


@lru_cache(maxsize=None)
def build_language_guide(code: str) -> str:
    """Language guidance for AI prompts, built from the researched grammar notes.

    Gives the model concrete pronouns, question words, verb forms and attested
    phrases so it writes recognisable Garhwali/Kumaoni rather than generic
    Hindi with a few changed words.
    """
    data = get_language_data(code)
    if not data:
        return ''
    grammar = data['grammar']
    parts = [
        f"Language: {data['name']} ({data['native_name']}), a Central Pahari language of the "
        f"{data['region']}, written in Devanagari.",
        f"Pronouns - {_mapping(grammar['pronouns'])}.",
        f"Question words - {_mapping(grammar['question_words'])}.",
    ]
    if 'copula' in grammar:
        parts.append(f"Verb 'to be' - {_mapping(grammar['copula'])}.")
    if 'copula_examples' in grammar:
        parts.append("'To be' in use - " + '; '.join(grammar['copula_examples']) + '.')
    if 'postpositions' in grammar:
        parts.append(f"Postpositions - {_mapping(grammar['postpositions'])}.")
    if 'verb_example' in grammar:
        parts.append(f"Verb example - {grammar['verb_example']}.")
    parts.extend(grammar.get('notes', []))
    parts.append('Attested phrases:\n' + _phrase_examples(data))
    return '\n'.join(parts)


def response_language_instruction(language: str) -> str:
    """One instruction telling the model which language to answer in"""
    if language in REGIONAL_LANGUAGES:
        data = get_language_data(language)
        return (
            f"Respond in {data['name']} ({data['native_name']}) using Devanagari script. "
            f"Use {data['name']} words and grammar where you know them (for example "
            f"question words {', '.join(list(data['grammar']['question_words'].values())[:4])}); "
            f"where you are unsure, use simple Hindi that a {data['name']} speaker understands. "
            f"Keep place names and JSON keys unchanged."
        )
    if language == 'hindi':
        return 'Respond in Hindi using Devanagari script. Keep JSON keys in English.'
    return ''
