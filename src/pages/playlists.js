// AI Playlists Page Logic

class PlaylistManager {
    constructor() {
        this.playlists = [];
        this.init();
    }

    async init() {
        this.bindElements();
        this.bindEvents();
        await this.loadPlaylists();
    }

    bindElements() {
        this.playlistGrid = document.getElementById('playlistGrid');
        this.loadingState = document.getElementById('loadingState');
        this.emptyState = document.getElementById('emptyState');
        this.generateBtn = document.getElementById('generateBtn');
        this.emptyGenerateBtn = document.getElementById('emptyGenerateBtn');
    }

    bindEvents() {
        this.generateBtn.addEventListener('click', () => this.generatePlaylists());
        this.emptyGenerateBtn?.addEventListener('click', () => this.generatePlaylists());
    }

    async loadPlaylists() {
        try {
            const response = await this.sendMessage({ action: 'getCachedData', key: 'aiPlaylists' });

            if (response.success && response.data?.length > 0) {
                this.playlists = response.data;
                this.renderPlaylists();
                this.loadingState.style.display = 'none';
            } else {
                this.loadingState.style.display = 'none';
                this.emptyState.style.display = 'block';
            }
        } catch (error) {
            console.error('Failed to load playlists:', error);
            this.loadingState.style.display = 'none';
            this.emptyState.style.display = 'block';
        }
    }

    async generatePlaylists() {
        this.generateBtn.disabled = true;
        this.generateBtn.textContent = 'Generating...';
        this.emptyState.style.display = 'none';
        this.loadingState.style.display = 'block';

        try {
            // Get watch history
            const historyResponse = await this.sendMessage({ action: 'getCachedData', key: 'watchHistory' });

            if (!historyResponse.success || !historyResponse.data?.length) {
                alert('No watch history found. Please visit YouTube History page to sync your data.');
                throw new Error('No watch history');
            }

            // Generate playlists using AI
            const response = await this.sendMessage({
                action: 'generatePlaylists',
                data: { videos: historyResponse.data }
            });

            if (response.success && response.data?.playlists) {
                this.playlists = response.data.playlists.map((p, i) => ({
                    playlistId: `ai-${Date.now()}-${i}`,
                    ...p,
                    createdAt: new Date().toISOString(),
                    thumbnails: historyResponse.data
                        .filter(v => p.videos?.includes(v.title))
                        .slice(0, 4)
                        .map(v => v.thumbnail)
                }));

                // Save to cache
                await this.sendMessage({
                    action: 'setCachedData',
                    key: 'aiPlaylists',
                    data: this.playlists,
                    ttl: 7 * 24 * 60 * 60 * 1000
                });

                this.renderPlaylists();
            }
        } catch (error) {
            console.error('Generation failed:', error);
            this.emptyState.style.display = 'block';
        }

        this.loadingState.style.display = 'none';
        this.generateBtn.disabled = false;
        this.generateBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
      </svg>
      Generate New Playlists
    `;
    }

    renderPlaylists() {
        if (this.playlists.length === 0) {
            this.emptyState.style.display = 'block';
            return;
        }

        this.emptyState.style.display = 'none';
        this.playlistGrid.innerHTML = this.playlists.map(playlist => `
      <div class="playlist-card" data-playlist-id="${playlist.playlistId}">
        <div class="playlist-thumbnail ${playlist.thumbnails?.length > 1 ? 'multi' : ''}">
          ${(playlist.thumbnails || []).slice(0, 4).map(t => `<img src="${t}" alt="">`).join('') || '<div style="background: var(--bg-tertiary); width: 100%; height: 100%;"></div>'}
          <span class="playlist-count">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M4 10h12v2H4zm0-4h12v2H4zm0 8h8v2H4zm10 0v6l5-3z"/>
            </svg>
            ${playlist.videos?.length || 0} videos
          </span>
        </div>
        <div class="playlist-content">
          <span class="playlist-category">${playlist.category || 'Mixed'}</span>
          <h3 class="playlist-title">${playlist.name}</h3>
          <p class="playlist-description">${playlist.description || 'AI-generated playlist'}</p>
          <div class="playlist-meta">
            <span>Created ${new Date(playlist.createdAt).toLocaleDateString()}</span>
          </div>
          <div class="playlist-actions">
            <button class="btn btn-primary play-btn">▶ Play All</button>
            <button class="btn btn-ghost delete-btn">Delete</button>
          </div>
        </div>
      </div>
    `).join('');

        // Add create card
        this.playlistGrid.innerHTML += `
      <div class="create-playlist-card" onclick="document.getElementById('generateBtn').click()">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="#666">
          <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
        </svg>
        <h3>Generate More Playlists</h3>
        <p>AI will analyze your watch history</p>
      </div>
    `;

        // Bind events
        this.playlistGrid.querySelectorAll('.playlist-card:not(.create-playlist-card)').forEach(card => {
            card.querySelector('.delete-btn')?.addEventListener('click', () => {
                this.deletePlaylist(card.dataset.playlistId);
            });
        });
    }

    async deletePlaylist(playlistId) {
        this.playlists = this.playlists.filter(p => p.playlistId !== playlistId);

        await this.sendMessage({
            action: 'setCachedData',
            key: 'aiPlaylists',
            data: this.playlists,
            ttl: 7 * 24 * 60 * 60 * 1000
        });

        this.renderPlaylists();
    }

    sendMessage(message) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(message, response => {
                if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
                else resolve(response || { success: false });
            });
        });
    }
}

document.addEventListener('DOMContentLoaded', () => new PlaylistManager());
