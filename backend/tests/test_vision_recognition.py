"""Regression cases for photos without enough evidence to identify a landmark."""
import base64
import io
import json
from types import SimpleNamespace
from threading import Barrier
from unittest.mock import Mock

import pytest
from flask import Flask
from google.genai import errors
from PIL import Image

from app.api import vision
from app.services.gemini_service import GeminiService
from app.config.settings import Config


def chunk(text):
    return SimpleNamespace(text=text or None)


def api_error(code):
    return errors.APIError(code, {'error': {'code': code, 'message': 'boom', 'status': 'X'}})


def is_detail_prompt(contents):
    return 'For an identified place' in contents[0]


@pytest.fixture
def service(monkeypatch):
    monkeypatch.setattr(Config, 'GEMINI_API_KEY', 'unit-test')
    instance = GeminiService()
    instance.client = SimpleNamespace(models=Mock())
    instance.vision_models = ['main-vision', 'backup-vision']
    return instance


def calls(service):
    return service.client.models.generate_content_stream.call_args_list


def photo_bytes():
    image = io.BytesIO()
    Image.new('RGB', (4, 4)).save(image, format='PNG')
    return image.getvalue()


def landmark(name='Kedarnath Temple'):
    return {'identified': True, 'landmark_name': name, 'name': name,
            'identification_confidence': 'high', 'evidence_type': 'readable_place_sign',
            'visual_evidence': name, 'description': 'Temple entrance.'}


def api_client(monkeypatch, service):
    monkeypatch.setattr(vision, 'get_gemini_service', lambda: service)
    monkeypatch.setattr(vision, 'log_vision_analysis', lambda **kwargs: None)
    monkeypatch.setattr(vision, 'get_current_user_id', lambda: None)
    app = Flask(__name__)
    app.register_blueprint(vision.vision_bp)
    return app.test_client()


@pytest.mark.parametrize('enhanced,replies,expected', [
    (True, [{'identified': False}], 'unidentified'),
    (False, [{'identified': False, 'name': 'Mana Bridge'}], 'unidentified'),
    (True, [dict(landmark('Mana Bridge'), evidence_type='generic_bridge')], 'unidentified'),
    (False, [dict(landmark(), identification_confidence='low')], 'unidentified'),
    (True, [landmark(), landmark('Badrinath Temple')], 'unidentified'),
    (True, [landmark(), landmark()], 'identified'),
    (False, [landmark()], 'identified'),
    (False, ['```json\n' + json.dumps(landmark()) + '\n```'], 'identified'),
    (True, [landmark(), '```json {"name":"Mana Bridge"'], 'error'),
])
@pytest.mark.parametrize('upload', ['multipart', 'base64'])
def test_recognition_api(monkeypatch, service, enhanced, replies, expected, upload):
    def reply(model, contents, config):
        item = replies[-1] if not is_detail_prompt(contents) else replies[0]
        text = item if isinstance(item, str) else json.dumps(item)
        return [chunk(text), chunk('')]

    service.client.models.generate_content_stream.side_effect = reply
    client = api_client(monkeypatch, service)
    image = photo_bytes()
    if upload == 'base64':
        encoded = base64.b64encode(image).decode()
        response = client.post('/analyze-base64', json={
            'image': 'data:image/png;base64,' + encoded, 'enhanced': enhanced})
    else:
        response = client.post('/analyze', data={
            'file': (io.BytesIO(image), 'test.png'), 'enhanced': str(enhanced).lower()})

    body = response.get_json()
    if enhanced and replies == [{'identified': False}]:
        assert len(calls(service)) == 1
    if expected == 'error':
        assert response.status_code == 500 and not body['success']
        assert 'Mana Bridge' not in str(body)
    elif expected == 'identified':
        assert response.status_code == 200 and body['identified']
        assert body['data']['name'] == 'Kedarnath Temple'
    else:
        assert response.status_code == 200 and body['success'] and not body['identified']
        assert body['data'] == {}
        assert 'Mana Bridge' not in str(body)


