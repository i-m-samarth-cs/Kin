const main = document.querySelector('main');
const nav = document.querySelector('#nav');
const page = location.pathname;
const params = new URLSearchParams(location.search);

async function request(path, data) {
  const response = await fetch(path, data === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Try again in a moment.');
  return result;
}

function errorFor(form, error) {
  form.querySelector('[role="status"]').textContent = error?.message ?? '';
}

function submit(form, action) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    errorFor(form);
    try { await action(Object.fromEntries(new FormData(form))); }
    catch (error) { errorFor(form, error); }
    finally { button.disabled = false; }
  });
}

function text(tag, content, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = content;
  return node;
}

function accountForm(signUp) {
  const invite = params.get('join') === '1';
  const redirect = '/app' + (invite ? '?join=1' : '');
  main.innerHTML = `
    <section class="form-page">
      <h1>${signUp ? 'Create your account.' : 'Welcome back.'}</h1>
      <p class="sub">${signUp ? (invite ? 'Create an account to join your family.' : 'Start a space for the people who share care.') : 'Sign in to open your family space.'}</p>
      <form class="stack">
        ${signUp ? '<label>Your name<input name="name" autocomplete="name" maxlength="70" required></label>' : ''}
        <label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
        <label>Password<input name="password" type="password" autocomplete="${signUp ? 'new-password' : 'current-password'}" maxlength="128" ${signUp ? 'minlength="10" aria-describedby="password-hint"' : ''} required></label>
        ${signUp ? '<small id="password-hint">Use at least 10 characters.</small>' : ''}
        <button class="button primary" type="submit">${signUp ? 'Create account' : 'Sign in'}</button>
        <p class="status" role="status"></p>
      </form>
      <a href="${signUp ? '/signin' : '/signup'}${invite ? '?join=1' : ''}">${signUp ? 'Already have an account? Sign in' : 'New to Kin? Create an account'}</a>
    </section>`;
  submit(main.querySelector('form'), async data => {
    await request(signUp ? '/api/signup' : '/api/signin', data);
    location.assign(redirect);
  });
}

function setup() {
  main.innerHTML = `
    <section class="form-page">
      <h1>Bring your family together.</h1>
      <p class="sub">Start a space or use the invite code someone shared with you.</p>
      <form id="create" class="stack">
        <label>Family name<input name="name" placeholder="e.g. Rao family" maxlength="70" required></label>
        <button class="button primary" type="submit">Create family space</button>
        <p class="status" role="status"></p>
      </form>
      <form id="join" class="stack alternate">
        <label>Invite code<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="24" required></label>
        <button class="button" type="submit">Join family space</button>
        <p class="status" role="status"></p>
      </form>
    </section>`;
  for (const [id, endpoint] of [['create', '/api/family'], ['join', '/api/join']]) {
    submit(document.getElementById(id), async data => {
      await request(endpoint, data);
      location.replace('/app');
    });
  }
  if (params.get('join') === '1') {
    const joinForm = document.querySelector('#join');
    document.querySelector('#create').before(joinForm);
    joinForm.querySelector('input').focus();
  }
}

