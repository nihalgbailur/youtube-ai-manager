// YouTube AI Manager - Service Worker (Combined, no ES modules)
// Handles background tasks and API calls

// =============================================================================
// Eurial AI Service
// =============================================================================
const EURI_API_URL = 'https://api.euron.one/api/v1/euri/chat/completions';

class EuriAI {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.model = 'gpt-4.1-nano';
  }

  async chat(prompt, options = {}) {
    const response = await fetch(EURI_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: options.model || this.model,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: options.maxTokens || 500,
        temperature: options.temperature || 0.7
      })
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Eurial API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || '';
  }
}

// =============================================================================
// Storage Service
// =============================================================================
const DB_NAME = 'YouTubeAIManager';
const DB_VERSION = 1;

class Storage {
  constructor() {
    this.db = null;
  }

  async initDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('channels')) {
          const channelsStore = db.createObjectStore('channels', { keyPath: 'channelId' });
          channelsStore.createIndex('name', 'name', { unique: false });
        }

        if (!db.objectStoreNames.contains('videos')) {
          const videosStore = db.createObjectStore('videos', { keyPath: 'videoId' });
          videosStore.createIndex('channelId', 'channelId', { unique: false });
        }

        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', { keyPath: 'playlistId' });
        }

        if (!db.objectStoreNames.contains('cache')) {
          const cacheStore = db.createObjectStore('cache', { keyPath: 'key' });
          cacheStore.createIndex('expiresAt', 'expiresAt', { unique: false });
        }
      };
    });
  }

  async ensureDB() {
    if (!this.db) await this.initDB();
    return this.db;
  }

  async get(key) {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['cache'], 'readonly');
      const store = transaction.objectStore('cache');
      const request = store.get(key);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const result = request.result;
        if (result && result.expiresAt > Date.now()) {
          resolve(result.data);
        } else {
          resolve(null);
        }
      };
    });
  }

  async set(key, data, ttlMs = 7 * 24 * 60 * 60 * 1000) {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['cache'], 'readwrite');
      const store = transaction.objectStore('cache');
      const request = store.put({
        key,
        data,
        expiresAt: Date.now() + ttlMs
      });

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  async getSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get({
        apiKey: '',
        feedMode: 'default',
        qualityThreshold: 6,
        showHoverAnalysis: true,
        autoHideClickbait: false,
        theme: 'dark'
      }, (settings) => resolve(settings));
    });
  }

  async saveSettings(settings) {
    return new Promise((resolve) => {
      chrome.storage.sync.set(settings, () => resolve());
    });
  }
}

// =============================================================================
// Initialize Services
// =============================================================================
const storage = new Storage();

// =============================================================================
// Message Handler
// =============================================================================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  handleMessage(request, sender, sendResponse);
  return true; // Keep message channel open for async response
});

async function handleMessage(request, sender, sendResponse) {
  try {
    switch (request.action) {
      case 'analyzeChannel':
        const channelAnalysis = await analyzeChannel(request.data);
        sendResponse({ success: true, data: channelAnalysis });
        break;

      case 'analyzeChannels':
        const channelsAnalysis = await analyzeChannels(request.data);
        sendResponse({ success: true, data: channelsAnalysis });
        break;

      case 'analyzeVideo':
        const videoAnalysis = await analyzeVideo(request.data);
        sendResponse({ success: true, data: videoAnalysis });
        break;

      case 'generatePlaylists':
        const playlists = await generatePlaylists(request.data);
        sendResponse({ success: true, data: playlists });
        break;

      case 'getSettings':
        const settings = await storage.getSettings();
        sendResponse({ success: true, data: settings });
        break;

      case 'saveSettings':
        await storage.saveSettings(request.data);
        sendResponse({ success: true });
        break;

      case 'getCachedData':
        const cached = await storage.get(request.key);
        sendResponse({ success: true, data: cached });
        break;

      case 'setCachedData':
        await storage.set(request.key, request.data, request.ttl);
        sendResponse({ success: true });
        break;

      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('Background script error:', error);
    sendResponse({ success: false, error: error.message });
  }
}

// =============================================================================
// AI Analysis Functions
// =============================================================================
async function analyzeChannel(channelData) {
  const settings = await storage.getSettings();
  if (!settings.apiKey) throw new Error('API key not configured');

  const ai = new EuriAI(settings.apiKey);
  const prompt = `Analyze this YouTube channel for subscription management:
Channel: ${channelData.name}
Videos Watched: ${channelData.watchedCount || 0} out of ${channelData.totalVideos || 10}
Last Watched: ${channelData.lastWatched || 'Unknown'}

Provide:
1. Recommendation: "keep", "occasional", or "unsubscribe"
2. Brief reason

Respond in JSON: {"recommendation": "...", "reason": "..."}`;

  const response = await ai.chat(prompt);
  try { return JSON.parse(response); }
  catch { return { recommendation: 'keep', reason: response }; }
}

async function analyzeChannels(channelsData) {
  const settings = await storage.getSettings();
  if (!settings.apiKey) throw new Error('API key not configured');

  const ai = new EuriAI(settings.apiKey);
  const channels = channelsData.slice(0, 10).map(c =>
    `- ${c.name}: Watched ${c.watchedCount || 0}/${c.totalVideos || 10}, last: ${c.lastWatched || 'Unknown'}`
  ).join('\n');

  const prompt = `Analyze these YouTube channels:
${channels}

For each, provide recommendation (keep/occasional/unsubscribe) and reason.

Respond in JSON: {"recommendations": [{"channelId": "...", "recommendation": "...", "reason": "..."}]}`;

  const response = await ai.chat(prompt, { maxTokens: 1000 });
  try { return JSON.parse(response); }
  catch { return { recommendations: [] }; }
}

async function analyzeVideo(videoData) {
  const settings = await storage.getSettings();
  if (!settings.apiKey) throw new Error('API key not configured');

  const ai = new EuriAI(settings.apiKey);
  const prompt = `Analyze this YouTube video:
Title: ${videoData.title}
Channel: ${videoData.channel}
Duration: ${videoData.duration}

Provide:
1. Quality score (1-10)
2. Clickbait level (low/medium/high)
3. Recommendation (watch/skip/save for later)

Respond in JSON: {"qualityScore": N, "clickbaitScore": "...", "recommendation": "..."}`;

  const response = await ai.chat(prompt);
  try { return JSON.parse(response); }
  catch { return { qualityScore: 5, clickbaitScore: 'medium', recommendation: 'watch' }; }
}

async function generatePlaylists(historyData) {
  const settings = await storage.getSettings();
  if (!settings.apiKey) throw new Error('API key not configured');

  const ai = new EuriAI(settings.apiKey);
  const videos = (historyData.videos || []).slice(0, 20).map(v => `"${v.title}" by ${v.channel}`).join('\n');

  const prompt = `Create 3 themed playlists from this watch history:
${videos}

Respond in JSON: {"playlists": [{"name": "...", "description": "...", "videos": [...], "category": "..."}]}`;

  const response = await ai.chat(prompt, { maxTokens: 1000 });
  try { return JSON.parse(response); }
  catch { return { playlists: [] }; }
}

// =============================================================================
// Extension Events
// =============================================================================
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('YouTube AI Manager installed!');
  }
});

console.log('YouTube AI Manager - Service Worker loaded');
