/* =================================================================
   FILE: js/controllers/ban-do/tim-duong/ve-map.js
   MÔ TẢ: Bản đồ phẳng dự phòng khi máy không chạy được WebGL.
          Có cùng các hàm với KhuonVien3D để tim-duong.js không phải phân biệt.
   ================================================================= */
import { TOA_NHA, KHU_VUC, MAP_W, MAP_H } from '../../../data/khuon-vien.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.appendChild(e); return e; };

export class BanDoPhang {
    constructor(host, labelHost, { onPick } = {}) {
        const box = document.createElement('div'); box.className = 'kv-2d'; host.appendChild(box);
        const s = this.svg = el('svg', { viewBox: `0 0 ${MAP_W} ${MAP_H}`, role: 'img', 'aria-label': 'Sơ đồ khuôn viên Học viện Ngân hàng' }, box);
        el('rect', { width: MAP_W, height: MAP_H, fill: '#dfe3e6' }, s);
        const mau = { vuon: '#b9d79a', san: '#9fc4e8', xe: '#e9c46a', cong: '#f2e3b8' };
        for (const t of [...KHU_VUC, ...TOA_NHA]) {
            const [x, y, w, h] = t.rect, g = el('rect', { x, y, width: w, height: h, rx: 4, fill: mau[t.loai] || '#fff7df', stroke: '#0c2340', 'stroke-width': 2, 'data-id': t.id }, s);
            g.addEventListener('click', () => onPick?.(t.id));
            const c = el('text', { x: x + w / 2, y: y + h / 2 + 7, 'text-anchor': 'middle', 'font-size': w < 60 ? 13 : 20, 'font-weight': 700, fill: '#0c2340', 'pointer-events': 'none' }, s); c.textContent = t.nhan || t.ten;
        }
        this.line = el('polyline', { fill: 'none', stroke: '#c9a227', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s);
        this.dot = el('circle', { r: 14, fill: '#0c2340', stroke: '#f5d76e', 'stroke-width': 5, visibility: 'hidden' }, s);
    }
    select(id) { this.svg.querySelectorAll('rect[data-id]').forEach((r) => r.setAttribute('stroke-width', r.dataset.id === id ? 7 : 2)); }
    setRoute(p) { this.p = p; this.line.setAttribute('points', p.map((v) => v.join(',')).join(' ')); }
    clearRoute() { this.p = null; this.line.setAttribute('points', ''); this.dot.setAttribute('visibility', 'hidden'); }
    walkTo(i, k) { const a = this.p?.[i], b = this.p?.[i + 1]; if (!a || !b) return; this.dot.setAttribute('cx', a[0] + (b[0] - a[0]) * k); this.dot.setAttribute('cy', a[1] + (b[1] - a[1]) * k); this.dot.setAttribute('visibility', 'visible'); }
    removeWalker() { this.dot.setAttribute('visibility', 'hidden'); }
    focus() {} fitRoute() {} view() {} zoom() {} rotate() {} fly() {} setInset() {} setTheme() {} addLabel() {} intro() {} startWalk() {} resetWalk() {} setFollow() {} hover() {}
}
