// YouTube AI Manager - Popup Script
// Handles popup UI interactions and communicates with background script

class PopupManager {
    constructor() {
        this.init();
    }

    async init() {
        this.bindElements();
        this.bindEvents();
        await this.loadSettings();
        await this.loadStats();
        this.updateFeedModeUI();
    }

    bindElements() {
        // Stats
        this.subCount = document.getElementById('subCount');
        this.watchLaterCount = document.getElementById('watchLaterCount');
        this.playlistCount = document.getElementById('playlistCount');

        // Actions
        this.openDashboardBtn = document.getElementById('openDashboard');
        this.openWatchLaterBtn = document.getElementById('openWatchLater');
        this.openPlaylistsBtn = document.getElementById('openPlaylists');

        // Feed Mode
        this.modeButtons = document.querySelectorAll('.mode-btn');

        // Settings
        this.settingsBtn = document.getElementById('settingsBtn');
        this.settingsPanel = document.getElementById('settingsPanel');
        this.closeSettingsBtn = document.getElementById('closeSettings');
        this.saveSettingsBtn = document.getElementById('saveSettings');
        this.apiKeyInput = document.getElementById('apiKey');
        this.toggleApiKeyBtn = document.getElementById('toggleApiKey');
        this.testApiKeyBtn = document.getElementById('testApiKey');
        this.apiKeyStatus = document.getElementById('apiKeyStatus');
        this.qualityThresholdInput = document.getElementById('qualityThreshold');
        this.thresholdValue = document.getElementById('thresholdValue');
        this.showHoverAnalysisInput = document.getElementById('showHoverAnalysis');
        this.autoHideClickbaitInput = document.getElementById('autoHideClickbait');

        // Status
        this.statusText = document.getElementById('statusText');
    }

    bindEvents() {
        // Action buttons
        this.openDashboardBtn.addEventListener('click', () => this.openPage('dashboard'));
        this.openWatchLaterBtn.addEventListener('click', () => this.openPage('watch-later'));
        this.openPlaylistsBtn.addEventListener('click', () => this.openPage('playlists'));

        // Feed mode buttons
        this.modeButtons.forEach(btn => {
            btn.addEventListener('click', () => this.setFeedMode(btn.dataset.mode));
        });

        // Settings
        this.settingsBtn.addEventListener('click', () => this.toggleSettings(true));
        this.closeSettingsBtn.addEventListener('click', () => this.toggleSettings(false));
        this.saveSettingsBtn.addEventListener('click', () => this.saveSettings());

        // API Key security
        this.toggleApiKeyBtn.addEventListener('click', () => this.toggleApiKeyVisibility());
        this.testApiKeyBtn.addEventListener('click', () => this.testApiKey());

        // Threshold slider
        this.qualityThresholdInput.addEventListener('input', (e) => {
            this.thresholdValue.textContent = e.target.value;
        });
    }

    toggleApiKeyVisibility() {
        const isPassword = this.apiKeyInput.type === 'password';
        this.apiKeyInput.type = isPassword ? 'text' : 'password';
        this.toggleApiKeyBtn.textContent = isPassword ? '🙈' : '👁️';
    }

