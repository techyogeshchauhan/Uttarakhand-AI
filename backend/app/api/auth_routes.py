"""
Authentication API Routes
Signup, Login, Profile Management
"""
from flask import Blueprint, request, jsonify
from app.config.database import get_database
from app.models.user import User
from app.utils.auth import generate_token, require_auth
from app.utils.request_helpers import json_body, get_str
from app.utils.logger import logger
from app.config.settings import Config
from app.models.password_reset import PasswordReset
from app.services.auth_emails import password_changed_email, password_reset_email
from app.services.email_service import send_email_async
import re

# Try to import email_validator, use regex fallback if not available
try:
    from email_validator import validate_email, EmailNotValidError
    EMAIL_VALIDATOR_AVAILABLE = True
except ImportError:
    EMAIL_VALIDATOR_AVAILABLE = False
    print("Warning: email-validator not installed. Using basic email validation.")

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')


def validate_email_format(email):
    """Basic email validation using regex"""
    if EMAIL_VALIDATOR_AVAILABLE:
        try:
            # Syntax check only: a DNS lookup would reject valid addresses
            # whenever the server is offline or the domain is internal.
            validate_email(email, check_deliverability=False)
            return True
        except EmailNotValidError:
            return False
    else:
        # Basic regex validation
        pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        return re.match(pattern, email) is not None


@auth_bp.route('/signup', methods=['POST'])
def signup():
    """
    User signup endpoint
    
    Request Body:
        {
            "email": "user@example.com",
            "password": "password123",
            "name": "User Name",
            "language": "english"  # optional
        }
    """
    try:
        data = json_body()
        
        # Validate required fields
        email = get_str(data, 'email')
        password = data.get('password') if isinstance(data.get('password'), str) else ''
        name = get_str(data, 'name')
        language = get_str(data, 'language', 'english') or 'english'
        
        if not email or not password or not name:
            return jsonify({
                'success': False,
                'error': 'Email, password, and name are required'
            }), 400
        
        # Validate email format
        if not validate_email_format(email):
            return jsonify({
                'success': False,
                'error': 'Invalid email format'
            }), 400
        
        # Validate password strength
        if len(password) < 6:
            return jsonify({
                'success': False,
                'error': 'Password must be at least 6 characters long'
            }), 400
        
        # Create user
        db = get_database()
        user_model = User(db)
        
        try:
            user = user_model.create_user(email, password, name, language)
        except ValueError as e:
            message = str(e)
            status = 409 if 'already exists' in message else 400
            return jsonify({
                'success': False,
                'error': message
            }), status
        
        # Generate JWT token
        token = generate_token(str(user['_id']), user['email'])
        
        # Convert ObjectId to string
        user['_id'] = str(user['_id'])
        
        return jsonify({
            'success': True,
            'message': f'Welcome to Uttarakhand Tourism, {user["name"]}!',
            'is_new_user': True,
            'data': {
                'user': user,
                'token': token
            }
        }), 201
        
    except Exception as e:
        logger.error(f"Signup error: {e}")
        return jsonify({
            'success': False,
            'error': 'Signup failed'
        }), 500


@auth_bp.route('/login', methods=['POST'])
def login():
    """
    User login endpoint
    
    Request Body:
        {
            "email": "user@example.com",
            "password": "password123"
        }
    """
    try:
        data = json_body()
        
        email = get_str(data, 'email')
        password = data.get('password') if isinstance(data.get('password'), str) else ''
        
        if not email or not password:
            return jsonify({
                'success': False,
                'error': 'Email and password are required'
            }), 400
        
        # Authenticate user
        db = get_database()
        user_model = User(db)
        
        user = user_model.authenticate(email, password)
        
        if not user:
            return jsonify({
                'success': False,
                'error': 'Invalid email or password'
            }), 401
        
        # Generate JWT token
        token = generate_token(str(user['_id']), user['email'])
        
        # Determine welcome message
        is_first_login = user.get('is_first_login', False)
        if is_first_login:
            welcome_message = f'Welcome to Uttarakhand Tourism, {user["name"]}!'
        else:
            welcome_message = f'Welcome back, {user["name"]}!'
        
        # Convert ObjectId to string
        user['_id'] = str(user['_id'])
        
        return jsonify({
            'success': True,
            'message': welcome_message,
            'is_new_user': is_first_login,
            'data': {
                'user': user,
                'token': token
            }
        }), 200
        
    except Exception as e:
        logger.error(f"Login error: {e}")
        return jsonify({
            'success': False,
            'error': 'Login failed'
        }), 500