function familyChat(user, demo) {
  main.innerHTML = `
    <section class="chat-shell wrap">
      <header class="chat-head"><div class="family-identity"><span class="avatar" id="family-initial" aria-hidden="true"></span><div><h1 id="family-title"></h1><p id="subtitle"></p></div></div>
        ${demo ? '<label>Chat as<select id="member"><option value="daughter">Maya</option><option value="son">Arjun</option></select></label>' : '<button id="people" class="button small" type="button">Family members</button>'}
      </header>
      <section id="thread" aria-label="Family chat" aria-live="polite"></section>
      <form id="compose">
        <label class="sr-only" for="message">Your message</label>
        <div class="composer-row"><textarea id="message" name="message" rows="2" maxlength="1500" required></textarea>
        <button class="button primary" type="submit">Send</button></div>
        <p class="status" role="status"></p>
      </form>
    </section>
    <dialog id="people-dialog"><div class="dialog-head"><h2>Family members</h2><form method="dialog"><button class="button small">Close</button></form></div><ul id="members"></ul>
    <form id="invite" class="stack" hidden><label>Invite as<select name="role"><option value="member">Family member</option><option value="viewer">Read-only</option></select></label>
    <button class="button primary" type="submit">Create invite code</button><p class="status" role="status"></p></form>
    <div id="share" hidden><label>Invite code<input id="code" readonly></label><button id="copy" class="button small" type="button">Copy code</button>
    <p>Share this code with one person. It expires after 24 hours or after they join.</p></div></dialog>`;
  const families = { daughter: 'Maya', son: 'Arjun' };
  const demoMember = document.querySelector('#member');
  const thread = document.querySelector('#thread');
  const composer = document.querySelector('#compose');
  const field = document.querySelector('#message');
  const subtitle = document.querySelector('#subtitle');
  document.querySelector('#family-title').textContent = user.familyName;
  document.querySelector('#family-initial').textContent = Array.from(user.familyName)[0].toLocaleUpperCase();
  subtitle.textContent = demo ? 'Synthetic demo' : 'Signed in as ' + user.name + (user.role === 'viewer' ? ' · Read-only' : '');
  field.placeholder = user.role === 'viewer' ? 'Ask about a family update…' : 'Ask a question or share an update…';
  let session;
  let busy = false;

  function bubble(author, message, own = false) {
    thread.querySelector('.chat-welcome')?.remove();
    const card = text('article', '', own ? 'sample from-member' : 'sample');
    card.append(text('small', author), text('p', message));
    thread.append(card);
    return card;
  }

  function reset() {
    session = crypto.randomUUID();
    thread.replaceChildren();
    const welcome = text('div', '', 'chat-welcome');
    welcome.append(text('h2', user.role === 'viewer' ? 'Find a family update.' : 'Keep everyone in the loop.'));
    welcome.append(text('p', user.role === 'viewer' ? 'Ask Kin about a saved family update.' : 'Share something that happened or ask about an earlier update.'));
    thread.append(welcome);
    const examples = [['Ask about an appointment', 'When is Mom’s next appointment?']];
    if (user.role !== 'viewer') examples.unshift(['Share an appointment', 'Mom’s appointment is Friday at 10.']);
    const starters = text('div', '', 'chat-starters');
    for (const [label, example] of examples) {
      const button = text('button', label, 'button small');
      button.type = 'button';
      button.addEventListener('click', () => {
        field.value = example;
        field.focus();
      });
      starters.append(button);
    }
    welcome.append(starters);
  }

  function render(result) {
    const card = bubble('Kin', result.reply);
    const details = document.createElement('details');
    details.append(text('summary', result.trace.used.length ? 'View sources' : 'Why this reply?'), text('p', result.trace.reason));
    for (const source of result.trace.used) {
      const citation = text('blockquote', source.excerpt);
      if (source.author) citation.append(text('small', source.author + (source.date ? ' · Saved ' + source.date : '')));
      details.append(citation);
    }
    const technical = document.createElement('details');
    technical.append(text('summary', 'Search details'));
    for (const item of [...result.trace.used, ...result.trace.excluded]) {
      const disposition = result.trace.used.includes(item) ? 'Used ' : 'Excluded ';
      technical.append(text('p', disposition + item.type + ' ' + item.id +
        (item.score == null ? '' : ' · score ' + Number(item.score).toFixed(3))));
    }
    if (result.trace.used.length || result.trace.excluded.length) details.append(technical);
    card.append(details);
    if (result.pending) {
      const save = text('button', 'Save update', 'button small primary');
      save.type = 'button';
      save.addEventListener('click', async () => {
        save.disabled = true;
        if (await send({ mode: 'confirm', token: result.pending })) {
          save.replaceWith(text('small', 'Update saved'));
        } else {
          save.disabled = false;
        }
      });
      card.append(save);
    }
    card.scrollIntoView({ block: 'nearest' });
  }

  async function send(payload) {
    if (busy) return false;
    busy = true;
    const sendButton = composer.querySelector('button');
    sendButton.disabled = true;
    if (demoMember) demoMember.disabled = true;
    errorFor(composer, { message: 'Kin is checking your family’s updates…' });
    try {
      render(await request(demo ? '/api/demo/chat' : '/api/chat', { ...payload, session, member: demoMember?.value }));
      errorFor(composer);
      return true;
    } catch (error) {
      errorFor(composer, error);
      return false;
    } finally {
      sendButton.disabled = false;
      if (demoMember) demoMember.disabled = false;
      busy = false;
    }
  }

  composer.addEventListener('submit', async event => {
    event.preventDefault();
    const message = field.value.trim();
    if (!message || busy) return;
    const outgoing = bubble(demo ? families[demoMember.value] : user.name, message, true);
    if (await send({ text: message })) {
      if (field.value.trim() === message) field.value = '';
    } else {
      outgoing.remove();
    }
    field.focus({ preventScroll: true });
  });
  demoMember?.addEventListener('change', reset);
  reset();
  if (demo) return;

  const dialog = document.querySelector('#people-dialog');
  for (const person of user.members) {
    const label = { owner: 'Owner', member: 'Family member', viewer: 'Read-only' }[person.role];
    document.querySelector('#members').append(text('li', person.name + ' · ' + label));
  }
  document.querySelector('#people').addEventListener('click', () => dialog.showModal());
  const form = document.querySelector('#invite');
  form.hidden = user.role !== 'owner';
  submit(form, async data => {
    const result = await request('/api/invite', data);
    document.querySelector('#code').value = result.code;
    document.querySelector('#share').hidden = false;
  });
  document.querySelector('#copy').addEventListener('click', async event => {
    const button = event.currentTarget;
    const code = document.querySelector('#code');
    try {
      await navigator.clipboard.writeText(code.value);
      button.textContent = 'Copied';
    } catch {
      code.select();
      button.textContent = 'Code selected';
    }
  });
}

