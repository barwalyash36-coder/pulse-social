document.addEventListener('DOMContentLoaded', async () => {
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const PAGE_LIMIT = 10;

  const HEART_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
  const COMMENT_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

  const likingPosts = new Set();
  const openCommentDrawers = new Set();

  const state = {
    user: null,
    tab: 'explore',
    offset: 0,
    hasMore: false,
    searchQuery: '',
    posts: [],
    composerFile: null,
    composerPreviewUrl: null,
    editingPostId: null,
    editFile: null,
    editPreviewUrl: null,
    editRemoveImage: false,
    deletingPostId: null,
  };

  // DOM Elements
  const railUserCard = document.getElementById('rail-user-card');
  const railUserAvatar = document.getElementById('rail-user-avatar');
  const railUserName = document.getElementById('rail-user-name');
  const railUserHandle = document.getElementById('rail-user-handle');
  const railLoginCta = document.getElementById('rail-login-cta');
  const railComposeBtn = document.getElementById('rail-compose-btn');
  const railProfileLink = document.getElementById('rail-profile-link');
  const railUserLink = document.getElementById('rail-user-link');
  const logoutBtn = document.getElementById('logout-btn');
  const mobileProfileLink = document.getElementById('mobile-profile-link');
  const mobileLoginBtn = document.getElementById('mobile-login-btn');
  const mobileLogoutBtn = document.getElementById('mobile-logout-btn');

  const editorialDateKicker = document.getElementById('editorial-date-kicker');
  const editorialGreeting = document.getElementById('editorial-greeting');
  const feedModeBadge = document.getElementById('feed-mode-badge');

  const guestBanner = document.getElementById('guest-banner');
  const composerSection = document.getElementById('composer-section');
  const composerAvatar = document.getElementById('composer-avatar');
  const composerForm = document.getElementById('composer-form');
  const composerDropzone = document.getElementById('composer-dropzone');
  const composerTextarea = document.getElementById('composer-textarea');
  const composerImageInput = document.getElementById('composer-image-input');
  const composerPreviewWrap = document.getElementById('composer-preview-wrap');
  const composerPreviewImg = document.getElementById('composer-preview-img');
  const composerRemoveImgBtn = document.getElementById('composer-remove-img');
  const composerCharCount = document.getElementById('composer-char-count');
  const composerSubmitBtn = document.getElementById('composer-submit-btn');

  const tabExplore = document.getElementById('tab-explore');
  const tabFollowing = document.getElementById('tab-following');
  const feedList = document.getElementById('feed-list');
  const feedPagination = document.getElementById('feed-pagination');
  const loadMoreBtn = document.getElementById('load-more-btn');

  const searchInput = document.getElementById('feed-search-input');
  const searchClearBtn = document.getElementById('feed-search-clear');
  const searchDropdown = document.getElementById('search-dropdown');
  const mobileSearchBar = document.getElementById('mobile-search-bar');
  const mobileSearchInput = document.getElementById('mobile-search-input');
  const mobileSearchDropdown = document.getElementById('mobile-search-dropdown');
  const activeSearchBar = document.getElementById('active-search-bar');
  const activeSearchLabel = document.getElementById('active-search-label');
  const clearSearchPill = document.getElementById('clear-search-pill');

  const trendingList = document.getElementById('trending-list');
  const whoToFollowList = document.getElementById('who-to-follow-list');

  const editModal = document.getElementById('edit-post-modal');
  const editForm = document.getElementById('edit-post-form');
  const editContent = document.getElementById('edit-post-content');
  const editCharCount = document.getElementById('edit-char-count');
  const editImageInput = document.getElementById('edit-post-image');
  const editPreviewWrap = document.getElementById('edit-image-preview-wrap');
  const editPreviewImg = document.getElementById('edit-image-preview');
  const editRemoveImgBtn = document.getElementById('edit-remove-image-btn');
  const editSaveBtn = document.getElementById('edit-save-btn');

  const deleteModal = document.getElementById('delete-post-modal');
  const confirmDeleteBtn = document.getElementById('confirm-delete-btn');

  function getTimeGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function updateEditorialHeader() {
    const dateStr = new Date()
      .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      .toUpperCase();
    editorialDateKicker.textContent = `${dateStr} · PULSE DISPATCH`;

    if (state.user) {
      const firstName = String(state.user.display_name || state.user.username).split(' ')[0];
      editorialGreeting.textContent = `${getTimeGreeting()}, ${firstName}.`;
    } else {
      editorialGreeting.textContent = 'Today on Pulse';
    }

    feedModeBadge.textContent = state.tab.toUpperCase();
  }

  function validateImageFile(file) {
    if (!file) return false;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      window.PulseUI.showToast('Only JPG, PNG, and WebP images are supported.', 'error');
      return false;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      window.PulseUI.showToast('Image must be 5 MB or smaller.', 'error');
      return false;
    }
    return true;
  }

  function updateAuthUI() {
    const isAuth = Boolean(state.user);

    railUserCard.hidden = !isAuth;
    railComposeBtn.hidden = !isAuth;
    railProfileLink.hidden = !isAuth;
    mobileProfileLink.hidden = !isAuth;
    railLoginCta.hidden = isAuth;
    mobileLoginBtn.hidden = isAuth;
    mobileLogoutBtn.hidden = !isAuth;
    guestBanner.hidden = isAuth;
    composerSection.hidden = !isAuth;

    if (isAuth) {
      const ownProfileUrl = `/profile.html?u=${encodeURIComponent(state.user.username)}`;
      railProfileLink.href = ownProfileUrl;
      mobileProfileLink.href = ownProfileUrl;
      railUserLink.href = ownProfileUrl;
      railUserAvatar.replaceChildren(window.PulseUI.createAvatar(state.user, 'avatar-sm'));
      railUserName.textContent = state.user.display_name;
      railUserHandle.textContent = `@${state.user.username}`;
      composerAvatar.replaceChildren(window.PulseUI.createAvatar(state.user));
    }

    updateEditorialHeader();
  }

  function updateNavTabUI() {
    const isExplore = state.tab === 'explore';
    tabExplore.classList.toggle('active', isExplore);
    tabExplore.setAttribute('aria-selected', String(isExplore));
    tabFollowing.classList.toggle('active', !isExplore);
    tabFollowing.setAttribute('aria-selected', String(!isExplore));

    document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.navTab === state.tab);
    });

    feedModeBadge.textContent = state.tab.toUpperCase();
  }

  function requireLoginPrompt(actionText) {
    window.PulseUI.showToast(`Please log in to ${actionText}.`, 'info');
    setTimeout(() => {
      window.location.href = '/auth.html';
    }, 650);
  }

  function bindInlineFollowButton(btn, targetUser) {
    let inFlight = false;

    function syncLabel(isFollowing, isHovered = false) {
      btn.className = `btn btn-sm ${isFollowing ? 'btn-following' : 'btn-primary'}`;
      btn.textContent = isFollowing ? (isHovered ? 'Unfollow' : 'Following') : 'Follow';
    }

    syncLabel(Boolean(targetUser.is_following));

    btn.addEventListener('mouseenter', () => {
      if (targetUser.is_following) syncLabel(true, true);
    });
    btn.addEventListener('mouseleave', () => {
      syncLabel(Boolean(targetUser.is_following), false);
    });

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!state.user) {
        requireLoginPrompt('follow users');
        return;
      }
      if (inFlight) return;
      inFlight = true;

      const prev = Boolean(targetUser.is_following);
      targetUser.is_following = !prev;
      syncLabel(targetUser.is_following);

      try {
        const res = await window.PulseAPI.users.toggleFollow(targetUser.id);
        targetUser.is_following = res.following;
        syncLabel(res.following);
        if (state.tab === 'following') {
          loadFeed({ reset: true });
        }
      } catch (err) {
        targetUser.is_following = prev;
        syncLabel(prev);
        window.PulseUI.showToast(err.message || 'Could not update follow state', 'error');
      } finally {
        inFlight = false;
      }
    });
  }

  async function loadWhoToFollow() {
    if (!whoToFollowList) return;
    whoToFollowList.replaceChildren();
    const loadingP = document.createElement('p');
    loadingP.style.cssText = 'margin:0; font-size:0.84rem; color:var(--text-muted);';
    loadingP.textContent = 'Loading suggestions...';
    whoToFollowList.appendChild(loadingP);

    try {
      const data = await window.PulseAPI.users.suggestions({ limit: 4 });
      const users = data.users || [];
      whoToFollowList.replaceChildren();

      if (!users.length) {
        const emptyP = document.createElement('p');
        emptyP.style.cssText = 'margin:0; font-size:0.84rem; color:var(--text-muted);';
        emptyP.textContent = 'No new creators to suggest right now.';
        whoToFollowList.appendChild(emptyP);
        return;
      }

      const frag = document.createDocumentFragment();
      users.forEach((u) => {
        const row = document.createElement('div');
        row.className = 'suggestion-row';

        const link = document.createElement('a');
        link.href = `/profile.html?u=${encodeURIComponent(u.username)}`;
        link.className = 'user-mini-info';
        link.appendChild(window.PulseUI.createAvatar(u, 'avatar-sm'));

        const textWrap = document.createElement('div');
        textWrap.className = 'user-mini-text';

        const nameEl = document.createElement('div');
        nameEl.className = 'user-mini-name';
        nameEl.textContent = u.display_name;

        const handleEl = document.createElement('div');
        handleEl.className = 'user-mini-handle';
        handleEl.textContent = `@${u.username}`;

        textWrap.append(nameEl, handleEl);
        link.appendChild(textWrap);
        row.appendChild(link);

        const followBtn = document.createElement('button');
        followBtn.type = 'button';
        bindInlineFollowButton(followBtn, u);
        row.appendChild(followBtn);

        frag.appendChild(row);
      });
      whoToFollowList.replaceChildren(frag);
    } catch (_err) {
      whoToFollowList.replaceChildren();
      const errP = document.createElement('p');
      errP.style.cssText = 'margin:0; font-size:0.84rem; color:var(--danger);';
      errP.textContent = 'Could not load suggestions.';
      whoToFollowList.appendChild(errP);
    }
  }

  function renderSidebarDiscovery() {
    // Populate Trending Discussions from top-engaged posts in loaded stream
    if (!state.posts.length) {
      trendingList.replaceChildren();
      const emptyP = document.createElement('p');
      emptyP.style.cssText = 'margin:0; font-size:0.84rem; color:var(--text-muted);';
      emptyP.textContent = 'No trending discussions yet.';
      trendingList.appendChild(emptyP);
      return;
    }

    const topPosts = [...state.posts]
      .sort((a, b) => b.like_count + b.comment_count - (a.like_count + a.comment_count))
      .slice(0, 3);

    const trendFrag = document.createDocumentFragment();
    topPosts.forEach((post) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'trending-item';

      const meta = document.createElement('div');
      meta.className = 'trending-meta';
      meta.textContent = `@${post.author.username} · ${post.like_count} ♥ · ${post.comment_count} replies`;

      const snippet = document.createElement('div');
      snippet.className = 'trending-snippet';
      snippet.textContent = post.content;

      btn.append(meta, snippet);
      btn.addEventListener('click', () => {
        const card = document.querySelector(`[data-post-id="${post.id}"]`);
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
      trendFrag.appendChild(btn);
    });
    trendingList.replaceChildren(trendFrag);
  }

  function createPostElement(post) {
    const article = document.createElement('article');
    const isMediaPost = Boolean(post.image_url);
    article.className = `post-card ${isMediaPost ? 'post-card--media' : 'post-card--text'}`;
    article.dataset.postId = post.id;

    // Top row: Author + Owner Controls
    const topRow = document.createElement('div');
    topRow.className = 'post-card-top';

    const authorRow = document.createElement('div');
    authorRow.className = 'post-author-row';
    const profileHref = `/profile.html?u=${encodeURIComponent(post.author.username)}`;

    const avatarLink = document.createElement('a');
    avatarLink.href = profileHref;
    avatarLink.appendChild(window.PulseUI.createAvatar(post.author));
    authorRow.appendChild(avatarLink);

    const authorMeta = document.createElement('div');
    authorMeta.className = 'post-author-meta';

    const authorName = document.createElement('a');
    authorName.href = profileHref;
    authorName.className = 'post-author-name';
    authorName.textContent = post.author.display_name;

    const authorHandle = document.createElement('a');
    authorHandle.href = profileHref;
    authorHandle.className = 'post-author-handle';
    authorHandle.textContent = `@${post.author.username}`;

    const timestamp = document.createElement('a');
    timestamp.href = `/post.html?id=${encodeURIComponent(post.id)}`;
    timestamp.className = 'post-timestamp';
    timestamp.textContent = `· ${window.PulseUI.formatRelativeTime(post.createdAt)}`;

    authorMeta.append(authorName, authorHandle, timestamp);

    if (post.is_edited) {
      const editedTag = document.createElement('span');
      editedTag.className = 'post-edited-tag';
      editedTag.textContent = '· edited';
      authorMeta.appendChild(editedTag);
    }

    authorRow.appendChild(authorMeta);
    topRow.appendChild(authorRow);

    if (state.user && post.author && String(post.author.id) === String(state.user.id)) {
      const ownerActions = document.createElement('div');
      ownerActions.className = 'post-owner-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openEditModal(post));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn-ghost btn-sm';
      deleteBtn.style.color = 'var(--danger)';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', () => openDeleteModal(post.id));

      ownerActions.append(editBtn, deleteBtn);
      topRow.appendChild(ownerActions);
    }

    article.appendChild(topRow);

    // Content (distinct editorial styling via post-card--text vs post-card--media)
    const contentEl = document.createElement('p');
    contentEl.className = 'post-content';
    contentEl.textContent = post.content;
    article.appendChild(contentEl);

    if (post.image_url) {
      const mediaWrap = document.createElement('div');
      mediaWrap.className = 'post-media';
      const img = document.createElement('img');
      img.src = post.image_url;
      img.alt = `Post image by ${post.author.display_name}`;
      img.loading = 'lazy';
      mediaWrap.addEventListener('click', () => window.PulseUI.openLightbox(post.image_url));
      mediaWrap.appendChild(img);
      article.appendChild(mediaWrap);
    }

    const actionsBar = document.createElement('div');
    actionsBar.className = 'post-actions';

    const likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.className = `post-action-btn ${post.is_liked ? 'liked' : ''}`.trim();
    const likeIcon = document.createElement('span');
    likeIcon.innerHTML = HEART_SVG;
    const likeCount = document.createElement('span');
    likeCount.textContent = String(post.like_count);
    likeBtn.append(likeIcon, likeCount);

    likeBtn.addEventListener('click', async () => {
      if (!state.user) {
        requireLoginPrompt('like posts');
        return;
      }
      if (likingPosts.has(post.id)) return;
      likingPosts.add(post.id);

      const prevLiked = post.is_liked;
      const prevCount = post.like_count;

      // Optimistic update
      post.is_liked = !prevLiked;
      post.like_count = Math.max(0, prevCount + (post.is_liked ? 1 : -1));
      likeBtn.classList.toggle('liked', post.is_liked);
      likeCount.textContent = String(post.like_count);

      try {
        const res = await window.PulseAPI.posts.toggleLike(post.id);
        post.is_liked = res.liked;
        post.like_count = res.like_count;
        likeBtn.classList.toggle('liked', post.is_liked);
        likeCount.textContent = String(post.like_count);
        renderSidebarDiscovery();
      } catch (err) {
        // Rollback on failure
        post.is_liked = prevLiked;
        post.like_count = prevCount;
        likeBtn.classList.toggle('liked', prevLiked);
        likeCount.textContent = String(prevCount);
        window.PulseUI.showToast(err.message || 'Could not update like', 'error');
      } finally {
        likingPosts.delete(post.id);
      }
    });

    const commentBtn = document.createElement('button');
    commentBtn.type = 'button';
    commentBtn.className = 'post-action-btn';
    const commentIcon = document.createElement('span');
    commentIcon.innerHTML = COMMENT_SVG;
    const commentCount = document.createElement('span');
    commentCount.textContent = String(post.comment_count);
    commentBtn.append(commentIcon, commentCount);

    actionsBar.append(likeBtn, commentBtn);
    article.appendChild(actionsBar);

    // Inline Expandable Comments Drawer
    const commentsDrawer = document.createElement('div');
    commentsDrawer.className = 'comments-drawer';
    commentsDrawer.hidden = !openCommentDrawers.has(post.id);
    article.appendChild(commentsDrawer);

    async function loadAndRenderComments() {
      commentsDrawer.replaceChildren();
      const loadingP = document.createElement('p');
      loadingP.style.cssText = 'margin:0; font-size:0.82rem; color:var(--text-muted);';
      loadingP.textContent = 'Loading comments...';
      commentsDrawer.appendChild(loadingP);

      try {
        const data = await window.PulseAPI.comments.list(post.id, { limit: 20, offset: 0 });
        renderCommentsDrawer(data.comments || []);
      } catch (err) {
        commentsDrawer.replaceChildren();
        const errP = document.createElement('p');
        errP.style.cssText = 'margin:0; font-size:0.82rem; color:var(--danger);';
        errP.textContent = err.message || 'Failed to load comments';
        commentsDrawer.appendChild(errP);
      }
    }

    function renderCommentsDrawer(commentsList) {
      commentsDrawer.replaceChildren();

      if (state.user) {
        const form = document.createElement('form');
        form.className = 'comment-form';
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'comment-input';
        input.placeholder = 'Write a reply...';
        input.maxLength = 300;
        input.required = true;

        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.className = 'btn btn-primary btn-sm';
        submit.textContent = 'Reply';

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const text = input.value.trim();
          if (!text) return;
          submit.disabled = true;
          try {
            const res = await window.PulseAPI.comments.create(post.id, text);
            input.value = '';
            post.comment_count = res.comment_count;
            commentCount.textContent = String(post.comment_count);
            commentsList.push(res.comment);
            renderCommentsDrawer(commentsList);
            renderSidebarDiscovery();
          } catch (err) {
            window.PulseUI.showToast(err.message || 'Could not post comment', 'error');
          } finally {
            submit.disabled = false;
          }
        });

        form.append(input, submit);
        commentsDrawer.appendChild(form);
      } else {
        const guestPrompt = document.createElement('p');
        guestPrompt.style.cssText = 'margin:0; font-size:0.82rem; color:var(--text-muted);';
        const loginLink = document.createElement('a');
        loginLink.href = '/auth.html';
        loginLink.style.cssText = 'color:var(--accent-text); font-weight:600;';
        loginLink.textContent = 'Log in';
        guestPrompt.append(loginLink, document.createTextNode(' to join the discussion.'));
        commentsDrawer.appendChild(guestPrompt);
      }

      if (!commentsList.length) {
        const emptyP = document.createElement('p');
        emptyP.style.cssText = 'margin:0; font-size:0.82rem; color:var(--text-muted);';
        emptyP.textContent = 'No comments yet.';
        commentsDrawer.appendChild(emptyP);
        return;
      }

      const listEl = document.createElement('div');
      listEl.className = 'comment-list';

      commentsList.forEach((comment) => {
        const item = document.createElement('div');
        item.className = 'comment-item';

        const itemHeader = document.createElement('div');
        itemHeader.className = 'comment-item-header';

        const authorRow = document.createElement('a');
        authorRow.href = `/profile.html?u=${encodeURIComponent(comment.author.username)}`;
        authorRow.className = 'comment-author-row';
        authorRow.appendChild(window.PulseUI.createAvatar(comment.author, 'avatar-sm'));

        const nameSpan = document.createElement('span');
        nameSpan.className = 'post-author-name';
        nameSpan.style.fontSize = '0.84rem';
        nameSpan.textContent = comment.author.display_name;

        const handleSpan = document.createElement('span');
        handleSpan.className = 'post-author-handle';
        handleSpan.style.fontSize = '0.78rem';
        handleSpan.textContent = `@${comment.author.username} · ${window.PulseUI.formatRelativeTime(comment.createdAt)}${comment.is_edited ? ' · edited' : ''}`;

        authorRow.append(nameSpan, handleSpan);
        itemHeader.appendChild(authorRow);

        const textEl = document.createElement('p');
        textEl.className = 'comment-text';
        textEl.textContent = comment.text;

        if (state.user && comment.author && String(comment.author.id) === String(state.user.id)) {
          const actions = document.createElement('div');
          actions.className = 'post-owner-actions';

          const editCommentBtn = document.createElement('button');
          editCommentBtn.type = 'button';
          editCommentBtn.className = 'btn btn-ghost btn-sm';
          editCommentBtn.textContent = 'Edit';

          const delCommentBtn = document.createElement('button');
          delCommentBtn.type = 'button';
          delCommentBtn.className = 'btn btn-ghost btn-sm';
          delCommentBtn.style.color = 'var(--danger)';
          delCommentBtn.textContent = 'Delete';

          editCommentBtn.addEventListener('click', () => {
            const editRow = document.createElement('form');
            editRow.className = 'comment-edit-row';
            const editInput = document.createElement('input');
            editInput.type = 'text';
            editInput.className = 'comment-input';
            editInput.maxLength = 300;
            editInput.value = comment.text;

            const saveBtn = document.createElement('button');
            saveBtn.type = 'submit';
            saveBtn.className = 'btn btn-primary btn-sm';
            saveBtn.textContent = 'Save';

            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'btn btn-secondary btn-sm';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.addEventListener('click', () => renderCommentsDrawer(commentsList));

            editRow.addEventListener('submit', async (ev) => {
              ev.preventDefault();
              const nextText = editInput.value.trim();
              if (!nextText) return;
              saveBtn.disabled = true;
              try {
                const updated = await window.PulseAPI.comments.update(comment.id, nextText);
                comment.text = updated.comment.text;
                comment.is_edited = updated.comment.is_edited;
                renderCommentsDrawer(commentsList);
                window.PulseUI.showToast('Comment updated.', 'success');
              } catch (err) {
                window.PulseUI.showToast(err.message || 'Could not update comment', 'error');
                saveBtn.disabled = false;
              }
            });

            editRow.append(editInput, saveBtn, cancelBtn);
            textEl.replaceWith(editRow);
            editInput.focus();
          });

          delCommentBtn.addEventListener('click', async () => {
            delCommentBtn.disabled = true;
            try {
              const res = await window.PulseAPI.comments.remove(comment.id);
              const idx = commentsList.findIndex((c) => c.id === comment.id);
              if (idx !== -1) commentsList.splice(idx, 1);
              post.comment_count = res.comment_count;
              commentCount.textContent = String(post.comment_count);
              renderCommentsDrawer(commentsList);
              renderSidebarDiscovery();
              window.PulseUI.showToast('Comment deleted.', 'success');
            } catch (err) {
              window.PulseUI.showToast(err.message || 'Could not delete comment', 'error');
              delCommentBtn.disabled = false;
            }
          });

          actions.append(editCommentBtn, delCommentBtn);
          itemHeader.appendChild(actions);
        }

        item.append(itemHeader, textEl);
        listEl.appendChild(item);
      });

      commentsDrawer.appendChild(listEl);
    }

    commentBtn.addEventListener('click', () => {
      if (openCommentDrawers.has(post.id)) {
        openCommentDrawers.delete(post.id);
        commentsDrawer.hidden = true;
      } else {
        openCommentDrawers.add(post.id);
        commentsDrawer.hidden = false;
        loadAndRenderComments();
      }
    });

    if (openCommentDrawers.has(post.id)) {
      loadAndRenderComments();
    }

    return article;
  }

  function renderFeed() {
    renderSidebarDiscovery();

    if (!state.posts.length) {
      feedPagination.hidden = true;
      const isFollowingEmpty = state.tab === 'following';
      window.PulseUI.renderEmptyState(feedList, {
        title: state.searchQuery
          ? 'No matching dispatches'
          : isFollowingEmpty
          ? 'Your Following stream is quiet'
          : 'No dispatches yet',
        description: state.searchQuery
          ? 'Try another keyword or clear your search filter.'
          : isFollowingEmpty
          ? 'Follow creators or switch to Explore to read community dispatches.'
          : 'Be the first to publish an editorial note on Pulse.',
        actionLabel: state.searchQuery
          ? 'Clear search'
          : isFollowingEmpty
          ? 'Browse Explore'
          : null,
        onAction: state.searchQuery
          ? clearSearch
          : isFollowingEmpty
          ? () => switchFeedTab('explore')
          : null,
      });
      return;
    }

    const fragment = document.createDocumentFragment();
    state.posts.forEach((post) => {
      fragment.appendChild(createPostElement(post));
    });
    feedList.replaceChildren(fragment);
    feedPagination.hidden = !state.hasMore;
  }

  async function loadFeed({ reset = true } = {}) {
    if (reset) {
      state.offset = 0;
      state.posts = [];
      feedPagination.hidden = true;
      window.PulseUI.renderSkeletons(feedList, 3);
    } else {
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = 'Loading...';
    }

    try {
      const data = await window.PulseAPI.posts.list({
        tab: state.tab,
        limit: PAGE_LIMIT,
        offset: state.offset,
        q: state.searchQuery,
      });

      if (reset) {
        state.posts = data.posts;
      } else {
        state.posts = state.posts.concat(data.posts);
      }

      state.offset = state.posts.length;
      state.hasMore = Boolean(data.pagination && data.pagination.hasMore);
      renderFeed();
    } catch (err) {
      if (err.status === 401) {
        state.tab = 'explore';
        updateNavTabUI();
        requireLoginPrompt('view your Following feed');
        return;
      }
      window.PulseUI.showToast(err.message || 'Failed to load feed', 'error');
      if (reset) {
        window.PulseUI.renderEmptyState(feedList, {
          title: 'Could not load dispatches',
          description: err.message || 'Please try again.',
          actionLabel: 'Retry',
          onAction: () => loadFeed({ reset: true }),
        });
      }
    } finally {
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = 'Load more dispatches';
    }
  }

  function switchFeedTab(nextTab) {
    if (nextTab === 'following' && !state.user) {
      requireLoginPrompt('view your Following feed');
      return;
    }
    if (state.tab === nextTab) return;
    state.tab = nextTab;
    updateNavTabUI();
    loadFeed({ reset: true });
  }

  function applySearchQuery(val) {
    state.searchQuery = val;
    searchInput.value = val;
    mobileSearchInput.value = val;
    searchClearBtn.hidden = val.length === 0;
    if (val) {
      activeSearchLabel.textContent = `Showing dispatches matching "${val}"`;
      activeSearchBar.hidden = false;
    } else {
      activeSearchBar.hidden = true;
    }
    loadFeed({ reset: true });
  }

  function clearSearch() {
    applySearchQuery('');
  }

  // Composer image handling
  function clearComposerImage() {
    state.composerFile = null;
    if (state.composerPreviewUrl) {
      URL.revokeObjectURL(state.composerPreviewUrl);
      state.composerPreviewUrl = null;
    }
    composerImageInput.value = '';
    composerPreviewImg.src = '';
    composerPreviewWrap.hidden = true;
  }

  function setComposerImage(file) {
    if (!validateImageFile(file)) return;
    clearComposerImage();
    state.composerFile = file;
    state.composerPreviewUrl = URL.createObjectURL(file);
    composerPreviewImg.src = state.composerPreviewUrl;
    composerPreviewWrap.hidden = false;
  }

  function updateComposerState() {
    const len = composerTextarea.value.length;
    composerCharCount.textContent = `${len} / 500`;
    composerCharCount.classList.toggle('warn', len >= 450);
    composerSubmitBtn.disabled = composerTextarea.value.trim().length === 0 || len > 500;
  }

  composerTextarea.addEventListener('input', updateComposerState);
  composerImageInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      setComposerImage(e.target.files[0]);
    }
  });
  composerRemoveImgBtn.addEventListener('click', clearComposerImage);

  composerDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    composerDropzone.classList.add('drag-over');
  });
  composerDropzone.addEventListener('dragleave', () => {
    composerDropzone.classList.remove('drag-over');
  });
  composerDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    composerDropzone.classList.remove('drag-over');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) setComposerImage(file);
  });

  composerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) {
      requireLoginPrompt('create posts');
      return;
    }

    const text = composerTextarea.value.trim();
    if (!text) return;

    const formData = new FormData();
    formData.append('content', text);
    if (state.composerFile) {
      formData.append('image', state.composerFile);
    }

    composerSubmitBtn.disabled = true;
    composerSubmitBtn.textContent = 'Publishing...';

    try {
      const { post } = await window.PulseAPI.posts.create(formData);
      composerTextarea.value = '';
      clearComposerImage();
      updateComposerState();

      state.posts.unshift(post);
      state.offset += 1;
      renderFeed();
      window.PulseUI.showToast('Dispatch published!', 'success');
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Could not publish post', 'error');
    } finally {
      composerSubmitBtn.textContent = 'Publish';
      updateComposerState();
    }
  });

  // Edit Modal
  function clearEditPreview() {
    state.editFile = null;
    if (state.editPreviewUrl) {
      URL.revokeObjectURL(state.editPreviewUrl);
      state.editPreviewUrl = null;
    }
    editImageInput.value = '';
  }

  function openEditModal(post) {
    clearEditPreview();
    state.editingPostId = post.id;
    state.editRemoveImage = false;

    editContent.value = post.content;
    editCharCount.textContent = `${post.content.length} / 500`;

    if (post.image_url) {
      editPreviewImg.src = post.image_url;
      editPreviewWrap.hidden = false;
    } else {
      editPreviewImg.src = '';
      editPreviewWrap.hidden = true;
    }

    window.PulseUI.openModal(editModal);
    editContent.focus();
  }

  editContent.addEventListener('input', () => {
    const len = editContent.value.length;
    editCharCount.textContent = `${len} / 500`;
    editCharCount.classList.toggle('warn', len >= 450);
  });

  editImageInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !validateImageFile(file)) return;
    clearEditPreview();
    state.editFile = file;
    state.editRemoveImage = false;
    state.editPreviewUrl = URL.createObjectURL(file);
    editPreviewImg.src = state.editPreviewUrl;
    editPreviewWrap.hidden = false;
  });

  editRemoveImgBtn.addEventListener('click', () => {
    clearEditPreview();
    state.editRemoveImage = true;
    editPreviewImg.src = '';
    editPreviewWrap.hidden = true;
  });

  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.editingPostId) return;

    const text = editContent.value.trim();
    if (!text) {
      window.PulseUI.showToast('Post content cannot be empty.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('content', text);
    if (state.editFile) {
      formData.append('image', state.editFile);
    } else if (state.editRemoveImage) {
      formData.append('remove_image', 'true');
    }

    editSaveBtn.disabled = true;
    editSaveBtn.textContent = 'Saving...';

    try {
      const { post } = await window.PulseAPI.posts.update(state.editingPostId, formData);
      const idx = state.posts.findIndex((p) => p.id === post.id);
      if (idx !== -1) {
        state.posts[idx] = post;
      }
      renderFeed();
      clearEditPreview();
      window.PulseUI.closeModal(editModal);
      window.PulseUI.showToast('Dispatch updated.', 'success');
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Failed to update post', 'error');
    } finally {
      editSaveBtn.disabled = false;
      editSaveBtn.textContent = 'Save changes';
    }
  });

  // Delete Modal with optimistic UI rollback
  function openDeleteModal(postId) {
    state.deletingPostId = postId;
    window.PulseUI.openModal(deleteModal);
  }

  confirmDeleteBtn.addEventListener('click', async () => {
    const targetId = state.deletingPostId;
    if (!targetId) return;

    const previousPosts = [...state.posts];
    state.posts = state.posts.filter((p) => p.id !== targetId);
    renderFeed();
    window.PulseUI.closeModal(deleteModal);

    try {
      await window.PulseAPI.posts.remove(targetId);
      state.offset = Math.max(0, state.offset - 1);
      window.PulseUI.showToast('Dispatch deleted.', 'success');
    } catch (err) {
      state.posts = previousPosts;
      renderFeed();
      window.PulseUI.showToast(err.message || 'Failed to delete post', 'error');
    } finally {
      state.deletingPostId = null;
    }
  });

  // Navigation & Tab listeners
  tabExplore.addEventListener('click', () => switchFeedTab('explore'));
  tabFollowing.addEventListener('click', () => switchFeedTab('following'));
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchFeedTab(btn.dataset.navTab));
  });

  loadMoreBtn.addEventListener('click', () => loadFeed({ reset: false }));

  // Unified Live Search Dropdown (Users + Dispatches)
  let searchTimer = null;

  function closeSearchDropdowns() {
    searchDropdown.hidden = true;
    mobileSearchDropdown.hidden = true;
  }

  async function runLiveDropdownSearch(query, dropdownEl) {
    if (!query) {
      dropdownEl.hidden = true;
      dropdownEl.replaceChildren();
      return;
    }

    dropdownEl.hidden = false;
    dropdownEl.replaceChildren();
    const loadingP = document.createElement('p');
    loadingP.style.cssText = 'margin:0; font-size:0.82rem; color:var(--text-muted);';
    loadingP.textContent = 'Searching...';
    dropdownEl.appendChild(loadingP);

    try {
      const [usersData, postsData] = await Promise.all([
        window.PulseAPI.users.search(query, { limit: 5 }),
        window.PulseAPI.posts.list({ tab: 'explore', q: query, limit: 3 }),
      ]);

      const users = usersData.users || [];
      const posts = postsData.posts || [];
      dropdownEl.replaceChildren();

      if (!users.length && !posts.length) {
        const emptyP = document.createElement('p');
        emptyP.style.cssText = 'margin:0; font-size:0.84rem; color:var(--text-muted);';
        emptyP.textContent = `No users or dispatches found for "${query}".`;
        dropdownEl.appendChild(emptyP);
        return;
      }

      if (users.length) {
        const userSection = document.createElement('div');
        userSection.className = 'search-dropdown-section';
        const title = document.createElement('div');
        title.className = 'search-dropdown-title';
        title.textContent = 'People';
        userSection.appendChild(title);

        users.forEach((u) => {
          const row = document.createElement('div');
          row.className = 'search-user-row';

          const link = document.createElement('a');
          link.href = `/profile.html?u=${encodeURIComponent(u.username)}`;
          link.className = 'user-mini-info';
          link.appendChild(window.PulseUI.createAvatar(u, 'avatar-sm'));

          const textWrap = document.createElement('div');
          textWrap.className = 'user-mini-text';

          const nameEl = document.createElement('div');
          nameEl.className = 'user-mini-name';
          nameEl.textContent = u.display_name;

          const handleEl = document.createElement('div');
          handleEl.className = 'user-mini-handle';
          handleEl.textContent = `@${u.username}`;

          textWrap.append(nameEl, handleEl);
          link.appendChild(textWrap);
          row.appendChild(link);

          if (!u.is_self) {
            const followBtn = document.createElement('button');
            followBtn.type = 'button';
            bindInlineFollowButton(followBtn, u);
            row.appendChild(followBtn);
          }

          userSection.appendChild(row);
        });
        dropdownEl.appendChild(userSection);
      }

      if (posts.length) {
        const postSection = document.createElement('div');
        postSection.className = 'search-dropdown-section';
        const title = document.createElement('div');
        title.className = 'search-dropdown-title';
        title.textContent = 'Dispatches';
        postSection.appendChild(title);

        posts.forEach((p) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'search-post-row';

          const meta = document.createElement('div');
          meta.className = 'trending-meta';
          meta.textContent = `@${p.author.username}`;

          const snippet = document.createElement('div');
          snippet.className = 'trending-snippet';
          snippet.textContent = p.content;

          btn.append(meta, snippet);
          btn.addEventListener('click', () => {
            closeSearchDropdowns();
            applySearchQuery(query);
          });
          postSection.appendChild(btn);
        });

        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'btn btn-secondary btn-sm';
        allBtn.style.width = '100%';
        allBtn.textContent = `Filter feed for "${query}"`;
        allBtn.addEventListener('click', () => {
          closeSearchDropdowns();
          applySearchQuery(query);
        });
        postSection.appendChild(allBtn);

        dropdownEl.appendChild(postSection);
      }
    } catch (_err) {
      dropdownEl.replaceChildren();
      const errP = document.createElement('p');
      errP.style.cssText = 'margin:0; font-size:0.82rem; color:var(--danger);';
      errP.textContent = 'Search failed. Please try again.';
      dropdownEl.appendChild(errP);
    }
  }

  searchInput.addEventListener('input', () => {
    const val = searchInput.value.trim();
    searchClearBtn.hidden = val.length === 0;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      runLiveDropdownSearch(val, searchDropdown);
    }, 280);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      closeSearchDropdowns();
      applySearchQuery(searchInput.value.trim());
    } else if (e.key === 'Escape') {
      closeSearchDropdowns();
    }
  });

  mobileSearchInput.addEventListener('input', () => {
    const val = mobileSearchInput.value.trim();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      runLiveDropdownSearch(val, mobileSearchDropdown);
    }, 280);
  });

  mobileSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      closeSearchDropdowns();
      applySearchQuery(mobileSearchInput.value.trim());
    } else if (e.key === 'Escape') {
      closeSearchDropdowns();
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-box')) {
      closeSearchDropdowns();
    }
  });

  searchClearBtn.addEventListener('click', () => {
    closeSearchDropdowns();
    clearSearch();
  });
  clearSearchPill.addEventListener('click', () => {
    closeSearchDropdowns();
    clearSearch();
  });

  document.querySelectorAll('[data-topic]').forEach((pill) => {
    pill.addEventListener('click', () => {
      applySearchQuery(pill.dataset.topic);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Quick-focus triggers
  railComposeBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    composerTextarea.focus();
  });

  document.getElementById('mobile-compose-focus').addEventListener('click', () => {
    if (!state.user) {
      requireLoginPrompt('create posts');
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    composerTextarea.focus();
  });

  document.getElementById('mobile-search-focus').addEventListener('click', () => {
    mobileSearchBar.hidden = !mobileSearchBar.hidden;
    if (!mobileSearchBar.hidden) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      mobileSearchInput.focus();
    }
  });

  async function handleLogout() {
    try {
      await window.PulseAPI.auth.logout();
      state.user = null;
      if (state.tab === 'following') {
        state.tab = 'explore';
      }
      updateAuthUI();
      updateNavTabUI();
      window.PulseUI.showToast('Logged out.', 'success');
      loadWhoToFollow();
      loadFeed({ reset: true });
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Logout failed', 'error');
    }
  }

  logoutBtn.addEventListener('click', handleLogout);
  mobileLogoutBtn.addEventListener('click', handleLogout);

  // Bootstrap session + initial feed + Who to Follow
  try {
    const data = await window.PulseAPI.auth.me();
    state.user = data.user;
  } catch (_err) {
    state.user = null;
  }

  updateAuthUI();
  updateNavTabUI();
  loadWhoToFollow();
  await loadFeed({ reset: true });
});
