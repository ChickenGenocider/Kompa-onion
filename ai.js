// Talks to whichever AI the person picked. Knows nothing about windows, so it can be tested alone.
const { default: Anthropic } = require('@anthropic-ai/sdk');

// Everything except Claude speaks the same "chat completions" format, so one function covers them all.
const SERVICES = {
  claude: { label: 'Claude', base: 'https://api.anthropic.com', needsKey: true, model: 'claude-opus-5-6', keyPage: 'https://platform.claude.com/settings/keys' },
  gemini: { label: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', needsKey: true, keyPage: 'https://aistudio.google.com/apikey' },
  openrouter: { label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', needsKey: true, list: '?input_modalities=image&limit=1000', keyPage: 'https://openrouter.ai/keys' },
  online: { label: 'Other online service', base: '', ownBase: true },
  local: { label: 'On this computer', base: 'http://localhost:11434/v1', ownBase: true, local: true },
};

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

// Screenshots and keys only travel encrypted, unless they never leave this computer.
const cleanBase = (service, base) => {
  let u;
  try { u = new URL(String(base).trim()); } catch { throw new Error('That address does not look right. It should start with https:// and usually ends in /v1.'); }
  const here = LOCAL_HOSTS.includes(u.hostname);
  if (SERVICES[service].local && !here) throw new Error('"On this computer" needs a localhost address. Use "Other online service" for anything else.');
  if (u.protocol !== 'https:' && !(here && u.protocol === 'http:')) throw new Error('Online addresses must start with https://');
  return (u.origin + u.pathname).replace(/\/+$/, '');
};

const explain = (status, detail, { service, model, base }) => {
  const name = SERVICES[service].label;
  if (status === 401 || status === 403) return `${name} did not accept the key. Check it in Settings > AI.`;
  if (status === 402) return `${name} says the account is out of credit.`;
  if (status === 404) return `${name} could not find ${model ? `the model "${model}"` : base}. Check it in Settings > AI.`;
  if (status === 429) return `${name} says too many requests or no quota left. Try again in a bit.`;
  if (status) return `${name} answered with an error (${status}). ${detail || ''}`.trim();
  if (SERVICES[service].local) return `Nothing is answering at ${base}. Is Ollama or LM Studio running?`;
  return `Could not reach ${name}. Check the internet connection.`;
};

const post = async (conf, path, body, signal) => {
  let r;
  try {
    r = await fetch(conf.base + path, {
      method: body ? 'POST' : 'GET', signal,
      headers: { ...(body && { 'content-type': 'application/json' }), ...(conf.key && { authorization: `Bearer ${conf.key}` }) },
      body: body && JSON.stringify(body),
    });
  } catch (e) { if (signal?.aborted) throw e; throw new Error(explain(0, '', conf)); }
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!r.ok || data?.error) {
    // Gemini wraps its error in a list
    const err = (Array.isArray(data) ? data[0] : data)?.error;
    throw new Error(explain(r.ok ? Number(err?.code) || 500 : r.status, String(err?.message ?? err ?? '').slice(0, 300), conf));
  }
  if (!data) throw new Error(`${SERVICES[conf.service].label} sent back something that is not an answer. Check the address in Settings > AI.`);
  return data;
};

const claude = conf => new Anthropic({ apiKey: conf.key, authToken: null, baseURL: conf.base });
const claudeError = (e, conf, signal) => {
  if (signal?.aborted || !(e instanceof Anthropic.APIError)) return e;
  return new Error(explain(e.status, e.error?.error?.message || '', conf));
};

// conf: { service, base, key, model }. image: base64 JPEG, or nothing for a text question.
const ask = async (conf, { system, text, image }, signal) => {
  if (conf.service === 'claude') {
    const content = [{ type: 'text', text }];
    if (image) content.unshift({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
    let r;
    try {
      r = await claude(conf).messages.create({ model: conf.model, max_tokens: 16000, system, messages: [{ role: 'user', content }] }, { signal });
    } catch (e) { throw claudeError(e, conf, signal); }
    if (r.stop_reason === 'refusal') throw new Error('Claude declined to answer this one.');
    return finish(r.content.filter(b => b.type === 'text').map(b => b.text).join(''));
  }
  const content = image ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }] : text;
  const r = await post(conf, '/chat/completions', { model: conf.model, messages: [{ role: 'system', content: system }, { role: 'user', content }] }, signal);
  return finish(r.choices?.[0]?.message?.content);
};

// Some open models print their private reasoning first.
const finish = text => {
  const t = String(text ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!t) throw new Error('The answer came back empty. Try again, or try another model.');
  return t;
};

const models = async (conf, signal) => {
  if (conf.service === 'claude') {
    const ids = [];
    try { for await (const m of claude(conf).models.list({}, { signal })) ids.push(m.id); } catch (e) { throw claudeError(e, conf, signal); }
    return ids;
  }
  const r = await post(conf, '/models' + (SERVICES[conf.service].list || ''), null, signal);
  return (r.data || []).map(m => String(m.id).replace(/^models\//, '')).sort();
};

module.exports = { SERVICES, ask, models, cleanBase };
