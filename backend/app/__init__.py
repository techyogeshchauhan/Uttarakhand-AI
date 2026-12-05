from flask import Flask, jsonify, request, abort
from flask_cors import CORS
from app.config.settings import Config
from app.config.database import get_database
import os

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    
    # Configure CORS (extra origins can be added via CORS_ORIGINS, comma-separated)
    origins = ["http://localhost:5173", "http://localhost:3000"]
    origins += [o.strip() for o in os.getenv('CORS_ORIGINS', '').split(',') if o.strip()]
    CORS(app, resources={
        r"/api/*": {
            "origins": origins,
            "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization"]
        }
    })
    
    # Initialize database connection
    try:
        db = get_database()
        print("✓ Database connected successfully")
    except Exception as e:
        print(f"✗ Database connection failed: {e}")
    
    # Register blueprints
    from app.api.auth_routes import auth_bp
    from app.api.chat_routes import chat_bp as chat_history_bp
    from app.api.activity_routes import activity_bp
    
    # Register authentication, chat history, and activity routes
    app.register_blueprint(auth_bp)
    app.register_blueprint(chat_history_bp)
    app.register_blueprint(activity_bp)
    
    # Register AI / tourism blueprints. An ImportError here is a real bug, so
    # let it surface instead of starting the app with these routes missing.
    from app.api.chat import chat_bp
    from app.api.vision import vision_bp
    from app.api.itinerary import itinerary_bp
    from app.api.emergency import emergency_bp
    from app.api.languages import languages_bp
    
    app.register_blueprint(chat_bp, url_prefix='/api/chat')
    app.register_blueprint(vision_bp, url_prefix='/api/vision')
    app.register_blueprint(itinerary_bp, url_prefix='/api/itinerary')
    app.register_blueprint(emergency_bp, url_prefix='/api/emergency')
    app.register_blueprint(languages_bp, url_prefix='/api/languages')
    
    # Reject oversized requests up front. Flask only enforces MAX_CONTENT_LENGTH
    # when the body is first read, which happens inside route handlers whose
    # broad `except Exception` would turn the 413 into a 500.
    @app.before_request
    def limit_request_size():
        if request.content_length and request.content_length > Config.MAX_CONTENT_LENGTH:
            abort(413)
    
    # Return JSON (not an HTML page) for errors the frontend needs to read
    @app.errorhandler(413)
    def request_too_large(_error):
        limit_mb = Config.MAX_CONTENT_LENGTH // (1024 * 1024)
        return jsonify({
            'success': False,
            'message': f'Request too large. Maximum size is {limit_mb}MB.',
            'error': f'Request too large. Maximum size is {limit_mb}MB.'
        }), 413
    
    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({'success': False, 'message': 'Not found', 'error': 'Not found'}), 404
    
    @app.errorhandler(405)
    def method_not_allowed(_error):
        return jsonify({'success': False, 'message': 'Method not allowed', 'error': 'Method not allowed'}), 405
    
    # Health check endpoint
    @app.route('/api/health', methods=['GET'])
    def health_check():
        try:
            db = get_database()
            db.command('ping')
            db_status = "connected"
        except Exception:
            db_status = "disconnected"
        
        return jsonify({
            'success': True,
            'status': 'healthy',
            'database': db_status
        }), 200
    
    # Root endpoint
    @app.route('/', methods=['GET'])
    def root():
        return jsonify({
            'success': True,
            'message': 'Uttarakhand Tourism AI API',
            'version': '2.0',
            'endpoints': {
                'auth': '/api/auth',
                'chat': '/api/chat',
                'vision': '/api/vision',
                'itinerary': '/api/itinerary',
                'emergency': '/api/emergency',
                'activity': '/api/activity',
                'languages': '/api/languages',
                'health': '/api/health'
            }
        }), 200
    
    return app