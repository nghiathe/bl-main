/* =================================================================
   FILE: js/controllers/ban-do/tim-duong/canh-quan-3d.js
   MÔ TẢ: Mặt đất, đường, sân, cây xanh, cổng, bãi xe và nhà dân xung quanh.
   ================================================================= */
import * as THREE from 'three';
import { toWorld, KHU_VUC, TOA_NHA } from '../../../data/khuon-vien.js';
import { Geo, textPlane } from './toa-nha-3d.js';

/* Số ngẫu nhiên cố định để cây cối luôn đứng yên một chỗ giữa các lần tải */
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const W = (px, py) => toWorld(px, py);
const pad = (g, [x, y, w, d], h, color, y0 = 0) => {
    const [cx, cz] = W(x + w / 2, y + d / 2);
    g.box(cx, y0, cz, w / 10, h, d / 10, color);
};

export function dungCanhQuan(mats) {
    seed = 7;
    const root = new THREE.Group(), g = new Geo(), glass = new Geo(), signs = [];
    const sign = (t, h, x, y, z, ry, opt) => { const m = textPlane(t, h, opt); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); signs.push(m); };

    /* ----- Nền ----- */
    const [gx, gz] = W(560, 880);
    g.box(gx, -1.6, gz, 116, 1.2, 180, '#b9ae9c');
    g.box(gx, -0.4, gz, 115, 0.4, 179, '#d9d2c4');
    const ROAD = '#b4b9bd', PAVE = '#d7cfc6', GRASS = '#8fb36a';
    pad(g, [0, 1, 1120, 1040], 0.05, ROAD);
    pad(g, [400, 1041, 360, 720], 0.05, ROAD);
    pad(g, [760, 1081, 360, 60], 0.05, ROAD);
    pad(g, [190, 1181, 50, 220], 0.05, ROAD); pad(g, [0, 1181, 190, 50], 0.05, ROAD); pad(g, [190, 1361, 210, 40], 0.06, ROAD);
    /* bãi xe lát gạch */
    const BAI = [[160, 161, 160, 160], [240, 361, 80, 200], [40, 481, 200, 40], [40, 361, 40, 120], [0, 561, 190, 40], [120, 601, 80, 200],
        [800, 261, 320, 60], [960, 221, 160, 40], [840, 521, 160, 40], [840, 761, 80, 60], [800, 761, 40, 120]];
    BAI.forEach((r) => pad(g, r, 0.09, PAVE));
    /* hai sân bên hông hội trường D1, chừa lối đi vào cửa */
    [[374, 417, 70, 22], [374, 476, 70, 82], [726, 417, 70, 22], [726, 476, 70, 82]].forEach((r) => pad(g, r, 0.09, PAVE));
    const SAN_D1 = [[392, 500, 1.35], [428, 528, 1.15], [396, 545, 1], [404, 428, 0.9], [778, 500, 1.35], [742, 528, 1.15], [774, 545, 1], [766, 428, 0.9]];
    SAN_D1.forEach(([x, y]) => { pad(g, [x - 9, y - 9, 18, 18], 0.3, '#a5543f'); pad(g, [x - 7, y - 7, 14, 14], 0.36, GRASS); });
    /* vạch tim đường trục cổng ngoài - cổng trong */
    for (let y = 1120; y < 1680; y += 36) { pad(g, [455, y, 3, 18], 0.075, '#f3f1ea'); pad(g, [702, y, 3, 18], 0.075, '#f3f1ea'); }

    /* ----- Thảm cỏ, bồn cây ----- */
    const bed = (r, h = 0.22) => { pad(g, [r[0] - 4, r[1] - 4, r[2] + 8, r[3] + 8], h - 0.06, '#e7ddc9'); pad(g, r, h, GRASS); };
    bed([520, 1131, 120, 230]); bed([520, 1421, 120, 218]);
    bed([486, 167, 148, 148], 0.16);
    // khuôn viên ngoài: bốn thảm cỏ, lối đi chữ thập, đảo tròn có non bộ
    [[378, 609, 190, 62], [602, 609, 190, 62], [378, 693, 190, 60], [602, 693, 190, 60]].forEach((r) => bed(r));
    const [kx, kz] = W(585, 682);
    g.cyl(kx, 0.05, kz, 4.2, 0.1, '#d8c7b4', 32); g.cyl(kx, 0.1, kz, 2.3, 0.35, '#e7ddc9', 28); g.cyl(kx, 0.1, kz, 2.05, 0.42, '#6f9a53', 28);
    g.add(new THREE.IcosahedronGeometry(1, 0), '#8c8378', new THREE.Matrix4().makeScale(0.8, 1.5, 0.7).setPosition(kx, 1, kz));
    g.add(new THREE.IcosahedronGeometry(0.7, 0), '#9a9186', new THREE.Matrix4().makeTranslation(kx + 0.8, 0.7, kz + 0.3));
    pad(g, [100, 801, 220, 20], 0.35, '#b7775a'); pad(g, [103, 804, 214, 14], 0.42, GRASS);
    pad(g, [762, 3, 36, 316], 0.25, '#e7ddc9'); pad(g, [766, 6, 28, 310], 0.32, GRASS);

    /* ----- Biển I LOVE BAV ----- */
    {
        const [x, z] = W(680, 640), heart = new THREE.Shape();
        heart.moveTo(0, -1.6); heart.bezierCurveTo(-3.1, 0.6, -2.2, 2.5, -0.9, 2.3); heart.bezierCurveTo(-0.3, 2.2, 0, 1.7, 0, 1.4);
        heart.bezierCurveTo(0, 1.7, 0.3, 2.2, 0.9, 2.3); heart.bezierCurveTo(2.2, 2.5, 3.1, 0.6, 0, -1.6);
        const hole = heart.getPoints(20).map((p) => new THREE.Vector2(p.x * 0.82, p.y * 0.82 + 0.06));
        heart.holes.push(new THREE.Path(hole));
        g.add(new THREE.ExtrudeGeometry(heart, { depth: 0.3, bevelEnabled: false, curveSegments: 18 }), '#f08a24', new THREE.Matrix4().makeTranslation(x + 1, 2.5, z - 0.2));
        g.box(x, 0.2, z, 4.6, 0.7, 1.2, '#1f5bb8');
        sign('I LOVE', 0.8, x - 0.9, 2.55, z + 0.25, 0, { color: '#ffffff' }); sign('BAV', 1.35, x + 0.1, 1.6, z + 0.3, 0, { color: '#ffffff' });
    }
    { const [x, z] = W(560, 182); g.box(x, 0.16, z, 4, 0.5, 0.6, '#d8c08a'); sign('Welcome BAV', 0.95, x, 1.15, z + 0.05, 0, { color: '#e8952b' }); }

    /* ----- Sân thể thao ----- */
    const line = (r) => pad(g, r, 0.16, '#ffffff');
    const frame = ([x, y, w, d], t = 2) => { line([x, y, w, t]); line([x, y + d - t, w, t]); line([x, y, t, d]); line([x + w - t, y, t, d]); };
    pad(g, [960, 1, 160, 220], 0.12, '#5aa64b');
    for (let k = 0; k < 5; k++) pad(g, [968, 10 + k * 42, 144, 21], 0.135, '#66b455');
    frame([970, 11, 140, 200]); line([970, 110, 140, 2]);
    for (const y of [11, 211]) { // khung thành
        const [x, z] = W(1040, y);
        for (const s of [-2, 2]) g.box(x + s, 0.1, z, 0.12, 1.5, 0.12, '#ffffff');
        g.box(x, 1.55, z, 4.12, 0.12, 0.12, '#ffffff');
    }
    pad(g, [800, 1, 160, 260], 0.1, '#3f7f74'); pad(g, [806, 6, 148, 250], 0.12, '#3457b8');
    for (const y of [16, 98, 180]) for (const x of [815, 888]) {
        pad(g, [x, y, 57, 70], 0.14, '#4a72dd'); frame([x, y, 57, 70], 1.5); line([x, y + 23, 57, 1.2]); line([x, y + 46, 57, 1.2]);
        const [cx, cz] = W(x + 28.5, y + 35); g.box(cx, 0.14, cz, 6, 0.55, 0.06, '#f4f4f4');
    }
    { // khung mái giàn thép sân pickleball
        const c = '#aeb6bc';
        for (const y of [8, 70, 132, 194, 254]) { const [x0, z] = W(804, y), [x1] = W(956, y); for (const x of [x0, x1]) g.box(x, 0, z, 0.2, 4.4, 0.2, c); g.box((x0 + x1) / 2, 4.4, z, x1 - x0, 0.16, 0.2, c); g.box((x0 + x1) / 2, 4.95, z, x1 - x0, 0.1, 0.12, c); }
        for (const x of [804, 880, 956]) { const [cx, z0] = W(x, 8), [, z1] = W(x, 254); g.box(cx, 4.4, (z0 + z1) / 2, 0.14, 0.14, z1 - z0, c); }
    }
    pad(g, [840, 361, 120, 160], 0.1, '#c99e8f'); frame([848, 371, 100, 140], 1.5); line([848, 440, 100, 1.5]);
    for (const y of [376, 505]) { const [x, z] = W(898, y); g.box(x, 0, z, 0.16, 2.7, 0.16, '#59626a'); g.box(x, 2.3, z + (y < 400 ? 0.25 : -0.25), 1.7, 1.1, 0.08, '#ffffff'); }

    /* ----- Cổng ngoài ----- */
    {
        const [x0, z] = W(410, 1700), [x1] = W(750, 1700), mid = (x0 + x1) / 2, cr = '#f3dfa6';
        const xs = [x0 + 0.4, x0 + 6.2, x1 - 6.2, x1 - 0.4];
        xs.forEach((x) => { g.box(x, 0, z, 1.3, 4.3, 1.5, '#8a3b2c'); g.box(x, 4.3, z, 1.5, 0.3, 1.7, cr); g.box(x, 0.8, z + 0.78, 0.85, 2.9, 0.06, '#cf2a20'); });
        g.box(mid, 5.4, z, x1 - x0 + 2, 1.2, 1.9, cr); g.box(mid, 6.6, z, x1 - x0 + 2.8, 0.3, 2.6, '#d9b25f');
        for (const [a, b] of [[xs[0], xs[1]], [xs[2], xs[3]]]) { // vòm hai bên
            const s = new THREE.Shape(), w = (b - a) / 2; s.moveTo(-w, 0); s.lineTo(-w, 1.6); s.lineTo(w, 1.6); s.lineTo(w, 0); s.lineTo(w - 0.5, 0); s.absarc(0, 0, w - 0.6, 0, Math.PI); s.lineTo(-w, 0);
            g.add(new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false, curveSegments: 12 }), cr, new THREE.Matrix4().makeTranslation((a + b) / 2, 4, z - 0.7));
        }
        g.box(mid, 6.9, z, 19, 2.1, 0.9, '#efece4'); g.box(mid, 7.15, z + 0.47, 18, 1.6, 0.06, '#1b2233'); g.box(mid, 7.15, z - 0.47, 18, 1.6, 0.06, '#1b2233');
        sign('HỌC VIỆN NGÂN HÀNG', 1.15, mid, 7.95, z + 0.54, 0, { color: '#f5d76e' }); sign('HỌC VIỆN NGÂN HÀNG', 1.15, mid, 7.95, z - 0.54, Math.PI, { color: '#f5d76e' });
        for (let k = 0; k < 7; k++) { const x = mid - 7.5 + k * 2.5; g.box(x, 9, z, 0.07, 2.2, 0.07, '#dddddd'); g.box(x + 0.5, 10.3, z, 0.95, 0.65, 0.03, k === 3 ? '#d6261d' : (k % 2 ? '#d6261d' : '#23398f'), true); }
    }
    /* ----- Cổng trong ----- */
    {
        const [, z] = W(0, 1056);
        for (const px of [520, 632]) { const [x] = W(px, 0); g.box(x, 0, z, 1.7, 0.5, 1.7, '#8e877c'); g.box(x, 0.5, z, 1.4, 3.1, 1.4, '#f6f4ee'); g.box(x, 3.6, z, 1.8, 0.25, 1.8, '#d9d2c4'); g.box(x, 0.8, z + 0.72, 1, 2.5, 0.05, '#cf2a20'); }
        for (const [a, b] of [[404, 508], [644, 756]]) { const [xa] = W(a, 0), [xb] = W(b, 0); g.box((xa + xb) / 2, 0, z, xb - xa, 0.55, 0.4, '#cdbb99'); for (let x = xa; x <= xb; x += 0.6) g.box(x, 0.55, z, 0.08, 1.2, 0.08, '#f2f2ef'); g.box((xa + xb) / 2, 1.7, z, xb - xa, 0.1, 0.14, '#f2f2ef'); }
        const [bx] = W(530, 0); g.box(bx + 4.6, 1, z + 0.9, 8.6, 0.16, 0.16, '#f0c630');
    }
    /* ----- Cổng sau ----- */
    {
        const [x] = W(1112, 0);
        for (const py of [566, 597]) { const [, z] = W(0, py); g.box(x, 0, z, 0.9, 2.9, 0.9, '#e6cf98'); g.box(x, 2.9, z, 1.2, 0.2, 1.2, '#c9ae72'); g.box(x - 1.3, 0.1, z + (py < 580 ? 0.5 : -0.5), 2.2, 2.3, 0.12, '#2f3a3d'); }
    }
    /* ----- Trạm gửi xe: mái nhựa xanh, trụ thép, bốt ----- */
    for (const k of KHU_VUC.filter((v) => v.loai === 'xe')) {
        const [x, y, w, d] = k.rect, [cx, cz] = W(x + w / 2, y + d / 2), ww = w / 10, dd = d / 10;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(cx + sx * (ww / 2 - 0.2), 0, cz + sz * (dd / 2 - 0.2), 0.14, 2.5, 0.14, '#7d868e');
        g.box(cx, 2.5, cz, ww + 0.8, 0.12, dd + 0.8, '#5fb3cf', true);
        g.box(cx + ww / 4, 0, cz - dd / 4, 1, 1.9, 1, '#eef0f1'); glass.box(cx + ww / 4, 0.9, cz - dd / 4, 1.06, 0.7, 1.06, '#5f7f95');
    }

    /* ----- Nhà dân quanh trường (chỉ là khối nền, không bấm được) ----- */
    // ô nào trùng với một tòa nhà của trường (như E3) thì bỏ trống; vẫn quay số ngẫu nhiên để các nhà còn lại giữ nguyên
    const boQua = new Geo(), trung = (x, y) => TOA_NHA.some(({ rect: [a, b, w, d] }) => x > a && x < a + w && y > b && y < b + d);
    const dan = (x, y, w, d, hmin, hmax) => {
        const nx = Math.max(1, Math.round(w / 42)), ny = Math.max(1, Math.round(d / 46)), bw = w / nx, bd = d / ny;
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
            if (rnd() < 0.08) continue;
            const k = trung(x + bw * (i + 0.5), y + bd * (j + 0.5)) ? boQua : g;
            const h = (hmin + Math.floor(rnd() * (hmax - hmin + 1))) * 1.25, [cx, cz] = W(x + bw * (i + 0.5), y + bd * (j + 0.5));
            const c = ['#efe9df', '#ebe4d9', '#f1ece4', '#e8e1d6', '#ede6da'][Math.floor(rnd() * 5)], ww = bw / 10 - 0.35, dd = bd / 10 - 0.35;
            k.box(cx, 0, cz, ww, h, dd, c); k.box(cx, h, cz, ww + 0.15, 0.14, dd + 0.15, '#f6f1e8');
            if (rnd() < 0.5) k.box(cx - ww * 0.2, h + 0.14, cz, ww * 0.45, 0.9, dd * 0.5, '#eee7dc');
            if (rnd() < 0.25) k.cyl(cx + ww * 0.25, h + 0.14, cz + dd * 0.2, 0.42, 0.8, '#dfe3e4', 8);
        }
    };
    dan(4, 966, 230, 70, 1, 2); dan(4, 1046, 230, 130, 1, 3); dan(4, 1238, 182, 516, 1, 3); dan(194, 1406, 200, 348, 1, 3);
    dan(926, 766, 190, 310, 1, 4); dan(766, 1146, 350, 608, 1, 3);

    const ground = new THREE.Mesh(g.build(), mats.wall); ground.receiveShadow = true; ground.castShadow = true; root.add(ground);
    root.add(new THREE.Mesh(glass.build(), mats.glass));

    /* ----- Cây xanh (InstancedMesh: 1 lệnh vẽ cho cả trăm cây) ----- */
    const cay = [], co = [], bui = [], den = [];
    const rai = (list, [x, y, w, d], n, s0, s1) => { for (let k = 0; k < n; k++) list.push([x + rnd() * w, y + rnd() * d, s0 + rnd() * (s1 - s0)]); };
    const hang = (list, x0, y0, x1, y1, n, s) => { for (let k = 0; k < n; k++) { const t = n > 1 ? k / (n - 1) : 0.5; list.push([x0 + (x1 - x0) * t + (rnd() - 0.5) * 5, y0 + (y1 - y0) * t + (rnd() - 0.5) * 5, s * (0.88 + rnd() * 0.24)]); } };
    rai(cay, [386, 616, 172, 48], 7, 1.1, 1.6); rai(cay, [710, 616, 78, 48], 4, 1.1, 1.6); rai(cay, [386, 700, 172, 46], 7, 1, 1.5); rai(cay, [612, 700, 172, 46], 7, 1, 1.5);
    hang(cay, 494, 305, 626, 305, 5, 1.2); hang(cay, 492, 200, 492, 290, 3, 1.2); hang(cay, 628, 200, 628, 290, 3, 1.2);
    hang(cay, 160, 615, 160, 785, 6, 1.15); hang(cay, 330, 615, 330, 790, 0, 1); hang(cay, 780, 14, 780, 306, 9, 1.25);
    hang(cay, 258, 375, 258, 548, 5, 1.2); hang(cay, 1108, 232, 975, 232, 5, 1.1); hang(cay, 1105, 275, 812, 275, 8, 1.1); hang(cay, 310, 175, 310, 305, 4, 1.15);
    hang(cay, 110, 811, 310, 811, 7, 0.95); hang(cay, 930, 620, 930, 745, 4, 1.1); hang(cay, 1030, 615, 1030, 745, 3, 1.1); hang(cay, 815, 775, 815, 870, 3, 1);
    hang(cay, 528, 1140, 528, 1350, 0, 1); hang(cay, 412, 1090, 412, 1660, 9, 1); hang(cay, 748, 1150, 748, 1660, 9, 1); hang(cay, 50, 500, 225, 500, 4, 1);
    // cau vua trước A1, quanh D1 và sân trong
    for (const x of [395, 435, 478, 722, 765, 805]) co.push([x, 985, 1.5]);
    for (const x of [512, 688]) co.push([x, 992, 1.6]);
    hang(co, 400, 572, 770, 572, 7, 0.95);
    co.slice(-7).forEach((c) => { if (Math.abs(c[0] - 585) < 80) { c[1] = 618; if (Math.abs(c[0] - 585) < 20) c[0] = 622; } }); // trước bậc thềm D1 thì trồng lùi vào vườn
    hang(co, 455, 170, 455, 310, 2, 1); hang(co, 666, 170, 666, 310, 2, 1); rai(co, [390, 620, 380, 30], 3, 1, 1.2); rai(co, [330, 130, 420, 4], 4, 0.9, 1.1);
    for (let y = 1150; y < 1350; y += 42) bui.push([580, y, 1.7]);
    for (let y = 1440; y < 1630; y += 42) bui.push([580, y, 1.7]);
    hang(bui, 370, 972, 520, 972, 8, 0.7); hang(bui, 680, 972, 832, 972, 8, 0.7); hang(bui, 380, 605, 560, 605, 12, 0.5); hang(bui, 606, 605, 790, 605, 12, 0.5); hang(bui, 545, 660, 545, 700, 0, 0.5);
    for (const [x, y] of [[345, 340], [345, 560], [345, 700], [345, 860], [345, 1000], [815, 340], [815, 580], [815, 700], [600, 340], [480, 580], [700, 580], [660, 1030], [480, 1200], [680, 1200], [480, 1400], [680, 1400], [480, 1600], [680, 1600], [560, 135], [230, 135], [960, 580], [860, 980]]) den.push([x, y, 1]);

    const inst = (geo, mat, list, y = 0, cb) => {
        if (!list.length) return null;
        const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
        list.forEach(([px, py, s], k) => {
            const [x, z] = W(px, py); o.position.set(x, y, z); o.rotation.set(0, rnd() * 6.28, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
            if (cb) m.setColorAt(k, cb(k));
        });
        m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m;
    };
    const tree = new Geo(); tree.cyl(0, 0, 0, 0.16, 1.7, '#8a6b50', 6, 0.11);
    [[0, 2.5, 0, 1.15], [0.65, 2.1, 0.35, 0.8], [-0.6, 2.2, -0.3, 0.85], [0.1, 3.2, -0.2, 0.8]].forEach(([x, y, z, r], i) => tree.add(new THREE.IcosahedronGeometry(r, 1), ['#6f9d55', '#7fae5f', '#658f4d', '#8bb968'][i], new THREE.Matrix4().makeTranslation(x, y, z)));
    const tints = ['#ffffff', '#e8f2dc', '#f6f0d4', '#dcebd2'].map((c) => new THREE.Color(c));
    inst(tree.build(), mats.plant, cay, 0.05, () => tints[Math.floor(rnd() * 4)]);
    const palm = new Geo(); palm.cyl(0, 0, 0, 0.2, 4.4, '#c5baa5', 7, 0.13); palm.cyl(0, 4.4, 0, 0.15, 0.7, '#8fae6a', 7, 0.08);
    for (let k = 0; k < 9; k++) { // tàu lá cau
        const a = (k / 9) * Math.PI * 2, f = new THREE.ConeGeometry(0.3, 2.1, 4, 1); f.scale(1, 1, 0.22); f.translate(0, 1.05, 0); f.rotateX(k % 2 ? 1.9 : 1.35);
        f.rotateY(a); f.translate(0, 5, 0); palm.add(f, k % 2 ? '#5f9350' : '#75a85d');
    }
    inst(palm.build(), mats.plant, co, 0.05);
    const bush = new Geo(); bush.add(new THREE.IcosahedronGeometry(0.75, 2), '#5d9150', new THREE.Matrix4().makeScale(1, 0.9, 1).setPosition(0, 0.55, 0));
    inst(bush.build(), mats.plant, bui, 0.15);

    /* Đèn đường: bóng đèn dùng vật liệu riêng để sáng lên khi bật chế độ tối */
    const pole = new Geo(); pole.box(0, 0, 0, 0.1, 3.2, 0.1, '#4d565e'); pole.box(0, 3.2, 0, 0.5, 0.1, 0.5, '#4d565e');
    inst(pole.build(), mats.plant, den, 0.05);
    const bulb = inst(new THREE.SphereGeometry(0.22, 10, 8), mats.lamp, den.map(([x, y]) => [x, y, 1]), 3.1); bulb.castShadow = false;

    /* Xe máy trong các bãi */
    const xe = [];
    const dayXe = (x0, y0, w, d, ngang) => { for (let y = y0; y < y0 + d; y += ngang ? 19 : 7.5) for (let x = x0; x < x0 + w; x += ngang ? 7.5 : 19) if (rnd() > 0.2) xe.push([x, y, ngang ? Math.PI / 2 : 0]); };
    dayXe(178, 180, 118, 122, true); dayXe(270, 372, 40, 178, false); dayXe(50, 372, 20, 100, false); dayXe(52, 488, 160, 26, true); dayXe(10, 572, 165, 22, true); dayXe(130, 612, 18, 180, false); dayXe(175, 612, 18, 180, false); dayXe(812, 292, 296, 24, true);
    dayXe(850, 530, 140, 24, true);
    const bike = new Geo();
    bike.box(0, 0.28, 0, 1.05, 0.28, 0.24, '#ffffff'); bike.box(-0.12, 0.56, 0, 0.58, 0.1, 0.22, '#23272b'); bike.box(0.45, 0.5, 0, 0.12, 0.42, 0.3, '#ffffff'); bike.box(0.46, 0.92, 0, 0.06, 0.06, 0.56, '#2b3035');
    for (const x of [-0.42, 0.5]) bike.add(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 10), '#23272b', new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.24, 0));
    const bm = new THREE.InstancedMesh(bike.build(), mats.plant, xe.length), o = new THREE.Object3D();
    const bc = ['#c8372f', '#2f4f8f', '#e9e9e6', '#4a4f55', '#8a2f3a', '#dfe3e6', '#36597a'].map((c) => new THREE.Color(c));
    xe.forEach(([px, py, r], k) => { const [x, z] = W(px, py); o.position.set(x, 0.1, z); o.rotation.set(0, r + (rnd() - 0.5) * 0.16, 0); o.scale.setScalar(0.95); o.updateMatrix(); bm.setMatrixAt(k, o.matrix); bm.setColorAt(k, bc[Math.floor(rnd() * bc.length)]); });
    bm.castShadow = true; bm.frustumCulled = false; root.add(bm);

    inst(tree.build(), mats.plant, SAN_D1, 0.3, (k) => tints[k % 4]);

    /* ----- Vùng bấm cho cổng, sân, khuôn viên, trạm xe ----- */
    const zones = KHU_VUC.map((k) => {
        const [x, y, w, d] = k.rect, [cx, cz] = W(x + w / 2, y + d / 2), h = { cong: 6, xe: 2.6, san: 0.3, vuon: 0.3 }[k.loai];
        const m = new THREE.Mesh(new THREE.BoxGeometry(w / 10, h, d / 10), mats.zone);
        m.position.set(cx, h / 2, cz); m.userData = { khu: k.id }; root.add(m);
        return { cfg: k, mesh: m, height: k.loai === 'cong' ? (k.id === 'G1' ? 9.5 : 4) : (k.loai === 'xe' ? 2.8 : 1.4) };
    });
    return { root, zones, signs };
}
