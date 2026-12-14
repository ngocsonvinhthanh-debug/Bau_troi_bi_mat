/**
 * app.js — Điều khiển giao diện, tương tác 3D và đồng bộ sao chung toàn cầu (Realtime).
 */
(async function () {
  const canvas = document.getElementById('sky-canvas');
  const tooltipEl = document.getElementById('star-tooltip');
  const starCountNum = document.getElementById('star-count-num');
  const skyHint = document.getElementById('sky-hint');
  const toastEl = document.getElementById('toast');

  // Sound toggle
  const btnSound = document.getElementById('btn-sound');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const iconSoundOn = document.getElementById('icon-sound-on');

  // Mood filter
  const filterChips = document.querySelectorAll('.filter-chip');

  // Bottom dock
  const btnRandom = document.getElementById('btn-random');
  const btnCompose = document.getElementById('btn-compose');

  // Read Modal
  const modalRead = document.getElementById('modal-read');
  const closeRead = document.getElementById('close-read');
  const readStarOrb = document.getElementById('read-star-orb');
  const readMoodLabel = document.getElementById('read-mood-label');
  const readMessage = document.getElementById('read-message');
  const readAuthor = document.getElementById('read-author');
  const readTime = document.getElementById('read-time');
  const btnHug = document.getElementById('btn-hug');
  const hugCount = document.getElementById('hug-count');
  const btnStory = document.getElementById('btn-story');

  // Comments inside Read Modal
  const commentsCountEl = document.getElementById('comments-count');
  const commentsListEl = document.getElementById('comments-list');
  const commentForm = document.getElementById('comment-form');
  const inputCommentAuthor = document.getElementById('input-comment-author');
  const inputCommentText = document.getElementById('input-comment-text');
  const btnSendComment = document.getElementById('btn-send-comment');
  const commentError = document.getElementById('comment-error');

  // Compose Modal
  const modalCompose = document.getElementById('modal-compose');
  const closeCompose = document.getElementById('close-compose');
  const composeForm = document.getElementById('compose-form');
  const moodOptions = document.querySelectorAll('.mood-option');
  const inputMessage = document.getElementById('input-message');
  const inputAuthor = document.getElementById('input-author');
  const charCount = document.getElementById('char-count');
  const formError = document.getElementById('form-error');
  const btnSubmitStar = document.getElementById('btn-submit-star');

  // State
  let stars = [];
  let activeFilter = 'all';
  let currentReadStar = null;
  let currentComments = [];
  let selectedComposeMood = 'hope';
  let toastTimer = null;
  const recentlySubmittedIds = new Set();
  const recentlySubmittedCommentIds = new Set();

  function updateStarCounter() {
    starCountNum.textContent = stars.length;
  }

  function showToast(msg, duration = 2800) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, duration);
  }

  // Khởi tạo bầu trời 3D
  const sky = new window.NightSky(canvas, {
    tooltipEl,
    onStarSelect(star) {
      window.SkyAudio.playStarClick();
      openReadModal(star);
    },
    onFirstInteract() {
      skyHint.classList.add('fade-out');
    },
  });

  // Tải toàn bộ sao (từ Supabase chung nếu đã cấu hình, hoặc local fallback)
  stars = await window.StarStorage.getStars();
  sky.setStars(stars);
  updateStarCounter();

  // Lắng nghe sao mới theo thời gian thực khi có người khác thả lên bầu trời chung
  window.StarStorage.subscribeToNewStars((incomingStar) => {
    const idStr = String(incomingStar.id);
    if (recentlySubmittedIds.has(idStr)) return;
    if (stars.some((s) => String(s.id) === idStr)) return;

    stars.push(incomingStar);
    sky.setStars(stars);
    updateStarCounter();
    showToast('✦ Một người lạ vừa thả ngôi sao mới lên bầu trời!', 3000);
  });

  // Lắng nghe bình luận động viên mới theo thời gian thực
  window.StarStorage.subscribeToComments((incomingCmt) => {
    const cId = String(incomingCmt.id);
    if (recentlySubmittedCommentIds.has(cId)) return;
    if (currentReadStar && String(currentReadStar.id) === String(incomingCmt.starId)) {
      if (!currentComments.some((c) => String(c.id) === cId)) {
        currentComments.push(incomingCmt);
        renderComments();
      }
    }
  });

  // Tự ẩn gợi ý sau 10 giây để màn hình gọn đẹp khi quay TikTok
  setTimeout(() => {
    skyHint.classList.add('fade-out');
  }, 10000);

  function renderComments() {
    commentsCountEl.textContent = currentComments.length;
    commentsListEl.innerHTML = '';

    if (currentComments.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'comments-empty';
      empty.textContent = 'Hãy là người đầu tiên gửi lời động viên cho ngôi sao này ✨';
      commentsListEl.appendChild(empty);
      return;
    }

    currentComments.forEach((cmt) => {
      const item = document.createElement('div');
      item.className = 'comment-item';

      const meta = document.createElement('div');
      meta.className = 'comment-item-meta';

      const authorEl = document.createElement('span');
      authorEl.className = 'comment-item-author';
      authorEl.textContent = cmt.author;

      const timeEl = document.createElement('span');
      timeEl.className = 'comment-item-time';
      timeEl.textContent = window.StarStorage.formatRelativeTime(cmt.createdAt);

      meta.appendChild(authorEl);
      meta.appendChild(timeEl);

      const textEl = document.createElement('p');
      textEl.className = 'comment-item-text';
      textEl.textContent = cmt.text;

      item.appendChild(meta);
      item.appendChild(textEl);
      commentsListEl.appendChild(item);
    });

    commentsListEl.scrollTop = commentsListEl.scrollHeight;
  }

  // Mở modal đọc bí mật
  async function openReadModal(star) {
    currentReadStar = star;
    sky.setSelectedStar(star.id);

    const meta = window.StarStorage.MOOD_META[star.mood] || window.StarStorage.MOOD_META.hope;
    readStarOrb.style.background = meta.color;
    readStarOrb.style.boxShadow = `0 0 16px ${meta.color}`;
    readMoodLabel.textContent = meta.label;
    readMoodLabel.style.color = meta.color;

    readMessage.textContent = `“${star.text}”`;
    readAuthor.textContent = star.author;
    readTime.textContent = window.StarStorage.formatRelativeTime(star.createdAt);
    hugCount.textContent = star.hugs || 0;

    const alreadyHugged = window.StarStorage.hasHugged(star.id);
    btnHug.classList.toggle('hugged', alreadyHugged);
    btnHug.querySelector('.hug-text').textContent = alreadyHugged ? 'Đã gửi cái ôm' : 'Gửi một cái ôm';

    // Reset & tải lời nhắn nhủ
    commentError.textContent = '';
    inputCommentText.value = '';
    currentComments = [];
    commentsListEl.innerHTML = '<p class="comments-empty">Đang tải lời nhắn...</p>';
    commentsCountEl.textContent = '…';

    modalRead.classList.remove('hidden');

    const loaded = await window.StarStorage.getComments(star.id);
    if (currentReadStar && String(currentReadStar.id) === String(star.id)) {
      currentComments = loaded;
      renderComments();
    }
  }

  function closeReadModal() {
    modalRead.classList.add('hidden');
    sky.setSelectedStar(null);
    currentReadStar = null;
  }

  function spawnHugParticles(originBtn) {
    const rect = originBtn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + 8;
    const symbols = ['✦', '✨', '🤍', '🫂', '⋆'];

    for (let i = 0; i < 8; i++) {
      const el = document.createElement('span');
      el.className = 'hug-particle';
      el.textContent = symbols[i % symbols.length];
      el.style.left = `${cx + (Math.random() - 0.5) * 60}px`;
      el.style.top = `${cy}px`;
      el.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`);
      el.style.animationDelay = `${i * 45}ms`;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1250);
    }
  }

  // Nút Gửi cái ôm
  btnHug.addEventListener('click', async () => {
    if (!currentReadStar) return;
    const alreadyHugged = window.StarStorage.hasHugged(currentReadStar.id);
    window.SkyAudio.playHug();
    spawnHugParticles(btnHug);

    if (!alreadyHugged) {
      const updated = await window.StarStorage.hugStar(currentReadStar.id);
      if (updated) {
        currentReadStar.hugs = updated.hugs;
        hugCount.textContent = updated.hugs;
        btnHug.classList.add('hugged');
        btnHug.querySelector('.hug-text').textContent = 'Đã gửi cái ôm';
        showToast('🤍 Bạn vừa gửi một cái ôm ấm áp tới ngôi sao này');
      }
    } else {
      showToast('✨ Bạn đã gửi cái ôm cho ngôi sao này rồi');
    }
  });

  // Nút Tải ảnh Story 9:16
  btnStory.addEventListener('click', () => {
    if (!currentReadStar) return;
    window.StoryExporter.exportStoryImage(currentReadStar);
    showToast('📸 Đã tạo & tải ảnh Story 9:16 thành công!');
  });

  // Gửi lời nhắn nhủ / động viên cho ngôi sao đang xem
  commentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentReadStar) return;

    const text = inputCommentText.value.trim();
    const author = inputCommentAuthor.value.trim();

    if (text.length < 2) {
      commentError.textContent = 'Hãy viết vài chữ động viên nhé ✨';
      return;
    }

    if (window.StarStorage.containsProfanity(text) || window.StarStorage.containsProfanity(author)) {
      commentError.textContent = 'Hãy gửi những lời nhắn thật dịu dàng nhé ✨';
      return;
    }

    commentError.textContent = '';
    btnSendComment.disabled = true;

    const saved = await window.StarStorage.addComment({
      starId: currentReadStar.id,
      text,
      author,
    });

    btnSendComment.disabled = false;
    recentlySubmittedCommentIds.add(String(saved.id));
    currentComments.push(saved);
    renderComments();

    inputCommentText.value = '';
    window.SkyAudio.playHug();
    showToast('✦ Đã gửi lời nhắn nhủ tới ngôi sao này!');
  });

  inputCommentText.addEventListener('input', () => {
    if (commentError.textContent) commentError.textContent = '';
  });

  closeRead.addEventListener('click', closeReadModal);
  modalRead.addEventListener('click', (e) => {
    if (e.target === modalRead) closeReadModal();
  });

  // Nút Ngẫu nhiên (xoay 3D tới 1 ngôi sao bất kỳ)
  btnRandom.addEventListener('click', () => {
    skyHint.classList.add('fade-out');
    const pool = activeFilter === 'all' ? stars : stars.filter((s) => s.mood === activeFilter);
    if (pool.length === 0) {
      showToast('Chưa có ngôi sao nào thuộc cảm xúc này ✨');
      return;
    }
    const candidates = pool.length > 1 && currentReadStar
      ? pool.filter((s) => String(s.id) !== String(currentReadStar.id))
      : pool;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];

    window.SkyAudio.playStarClick();
    sky.flyToStar(pick, () => {
      openReadModal(pick);
    });
  });

  // Lọc theo cảm xúc
  filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      filterChips.forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      activeFilter = chip.dataset.mood;
      sky.setMoodFilter(activeFilter);
    });
  });

  // Bật / Tắt nhạc Piano chữa lành
  btnSound.addEventListener('click', () => {
    const isOn = window.SkyAudio.toggle();
    iconSoundOff.classList.toggle('hidden', isOn);
    iconSoundOn.classList.toggle('hidden', !isOn);
    btnSound.classList.toggle('active-sound', isOn);
    showToast(isOn ? '🎹 Đã bật nhạc Piano chữa lành' : '🔇 Đã tắt âm thanh', 2000);
  });

  // Modal Thả bí mật
  function openComposeModal() {
    skyHint.classList.add('fade-out');
    formError.textContent = '';
    modalCompose.classList.remove('hidden');
    setTimeout(() => inputMessage.focus(), 180);
  }

  function closeComposeModal() {
    modalCompose.classList.add('hidden');
  }

  btnCompose.addEventListener('click', openComposeModal);
  closeCompose.addEventListener('click', closeComposeModal);
  modalCompose.addEventListener('click', (e) => {
    if (e.target === modalCompose) closeComposeModal();
  });

  moodOptions.forEach((opt) => {
    opt.addEventListener('click', () => {
      moodOptions.forEach((o) => o.classList.remove('selected'));
      opt.classList.add('selected');
      selectedComposeMood = opt.dataset.mood;
    });
  });

  inputMessage.addEventListener('input', () => {
    charCount.textContent = inputMessage.value.length;
    if (formError.textContent) formError.textContent = '';
  });

  composeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = inputMessage.value.trim();
    const author = inputAuthor.value.trim();

    if (text.length < 4) {
      formError.textContent = 'Hãy viết ít nhất vài chữ để gửi lên bầu trời nhé.';
      return;
    }

    if (window.StarStorage.containsProfanity(text) || window.StarStorage.containsProfanity(author)) {
      formError.textContent = 'Bầu trời chỉ nhận những lời nhắn dịu dàng thôi nhé ✨';
      return;
    }

    if (activeFilter !== 'all' && activeFilter !== selectedComposeMood) {
      activeFilter = 'all';
      sky.setMoodFilter('all');
      filterChips.forEach((c) => c.classList.toggle('active', c.dataset.mood === 'all'));
    }

    btnSubmitStar.disabled = true;

    // Đặt vị trí 3D ngay phía trước tầm nhìn hiện tại của người dùng
    const pos = sky.getSpawnPositionInFront();
    const newStar = await window.StarStorage.addStar({
      mood: selectedComposeMood,
      text,
      author,
      x: pos.x,
      y: pos.y,
      z: pos.z,
    });

    btnSubmitStar.disabled = false;
    recentlySubmittedIds.add(String(newStar.id));
    stars.push(newStar);
    sky.setStars(stars);
    updateStarCounter();

    inputMessage.value = '';
    inputAuthor.value = '';
    charCount.textContent = '0';
    closeComposeModal();

    // Phóng sao 3D bay vút lên bầu trời
    window.SkyAudio.playLaunch();
    sky.launchStar(newStar, () => {
      window.SkyAudio.playBloom();
      showToast('✦ Bí mật của bạn đã tỏa sáng trên bầu trời chung!');
      setTimeout(() => {
        openReadModal(newStar);
      }, 750);
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modalRead.classList.contains('hidden')) closeReadModal();
      if (!modalCompose.classList.contains('hidden')) closeComposeModal();
    }
  });
})();