@auth_bp.route('/profile', methods=['GET'])
@require_auth
def get_profile(current_user):
    """
    Get current user profile
    Requires authentication
    """
    try:
        db = get_database()
        user_model = User(db)
        
        user = user_model.get_user_by_id(current_user['user_id'])
        
        if not user:
            return jsonify({
                'success': False,
                'error': 'User not found'
            }), 404
        
        # Convert ObjectId to string
        user['_id'] = str(user['_id'])
        
        return jsonify({
            'success': True,
            'data': {'user': user}
        }), 200
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': 'Failed to get profile'
        }), 500


@auth_bp.route('/profile', methods=['PUT'])
@require_auth
def update_profile(current_user):
    """
    Update user profile
    Requires authentication
    
    Request Body:
        {
            "name": "New Name",
            "language": "hindi",
            "preferences": {...}
        }
    """
    try:
        data = json_body()
        
        db = get_database()
        user_model = User(db)
        
        # update_user only applies the user-editable fields (name, language,
        # avatar, preferences); everything else in the body is ignored.
        success = user_model.update_user(current_user['user_id'], data)
        
        if not success:
            return jsonify({
                'success': False,
                'error': 'Failed to update profile'
            }), 400
        
        # Get updated user
        user = user_model.get_user_by_id(current_user['user_id'])
        if not user:
            return jsonify({
                'success': False,
                'error': 'User not found'
            }), 404
        user['_id'] = str(user['_id'])
        
        return jsonify({
            'success': True,
            'message': 'Profile updated successfully',
            'data': {'user': user}
        }), 200
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': 'Failed to update profile'
        }), 500


@auth_bp.route('/change-password', methods=['POST'])
@require_auth
def change_password(current_user):
    """
    Change user password
    Requires authentication
    
    Request Body:
        {
            "old_password": "oldpass123",
            "new_password": "newpass123"
        }
    """
    try:
        data = json_body()
        
        old_password = data.get('old_password') if isinstance(data.get('old_password'), str) else ''
        new_password = data.get('new_password') if isinstance(data.get('new_password'), str) else ''
        
        if not old_password or not new_password:
            return jsonify({
                'success': False,
                'error': 'Old and new passwords are required'
            }), 400
        
        if len(new_password) < 6:
            return jsonify({
                'success': False,
                'error': 'New password must be at least 6 characters long'
            }), 400
        
        db = get_database()
        user_model = User(db)
        
        success = user_model.update_password(
            current_user['user_id'],
            old_password,
            new_password
        )
        
        if not success:
            return jsonify({
                'success': False,
                'error': 'Failed to change password. Check your old password.'
            }), 400
        
        return jsonify({
            'success': True,
            'message': 'Password changed successfully'
        }), 200
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': 'Failed to change password'
        }), 500


# ==================== Password reset ====================

FORGOT_PASSWORD_MESSAGE = (
    "If an account exists for that email, we've sent a link to reset the password. "
    "Please check your inbox (and spam folder)."
)


def _mask_email(email: str) -> str:
    """r****@gmail.com - enough for the user to recognise their address"""
    local, _, domain = email.partition('@')
    return f"{local[:1]}{'*' * max(len(local) - 1, 3)}@{domain}"


def _password_problem(password: str):
    if len(password) < 6:
        return 'Password must be at least 6 characters long'
    if len(password.encode('utf-8')) > 72:
        return 'Password must be at most 72 bytes long'
    return None


