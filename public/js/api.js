(function initApiModule() {
  async function request(url, options = {}) {
    const isFormData = options.body instanceof FormData;
    const headers = new Headers(options.headers || {});

    if (!isFormData && options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(url, {
      ...options,
      headers,
      credentials: 'same-origin',
    });

    let data = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    }

    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  window.PulseAPI = {
    auth: {
      me: () => request('/api/auth/me'),
      login: (payload) =>
        request('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      register: (payload) =>
        request('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      logout: () => request('/api/auth/logout', { method: 'POST' }),
    },
    posts: {
      list: ({ tab = 'explore', limit = 10, offset = 0, q = '' } = {}) => {
        const params = new URLSearchParams({
          tab,
          limit: String(limit),
          offset: String(offset),
        });
        if (q) params.set('q', q);
        return request(`/api/posts?${params.toString()}`);
      },
      get: (id) => request(`/api/posts/${encodeURIComponent(id)}`),
      create: (formData) =>
        request('/api/posts', {
          method: 'POST',
          body: formData,
        }),
      update: (id, formData) =>
        request(`/api/posts/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: formData,
        }),
      remove: (id) =>
        request(`/api/posts/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
      toggleLike: (id) =>
        request(`/api/posts/${encodeURIComponent(id)}/like`, {
          method: 'POST',
        }),
    },
    comments: {
      list: (postId, { limit = 20, offset = 0 } = {}) => {
        const params = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
        });
        return request(`/api/posts/${encodeURIComponent(postId)}/comments?${params.toString()}`);
      },
      create: (postId, text) =>
        request(`/api/posts/${encodeURIComponent(postId)}/comments`, {
          method: 'POST',
          body: JSON.stringify({ text }),
        }),
      update: (commentId, text) =>
        request(`/api/comments/${encodeURIComponent(commentId)}`, {
          method: 'PUT',
          body: JSON.stringify({ text }),
        }),
      remove: (commentId) =>
        request(`/api/comments/${encodeURIComponent(commentId)}`, {
          method: 'DELETE',
        }),
    },
    users: {
      suggestions: ({ limit = 4 } = {}) => {
        const params = new URLSearchParams({ limit: String(limit) });
        return request(`/api/users/suggestions?${params.toString()}`);
      },
      search: (q, { limit = 8, offset = 0 } = {}) => {
        const params = new URLSearchParams({
          q: String(q || ''),
          limit: String(limit),
          offset: String(offset),
        });
        return request(`/api/users/search?${params.toString()}`);
      },
      getProfile: (username) => request(`/api/users/${encodeURIComponent(username)}`),
      getPosts: (username, { limit = 10, offset = 0 } = {}) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        return request(`/api/users/${encodeURIComponent(username)}/posts?${params.toString()}`);
      },
      getLikes: (username, { limit = 10, offset = 0 } = {}) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        return request(`/api/users/${encodeURIComponent(username)}/likes?${params.toString()}`);
      },
      updateMe: (formData) =>
        request('/api/users/me', {
          method: 'PUT',
          body: formData,
        }),
      toggleFollow: (id) =>
        request(`/api/users/${encodeURIComponent(id)}/follow`, {
          method: 'POST',
        }),
      followers: (id, { limit = 20, offset = 0 } = {}) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        return request(`/api/users/${encodeURIComponent(id)}/followers?${params.toString()}`);
      },
      following: (id, { limit = 20, offset = 0 } = {}) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        return request(`/api/users/${encodeURIComponent(id)}/following?${params.toString()}`);
      },
    },
  };
})();
