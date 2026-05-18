const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');

admin.initializeApp();
const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');

function setCors(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function buildSystemPrompt(context) {
  return `You are the AI Business Suit enterprise automation agent. Analyze CRM, HRMS, PMS, billing and analytics data. Be concise, practical and action-oriented. Current business context JSON: ${JSON.stringify(context || {})}`;
}

exports.aiAgent = onRequest({ secrets: [OPENAI_API_KEY], cors: true }, async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

  try {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!idToken) return res.status(401).json({ error: 'Missing Firebase auth token' });
    await admin.auth().verifyIdToken(idToken);

    const prompt = String(req.body.prompt || '').trim();
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY.value()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.35,
        messages: [
          { role: 'system', content: buildSystemPrompt(req.body.context) },
          { role: 'user', content: prompt }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || 'OpenAI request failed' });
    return res.json({ reply: data.choices?.[0]?.message?.content || 'No AI response returned.' });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'AI function error' });
  }
});
