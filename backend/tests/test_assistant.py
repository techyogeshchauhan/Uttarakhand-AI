"""Tests for the multilingual assistant (text chat, voice chat, speech) using a fake Gemini client"""
import io
import json
import os
import sys
import wave

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from google.genai import errors  # noqa: E402

from app.services import assistant_service  # noqa: E402
from app.services.assistant_service import (  # noqa: E402
    AssistantError,
    AssistantService,
    _ensure_wav,
    build_system_instruction,
)


class FakeResponse:
    def __init__(self, text=None, audio=None, mime='audio/wav'):
        self.text = text
        if audio is not None:
            blob = type('Blob', (), {'data': audio, 'mime_type': mime})()
            part = type('Part', (), {'inline_data': blob})()
            content = type('Content', (), {'parts': [part]})()
            self.candidates = [type('Candidate', (), {'content': content})()]


class FakeModels:
    """Records calls; each entry in `script` is a response or an exception to raise"""

    def __init__(self, script):
        self.script = list(script)
        self.calls = []

    def generate_content(self, model, contents, config):
        self.calls.append({'model': model, 'contents': contents, 'config': config})
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


def make_service(script, chat_models=('main-model', 'backup-model')):
    service = AssistantService.__new__(AssistantService)
    service.client = type('Client', (), {'models': FakeModels(script)})()
    service.chat_models = list(chat_models)
    service.tts_models = ['tts-model']
    service._speech_cache = assistant_service.OrderedDict()
    service._cache_lock = assistant_service.threading.Lock()
    return service


def api_error(code):
    return errors.APIError(code, {'error': {'code': code, 'message': 'boom', 'status': 'X'}})


def reply(language, text, transcript=None):
    data = {'language': language, 'reply': text}
    if transcript is not None:
        data['transcript'] = transcript
    return FakeResponse(json.dumps(data, ensure_ascii=False))


# ---------------------------------------------------------------- prompt

def test_system_instruction_has_language_mirroring_rules():
    prompt = build_system_instruction('hindi', 'text')
    assert "LATEST message" in prompt
    assert 'कख' in prompt and 'काँ' in prompt          # Garhwali and Kumaoni cues
    assert 'preferred language: hindi' in prompt
    assert '112' in prompt                              # emergency number
    assert 'Markdown' in prompt


def test_voice_mode_asks_for_speakable_answers():
    prompt = build_system_instruction('english', 'voice')
    assert 'SPOKEN' in prompt and 'no Markdown' in prompt


# ---------------------------------------------------------------- chat

def test_chat_returns_reply_and_detected_language():
    service = make_service([reply('garhwali', 'केदारनाथ जाण खातिर...')])
    result = service.chat('केदारनाथ कन जाण?', preferred_language='english')
    assert result == {'reply': 'केदारनाथ जाण खातिर...', 'language': 'garhwali', 'transcript': ''}
    config = service.client.models.calls[0]['config']
    assert config.response_mime_type == 'application/json'
    assert config.thinking_config.thinking_budget == 0


def test_chat_sends_history_as_user_and_model_turns():
    service = make_service([reply('english', 'ok')])
    history = [
        {'role': 'assistant', 'content': 'orphan greeting'},   # dropped: must start with user
        {'role': 'user', 'content': 'Tell me about Auli'},
        {'role': 'assistant', 'content': 'Auli is a ski resort.'},
        {'role': 'user', 'content': '   '},                    # dropped: empty
        'garbage',                                              # dropped: not a dict
    ]
    service.chat('When to go?', history=history)
    contents = service.client.models.calls[0]['contents']
    assert [c.role for c in contents] == ['user', 'model', 'user']
    assert contents[-1].parts[0].text == 'When to go?'


def test_chat_falls_back_to_next_model_when_overloaded():
    service = make_service([api_error(503), reply('hindi', 'नमस्ते')])
    result = service.chat('नमस्ते')
    assert result['reply'] == 'नमस्ते'
    assert [c['model'] for c in service.client.models.calls] == ['main-model', 'backup-model']


def test_chat_retries_without_thinking_config_on_400():
    service = make_service([api_error(400), reply('english', 'hi')])
    service.chat('hi')
    calls = service.client.models.calls
    assert calls[0]['model'] == calls[1]['model'] == 'main-model'
    assert calls[1]['config'].thinking_config is None


def test_chat_raises_when_all_models_fail():
    service = make_service([api_error(503), api_error(429)])
    with pytest.raises(AssistantError):
        service.chat('hi')


def test_chat_uses_preferred_language_when_model_returns_unknown_one():
    service = make_service([reply('klingon', 'text')])
    assert service.chat('hi', preferred_language='kumaoni')['language'] == 'kumaoni'


def test_chat_handles_non_json_output():
    service = make_service([FakeResponse('plain answer')])
    result = service.chat('hi', preferred_language='hindi')
    assert result == {'reply': 'plain answer', 'language': 'hindi', 'transcript': ''}


# ---------------------------------------------------------------- voice

def test_voice_chat_sends_audio_and_returns_transcript():
    service = make_service([reply('kumaoni', 'नैनीताल...', transcript='नैनीताल कसिक जाण?')])
    result = service.voice_chat(b'RIFFfake', 'audio/wav')
    assert result['transcript'] == 'नैनीताल कसिक जाण?'
    assert result['language'] == 'kumaoni'
    last_turn = service.client.models.calls[0]['contents'][-1]
    assert last_turn.parts[0].inline_data.mime_type == 'audio/wav'
    assert 'transcript' in service.client.models.calls[0]['config'].response_schema.required


