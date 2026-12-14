/**
 * sky.js — Realistic Deep Space 3D Engine (Three.js WebGL).
 * Phong cách nhiếp ảnh không gian sâu (JWST / Hubble / Cinematic Milky Way):
 * - Layer 1: Vòm vũ trụ Midnight Navy + Tinh vân đa tầng (domain-warped FBM) + Dải Ngân Hà có rãnh bụi tối
 * - Layer 2: Cụm sao xa & dải sao phân bố bất quy tắc theo mật độ thiên hà (có vùng sáng và khoảng tối tương phản)
 * - Layer 3: Các ngôi sao sáng rải rác & một vài sao đặc biệt có diffraction spike rất mảnh kiểu kính thiên văn
 * - Layer 4: Hạt bụi ánh sáng vũ trụ trôi siêu chậm ở tiền cảnh tạo chiều sâu 3D
 * - Parallax tinh tế theo chuột + xoay 360° có quán tính + zoom + sao băng tự nhiên
 * - Tối ưu theo thiết bị (mobile/desktop) và tôn trọng prefers-reduced-motion
 */
(function (global) {
  /**
   * Texture sao thiên thể chân thực: lõi sắc nét + bloom mềm + diffraction spike rất mảnh (không thô)
   */
  function createCelestialStarTexture(withSubtleSpike = true) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const half = size / 2;

    // Quầng bloom mềm tự nhiên
    const aura = ctx.createRadialGradient(half, half, 0.5, half, half, half);
    aura.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    aura.addColorStop(0.07, 'rgba(255, 255, 255, 0.92)');
    aura.addColorStop(0.18, 'rgba(255, 255, 255, 0.42)');
    aura.addColorStop(0.42, 'rgba(255, 255, 255, 0.11)');
    aura.addColorStop(0.75, 'rgba(255, 255, 255, 0.025)');
    aura.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, size, size);

    // Tia nhiễu xạ siêu mảnh kiểu kính thiên văn (giới hạn nhỏ & tinh tế)
    if (withSubtleSpike) {
      ctx.save();
      ctx.translate(half, half);
      const drawFineSpike = (angle, len, thickness, alpha) => {
        ctx.save();
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(-len, 0, len, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.42, `rgba(255,255,255,${alpha * 0.3})`);
        grad.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
        grad.addColorStop(0.58, `rgba(255,255,255,${alpha * 0.3})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, len, thickness, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawFineSpike(0, half * 0.72, 1.15, 0.75);
      drawFineSpike(Math.PI / 2, half * 0.72, 1.15, 0.75);
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createSoftDotTexture() {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const half = size / 2;
    const g = ctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  class NightSky3D {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.tooltipEl = options.tooltipEl || null;
      this.onStarSelect = options.onStarSelect || (() => {});
      this.onFirstInteract = options.onFirstInteract || (() => {});

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.isMobile = window.matchMedia('(max-width: 768px)').matches || ('ontouchstart' in window);
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Three.js core
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(60, this.width / this.height, 0.5, 2800);
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: !this.isMobile,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
      this.renderer.setSize(this.width, this.height, false);
      this.renderer.setClearColor(0x02040b, 1);

      // Camera navigation (360° orbit + mouse parallax + zoom)
      this.yaw = 0.32;
      this.pitch = 0.06;
      this.velYaw = 0;
      this.velPitch = 0;
      this.targetFov = 60;
      this.currentFov = 60;
      this.autoDrift = !this.reducedMotion;
      this.flyAnim = null;

      // Mouse parallax offset (tinh tế, tạo chiều sâu giữa các lớp)
      this.mouseNormX = 0;
      this.mouseNormY = 0;
      this.parallaxX = 0;
      this.parallaxY = 0;

      // Dữ liệu sao bí mật
      this.stars = [];
      this.starGroups = new Map();
      this.secretContainer = new THREE.Group();
      this.scene.add(this.secretContainer);

      this.activeMoodFilter = 'all';
      this.hoveredStarId = null;
      this.selectedStarId = null;
      this.hasInteracted = false;

      // Shared textures
      this.starSpikeTex = createCelestialStarTexture(true);
      this.starBloomTex = createCelestialStarTexture(false);
      this.softDotTex = createSoftDotTexture();

      // Hiệu ứng động
      this.shootingStars = [];
      this.burstParticles = [];
      this.ripples = [];
      this.launching = null;

      // Input state
      this.pointerNdc = new THREE.Vector2();
      this.activePointers = new Map();
      this.isDragging = false;
      this.dragMoved = false;
      this.pointerStartX = 0;
      this.pointerStartY = 0;
      this.lastX = 0;
      this.lastY = 0;
      this.lastPinchDist = null;
      this.keysDown = new Set();

      this.time = 0;
      this.nextShootingStarAt = 3.5 + Math.random() * 5.0;
      this.isTabVisible = true;
      this.rafId = null;

      // Xây dựng 4 tầng không gian vũ trụ
      this._buildDeepSpaceDome();       // Layer 1: Nền vũ trụ, tinh vân đa tầng & Dải Ngân Hà
      this._buildMultiLayerStarfield(); // Layer 2 & 3: Hệ thống sao phân tầng, cụm tự nhiên & sao đặc biệt
      this._buildCosmicDustLayer();     // Layer 4: Hạt bụi ánh sáng tiền cảnh trôi siêu chậm
      this._bindEvents();
      this._loop();
    }

    /**
     * LAYER 1: Vòm không gian sâu (Midnight Navy, Tinh vân JWST domain-warped, Dải Ngân Hà có rãnh bụi tối)
     */
    _buildDeepSpaceDome() {
      const geo = new THREE.SphereGeometry(1400, 64, 48);
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vDir;
          uniform float uTime;

          float hash(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }

          float noise(vec3 x) {
            vec3 i = floor(x);
            vec3 f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                  mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                  mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
              f.z
            );
          }

          float fbm(vec3 p) {
            float v = 0.0;
            float a = 0.5;
            for (int i = 0; i < 5; i++) {
              v += a * noise(p);
              p = p * 2.04 + vec3(11.7, 5.3, 8.9);
              a *= 0.5;
            }
            return v;
          }

          // Domain-warped FBM tạo hình dáng mây khí tinh vân bất quy tắc chuẩn nhiếp ảnh
          float warpedFbm(vec3 p, float t) {
            vec3 q = vec3(
              fbm(p + vec3(0.0, 0.0, t * 0.008)),
              fbm(p + vec3(5.2, 1.3, -t * 0.006)),
              fbm(p + vec3(2.8, 4.1, 1.7))
            );
            return fbm(p + 1.65 * q);
          }

          void main() {
            vec3 d = normalize(vDir);
            float slowT = uTime * 0.15;

            // 1. Nền Midnight Navy sâu thẳm (không phải gradient đều đơn giản)
            float elev = d.y * 0.5 + 0.5;
            float bgVar = fbm(d * 1.8 + vec3(1.2, 3.4, 2.1));
            vec3 deepVoid   = vec3(0.007, 0.011, 0.028); // Xanh đen sâu
            vec3 navyTint   = vec3(0.016, 0.026, 0.068); // Midnight Navy
            vec3 violetDeep = vec3(0.026, 0.018, 0.058); // Tím than sâu

            vec3 col = mix(navyTint, deepVoid, smoothstep(0.15, 0.85, elev));
            col = mix(col, violetDeep, smoothstep(0.35, 0.78, bgVar) * 0.55);

            // 2. Dải Ngân Hà (Milky Way) chạy chéo tự nhiên với cấu trúc bất quy tắc
            vec3 galNormal = normalize(vec3(0.40, 0.76, -0.51));
            float galLat = dot(d, galNormal);
            float absLat = abs(galLat);

            // Làm mép Dải Ngân Hà uốn lượn bất quy tắc (dùng abs để không bao giờ âm trong pow -> tránh lỗi vệt đen NaN)
            float edgeWarp = (fbm(d * 3.2 + vec3(4.0, 1.5, 2.2)) - 0.5) * 0.22;
            float warpedDist = abs(galLat + edgeWarp);
            float bandCore = exp(-pow(warpedDist * 4.0, 1.6));
            float bandHalo = exp(-pow(abs(galLat + edgeWarp * 0.5) * 1.9, 1.35));

            float mwCloud = warpedFbm(d * 3.4, slowT);
            float mwFine  = fbm(d * 9.5 + vec3(7.1, 2.3, 4.8));

            // Rãnh bụi tối (Great Rift) chạy mềm dọc lõi Ngân Hà tạo tương phản điện ảnh
            float riftNoise = fbm(d * 6.8 + vec3(2.5, 8.1, 1.4));
            float darkRift = smoothstep(0.46, 0.76, riftNoise) * exp(-warpedDist * 7.5);

            // Tâm thiên hà sáng ấm hơn nhẹ ở một hướng nhất định
            vec3 galCenterDir = normalize(vec3(-0.72, 0.18, -0.67));
            float coreGlow = pow(max(0.0, dot(d, galCenterDir)), 3.6);

            vec3 mwIndigo = vec3(0.14, 0.22, 0.48);
            vec3 mwCyan   = vec3(0.16, 0.34, 0.58);
            vec3 mwViolet = vec3(0.30, 0.17, 0.44);
            vec3 mwWarm   = vec3(0.54, 0.42, 0.32);

            // Chuyển sắc rất chậm giữa các vùng tinh vân
            float colorShift = 0.5 + 0.5 * sin(slowT * 0.12 + mwCloud * 3.0);
            vec3 mwCol = mix(mwIndigo, mwViolet, smoothstep(0.32, 0.72, mwFine) * 0.65 + colorShift * 0.15);
            mwCol = mix(mwCol, mwCyan, smoothstep(0.52, 0.84, mwCloud) * 0.48);
            mwCol = mix(mwCol, mwWarm, coreGlow * 0.52);

            float mwDensity = (bandCore * (0.48 + 0.85 * mwCloud) + bandHalo * 0.22 * mwFine);
            mwDensity *= (1.0 - darkRift * 0.46);
            col += mwCol * mwDensity * 0.62;

            // 3. Các đám mây Tinh Vân (Nebula) phân tầng ở khoảng cách khác nhau
            // Lớp tinh vân xanh lam / tím xa
            float nebA = warpedFbm(d * 2.5 + vec3(12.3, 4.1, 6.7), slowT * 0.7);
            float nebAMask = smoothstep(0.52, 0.86, nebA) * (1.0 - bandCore * 0.4);
            col += vec3(0.09, 0.16, 0.34) * nebAMask * 0.28;

            // Lớp tinh vân hồng tím rất nhẹ (JWST inspired) chỉ hiện ở vài vùng rải rác
            float nebB = warpedFbm(d * 3.1 - vec3(6.4, 9.2, 3.1), slowT * 0.5);
            float nebBMask = smoothstep(0.60, 0.90, nebB);
            col += vec3(0.26, 0.11, 0.27) * nebBMask * 0.20;

            // Vùng tối sâu tương phản (dark voids) để bầu trời có chiều sâu thật
            float voidMask = smoothstep(0.58, 0.85, fbm(d * 2.2 + vec3(19.0, 2.0, 11.0)));
            col *= (1.0 - voidMask * 0.36);

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });

      this.skyDomeMat = mat;
      const dome = new THREE.Mesh(geo, mat);
      this.scene.add(dome);
    }

    /**
     * LAYER 2 & 3: Hệ thống sao chân thực đa cấp độ sáng, phân bố bất quy tắc theo cụm & thiên hà
     */
    _buildMultiLayerStarfield() {
      const total = this.isMobile ? 2800 : 4800;
      const positions = new Float32Array(total * 3);
      const colors = new Float32Array(total * 3);
      const sizes = new Float32Array(total);
      const phases = new Float32Array(total);
      const speeds = new Float32Array(total);
      const twinkleAmps = new Float32Array(total);
      const spikeFlags = new Float32Array(total);

      // Các cụm sao tự nhiên (star clusters) để bầu trời có vùng dày và vùng thưa tương phản
      const clusters = [];
      for (let c = 0; c < 12; c++) {
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        clusters.push(new THREE.Vector3(
          Math.sin(ph) * Math.cos(th),
          Math.cos(ph),
          Math.sin(ph) * Math.sin(th)
        ));
      }

      const galNormal = new THREE.Vector3(0.40, 0.76, -0.51).normalize();
      const t1 = new THREE.Vector3(1, 0, 0).cross(galNormal).normalize();
      const t2 = galNormal.clone().cross(t1).normalize();

      // Màu sao thiên văn thực tế (không lòe loẹt)
      const colTiny    = [new THREE.Color('#c8d9f8'), new THREE.Color('#e6eeff'), new THREE.Color('#fff7e8')];
      const colBright  = [new THREE.Color('#b6d6ff'), new THREE.Color('#ffffff'), new THREE.Color('#ffefd2'), new THREE.Color('#e2d4ff')];

      for (let i = 0; i < total; i++) {
        let dir;
        const rollDist = Math.random();

        if (rollDist < 0.44) {
          // 44% sao nằm dọc dải Ngân Hà (tạo mật độ thiên hà chân thực)
          const u = Math.random() * Math.PI * 2;
          const lat = (Math.random() - 0.5) * 0.46 + (Math.random() - 0.5) * 0.28;
          dir = t1.clone().multiplyScalar(Math.cos(u))
            .addScaledVector(t2, Math.sin(u))
            .addScaledVector(galNormal, lat)
            .normalize();
        } else if (rollDist < 0.68) {
          // 24% sao tụ thành các cụm tự nhiên (star clusters)
          const center = clusters[Math.floor(Math.random() * clusters.length)];
          dir = center.clone().add(new THREE.Vector3(
            (Math.random() - 0.5) * 0.48,
            (Math.random() - 0.5) * 0.48,
            (Math.random() - 0.5) * 0.48
          )).normalize();
        } else {
          // 32% sao rải ngẫu nhiên toàn cầu (vẫn để lại các vùng tối tương phản)
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          dir = new THREE.Vector3(
            Math.sin(phi) * Math.cos(theta),
            Math.cos(phi),
            Math.sin(phi) * Math.sin(theta)
          );
        }

        // Phân cấp 4 nhóm sao: li ti (74%), trung bình (18%), sáng (6.5%), sao đặc biệt (1.5%)
        const tier = Math.random();
        let radius, size, col, twinkleAmp, speed, hasSpike = 0.0;

        if (tier < 0.74) {
          // Sao li ti ở rất xa (Layer 2)
          radius = 520 + Math.random() * 580;
          size = 0.85 + Math.random() * 1.15;
          col = colTiny[Math.floor(Math.random() * colTiny.length)];
          // Nhiều sao li ti gần như giữ nguyên độ sáng
          twinkleAmp = Math.random() < 0.45 ? 0.05 : 0.22 + Math.random() * 0.18;
          speed = 0.35 + Math.random() * 0.9;
        } else if (tier < 0.92) {
          // Sao trung bình (Layer 2-3)
          radius = 340 + Math.random() * 340;
          size = 1.9 + Math.random() * 1.3;
          col = colTiny[Math.floor(Math.random() * colTiny.length)];
          twinkleAmp = 0.12 + Math.random() * 0.24;
          speed = 0.45 + Math.random() * 1.1;
        } else if (tier < 0.985) {
          // Sao sáng rải rác có quầng mềm (Layer 3)
          radius = 240 + Math.random() * 240;
          size = 3.2 + Math.random() * 2.0;
          col = colBright[Math.floor(Math.random() * colBright.length)];
          twinkleAmp = 0.14 + Math.random() * 0.2;
          speed = 0.4 + Math.random() * 0.85;
        } else {
          // Sao đặc biệt (1.5%): trắng xanh / vàng nhạt / tím nhẹ + diffraction spike cực mảnh
          radius = 210 + Math.random() * 190;
          size = 5.4 + Math.random() * 2.8;
          col = colBright[Math.floor(Math.random() * colBright.length)];
          twinkleAmp = 0.12 + Math.random() * 0.16;
          speed = 0.35 + Math.random() * 0.65;
          hasSpike = 1.0;
        }

        positions[i * 3] = dir.x * radius;
        positions[i * 3 + 1] = dir.y * radius;
        positions[i * 3 + 2] = dir.z * radius;

        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;

        sizes[i] = size;
        phases[i] = Math.random() * Math.PI * 2;
        speeds[i] = speed;
        twinkleAmps[i] = this.reducedMotion ? 0.0 : twinkleAmp;
        spikeFlags[i] = hasSpike;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
      geo.setAttribute('aTwinkleAmp', new THREE.BufferAttribute(twinkleAmps, 1));
      geo.setAttribute('aSpike', new THREE.BufferAttribute(spikeFlags, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) },
        },
        vertexShader: `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aPhase;
          attribute float aSpeed;
          attribute float aTwinkleAmp;
          attribute float aSpike;
          varying vec3 vColor;
          varying float vAlpha;
          varying float vSpike;
          uniform float uTime;
          uniform float uPixelRatio;

          void main() {
            vColor = aColor;
            vSpike = aSpike;
            float wave = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase);
            vAlpha = (1.0 - aTwinkleAmp) + aTwinkleAmp * wave;

            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            float distScale = 460.0 / max(40.0, -mvPosition.z);
            gl_PointSize = clamp(aSize * uPixelRatio * distScale, 1.2, 32.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;
          varying float vSpike;

          void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            float d = length(uv);
            if (d > 0.5) discard;

            // Lõi sao sắc nét + quầng bloom mềm
            float core = exp(-d * 13.5);
            float halo = exp(-d * 4.6) * 0.34;
            float shape = core + halo;

            // Diffraction spike rất nhẹ chỉ cho 1.5% sao đặc biệt
            if (vSpike > 0.5) {
              float sx = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 4.8);
              float sy = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 4.8);
              shape += (sx + sy) * 0.42;
            }

            gl_FragColor = vec4(vColor, clamp(shape * vAlpha, 0.0, 1.0));
          }
        `,
      });

      this.bgStarsMat = mat;
      this.bgStarsPoints = new THREE.Points(geo, mat);
      this.scene.add(this.bgStarsPoints);
    }

    /**
     * LAYER 4: Hạt bụi ánh sáng vũ trụ ở tiền cảnh trôi siêu chậm tạo cảm giác 3D sâu rõ rệt
     */
    _buildCosmicDustLayer() {
      const count = this.isMobile ? 55 : 110;
      const positions = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const phases = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 65 + Math.random() * 145;
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        sizes[i] = 1.6 + Math.random() * 2.4;
        phases[i] = Math.random() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) },
        },
        vertexShader: `
          attribute float aSize;
          attribute float aPhase;
          varying float vAlpha;
          uniform float uTime;
          uniform float uPixelRatio;

          void main() {
            vec3 pos = position;
            pos.x += sin(uTime * 0.12 + aPhase) * 3.5;
            pos.y += cos(uTime * 0.09 + aPhase * 1.3) * 3.0;
            vAlpha = 0.14 + 0.14 * sin(uTime * 0.45 + aPhase);
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(aSize * uPixelRatio * (180.0 / max(20.0, -mvPosition.z)), 1.5, 10.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float a = exp(-d * 5.2) * vAlpha;
            gl_FragColor = vec4(0.75, 0.84, 1.0, a);
          }
        `,
      });

      this.dustMat = mat;
      this.dustPoints = new THREE.Points(geo, mat);
      this.scene.add(this.dustPoints);
    }

    /**
     * Đồng bộ các ngôi sao bí mật 3D (trông như thiên thể thực, không như nút tròn)
     */
    setStars(stars) {
      this.stars = stars;
      const validIds = new Set(stars.map((s) => String(s.id)));

      for (const [id, entry] of this.starGroups.entries()) {
        if (!validIds.has(id)) {
          this.secretContainer.remove(entry.group);
          this.starGroups.delete(id);
        }
      }

      stars.forEach((s, idx) => {
        const id = String(s.id);
        if (!this.starGroups.has(id)) {
          this._createSecretStarMesh(s, idx);
        } else {
          this.starGroups.get(id).data = s;
        }
      });
    }

    _createSecretStarMesh(star, idx = 0) {
      const meta = global.StarStorage.MOOD_META[star.mood] || global.StarStorage.MOOD_META.hope;
      const group = new THREE.Group();
      group.position.set(star.x, star.y, star.z);
      group.userData = { starId: String(star.id) };

      // Chỉ ~55% ngôi sao bí mật có diffraction spike mảnh để bầu trời tự nhiên, không bị rập khuôn
      const useSpike = (idx % 3 !== 1);
      const baseScale = 16.5 + (idx % 4) * 2.4;

      const glowMat = new THREE.SpriteMaterial({
        map: useSpike ? this.starSpikeTex : this.starBloomTex,
        color: new THREE.Color(meta.color),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.scale.set(baseScale, baseScale, 1);
      group.add(glowSprite);

      // Lõi sao trắng tinh khiết, sắc nét
      const coreMat = new THREE.SpriteMaterial({
        map: this.softDotTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreSprite = new THREE.Sprite(coreMat);
      coreSprite.scale.set(baseScale * 0.30, baseScale * 0.30, 1);
      group.add(coreSprite);

      this.secretContainer.add(group);
      this.starGroups.set(String(star.id), {
        group,
        glowSprite,
        coreSprite,
        baseScale,
        twinkleSpeed: 0.9 + (idx % 5) * 0.35,
        flareBoost: 0,
        data: star,
        hiddenForLaunch: false,
      });
    }

    setMoodFilter(mood) {
      this.activeMoodFilter = mood;
    }

    setSelectedStar(id) {
      this.selectedStarId = id ? String(id) : null;
    }

    getSpawnPositionInFront() {
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();

      const dist = 160 + Math.random() * 55;
      const offsetR = (Math.random() - 0.5) * 68;
      const offsetU = (Math.random() - 0.3) * 42;

      const pos = this.camera.position.clone()
        .addScaledVector(dir, dist)
        .addScaledVector(right, offsetR)
        .addScaledVector(up, offsetU);

      return { x: pos.x, y: pos.y, z: pos.z };
    }

    flyToStar(star, onArrive) {
      this.autoDrift = false;
      this.velYaw = 0;
      this.velPitch = 0;

      const dx = star.x - this.camera.position.x;
      const dy = star.y - this.camera.position.y;
      const dz = star.z - this.camera.position.z;
      const horiz = Math.hypot(dx, dz);

      const targetYaw = Math.atan2(-dx, -dz);
      const targetPitch = Math.max(-1.15, Math.min(1.15, Math.atan2(dy, horiz)));

      let deltaYaw = targetYaw - this.yaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;

      this.flyAnim = {
        startYaw: this.yaw,
        startPitch: this.pitch,
        targetYaw: this.yaw + deltaYaw,
        targetPitch,
        progress: 0,
        duration: this.reducedMotion ? 0.25 : 0.9,
        onArrive,
      };
    }

    launchStar(star, onComplete) {
      const id = String(star.id);
      const entry = this.starGroups.get(id);
      if (entry) {
        entry.hiddenForLaunch = true;
        entry.group.visible = false;
      }

      const meta = global.StarStorage.MOOD_META[star.mood] || global.StarStorage.MOOD_META.hope;
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();

      const startPos = this.camera.position.clone()
        .addScaledVector(forward, 26)
        .addScaledVector(up, -16);

      const targetPos = new THREE.Vector3(star.x, star.y, star.z);
      const ctrlPos = startPos.clone().lerp(targetPos, 0.5)
        .addScaledVector(up, 22)
        .addScaledVector(right, (Math.random() - 0.5) * 30);

      const cometMat = new THREE.SpriteMaterial({
        map: this.starSpikeTex,
        color: new THREE.Color(meta.color),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cometSprite = new THREE.Sprite(cometMat);
      cometSprite.scale.set(14, 14, 1);
      cometSprite.position.copy(startPos);
      this.scene.add(cometSprite);

      this.launching = {
        star,
        entry,
        color: new THREE.Color(meta.color),
        startPos,
        ctrlPos,
        targetPos,
        cometSprite,
        progress: 0,
        duration: this.reducedMotion ? 0.45 : 1.35,
        onComplete,
      };
    }

    _spawn3DRipple(pos, color) {
      const geo = new THREE.RingGeometry(1.4, 2.2, 56);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.lookAt(this.camera.position);
      this.scene.add(mesh);

      this.ripples.push({ mesh, scale: 1, alpha: 0.85 });
    }

    _spawn3DBurst(pos, color, count = 36) {
      const actualCount = this.isMobile ? Math.floor(count * 0.65) : count;
      for (let i = 0; i < actualCount; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.softDotTex,
          color,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(mat);
        sp.position.copy(pos);
        const s = 1.4 + Math.random() * 2.5;
        sp.scale.set(s, s, 1);

        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 0.3 + Math.random() * 1.3;
        const vel = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed
        );

        this.scene.add(sp);
        this.burstParticles.push({ sprite: sp, vel, alpha: 0.95, decay: 0.016 + Math.random() * 0.015 });
      }
    }

    /**
     * Sao băng tự nhiên: đầu sáng + đuôi mờ dần theo hướng & tốc độ ngẫu nhiên
     */
    _spawnShootingStar() {
      if (this.reducedMotion) return;

      const theta = Math.random() * Math.PI * 2;
      const phi = 0.32 + Math.random() * 1.15;
      const r = 480 + Math.random() * 140;
      const start = new THREE.Vector3(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );

      // Hướng bay chéo ngẫu nhiên (trái hoặc phải)
      const dirSign = Math.random() < 0.5 ? 1 : -1;
      const tangent = new THREE.Vector3(
        -Math.sin(theta) * dirSign,
        -0.30 - Math.random() * 0.55,
        Math.cos(theta) * dirSign
      ).normalize();

      const length = 42 + Math.random() * 58;
      const speed = 6.5 + Math.random() * 6.5;

      // Vẽ vệt sao băng có vertex colors (đầu trắng sáng -> đuôi mờ tan hẳn)
      const segments = 12;
      const pts = [];
      const cols = [];
      for (let i = 0; i <= segments; i++) {
        const f = i / segments;
        pts.push(tangent.clone().multiplyScalar(-length * f));
        const fade = Math.pow(1 - f, 2.2);
        cols.push(fade, fade * 0.96, fade * 1.0);
      }

      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const mat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      line.position.copy(start);

      // Đầu sao băng sáng nhẹ
      const headMat = new THREE.SpriteMaterial({
        map: this.softDotTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const head = new THREE.Sprite(headMat);
      head.scale.set(6.5, 6.5, 1);
      line.add(head);

      this.scene.add(line);
      this.shootingStars.push({
        line,
        head,
        vel: tangent.multiplyScalar(speed),
        alpha: 0.95,
        decay: 0.014 + Math.random() * 0.012,
      });
    }

    _markInteracted() {
      if (!this.hasInteracted) {
        this.hasInteracted = true;
        this.onFirstInteract();
      }
    }

    _pickStarAt(clientX, clientY) {
      let bestStar = null;
      let bestDistPx = 30;
      const proj = new THREE.Vector3();

      for (const [, entry] of this.starGroups.entries()) {
        if (entry.hiddenForLaunch) continue;
        const s = entry.data;
        if (this.activeMoodFilter !== 'all' && s.mood !== this.activeMoodFilter) continue;

        proj.set(s.x, s.y, s.z).project(this.camera);
        if (proj.z > 1) continue;

        const sx = (proj.x * 0.5 + 0.5) * this.width;
        const sy = (-proj.y * 0.5 + 0.5) * this.height;
        const d = Math.hypot(sx - clientX, sy - clientY);
        if (d < bestDistPx) {
          bestDistPx = d;
          bestStar = s;
        }
      }
      return bestStar;
    }

    _bindEvents() {
      window.addEventListener('resize', () => {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.camera.aspect = this.width / this.height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.width, this.height, false);
        const pr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2);
        if (this.bgStarsMat) this.bgStarsMat.uniforms.uPixelRatio.value = pr;
        if (this.dustMat) this.dustMat.uniforms.uPixelRatio.value = pr;
      });

      document.addEventListener('visibilitychange', () => {
        this.isTabVisible = !document.hidden;
      });

      // Theo dõi chuột nhẹ toàn màn hình cho hiệu ứng Parallax 3D tinh tế
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') {
          this.mouseNormX = (e.clientX / this.width - 0.5) * 2;
          this.mouseNormY = (e.clientY / this.height - 0.5) * 2;
        }
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.canvas.setPointerCapture(e.pointerId);

        if (this.activePointers.size === 1) {
          this.isDragging = true;
          this.dragMoved = false;
          this.flyAnim = null;
          this.autoDrift = false;
          this.pointerStartX = e.clientX;
          this.pointerStartY = e.clientY;
          this.lastX = e.clientX;
          this.lastY = e.clientY;
        } else if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          this.dragMoved = true;
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.activePointers.has(e.pointerId)) {
          this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.lastPinchDist !== null) {
            const delta = this.lastPinchDist - dist;
            this.targetFov = Math.max(30, Math.min(86, this.targetFov + delta * 0.14));
          }
          this.lastPinchDist = dist;
          return;
        }

        if (this.isDragging) {
          const dx = e.clientX - this.lastX;
          const dy = e.clientY - this.lastY;
          this.lastX = e.clientX;
          this.lastY = e.clientY;

          if (Math.hypot(e.clientX - this.pointerStartX, e.clientY - this.pointerStartY) > 6) {
            this.dragMoved = true;
            this._markInteracted();
          }

          const sensitivity = 0.0032 * (this.currentFov / 60);
          this.yaw += dx * sensitivity;
          this.pitch = Math.max(-1.26, Math.min(1.26, this.pitch + dy * sensitivity));
          this.velYaw = dx * sensitivity * 0.72;
          this.velPitch = dy * sensitivity * 0.72;
        } else if (e.pointerType === 'mouse') {
          const hit = this._pickStarAt(e.clientX, e.clientY);
          this.hoveredStarId = hit ? String(hit.id) : null;
          this.canvas.style.cursor = hit ? 'pointer' : 'grab';
          this._updateTooltip(hit);
        }
      });

      const endPointer = (e) => {
        this.activePointers.delete(e.pointerId);
        if (this.activePointers.size < 2) this.lastPinchDist = null;
        if (this.activePointers.size === 0 && this.isDragging) {
          this.isDragging = false;
          if (!this.dragMoved) {
            const hit = this._pickStarAt(e.clientX, e.clientY);
            if (hit) {
              this._markInteracted();
              const id = String(hit.id);
              const entry = this.starGroups.get(id);
              if (entry) entry.flareBoost = 1.0; // Bùng sáng tinh tế khi chạm
              const meta = global.StarStorage.MOOD_META[hit.mood] || global.StarStorage.MOOD_META.hope;
              this._spawn3DRipple(new THREE.Vector3(hit.x, hit.y, hit.z), new THREE.Color(meta.color));
              setTimeout(() => this.onStarSelect(hit), 140);
            }
          }
        }
      };

      this.canvas.addEventListener('pointerup', endPointer);
      this.canvas.addEventListener('pointercancel', endPointer);

      this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        this._markInteracted();
        this.targetFov = Math.max(30, Math.min(86, this.targetFov + e.deltaY * 0.035));
      }, { passive: false });

      window.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
        this.keysDown.add(e.key.toLowerCase());
      });
      window.addEventListener('keyup', (e) => {
        this.keysDown.delete(e.key.toLowerCase());
      });
    }

    _updateTooltip(star) {
      if (!this.tooltipEl) return;
      if (!star) {
        this.tooltipEl.classList.add('hidden');
        return;
      }
      const proj = new THREE.Vector3(star.x, star.y, star.z).project(this.camera);
      if (proj.z > 1) {
        this.tooltipEl.classList.add('hidden');
        return;
      }
      const sx = (proj.x * 0.5 + 0.5) * this.width;
      const sy = (-proj.y * 0.5 + 0.5) * this.height;
      this.tooltipEl.textContent = star.text.length > 38 ? `${star.text.slice(0, 38)}…` : star.text;
      this.tooltipEl.style.left = `${sx}px`;
      this.tooltipEl.style.top = `${sy - 24}px`;
      this.tooltipEl.classList.remove('hidden');
    }

    _updateCamera(dt) {
      const keySpeed = 1.1 * dt;
      if (this.keysDown.has('arrowleft') || this.keysDown.has('a')) { this.yaw += keySpeed; this.autoDrift = false; }
      if (this.keysDown.has('arrowright') || this.keysDown.has('d')) { this.yaw -= keySpeed; this.autoDrift = false; }
      if (this.keysDown.has('arrowup') || this.keysDown.has('w')) { this.pitch = Math.min(1.26, this.pitch + keySpeed * 0.8); this.autoDrift = false; }
      if (this.keysDown.has('arrowdown') || this.keysDown.has('s')) { this.pitch = Math.max(-1.26, this.pitch - keySpeed * 0.8); this.autoDrift = false; }

      if (this.flyAnim) {
        const a = this.flyAnim;
        a.progress = Math.min(1, a.progress + dt / a.duration);
        const ease = 1 - Math.pow(1 - a.progress, 3);
        this.yaw = a.startYaw + (a.targetYaw - a.startYaw) * ease;
        this.pitch = a.startPitch + (a.targetPitch - a.startPitch) * ease;
        if (a.progress >= 1) {
          const cb = a.onArrive;
          this.flyAnim = null;
          if (cb) cb();
        }
      } else if (!this.isDragging) {
        if (this.autoDrift) {
          this.yaw -= 0.015 * dt;
        }
        this.yaw += this.velYaw;
        this.pitch = Math.max(-1.26, Math.min(1.26, this.pitch + this.velPitch));
        this.velYaw *= 0.92;
        this.velPitch *= 0.92;
      }

      if (Math.abs(this.targetFov - this.currentFov) > 0.05) {
        this.currentFov += (this.targetFov - this.currentFov) * 0.1;
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      // Smooth mouse Parallax (dịch chuyển nhẹ ngược hướng chuột, giảm trên mobile/reduced-motion)
      const pStrength = this.reducedMotion ? 0 : (this.isMobile ? 0.012 : 0.045);
      this.parallaxX += (-this.mouseNormX * pStrength - this.parallaxX) * 0.045;
      this.parallaxY += (this.mouseNormY * pStrength * 0.7 - this.parallaxY) * 0.045;

      const finalYaw = this.yaw + this.parallaxX;
      const finalPitch = Math.max(-1.28, Math.min(1.28, this.pitch + this.parallaxY));

      const lookDir = new THREE.Vector3(
        -Math.sin(finalYaw) * Math.cos(finalPitch),
        Math.sin(finalPitch),
        -Math.cos(finalYaw) * Math.cos(finalPitch)
      );

      // Dịch chuyển nhẹ vị trí camera theo parallax để tạo chiều sâu rõ giữa Layer 4 (gần) và Layer 1 (xa)
      const right = new THREE.Vector3(Math.cos(finalYaw), 0, -Math.sin(finalYaw));
      const up = new THREE.Vector3(0, 1, 0);
      const orbitR = 24;
      this.camera.position
        .copy(lookDir).multiplyScalar(-orbitR)
        .addScaledVector(right, this.parallaxX * 140)
        .addScaledVector(up, this.parallaxY * 95);

      this.camera.lookAt(lookDir.clone().multiplyScalar(220));
    }

    _updateSecretStars(dt) {
      for (const [id, entry] of this.starGroups.entries()) {
        if (entry.hiddenForLaunch) continue;
        const s = entry.data;
        const isFilteredOut = this.activeMoodFilter !== 'all' && s.mood !== this.activeMoodFilter;
        const isHighlight = id === this.hoveredStarId || id === this.selectedStarId;

        if (entry.flareBoost > 0) {
          entry.flareBoost = Math.max(0, entry.flareBoost - dt * 2.2);
        }

        const pulse = this.reducedMotion
          ? 1.0
          : 0.90 + 0.10 * Math.sin(this.time * entry.twinkleSpeed + (s.phase || 0));

        const boostMult = 1 + entry.flareBoost * 0.65;
        const targetGlow = entry.baseScale * (isHighlight ? 1.42 : 1.0) * pulse * boostMult;
        const targetCore = entry.baseScale * 0.30 * (isHighlight ? 1.35 : 1.0) * pulse * boostMult;

        entry.glowSprite.scale.set(targetGlow, targetGlow, 1);
        entry.coreSprite.scale.set(targetCore, targetCore, 1);

        const targetAlpha = isFilteredOut ? 0.10 : 0.94;
        entry.glowSprite.material.opacity += (targetAlpha - entry.glowSprite.material.opacity) * 0.12;
        entry.coreSprite.material.opacity += ((isFilteredOut ? 0.12 : 0.98) - entry.coreSprite.material.opacity) * 0.12;
      }
    }

    _updateEffects(dt) {
      // 1. Launch animation
      if (this.launching) {
        const L = this.launching;
        L.progress = Math.min(1, L.progress + dt / L.duration);
        const t = 1 - Math.pow(1 - L.progress, 3);
        const inv = 1 - t;

        const pos = new THREE.Vector3()
          .addScaledVector(L.startPos, inv * inv)
          .addScaledVector(L.ctrlPos, 2 * inv * t)
          .addScaledVector(L.targetPos, t * t);

        L.cometSprite.position.copy(pos);

        if (Math.random() < 0.8) {
          const mat = new THREE.SpriteMaterial({
            map: this.softDotTex,
            color: L.color,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const sp = new THREE.Sprite(mat);
          sp.position.copy(pos).add(new THREE.Vector3(
            (Math.random() - 0.5) * 1.8,
            (Math.random() - 0.5) * 1.8,
            (Math.random() - 0.5) * 1.8
          ));
          sp.scale.set(2.1, 2.1, 1);
          this.scene.add(sp);
          this.burstParticles.push({
            sprite: sp,
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22),
            alpha: 0.85,
            decay: 0.036,
          });
        }

        if (L.progress >= 1) {
          this.scene.remove(L.cometSprite);
          L.cometSprite.material.dispose();
          if (L.entry) {
            L.entry.hiddenForLaunch = false;
            L.entry.group.visible = true;
            L.entry.flareBoost = 1.0;
          }
          this._spawn3DRipple(L.targetPos, L.color);
          this._spawn3DBurst(L.targetPos, L.color, 38);
          const done = L.onComplete;
          const star = L.star;
          this.launching = null;
          if (done) done(star);
        }
      }

      // 2. Shooting stars
      for (let i = this.shootingStars.length - 1; i >= 0; i--) {
        const st = this.shootingStars[i];
        st.line.position.add(st.vel);
        st.alpha -= st.decay;
        const a = Math.max(0, st.alpha);
        st.line.material.opacity = a;
        st.head.material.opacity = a;
        if (st.alpha <= 0) {
          this.scene.remove(st.line);
          st.line.geometry.dispose();
          st.line.material.dispose();
          st.head.material.dispose();
          this.shootingStars.splice(i, 1);
        }
      }

      // 3. Burst particles
      for (let i = this.burstParticles.length - 1; i >= 0; i--) {
        const p = this.burstParticles[i];
        p.sprite.position.add(p.vel);
        p.vel.multiplyScalar(0.97);
        p.alpha -= p.decay;
        p.sprite.material.opacity = Math.max(0, p.alpha);
        if (p.alpha <= 0) {
          this.scene.remove(p.sprite);
          p.sprite.material.dispose();
          this.burstParticles.splice(i, 1);
        }
      }

      // 4. Expanding light ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.scale += 0.32;
        rp.alpha -= 0.026;
        rp.mesh.scale.set(rp.scale, rp.scale, 1);
        rp.mesh.lookAt(this.camera.position);
        rp.mesh.material.opacity = Math.max(0, rp.alpha);
        if (rp.alpha <= 0) {
          this.scene.remove(rp.mesh);
          rp.mesh.geometry.dispose();
          rp.mesh.material.dispose();
          this.ripples.splice(i, 1);
        }
      }
    }

    _loop() {
      let last = performance.now();
      const animate = (now) => {
        this.rafId = requestAnimationFrame(animate);
        if (!this.isTabVisible) {
          last = now;
          return;
        }

        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        this.time += dt;

        if (this.skyDomeMat) this.skyDomeMat.uniforms.uTime.value = this.time;
        if (this.bgStarsMat) this.bgStarsMat.uniforms.uTime.value = this.time;
        if (this.dustMat) this.dustMat.uniforms.uTime.value = this.time;

        if (this.time >= this.nextShootingStarAt) {
          this._spawnShootingStar();
          this.nextShootingStarAt = this.time + 5.5 + Math.random() * 8.5;
        }

        this._updateCamera(dt);
        this._updateSecretStars(dt);
        this._updateEffects(dt);

        this.renderer.render(this.scene, this.camera);
      };
      this.rafId = requestAnimationFrame(animate);
    }
  }

  global.NightSky = NightSky3D;
})(window);
