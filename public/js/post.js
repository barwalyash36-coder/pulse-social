document.addEventListener('DOMContentLoaded', async () => {
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const COMMENTS_LIMIT = 20;

  const HEART_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
  const COMMENT_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

  const state = {
    currentUser: null,
    post: null,
    comments: [],
    commentsOffset: 0,
    commentsHasMore: false,
    likingInFlight: false,
    editFile: null,
    editPreviewUrl: null,
    editRemoveImage: false,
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

  const postDetailContainer = document.getElementById('post-detail-container');
  const commentsSection = document.getElementById('post-comments-section');
  const commentsTotalEl = document.getElementById('post-comments-total');
  const commentComposerEl = document.getElementById('post-comment-composer');
  const commentsListEl = document.getElementById('post-comments-list');
  const commentsPaginationEl = document.getElementById('post-comments-pagination');
  const commentsLoadMoreBtn = document.getElementById('post-comments-load-more');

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

  function updateAuthUI() {
    const isAuth = Boolean(state.currentUser);
    railUserCard.hidden = !isAuth;
    railProfileLink.hidden = !isAuth;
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
      mobileProfileLink.href = '/auth.html';
    }
  }

  function requireLoginPrompt(actionText) {
    window.PulseUI.showToast(`Please log in to ${actionText}.`, 'info');
    setTimeout(() => {
      window.location.href = '/auth.html';
    }, 650);
  }

  function renderPostNotFound() {
    commentsSection.hidden = true;
    document.title = 'Dispatch Not Found — Pulse';
    window.PulseUI.renderEmptyState(postDetailContainer, {
      title: 'Dispatch not found',
      description: 'This post may have been deleted or the link is invalid.',
      actionLabel: 'Back to Explore',
      onAction: () => {
        window.location.href = '/index.html';
      },
    });
  }

  function renderPostDetail() {
    const post = state.post;
    if (!post) return;

    document.title = `${post.author.display_name}: "${post.content.slice(0, 40)}" — Pulse`;

    const article = document.createElement('article');
    const isMediaPost = Boolean(post.image_url);
    article.className = `post-card ${isMediaPost ? 'post-card--media' : 'post-card--text'}`;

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

    const timestamp = document.createElement('span');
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

    if (state.currentUser && String(post.author.id) === String(state.currentUser.id)) {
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
      deleteBtn.addEventListener('click', () => window.PulseUI.openModal(deleteModal));

      ownerActions.append(editBtn, deleteBtn);
      topRow.appendChild(ownerActions);
    }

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
      if (state.likingInFlight) return;
      state.likingInFlight = true;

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
      } catch (err) {
        post.is_liked = prevLiked;
        post.like_count = prevCount;
        likeBtn.classList.toggle('liked', prevLiked);
        likeCount.textContent = String(prevCount);
        window.PulseUI.showToast(err.message || 'Could not update like', 'error');
      } finally {
        state.likingInFlight = false;
      }
    });

    const commentBtn = document.createElement('button');
    commentBtn.type = 'button';
    commentBtn.className = 'post-action-btn';
    const commentIcon = document.createElement('span');
    commentIcon.innerHTML = COMMENT_SVG;
    const commentCount = document.createElement('span');
    commentCount.id = 'post-action-comment-count';
    commentCount.textContent = String(post.comment_count);
    commentBtn.append(commentIcon, commentCount);
    commentBtn.addEventListener('click', () => {
      const input = document.getElementById('post-comment-input');
      if (input) input.focus();
    });

    actionsBar.append(likeBtn, commentBtn);
    article.appendChild(actionsBar);

    postDetailContainer.replaceChildren(article);
  }

  function renderCommentComposer() {
    commentComposerEl.replaceChildren();
    if (!state.currentUser) {
      const banner = document.createElement('div');
      banner.className = 'guest-banner';
      banner.style.marginTop = '0';

      const msg = document.createElement('p');
      msg.textContent = 'Log in to add a comment to this discussion.';

      const loginLink = document.createElement('a');
      loginLink.href = '/auth.html';
      loginLink.className = 'btn btn-primary btn-sm';
      loginLink.textContent = 'Log in';

      banner.append(msg, loginLink);
      commentComposerEl.appendChild(banner);
      return;
    }

    const form = document.createElement('form');
    form.className = 'comment-form';

    const input = document.createElement('input');
    input.id = 'post-comment-input';
    input.type = 'text';
    input.className = 'comment-input';
    input.placeholder = 'Write a thoughtful reply...';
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
        const res = await window.PulseAPI.comments.create(state.post.id, text);
        input.value = '';
        state.comments.push(res.comment);
        state.commentsOffset += 1;
        state.post.comment_count = res.comment_count;
        renderComments();
      } catch (err) {
        window.PulseUI.showToast(err.message || 'Could not post comment', 'error');
      } finally {
        submit.disabled = false;
      }
    });

    form.append(input, submit);
    commentComposerEl.appendChild(form);
  }

  function renderComments() {
    commentsTotalEl.textContent = `${state.post.comment_count} ${
      state.post.comment_count === 1 ? 'reply' : 'replies'
    }`;
    const actionCount = document.getElementById('post-action-comment-count');
    if (actionCount) actionCount.textContent = String(state.post.comment_count);

    commentsListEl.replaceChildren();

    if (!state.comments.length) {
      const emptyP = document.createElement('p');
      emptyP.style.cssText = 'margin: 12px 0; font-size: 0.9rem; color: var(--text-muted);';
      emptyP.textContent = 'No comments yet. Start the discussion above.';
      commentsListEl.appendChild(emptyP);
      commentsPaginationEl.hidden = true;
      return;
    }

    const frag = document.createDocumentFragment();
    state.comments.forEach((comment) => {
      const item = document.createElement('div');
      item.className = 'comment-item';

      const itemHeader = document.createElement('div');
      itemHeader.className = 'comment-item-header';

      const authorLink = document.createElement('a');
      authorLink.href = `/profile.html?u=${encodeURIComponent(comment.author.username)}`;
      authorLink.className = 'comment-author-row';
      authorLink.appendChild(window.PulseUI.createAvatar(comment.author, 'avatar-sm'));

      const nameSpan = document.createElement('span');
      nameSpan.className = 'post-author-name';
      nameSpan.style.fontSize = '0.86rem';
      nameSpan.textContent = comment.author.display_name;

      const handleSpan = document.createElement('span');
      handleSpan.className = 'post-author-handle';
      handleSpan.style.fontSize = '0.78rem';
      handleSpan.textContent = `@${comment.author.username} · ${window.PulseUI.formatRelativeTime(comment.createdAt)}${comment.is_edited ? ' · edited' : ''}`;

      authorLink.append(nameSpan, handleSpan);
      itemHeader.appendChild(authorLink);

      const textEl = document.createElement('p');
      textEl.className = 'comment-text';
      textEl.textContent = comment.text;

      if (state.currentUser && String(comment.author.id) === String(state.currentUser.id)) {
        const actions = document.createElement('div');
        actions.className = 'post-owner-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-ghost btn-sm';
        editBtn.textContent = 'Edit';

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-ghost btn-sm';
        delBtn.style.color = 'var(--danger)';
        delBtn.textContent = 'Delete';

        editBtn.addEventListener('click', () => {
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
          cancelBtn.addEventListener('click', renderComments);

          editRow.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const nextText = editInput.value.trim();
            if (!nextText) return;
            saveBtn.disabled = true;
            try {
              const updated = await window.PulseAPI.comments.update(comment.id, nextText);
              comment.text = updated.comment.text;
              comment.is_edited = updated.comment.is_edited;
              renderComments();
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

        delBtn.addEventListener('click', async () => {
          delBtn.disabled = true;
          try {
            const res = await window.PulseAPI.comments.remove(comment.id);
            state.comments = state.comments.filter((c) => c.id !== comment.id);
            state.commentsOffset = Math.max(0, state.commentsOffset - 1);
            state.post.comment_count = res.comment_count;
            renderComments();
            window.PulseUI.showToast('Comment deleted.', 'success');
          } catch (err) {
            window.PulseUI.showToast(err.message || 'Could not delete comment', 'error');
            delBtn.disabled = false;
          }
        });

        actions.append(editBtn, delBtn);
        itemHeader.appendChild(actions);
      }

      item.append(itemHeader, textEl);
      frag.appendChild(item);
    });

    commentsListEl.appendChild(frag);
    commentsPaginationEl.hidden = !state.commentsHasMore;
  }

  async function loadComments({ reset = true } = {}) {
    if (!state.post) return;
    if (reset) {
      state.commentsOffset = 0;
      state.comments = [];
    } else {
      commentsLoadMoreBtn.disabled = true;
      commentsLoadMoreBtn.textContent = 'Loading...';
    }

    try {
      const data = await window.PulseAPI.comments.list(state.post.id, {
        limit: COMMENTS_LIMIT,
        offset: state.commentsOffset,
      });
      state.comments = reset ? data.comments : state.comments.concat(data.comments);
      state.commentsOffset = state.comments.length;
      state.commentsHasMore = Boolean(data.pagination && data.pagination.hasMore);
      renderComments();
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Could not load comments', 'error');
    } finally {
      commentsLoadMoreBtn.disabled = false;
      commentsLoadMoreBtn.textContent = 'Load more comments';
    }
  }

  // Edit & Delete Post Modals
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
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      window.PulseUI.showToast('Only JPG, PNG, and WebP images are supported.', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      window.PulseUI.showToast('Image must be 5 MB or smaller.', 'error');
      return;
    }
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
    if (!state.post) return;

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
      const { post } = await window.PulseAPI.posts.update(state.post.id, formData);
      state.post = post;
      renderPostDetail();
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

  confirmDeleteBtn.addEventListener('click', async () => {
    if (!state.post) return;
    confirmDeleteBtn.disabled = true;
    try {
      await window.PulseAPI.posts.remove(state.post.id);
      window.PulseUI.showToast('Dispatch deleted.', 'success');
      window.location.href = '/index.html';
    } catch (err) {
      window.PulseUI.showToast(err.message || 'Failed to delete post', 'error');
      confirmDeleteBtn.disabled = false;
    }
  });

  commentsLoadMoreBtn.addEventListener('click', () => loadComments({ reset: false }));

  async function handleLogout() {
    try {
      await window.PulseAPI.auth.logout();
      state.currentUser = null;
      updateAuthUI();
      renderPostDetail();
      renderCommentComposer();
      renderComments();
      window.PulseUI.showToast('Logged out.', 'success');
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

  const postId = new URLSearchParams(window.location.search).get('id');
  if (!postId) {
    renderPostNotFound();
    return;
  }

  window.PulseUI.renderSkeletons(postDetailContainer, 1);

  try {
    const data = await window.PulseAPI.posts.get(postId);
    state.post = data.post;
    renderPostDetail();
    commentsSection.hidden = false;
    renderCommentComposer();
    await loadComments({ reset: true });
  } catch (_err) {
    renderPostNotFound();
  }
});
