/* =================================================================
   FILE: js/controllers/ban-do/tim-duong/toa-nha-3d.js
   MÔ TẢ: Dựng hình khối từng tòa nhà theo ảnh chụp thực tế.
          Mỗi tầng là một mesh riêng để có thể tô sáng / làm mờ theo tầng.
   ================================================================= */
import * as THREE from 'three';
import { toWorld } from '../../../data/khuon-vien.js';

export const FH = 2.3;          // chiều cao một tầng
const C = {};                   // cache màu
const col = (hex) => (C[hex] ??= new THREE.Color(hex));

/* ---------- Bộ gom hình khối vào một BufferGeometry duy nhất ---------- */
export class Geo {
    constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
    get empty() { return !this.i.length; }
    quad(a, b, c, d, n, color) {
        const k = this.p.length / 3, q = col(color);
        for (const v of [a, b, c, d]) { this.p.push(...v); this.n.push(...n); this.c.push(q.r, q.g, q.b); }
        this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    /* cx, cz: tâm; y: đáy; w, h, d: rộng, cao, sâu */
    box(cx, y, cz, w, h, d, color, bottom = false) {
        const x0 = cx - w / 2, x1 = cx + w / 2, y1 = y + h, z0 = cz - d / 2, z1 = cz + d / 2;
        this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], color);
        this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], color);
        this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], color);
        this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], color);
        this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], color);
        if (bottom) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], color);
    }
    /* Nhập một geometry của three (hình trụ, cầu, chữ...) */
    add(geometry, color, matrix) {
        const g = geometry.index ? geometry.toNonIndexed() : geometry;
        if (matrix) g.applyMatrix4(matrix);
        const k = this.p.length / 3, q = col(color), P = g.attributes.position, N = g.attributes.normal;
        for (let j = 0; j < P.count; j++) {
            this.p.push(P.getX(j), P.getY(j), P.getZ(j));
            this.n.push(N.getX(j), N.getY(j), N.getZ(j));
            this.c.push(q.r, q.g, q.b);
            this.i.push(k + j);
        }
    }
    cyl(cx, y, cz, r, h, color, seg = 12, rTop = r) {
        this.add(new THREE.CylinderGeometry(rTop, r, h, seg), color, new THREE.Matrix4().makeTranslation(cx, y + h / 2, cz));
    }
    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
        g.setIndex(this.i);
        return g;
    }
}

/* ---------- Toạ độ mặt đứng: u chạy dọc mặt, out hướng ra ngoài ---------- */
function side(r, s) {
    const L = (s === 's' || s === 'n') ? r.x1 - r.x0 : r.z1 - r.z0;
    const put = (g, u, out, y, w, h, t, color, bottom) => {
        if (s === 's') g.box(r.x0 + u, y, r.z1 + out, w, h, t, color, bottom);
        else if (s === 'n') g.box(r.x1 - u, y, r.z0 - out, w, h, t, color, bottom);
        else if (s === 'e') g.box(r.x1 + out, y, r.z1 - u, t, h, w, color, bottom);
        else g.box(r.x0 - out, y, r.z0 + u, t, h, w, color, bottom);
    };
    return { L, put };
}

