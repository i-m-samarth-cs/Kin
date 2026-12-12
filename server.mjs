import { createServer } from 'node:http';
import { randomUUID, randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { connect } from './meko.mjs';
import { InputError, authenticate, createFamily, getUser, invite, join, profile, signOut } from './accounts.mjs';

const html = readFileSync(new URL('./index.html', import.meta.url));
const assets = new Map([
  ['/kin-icon.png', ['image/png', readFileSync(new URL('./kin-icon.png', import.meta.url))]],
  ['/style.css', ['text/css; charset=utf-8', readFileSync(new URL('./style.css', import.meta.url))]],
  ['/app.js', ['text/javascript; charset=utf-8', readFileSync(new URL('./app.js', import.meta.url))]]
]);
const pages = new Set(['/', '/signin', '/signup', '/app', '/demo', '/terms', '/privacy']);
const demoEnabled = process.env.KIN_ENABLE_DEMO === '1' && process.env.NODE_ENV !== 'production';
if (process.env.VERCEL && !process.env.KIN_SIGNING_SECRET) throw new Error('Set KIN_SIGNING_SECRET in Vercel.');
const secret = process.env.KIN_SIGNING_SECRET || randomBytes(32);
const members = new Map([['daughter', 'Maya Rao'], ['son', 'Arjun Rao']]);
const sign = data => createHmac('sha256', secret).update(data).digest();
const agent_id = 'kin-chat-demo';
const authAttempts = new Map();
const authWindow = 15 * 60 * 1000;

function allowAuth(request, body, path) {
  const now = Date.now();
  for (const [key, limit] of authAttempts) {
    if (limit.until <= now) authAttempts.delete(key);
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
  // The socket address is trusted. A reverse proxy should also enforce its own ingress limits.
  const key = path + ':' + request.socket.remoteAddress + ':' + (path === '/api/signup' ? '' : email);
  const limit = authAttempts.get(key) ?? { count: 0, until: now + authWindow };
  if (limit.count >= (path === '/api/signup' ? 12 : 10) || authAttempts.size > 5000) return false;
  limit.count++;
  authAttempts.set(key, limit);
  return true;
}

function proposal(text, member, session) {
  const data = Buffer.from(JSON.stringify({ text, member, session, expires: Date.now() + 600000 })).toString('base64url');
  return data + '.' + sign(data).toString('base64url');
}

function confirm(token, member, session) {
  const [data, mac] = String(token).split('.');
  const actual = Buffer.from(mac || '', 'base64url');
  if (!data || actual.length !== 32 || !timingSafeEqual(actual, sign(data))) return null;
  const entry = JSON.parse(Buffer.from(data, 'base64url').toString());
  return entry.session === session && entry.member === member && entry.expires > Date.now() ? entry.text : null;
}

function evidence(found) {
  const results = found.results ?? {};
  return [
    ...(results.memory ?? []).map(item => ({
      type: 'Memory', id: item.memory_id ?? item.id, text: item.memory ?? item.text ?? item.content, score: item.score
    })).filter(item => /^Confirmed (?:synthetic )?care note by /.test(item.text)),
    ...(results.knowledge_base ?? []).map(item => ({
      type: 'Document', id: item.document_id ?? item.id, text: item.content ?? item.text, score: item.score
    })),
    ...(results.conversation?.hits ?? []).map(item => ({
      type: 'Conversation', id: item.message_id,
      text: item.content?.split('\n\n')[0], score: item.rerank_score
    })).filter(item => item.text?.startsWith('Synthetic demo.') || item.text?.startsWith('Confirmed: '))
  ].filter(item => item.id && typeof item.text === 'string' && item.text.trim());
}

const topics = [
  { name: 'appointments', terms: /\b(?:appointments?|follow[ -]?ups?|check[ -]?ups?|(?:clinic|doctor|cardiology) visits?|scheduled visits?)\b/i },
  { name: 'medication', terms: /\b(?:tablets?|medicines?|medications?|doses?|pills?|refills?|prescriptions?)\b/i },
  { name: 'symptoms', terms: /\b(?:symptoms?|dizz(?:y|iness)|nausea|swelling|pain|fever|headaches?)\b/i }
];
const genericWords = new Set('about after again before could does family from happened have know might more most mom mother next note please recall record reported said shared should show tell that their them then there these thing this today update updates want were what when where which will with would yesterday'.split(' '));

function describeSource(item) {
  const note = item.text.match(/^Confirmed (?:synthetic )?care note by (.+?) at (\d{4}-\d{2}-\d{2})\S* \(source conversation [^)]+\):\s*([\s\S]+)$/);
  if (note) return { ...item, author: note[1], date: note[2], excerpt: note[3] };
  const excerpt = item.text.replace(/^(?:Synthetic demo\.\s*|Confirmed:\s*)/, '');
  return { ...item, excerpt };
}

function recall(message, candidates) {
  const topic = topics.find(item => item.terms.test(message));
  const words = (message.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter(word => !genericWords.has(word));
  const relevant = candidates.map(describeSource).filter(source => {
    if (topic) return topic.terms.test(source.excerpt);
    return words.some(word => new RegExp('\\b' + word + '\\b', 'i').test(source.excerpt + ' ' + (source.author ?? '')));
  });
  const used = [];
  for (const item of relevant) {
    if (used.some(source => source.excerpt.toLowerCase() === item.excerpt.toLowerCase())) continue;
    used.push(item);
    if (used.length === 3) break;
  }
  const appointment = topic?.name === 'appointments';
  const interaction = /(?:take|taken|taking|combine|mix).*?\b(?:with|together)\b|\b(?:interact|interaction)\b/i.test(message);
  const primary = used[0];
  let reply;
  if (interaction) {
    const observation = primary ? '\n\nThe family update says: “' + primary.excerpt + '”' : '';
    reply = 'Ask the prescribing clinician or pharmacist to confirm whether the medicines can be taken together.' + observation;
  } else if (primary) {
    const attribution = primary.author ? primary.author + ' shared' : 'The family record says';
    reply = used.length > 1 && appointment
      ? 'I found several appointment updates. Check the dates in the sources below to confirm which visit you mean.'
      : attribution + ': “' + primary.excerpt + '”';
  } else {
    reply = appointment
      ? 'I couldn’t find a saved appointment update. If you know the time, send it here and choose Save update.'
      : 'I couldn’t find a saved update about that. Try adding a name, date, or detail.';
  }
  return { reply, used, reason: used.length ? 'Kin found saved updates that matched your question.' : 'No retrieved update matched your question.' };
}

async function chat(body, user) {
  const { session, mode, token } = body;
  const member = user?.id ?? body.member;
  const author = user?.name ?? members.get(member);
  if (!author || typeof session !== 'string' || !/^[a-f0-9-]{36}$/.test(session)) return null;
  const confirmed = mode === 'confirm' ? confirm(token, member, session) : null;
  if (mode === 'confirm' && !confirmed) return null;
  const message = confirmed ?? (typeof body.text === 'string' ? body.text.trim() : '');
  if (!message || message.length > 1500) return null;
  const call = await connect(user?.datapack);
  const thread = await call('conversation_create', {
    agent_id, session_id: 'kin-' + member + '-' + session, title: 'Kin · ' + author
  });
  const scope = { conversation_id: thread.id, agent_id };
  const urgent = /chest pain|breathing difficulty|difficulty breathing|can't breathe|cannot breathe|face droop|slurred speech|stroke signs/i.test(message);
  const search = call('context_search', { ...scope, query: message, limit: 5 });
  const found = await (urgent ? search.catch(() => ({})) : search);
  const candidates = evidence(found);
  let used = [];
  let reply;
  let pending;
  let reason;
  if (urgent) {
    reply = 'Call emergency services now if these symptoms are happening.';
    reason = 'Urgent symptom wording triggered the emergency response.';
  } else if (/double (?:the |her |his |a )?dose|should .*?(?:increase|decrease|stop|skip|change).*?(?:dose|tablet|medication)/i.test(message)) {
    reply = 'Please confirm any dose change with the prescribing clinician or pharmacist.';
    reason = 'The message requested a medication change.';
  } else if (confirmed && user?.role !== 'viewer') {
    const now = new Date().toISOString();
    await call('memory_add', {
      ...scope, text: 'Confirmed care note by ' + author + ' at ' + now +
        ' (source conversation ' + thread.id + '): ' + confirmed
    });
    reply = 'Saved. Everyone in your family space can find this update.';
    reason = 'The member confirmed the proposed care note.';
  } else if (/["“”]\s*(?:or\s+)?ask\s*["“”]|\bor\s+ask\b.*\?/i.test(message)) {
    reply = 'Send one part at a time. To share the appointment, send just the appointment update. To look it up, send just the question.';
    reason = 'The message included both an example update and an example question.';
  } else if (user?.role !== 'viewer' && (mode === 'log' || (mode !== 'ask' &&
    !/\?|^(?:what|when|where|who|why|how|which|did|does|do|is|are|was|were|has|have|can|could|should|will|would|tell me|remind me|show me)\b/i.test(message)))) {
    pending = proposal(message, member, session);
    reply = 'Share this update with your family?';
    reason = 'Durable care notes require confirmation.';
  } else {
    ({ used, reply, reason } = recall(message, candidates));
  }
  const trace = {
    reason, match: found.match_quality ?? null,
    used, excluded: candidates.filter(item => !used.some(source => source.id === item.id && source.type === item.type))
      .map(({ type, id, score }) => ({ type, id, score })),
    modelInputTokens: 0
  };
  const result = await call('conversation_add_message', {
    ...scope, input: confirmed ? 'Confirmed: ' + confirmed : message, output: reply,
    seed: randomUUID(), metadata: JSON.stringify({ author, trace })
  });
  return { reply, pending, trace, messageId: result.message_id };
}

export async function handle(req, res, rewrittenPath) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  const path = rewrittenPath ?? req.url.split('?')[0];
  const asset = assets.get(path);
  if (req.method === 'GET' && asset) {
    res.writeHead(200, { 'Content-Type': asset[0] }).end(asset[1]);
    return;
  }
  if (req.method === 'GET' && pages.has(path) && (path !== '/demo' || demoEnabled)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (status, data) => res.writeHead(status).end(JSON.stringify(data));
  if (req.method === 'GET' && path === '/api/profile') {
    try { return send(200, { user: await profile(await getUser(req)), demo: demoEnabled }); }
    catch { return send(503, { error: 'Kin could not load your account. Try again in a moment.' }); }
  }
  if (req.method !== 'POST') return send(404, { error: 'Page not found.' });
  const publicHost = process.env.KIN_PUBLIC_HOST || req.headers.host;
  const origin = req.headers.origin;
  if (req.headers['sec-fetch-site'] === 'cross-site' ||
      (origin && origin !== 'https://' + publicHost &&
       (process.env.NODE_ENV === 'production' || origin !== 'http://' + publicHost))) {
    return send(403, { error: 'Open Kin directly to continue.' });
  }
  if (!req.headers['content-type']?.startsWith('application/json')) return send(415, { error: 'Expected a JSON request.' });
  try {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 16000) {
        res.writeHead(413).end(JSON.stringify({ error: 'Message is too large.' }));
        return;
      }
    }
    let body;
    try { body = JSON.parse(raw); } catch { return send(400, { error: 'This request could not be read.' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return send(400, { error: 'This request could not be read.' });
    if (path === '/api/signup' || path === '/api/signin') {
      if (!allowAuth(req, body, path)) return send(429, { error: 'Too many attempts. Please try again in 15 minutes.' });
      await authenticate(body, path === '/api/signup', res);
      return send(200, { ok: true });
    }
    if (path === '/api/signout') {
      await signOut(req, res);
      return send(200, { ok: true });
    }
    if (path === '/api/demo/chat' && demoEnabled) {
      const result = await chat(body);
      return send(result ? 200 : 400, result ?? { error: 'Enter a message or request a fresh confirmation.' });
    }
    const user = await getUser(req);
    if (!user) return send(401, { error: 'Sign in to continue.' });
    if (path === '/api/family') {
      await createFamily(user, body.name);
    } else if (path === '/api/join') {
      await join(user, body.code);
    } else if (path === '/api/invite') {
      return send(200, { code: await invite(user, body.role) });
    } else if (path === '/api/chat') {
      if (!user.family) return send(403, { error: 'Create or join a family first.' });
      if (user.role === 'viewer' && body.mode === 'confirm') return send(403, { error: 'Your invite gives you read-only access.' });
      const result = await chat(body, user);
      return send(result ? 200 : 400, result ?? { error: 'Enter a message or request a fresh confirmation.' });
    } else {
      return send(404, { error: 'Page not found.' });
    }
    return send(200, { ok: true });
  } catch (error) {
    if (error instanceof InputError) return send(400, { error: error.message });
    console.error(error.message);
    res.writeHead(502).end(JSON.stringify({ error: 'Kin couldn’t finish the request. Check the Meko connection and try again.' }));
  }
}

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 3040);
  createServer(handle).listen(port, process.env.HOST || '127.0.0.1', () => console.log('Kin is running on port ' + port));
}
