import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../netlify/functions/teachers-lounge-sync.mjs';

test('only the RSVP event is forwarded and delivery failures surface', async () => {
 const originalFetch = globalThis.fetch, originalNetlify = globalThis.Netlify;
 let calls = [];
 globalThis.Netlify = { env: { get: name => ({ LOUNGE_RSVP_SCRIPT_URL: 'https://example.test/exec', LOUNGE_RSVP_SECRET: 'secret' })[name] } };
 globalThis.fetch = async (url, options) => { calls.push({ url, data: JSON.parse(options.body) }); return Response.json({ ok: true }); };
 try {
  await handler.formSubmitted({ data: { 'rsvp-event': 'different-form' } });
  assert.equal(calls.length, 0);
  await handler.formSubmitted({ data: { 'rsvp-event': 'teachers-lounge-2027', 'full-name': 'Test Person', email: 'person@example.test', phone: '555-0100', 'submission-key': 'abc' } });
  assert.deepEqual(calls[0].data, { secret: 'secret', name: 'Test Person', email: 'person@example.test', phone: '555-0100', submissionKey: 'abc' });
  globalThis.fetch = async () => Response.json({ ok: false, error: 'test failure' });
  await assert.rejects(handler.formSubmitted({ data: { 'rsvp-event': 'teachers-lounge-2027' } }), /test failure/);
 } finally { globalThis.fetch = originalFetch; globalThis.Netlify = originalNetlify; }
});
