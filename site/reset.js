// "Choose a new password" page, opened from the reset email. The link carries a short-lived
// sign-in in the part after #, which browsers never send to the website's host. The new password goes straight to
// Supabase over HTTPS; nothing is stored here.
(function () {
  const form = document.querySelector('form');
  const API = form.dataset.api;
  const KEY = form.dataset.key;
  const note = document.querySelector('#note');
  const button = form.querySelector('button');
  const link = new URLSearchParams(location.hash.slice(1));
  const token = link.get('type') === 'recovery' ? link.get('access_token') : null;
  history.replaceState(null, '', location.pathname); // keep the sign-in out of the address bar and history

  const say = (text, bad) => {
    note.textContent = text;
    note.className = bad ? 'bad' : '';
  };
  const finish = (title, text, bad) => {
    form.hidden = true;
    document.querySelector('h1').textContent = title;
    say(text, bad);
  };
  const EXPIRED = ['This link has expired', 'Open Atlas, tap “Forgot password?” and use the newest email. Each link works once.', true];
  if (!token) return finish(...EXPIRED);
  form.hidden = false;
  say('At least 8 characters, with a letter and a number.');

  const call = (method, path, body) =>
    fetch(API + path, { method, headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = form.elements.password.value;
    // The same rule as the app (src/services/validator.ts).
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return say('Use at least 8 characters, with a letter and a number.', true);
    if (password !== form.elements.again.value) return say('Those passwords don’t match.', true);
    button.disabled = true;
    say('Saving…');
    try {
      const res = await call('PUT', '/auth/v1/user', { password });
      if (res.ok) {
        form.reset();
        // Signs out every phone, in case someone else knew the old password.
        await call('POST', '/auth/v1/logout?scope=global').catch(() => undefined);
        return finish('Password changed', 'Open Atlas and sign in with your new password.');
      }
      if (res.status === 401 || res.status === 403) return finish(...EXPIRED);
      const code = (await res.json().catch(() => ({}))).error_code;
      say(code === 'same_password' ? 'That’s already your password. Choose a different one.' : code === 'weak_password' ? 'That password is too easy to guess. Try a longer one.' : 'Something went wrong. Please try again.', true);
    } catch {
      say('No connection. Check your internet and try again.', true);
    }
    button.disabled = false;
  });
})();
