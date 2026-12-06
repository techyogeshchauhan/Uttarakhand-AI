# 🏔️ Uttarakhand Tourism AI

An intelligent tourism guide for Uttarakhand powered by Yogesh and Teams, featuring multi-language support, image recognition, smart itinerary planning, and real-time emergency assistance.

## ✨ Features

### 🤖 AI Chat Guide
- Natural language conversations about Uttarakhand tourism
- Context-aware responses
- Multi-language support (English, Hindi, Garhwali, Kumaoni)
- Information about places, culture, food, and activities
- Hands-free voice conversation: tap the mic once and talk. The guide answers in the language you spoke when you pause, then listens again. Talk over it to interrupt. Headphones work best; speakers can sometimes make it interrupt itself.

### 📸 Image Recognition
- Upload photos of places to identify them
- Get detailed information about locations
- Historical background and cultural significance
- Interactive maps with nearby attractions
- Do's and don'ts for each location

### 🗺️ Smart Itinerary Planner
- AI-generated personalized travel plans
- Budget-based recommendations
- Day-by-day schedules
- Accommodation and meal suggestions
- Packing lists and travel tips

### 🚨 Emergency Support
- Real-time weather information
- Emergency contact numbers
- Safety alerts and advisories
- Location-based weather forecasts

### 🌐 Multi-Language Support
- English
- Hindi (हिंदी)
- Garhwali (गढ़वळि)
- Kumaoni (कुमाऊँनी)

### 🗺️ Interactive Maps
- Google Maps integration
- Location markers for all destinations
- Directions and navigation
- Nearby places discovery

## 🚀 Quick Start

### Prerequisites
- Node.js v18+
- Python 3.9+
- MongoDB running locally (default `mongodb://localhost:27017/`)
- Google Gemini API Key (required)
- OpenWeather API Key (optional)
- Google Maps API Key (optional)

### Installation

1. **Clone the repository**
```bash
git clone <repository-url>
cd Uttarakhand-AI
```

2. **Backend Setup**
```bash
cd backend

# Create virtual environment
python -m venv venv

# Activate (Windows)
venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
# Copy .env.example to .env, then set GEMINI_API_KEY and the two secrets
copy .env.example .env   # (macOS/Linux: cp .env.example .env)
```

3. **Frontend Setup**
```bash
cd frontend

# Install dependencies
npm install

# Update Google Maps API key in index.html
```

4. **Run the Application**

Terminal 1 (Backend):
```bash
cd backend
python run.py
```

Terminal 2 (Frontend):
```bash
cd frontend
npm run dev
```

Visit: http://localhost:3000

### Open the app from another computer on the same network

The frontend dev server listens on the network, and it forwards `/api` requests to Flask, so only port 3000 needs to be reachable. Flask stays on `127.0.0.1`.

