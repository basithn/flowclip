// Asks Anthropic or OpenAI to draft a flow in the flowclip Markdown format.
'use strict';
const fs = require('fs');
const path = require('path');

const { CONFIG } = require('./paths');

const PLACEHOLDER = /^PASTE_YOUR_/;

function promptTemplate() {
  return fs.readFileSync(path.join(__dirname, '..', '..', 'samples', 'ai-prompt.txt'), 'utf8');
}

function buildPrompt(concept, layout) {
  const tpl = promptTemplate();
  const want = layout === 'sequence' ? 'Use layout: sequence.' : layout === 'tree' ? 'Use layout: tree.' : 'Choose the layout that fits the topic best.';
  return tpl.replace('<<TOPIC>>', concept.trim()).replace('<<LAYOUT_HINT>>', want);
}

function resolveKey(cfg) {
  const provider = (process.env.FLOWCLIP_PROVIDER || cfg.ai.provider || 'anthropic').toLowerCase();
  const p = cfg.ai[provider];
  if (!p) throw new Error(`Unknown AI provider "${provider}" in config.json (use "anthropic" or "openai").`);
  const envKey = provider === 'anthropic' ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY;
  const key = envKey || p.apiKey;
  if (!key || PLACEHOLDER.test(key)) {
    throw new Error(`No ${provider} API key. Open ${CONFIG} and replace ${p.apiKey || 'the apiKey value'} with your key.`);
  }
  return { provider, key, model: p.model, baseUrl: p.baseUrl };
}

async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = null; }
  if (!res.ok) {
    const msg = json && (json.error?.message || json.message) || text.slice(0, 300);
    throw new Error(`${res.status} ${res.statusText}: ${msg}`);
  }
  return json;
}

async function generate(cfg, concept, layout, previous, feedback) {
  const { provider, key, model, baseUrl } = resolveKey(cfg);
  const messages = [{ role: 'user', content: buildPrompt(concept, layout) }];
  if (previous && feedback) {
    messages.push({ role: 'assistant', content: previous });
    messages.push({ role: 'user', content: `Revise the flow with this feedback, keep the same format, and reply with the full revised flow only:\n${feedback}` });
  }
  if (provider === 'anthropic') {
    const json = await post((baseUrl || 'https://api.anthropic.com') + '/v1/messages',
      { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      { model, max_tokens: 2500, messages });
    return (json.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  }
  const json = await post((baseUrl || 'https://api.openai.com') + '/v1/chat/completions',
    { authorization: `Bearer ${key}` },
    { model, messages });
  return (json.choices?.[0]?.message?.content || '').trim();
}

module.exports = { generate, buildPrompt, resolveKey };