const rectW = ([x, y, w, d]) => {
    const [x0, z0] = toWorld(x, y), [x1, z1] = toWorld(x + w, y + d);
    return { x0, z0, x1, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
};
const sub = (x0, z0, x1, z1) => ({ x0, z0, x1, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });

const GLASS = '#5f7f95', GLASS_D = '#3b4c5a';
const DEPTH = 0.95;             // độ lùi của hành lang

/* ---------- Các kiểu mặt đứng ---------- */
const FACADE = {
    blank() {},
    /* cửa sổ từng ô có khung */
    win(W, G, f, y, h, o) {
        const n = Math.max(1, Math.round(f.L / (o.bay || 2.5))), b = f.L / n, w = b * (o.ww || 0.56), hh = h * 0.54;
        for (let k = 0; k < n; k++) {
            const u = b * (k + 0.5), yy = y + h * 0.26;
            f.put(W, u, 0.03, yy - 0.1, w + 0.22, hh + 0.2, 0.1, o.trim);
            f.put(G, u, 0.07, yy, w, hh, 0.08, GLASS);
            f.put(W, u, 0.12, yy, 0.06, hh, 0.04, o.trim);
        }
        if (o.band) f.put(W, f.L / 2, 0.05, y + h - 0.16, f.L + 0.1, 0.16, 0.14, o.band);
    },
    /* dải kính ngang */
    strip(W, G, f, y, h, o) {
        const m = o.inset ?? 0.5, L = f.L - m * 2;
        f.put(G, f.L / 2, 0.05, y + h * 0.3, L, h * 0.5, 0.1, GLASS);
        const n = Math.max(2, Math.round(L / 1.5));
        for (let k = 0; k <= n; k++) f.put(W, m + (L / n) * k, 0.1, y + h * 0.3, 0.07, h * 0.5, 0.06, o.trim);
        f.put(W, f.L / 2, 0.08, y + h * 0.22, L + 0.2, h * 0.08, 0.16, o.trim);
        if (o.band) f.put(W, f.L / 2, 0.06, y + h - 0.2, f.L + 0.1, 0.2, 0.16, o.band);
    },
    /* hành lang hở: cột + lan can trắng, tường lùi vào trong */
    corr(W, G, f, y, h, o, i) {
        const n = Math.max(2, Math.round(f.L / (o.bay || 3))), b = f.L / n, D = DEPTH;
        f.put(W, f.L / 2, -D / 2, y + h - 0.18, f.L, 0.18, D, o.slab || o.rail, true);
        if (i > 0) {
            f.put(W, f.L / 2, -0.06, y, f.L, h * 0.36, 0.14, o.rail);
            if (o.railTop) f.put(W, f.L / 2, -0.06, y + h * 0.36, f.L, 0.1, 0.2, o.railTop);
        }
        for (let k = 0; k <= n; k++) {
            const u = Math.min(Math.max(b * k, 0.2), f.L - 0.2);
            f.put(W, u, 0.02, y, o.colW || 0.36, h, 0.36, o.colm);
        }
        for (let k = 0; k < n; k++) {
            const u = b * (k + 0.5);
            f.put(W, u - b * 0.22, -D + 0.04, y, b * 0.24, h * 0.72, 0.06, o.door || GLASS_D);
            f.put(G, u + b * 0.2, -D + 0.04, y + h * 0.36, b * 0.34, h * 0.36, 0.06, GLASS);
        }
    },
    /* lam đứng trắng của D3, căng tin */
    louver(W, G, f, y, h, o, i) {
        const D = DEPTH;
        f.put(W, f.L / 2, -D / 2, y + h - 0.2, f.L, 0.2, D, o.rail, true);
        f.put(G, f.L / 2, -D + 0.05, y + h * 0.2, f.L - 0.6, h * 0.5, 0.06, GLASS_D);
        const n = Math.round(f.L / 0.55);
        for (let k = 0; k <= n; k++) f.put(W, (f.L / n) * k, 0, y, 0.12, h, 0.3, o.fin || '#f3f3ef');
        if (i > 0 && !o.noRail) f.put(W, f.L / 2, -0.12, y + 0.05, f.L, h * 0.3, 0.05, o.railDark || '#b7b9ba');
    },
    /* cửa cuốn gara tầng 1 nhà A3 */
    garage(W, G, f, y, h, o) {
        const n = Math.round(f.L / 3.6), b = f.L / n;
        for (let k = 0; k < n; k++) {
            f.put(W, b * (k + 0.5), 0.04, y, b * 0.74, h * 0.72, 0.1, '#d9bb83');
            for (let j = 1; j < 4; j++) f.put(W, b * (k + 0.5), 0.1, y + h * 0.18 * j, b * 0.74, 0.04, 0.03, '#b99a63');
        }
    },
    /* tôn sóng nhà thể chất */
    metal(W, G, f, y, h, o) {
        const n = Math.round(f.L / 0.5);
        for (let k = 0; k <= n; k++) f.put(W, (f.L / n) * k, 0.03, y + h * 0.42, 0.14, h * 0.58, 0.06, '#c9d0d5');
        for (let k = 0; k < 4; k++) f.put(W, (f.L / 4) * (k + 0.5), 0.1, y + h * 0.8, 2, h * 0.11, 0.06, '#8d979e');
        for (let k = 0; k < 4; k++) f.put(G, (f.L / 4) * (k + 0.5), 0.06, y + h * 0.14, 1.8, h * 0.15, 0.06, GLASS);
        f.put(W, f.L / 2, 0.6, y + h * 0.36, f.L, 0.1, 1.2, '#5b636a', true);
    }
};
const RECESS = { corr: 1, louver: 1 };

/* Một khối: rect + số tầng + kiểu từng mặt */
function part(b, r, floors, o) {
    const faces = o.faces || {};
    for (let i = o.from || 0; i < floors; i++) {
        const F = b.floor(i), h = b.fh, y = 0;
        const ground = i === 0 && o.ground ? o.ground : null;
        const kind = (s) => (ground && ground[s]) || faces[s] || 'blank';
        const c = { ...r };
        if (RECESS[kind('s')]) c.z1 -= DEPTH;
        if (RECESS[kind('n')]) c.z0 += DEPTH;
        if (RECESS[kind('e')]) c.x1 -= DEPTH;
        if (RECESS[kind('w')]) c.x0 += DEPTH;
        const wall = i < (o.baseFloors ?? (o.base ? 1 : 0)) ? o.base : o.wall;
        F.W.box((c.x0 + c.x1) / 2, y, (c.z0 + c.z1) / 2, c.x1 - c.x0, h, c.z1 - c.z0, wall);
        for (const s of ['s', 'n', 'e', 'w']) FACADE[kind(s)](F.W, F.G, side(r, s), y, h, o, i);
        if (i === 0 && o.plinth) F.W.box(r.cx, 0, r.cz, r.w + 0.25, 0.35, r.d + 0.25, o.plinth);
    }
    // mái: sàn mái + tường chắn
    const R = b.roofAt(floors), rc = o.roof || '#cfc8ba', pc = o.parapet || o.wall, ph = o.ph ?? 0.55, e = o.eave ?? 0.15;
    R.W.box(r.cx, 0, r.cz, r.w + e * 2, 0.16, r.d + e * 2, rc, true);
    for (let k = 0; k < (o.tank || 0); k++) { // bồn nước, cục nóng điều hoà trên mái
        const x = r.x0 + r.w * (0.2 + 0.2 * k), z = r.z0 + r.d * (k % 2 ? 0.35 : 0.62);
        if (k % 2) R.W.box(x, 0.16, z, 1.1, 0.7, 0.6, '#e9ecee'); else R.W.cyl(x, 0.16, z, 0.55, 1.15, '#d5dbe0', 12);
    }
    if (ph > 0) {
        R.W.box(r.cx, 0.16, r.z1 + e - 0.12, r.w + e * 2, ph, 0.24, pc);
        R.W.box(r.cx, 0.16, r.z0 - e + 0.12, r.w + e * 2, ph, 0.24, pc);
        R.W.box(r.x1 + e - 0.12, 0.16, r.cz, 0.24, ph, r.d + e * 2 - 0.48, pc);
        R.W.box(r.x0 - e + 0.12, 0.16, r.cz, 0.24, ph, r.d + e * 2 - 0.48, pc);
    }
}

/* ---------- Biển chữ ---------- */
export function textPlane(text, height, { color = '#2746a8', weight = 800, bg = null, pad = 0.2, font = 'Montserrat' } = {}) {
    const cv = document.createElement('canvas'), px = 96, x = cv.getContext('2d'), f = `${weight} ${px}px ${font}, "Segoe UI", Arial, sans-serif`;
    x.font = f;
    cv.width = Math.ceil(x.measureText(text).width + px * pad * 2);
    cv.height = Math.ceil(px * (1.05 + pad));
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, cv.width, cv.height); }
    x.font = f; x.fillStyle = color; x.textBaseline = 'middle'; x.textAlign = 'center';
    x.fillText(text, cv.width / 2, cv.height * 0.54);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(height * cv.width / cv.height, height),
        new THREE.MeshBasicMaterial({ map: t, transparent: !bg, alphaTest: bg ? 0 : 0.25, side: bg ? THREE.FrontSide : THREE.DoubleSide, toneMapped: false }));
    m.userData.sign = true;
    return m;
}
const ROT = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };

