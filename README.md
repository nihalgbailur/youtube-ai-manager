# YouTube AI Manager

AI-powered Chrome extension to analyze, organize, and optimize your YouTube usage.

## Features

- 🔍 **Smart Bulk Unsubscribe** - AI analyzes your subscriptions and recommends which to keep/unsubscribe
- 🎬 **Video Content Analyzer** - Hover over videos to see quality scores, clickbait detection, and key points
- 📺 **AI Playlist Generator** - Auto-generates themed playlists from your watch history
- ⏰ **Watch Later Organizer** - Categorizes and prioritizes your Watch Later queue
- 🎯 **Feed Curator** - Filter your feed by mode (Focus, Relax, Discovery)

## Installation

1. Clone/download this folder
2. Open Chrome → `chrome://extensions`
3. Enable "Developer mode" (top right toggle)
4. Click "Load unpacked"
5. Select this folder

## Setup

1. Click the extension icon
2. Click the ⚙️ settings button
3. Enter your **Eurial API key** from [euron.one](https://euron.one)
4. Save settings

## Usage

### Subscription Manager
- Click extension → "Subscription Manager"
- Visit YouTube subscriptions page to sync data
- Click "Analyze All" for AI recommendations
- Bulk select and manage subscriptions

### Video Analyzer
- Hover over any video thumbnail on YouTube
- See instant quality analysis and recommendations
- Click for detailed AI breakdown

### Feed Modes
- **Default**: Standard feed
- **Focus**: Educational content only
- **Relax**: Entertainment only
- **Discovery**: New content, reduced clickbait

## Tech Stack

- Chrome Extension Manifest V3
- Vanilla JavaScript (ES6+ modules)
- IndexedDB for local storage
- Eurial AI API for content analysis
- DOM scraping (no YouTube API needed)

## Files

```
├── manifest.json           # Extension config
├── src/
│   ├── background/         # Service worker
│   ├── content/            # Page injection scripts
│   ├── popup/              # Extension popup UI
│   ├── pages/              # Full-page dashboards
│   ├── services/           # AI, storage, scraping
│   └── styles/             # CSS
└── public/icons/           # Extension icons
```

## License

MIT