function legal() {
  const terms = page === '/terms';
  main.innerHTML = terms ? `
    <section class="form-page legal"><h1>Terms of service</h1><p class="sub">Draft for review before public launch</p>
    <h2>Using Kin</h2><p>Kin helps families share care information. Kin supports caregivers and does not replace medical advice. Care and medication decisions belong with qualified clinicians.</p>
    <h2>Family spaces</h2><p>Invite people you intend to share care updates with. Use synthetic records for the demo. Get the appropriate permission before entering another person’s information.</p>
    <h2>Still to confirm</h2><p>Operator identity, contact details, jurisdiction and final service terms need review before publication.</p></section>` : `
    <section class="form-page legal"><h1>Privacy policy</h1><p class="sub">Draft for review before public launch</p>
    <h2>Account information</h2><p>Kin stores names, email addresses, password hashes, session and invitation records, and family memberships in its application database.</p>
    <h2>Family updates</h2><p>Messages, confirmed updates and source references are stored in Meko. Other people in the same family space can receive those updates. Each registered family uses a separate shared datapack.</p>
    <h2>Still to confirm</h2><p>Operator contact, hosting, retention, export and deletion procedures need review before publication. Use synthetic data in the demo.</p></section>`;
}

async function start() {
  if (page === '/terms' || page === '/privacy') return legal();
  const { user, demo } = await request('/api/profile');
  if (user) {
    const workspace = text('a', 'Family space');
    workspace.href = '/app';
    const logout = text('button', 'Sign out', 'button small');
    logout.type = 'button';
    logout.addEventListener('click', async () => {
      try { await request('/api/signout', {}); location.assign('/'); }
      catch (error) { logout.textContent = error.message; }
    });
    nav.replaceChildren(workspace, logout);
  }
  if (page === '/') {
    if (demo) {
      const link = text('a', 'Try the demo');
      link.href = '/demo';
      document.querySelector('.hero-actions').append(link);
    }
  } else if (page === '/signin' || page === '/signup') {
    if (user) location.replace('/app' + (params.get('join') ? '?join=1' : ''));
    else accountForm(page === '/signup');
  } else if (page === '/demo' && demo) {
    const home = text('a', 'Home');
    home.href = '/';
    nav.replaceChildren(home);
    familyChat({ familyName: 'Rao family' }, true);
  } else if (page === '/app') {
    if (!user) location.replace('/signin');
    else if (user.familyName) familyChat(user, false);
    else setup();
  }
}

start().catch(error => {
  main.replaceChildren(text('p', error.message, 'form-page status'));
});
