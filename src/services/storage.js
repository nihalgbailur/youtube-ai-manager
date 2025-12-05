// Storage Service - IndexedDB + Chrome Storage wrapper
// Handles caching and persistent storage for the extension

const DB_NAME = 'YouTubeAIManager';
const DB_VERSION = 1;

export class Storage {
    constructor() {
        this.db = null;
        this.initDB();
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

                // Channels store - for subscription data
                if (!db.objectStoreNames.contains('channels')) {
                    const channelsStore = db.createObjectStore('channels', { keyPath: 'channelId' });
                    channelsStore.createIndex('name', 'name', { unique: false });
                    channelsStore.createIndex('lastWatched', 'lastWatched', { unique: false });
                }

                // Videos store - for watch history and video analysis
                if (!db.objectStoreNames.contains('videos')) {
                    const videosStore = db.createObjectStore('videos', { keyPath: 'videoId' });
                    videosStore.createIndex('channelId', 'channelId', { unique: false });
                    videosStore.createIndex('watchedAt', 'watchedAt', { unique: false });
                }

                // Playlists store - for AI-generated playlists
                if (!db.objectStoreNames.contains('playlists')) {
                    db.createObjectStore('playlists', { keyPath: 'playlistId' });
                }

                // Cache store - for temporary data with TTL
                if (!db.objectStoreNames.contains('cache')) {
                    const cacheStore = db.createObjectStore('cache', { keyPath: 'key' });
                    cacheStore.createIndex('expiresAt', 'expiresAt', { unique: false });
                }
            };
        });
    }

    async ensureDB() {
        if (!this.db) {
            await this.initDB();
        }
        return this.db;
    }

    // Generic get/set for cache with TTL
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

    async set(key, data, ttlMs = 7 * 24 * 60 * 60 * 1000) { // Default 7 days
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

    // Channel operations
    async saveChannel(channel) {
        const db = await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['channels'], 'readwrite');
            const store = transaction.objectStore('channels');
            const request = store.put(channel);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve();
        });
    }

    async getChannels() {
        const db = await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['channels'], 'readonly');
            const store = transaction.objectStore('channels');
            const request = store.getAll();

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result || []);
        });
    }

    async deleteChannel(channelId) {
        const db = await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['channels'], 'readwrite');
            const store = transaction.objectStore('channels');
            const request = store.delete(channelId);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve();
        });
    }

    // Video operations
    async saveVideo(video) {
        const db = await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['videos'], 'readwrite');
            const store = transaction.objectStore('videos');
            const request = store.put({ ...video, watchedAt: Date.now() });

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve();
        });
    }

    async getVideosByChannel(channelId) {
        const db = await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['videos'], 'readonly');
            const store = transaction.objectStore('videos');
            const index = store.index('channelId');
            const request = index.getAll(channelId);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result || []);
        });
    }

    async getWatchHistory(limit = 100) {
        const db = await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['videos'], 'readonly');
            const store = transaction.objectStore('videos');
            const index = store.index('watchedAt');
            const request = index.openCursor(null, 'prev');
            const results = [];

            request.onerror = () => reject(request.error);
            request.onsuccess = (event) => {
                const cursor = event.target.result;
                if (cursor && results.length < limit) {
                    results.push(cursor.value);
                    cursor.continue();
                } else {
                    resolve(results);
                }
            };
        });
    }

    // Playlist operations
    async savePlaylists(playlists) {
        const db = await this.ensureDB();
        const transaction = db.transaction(['playlists'], 'readwrite');
        const store = transaction.objectStore('playlists');

        for (const playlist of playlists) {
            store.put(playlist);
        }

        return new Promise((resolve, reject) => {
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
        });
    }

    async getPlaylists() {
        const db = await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['playlists'], 'readonly');
            const store = transaction.objectStore('playlists');
            const request = store.getAll();

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result || []);
        });
    }

    // Settings (Chrome Storage)
    async getSettings() {
        return new Promise((resolve) => {
            chrome.storage.sync.get({
                apiKey: '',
                feedMode: 'default',
                qualityThreshold: 6,
                showHoverAnalysis: true,
                autoHideClickbait: false,
                theme: 'dark'
            }, (settings) => {
                resolve(settings);
            });
        });
    }

    async saveSettings(settings) {
        return new Promise((resolve) => {
            chrome.storage.sync.set(settings, () => {
                resolve();
            });
        });
    }

    // Clear all data
    async clearAll() {
        const db = await this.ensureDB();
        const stores = ['channels', 'videos', 'playlists', 'cache'];

        for (const storeName of stores) {
            const transaction = db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            store.clear();
        }
    }
}

export default Storage;
