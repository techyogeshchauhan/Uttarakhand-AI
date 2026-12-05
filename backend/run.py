from app import create_app
from app.config.settings import Config

app = create_app()

if __name__ == '__main__':
    # The Werkzeug debugger allows arbitrary code execution, so debug mode is
    # only enabled when FLASK_ENV=development, and the server listens on
    # localhost unless FLASK_HOST says otherwise.
    app.run(debug=Config.DEBUG, host=Config.HOST, port=Config.PORT)
