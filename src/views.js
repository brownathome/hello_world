// Tiny HTML templates. Every value from the database or the user goes through esc().
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(title, body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 36rem; margin: 3rem auto; padding: 0 1rem; color: #222; }
    header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; }
    h1 { font-size: 1.4rem; margin: 0; }
    input[type=text], input[type=password] { width: 100%; box-sizing: border-box; font-size: 1.25rem; padding: .6rem; margin: .25rem 0 1rem; }
    input[readonly] { background: #f4f4f4; }
    button { font-size: 1rem; padding: .5rem 1.2rem; cursor: pointer; }
    form.inline { display: inline; }
    .muted { color: #666; font-size: .9rem; }
    .msg { padding: .6rem .8rem; border-radius: 4px; margin-bottom: 1rem; }
    .ok { background: #e7f6e7; }
    .err { background: #fbe9e9; }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

function homePage({ text, updatedAt, user, csrfToken, message }) {
  const auth = user
    ? `<span class="muted">Signed in as <strong>${esc(user.username)}</strong></span>
       <a href="/change-password">Change password</a>
       <form class="inline" method="post" action="/logout">
         <input type="hidden" name="_csrf" value="${esc(csrfToken)}">
         <button type="submit">Log out</button>
       </form>`
    : `<a href="/login">Log in to edit</a>`;

  const box = user
    ? `<form method="post" action="/text">
         <input type="hidden" name="_csrf" value="${esc(csrfToken)}">
         <label for="content">Text</label>
         <input type="text" id="content" name="content" value="${esc(text)}" maxlength="500" required>
         <button type="submit">Save</button>
       </form>`
    : `<label for="content">Text</label>
       <input type="text" id="content" value="${esc(text)}" readonly>`;

  return layout('Hello World', `
<header><h1>Hello World App</h1><div>${auth}</div></header>
${message ? `<div class="msg ${esc(message.type)}">${esc(message.text)}</div>` : ''}
${box}
<p class="muted">Last updated ${esc(updatedAt ? new Date(updatedAt).toUTCString() : 'never')}</p>`);
}

function loginPage({ csrfToken, error, username }) {
  return layout('Log in', `
<header><h1>Log in</h1><a href="/">Back</a></header>
${error ? `<div class="msg err">${esc(error)}</div>` : ''}
<form method="post" action="/login">
  <input type="hidden" name="_csrf" value="${esc(csrfToken)}">
  <label for="username">Username</label>
  <input type="text" id="username" name="username" value="${esc(username)}" autocomplete="username" required autofocus>
  <label for="password">Password</label>
  <input type="password" id="password" name="password" autocomplete="current-password" required>
  <button type="submit">Log in</button>
</form>`);
}

function changePasswordPage({ csrfToken, forced, error }) {
  return layout('Change password', `
<header><h1>Change password</h1>${forced ? '' : '<a href="/">Back</a>'}</header>
${forced ? '<div class="msg err">You are using the built-in default password. Choose a new one to continue.</div>' : ''}
${error ? `<div class="msg err">${esc(error)}</div>` : ''}
<form method="post" action="/change-password">
  <input type="hidden" name="_csrf" value="${esc(csrfToken)}">
  <label for="current">Current password</label>
  <input type="password" id="current" name="current" autocomplete="current-password" required autofocus>
  <label for="password">New password (at least 10 characters)</label>
  <input type="password" id="password" name="password" autocomplete="new-password" minlength="10" required>
  <label for="confirm">Repeat new password</label>
  <input type="password" id="confirm" name="confirm" autocomplete="new-password" minlength="10" required>
  <button type="submit">Change password</button>
</form>
${forced ? `<form method="post" action="/logout"><input type="hidden" name="_csrf" value="${esc(csrfToken)}"><p><button type="submit">Log out</button></p></form>` : ''}`);
}

module.exports = { homePage, loginPage, changePasswordPage };