@auth_bp.route('/forgot-password', methods=['POST'])
def forgot_password():
    """
    Email a password reset link.

    Always gives the same answer, whether or not the email has an account,
    so the form cannot be used to find out who is registered.

    Request Body: {"email": "user@example.com"}
    """
    data = json_body()
    email = get_str(data, 'email')
    if not email or not validate_email_format(email):
        return jsonify({'success': False, 'error': 'Please enter a valid email address'}), 400

    try:
        db = get_database()
        user = User(db).get_user_by_email(email)
        if user:
            resets = PasswordReset(db)
            if resets.can_request(user['_id']):
                token = resets.create(user['_id'], Config.PASSWORD_RESET_TTL_MINUTES, request.remote_addr or '')
                link = f"{Config.FRONTEND_URL}/reset-password?token={token}"
                subject, text, html = password_reset_email(user.get('name', ''), link)
                send_email_async(user['email'], subject, text, html)
            else:
                logger.info('Password reset rate limit reached for an account')
    except Exception as e:
        logger.error(f"Forgot password error: {e}")
        return jsonify({'success': False, 'error': 'Could not process the request. Please try again.'}), 500

    return jsonify({'success': True, 'message': FORGOT_PASSWORD_MESSAGE}), 200


@auth_bp.route('/reset-password/verify', methods=['GET'])
def verify_reset_token():
    """
    Check a reset link before showing the form.

    Query: ?token=...
    Returns {"success": true, "valid": bool, "email": "r****@gmail.com"}
    """
    token = (request.args.get('token') or '').strip()
    try:
        db = get_database()
        record = PasswordReset(db).find_valid(token)
        user = User(db).get_user_by_id(str(record['user_id'])) if record else None
    except Exception as e:
        logger.error(f"Verify reset token error: {e}")
        return jsonify({'success': False, 'error': 'Could not check the link'}), 500

    if not user:
        return jsonify({'success': True, 'valid': False}), 200
    return jsonify({'success': True, 'valid': True, 'email': _mask_email(user['email'])}), 200


@auth_bp.route('/reset-password', methods=['POST'])
def reset_password():
    """
    Set a new password using the token from the reset email.
    Signs the user out everywhere (older login tokens stop working).

    Request Body: {"token": "...", "password": "new password"}
    """
    data = json_body()
    token = get_str(data, 'token')
    password = data.get('password') if isinstance(data.get('password'), str) else ''

    if not token:
        return jsonify({'success': False, 'error': 'The reset link is missing or incomplete'}), 400
    problem = _password_problem(password)
    if problem:
        return jsonify({'success': False, 'error': problem}), 400

    try:
        db = get_database()
        resets = PasswordReset(db)
        user_id = resets.consume(token)
        if not user_id:
            return jsonify({
                'success': False,
                'error': 'This reset link is invalid or has expired. Please request a new one.'
            }), 400

        user_model = User(db)
        if not user_model.set_password(user_id, password):
            return jsonify({'success': False, 'error': 'This account is no longer active'}), 400
        resets.invalidate_user_tokens(user_id)

        user = user_model.get_user_by_id(str(user_id))
        if user:
            subject, text, html = password_changed_email(user.get('name', ''))
            send_email_async(user['email'], subject, text, html)
    except Exception as e:
        logger.error(f"Reset password error: {e}")
        return jsonify({'success': False, 'error': 'Could not reset the password. Please try again.'}), 500

    return jsonify({
        'success': True,
        'message': 'Your password has been changed. Please sign in with your new password.'
    }), 200


@auth_bp.route('/verify', methods=['GET'])
@require_auth
def verify_token(current_user):
    """
    Verify JWT token validity
    Requires authentication
    """
    return jsonify({
        'success': True,
        'message': 'Token is valid',
        'data': {
            'user_id': current_user['user_id'],
            'email': current_user['email']
        }
    }), 200
