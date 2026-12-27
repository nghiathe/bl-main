/* =================================================================
   FILE: js/controllers/ban-do/tim-duong/khuon-vien-3d.js
   MÔ TẢ: Cảnh 3D: ánh sáng, camera, nhãn, chọn tòa nhà, vẽ tuyến đường,
          người đi trên tuyến. Chỉ vẽ lại khi có thay đổi để máy yếu vẫn mượt.
   ================================================================= */
import * as THREE from 'three';
import { OrbitControls } from '../../../vendor/three/OrbitControls.js';
import { TOA_NHA, toWorld } from '../../../data/khuon-vien.js';
import { dungToaNha } from './toa-nha-3d.js';
import { dungCanhQuan } from './canh-quan-3d.js';

const GOLD = 0xe2b22c;
const giamChuyenDong = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => 1 + 2.1 * Math.pow(t - 1, 3) + 1.1 * Math.pow(t - 1, 2);

const THEME = {
    light: { bg: '#f0eadd', hemi: ['#ffffff', '#d8cdb8', 1.95], sun: ['#fff3df', 2.5], glass: 0x000000, gi: 0, lamp: '#fff6dd', exp: 1.0 },
    dark: { bg: '#131d2e', hemi: ['#9db4e0', '#26304a', 0.85], sun: ['#b9cdfb', 0.95], glass: 0xffc867, gi: 0.85, lamp: '#ffe2a0', exp: 1.05 }
};

