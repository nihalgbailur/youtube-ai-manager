// Eurial AI Service - REST API wrapper for Chrome Extension
// Uses the Eurial API endpoint (OpenAI-compatible)

const EURI_API_URL = 'https://api.euron.one/api/v1/euri/chat/completions';

export class EuriAI {
    constructor(apiKey) {
        this.apiKey = apiKey;
        this.model = 'gpt-4.1-nano'; // Default model from Eurial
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
                messages: [
                    { role: 'user', content: prompt }
                ],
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

    async analyzeChannels(channels) {
        const prompt = `Analyze these YouTube channels for subscription management.
For each channel, provide recommendation: "keep", "occasional", or "unsubscribe".

Channels:
${channels.map(c => `- ${c.name}: Watched ${c.watchedCount}/${c.totalVideos} videos, last watched ${c.lastWatched}`).join('\n')}

Respond in JSON format:
{"recommendations": [{"channelId": "...", "recommendation": "...", "reason": "..."}]}`;

        const response = await this.chat(prompt, { maxTokens: 1000 });
        try {
            return JSON.parse(response);
        } catch {
            return { recommendations: [] };
        }
    }

    async categorizeVideos(videos) {
        const prompt = `Categorize these YouTube videos into themed playlists:

${videos.map(v => `- "${v.title}" by ${v.channel}`).join('\n')}

Create logical groupings based on topics.

Respond in JSON format:
{"categories": [{"name": "...", "videos": [...]}]}`;

        const response = await this.chat(prompt, { maxTokens: 1000 });
        try {
            return JSON.parse(response);
        } catch {
            return { categories: [] };
        }
    }

    async getVideoKeyPoints(title, description, transcript = '') {
        const prompt = `Extract key points from this YouTube video:

Title: ${title}
Description: ${description?.slice(0, 500)}
${transcript ? `Transcript: ${transcript.slice(0, 2000)}` : ''}

Provide:
1. 3-5 main topics/key points
2. Estimated actual content start time (if detectable)
3. Quality assessment

Respond in JSON format:
{"keyPoints": [...], "contentStartTime": "0:00", "quality": "high/medium/low"}`;

        const response = await this.chat(prompt, { maxTokens: 500 });
        try {
            return JSON.parse(response);
        } catch {
            return { keyPoints: [], contentStartTime: '0:00', quality: 'medium' };
        }
    }
}

export default EuriAI;
