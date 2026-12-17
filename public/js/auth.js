document.addEventListener('DOMContentLoaded', async () => {
  const loginTabBtn = document.getElementById('tab-login');
  const registerTabBtn = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const authError = document.getElementById('auth-error');

  // Redirect already authenticated users straight to the main feed
  try {
    await window.PulseAPI.auth.me();
    window.location.replace('/index.html');
    return;
  } catch (_err) {
    // Expected when guest visits auth.html
  }

  function showError(message) {
    authError.textContent = message;
    authError.hidden = false;
  }

  function clearError() {
    authError.textContent = '';
    authError.hidden = true;
  }

  function switchTab(mode) {
    clearError();
    const isLogin = mode === 'login';
    loginTabBtn.classList.toggle('active', isLogin);
    registerTabBtn.classList.toggle('active', !isLogin);
    loginForm.hidden = !isLogin;
    registerForm.hidden = isLogin;
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'register') {
    switchTab('register');
  }

  const EYE_OPEN_SVG =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF_SVG =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>';

  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.togglePassword);
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(isHidden));
      btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
      btn.innerHTML = isHidden ? EYE_OFF_SVG : EYE_OPEN_SVG;
    });
  });

  loginTabBtn.addEventListener('click', () => switchTab('login'));
  registerTabBtn.addEventListener('click', () => switchTab('register'));

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const identifier = document.getElementById('login-identifier').value.trim();
    const password = document.getElementById('login-password').value;

    if (!identifier || !password) {
      showError('Please enter your username/email and password.');
      return;
    }

    const submitBtn = loginForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;

    try {
      await window.PulseAPI.auth.login({ identifier, password });
      window.PulseUI.showToast('Welcome back!', 'success');
      window.location.href = '/index.html';
    } catch (err) {
      showError(err.message || 'Login failed');
      submitBtn.disabled = false;
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const username = document.getElementById('reg-username').value.trim();
    const display_name = document.getElementById('reg-display-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;

    if (!username || !display_name || !email || !password) {
      showError('All fields are required.');
      return;
    }

    if (password.length < 8) {
      showError('Password must be at least 8 characters long.');
      return;
    }

    const submitBtn = registerForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;

    try {
      await window.PulseAPI.auth.register({
        username,
        display_name,
        email,
        password,
      });
      window.PulseUI.showToast('Account created! Welcome to Pulse.', 'success');
      window.location.href = '/index.html';
    } catch (err) {
      showError(err.message || 'Registration failed');
      submitBtn.disabled = false;
    }
  });
});
