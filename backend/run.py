import os

from app import create_app
from app.config.settings import Config

app = create_app()

if __name__ == '__main__':
    # The Werkzeug debugger allows arbitrary code execution, so debug mode is
    # only enabled when FLASK_ENV=development, and the server listens on
    # localhost unless FLASK_HOST says otherwise.
    # The auto-reloader can crash on Windows (WinError 10038) after file
    # changes; set FLASK_RELOAD=0 to keep debug mode without it.
    use_reloader = Config.DEBUG and os.getenv('FLASK_RELOAD', '1') != '0'
    app.run(debug=Config.DEBUG, host=Config.HOST, port=Config.PORT, use_reloader=use_reloader)