# ---------------------------------------------------------------- speech

def test_speech_is_cached():
    service = make_service([FakeResponse(audio=b'RIFF....WAVE')])
    first = service.synthesize_speech('Namaste', 'english')
    second = service.synthesize_speech('Namaste', 'english')   # served from cache
    assert first == second == b'RIFF....WAVE'
    assert len(service.client.models.calls) == 1
    call = service.client.models.calls[0]
    # Only the words to say are sent (an instruction would be read aloud too);
    # the Indian accent comes from the language code
    assert call['contents'] == 'Namaste'
    assert call['config'].speech_config.language_code == 'en-IN'


def test_devanagari_speech_uses_hindi_voice_code():
    service = make_service([FakeResponse(audio=b'RIFF')])
    service.synthesize_speech('सेमन्या', 'garhwali')
    call = service.client.models.calls[0]
    assert call['contents'] == 'सेमन्या'
    assert call['config'].speech_config.language_code == 'hi-IN'


def test_speech_retries_without_language_code_on_400():
    service = make_service([api_error(400), FakeResponse(audio=b'RIFF')])
    service.synthesize_speech('Namaste', 'english')
    calls = service.client.models.calls
    assert calls[0]['config'].speech_config.language_code == 'en-IN'
    assert calls[1]['config'].speech_config.language_code is None
    assert calls[1]['config'].speech_config.voice_config is not None


def test_quota_exhausted_flag():
    service = make_service([api_error(429), api_error(429)])
    with pytest.raises(AssistantError) as info:
        service.chat('hi')
    assert info.value.quota_exhausted is True

    service = make_service([api_error(429), api_error(503)])
    with pytest.raises(AssistantError) as info:
        service.chat('hi')
    assert info.value.quota_exhausted is False


def test_raw_pcm_is_wrapped_in_wav_header():
    pcm = b'\x00\x01' * 100
    wav = _ensure_wav(pcm, 'audio/L16;codec=pcm;rate=16000')
    with wave.open(io.BytesIO(wav)) as w:
        assert w.getframerate() == 16000
        assert w.readframes(100) == pcm


# ---------------------------------------------------------------- API

@pytest.fixture()
def client(monkeypatch):
    from app import create_app
    app = create_app()
    app.config['TESTING'] = True
    return app.test_client()


def use_fake_assistant(monkeypatch, script):
    service = make_service(script)
    monkeypatch.setattr('app.api.chat.get_assistant_service', lambda: service)
    monkeypatch.setattr('app.api.chat.log_chat_interaction', lambda **kwargs: None)
    return service


def test_message_endpoint_returns_reply_language(client, monkeypatch):
    use_fake_assistant(monkeypatch, [reply('garhwali', 'जवाब')])
    res = client.post('/api/chat/message', json={'message': 'केदारनाथ कन जाण?', 'language': 'english'})
    assert res.status_code == 200
    assert res.get_json() == {'success': True, 'response': 'जवाब', 'language': 'garhwali'}


def test_message_endpoint_reports_busy_model(client, monkeypatch):
    use_fake_assistant(monkeypatch, [api_error(503), api_error(503)])
    res = client.post('/api/chat/message', json={'message': 'hi'})
    assert res.status_code == 503
    assert res.get_json()['success'] is False


def test_message_endpoint_reports_quota_exhausted(client, monkeypatch):
    use_fake_assistant(monkeypatch, [api_error(429), api_error(429)])
    res = client.post('/api/chat/message', json={'message': 'hi'})
    assert res.status_code == 429
    assert res.get_json()['code'] == 'quota_exhausted'


def test_voice_endpoint(client, monkeypatch):
    use_fake_assistant(monkeypatch, [reply('hindi', 'मई से जून', transcript='केदारनाथ कब जाएं?')])
    res = client.post('/api/chat/voice', data={
        'audio': (io.BytesIO(b'RIFFdata'), 'q.wav', 'audio/wav'),
        'language': 'english',
        'conversation_history': json.dumps([{'role': 'user', 'content': 'hi'}]),
    }, content_type='multipart/form-data')
    assert res.status_code == 200
    body = res.get_json()
    assert body['transcript'] == 'केदारनाथ कब जाएं?' and body['language'] == 'hindi'


def test_voice_endpoint_no_speech(client, monkeypatch):
    use_fake_assistant(monkeypatch, [reply('english', '', transcript='')])
    res = client.post('/api/chat/voice', data={'audio': (io.BytesIO(b'RIFF'), 'q.wav', 'audio/wav')},
                      content_type='multipart/form-data')
    assert res.status_code == 422
    assert res.get_json()['code'] == 'no_speech'


def test_voice_endpoint_rejects_bad_input(client, monkeypatch):
    use_fake_assistant(monkeypatch, [])
    assert client.post('/api/chat/voice', data={}, content_type='multipart/form-data').status_code == 400
    res = client.post('/api/chat/voice', data={'audio': (io.BytesIO(b'x'), 'a.txt', 'text/plain')},
                      content_type='multipart/form-data')
    assert res.status_code == 400


def test_speak_endpoint_returns_wav(client, monkeypatch):
    use_fake_assistant(monkeypatch, [FakeResponse(audio=b'RIFFaudio')])
    res = client.post('/api/chat/speak', json={'text': 'नमस्ते', 'language': 'hindi'})
    assert res.status_code == 200
    assert res.headers['Content-Type'] == 'audio/wav'
    assert res.data == b'RIFFaudio'
    assert client.post('/api/chat/speak', json={'text': ''}).status_code == 400
