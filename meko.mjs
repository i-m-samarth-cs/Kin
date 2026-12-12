import { readFileSync } from 'node:fs';

const endpoint = 'https://mcp.mekodata.ai/mcp';
const apiKey = process.env.MEKO_API_KEY ||
  (process.env.MEKO_KEY_FILE && readFileSync(process.env.MEKO_KEY_FILE, 'utf8').match(/mko_tkn_[\w-]+/)?.[0]);
export const datapack = process.env.MEKO_DATAPACK_ID;

export async function connect(scope = datapack) {
  if (!apiKey || !scope) throw new Error('Set MEKO_KEY_FILE and MEKO_DATAPACK_ID in .env');
  const headers = {
    Authorization: 'Bearer ' + apiKey,
    Accept: 'application/json, text/event-stream',
    'Content-Type': 'application/json',
    'User-Agent': 'Kin-MCP/1.0'
  };
  let id = 0;
  async function request(method, params, notification = false) {
    const payload = { jsonrpc: '2.0', method, params };
    if (!notification) payload.id = ++id;
    const response = await fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000)
    });
    if (!response.ok) throw new Error('Meko returned HTTP ' + response.status);
    const session = response.headers.get('Mcp-Session-Id');
    if (session) headers['Mcp-Session-Id'] = session;
    if (notification) return;
    const body = await response.text();
    const events = body.split(/\r?\n/).filter(line => line.startsWith('data:'));
    const result = events.length
      ? events.map(line => JSON.parse(line.slice(5))).find(event => event.id === payload.id)
      : JSON.parse(body);
    if (result?.error || !result?.result) throw new Error('Meko MCP request failed: ' + method);
    return result.result;
  }
  const hello = await request('initialize', {
    protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'kin', version: '0.1.0' }
  });
  headers['MCP-Protocol-Version'] = hello.protocolVersion;
  await request('notifications/initialized', {}, true);
  return async (name, args) => {
    const response = await request('tools/call', { name, arguments: { ...args, datapack_id: scope } });
    if (response.isError) throw new Error('Meko tool failed: ' + name);
    const data = response.structuredContent ?? JSON.parse(response.content.find(item => item.type === 'text').text);
    if (data.error) throw new Error(name + ': ' + data.error);
    return data;
  };
}

export async function createFamilyDatapack(id) {
  const call = await connect();
  const thread = await call('conversation_create', {
    agent_id: 'kin-setup', session_id: 'kin-provision-' + id, title: 'Kin family setup'
  });
  const pack = await call('datapack_create', { conversation_id: thread.id, name: 'family-' + id });
  const packId = pack.datapack_id ?? pack.id;
  if (!packId || packId === datapack) throw new Error('Meko did not return a new family datapack');
  return packId;
}