def test_independent_checks_overlap_and_verified_repeat_uses_cache(service, monkeypatch):
    import app.services.gemini_service as module
    now = [100.0]
    monkeypatch.setattr(module, 'monotonic', lambda: now[0])
    both_started = Barrier(2, timeout=3)

    def stream_details():
        yield chunk('{"identi')
        yield chunk('fied":true,')
        both_started.wait()   # the check must already be running
        yield chunk(json.dumps(landmark()).split(',', 1)[1])

    def stream_check():
        both_started.wait()
        yield chunk(json.dumps(landmark()))

    def reply(model, contents, config):
        assert contents[1].inline_data.mime_type == 'image/jpeg'
        return stream_details() if is_detail_prompt(contents) else stream_check()

    service.client.models.generate_content_stream.side_effect = reply
    photo = photo_bytes()
    assert service.analyze_image(photo)['identified']
    assert service.analyze_image(photo)['identified']
    assert len(calls(service)) == 2
    assert service.analyze_image(photo, 'hindi')['identified']
    now[0] += 601
    assert service.analyze_image(photo)['identified']
    assert len(calls(service)) == 6

    service.client.models.generate_content_stream.side_effect = None
    service.client.models.generate_content_stream.return_value = [chunk('{"identified":false}')]
    assert not service.analyze_image(photo, use_enhanced_recognition=False)['identified']
    assert not service.analyze_image(photo, use_enhanced_recognition=False)['identified']
    assert len(calls(service)) == 8


def test_checks_run_without_thinking(service):
    service.client.models.generate_content_stream.return_value = [chunk('{"identified":false}')]
    service.analyze_image(photo_bytes())
    config = calls(service)[0].kwargs['config']
    assert config.thinking_config.thinking_budget == 0
    assert config.response_mime_type == 'application/json'


def test_busy_model_falls_back_to_next(service):
    def reply(model, contents, config):
        if model == 'main-vision':
            raise api_error(503)
        return [chunk(json.dumps(landmark()))]

    service.client.models.generate_content_stream.side_effect = reply
    assert service.analyze_image(photo_bytes())['identified']
    assert [c.kwargs['model'] for c in calls(service)] == ['main-vision', 'backup-vision'] * 2


def test_model_rejecting_thinking_budget_is_retried_with_default(service):
    replies = iter([api_error(400), [chunk('{"identified":false}')]])

    def reply(model, contents, config):
        item = next(replies)
        if isinstance(item, Exception):
            raise item
        return item

    service.client.models.generate_content_stream.side_effect = reply
    assert not service.analyze_image(photo_bytes())['identified']
    first, second = calls(service)
    assert first.kwargs['model'] == second.kwargs['model'] == 'main-vision'
    assert second.kwargs['config'].thinking_config is None


def test_quota_exhausted_on_every_model_returns_429(monkeypatch, service):
    service.client.models.generate_content_stream.side_effect = api_error(429)
    response = api_client(monkeypatch, service).post(
        '/analyze', data={'file': (io.BytesIO(photo_bytes()), 'test.png')})
    assert response.status_code == 429
    assert 'quota' in response.get_json()['message']
    assert len(calls(service)) == 2   # each model tried once


def test_model_out_of_quota_is_skipped_for_a_while(monkeypatch, service):
    import app.services.gemini_service as module
    now = [100.0]
    monkeypatch.setattr(module, 'monotonic', lambda: now[0])
    exhausted = {'main-vision'}

    def reply(model, contents, config):
        if model in exhausted:
            raise api_error(429)
        return [chunk('{"identified":false}')]

    service.client.models.generate_content_stream.side_effect = reply
    tried = lambda: [c.kwargs['model'] for c in calls(service)]

    service.analyze_image(photo_bytes())
    assert tried() == ['main-vision', 'backup-vision']
    service.analyze_image(photo_bytes())               # main model skipped, no extra wait
    assert tried()[2:] == ['backup-vision']

    exhausted.add('backup-vision')
    now[0] += module.QUOTA_COOLDOWN_SECONDS + 1        # main model is tried again
    assert service.analyze_image(photo_bytes())['status'] == 429
    assert tried()[3:] == ['main-vision', 'backup-vision']
    assert service.analyze_image(photo_bytes())['status'] == 429   # both blocked: answered at once
    assert len(calls(service)) == 5


def test_partial_reply_is_not_replayed_on_another_model(service):
    def broken_stream():
        yield chunk('{"identified":true,')
        raise api_error(503)

    service.client.models.generate_content_stream.side_effect = lambda **kwargs: broken_stream()
    result = service.analyze_image(photo_bytes(), use_enhanced_recognition=False)
    assert not result['success']
    assert len(calls(service)) == 1
