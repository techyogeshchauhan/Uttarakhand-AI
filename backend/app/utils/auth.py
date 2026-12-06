"""
Authentication Utilities
JWT token generation and validation
"""
import calendar

import jwt
from datetime import datetime, timedelta
from functools import wraps
from flask import request, jsonify
from app.config.settings import secret_from_env

# JWT Configuration
JWT_SECRET = secret_from_env('JWT_SECRET')
JWT_ALGORITHM = 'HS256'
JWT_EXPIRATION_HOURS = 24  # 1 day


def generate_token(user_id: str, email: str) -> str:
    """
    Generate JWT token for user
    Token expires in 24 hours
    
    Args:
        user_id: User ID
        email: User email
    
    Returns:
        JWT token string
    """
    payload = {
        'user_id': str(user_id),
        'email': email,
        'exp': datetime.utcnow() + timedelta(hours=JWT_EXPIRATION_HOURS),
        'iat': datetime.utcnow()
    }
    
    token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return token


def decode_token(token: str) -> dict:
    """
    Decode and validate JWT token
    Checks signature and expiration
    
    Args:
        token: JWT token string
    
    Returns:
        Decoded payload dict
    
    Raises:
        jwt.ExpiredSignatureError: Token has expired
        jwt.InvalidTokenError: Token is invalid
    """
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise ValueError("Token has expired. Please login again.")
    except jwt.InvalidTokenError:
        raise ValueError("Invalid token")
    _reject_if_password_changed(payload)
    return payload


def _reject_if_password_changed(payload: dict) -> None:
    """Tokens issued before the user's last password reset no longer work"""
    from bson import ObjectId
    from bson.errors import InvalidId
    from app.config.database import get_database

    try:
        user_id = ObjectId(payload.get('user_id'))
    except (InvalidId, TypeError):
        raise ValueError("Invalid token")
    user = get_database().users.find_one({'_id': user_id}, {'password_changed_at': 1})
    changed_at = user.get('password_changed_at') if user else None
    if changed_at and int(payload.get('iat', 0)) < calendar.timegm(changed_at.utctimetuple()):
        raise ValueError("Your password was changed. Please login again.")


def get_token_from_header() -> str:
    """
    Extract JWT token from Authorization header
    
    Returns:
        Token string
    
    Raises:
        ValueError: If token is missing or invalid format
    """
    auth_header = request.headers.get('Authorization')
    
    if not auth_header:
        raise ValueError("Authorization header is missing")
    
    parts = auth_header.split()
    
    if len(parts) != 2 or parts[0].lower() != 'bearer':
        raise ValueError("Invalid authorization header format. Use: Bearer <token>")
    
    return parts[1]


def require_auth(f):
    """
    Decorator to require authentication for routes
    Adds 'current_user' to kwargs with user_id and email
    """
    @wraps(f)
    def decorated_function(*args, **kwargs):
        try:
            # Get token from header
            token = get_token_from_header()
            
            # Decode token
            payload = decode_token(token)
            
            # Add user info to kwargs
            kwargs['current_user'] = {
                'user_id': payload['user_id'],
                'email': payload['email']
            }
            
            return f(*args, **kwargs)
            
        except ValueError as e:
            return jsonify({
                'success': False,
                'error': str(e)
            }), 401
        except Exception:
            return jsonify({
                'success': False,
                'error': 'Authentication failed'
            }), 401
    
    return decorated_function


def optional_auth(f):
    """
    Decorator for optional authentication
    Adds 'current_user' to kwargs if authenticated, None otherwise
    """
    @wraps(f)
    def decorated_function(*args, **kwargs):
        try:
            # Try to get token
            token = get_token_from_header()
            payload = decode_token(token)
            
            kwargs['current_user'] = {
                'user_id': payload['user_id'],
                'email': payload['email']
            }
        except Exception:
            # No authentication, continue without user
            kwargs['current_user'] = None
        
        return f(*args, **kwargs)
    
    return decorated_function


def get_current_user_id() -> str:
    """
    Get current user ID from the request's bearer token
    
    Returns:
        User ID string, or None if the request is not authenticated
    """
    try:
        token = get_token_from_header()
        payload = decode_token(token)
        return payload.get('user_id')
    except Exception:
        return None
