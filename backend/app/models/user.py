"""
User Model for MongoDB
Handles user authentication and profile data
"""
from datetime import datetime
from typing import Optional, Dict, Any
import bcrypt
from bson import ObjectId
from pymongo.errors import DuplicateKeyError

SUPPORTED_LANGUAGES = ('english', 'hindi', 'garhwali', 'kumaoni')
MAX_AVATAR_LENGTH = 2_000_000  # characters (data URL or URL)


class User:
    """User model for authentication and profile management"""
    
    _indexes_ready = False

    def __init__(self, db):
        self.collection = db.users
        self._ensure_indexes()

    def _ensure_indexes(self):
        """Create indexes once per process (not on every request)"""
        if User._indexes_ready:
            return
        # Unique index on email
        self.collection.create_index("email", unique=True)
        # Index on created_at for sorting
        self.collection.create_index("created_at")
        User._indexes_ready = True

    @staticmethod
    def normalize_email(email: str) -> str:
        """Emails are case-insensitive; store and compare them lowercased"""
        return (email or '').strip().lower()
    
    @staticmethod
    def hash_password(password: str) -> str:
        """Hash password using bcrypt (rejects passwords bcrypt would truncate)"""
        if len(password.encode('utf-8')) > 72:
            raise ValueError("Password must be at most 72 bytes long")
        salt = bcrypt.gensalt()
        return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')
    
    @staticmethod
    def verify_password(password: str, hashed: str) -> bool:
        """Verify password against hash"""
        try:
            return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))
        except ValueError:
            return False
    
    def create_user(self, email: str, password: str, name: str, 
                   language: str = 'english') -> Dict[str, Any]:
        """Create a new user"""
        email = self.normalize_email(email)

        # Check if user already exists
        if self.collection.find_one({"email": email}):
            raise ValueError("User with this email already exists")
        
        if language not in SUPPORTED_LANGUAGES:
            language = 'english'

        user_data = {
            "email": email,
            "password": self.hash_password(password),
            "name": name,
            "language": language,
            "avatar": None,  # URL or base64 string
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "last_login": None,
            "login_count": 0,
            "is_first_login": True,
            "is_active": True,
            "preferences": {
                "theme": "light",
                "notifications": True
            },
            "stats": {
                "total_chats": 0,
                "total_feedback": 0,
                "positive_feedback": 0,
                "negative_feedback": 0
            }
        }
        
        try:
            result = self.collection.insert_one(user_data)
        except DuplicateKeyError:
            # Two signups raced past the find_one check above
            raise ValueError("User with this email already exists")
        user_data['_id'] = result.inserted_id
        
        # Remove password from response
        del user_data['password']
        return user_data
    
    def authenticate(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        """Authenticate user with email and password"""
        normalized = self.normalize_email(email)
        # Accounts created before emails were normalized may have mixed case
        user = self.collection.find_one(
            {"email": {"$in": list({normalized, (email or '').strip()})}, "is_active": True}
        )
        
        if not user:
            return None
        
        if not self.verify_password(password, user['password']):
            return None
        
        # Update login tracking
        is_first_login = user.get('is_first_login', True)
        self.collection.update_one(
            {"_id": user['_id']},
            {
                "$set": {
                    "last_login": datetime.utcnow(),
                    "is_first_login": False
                },
                "$inc": {"login_count": 1}
            }
        )
        
        # Update user object with login info
        user['is_first_login'] = is_first_login
        user['login_count'] = user.get('login_count', 0) + 1
        
        # Remove password from response
        del user['password']
        return user
    
    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        """Get user by ID"""
        try:
            user = self.collection.find_one({"_id": ObjectId(user_id), "is_active": True})
            if user:
                user.pop('password', None)
            return user
        except Exception:
            return None
    
    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        """Get user by email"""
        user = self.collection.find_one(
            {"email": self.normalize_email(email), "is_active": True}
        )
        if user:
            user.pop('password', None)
        return user
    
    # Fields a user may change about themselves through the profile endpoint.
    EDITABLE_FIELDS = ('name', 'language', 'avatar', 'preferences')
    EDITABLE_PREFERENCES = ('theme', 'notifications')

    def update_user(self, user_id: str, update_data: Dict[str, Any]) -> bool:
        """Update the user-editable profile fields (anything else is ignored)"""
        try:
            changes: Dict[str, Any] = {}

            name = update_data.get('name')
            if isinstance(name, str) and name.strip():
                changes['name'] = name.strip()[:100]

            language = update_data.get('language')
            if language in SUPPORTED_LANGUAGES:
                changes['language'] = language

            if 'avatar' in update_data:
                avatar = update_data['avatar']
                if avatar in (None, ''):
                    changes['avatar'] = None
                elif isinstance(avatar, str) and len(avatar) <= MAX_AVATAR_LENGTH:
                    changes['avatar'] = avatar

            preferences = update_data.get('preferences')
            if isinstance(preferences, dict):
                for key in self.EDITABLE_PREFERENCES:
                    if key in preferences:
                        changes[f'preferences.{key}'] = preferences[key]

            if not changes:
                return False

            changes['updated_at'] = datetime.utcnow()
            result = self.collection.update_one(
                {"_id": ObjectId(user_id), "is_active": True},
                {"$set": changes}
            )
            return result.matched_count > 0
        except Exception:
            return False
    
    def set_password(self, user_id: ObjectId, new_password: str) -> bool:
        """Set a new password without the old one (password reset).

        Records password_changed_at so login tokens issued before the reset
        stop working (see app.utils.auth).
        """
        now = datetime.utcnow()
        result = self.collection.update_one(
            {"_id": ObjectId(user_id), "is_active": True},
            {"$set": {
                "password": self.hash_password(new_password),
                "password_changed_at": now,
                "updated_at": now,
            }},
        )
        return result.matched_count > 0

    def update_password(self, user_id: str, old_password: str, new_password: str) -> bool:
        """Update user password"""
        try:
            user = self.collection.find_one({"_id": ObjectId(user_id)})
            if not user:
                return False
            
            if not self.verify_password(old_password, user['password']):
                return False
            
            result = self.collection.update_one(
                {"_id": ObjectId(user_id)},
                {
                    "$set": {
                        "password": self.hash_password(new_password),
                        "updated_at": datetime.utcnow()
                    }
                }
            )
            return result.modified_count > 0
        except Exception:
            return False
    
    def increment_stat(self, user_id: str, stat_name: str, value: int = 1) -> bool:
        """Increment user statistics"""
        try:
            result = self.collection.update_one(
                {"_id": ObjectId(user_id)},
                {"$inc": {f"stats.{stat_name}": value}}
            )
            return result.modified_count > 0
        except Exception:
            return False
    
    def delete_user(self, user_id: str) -> bool:
        """Soft delete user (mark as inactive)"""
        try:
            result = self.collection.update_one(
                {"_id": ObjectId(user_id)},
                {
                    "$set": {
                        "is_active": False,
                        "updated_at": datetime.utcnow()
                    }
                }
            )
            return result.modified_count > 0
        except Exception:
            return False
