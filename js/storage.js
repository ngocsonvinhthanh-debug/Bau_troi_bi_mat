/**
 * storage.js — Tầng lưu trữ dữ liệu 3D cho các ngôi sao bí mật.
 * - Khi điền SUPABASE_URL & SUPABASE_ANON_KEY trong js/config.js:
 *   Mọi ngôi sao đều lưu trên database chung & đồng bộ thời gian thực cho TẤT CẢ mọi người vào web.
 * - Khi chưa cấu hình Supabase: tự động dùng localStorage kèm 28 ngôi sao mẫu 3D để test ngay lập tức.
 */
(function (global) {
  const STORAGE_KEY = 'bau_troi_bi_mat_stars_3d_v2';
  const HUGGED_KEY = 'bau_troi_bi_mat_hugged_v2';
  const COMMENTS_KEY = 'bau_troi_bi_mat_comments_v1';

  const MOOD_META = {
    hope: {
      label: 'Hy vọng • Điều ước',
      shortLabel: 'Hy vọng',
      color: '#fde047',
      hex: 0xfde047,
      glow: 'rgba(253, 224, 71, 0.55)',
    },
    sad: {
      label: 'Tâm sự • Nỗi lòng',
      shortLabel: 'Tâm sự',
      color: '#7dd3fc',
      hex: 0x7dd3fc,
      glow: 'rgba(125, 211, 252, 0.55)',
    },
    love: {
      label: 'Tình yêu • Crush',
      shortLabel: 'Crush',
      color: '#f9a8d4',
      hex: 0xf9a8d4,
      glow: 'rgba(249, 168, 212, 0.55)',
    },
    secret: {
      label: 'Bí mật • Hối tiếc',
      shortLabel: 'Bí mật',
      color: '#c084fc',
      hex: 0xc084fc,
      glow: 'rgba(192, 132, 252, 0.55)',
    },
  };

  const BLOCKED_WORDS = [
    'địt', 'đụ', 'lồn', 'cặc', 'buồi', 'đéo', 'vãi lồn', 'đcm', 'đkm', 'vcl', ' dm ', ' clm '
  ];

  function containsProfanity(text) {
    const normalized = ` ${text.toLowerCase()} `;
    return BLOCKED_WORDS.some((w) => normalized.includes(w));
  }

  const SEED_SECRETS = [
    { mood: 'hope', text: 'Mong rằng năm nay ba mẹ luôn khỏe mạnh, còn chuyện giàu có để con cố gắng từ từ cũng được.', author: 'Đứa con xa nhà', hugs: 42, hoursAgo: 2 },
    { mood: 'love', text: 'Tớ vẫn giữ chiếc vé xem phim hồi tháng 10 năm ngoái, dù cậu chẳng bao giờ biết tớ thích cậu nhiều đến thế nào.', author: 'Người ngồi bàn bên', hugs: 31, hoursAgo: 5 },
    { mood: 'sad', text: 'Có những ngày tan làm chạy xe về giữa trời tối, tự dưng muốn khóc nhưng lại không biết phải kể với ai.', author: 'Người lạ #204', hugs: 58, hoursAgo: 3 },
    { mood: 'secret', text: 'Mình từng từ chối một lời tỏ tình chỉ vì lúc đó cảm thấy bản thân chưa đủ tốt. Đến giờ vẫn thấy tiếc.', author: 'Ẩn danh', hugs: 27, hoursAgo: 9 },
    { mood: 'hope', text: 'Chúc ai vô tình bấm trúng ngôi sao này sẽ có một giấc ngủ thật ngon và ngày mai gặp toàn chuyện dịu dàng.', author: 'Kẻ gác đêm', hugs: 64, hoursAgo: 1 },
    { mood: 'love', text: 'Cậu cười lên đẹp lắm, nên đừng vì ai mà buồn nữa nhé. Tớ chỉ dám đứng từ xa chúc cậu hạnh phúc thôi.', author: 'Mùa thu năm ấy', hugs: 29, hoursAgo: 14 },
    { mood: 'sad', text: 'Trưởng thành rồi mới thấy, áp lực lớn nhất không phải là thiếu tiền mà là sợ làm những người thương mình thất vọng.', author: '23 tuổi chênh vênh', hugs: 49, hoursAgo: 6 },
    { mood: 'secret', text: 'Mình vẫn hay lén vào trang cá nhân của bạn thân cũ xem cậu ấy sống có ổn không, dù cả hai đã chẳng còn nói chuyện.', author: 'Người cũ', hugs: 36, hoursAgo: 18 },
    { mood: 'hope', text: 'Kỳ thi sắp tới nhất định sẽ đỗ nguyện vọng 1! Sau này quay lại nhìn ngôi sao này để tự hào về bản thân.', author: 'Sĩ tử 2k9', hugs: 51, hoursAgo: 4 },
    { mood: 'love', text: 'Ước gì có đủ dũng khí nhắn một câu "Cậu ăn cơm chưa?" mà không phải xóa đi viết lại cả chục lần.', author: 'Trái tim nhút nhát', hugs: 23, hoursAgo: 11 },
    { mood: 'sad', text: 'Hôm nay mình đã cố tỏ ra ổn cả ngày rồi. Tối nay cho phép bản thân mệt một chút thôi, mai lại cố tiếp.', author: 'Mây xám', hugs: 44, hoursAgo: 7 },
    { mood: 'secret', text: 'Thật ra mình chưa bao giờ quên lời xin lỗi nợ mẹ hồi cấp 3. Mình thương mẹ nhiều lắm mà chẳng mở lời được.', author: 'Con gái mẹ', hugs: 38, hoursAgo: 21 },
    { mood: 'hope', text: 'Một ngày nào đó mình sẽ tự mua được chiếc vé máy bay đi Đà Lạt một mình, tắt hết thông báo và nghe thông reo.', author: 'Kẻ mộng mơ', hugs: 33, hoursAgo: 15 },
    { mood: 'love', text: 'Nếu hai năm nữa cậu vẫn độc thân, mình thử cho nhau một cơ hội nhé? Hứa sẽ không bỏ lỡ nữa.', author: 'Người lạ tháng 12', hugs: 40, hoursAgo: 8 },
    { mood: 'sad', text: 'Bạn bè xung quanh ai cũng có định hướng rõ ràng, chỉ có mình vẫn đứng giữa ngã tư không biết rẽ hướng nào.', author: 'Sinh viên năm 3', hugs: 47, hoursAgo: 12 },
    { mood: 'secret', text: 'Mình hay để điện thoại chế độ máy bay vào cuối tuần chỉ để cảm thấy thế giới chậm lại một chút.', author: 'Ẩn danh', hugs: 19, hoursAgo: 26 },
    { mood: 'hope', text: 'Cảm ơn bản thân vì dù có những lúc muốn bỏ cuộc nhất, cậu vẫn cắn răng đi tiếp đến tận hôm nay.', author: 'Gửi chính mình', hugs: 72, hoursAgo: 2 },
    { mood: 'love', text: 'Tớ thích mùi nước hoa cậu dùng, thích cả cách cậu hay nghiêng đầu mỗi lần nghe nhạc.', author: 'Crush thầm lặng', hugs: 25, hoursAgo: 19 },
    { mood: 'sad', text: 'Nỗi buồn kỳ lạ nhất là ở giữa một căn phòng rất đông người nhưng vẫn thấy cô đơn đến nghẹt thở.', author: 'Đêm Hà Nội', hugs: 39, hoursAgo: 10 },
    { mood: 'secret', text: 'Mình đã viết một bức thư dài 3 trang cho người yêu cũ rồi cất vào ngăn kéo, chưa bao giờ có ý định gửi đi.', author: 'Trang giấy gấp', hugs: 28, hoursAgo: 30 },
    { mood: 'hope', text: 'Mong công việc mới tuần sau suôn sẻ, đồng nghiệp dễ thương và không còn phải thức trắng đêm vì deadline nữa!', author: 'Dân văn phòng', hugs: 35, hoursAgo: 13 },
    { mood: 'love', text: 'Hôm nay trời mưa làm mình nhớ buổi chiều hai đứa trú mưa dưới mái hiên quán trà sữa năm nào.', author: 'Sài Gòn mưa', hugs: 32, hoursAgo: 16 },
    { mood: 'sad', text: 'Ước gì có thể quay lại năm 12 tuổi, chiều đi học về chỉ lo tối nay ăn gì và phim hoạt hình chiếu lúc mấy giờ.', author: 'Đứa trẻ lớn xác', hugs: 61, hoursAgo: 5 },
    { mood: 'secret', text: 'Đôi khi mình cố tình thức thật khuya chỉ vì cảm thấy ban đêm là khoảng thời gian duy nhất thuộc về riêng mình.', author: 'Cú đêm #88', hugs: 54, hoursAgo: 3 },
    { mood: 'hope', text: 'Rồi mọi chuyện sẽ ổn thôi. Nếu chưa ổn, thì đó vẫn chưa phải là kết thúc.', author: 'Ánh sao nhỏ', hugs: 48, hoursAgo: 9 },
    { mood: 'love', text: 'Cậu là lý do duy nhất khiến mình mong chờ đến thứ Hai mỗi tuần.', author: 'Bạn cùng lớp', hugs: 26, hoursAgo: 22 },
    { mood: 'hope', text: 'Chúc thế giới ngoài kia dù có ồn ào đến đâu, bạn vẫn giữ được một góc nhỏ bình yên trong tim.', author: 'Đêm đầy sao', hugs: 53, hoursAgo: 4 },
    { mood: 'sad', text: 'Có những người đi qua đời mình rất ngắn, nhưng lại để lại một khoảng lặng rất dài.', author: 'Gió mùa đông', hugs: 41, hoursAgo: 17 },
  ];

  // Phân bố 3D trên mặt cầu Fibonacci để các vì sao bao quanh không gian 360° thật đều và có chiều sâu
  function generateSeedStars() {
    const now = Date.now();
    const n = SEED_SECRETS.length;
    const goldenRatio = (1 + Math.sqrt(5)) / 2;

    return SEED_SECRETS.map((item, i) => {
      const theta = (2 * Math.PI * i) / goldenRatio;
      // Giữ độ cao vừa mắt (tránh quá sát đỉnh cực hoặc đáy)
      const phi = Math.acos(1 - (2 * (i + 0.5)) / n) * 0.72 + Math.PI * 0.14;
      const radius = 155 + (i % 5) * 26;

      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.cos(phi) * 0.85;
      const z = radius * Math.sin(phi) * Math.sin(theta);

      return {
        id: `seed-${i + 1}`,
        mood: item.mood,
        text: item.text,
        author: item.author,
        hugs: item.hugs,
        createdAt: now - item.hoursAgo * 3600 * 1000,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
        phase: (i * 1.37) % (Math.PI * 2),
      };
    });
  }

  // Khởi tạo Supabase client nếu người dùng đã cấu hình
  let supabaseClient = null;
  let isCloudMode = false;

  function initCloud() {
    const cfg = global.SKY_CONFIG || {};
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && global.supabase && global.supabase.createClient) {
      try {
        supabaseClient = global.supabase.createClient(cfg.SUPABASE_URL.trim(), cfg.SUPABASE_ANON_KEY.trim());
        isCloudMode = true;
      } catch (e) {
        console.warn('Không thể kết nối Supabase, chuyển sang chế độ local:', e);
        isCloudMode = false;
      }
    }
  }
  initCloud();

  function mapCloudRow(row) {
    return {
      id: String(row.id),
      mood: MOOD_META[row.mood] ? row.mood : 'hope',
      text: row.text,
      author: row.author || 'Ẩn danh',
      hugs: Number(row.hugs) || 1,
      createdAt: new Date(row.created_at).getTime() || Date.now(),
      x: Number(row.x),
      y: Number(row.y),
      z: Number(row.z),
      phase: Math.random() * Math.PI * 2,
    };
  }

  function loadLocalStars() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    const seeded = generateSeedStars();
    saveLocalStars(seeded);
    return seeded;
  }

  function saveLocalStars(stars) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stars));
    } catch (e) {}
  }

  function loadHuggedSet() {
    try {
      const raw = localStorage.getItem(HUGGED_KEY);
      if (raw) return new Set(JSON.parse(raw));
    } catch (e) {}
    return new Set();
  }

  function saveHuggedSet(set) {
    try {
      localStorage.setItem(HUGGED_KEY, JSON.stringify(Array.from(set)));
    } catch (e) {}
  }

  // Lời nhắn động viên mẫu ban đầu cho vài ngôi sao để giao diện ấm áp ngay khi mở
  const SEED_COMMENTS = {
    'seed-1': [
      { id: 'sc-1', starId: 'seed-1', author: 'Người lạ dịu dàng', text: 'Chúc ba mẹ bạn luôn khỏe mạnh và bình an nhé 💛', createdAt: Date.now() - 4800 * 1000 },
    ],
    'seed-3': [
      { id: 'sc-2', starId: 'seed-3', author: 'Cú đêm #12', text: 'Gửi bạn một cái ôm thật chặt. Bạn đã vất vả nhiều rồi, cứ nghỉ ngơi một chút nhé 🫂', createdAt: Date.now() - 7200 * 1000 },
    ],
    'seed-7': [
      { id: 'sc-3', starId: 'seed-7', author: '25 tuổi đi qua', text: 'Mình từng cảm thấy y hệt bạn. Rồi mọi thứ sẽ dần sáng rõ hơn, đừng tự trách bản thân quá nha ✨', createdAt: Date.now() - 10800 * 1000 },
    ],
  };

  function loadLocalCommentsMap() {
    try {
      const raw = localStorage.getItem(COMMENTS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {};
  }

  function saveLocalCommentsMap(map) {
    try {
      localStorage.setItem(COMMENTS_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function mapCloudComment(row) {
    return {
      id: String(row.id),
      starId: String(row.star_id),
      author: row.author || 'Người lạ dịu dàng',
      text: row.text,
      createdAt: new Date(row.created_at).getTime() || Date.now(),
    };
  }

  function formatRelativeTime(timestamp) {
    const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (diffSec < 60) return 'Vừa xong';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} giờ trước`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return `${diffDay} ngày trước`;
    const d = new Date(timestamp);
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }

  global.StarStorage = {
    MOOD_META,
    containsProfanity,
    formatRelativeTime,

    isCloudEnabled() {
      return isCloudMode;
    },

    async getStars() {
      if (isCloudMode && supabaseClient) {
        try {
          const { data, error } = await supabaseClient
            .from('stars')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(300);

          if (!error && Array.isArray(data)) {
            const cloudStars = data.map(mapCloudRow);
            // Giữ lại các ngôi sao mẫu ban đầu khi số sao thực còn ít để bầu trời luôn lung linh
            return cloudStars.length >= 20 ? cloudStars : [...cloudStars, ...generateSeedStars()];
          }
        } catch (e) {
          console.warn('Lỗi tải sao từ Supabase:', e);
        }
      }
      return loadLocalStars();
    },

    async addStar({ mood, text, author, x, y, z }) {
      const cleanAuthor = (author || '').trim() || `Người lạ #${Math.floor(100 + Math.random() * 899)}`;
      const cleanMood = MOOD_META[mood] ? mood : 'hope';
      const cleanText = text.trim();

      if (isCloudMode && supabaseClient) {
        try {
          const { data, error } = await supabaseClient
            .from('stars')
            .insert([
              {
                mood: cleanMood,
                text: cleanText,
                author: cleanAuthor,
                x: Number(x.toFixed(2)),
                y: Number(y.toFixed(2)),
                z: Number(z.toFixed(2)),
              },
            ])
            .select()
            .single();

          if (!error && data) {
            return mapCloudRow(data);
          }
        } catch (e) {
          console.warn('Lỗi lưu sao lên Supabase, lưu tạm local:', e);
        }
      }

      const stars = loadLocalStars();
      const newStar = {
        id: `star-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        mood: cleanMood,
        text: cleanText,
        author: cleanAuthor,
        hugs: 1,
        createdAt: Date.now(),
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
        phase: Math.random() * Math.PI * 2,
      };
      stars.push(newStar);
      saveLocalStars(stars);
      return newStar;
    },

    hasHugged(starId) {
      return loadHuggedSet().has(String(starId));
    },

    async hugStar(starId) {
      const idStr = String(starId);
      const hugged = loadHuggedSet();
      if (hugged.has(idStr)) return null;

      if (isCloudMode && supabaseClient && !idStr.startsWith('seed-')) {
        try {
          const { data, error } = await supabaseClient.rpc('increment_star_hug', { star_id: idStr });
          if (!error && typeof data === 'number') {
            hugged.add(idStr);
            saveHuggedSet(hugged);
            return { id: idStr, hugs: data };
          }
        } catch (e) {
          console.warn('Lỗi gửi ôm lên Supabase:', e);
        }
      }

      const stars = loadLocalStars();
      const target = stars.find((s) => String(s.id) === idStr);
      if (target) {
        target.hugs = (target.hugs || 0) + 1;
        saveLocalStars(stars);
        hugged.add(idStr);
        saveHuggedSet(hugged);
        return target;
      }
      return null;
    },

    /**
     * Lấy danh sách lời nhắn nhủ / động viên của một ngôi sao.
     */
    async getComments(starId) {
      const idStr = String(starId);
      const localMap = loadLocalCommentsMap();
      const localList = localMap[idStr] || [];
      const seedList = SEED_COMMENTS[idStr] || [];

      if (isCloudMode && supabaseClient) {
        try {
          const { data, error } = await supabaseClient
            .from('star_comments')
            .select('*')
            .eq('star_id', idStr)
            .order('created_at', { ascending: true })
            .limit(100);

          if (!error && Array.isArray(data)) {
            const cloudList = data.map(mapCloudComment);
            return cloudList.length > 0 ? cloudList : seedList;
          }
        } catch (e) {
          // Bảng star_comments chưa tạo -> dùng local fallback êm ái
        }
      }

      return [...seedList, ...localList];
    },

    /**
     * Thêm một lời nhắn nhủ / động viên mới cho ngôi sao.
     */
    async addComment({ starId, text, author }) {
      const idStr = String(starId);
      const cleanText = text.trim();
      const cleanAuthor = (author || '').trim() || `Người lạ #${Math.floor(100 + Math.random() * 899)}`;

      if (isCloudMode && supabaseClient) {
        try {
          const { data, error } = await supabaseClient
            .from('star_comments')
            .insert([
              {
                star_id: idStr,
                text: cleanText,
                author: cleanAuthor,
              },
            ])
            .select()
            .single();

          if (!error && data) {
            return mapCloudComment(data);
          }
        } catch (e) {
          // Fallback local nếu bảng chưa tồn tại
        }
      }

      const localMap = loadLocalCommentsMap();
      const list = localMap[idStr] || [];
      const newComment = {
        id: `cmt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        starId: idStr,
        author: cleanAuthor,
        text: cleanText,
        createdAt: Date.now(),
      };
      list.push(newComment);
      localMap[idStr] = list;
      saveLocalCommentsMap(localMap);
      return newComment;
    },

    /**
     * Lắng nghe bình luận mới theo thời gian thực (Realtime).
     */
    subscribeToComments(onNewComment) {
      if (!isCloudMode || !supabaseClient) return null;
      const channel = supabaseClient
        .channel('public:star_comments')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'star_comments' },
          (payload) => {
            if (payload && payload.new) {
              onNewComment(mapCloudComment(payload.new));
            }
          }
        )
        .subscribe();
      return channel;
    },

    /**
     * Lắng nghe ngôi sao mới do người khác thả theo thời gian thực (Realtime).
     */
    subscribeToNewStars(onNewStar) {
      if (!isCloudMode || !supabaseClient) return null;
      const channel = supabaseClient
        .channel('public:stars')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'stars' },
          (payload) => {
            if (payload && payload.new) {
              onNewStar(mapCloudRow(payload.new));
            }
          }
        )
        .subscribe();
      return channel;
    },
  };
})(window);
