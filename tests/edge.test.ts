import { beforeEach, describe, expect, it, vi } from 'vitest';

const env: Record<string, string | undefined> = { ANTHROPIC_API_KEY: 'sk-ant-test' };
(globalThis as unknown as { Netlify: unknown }).Netlify = { env: { get: (k: string) => env[k] } };
const calls: { url: string; init?: RequestInit }[] = [];
let claudeReply: () => Response;

vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
  calls.push({ url, init });
  if (url.includes('/auth/v1/user')) {
    const auth = new Headers(init?.headers).get('authorization');
    return auth === 'Bearer good' ? Response.json({ email: 'duane@example.com' }) : new Response('{}', { status: 401 });
  }
  if (url.includes('youtube.com/oembed')) {
    return url.includes('deadvideo11') ? new Response('Not Found', { status: 404 }) : Response.json({ title: 'Grover Washington Jr. - Just The Two Of Us (Official Audio)', author_name: 'GroverVEVO' });
  }
  if (url.includes('api.anthropic.com')) return claudeReply();
  throw new Error(`unexpected ${url}`);
});

const { default: handler } = await import('../netlify/edge-functions/api');
const post = (path: string, body: unknown, token = 'good') =>
  handler(new Request(`https://pianobyduane.netlify.app${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }));

beforeEach(() => { calls.length = 0; env.ALLOWED_EMAILS = undefined; });

describe('edge api', () => {
  it('refuses callers who are not signed in, and accounts not on the allow-list', async () => {
    expect((await post('/api/draft', { title: 'x' }, 'bad')).status).toBe(401);
    env.ALLOWED_EMAILS = 'someone@else.com';
    expect((await post('/api/draft', { title: 'x' })).status).toBe(403);
    expect(calls.some((c) => c.url.includes('anthropic'))).toBe(false);
  });

  it('identifies a song from a YouTube link', async () => {
    claudeReply = () => Response.json({ content: [{ type: 'tool_use', input: { title: 'Just the Two of Us', artist: 'Grover Washington Jr. & Bill Withers', is_song: true } }] });
    const r = await post('/api/identify', { url: 'https://youtu.be/D6llpCStZG0?si=abc' });
    expect(await r.json()).toEqual({ youtube_id: 'D6llpCStZG0', video_title: 'Grover Washington Jr. - Just The Two Of Us (Official Audio)', channel: 'GroverVEVO', title: 'Just the Two of Us', artist: 'Grover Washington Jr. & Bill Withers', is_song: true });
    const claude = calls.find((c) => c.url.includes('anthropic'))!;
    expect(new Headers(claude.init!.headers).get('x-api-key')).toBe('sk-ant-test');
    expect(JSON.parse(String(claude.init!.body)).model).toBe('claude-haiku-5-5');
  });

  it('explains bad links and missing videos', async () => {
    expect((await post('/api/identify', { url: 'https://vimeo.com/1' })).status).toBe(400);
    const r = await post('/api/identify', { url: 'https://www.youtube.com/watch?v=deadvideo11' });
    expect(r.status).toBe(404);
    expect((await r.json()).error).toMatch(/private or removed/);
  });

  it('streams the chart draft straight through, with no lyrics asked for', async () => {
    claudeReply = () => new Response('event: message_stop\ndata: {"type":"message_stop"}\n\n', { headers: { 'content-type': 'text/event-stream' } });
    const r = await post('/api/draft', { title: 'Let It Be', artist: 'The Beatles' });
    expect(r.headers.get('content-type')).toBe('text/event-stream');
    expect(await r.text()).toContain('message_stop');
    const body = JSON.parse(String(calls.find((c) => c.url.includes('anthropic'))!.init!.body));
    expect(body.stream).toBe(true);
    expect(body.model).toBe('claude-sonnet-5-5');
    expect(body.tool_choice).toEqual({ type: 'tool', name: 'chord_chart' });
    expect(body.messages[0].content).toMatch(/Do not include any lyrics/);
  });

  it('falls back to another model when one is refused, and explains failures', async () => {
    const replies = [
      () => new Response('{"type":"error","error":{"type":"invalid_request_error","message":"model: claude-sonnet-5-5 is not available"}}', { status: 400 }),
      () => new Response('event: message_stop\ndata: {"type":"message_stop"}\n\n', { headers: { 'content-type': 'text/event-stream' } }),
    ];
    let n = 0;
    claudeReply = () => replies[Math.min(n++, 1)]();
    const ok = await post('/api/draft', { title: 'Let It Be' });
    expect(ok.status).toBe(200);
    const models = calls.filter((c) => c.url.includes('anthropic')).map((c) => JSON.parse(String(c.init!.body)).model);
    expect(models).toEqual(['claude-sonnet-5-5', 'claude-opus-5-5']);

    calls.length = 0;
    claudeReply = () => new Response('{"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low"}}', { status: 400 });
    const r = await post('/api/draft', { title: 'Let It Be' });
    expect(r.status).toBe(502);
    expect((await r.json()).error).toBe('The Claude API refused the request (400): Your credit balance is too low');
    expect(calls.filter((c) => c.url.includes('anthropic')).length).toBe(3);
  });

  it('lets the model search the web when asked, and explains a disabled search', async () => {
    calls.length = 0;
    claudeReply = () => new Response('event: message_stop\ndata: {"type":"message_stop"}\n\n', { headers: { 'content-type': 'text/event-stream' } });
    const r = await post('/api/draft', { title: 'Believe For It', artist: 'CeCe Winans', search: true });
    expect(r.status).toBe(200);
    const body = JSON.parse(String(calls.find((c) => c.url.includes('anthropic'))!.init!.body));
    expect(body.tools.map((t: { name: string }) => t.name)).toEqual(['web_search', 'chord_chart']);
    expect(body.tools[0].type).toBe('web_search_20250305');
    expect(body.tool_choice).toEqual({ type: 'auto' });
    expect(body.messages[0].content).toMatch(/never copy lyrics/);

    claudeReply = () => new Response('{"type":"error","error":{"type":"invalid_request_error","message":"web search is not enabled for this organization"}}', { status: 400 });
    const off = await post('/api/draft', { title: 'Believe For It', search: true });
    expect((await off.json()).error).toMatch(/Claude Console/);
  });

  it('reports a missing key', async () => {
    env.ANTHROPIC_API_KEY = undefined;
    const r2 = await post('/api/draft', { title: 'Let It Be' });
    expect((await r2.json()).error).toMatch(/ANTHROPIC_API_KEY/);
    env.ANTHROPIC_API_KEY = 'sk-ant-test';
  });

  it('only answers POST on its two paths', async () => {
    expect((await handler(new Request('https://x.app/api/draft'))).status).toBe(405);
    expect((await post('/api/other', {})).status).toBe(404);
  });
});
