/**
 * story.js — Tạo ảnh Story tỷ lệ 9:16 (1080x1920) chất lượng cao để người dùng tải về khoe lên TikTok/Instagram.
 */
(function (global) {
  function wrapText(ctx, text, maxWidth) {
    const paragraphs = text.split('\n');
    const lines = [];

    paragraphs.forEach((para) => {
      const words = para.split(/\s+/);
      let current = '';
      words.forEach((word) => {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      });
      if (current) lines.push(current);
    });

    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function exportStoryImage(star) {
    const W = 1080;
    const H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const meta = global.StarStorage.MOOD_META[star.mood] || global.StarStorage.MOOD_META.hope;

    // 1. Nền bầu trời đêm sâu
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#040714');
    bgGrad.addColorStop(0.5, '#0c1330');
    bgGrad.addColorStop(1, '#18153d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Tinh vân phát sáng theo màu cảm xúc
    const neb1 = ctx.createRadialGradient(W * 0.5, H * 0.34, 20, W * 0.5, H * 0.34, 620);
    neb1.addColorStop(0, meta.glow.replace('0.55', '0.28'));
    neb1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, W, H);

    const neb2 = ctx.createRadialGradient(W * 0.2, H * 0.78, 10, W * 0.2, H * 0.78, 520);
    neb2.addColorStop(0, 'rgba(99, 102, 241, 0.18)');
    neb2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, W, H);

    // 3. Hàng trăm ngôi sao nền
    for (let i = 0; i < 240; i++) {
      const sx = Math.random() * W;
      const sy = Math.random() * H;
      const sr = 0.8 + Math.random() * 2.2;
      const alpha = 0.2 + Math.random() * 0.75;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.fill();
    }

    // 4. Biểu tượng ngôi sao phát sáng phía trên thẻ
    const starY = 470;
    const glow = ctx.createRadialGradient(W / 2, starY, 6, W / 2, starY, 130);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.22, meta.color);
    glow.addColorStop(0.55, meta.glow.replace('0.55', '0.28'));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(W / 2, starY, 130, 0, Math.PI * 2);
    ctx.fill();

    // Tia sáng chữ thập 4 cánh
    ctx.save();
    ctx.translate(W / 2, starY);
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, k === 0 ? 58 : 4, k === 0 ? 4 : 58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Thẻ kính mờ chứa nội dung tâm sự
    const cardX = 95;
    const cardW = W - 190;
    ctx.font = '400 44px "Lora", Georgia, serif';
    const lines = wrapText(ctx, `“${star.text}”`, cardW - 140);
    const lineHeight = 72;
    const textBlockH = lines.length * lineHeight;
    const cardH = Math.max(460, textBlockH + 290);
    const cardY = 630;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
    ctx.fillStyle = 'rgba(13, 19, 42, 0.62)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.stroke();

    // Nhãn cảm xúc
    ctx.fillStyle = meta.color;
    ctx.font = '600 28px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`✦  ${meta.label.toUpperCase()}  ✦`, W / 2, cardY + 86);

    // Nội dung lời nhắn
    ctx.fillStyle = '#ffffff';
    ctx.font = '400 44px "Lora", Georgia, serif';
    let ty = cardY + 180;
    lines.forEach((line) => {
      ctx.fillText(line, W / 2, ty);
      ty += lineHeight;
    });

    // Tác giả & ngày
    const dateObj = new Date(star.createdAt || Date.now());
    const dateStr = `${dateObj.getDate()}.${dateObj.getMonth() + 1}.${dateObj.getFullYear()}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.font = '400 28px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`— ${star.author}  •  ${dateStr}`, W / 2, cardY + cardH - 64);

    // 6. Watermark thương hiệu phía dưới
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '600 34px "Be Vietnam Pro", sans-serif';
    ctx.fillText('✦ Bầu Trời Bí Mật', W / 2, H - 180);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.font = '400 26px "Be Vietnam Pro", sans-serif';
    ctx.fillText('Nơi những tâm sự chưa từng kể hóa thành vì sao', W / 2, H - 130);

    // Tải ảnh xuống
    const link = document.createElement('a');
    link.download = `bau-troi-bi-mat-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  global.StoryExporter = {
    exportStoryImage,
  };
})(window);
