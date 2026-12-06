"""Forgot / reset password flow, against a throwaway database on the local MongoDB"""
import os
import re
import sys
from datetime import datetime, timedelta

import jwt
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from pymongo import MongoClient  # noqa: E402
from pymongo.errors import PyMongoError  # noqa: E402

from app.config.settings import Config  # noqa: E402

TEST_DB = 'uttarakhand_tourism_test_password_reset'
EMAIL = 'traveller@example.com'
OLD_PASSWORD = 'oldpass123'
NEW_PASSWORD = 'newpass456'


@pytest.fixture()
def env(monkeypatch):
    client = MongoClient(Config.MONGO_URI, serverSelectionTimeoutMS=1500)
    try:
        client.admin.command('ping')
    except PyMongoError:
        pytest.skip('MongoDB is not running')
    client.drop_database(TEST_DB)
    db = client[TEST_DB]

    from app.models.password_reset import PasswordReset
    from app.models.user import User
    User._indexes_ready = False
    PasswordReset._indexes_ready = False

    monkeypatch.setattr('app.api.auth_routes.get_database', lambda: db)
    monkeypatch.setattr('app.config.database.get_database', lambda: db)  # used by the token check
    sent = []
    monkeypatch.setattr('app.api.auth_routes.send_email_async',
                        lambda to, subject, text, html='': sent.append({'to': to, 'subject': subject, 'text': text}))

    from app import create_app
    app = create_app()
    app.config['TESTING'] = True
    test_client = app.test_client()
    res = test_client.post('/api/auth/signup', json={'email': EMAIL, 'password': OLD_PASSWORD, 'name': 'Asha'})
    assert res.status_code == 201
    yield {'client': test_client, 'db': db, 'sent': sent, 'token': res.get_json()['data']['token']}

    client.drop_database(TEST_DB)
    User._indexes_ready = False
    PasswordReset._indexes_ready = False


def request_reset(env, email=EMAIL):
    return env['client'].post('/api/auth/forgot-password', json={'email': email})


def token_from_email(message):
    match = re.search(r'/reset-password\?token=([\w-]+)', message['text'])
    assert match, message['text']
    return match.group(1)


def test_unknown_email_gets_same_answer_and_no_email(env):
    known = request_reset(env).get_json()
    unknown = request_reset(env, 'nobody@example.com')
    assert unknown.status_code == 200
    assert unknown.get_json() == known
    assert [m['to'] for m in env['sent']] == [EMAIL]


def test_invalid_email_rejected(env):
    assert request_reset(env, 'not-an-email').status_code == 400


def test_reset_email_link_and_hashed_storage(env):
    request_reset(env)
    assert len(env['sent']) == 1
    message = env['sent'][0]
    assert message['subject'].startswith('Reset your')
    token = token_from_email(message)
    assert message['text'].count(f'{Config.FRONTEND_URL}/reset-password?token=') == 1
    stored = env['db'].password_resets.find_one()
    assert token not in str(stored)            # only the hash is stored
    assert stored['expires_at'] > datetime.utcnow()


def test_verify_token(env):
    request_reset(env)
    token = token_from_email(env['sent'][0])
    body = env['client'].get(f'/api/auth/reset-password/verify?token={token}').get_json()
    assert body['valid'] is True and body['email'].endswith('@example.com') and EMAIL not in body['email']
    assert env['client'].get('/api/auth/reset-password/verify?token=bogus').get_json()['valid'] is False


def test_full_reset_flow(env):
    client = env['client']
    request_reset(env)
    token = token_from_email(env['sent'][0])

    assert client.post('/api/auth/reset-password', json={'token': token, 'password': '123'}).status_code == 400

    res = client.post('/api/auth/reset-password', json={'token': token, 'password': NEW_PASSWORD})
    assert res.status_code == 200, res.get_json()
    assert env['sent'][-1]['subject'].endswith('password was changed')

    # The link works only once
    again = client.post('/api/auth/reset-password', json={'token': token, 'password': 'another1'})
    assert again.status_code == 400

    assert client.post('/api/auth/login', json={'email': EMAIL, 'password': OLD_PASSWORD}).status_code == 401
    login = client.post('/api/auth/login', json={'email': EMAIL, 'password': NEW_PASSWORD})
    assert login.status_code == 200

    # A fresh login token works
    fresh = login.get_json()['data']['token']
    assert client.get('/api/auth/verify', headers={'Authorization': f'Bearer {fresh}'}).status_code == 200


def test_reset_signs_out_older_sessions(env):
    client = env['client']
    user = env['db'].users.find_one({'email': EMAIL})
    from app.utils.auth import JWT_ALGORITHM, JWT_SECRET
    old_token = jwt.encode({
        'user_id': str(user['_id']), 'email': EMAIL,
        'iat': datetime.utcnow() - timedelta(minutes=5),
        'exp': datetime.utcnow() + timedelta(hours=1),
    }, JWT_SECRET, algorithm=JWT_ALGORITHM)
    assert client.get('/api/auth/verify', headers={'Authorization': f'Bearer {old_token}'}).status_code == 200

    request_reset(env)
    client.post('/api/auth/reset-password', json={'token': token_from_email(env['sent'][0]), 'password': NEW_PASSWORD})

    res = client.get('/api/auth/verify', headers={'Authorization': f'Bearer {old_token}'})
    assert res.status_code == 401
    assert 'password was changed' in res.get_json()['error']


def test_rate_limit_and_new_link_replaces_old(env):
    request_reset(env)
    request_reset(env)                       # within a minute: no second email
    assert len(env['sent']) == 1
    first = token_from_email(env['sent'][0])

    # Pretend the first request was two minutes ago, then ask again
    env['db'].password_resets.update_many({}, {'$set': {'created_at': datetime.utcnow() - timedelta(minutes=2)}})
    request_reset(env)
    assert len(env['sent']) == 2
    second = token_from_email(env['sent'][1])

    verify = lambda t: env['client'].get(f'/api/auth/reset-password/verify?token={t}').get_json()['valid']
    assert verify(first) is False and verify(second) is True


def test_expired_link_rejected(env):
    request_reset(env)
    token = token_from_email(env['sent'][0])
    env['db'].password_resets.update_many({}, {'$set': {'expires_at': datetime.utcnow() - timedelta(seconds=1)}})
    res = env['client'].post('/api/auth/reset-password', json={'token': token, 'password': NEW_PASSWORD})
    assert res.status_code == 400
    assert 'expired' in res.get_json()['error']


def test_email_templates_escape_and_include_link():
    from app.services.auth_emails import password_reset_email
    subject, text, html = password_reset_email('<b>Asha</b>', 'http://localhost:5173/reset-password?token=abc')
    assert 'token=abc' in text and 'token=abc' in html
    assert '<b>Asha</b>' not in html and '&lt;b&gt;Asha&lt;/b&gt;' in html
    assert 'नमस्ते' in text