/* Trợ giúp: cột + mái sảnh trước cửa chính */
function portico(g, r, s, u, w, out, h, { colm, top, n = 4 }) {
    const f = side(r, s);
    f.put(g, u, out / 2, h, w + 0.6, 0.35, out + 0.3, top, true);
    f.put(g, u, out / 2, 0, w + 0.8, 0.22, out + 0.5, '#b9b2a6');
    for (let k = 0; k < n; k++) f.put(g, u - w / 2 + (w / (n - 1)) * k, out - 0.25, 0.2, 0.4, h - 0.2, 0.4, colm);
}

/* ---------- Đặc điểm riêng của từng tòa ---------- */
const DUNG = {
    A1(b, r, n) {
        const o = { wall: '#f0d693', base: '#cfa36c', trim: '#f7e9c4', band: '#e3c078', faces: { s: 'win', n: 'win', e: 'win', w: 'win' }, bay: 2.7, plinth: '#57483d', roof: '#d8cbb0' };
        part(b, r, n, o);
        // khối giữa nhô ra với cổng vòm
        const m = sub(r.cx - 9, r.z1 - 0.5, r.cx + 9, r.z1 + 1.8);
        part(b, m, n, { ...o, faces: { s: 'win', e: 'win', w: 'win' }, bay: 3 });
        const z = m.z1 + 0.14, g = b.floor(0).W;
        const arch = new THREE.Shape();
        arch.moveTo(-2.3, 0); arch.lineTo(2.3, 0); arch.lineTo(2.3, 4); arch.absarc(0, 4, 2.3, 0, Math.PI); arch.lineTo(-2.3, 0);
        const inner = new THREE.Shape();
        inner.moveTo(-1.7, 0); inner.lineTo(1.7, 0); inner.lineTo(1.7, 3.9); inner.absarc(0, 3.9, 1.7, 0, Math.PI); inner.lineTo(-1.7, 0);
        g.add(new THREE.ExtrudeGeometry(arch, { depth: 0.35, bevelEnabled: false, curveSegments: 14 }), '#d9ad74', new THREE.Matrix4().makeTranslation(r.cx, 0, z - 0.1));
        b.floor(0).G.add(new THREE.ExtrudeGeometry(inner, { depth: 0.1, bevelEnabled: false, curveSegments: 14 }), '#34424e', new THREE.Matrix4().makeTranslation(r.cx, 0, z + 0.28));
        for (let k = 0; k < 4; k++) g.box(r.cx, 0.18 * (3 - k) * 0 + 0, z + 0.6 + k * 0.45, 6 - k * 0.1, 0.62 - k * 0.15, 0.5, '#8f6a4a');
        // mái vòm và biển BANKING ACADEMY
        const R = b.roofAt(n);
        R.W.add(new THREE.SphereGeometry(5.6, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#b5a88f', new THREE.Matrix4().makeScale(1, 0.46, 0.72).setPosition(r.cx, 1.2, r.cz - 0.2));
        R.W.box(r.cx, 0.1, r.cz, 12.5, 1.2, 7, '#ecd49a');
        b.sign('BANKING ACADEMY', 1.7, 's', r.cx, n * FH + 1.95, m.z1 - 0.2);
        // cột cờ
        R.W.cyl(r.cx + 8, 0, m.z1 - 0.6, 0.07, 6, '#e8e8e8', 6);
        R.W.box(r.cx + 8.95, 4.7, m.z1 - 0.6, 1.8, 1.2, 0.04, '#d6261d', true);
    },
    A2(b, r, n) {
        const o = { wall: '#f1deae', base: '#cfa36c', trim: '#f5f1e4', band: '#e2cf9d', roof: '#d8cbb0' };
        const t = 6.2;
        part(b, sub(r.x0 + t, r.z0, r.x1 - t, r.z1 - 0.8), n, { ...o, faces: { s: 'strip', n: 'win' }, inset: 0.2 });
        for (const [x0, x1] of [[r.x0, r.x0 + t], [r.x1 - t, r.x1]]) {
            const p = sub(x0, r.z0, x1, r.z1);
            part(b, p, n, { ...o, faces: { n: 'win', e: x1 === r.x1 ? 'win' : 'blank', w: x0 === r.x0 ? 'win' : 'blank' }, ph: 1.5 });
        }
        // lô-gia cột tròn tầng trên cùng
        const top = b.floor(n - 1).W;
        for (let u = r.x0 + t + 1; u < r.x1 - t; u += 2.2) top.cyl(u, 0, r.z1 - 0.55, 0.2, FH, '#9aa0a3', 8);
        b.floor(n - 1).W.box(r.cx, 0, r.z1 - 0.25, r.w - t * 2, 0.7, 0.08, '#c7c9c6');
        b.sign('HỌC VIỆN NGÂN HÀNG', 1.9, 's', r.cx, n * FH + 1.9, r.z1 - 0.5);
        b.sign('A2', 1.7, 's', r.x0 + t / 2, n * FH - 1.6, r.z1 + 0.1, '#7f8ea8');
        // mái sảnh kính phía tây
        const f = side(r, 'w');
        f.put(b.floor(0).W, r.d * 0.5, 1.6, 2.3, 4.6, 0.12, 3.2, '#b7d0d6', true);
        for (const u of [r.d * 0.5 - 2, r.d * 0.5 + 2]) f.put(b.floor(0).W, u, 3, 0, 0.16, 2.3, 0.16, '#d8d2c0');
    },
    A3(b, r, n) {
        part(b, r, n, { wall: '#f2efe6', trim: '#ffffff', faces: { w: 'corr', e: 'win' }, ground: { w: 'garage' }, bay: 3.6, rail: '#4b5560', colm: '#f2efe6', door: '#2c3238', ph: 0.2, eave: 0.5, roof: '#8d949a', band: '#e2ddcf' });
        const f = side(r, 'w');
        for (let k = 0; k < 3; k++) f.put(b.roofAt(n).W, r.d / 2, 0.5, 0.3 + k * 0.28, r.d, 0.1, 0.12, '#5d666e');
        b.sign('A3', 1, 'w', r.x0 - 0.35, FH + 1.95, r.cz - 5);
    },
    B1(b, r, n) {
        const o = { wall: '#c2a27c', trim: '#f4f1ea', band: '#d9b78a', faces: { e: 'win', w: 'win', n: 'win', s: 'win' }, bay: 2.8, plinth: '#5b4a3c', roof: '#b9b4aa' };
        part(b, r, n, o);
        const m = sub(r.x1 - 0.4, r.cz - 8, r.x1 + 0.7, r.cz + 8);
        part(b, m, n, { ...o, wall: '#e4e7e8', band: '#f6f7f7', faces: { e: 'strip' }, inset: 0.3, base: '#c2a27c' });
        side(m, 'e').put(b.floor(0).W, 8, 0.9, FH - 0.3, 9, 0.3, 1.8, '#5a636b', true);
        b.sign('B1', 1.2, 'e', m.x1 + 0.3, FH * 2 + 0.05, r.cz, '#2746a8', '#f6f8f9');
        // mái che kính xanh trên sân thượng
        const R = b.roofAt(n);
        R.W.box(r.cx + 2, 2.1, r.cz, r.w - 3, 0.1, r.d - 5, '#86b4c4', true);
        for (let x = r.x0 + 5; x < r.x1; x += 2.2) R.W.box(x, 2.2, r.cz, 0.08, 0.06, r.d - 5, '#e4eef2');
        for (const x of [r.x0 + 4, r.x1 - 0.6]) for (let z = r.z0 + 3; z < r.z1 - 2; z += 4.4) R.W.box(x, 0.1, z, 0.14, 2.05, 0.14, '#dfe5e8');
    },
    B2(b, r, n) {
        part(b, r, n, { wall: '#efe9da', trim: '#ffffff', faces: { n: 'corr', s: 'win' }, bay: 3.2, rail: '#fbfaf6', colm: '#a7adb3', railTop: '#a7adb3', band: '#dcd6c8', plinth: '#8a5d45', roof: '#c3c6c8', tank: 4 });
        side(r, 'n').put(b.floor(0).W, r.w / 2, 0.7, FH - 0.25, r.w, 0.16, 1.5, '#4d565e', true);
        b.sign('B2', 1.2, 'n', r.cx, FH * 2 + 0.2, r.z0 - 0.2);
    },
    B3(b, r, n) {
        const o = { wall: '#eef0ef', trim: '#ffffff', faces: { e: 'win', n: 'win', w: 'win' }, bay: 2.3, band: '#9aa2a9', roof: '#c3c6c8' };
        part(b, r, n, o);
        const m = sub(r.x1 - 1, r.cz - 2.4, r.x1 + 0.9, r.cz + 2.4);
        part(b, m, n, { ...o, wall: '#b9bfc5', faces: { e: 'strip' }, inset: 0.6, ph: 1.2 });
        portico(b.floor(0).W, m, 'e', 2.4, 4.4, 2.2, FH, { colm: '#8f979e', top: '#f7f7f5', n: 2 });
        b.sign('THƯ VIỆN', 0.62, 'e', m.x1 + 2.45, FH + 0.2, r.cz);
        b.sign('B3', 1.2, 'e', m.x1 + 0.3, FH * 2 + 0.05, r.cz, '#2746a8', '#f6f8f9');
    },
    C1(b, r, n) {
        part(b, r, n, { wall: '#b87d5c', trim: '#f5efe4', faces: { w: 'corr', e: 'win', s: 'win' }, bay: 2.7, rail: '#f4ede0', colm: '#a9694a', door: '#4a3a30', band: '#f4ede0', roof: '#cfc4b2', parapet: '#a9694a' });
        // trụ trắng giữa mặt tiền
        const f = side(r, 'w');
        for (let i = 0; i < n; i++) f.put(b.floor(i).W, r.d / 2, 0.15, 0, 5.4, FH, 0.3, '#a9694a');
        for (let i = 1; i < n; i++) for (let k = 0; k < 4; k++) {
            f.put(b.floor(i).W, r.d / 2 - 2.1 + k * 1.4, 0.4, 0, 0.42, FH, 0.3, '#fbf6ea');
            if (k < 3) f.put(b.floor(i).G, r.d / 2 - 1.4 + k * 1.4, 0.32, 0.5, 0.8, 1.3, 0.08, GLASS_D);
        }
        portico(b.floor(0).W, r, 'w', r.d / 2, 5, 1.7, FH - 0.2, { colm: '#fbf6ea', top: '#c4946f' });
        b.sign('C1', 1.1, 'w', r.x0 - 0.3, FH * 2 + 0.4, r.cz - 5, '#2746a8', '#fbf6ea');
    },
    C2(b, r, n) { kytuc(b, r, n, 'C2', ['w', 'e']); },
    C3(b, r, n) { kytuc(b, r, n, 'C3', ['e', 'w']); },
    C4(b, r, n) { kytuc(b, r, n, 'C4', ['e'], '#f4f4f1'); },
    /* Hội trường D1 hình chữ T: dãy ngang phía bắc, khối hội trường nhô về phía nam, hai bên là sân mở */
    D1(b, r, n) {
        const DO = '#74362e', KEM = '#f0dfca';
        const o = { wall: KEM, trim: '#fffaf0', band: '#e2cbb0', plinth: DO, roof: '#d9cdbd', rail: '#fff8ec', colm: '#f4e6d3', door: '#5b3a30', bay: 3, eave: 0.35, ph: 0.4 };
        const t = 5.2, m0 = r.cx - 13.6, m1 = r.cx + 13.6, thap = 6.05;
        const bac = sub(r.x0, r.z0, r.x1, r.z0 + t), ht = sub(m0, r.z0 + t, m1, r.z1), g = b.floor(0).W, R = b.roofAt(n).W;
        part(b, bac, n, { ...o, faces: { n: 'win', s: 'corr', e: 'win', w: 'win' } });
        part(b, ht, n, { ...o, faces: { s: 'corr', e: 'corr', w: 'corr' } });
        // mái khán phòng cao hơn xung quanh
        R.box(ht.cx, 0.1, ht.cz - 0.8, 15, 1.5, 9, '#e6d3bb'); R.box(ht.cx, 1.6, ht.cz - 0.8, 15.6, 0.2, 9.6, '#b9a692');
        // hai tháp góc mặt nam, trên cùng có tầng áp mái nhỏ
        for (const k of [-1, 1]) {
            const p = k < 0 ? sub(m0 - 0.35, r.z1 - 5, m0 + thap, r.z1 + 0.4) : sub(m1 - thap, r.z1 - 5, m1 + 0.35, r.z1 + 0.4), x = p.cx + k * 0.4, z = p.cz + 0.2;
            part(b, p, n, { ...o, faces: { s: 'win', [k < 0 ? 'w' : 'e']: 'win' }, bay: 6, ww: 0.24 });
            R.box(x, 0.16, z, 4.6, 1.5, 4, KEM); R.box(x, 1.66, z, 5, 0.2, 4.4, '#d9cdbd');
            R.box(x, 0.5, z + 2, 1.1, 0.95, 0.1, '#fffaf0'); R.box(x, 0.6, z + 2.05, 0.8, 0.72, 0.1, GLASS_D);
        }
        // cửa gỗ đỏ: hai cửa hông mở ra hai sân, cửa chính ở mặt nam
        const cua = (s, u, w) => {
            const f = side(ht, s);
            f.put(g, u, -DEPTH + 0.05, 0.35, 2.5, FH - 0.55, 0.1, KEM); f.put(g, u, -DEPTH + 0.13, 0.35, w, 1.6, 0.08, '#7d2a26');
        };
        const uCua = 4.44; // ngang với đường đi vào từ hai phía
        cua('w', uCua, 1.5); cua('e', ht.d - uCua, 1.5); cua('s', ht.w / 2, 2.2);
        for (const [s, u] of [['w', uCua], ['e', ht.d - uCua]]) {
            const f = side(ht, s), B = ht.d / 5;
            f.put(g, u, 0.45, 0, 2.7, 0.3, 0.9, DO); f.put(g, u, 1.05, 0, 3, 0.15, 0.4, DO);
            for (let k = 0; k < 5; k++) { const v = B * (k + 0.5); if (Math.abs(v - u) > 1) f.put(g, v, -0.06, 0.35, B, 0.7, 0.14, '#fff8ec'); } // lan can tầng 1
        }
        const f = side(ht, 's');
        for (let k = 0; k < 4; k++) f.put(g, ht.w / 2, 0.55 + k * 0.32, 0, ht.w - thap * 2, 0.36 - k * 0.09, 0.32, k % 2 ? '#8a463c' : DO);
        b.sign('D1', 1.1, 's', m0 + thap - 1.1, FH + 0.75, r.z1 + 0.6);
        b.sign('HỘI TRƯỜNG D1', 1, 's', r.cx, n * FH + 1.05, r.z1 + 0.42);
        b.sign('D1', 1.4, 'w', r.x0 - 0.2, FH + 0.9, bac.cz);
        b.sign('D1', 1.4, 'e', r.x1 + 0.2, FH + 0.9, bac.cz);
    },
    D2(b, r, n) {
        const o = { wall: '#e8ecef', base: '#565c63', baseFloors: 2, trim: '#f6f8f9', band: '#c4ced6', faces: { e: 'strip', w: 'strip', n: 'win', s: 'strip' }, bay: 2.2, roof: '#b7bfc6', inset: 1.4 };
        part(b, r, n, o);
        // khối thang và mảng xanh xám trên mặt đông
        const p = sub(r.x1 - 1, r.z0 + 4.2, r.x1 + 0.55, r.z0 + 8);
        part(b, p, n, { ...o, wall: '#a9b9c8', base: '#4a5057', faces: { e: 'win' }, bay: 3.6, ww: 0.3, ph: 1.4 });
        const f = side(r, 'e');
        f.put(b.floor(0).W, r.d / 2, 0.8, FH - 0.2, r.d, 0.3, 1.7, '#3f454b', true);
        f.put(b.floor(1).W, r.d / 2 - 2, 0.12, 0.05, 6.5, 0.6, 0.1, '#1f8f95');
        const R = b.roofAt(n);
        R.W.box(r.cx, 0.1, r.cz, 6, 2, 5, '#cfd6db'); R.W.box(r.cx - 5, 0.1, r.cz - 2, 1.6, 1.2, 1.6, '#9ca6ad');
        b.sign('D2', 1.7, 'e', r.x1 + 0.3, FH * 2 + 1.15, r.cz + 3.6, '#2746a8', '#f6f8f9');
        b.sign('D2', 1.9, 's', r.x0 + 2.2, FH * (n - 1) + 1.1, r.z1 + 0.3, '#2746a8', '#f6f8f9');
    },
    D3(b, r, n) {
        const o = { wall: '#e3e6e6', base: '#4f4640', trim: '#f5f6f6', band: '#cfd3d4', rail: '#eef0ef', bay: 2.4, roof: '#b9bfc2', tank: 3 };
        part(b, sub(r.x0 + 0.8, r.z0, r.x1, r.z1 - 5), n, { ...o, faces: { w: 'louver', e: 'win', n: 'win' } });
        part(b, sub(r.x0, r.z1 - 5, r.x1, r.z1), n, { ...o, wall: '#d3d7d8', faces: { s: 'win', e: 'win', w: 'strip' }, inset: 1.2, ph: 0.9 });
        const f = side(sub(r.x0 + 0.8, r.z0, r.x1, r.z1 - 5), 'w');
        f.put(b.floor(0).W, 5, 1.2, FH + 0.1, 5.5, 0.6, 2.4, '#6b625a', true);
        b.sign('INTERNATIONAL SCHOOL', 0.5, 'w', r.x0 - 1.65, FH + 0.42, r.z0 + 5);
        b.sign('D3', 1.7, 'w', r.x0 - 0.3, FH * 2 + 0.1, r.z1 - 2.5, '#2746a8', '#f6f8f9');
    },
    D4(b, r, n) {
        day(b, r, n, 'D4', 'e');
        // cầu thang lớn dẫn thẳng lên tầng 2
        const g = b.floor(0).W, f = side(r, 'e');
        for (let k = 0; k < 9; k++) f.put(g, r.d / 2, 0.3 + k * 0.4, 0, 3, FH - k * 0.25, 0.42, '#c9c4ba');
        for (const u of [-1.65, 1.65]) for (let k = 0; k < 9; k++) f.put(g, r.d / 2 + u, 0.3 + k * 0.4, 0, 0.16, FH - k * 0.25 + 0.8, 0.42, '#f3f1ea');
    },
    D5(b, r, n) {
        day(b, r, n, 'D5', 'w');
        // thang thoát hiểm thép ở đầu dãy
        const f = side(r, 'w'), u0 = r.d - 3.4;
        for (let i = 0; i < n - 1; i++) {
            const g = b.floor(i).W, dir = i % 2 ? -1 : 1;
            for (let k = 0; k < 8; k++) f.put(g, u0 + dir * (-1.6 + k * 0.45), 1.1, k * FH / 8, 0.46, 0.1, 1.2, '#6f7780', true);
            f.put(g, u0 + dir * 2, 1.1, FH - 0.1, 1, 0.12, 1.5, '#6f7780', true);
            f.put(g, u0, 1.75, 0.9, 4.4, 0.08, 0.06, '#545c64');
        }
        for (const u of [-2.4, 2.4]) f.put(b.floor(0).W, u0 + u, 1.75, 0, 0.14, FH * (n - 1) + 0.8, 0.14, '#545c64');
    },
    D6(b, r, n) {
        const o = { wall: '#f0e3cf', trim: '#ffffff', rail: '#e3aa9d', railTop: '#d8c08a', colm: '#dd9f92', door: '#2f5b49', faces: { s: 'corr', n: 'win' }, bay: 3, band: '#e3aa9d', roof: '#c4c8ca', parapet: '#e3aa9d' };
        part(b, r, n, o);
        // khung cổng giật cấp màu hồng ở giữa
        const cx = r.cx + 4;
        [[17, n], [11, n - 1]].forEach(([w, fl], k) => {
            const out = 0.7 + k * 0.9, f = side(r, 's'), u = cx - r.x0;
            for (let i = 0; i < fl; i++) for (const s of [-1, 1]) f.put(b.floor(i).W, u + s * w / 2, out / 2, 0, 1, FH, out, '#dd9f92');
            f.put(b.floor(fl - 1).W, u, out / 2, FH - 0.95, w + 1, 0.95, out, '#e6b0a4', true);
            for (let i = 1; i < fl; i++) f.put(b.floor(i).W, u, out - 0.1, 0, w - 1, 0.75, 0.16, '#e6b0a4');
        });
        b.sign('D6', 1.2, 's', cx, FH * (n - 1) - 0.5, r.z1 + 1.75);
        // ban công tròn hai góc sân
        for (const x of [r.x0 + 9.5, r.x1 - 1.6]) for (let i = 0; i < n; i++) {
            const g = b.floor(i).W;
            g.cyl(x, FH - 0.2, r.z1 - 0.6, 2.6, 0.2, '#f4efe6', 24);
            if (i > 0) g.add(new THREE.CylinderGeometry(2.6, 2.6, 0.8, 24, 1, true), '#e3aa9d', new THREE.Matrix4().makeTranslation(x, 0.4, r.z1 - 0.6));
            g.cyl(x, 0, r.z1 + 1.2, 0.22, FH, '#dd9f92', 8);
        }
        // nhà sách ở tầng 1 đầu phía tây
        const f = side(r, 's');
        f.put(b.floor(0).W, 3.8, 0.25, 0, 6.8, FH, 0.5, '#e98a5d'); f.put(b.floor(0).G, 3.8, 0.52, 0.15, 5.6, FH * 0.6, 0.08, '#ffd58a');
        f.put(b.floor(0).W, 3.8, 0.6, FH * 0.7, 6.6, 0.9, 0.2, '#1c2a52');
        b.sign('NHÀ SÁCH', 0.72, 's', r.x0 + 3.8, FH * 0.7 + 0.46, r.z1 + 0.75, '#ffd76a');
        const R = b.roofAt(n);
        R.W.box(r.cx, 1.5, r.cz - 1, r.w - 2, 0.12, r.d - 3, '#aeb7bd', true);
        for (let x = r.x0 + 2; x < r.x1; x += 5) for (const z of [r.z0 + 1.6, r.z1 - 3.2]) R.W.box(x, 0.1, z, 0.14, 1.45, 0.14, '#8c959c');
    },
    E2(b, r, n) {
        part(b, r, n, { wall: '#eceeed', trim: '#ffffff', faces: { s: 'louver', n: 'win', w: 'win' }, ground: { s: 'louver' }, noRail: true, rail: '#f6f6f3', fin: '#d4dade', bay: 2.6, band: '#c9cfd3', roof: '#b4bbc0' });
        const f = side(r, 's'), R = b.roofAt(n);
        R.W.box(r.cx, 1.5, r.cz, r.w - 1, 0.14, r.d + 0.6, '#3d454c', true);
        for (let x = r.x0 + 1; x < r.x1; x += 4.4) for (const z of [r.z0 + 0.4, r.z1 - 0.4]) R.W.box(x, 0.1, z, 0.12, 1.45, 0.12, '#59626a');
        f.put(b.floor(0).W, 18, 0.5, FH - 0.55, 8, 0.6, 1, '#7d1f26', true);
        b.sign('HIGHLANDS', 0.46, 's', r.x0 + 18, FH - 0.25, r.z1 + 1.05, '#ffffff');
        b.sign('E2', 1.1, 's', r.x0 + 6, FH * 2 + 0.2, r.z1 + 0.35);
        // đường dốc xoắn nối sang D6
        const x = r.x1 + 2, z = r.z1 - 1;
        for (let i = 0; i < n; i++) {
            const g = b.floor(i).W;
            g.cyl(x, 0, z, 0.9, FH, '#d8b26a', 14);
            g.add(new THREE.CylinderGeometry(2.05, 2.05, 0.75, 24, 1, true), '#f7f7f4', new THREE.Matrix4().makeRotationZ(0.12).setPosition(x, FH - 0.2, z));
            g.add(new THREE.CylinderGeometry(2.05, 2.05, 0.14, 24), '#dfe3e5', new THREE.Matrix4().makeRotationZ(0.12).setPosition(x, FH - 0.5, z));
        }
    },
    /* Văn phòng đoàn: nhà 2 tầng cuối sân C1 - C2, mặt chính quay ra sân (bắc), cùng màu với C2 */
    E3(b, r, n) {
        const o = { wall: '#eceae3', trim: '#ffffff', band: '#cfd3d5', colm: '#98a0a8', rail: '#98a0a8', slab: '#fbfbf8', door: '#3c454d', roof: '#c3c8cb', parapet: '#98a0a8' };
        const g = r.x0 + 3.2; // góc tây có ban công lan can xám
        part(b, sub(g, r.z0, r.x1, r.z1), n, { ...o, faces: { n: 'win', e: 'win', s: 'win' }, bay: 2.6, tank: 2 });
        part(b, sub(r.x0, r.z0, g, r.z1), n, { ...o, faces: { n: 'corr', w: 'win' }, bay: 3.2 });
        const f = side(r, 'n'), u = r.x1 - (g + r.x1) / 2;
        f.put(b.floor(0).W, u, 0.12, 0, 1.7, FH * 0.8, 0.2, '#fbfbf8'); f.put(b.floor(0).W, u, 0.24, 0, 1.3, FH * 0.72, 0.06, '#3c454d');
        f.put(b.floor(0).W, u, 0.6, FH - 0.32, 3, 0.16, 1.2, '#98a0a8', true);
        b.sign('E3', 1.5, 'n', (g + r.x1) / 2, FH + 1.22, r.z0 - 0.24, '#2746a8', '#f7f7f4');
    },
    GYM(b, r) {
        part(b, r, 1, { wall: '#b4bdc4', trim: '#fff', faces: { e: 'metal', s: 'metal', n: 'metal' }, ph: 0, eave: 0.3, roof: '#98a3ab' });
        const R = b.roofAt(1), g = new THREE.Shape();
        g.moveTo(-r.d / 2 - 0.4, 0); g.lineTo(r.d / 2 + 0.4, 0); g.lineTo(0, 1.5); g.closePath();
        R.W.add(new THREE.ExtrudeGeometry(g, { depth: r.w + 0.6, bevelEnabled: false }), '#a7b2ba', new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(r.x0 - 0.3, 0.1, r.cz));
    },
    BV(b, r, n) {
        part(b, r, n, { wall: '#c6a274', trim: '#ffffff', faces: { n: 'win', e: 'win' }, bay: 3, ph: 0.8, parapet: '#b78f5f', roof: '#c9bfae', eave: 0.4, plinth: '#5b4a3c' });
    }
};

/* Ký túc xá C2, C3, C4: cột xám, lan can trắng, sảnh 4 cột */
function kytuc(b, r, n, ten, mat, wall = '#eceae3') {
    const faces = { n: 'win', s: 'win', e: 'win', w: 'win' };
    mat.forEach((s) => { faces[s] = 'corr'; });
    part(b, r, n, { wall, trim: '#ffffff', faces, bay: 2.9, rail: '#fbfbf8', colm: '#98a0a8', door: '#3c454d', band: '#cfd3d5', roof: '#c3c8cb', parapet: '#98a0a8', tank: 4 });
    mat.forEach((s) => {
        const f = side(r, s);
        for (let i = 0; i < n; i++) {
            f.put(b.floor(i).W, f.L / 2, 0.1, 0, 5, FH, 0.5, '#f7f7f4');
            for (let k = 0; k < 3; k++) f.put(b.floor(i).G, f.L / 2 - 1.5 + k * 1.5, 0.36, 0.5, 0.9, 1.25, 0.08, GLASS_D);
        }
        portico(b.floor(0).W, r, s, f.L / 2, 5.6, 2, FH - 0.1, { colm: '#8f979f', top: '#f1f1ee' });
        const p = { s: [r.cx, r.z1 + 0.5], n: [r.cx, r.z0 - 0.5], e: [r.x1 + 0.5, r.cz], w: [r.x0 - 0.5, r.cz] }[s];
        if (s === 'e' || s === 'w') b.sign(ten, 1.1, s, p[0] + (s === 'e' ? 0.08 : -0.08), FH * 2 + 0.05, p[1], '#2746a8', '#f7f7f4');
    });
}

/* Dãy giảng đường D4, D5: cột xám, tường kem, mái ngói thấp tầng 1 */
function day(b, r, n, ten, s) {
    part(b, r, n, { wall: '#f3e6bd', trim: '#ffffff', faces: { e: 'corr', w: 'corr' }, bay: 3.1, rail: '#f7f6f1', colm: '#9aa1a8', door: '#2b3138', roof: '#c3c8cb', parapet: '#eceae4', tank: 3, band: '#e2ddcf' });
    const f = side(r, s);
    f.put(b.floor(0).W, f.L / 2, 0.55, FH - 0.2, f.L, 0.16, 1.3, '#4d565e', true);
    b.sign(ten, 1.1, s, s === 'e' ? r.x1 + 0.2 : r.x0 - 0.2, FH * 2 + 0.25, r.cz + (s === 'e' ? -4.6 : 2));
}

/* ---------- Ráp thành Group ---------- */
export function dungToaNha(cfg, mats) {
    const r = rectW(cfg.rect), group = new THREE.Group(), floors = [], roofs = {}, signs = [];
    const fh = FH * (cfg.caoBang || 1);
    const mk = () => ({ W: new Geo(), G: new Geo() });
    const b = {
        fh,
        floor: (i) => (floors[i] ??= mk()),
        roofAt: (n) => (roofs[n] ??= mk()),
        sign: (text, h, s, x, y, z, color, bg) => signs.push({ text, h, s, x, y, z, color, bg })
    };
    DUNG[cfg.id](b, r, cfg.tang);
    const out = [];
    const emit = (geo, y, idx, roof) => {
        const g = new THREE.Group();
        g.position.y = y;
        for (const k of ['W', 'G']) {
            if (geo[k].empty) continue;
            const m = new THREE.Mesh(geo[k].build(), k === 'W' ? mats.wall : mats.glass);
            m.castShadow = k === 'W'; m.receiveShadow = true;
            m.userData = { toa: cfg.id, tang: idx, kinh: k === 'G' };
            g.add(m);
        }
        group.add(g);
        out.push({ group: g, tang: idx, roof });
    };
    floors.forEach((f, i) => emit(f, i * fh, i, false));
    Object.entries(roofs).forEach(([n, f]) => emit(f, n * fh, +n - 1, true));
    signs.forEach((s) => {
        const m = textPlane(s.text, s.h, { color: s.color, bg: s.bg, pad: s.bg ? 0.34 : 0.2 });
        m.position.set(s.x, s.y, s.z); m.rotation.y = ROT[s.s];
        m.userData.tang = Math.min(cfg.tang, Math.floor(s.y / fh));
        group.add(m);
    });
    group.userData = { toa: cfg.id };
    return { cfg, group, parts: out, rect: r, height: cfg.tang * fh, fh };
}
