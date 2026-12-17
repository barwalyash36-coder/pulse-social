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
    currentUser: null,
    profile: null,
    activeTab: 'posts',
    posts: [],
    offset: 0,
    hasMore: false,
    avatarFile: null,
    avatarPreviewUrl: null,
    removeAvatar: false,
  };

  const railUserCard = document.getElementById('rail-user-card');
  const railUserLink = document.getElementById('rail-user-link');
  const railUserAvatar = document.getElementById('rail-user-avatar');
  const railUserName = document.getElementById('rail-user-name');
  const railUserHandle = document.getElementById('rail-user-handle');
  const railLoginCta = document.getElementById('rail-login-cta');
  const railProfileLink = document.getElementById('rail-profile-link');
  const mobileProfileLink = document.getElementById('mobile-profile-link');
  const logoutBtn = document.getElementById('logout-btn');
  const mobileLoginBtn = document.getElementById('mobile-login-btn');
  const mobileLogoutBtn = document.getElementById('mobile-logout-btn');

  const profilePageTitle = document.getElementById('profile-page-title');
  const profileContainer = document.getElementById('profile-container');
  const profileTabsBar = document.getElementById('profile-tabs-bar');
  const tabPostsBtn = document.getElementById('profile-tab-posts');
  const tabLikesBtn = document.getElementById('profile-tab-likes');
  const profileFeedList = document.getElementById('profile-feed-list');
  const profilePagination = document.getElementById('profile-pagination');
  const loadMoreBtn = document.getElementById('profile-load-more-btn');

  const followModal = document.getElementById('follow-list-modal');
  const followModalTitle = document.getElementById('follow-modal-title');
  const followModalBody = document.getElementById('follow-list-body');

  const editProfileModal = document.getElementById('edit-profile-modal');
  const editProfileForm = document.getElementById('edit-profile-form');
  const editAvatarPreview = document.getElementById('edit-avatar-preview');
  const editAvatarInput = document.getElementById('edit-avatar-input');
  const editRemoveAvatarBtn = document.getElementById('edit-remove-avatar-btn');
  const editDisplayNameInput = document.getElementById('edit-display-name');
  const editBioInput = document.getElementById('edit-bio');
  const editBioCount = document.getElementById('edit-bio-count');
  const editProfileSaveBtn = document.getElementById('edit-profile-save-btn');

  function updateAuthUI() {
    const isAuth = Boolean(state.currentUser);
    railUserCard.hidden = !isAuth;
    railLoginCta.hidden = isAuth;
    mobileLoginBtn.hidden = isAuth;
    mobileLogoutBtn.hidden = !isAuth;

    if (isAuth) {
      const ownUrl = `/profile.html?u=${encodeURIComponent(state.currentUser.username)}`;
      railProfileLink.href = ownUrl;
      mobileProfileLink.href = ownUrl;
      railUserLink.href = ownUrl;
      railUserAvatar.replaceChildren(window.PulseUI.createAvatar(state.currentUser, 'avatar-sm'));
      railUserName.textContent = state.currentUser.display_name;
      railUserHandle.textContent = `@${state.currentUser.username}`;
    } else {
      railProfileLink.href = '/auth.html';
      mobileProfileLink.href = '/auth.html';
    }
  }

  function requireLoginPrompt(actionText) {
    window.PulseUI.showToast(`Please log in to ${actionText}.`, 'info');
    setTimeout(() => {
      window.location.href = '/auth.html';
    }, 650);
  }

  function formatJoinDate(isoDate) {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return '';
    return `Joined ${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
  }

  function bindFollowButtonBehavior(btn, targetUserId, stateObj, onCountChange) {
    let inFlight = false;

    function syncLabel(isFollowing, isHovered = false) {
      btn.className = `btn btn-sm ${isFollowing ? 'btn-following' : 'btn-primary'}`;
      if (isFollowing) {
        btn.textContent = isHovered ? 'Unfollow' : 'Following';
      } else {
        btn.textContent = 'Follow';
      }
    }

    syncLabel(stateObj.is_following);

    btn.addEventListener('mouseenter', () => {
      if (stateObj.is_following) syncLabel(true, true);
    });
    btn.addEventListener('mouseleave', () => {
      syncLabel(stateObj.is_following, false);
    });

    btn.addEventListener('click', async () => {
      if (!state.currentUser) {
        requireLoginPrompt('follow users');
        return;
      }
      if (inFlight) return;
      inFlight = true;

      const prevFollowing = stateObj.is_following;
      const prevFollowers = stateObj.followers_count;

      stateObj.is_following = !prevFollowing;
      if (typeof stateObj.followers_count === 'number') {
        stateObj.followers_count = Math.max(0, prevFollowers + (stateObj.is_following ? 1 : -1));
      }
      syncLabel(stateObj.is_following);
      if (onCountChange) onCountChange(stateObj.followers_count);

      try {
        const res = await window.PulseAPI.users.toggleFollow(targetUserId);
        stateObj.is_following = res.following;
        if (typeof stateObj.followers_count === 'number') {
          stateObj.followers_count = res.followers_count;
        }
        syncLabel(stateObj.is_following);
        if (onCountChange) onCountChange(res.followers_count);
      } catch (err) {
        stateObj.is_following = prevFollowing;
        if (typeof stateObj.followers_count === 'number') {
          stateObj.followers_count = prevFollowers;
        }
        syncLabel(prevFollowing);
        if (onCountChange) onCountChange(prevFollowers);
        window.PulseUI.showToast(err.message || 'Could not update follow state', 'error');
      } finally {
        inFlight = false;
      }
    });
  }

  async function openFollowModal(mode) {
    if (!state.profile) return;
    followModalTitle.textContent = mode === 'followers' ? 'Followers' : 'Following';
    followModalBody.replaceChildren();

    const loadingP = document.createElement('p');
    loadingP.style.cssText = 'margin:0; font-size:0.88rem; color:var(--text-muted);';
    loadingP.textContent = 'Loading...';
    followModalBody.appendChild(loadingP);

    window.PulseUI.openModal(followModal);

    try {
      const data =
        mode === 'followers'
          ? await window.PulseAPI.users.followers(state.profile.id)
          : await window.PulseAPI.users.following(state.profile.id);

      const users = data.users || [];
      followModalBody.replaceChildren();

      if (!users.length) {
        const emptyP = document.createElement('p');
        emptyP.style.cssText = 'margin:0; font-size:0.9rem; color:var(--text-muted);';
        emptyP.textContent =
          mode === 'followers' ? 'No followers yet.' : 'Not following anyone yet.';
        followModalBody.appendChild(emptyP);
        return;
      }

      const listEl = document.createElement('div');
      listEl.className = 'follow-list';

      users.forEach((u) => {
        const item = document.createElement('div');
        item.className = 'follow-list-item';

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
        item.appendChild(link);

        if (!u.is_self) {
          const btn = document.createElement('button');
          btn.type = 'button';
          bindFollowButtonBehavior(btn, u.id, u, () => {
            if (state.profile.is_own_profile && mode === 'following') {
              loadProfile(state.profile.username);
            }
          });
          item.appendChild(btn);
        }

        listEl.appendChild(item);
      });

      followModalBody.appendChild(listEl);
    } catch (err) {
      followModalBody.replaceChildren();
      const errP = document.createElement('p');
      errP.style.cssText = 'margin:0; font-size:0.88rem; color:var(--danger);';
      errP.textContent = err.message || 'Could not load list';
      followModalBody.appendChild(errP);
    }
  }

  // Edit Profile Modal logic
  function clearAvatarSelection() {
    state.avatarFile = null;
    if (state.avatarPreviewUrl) {
      URL.revokeObjectURL(state.avatarPreviewUrl);
      state.avatarPreviewUrl = null;
    }
    editAvatarInput.value = '';
  }

  function renderEditAvatarPreview(previewUser) {
    editAvatarPreview.replaceChildren(window.PulseUI.createAvatar(previewUser, 'avatar-lg'));
  }

  function openEditProfileModal() {
    if (!state.profile || !state.profile.is_own_profile) return;
    clearAvatarSelection();
    state.removeAvatar = false;

    editDisplayNameInput.value = state.profile.display_name || '';
    editBioInput.value = state.profile.bio || '';
    editBioCount.textContent = `${editBioInput.value.length} / 160`;
    editBioCount.classList.toggle('warn', editBioInput.value.length >= 145);

    renderEditAvatarPreview(state.profile);
    window.PulseUI.openModal(editProfileModal);
    editDisplayNameInput.focus();
  }

  editBioInput.addEventListener('input', () => {
    const len = editBioInput.value.length;
    editBioCount.textContent = `${len} / 160`;
    editBioCount.classList.toggle('warn', len >= 145);
  });

  editAvatarInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      window.PulseUI.showToast('Only JPG, PNG, and WebP images are supported.', 'error');
      editAvatarInput.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      window.PulseUI.showToast('Avatar image must be 5 MB or smaller.', 'error');
      editAvatarInput.value = '';
      return;
    }

    clearAvatarSelection();
    state.avatarFile = file;
    state.removeAvatar = false;
    state.avatarPreviewUrl = URL.createObjectURL(file);
    renderEditAvatarPreview({
      ...state.profile,
      profile_pic: state.avatarPreviewUrl,
    });
  });

  editRemoveAvatarBtn.addEventListener('click', () => {
    clearAvatarSelection();
    state.removeAvatar = true;
    renderEditAvatarPreview({
      ...state.profile,
      profile_pic: null,
    });
  });

  editProfileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const displayName = editDisplayNameInput.value.trim();
    const bio = editBioInput.value.trim();

    if (!displayName || displayName.length > 50) {
      window.PulseUI.showToast('Display name must be between 1 and 50 characters.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('display_name', displayName);
    formData.append('bio', bio);
    if (state.avatarFile) {
      formData.append('profile_pic', state.avatarFile);
    } else if (state.removeAvatar) {
      formData.append('remove_avatar', 'true');
    }

    editProfileSaveBtn.disabled = true;
    editProfileSaveBtn.textContent = 'Saving...';

    try {
      const { user: updated } = await window.PulseAPI.users.updateMe(formData);
      state.currentUser = updated;
      state.profile = {
        ...state.profile,
        display_name: updated.display_name,
        bio: updated.bio,
        profile_pic: updated.profile_pic,
      };
      clearAvatarSelection();
      updateAuthUI();
      renderProfile(state.profile);
      await loadTabFeed({ reset: true });
      window.PulseUI.closeModal(editProfileModal);
      window.PulseUI.showToast('Profile updated!', 'success');
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Could not update profile', 'error');
    } finally {
      editProfileSaveBtn.disabled = false;
      editProfileSaveBtn.textContent = 'Save profile';
    }
  });

  // Render Profile Post Card (with Like + Comments Drawer)
  function createPostElement(post) {
    const article = document.createElement('article');
    const isMediaPost = Boolean(post.image_url);
    article.className = `post-card ${isMediaPost ? 'post-card--media' : 'post-card--text'}`;
    article.dataset.postId = post.id;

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
    article.appendChild(topRow);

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
      if (!state.currentUser) {
        requireLoginPrompt('like posts');
        return;
      }
      if (likingPosts.has(post.id)) return;
      likingPosts.add(post.id);

      const prevLiked = post.is_liked;
      const prevCount = post.like_count;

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
        if (state.activeTab === 'likes' && state.profile.is_own_profile && !res.liked) {
          state.posts = state.posts.filter((p) => p.id !== post.id);
          renderTabFeed();
        }
      } catch (err) {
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

      if (state.currentUser) {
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

        form.addEventListener('submit', async (ev) => {
          ev.preventDefault();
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
          } catch (err) {
            window.PulseUI.showToast(err.message || 'Could not post comment', 'error');
          } finally {
            submit.disabled = false;
          }
        });

        form.append(input, submit);
        commentsDrawer.appendChild(form);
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

        const authorRowLink = document.createElement('a');
        authorRowLink.href = `/profile.html?u=${encodeURIComponent(comment.author.username)}`;
        authorRowLink.className = 'comment-author-row';
        authorRowLink.appendChild(window.PulseUI.createAvatar(comment.author, 'avatar-sm'));

        const nameSpan = document.createElement('span');
        nameSpan.className = 'post-author-name';
        nameSpan.style.fontSize = '0.84rem';
        nameSpan.textContent = comment.author.display_name;

        const handleSpan = document.createElement('span');
        handleSpan.className = 'post-author-handle';
        handleSpan.style.fontSize = '0.78rem';
        handleSpan.textContent = `@${comment.author.username} · ${window.PulseUI.formatRelativeTime(comment.createdAt)}`;

        authorRowLink.append(nameSpan, handleSpan);
        itemHeader.appendChild(authorRowLink);

        const textEl = document.createElement('p');
        textEl.className = 'comment-text';
        textEl.textContent = comment.text;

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

  function renderTabFeed() {
    profileFeedList.querySelectorAll('.skeleton-card').forEach((el) => el.remove());
    if (!state.posts.length) {
      profilePagination.hidden = true;
      const isLikesTab = state.activeTab === 'likes';
      window.PulseUI.renderEmptyState(profileFeedList, {
        title: isLikesTab ? 'No liked dispatches yet' : 'No dispatches published yet',
        description: isLikesTab
          ? `@${state.profile.username} has not liked any posts yet.`
          : `@${state.profile.username} has not published any posts yet.`,
        actionLabel: state.profile.is_own_profile && !isLikesTab ? 'Write a post' : null,
        onAction:
          state.profile.is_own_profile && !isLikesTab
            ? () => {
                window.location.href = '/index.html';
              }
            : null,
      });
      return;
    }

    const fragment = document.createDocumentFragment();
    state.posts.forEach((post) => {
      fragment.appendChild(createPostElement(post));
    });
    profileFeedList.replaceChildren(fragment);
    profilePagination.hidden = !state.hasMore;
  }

  async function loadTabFeed({ reset = true } = {}) {
    if (!state.profile) return;

    if (reset) {
      state.offset = 0;
      state.posts = [];
      profilePagination.hidden = true;
      window.PulseUI.renderSkeletons(profileFeedList, 2);
    } else {
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = 'Loading...';
    }

    try {
      const data =
        state.activeTab === 'likes'
          ? await window.PulseAPI.users.getLikes(state.profile.username, {
              limit: PAGE_LIMIT,
              offset: state.offset,
            })
          : await window.PulseAPI.users.getPosts(state.profile.username, {
              limit: PAGE_LIMIT,
              offset: state.offset,
            });

      if (reset) {
        state.posts = data.posts;
      } else {
        state.posts = state.posts.concat(data.posts);
      }

      state.offset = state.posts.length;
      state.hasMore = Boolean(data.pagination && data.pagination.hasMore);
      renderTabFeed();
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Could not load dispatches', 'error');
      if (reset) {
        window.PulseUI.renderEmptyState(profileFeedList, {
          title: 'Could not load dispatches',
          description: err.message || 'Please try again.',
        });
      }
    } finally {
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = 'Load more dispatches';
    }
  }

  function switchProfileTab(nextTab) {
    if (state.activeTab === nextTab) return;
    state.activeTab = nextTab;
    const isPosts = nextTab === 'posts';
    tabPostsBtn.classList.toggle('active', isPosts);
    tabPostsBtn.setAttribute('aria-selected', String(isPosts));
    tabLikesBtn.classList.toggle('active', !isPosts);
    tabLikesBtn.setAttribute('aria-selected', String(!isPosts));
    loadTabFeed({ reset: true });
  }

  tabPostsBtn.addEventListener('click', () => switchProfileTab('posts'));
  tabLikesBtn.addEventListener('click', () => switchProfileTab('likes'));
  loadMoreBtn.addEventListener('click', () => loadTabFeed({ reset: false }));

  function renderProfile(profile) {
    profilePageTitle.textContent = profile.display_name;
    document.title = `${profile.display_name} (@${profile.username}) — Pulse`;

    const card = document.createElement('section');
    card.className = 'profile-card';

    const topRow = document.createElement('div');
    topRow.className = 'profile-top-row';

    const identity = document.createElement('div');
    identity.className = 'profile-identity';
    identity.appendChild(window.PulseUI.createAvatar(profile, 'avatar-lg'));

    const namesWrap = document.createElement('div');
    const nameEl = document.createElement('h2');
    nameEl.className = 'profile-name';
    nameEl.textContent = profile.display_name;

    const handleEl = document.createElement('div');
    handleEl.className = 'profile-handle';
    handleEl.textContent = `@${profile.username}`;

    namesWrap.append(nameEl, handleEl);
    identity.appendChild(namesWrap);
    topRow.appendChild(identity);

    if (profile.is_own_profile) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.textContent = 'Edit profile';
      editBtn.addEventListener('click', openEditProfileModal);
      topRow.appendChild(editBtn);
    } else {
      const followBtn = document.createElement('button');
      followBtn.type = 'button';
      topRow.appendChild(followBtn);
      bindFollowButtonBehavior(followBtn, profile.id, profile, (nextCount) => {
        const countEl = document.getElementById('profile-followers-count');
        if (countEl && typeof nextCount === 'number') {
          countEl.textContent = String(nextCount);
        }
      });
    }

    card.appendChild(topRow);

    if (profile.bio) {
      const bioEl = document.createElement('p');
      bioEl.className = 'profile-bio';
      bioEl.textContent = profile.bio;
      card.appendChild(bioEl);
    }

    const metaRow = document.createElement('div');
    metaRow.className = 'profile-meta-row';
    metaRow.textContent = formatJoinDate(profile.createdAt);
    card.appendChild(metaRow);

    const statsRow = document.createElement('div');
    statsRow.className = 'profile-stats-row';

    const postsStat = document.createElement('div');
    postsStat.className = 'profile-stat';
    const postsVal = document.createElement('span');
    postsVal.className = 'profile-stat-value';
    postsVal.textContent = String(profile.posts_count);
    postsStat.append(postsVal, document.createTextNode(' Posts'));

    const followersBtn = document.createElement('button');
    followersBtn.type = 'button';
    followersBtn.className = 'profile-stat profile-stat-btn';
    const followersVal = document.createElement('span');
    followersVal.id = 'profile-followers-count';
    followersVal.className = 'profile-stat-value';
    followersVal.textContent = String(profile.followers_count);
    followersBtn.append(followersVal, document.createTextNode(' Followers'));
    followersBtn.addEventListener('click', () => openFollowModal('followers'));

    const followingBtn = document.createElement('button');
    followingBtn.type = 'button';
    followingBtn.className = 'profile-stat profile-stat-btn';
    const followingVal = document.createElement('span');
    followingVal.id = 'profile-following-count';
    followingVal.className = 'profile-stat-value';
    followingVal.textContent = String(profile.following_count);
    followingBtn.append(followingVal, document.createTextNode(' Following'));
    followingBtn.addEventListener('click', () => openFollowModal('following'));

    statsRow.append(postsStat, followersBtn, followingBtn);
    card.appendChild(statsRow);

    profileContainer.replaceChildren(card);
    profileTabsBar.hidden = false;
  }

  async function loadProfile(username) {
    profileTabsBar.hidden = true;
    profileFeedList.replaceChildren();
    profilePagination.hidden = true;
    window.PulseUI.renderSkeletons(profileContainer, 2);

    try {
      const data = await window.PulseAPI.users.getProfile(username);
      state.profile = data.user;
      renderProfile(state.profile);
      await loadTabFeed({ reset: true });
    } catch (err) {
      window.PulseUI.renderEmptyState(profileContainer, {
        title: err.status === 404 ? 'Profile not found' : 'Could not load profile',
        description:
          err.status === 404
            ? `No account matches "@${username}".`
            : err.message || 'Please try again.',
        actionLabel: 'Back to Explore',
        onAction: () => {
          window.location.href = '/index.html';
        },
      });
    }
  }

  async function handleLogout() {
    try {
      await window.PulseAPI.auth.logout();
      state.currentUser = null;
      updateAuthUI();
      window.PulseUI.showToast('Logged out.', 'success');
      if (state.profile) {
        loadProfile(state.profile.username);
      }
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Logout failed', 'error');
    }
  }

  logoutBtn.addEventListener('click', handleLogout);
  mobileLogoutBtn.addEventListener('click', handleLogout);

  try {
    const me = await window.PulseAPI.auth.me();
    state.currentUser = me.user;
  } catch (_err) {
    state.currentUser = null;
  }

  updateAuthUI();

  const params = new URLSearchParams(window.location.search);
  const requestedUsername = params.get('u') || (state.currentUser && state.currentUser.username);

  if (!requestedUsername) {
    window.location.replace('/auth.html');
    return;
  }

  await loadProfile(requestedUsername);
});
