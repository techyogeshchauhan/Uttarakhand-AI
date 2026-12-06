"""
One-time password reset tokens.

Only a SHA-256 hash of each token is stored, so someone who can read the
database cannot use it to reset passwords. Tokens expire (MongoDB deletes
them via a TTL index) and can be used once.
"""
import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Optional

from bson import ObjectId
from pymongo import ReturnDocument

# Limits per account, to stop the reset form being used to flood an inbox
MAX_REQUESTS_PER_HOUR = 3
MIN_SECONDS_BETWEEN_REQUESTS = 60


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


class PasswordReset:
    _indexes_ready = False

    def __init__(self, db):
        self.collection = db.password_resets
        self._ensure_indexes()

    def _ensure_indexes(self):
        if PasswordReset._indexes_ready:
            return
        self.collection.create_index('token_hash', unique=True)
        self.collection.create_index('user_id')
        # Delete documents once expires_at has passed
        self.collection.create_index('expires_at', expireAfterSeconds=0)
        PasswordReset._indexes_ready = True

    def can_request(self, user_id: ObjectId) -> bool:
        """Rate limit: a few requests per hour, and not twice within a minute"""
        now = datetime.utcnow()
        recent = list(self.collection.find(
            {'user_id': user_id, 'created_at': {'$gt': now - timedelta(hours=1)}},
            {'created_at': 1},
        ))
        if len(recent) >= MAX_REQUESTS_PER_HOUR:
            return False
        return all((now - r['created_at']).total_seconds() >= MIN_SECONDS_BETWEEN_REQUESTS for r in recent)

    def create(self, user_id: ObjectId, ttl_minutes: int, requested_ip: str = '') -> str:
        """Issue a new token (older unused ones for this user stop working). Returns the raw token."""
        now = datetime.utcnow()
        # Older links stop working, but the documents stay for rate limiting
        self.collection.update_many(
            {'user_id': user_id, 'used_at': None},
            {'$set': {'used_at': now, 'superseded': True}},
        )
        token = secrets.token_urlsafe(32)
        self.collection.insert_one({
            'user_id': user_id,
            'token_hash': hash_token(token),
            'created_at': now,
            'expires_at': now + timedelta(minutes=ttl_minutes),
            'used_at': None,
            'requested_ip': requested_ip,
        })
        return token

    def _valid_query(self, token: str) -> dict:
        return {'token_hash': hash_token(token), 'used_at': None, 'expires_at': {'$gt': datetime.utcnow()}}

    def find_valid(self, token: str) -> Optional[dict]:
        """The token's record if it can still be used"""
        if not token:
            return None
        return self.collection.find_one(self._valid_query(token))

    def consume(self, token: str) -> Optional[ObjectId]:
        """Mark the token used (atomically, so it works only once) and return its user id"""
        if not token:
            return None
        record = self.collection.find_one_and_update(
            self._valid_query(token),
            {'$set': {'used_at': datetime.utcnow()}},
            return_document=ReturnDocument.AFTER,
        )
        return record['user_id'] if record else None

    def invalidate_user_tokens(self, user_id: ObjectId) -> None:
        self.collection.update_many({'user_id': user_id, 'used_at': None}, {'$set': {'used_at': datetime.utcnow()}})