export class KhuonVien3D {
    constructor(host, labelHost, { onPick, onHover } = {}) {
        this.host = host; this.labelHost = labelHost; this.onPick = onPick; this.onHover = onHover;
        const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        this.mobile = matchMedia('(max-width: 820px), (pointer: coarse)').matches;
        this.dpr = Math.min(devicePixelRatio || 1, this.mobile ? 1.6 : 2);
        r.setPixelRatio(this.dpr);
        r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
        r.toneMapping = THREE.NeutralToneMapping;
        r.domElement.className = 'kv-canvas'; r.domElement.tabIndex = 0;
        r.domElement.setAttribute('aria-label', 'Mô hình 3D khuôn viên Học viện Ngân hàng. Kéo để xoay, cuộn để phóng to.');
        host.appendChild(r.domElement);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(34, 1, 2, 1100);
        const c = this.controls = new OrbitControls(this.camera, r.domElement);
        Object.assign(c, { enableDamping: true, dampingFactor: 0.085, maxPolarAngle: 1.38, minDistance: 16, maxDistance: 460, zoomToCursor: true, rotateSpeed: 0.6, panSpeed: 0.9, screenSpacePanning: false });
        c.addEventListener('change', () => this.invalidate());
        c.addEventListener('start', () => { this.tween = null; this.userMoved = true; if (this.follow) this.setFollow(false); });

        this.mats = {
            wall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }),
            glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.25 }),
            plant: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
            lamp: new THREE.MeshBasicMaterial({ color: '#fff6dd' }),
            zone: new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, depthWrite: false })
        };
        // vật liệu cho tòa đang trỏ chuột, đang chọn, và các tòa bị làm mờ
        const clone = (m, o) => Object.assign(m.clone(), o);
        this.state = {
            hover: [clone(this.mats.wall, { emissive: new THREE.Color(0x6b5313), emissiveIntensity: 0.55 }), this.mats.glass],
            floor: [clone(this.mats.wall, { vertexColors: false, color: new THREE.Color('#e9b92f'), emissive: new THREE.Color('#8a6200'), emissiveIntensity: 0.55 }), clone(this.mats.glass, { vertexColors: false, color: new THREE.Color('#fff3c4'), emissive: new THREE.Color('#ffdf7a'), emissiveIntensity: 0.7 })],
            ghost: [clone(this.mats.wall, { transparent: true, opacity: 0.13 }), clone(this.mats.glass, { transparent: true, opacity: 0.1 })]
        };

        this.hemi = new THREE.HemisphereLight(); this.scene.add(this.hemi);
        const s = this.sun = new THREE.DirectionalLight(); s.position.set(-72, 118, 74); s.castShadow = true;
        s.shadow.mapSize.setScalar(this.mobile ? 2048 : 4096); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.12;
        Object.assign(s.shadow.camera, { left: -105, right: 105, top: 105, bottom: -105, near: 10, far: 330 });
        this.scene.add(s, s.target);

        this.toa = {}; this.pick = [];
        for (const cfg of TOA_NHA) {
            const t = dungToaNha(cfg, this.mats);
            this.toa[cfg.id] = t; this.scene.add(t.group);
            t.group.traverse((m) => { if (m.isMesh && !m.userData.sign) this.pick.push(m); });
        }
        const cq = this.canhQuan = dungCanhQuan(this.mats);
        this.scene.add(cq.root); this.khu = {};
        cq.zones.forEach((z) => { this.khu[z.cfg.id] = z; this.pick.push(z.mesh); });

        this.labels = []; this.anims = new Set(); this.ray = new THREE.Raycaster(); this.v = new THREE.Vector3();
        this.setTheme(document.documentElement.classList.contains('dark'));
        this._events();
        this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(host); this.resize();
        this.view('home', 0);
        this._loop = this._loop.bind(this); this.paused = false; requestAnimationFrame(this._loop);
        document.fonts?.ready.then(() => this.invalidate());
    }

    /* ---------- Vòng lặp vẽ theo nhu cầu ---------- */
    invalidate() { this.dirty = true; }
    _loop(now) {
        if (!this.paused) { requestAnimationFrame(this._loop); this.step(now); }
    }
    step(now) {
        const dt = Math.min(0.05, (now - (this.last || now)) / 1000); this.last = now;
        if (this.tween) {
            const t = this.tween, k = t.ms ? Math.min(1, (now - (t.t0 ??= now)) / t.ms) : 1, e = ease(k);
            this.controls.target.lerpVectors(t.a0, t.a1, e);
            const R = t.r0 + (t.r1 - t.r0) * e, P = t.p0 + (t.p1 - t.p0) * e, A = t.z0 + (t.z1 - t.z0) * e;
            this.camera.position.setFromSphericalCoords(R, P, A).add(this.controls.target);
            if (k >= 1) this.tween = null;
            this.dirty = true;
        }
        if (this.xoay && !this.tween && !giamChuyenDong()) { const o = this.v.copy(this.camera.position).sub(this.controls.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * 0.035); this.camera.position.copy(this.controls.target).add(o); this.dirty = true; }
        for (const a of this.anims) { if (a(now, dt) === false) this.anims.delete(a); this.dirty = true; }
        this.controls.update();
        const c = this.controls.target, cx = THREE.MathUtils.clamp(c.x, -60, 60), cz = THREE.MathUtils.clamp(c.z, -92, 92);
        if (cx !== c.x || cz !== c.z) { this.camera.position.x += cx - c.x; this.camera.position.z += cz - c.z; c.x = cx; c.z = cz; }
        if (this.dirty) { this.dirty = false; this.render(); this._adapt(now); }
    }
    render() { this.renderer.render(this.scene, this.camera); this._layoutLabels(); }
    /* Máy yếu: tự giảm độ phân giải khi liên tục dưới ~28 khung hình/giây */
    _adapt(now) {
        const d = now - (this._lt || now); this._lt = now;
        if (d > 36 && d < 250) this._slow = (this._slow || 0) + 1; else if (d < 24) this._slow = Math.max(0, (this._slow || 0) - 1);
        if (this._slow > 24 && this.dpr > 0.9) { this.dpr = Math.max(0.85, this.dpr * 0.8); this.renderer.setPixelRatio(this.dpr); this.resize(); this._slow = 0; }
    }
    resize() {
        const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
        this.w = w; this.h = h; this.renderer.setSize(w, h); this.camera.aspect = w / h; this._offset(); this.invalidate();
    }
    /* Dời tâm khung hình để bảng điều khiển không che mất mô hình */
    setInset(l = 0, r = 0, t = 0, b = 0) { this.inset = [l, r, t, b]; this._offset(); this.invalidate(); }
    _offset() {
        const [l, r, t, b] = this.inset || [0, 0, 0, 0];
        if (l || r || t || b) this.camera.setViewOffset(this.w, this.h, (r - l) / 2, (b - t) / 2, this.w, this.h); else this.camera.clearViewOffset();
        this.camera.updateProjectionMatrix();
    }
    shadows() { this.renderer.shadowMap.needsUpdate = true; this.invalidate(); }

    setTheme(dark) {
        const t = THEME[dark ? 'dark' : 'light']; this.dark = dark;
        this.scene.background = new THREE.Color(t.bg);
        this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemi[2];
        this.sun.color.set(t.sun[0]); this.sun.intensity = t.sun[1]; this.renderer.toneMappingExposure = t.exp;
        this.mats.glass.emissive = new THREE.Color(t.glass); this.mats.glass.emissiveIntensity = t.gi; this.mats.lamp.color.set(t.lamp);
        this.state.ghost[1].emissiveIntensity = 0;
        this.shadows();
    }

    /* ---------- Camera ---------- */
    fly({ target, dist, polar, azimuth }, ms = 1100) {
        const c = this.controls, s = new THREE.Spherical().setFromVector3(this.v.copy(this.camera.position).sub(c.target));
        const a1 = new THREE.Vector3(...(target || c.target.toArray()));
        let z1 = azimuth ?? s.theta; while (z1 - s.theta > Math.PI) z1 -= Math.PI * 2; while (z1 - s.theta < -Math.PI) z1 += Math.PI * 2;
        this.tween = { a0: c.target.clone(), a1, r0: s.radius, r1: dist ?? s.radius, p0: s.phi, p1: polar ?? s.phi, z0: s.theta, z1, ms: giamChuyenDong() ? 0 : ms };
        this.invalidate();
    }
    /* Khoảng cách camera để vùng rộng X, cao Y (đơn vị 3D) nằm gọn trong phần màn hình không bị bảng che */
    _fit(X, Y, min = 40, max = 440) {
        const [l, r, t, b] = this.inset || [0, 0, 0, 0], k = this.h / (2 * Math.tan(THREE.MathUtils.degToRad(17)));
        return THREE.MathUtils.clamp(Math.max(X * k / Math.max(120, this.w - l - r), Y * k / Math.max(120, this.h - t - b)), min, max);
    }
    view(name, ms) {
        const nho = this.w < 820;
        if (name === 'top') this.fly({ target: [0, 0, 0], dist: this._fit(118, 182), polar: 0.02, azimuth: 0 }, ms);
        else if (name === 'hero') this.fly({ target: [0, 0, -30], dist: nho ? this._fit(88, 100) : this._fit(150, 118), polar: nho ? 0.95 : 1.06, azimuth: nho ? 0.3 : 0.4 }, ms);
        else this.fly({ target: nho ? [0, 0, -34] : [-2, 0, -27], dist: nho ? this._fit(112, 92) : this._fit(138, 102), polar: nho ? 0.85 : 0.92, azimuth: nho ? 0.25 : 0.46 }, ms);
    }
    zoom(f) { const s = this.camera.position.distanceTo(this.controls.target); this.fly({ dist: THREE.MathUtils.clamp(s * f, 18, 440) }, 350); }
    rotate(a) { const s = new THREE.Spherical().setFromVector3(this.v.copy(this.camera.position).sub(this.controls.target)); this.fly({ azimuth: s.theta + a }, 450); }
    focus(id) {
        const t = this.toa[id], k = this.khu[id]; if (!t && !k) return;
        const r = t ? t.rect : null, p = t ? [r.cx, t.height * 0.4, r.cz] : [k.mesh.position.x, 1, k.mesh.position.z];
        const size = t ? Math.max(r.w, r.d, t.height * 1.5) : Math.max(...k.cfg.rect.slice(2)) / 10;
        // [góc xoay, góc nghiêng] để nhìn thẳng vào mặt chính, không bị tòa khác che
        const [az, po] = { A1: [0.35, 1.02], A2: [-0.75, 0.8], A3: [-1.2, 0.85], B1: [1.1, 1.02], B2: [2.75, 0.72], B3: [1.5, 0.78], C1: [-1.2, 0.95], C2: [-1.1, 0.92], C3: [1.15, 0.92], C4: [1.35, 0.78], D1: [0.45, 0.9], D2: [0.9, 1.02], D3: [-1.0, 1.0], D4: [1.0, 0.92], D5: [-1.0, 0.92], D6: [0.3, 0.98], E2: [0.45, 0.95], E3: [2.95, 0.72], GYM: [0.95, 0.85], BV: [2.6, 0.8], G3: [-1, 0.9], G1: [0.25, 1.1], G2: [0.2, 1] }[id] ?? [0.5, 0.95];
        this.fly({ target: p, dist: this._fit(size * 1.3 + 12, size * 0.8 + 16, 34, 240), polar: po, azimuth: az });
    }

    /* ---------- Chọn tòa / tầng ---------- */
    _paint(t, fn) { t.parts.forEach((p) => p.group.children.forEach((m) => { const s = fn(p); const i = m.userData.kinh ? 1 : 0; m.material = s ? s[i] : (i ? this.mats.glass : this.mats.wall); m.castShadow = !i && s !== this.state.ghost; })); }
    select(id, tang = null) {
        if (this.sel && this.toa[this.sel]) { const o = this.toa[this.sel]; this._paint(o, () => null); o.group.traverse((m) => { if (m.userData.sign) m.visible = true; }); }
        Object.values(this.khu).forEach((k) => { k.on = k.cfg.id === id; });
        this.sel = id; this.selTang = tang; const t = this.toa[id];
        if (t) {
            if (tang === null) this._paint(t, () => this.state.hover);
            else {
                const f = Math.min(tang, t.cfg.tang - 1); // tầng trong dữ liệu có thể cao hơn số tầng mô hình
                this._paint(t, (p) => (p.roof || p.tang > f ? this.state.ghost : p.tang === f ? this.state.floor : null));
                t.group.traverse((m) => { if (m.userData.sign) m.visible = m.userData.tang <= f; });
            }
        }
        this._zones(); this.labels.forEach((l) => l.el.classList.toggle('is-active', l.id === id)); this.shadows();
    }
    _zones() {
        Object.values(this.khu).forEach((k) => {
            const a = k.on ? 0.34 : (this.hov === k.cfg.id ? 0.2 : 0);
            if (!a && k.mesh.material !== this.mats.zone) k.mesh.material = this.mats.zone;
            if (a) { if (k.mesh.material === this.mats.zone) k.mesh.material = this.mats.zone.clone(); k.mesh.material.opacity = a; }
        });
        this.invalidate();
    }
    hover(id) {
        if (id === this.hov) return;
        const old = this.hov; this.hov = id;
        if (old && this.toa[old] && old !== this.sel) this._paint(this.toa[old], () => null);
        if (id && this.toa[id] && id !== this.sel) this._paint(this.toa[id], () => this.state.hover);
        this._zones(); this.labels.forEach((l) => l.el.classList.toggle('is-hover', l.id === id));
        this.renderer.domElement.style.cursor = id ? 'pointer' : ''; this.onHover?.(id); this.invalidate();
    }
    _hit(e) {
        const b = this.renderer.domElement.getBoundingClientRect();
        this.ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), this.camera);
        const h = this.ray.intersectObjects(this.pick, false)[0]; return h ? (h.object.userData.toa || h.object.userData.khu) : null;
    }
    _events() {
        const el = this.renderer.domElement; let d = null, raf = 0;
        el.addEventListener('pointerdown', (e) => { d = [e.clientX, e.clientY]; });
        el.addEventListener('pointerup', (e) => { if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 6 && e.button === 0) this.onPick?.(this._hit(e)); d = null; });
        el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => this.hover(this._hit(e))); });
        el.addEventListener('pointerleave', () => this.hover(null));
        el.addEventListener('webglcontextlost', (e) => e.preventDefault());
        el.addEventListener('keydown', (e) => {
            const k = { ArrowLeft: () => this.rotate(0.3), ArrowRight: () => this.rotate(-0.3), '+': () => this.zoom(0.8), '=': () => this.zoom(0.8), '-': () => this.zoom(1.25), 0: () => this.view('home') }[e.key];
            if (k) { e.preventDefault(); k(); }
        });
    }

    /* ---------- Nhãn HTML bám theo mô hình ---------- */
    addLabel(id, { text, icon, prio = 1, full = text, pos, onClick }) {
        const t = this.toa[id], k = this.khu[id], el = document.createElement('button');
        el.type = 'button'; el.className = `kv-label${t && !pos ? '' : ' kv-label--khu'}`;
        if (icon) { const i = document.createElement('i'); i.className = `fas ${icon}`; i.setAttribute('aria-hidden', 'true'); el.append(i); }
        const sp = document.createElement('span'); sp.textContent = text; el.append(sp);
        el.setAttribute('aria-label', full); el.title = full; el.tabIndex = -1; // danh sách địa điểm trong bảng bên đã dùng được bằng bàn phím
        el.addEventListener('click', onClick); el.addEventListener('pointerenter', () => this.hover(id)); el.addEventListener('pointerleave', () => this.hover(null));
        this.labelHost.appendChild(el);
        const extra = { A1: 3.6, A2: 2.6, D2: 2.6, D6: 2.6, GYM: 2 }[id] || 1.6;
        const p = pos ? new THREE.Vector3(...pos) : t ? new THREE.Vector3(t.rect.cx, t.height + extra, t.rect.cz) : new THREE.Vector3(k.mesh.position.x, k.height + 0.6, k.mesh.position.z);
        this.labels.push({ id, el, p, prio, phu: !!pos });
    }
    _layoutLabels() {
        const placed = [], v = this.v; if (this.hideLabels) return;
        if (!this._lw) { this._lw = 1; this.labels.forEach((l) => { l.w = l.el.offsetWidth || 40; l.h = l.el.offsetHeight || 24; }); if (this.labels.some((l) => !l.el.offsetWidth)) this._lw = 0; }
        const score = (l) => (!l.phu && (l.id === this.sel || l.id === this.hov) ? 100 : this.ends?.includes(l.id) ? 50 : l.prio);
        [...this.labels].sort((a, b) => score(b) - score(a)).forEach((l) => {
            v.copy(l.p).project(this.camera);
            const x = (v.x + 1) / 2 * this.w, y = (1 - v.y) / 2 * this.h;
            let ok = v.z < 1 && x > -20 && y > -10 && x < this.w + 20 && y < this.h + 20;
            const b = [x - l.w / 2 - 3, y - l.h - 2, x + l.w / 2 + 3, y + 2];
            if (ok && score(l) < 100) ok = !placed.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
            if (ok) placed.push(b);
            l.el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
            if (l.on !== ok) { l.on = ok; l.el.classList.toggle('is-on', ok); }
        });
    }

    /* ---------- Mở màn: các tòa mọc lên từ mặt đất ---------- */
    intro() {
        if (giamChuyenDong()) { this.shadows(); return; }
        const list = Object.values(this.toa), t0 = performance.now();
        list.forEach((t) => { t.delay = 250 + (90 - t.rect.cz) * 5.5 + Math.random() * 90; t.group.scale.y = 0.001; });
        let n = 0;
        this.anims.add((now) => {
            let busy = false;
            list.forEach((t) => { const k = THREE.MathUtils.clamp((now - t0 - t.delay) / 850, 0, 1); t.group.scale.y = Math.max(0.001, k >= 1 ? 1 : easeOutBack(k)); if (k < 1) busy = true; });
            if (n++ % 2 === 0 || !busy) this.renderer.shadowMap.needsUpdate = true;
            return busy;
        });
    }

    /* ---------- Tuyến đường ---------- */
    setRoute(points, ends) {
        this.clearRoute(); if (!points || points.length < 2) return;
        this.ends = ends;
        const P = points.map(([x, y]) => { const [a, b] = toWorld(x, y); return new THREE.Vector2(a, b); });
        // bo tròn các góc rẽ
        const pts = [P[0].clone()];
        for (let i = 1; i < P.length - 1; i++) {
            const a = P[i - 1], b = P[i], c = P[i + 1], u = a.clone().sub(b), w = c.clone().sub(b), k = Math.min(1.8, u.length() / 2.2, w.length() / 2.2);
            const s = b.clone().add(u.setLength(k)), e = b.clone().add(w.setLength(k));
            for (let j = 0; j <= 8; j++) { const t = j / 8; pts.push(new THREE.Vector2((1 - t) ** 2 * s.x + 2 * (1 - t) * t * b.x + t * t * e.x, (1 - t) ** 2 * s.y + 2 * (1 - t) * t * b.y + t * t * e.y)); }
        }
        pts.push(P[P.length - 1].clone());
        const q = pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.02), len = [0];
        for (let i = 1; i < q.length; i++) len.push(len[i - 1] + q[i].distanceTo(q[i - 1]));
        const total = len[len.length - 1], hw = 0.78, pos = [], uv = [], idx = [];
        q.forEach((p, i) => {
            const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], d = b.clone().sub(a).normalize();
            pos.push(p.x - d.y * hw, 0, p.y + d.x * hw, p.x + d.y * hw, 0, p.y - d.x * hw); uv.push(0, len[i], 1, len[i]);
            if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
        const uni = { uT: { value: 0 }, uLen: { value: total }, uShow: { value: giamChuyenDong() ? 1 : 0 }, uDone: { value: 0 } };
        const mat = (ghost) => new THREE.ShaderMaterial({
            uniforms: { ...uni, uA: { value: ghost ? 0.3 : 1 } }, transparent: true, depthWrite: false, depthTest: !ghost, side: THREE.DoubleSide,
            vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader: `varying vec2 vU; uniform float uT,uLen,uShow,uDone,uA;
                void main(){
                    if(vU.y > uShow*uLen) discard;
                    float e=abs(vU.x-.5)*2.; float edge=smoothstep(1.,.86,e);
                    float ch=fract((vU.y - e*.75)/2.6 - uT*.55);              // mũi tên chạy dọc tuyến
                    float arrow=smoothstep(.0,.06,ch)*smoothstep(.34,.28,ch)*step(e,.62);
                    vec3 gold=vec3(.93,.70,.13), navy=vec3(.047,.137,.251);
                    vec3 c=mix(gold,navy,smoothstep(.70,.78,e));
                    c=mix(c,vec3(1.),arrow*.92);
                    float done=step(vU.y,uDone); c=mix(c,vec3(.62,.66,.72),done*.8);
                    gl_FragColor=vec4(c,edge*uA*mix(1.,.55,done));
                    #include <colorspace_fragment>
                }`
        });
        const grp = this.route = new THREE.Group(); grp.userData = { uni, q, len, total, nodes: P };
        // màu trong shader là sRGB nên bỏ bước chuyển đổi
        [false, true].forEach((gh) => { const mt = mat(gh); mt.fragmentShader = mt.fragmentShader.replace('#include <colorspace_fragment>', ''); const m = new THREE.Mesh(g, mt); m.position.y = gh ? 0.24 : 0.25; m.renderOrder = gh ? 5 : 4; m.frustumCulled = false; grp.add(m); });
        const pin = (p, color, inner) => {
            const o = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }), w = new THREE.MeshBasicMaterial({ color: inner, depthTest: false, transparent: true });
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.6, 20), m); cone.rotation.x = Math.PI; cone.position.y = 1.5;
            const ball = new THREE.Mesh(new THREE.SphereGeometry(1.25, 22, 16), m), dot = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), w); ball.position.y = 3.3; dot.position.y = 3.3;
            cone.renderOrder = ball.renderOrder = 8; dot.renderOrder = 9; o.add(cone, ball, dot); o.position.set(p.x, 0.3, p.y); grp.add(o); return o;
        };
        pin(P[0], '#0c2340', '#f5d76e'); const end = pin(P[P.length - 1], '#d9a521', '#0c2340');
        this.scene.add(grp);
        const t0 = performance.now();
        this.routeAnim = (now) => {
            if (!this.route) return false;
            uni.uT.value = giamChuyenDong() ? 0 : (now / 1000) % 1000;
            uni.uShow.value = giamChuyenDong() ? 1 : Math.min(1, (now - t0) / (700 + total * 6));
            if (!giamChuyenDong()) end.position.y = 0.3 + Math.abs(Math.sin(now / 420)) * 0.7;
            return !giamChuyenDong();
        };
        this.anims.add(this.routeAnim);
    }
    clearRoute() { if (this.route) { this.scene.remove(this.route); this.route.traverse((m) => { m.geometry?.dispose(); m.material?.dispose?.(); }); this.route = null; } this.ends = null; this.removeWalker(); this.invalidate(); }
    fitRoute() {
        if (!this.route) return; const b = new THREE.Box2().setFromPoints(this.route.userData.nodes), c = b.getCenter(new THREE.Vector2()), s = b.getSize(new THREE.Vector2());
        this.fly({ target: [c.x, 0, c.y], dist: this._fit(s.x + 24, s.y * 0.84 + 30, 72), polar: 0.66, azimuth: 0.18 });
    }

    /* ---------- Người đi trên tuyến ---------- */
    _walker() {
        if (this.walker) return this.walker;
        const g = this.walker = new THREE.Group(), top = (m, o) => { m.renderOrder = o; return m; };
        const s = new THREE.Shape(); s.moveTo(0, 1.7); s.lineTo(1.15, -1.15); s.lineTo(0, -0.55); s.lineTo(-1.15, -1.15); s.closePath();
        const a = new THREE.ShapeGeometry(s); a.rotateX(-Math.PI / 2); a.rotateY(Math.PI);
        const mk = (geo, c, o, op = 1) => top(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: op, side: THREE.DoubleSide })), o);
        const flat = (geo) => geo.rotateX(-Math.PI / 2);
        this.pulse = mk(flat(new THREE.CircleGeometry(2.3, 40)), '#f5d76e', 10, 0.35);
        g.add(this.pulse, mk(flat(new THREE.CircleGeometry(2.3, 40)), '#ffffff', 11), mk(flat(new THREE.CircleGeometry(2.02, 40)), '#0c2340', 12), mk(a, '#f5d76e', 13));
        g.position.y = 0.6; this.scene.add(g);
        this.anims.add((now) => { if (this.walker !== g) return false; const k = (now / 1400) % 1; this.pulse.scale.setScalar(1 + k * 1.1); this.pulse.material.opacity = 0.4 * (1 - k); return true; });
        return g;
    }
    removeWalker() { if (this.walker) { this.scene.remove(this.walker); this.walker = null; } this.follow = false; }
    /* đoạn seg (chỉ số nút), k = 0..1 trong đoạn đó */
    walkTo(seg, k) {
        if (!this.route) return; const { nodes, uni, q, len } = this.route.userData, a = nodes[seg], b = nodes[seg + 1]; if (!a || !b) return;
        const w = this._walker(), x = a.x + (b.x - a.x) * k, z = a.y + (b.y - a.y) * k, dir = Math.atan2(b.x - a.x, b.y - a.y);
        w.position.x = x; w.position.z = z;
        let d = dir - w.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); w.rotation.y += (this._first ? d : d * 0.18); this._first = false;
        let best = 0, bd = 1e9; q.forEach((p, i) => { const e = (p.x - x) ** 2 + (p.y - z) ** 2; if (e < bd && len[i] >= (this._lastLen || 0) - 4) { bd = e; best = i; } });
        const p = q[best], n = q[Math.min(best + 1, q.length - 1)], sgn = (x - p.x) * (n.x - p.x) + (z - p.y) * (n.y - p.y) > 0 ? 1 : -1;
        uni.uDone.value = this._lastLen = len[best] + sgn * Math.sqrt(bd);
        if (this.follow) {
            const c = this.controls, f = this._snap ? 1 : 0.07, T = this.v.set(x, 1, z); c.target.lerp(T, f);
            const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target)); let da = dir + Math.PI - s.theta; da = Math.atan2(Math.sin(da), Math.cos(da));
            s.theta += da * (this._snap ? 1 : 0.035); s.radius += (this._fit(40, 34, 50, 130) - s.radius) * f; s.phi += (0.82 - s.phi) * f; this.camera.position.setFromSpherical(s).add(c.target); this._snap = false;
        }
        this.invalidate();
    }
    startWalk() { this._first = true; this._lastLen = 0; this.follow = true; this.tween = null; }
    resetWalk() { this._lastLen = 0; }
    setFollow(v) { this.follow = v; this.onFollow?.(v); }
}