1. Start the backend and the frontend on this computer as above.
2. Vite prints a `Network:` line such as `http://192.168.1.20:3000/`. Open that address on the other computer. (`ipconfig` on Windows also shows this computer's IPv4 address.)
3. If the other computer can't connect, allow port 3000 through Windows Firewall. When Windows asks about Node.js, allow it on private networks, or run this in an Administrator PowerShell:

   ```powershell
   New-NetFirewallRule -DisplayName "Uttarakhand AI frontend (3000)" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```

   The Wi-Fi or Ethernet network must be set to **Private**, not Public, in Windows settings.

**Voice assistant and "my location" on other computers:** browsers only allow the microphone and location on `https://` pages or on `localhost`. To use them from another computer, start the frontend with HTTPS instead:

```bash
cd frontend
npm run dev:https
```

Then open `https://192.168.1.20:3000` (your own IP). The certificate is self-signed, so the browser shows a warning the first time. Choose **Advanced → Proceed** to continue.

Password-reset emails link to `FRONTEND_URL` in `backend/.env`. Set it to the network address (for example `http://192.168.1.20:3000`) if people on other computers need to reset their passwords.

## 🔑 API Keys Setup

### 1. Google Gemini API (Required)
1. Visit https://makersuite.google.com/app/apikey
2. Sign in with Google account
3. Create API key
4. Add to `backend/.env`:
```
GEMINI_API_KEY=your_key_here
```

### 2. OpenWeather API (Optional)
1. Visit https://openweathermap.org/api
2. Sign up and verify email
3. Get API key (takes 1-2 hours to activate)
4. Add to `backend/.env`:
```
WEATHER_API_KEY=your_key_here
```

### 3. Google Maps API (Optional)
1. Visit https://console.cloud.google.com/
2. Enable Maps JavaScript API
3. Create API key
4. Add to `backend/.env` and `frontend/index.html`

## ⚙️ Backend Environment (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and fill it in. Generate each secret with
`python -c "import secrets; print(secrets.token_urlsafe(48))"`.

| Variable | Purpose |
|----------|---------|
| `GEMINI_API_KEY` | Required for chat, itineraries and place recognition |
| `WEATHER_API_KEY` | Optional, OpenWeather |
| `MONGO_URI` (or `MONGODB_URI`) | MongoDB connection string. Default `mongodb://localhost:27017/`. Include credentials if your MongoDB requires auth, e.g. `mongodb://user:pass@localhost:27017/?authSource=admin` |
| `MONGODB_DB_NAME` | Database name (default `uttarakhand_tourism`) |
| `SECRET_KEY`, `JWT_SECRET` | Signing secrets. If unset, a random value is used per process and logins stop working after a restart |
| `FLASK_ENV` | `development` enables debug mode (never on a public host) |
| `FLASK_HOST`, `FLASK_PORT` | Bind address (default `127.0.0.1:5000`) |
| `CORS_ORIGINS` | Extra allowed frontend origins, comma-separated |

### Travel alerts

The "Active Travel Alerts" panel reads the MongoDB `alerts` collection and hides alerts after their `valid_until` date. Add one with:

```bash
cd backend
python scripts/add_alert.py --title "Road closure" --severity high --location "Rishikesh-Devprayag" --valid-until 2026-12-20 --message "NH-58 closed due to landslide."
```

## 📁 Project Structure

```
Uttarakhand-AI/
├── backend/
│   ├── app/
│   │   ├── api/          # API endpoints
│   │   ├── models/       # Data models
│   │   ├── services/     # Business logic
│   │   ├── utils/        # Utilities
│   │   └── config/       # Configuration
│   ├── examples/         # Integration examples
│   ├── scripts/          # DB init/migration and maintenance scripts
│   ├── tests/            # Test and manual verification scripts
│   ├── .env.example      # Template for backend/.env
│   ├── requirements.txt
│   └── run.py
├── frontend/
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── contexts/     # React contexts
│   │   ├── services/     # API services
│   │   ├── types/        # TypeScript types
│   │   ├── hooks/        # Custom hooks
│   │   └── utils/        # Utilities
│   ├── package.json
│   └── index.html
├── database/             # Schemas and seed data
├── docs/
│   ├── setup/            # Install, setup and quick-start guides
│   ├── design/           # Design system and redesign notes
│   ├── features/         # Feature documentation
│   └── changelog/        # Changelogs, fix reports, implementation summaries
├── postman/              # Postman API collections
└── README.md
```

## 🎯 User Flow

1. **Landing Page** → Beautiful introduction with features
2. **Authentication** → Login/Signup or continue as guest
3. **Dashboard** → Main interface with 4 tabs:
   - 💬 Chat Guide
   - 📸 Image Recognition
   - 📅 Trip Planner
   - 🚨 Emergency Info
4. **Explore** → Interact with AI features
5. **Maps** → View locations on interactive maps

## 🛠️ Tech Stack

### Backend
- Python 3.9+
- Flask (Web framework)
- Google Gemini AI
- OpenWeather API
- MongoDB (optional)

### Frontend
- React 18
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Axios
- Lucide Icons

## 📱 Features in Detail

### Chat Interface
- Real-time AI responses
- Conversation history
- Hands-free voice conversation (stops after 20 seconds of silence)
- Quick suggestion chips
- Language switching

### Image Analysis
- Drag & drop upload
- Base64 encoding
- AI-powered recognition
- Detailed place information
- Interactive maps

### Itinerary Generator
- Custom duration (1-15 days)
- Budget planning
- Interest-based recommendations
- Day-wise breakdown
- Accommodation suggestions

### Emergency Features
- Weather widgets
- Emergency contacts
- Safety tips
- Real-time alerts

## 🌟 Highlights

- **User-Friendly UI** - Modern, responsive design
- **Fast Performance** - Optimized API calls
- **Offline Support** - Cached data (planned)
- **Accessibility** - WCAG compliant
- **Mobile Responsive** - Works on all devices

## 🐛 Troubleshooting

### Backend Issues

**Gemini API Error:**
- Ensure API key is correct
- Check model names are `gemini-pro` and `gemini-pro-vision`

**Weather API 401:**
- Verify API key is activated (wait 1-2 hours after signup)
- Check email verification

### Frontend Issues

**Maps Not Loading:**
- Add Google Maps API key in `index.html`
- Enable Maps JavaScript API in Google Cloud Console

**Build Errors:**
- Run `npm install` to install dependencies
- Clear cache: `npm cache clean --force`

## 📄 License

This project is for educational/hackathon purposes.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📞 Support

For issues and questions:
1. Check docs/setup/SETUP_GUIDE.md
2. Review troubleshooting section
3. Check browser console for errors

## 🎉 Acknowledgments

- Google Gemini AI for powerful AI capabilities
- OpenWeather for weather data
- Google Maps for location services
- Uttarakhand Tourism Department for inspiration

---

Made with ❤️ for Uttarakhand Tourism
