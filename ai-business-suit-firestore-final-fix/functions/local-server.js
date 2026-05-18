require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors({ origin: true }));
app.use(express.json({ limit: '1mb' }));

function buildSystemPrompt(context) {
  return `You are the AI Business Suit enterprise automation agent. Analyze CRM, HRMS, PMS, billing and analytics data. Be concise, practical and action-oriented. Current business context JSON: ${JSON.stringify(context || {})}`;
}

app.post('/api/ai', async (req, res) => {
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'OPENAI_API_KEY missing in functions/.env' });
    const prompt = String(req.body.prompt || '').trim();
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0.35,
        messages: [
          { role: 'system', content: buildSystemPrompt(req.body.context) },
          { role: 'user', content: prompt }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || 'OpenAI request failed' });
    res.json({ reply: data.choices?.[0]?.message?.content || 'No AI response returned.' });
  } catch (error) {
    res.status(500).json({ error: error.message || 'AI server error' });
  }
});

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'AI Business Suit local AI backend' }));

const port = process.env.PORT || 8787;
app.listen(port, () => console.log(`AI backend running at http://localhost:${port}/api/ai`));
