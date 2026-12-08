// Netlify invokes this only for verified form submissions; unrelated forms are ignored.
export default {
 async formSubmitted(event) {
  const data = event.data || {};
  if (data['rsvp-event'] !== 'teachers-lounge-2027') return;
  const url = Netlify.env.get('LOUNGE_RSVP_SCRIPT_URL');
  const secret = Netlify.env.get('LOUNGE_RSVP_SECRET');
  if (!url || !secret) throw new Error('RSVP spreadsheet sync is not configured. The submission remains in Netlify Forms.');
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ secret, name: data['full-name'], email: data.email, phone: data.phone, submissionKey: data['submission-key'] || '' }), redirect: 'follow' });
  if (!response.ok) throw new Error('RSVP spreadsheet sync returned HTTP ' + response.status);
  const result = await response.json();
  if (!result.ok) throw new Error('RSVP spreadsheet sync failed: ' + (result.error || 'unknown error'));
 }
};