    async testApiKey() {
        const apiKey = this.apiKeyInput.value.trim();

        if (!apiKey) {
            this.showApiKeyStatus('error', '❌ Please enter an API key first');
            return;
        }

        this.testApiKeyBtn.disabled = true;
        this.showApiKeyStatus('testing', '🔄 Testing connection...');

        try {
            const response = await fetch('https://api.euron.one/api/v1/euri/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: 'gpt-4.1-nano',
                    messages: [{ role: 'user', content: 'Hi' }],
                    max_tokens: 5
                })
            });

            if (response.ok) {
                this.showApiKeyStatus('success', '✅ API key is valid!');
            } else if (response.status === 401) {
                this.showApiKeyStatus('error', '❌ Invalid API key');
            } else {
                this.showApiKeyStatus('error', `❌ Error: ${response.status}`);
            }
        } catch (error) {
            this.showApiKeyStatus('error', '❌ Connection failed');
        }

        this.testApiKeyBtn.disabled = false;
    }

    showApiKeyStatus(type, message) {
        this.apiKeyStatus.className = `api-key-status ${type}`;
        this.apiKeyStatus.textContent = message;

        // Hide after 5 seconds for success
        if (type === 'success') {
            setTimeout(() => {
                this.apiKeyStatus.className = 'api-key-status';
            }, 5000);
        }
    }

    async loadSettings() {
        try {
            const response = await this.sendMessage({ action: 'getSettings' });
            if (response.success) {
                const settings = response.data;
                this.apiKeyInput.value = settings.apiKey || '';
                this.qualityThresholdInput.value = settings.qualityThreshold || 6;
                this.thresholdValue.textContent = settings.qualityThreshold || 6;
                this.showHoverAnalysisInput.checked = settings.showHoverAnalysis !== false;
                this.autoHideClickbaitInput.checked = settings.autoHideClickbait === true;
                this.currentFeedMode = settings.feedMode || 'default';
            }
        } catch (error) {
            console.error('Failed to load settings:', error);
        }
    }

    async loadStats() {
        try {
            // Get cached stats or fetch new ones
            const response = await this.sendMessage({ action: 'getCachedData', key: 'stats' });
            if (response.success && response.data) {
                this.updateStats(response.data);
            } else {
                // Show loading state
                this.setStatus('Loading stats...');
                // Stats will be populated when user opens YouTube
            }
        } catch (error) {
            console.error('Failed to load stats:', error);
        }
    }

    updateStats(stats) {
        if (stats.subscriptions !== undefined) {
            this.subCount.textContent = stats.subscriptions;
        }
        if (stats.watchLater !== undefined) {
            this.watchLaterCount.textContent = stats.watchLater;
        }
        if (stats.playlists !== undefined) {
            this.playlistCount.textContent = stats.playlists;
        }
    }

    updateFeedModeUI() {
        this.modeButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === this.currentFeedMode);
        });
    }

    async setFeedMode(mode) {
        this.currentFeedMode = mode;
        this.updateFeedModeUI();

        // Save to storage
        await this.sendMessage({
            action: 'saveSettings',
            data: { feedMode: mode }
        });

        // Notify content script of mode change
        const tabs = await chrome.tabs.query({ url: '*://www.youtube.com/*' });
        tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, { action: 'setFeedMode', mode });
        });

        this.setStatus(`Feed mode: ${mode}`);
    }

    openPage(page) {
        chrome.tabs.create({
            url: chrome.runtime.getURL(`src/pages/${page}.html`)
        });
        window.close();
    }

    toggleSettings(show) {
        this.settingsPanel.classList.toggle('active', show);
    }

    async saveSettings() {
        const settings = {
            apiKey: this.apiKeyInput.value,
            qualityThreshold: parseInt(this.qualityThresholdInput.value),
            showHoverAnalysis: this.showHoverAnalysisInput.checked,
            autoHideClickbait: this.autoHideClickbaitInput.checked
        };

        try {
            await this.sendMessage({ action: 'saveSettings', data: settings });
            this.setStatus('Settings saved!');
            this.toggleSettings(false);

            // Notify content scripts
            const tabs = await chrome.tabs.query({ url: '*://www.youtube.com/*' });
            tabs.forEach(tab => {
                chrome.tabs.sendMessage(tab.id, { action: 'settingsUpdated', settings });
            });
        } catch (error) {
            console.error('Failed to save settings:', error);
            this.setStatus('Failed to save settings');
        }
    }

    setStatus(text) {
        this.statusText.textContent = text;
        // Reset to 'Ready' after 3 seconds
        setTimeout(() => {
            this.statusText.textContent = 'Ready';
        }, 3000);
    }

    sendMessage(message) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(message, response => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                } else {
                    resolve(response);
                }
            });
        });
    }
}

// Initialize popup
document.addEventListener('DOMContentLoaded', () => {
    new PopupManager();
});
