/* =================================================================
   FILE: js/controllers/ban-do/tim-duong/tim-duong.js
   MÔ TẢ: Điều khiển trang bản đồ: chọn điểm, tìm đường (dijkstra.js),
          đi thử theo video, thẻ thông tin tòa nhà.
   Liên kết mở sẵn:  ?to=<mã điểm hoặc mã phòng>   ?from=...   ?place=<mã điểm>
   ================================================================= */
import { TOA_NHA, KHU_VUC, MAP_W, MAP_H, toWorld } from '../../../data/khuon-vien.js';

const $ = (id) => document.getElementById(id);
const IMG = '../../assets/images/pages/ban-do/tim-duong/';
const MEDIA = '../../assets/media/pages/ban-do/tim-duong/';
const kv = $('noi-dung');
const hep = matchMedia('(max-width: 820px)');
const bo = (s) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();

let scene, data, places = [], rooms = [], path = [];
const chon = { from: null, to: null };         // { place, room? }

/* =================== 1. DỮ LIỆU =================== */
const NHOM = [
    ['hoc', 'Tòa nhà', /^(tòa|hội trường)/i, 'fa-building'],
    ['tien', 'Tiện ích', /(thư viện|căng tin|nhà sách|nhà thể chất|văn phòng|bảo vệ)/i, 'fa-star'],
    ['ktx', 'Ký túc', /k[íý] túc/i, 'fa-bed'],
    ['san', 'Sân vườn', /(sân|khuôn viên)/i, 'fa-tree'],
    ['cong', 'Cổng, xe', /(cổng|gửi xe)/i, 'fa-motorcycle']
];
const ICON = [[/thư viện/i, 'fa-book-open'], [/căng tin/i, 'fa-mug-hot'], [/nhà sách/i, 'fa-book'], [/thể chất/i, 'fa-dumbbell'], [/bảo vệ/i, 'fa-shield-halved'], [/gửi xe/i, 'fa-motorcycle'], [/cổng/i, 'fa-door-open'], [/sân/i, 'fa-futbol'], [/khuôn viên/i, 'fa-tree'], [/k[íý] túc/i, 'fa-bed'], [/văn phòng/i, 'fa-people-group']];
const iconOf = (n) => ICON.find(([r]) => r.test(n))?.[1] || 'fa-building';
const tangOf = (v) => { const m = String(v ?? '').match(/\d+/); return m ? +m[0] : null; };

function chuanHoa(raw) {
    const nodes = {};
    (Array.isArray(raw.nodes) ? raw.nodes : Object.entries(raw.nodes).map(([id, n]) => ({ id, ...n }))).forEach((n) => {
        const id = String(n.id ?? n.node_id).trim(); nodes[id] = { id, name: n.name || id, x: +(n.pos_x ?? n.x), y: +(n.pos_y ?? n.y), type: String(n.node_type ?? n.type ?? '').toLowerCase() };
    });
    const edges = (raw.edges || []).map((e) => [String(e.from_node ?? e.from_node_id), String(e.to_node ?? e.to_node_id), Number(e.type ?? 0)]);
    const rules = new Map();
    // trong database có vài mã gõ nhầm dấu phẩy (8,1 thay vì 8.1) nên quy về dấu chấm
    const ma = (v) => String(v ?? '').trim().replace(',', '.');
    (raw.turnRules || raw.TurnRules || []).forEach((r) => rules.set([r.from_node, r.via_node, r.to_node].map(ma).join('>'), r.turn_direction));
    const locs = (raw.locations || []).map((l) => ({ code: String(l.location_code ?? l.id).trim(), node: String(l.node_id ?? '').trim(), building: (l.building || '').trim(), name: (l.specific_location || '').trim(), tang: tangOf(l.floor), desc: l.description && l.description !== 'null' ? l.description : '', show: String(l.type).trim() === '1', image: l.image || null }));
    return { nodes, edges, rules, locs, photos: raw.photos || {} };
}

function dungDanhSach() {
    const cfg = [...TOA_NHA, ...KHU_VUC], byNode = {}; cfg.forEach((c) => c.nodes.forEach((n) => { byNode[n] = c; }));
    const m = new Map();
    Object.values(data.nodes).forEach((n) => {
        const c = byNode[n.id]; if (n.type !== 'red' && !(c && c.loai === 'vuon')) return;
        if (!m.has(n.name)) m.set(n.name, { key: n.name, name: n.name, nodes: [], khoi: c || null, ids: n.id.split('.')[0], duong: n.type === 'red' });
        m.get(n.name).nodes.push(n.id);
    });
    places = [...m.values()];
    places.forEach((p) => { p.nhom = (NHOM.find(([, , r]) => r.test(p.name)) || NHOM[0])[0]; p.icon = iconOf(p.name); p.tim = bo(`${p.name} ${p.khoi?.id || ''}`); });
    const sap = (a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }); places.sort(sap);
    rooms = data.locs.filter((l) => l.show && l.name).map((l) => {
        const p = places.find((q) => q.name === l.building) || places.find((q) => q.nodes.includes(l.node) || q.ids === l.code.split('_')[0]);
        return p && { ...l, place: p, tim: bo(`${l.name} ${l.building}`) };
    }).filter(Boolean);
}
const moTaTang = (p) => { const k = p.khoi; return k?.moTa ? k.moTa : k?.tang && p.name !== 'Nhà sách' ? (k.caoBang ? `1 tầng, trần cao bằng nhà ${k.caoBang} tầng` : `${k.tang} tầng`) : p.name === 'Nhà sách' ? 'Tầng 1, tòa D6' : ''; };
const tenCua = (c) => (c ? (c.room ? c.room.name : c.place.name) : '');

/* =================== 2. Ô CHỌN ĐIỂM =================== */
function combo(kind) {
    const root = document.querySelector(`[data-combo="${kind}"]`), input = root.querySelector('input'), list = root.querySelector('ul'), clear = root.querySelector('.combo__clear');
    let opts = [], at = -1;
    const dong = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); at = -1; };
    const ve = () => {
        const q = chon[kind] && input.value === tenCua(chon[kind]) ? '' : bo(input.value); opts = []; list.textContent = '';
        places.filter((p) => p.duong).forEach((p) => {
            const rs = rooms.filter((r) => r.place === p), hitP = !q || p.tim.includes(q), hitR = q ? rs.filter((r) => r.tim.includes(q) || hitP && q.length > 2 && r.tim.includes(q)) : [];
            if (hitP) opts.push({ place: p }); hitR.forEach((r) => opts.push({ place: p, room: r }));
        });
        if (q) opts = [...opts].sort((a, b) => !bo(tenCua(a)).includes(q) - !bo(tenCua(b)).includes(q)); // trùng tên lên trước
        opts.forEach((o, i) => {
            const li = document.createElement('li'); li.id = `${kind}-o${i}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); if (o.room) li.className = 'is-room';
            const a = document.createElement('span'), b = document.createElement('span'); a.textContent = tenCua(o); b.textContent = o.room ? [o.place.name.replace('Tòa ', ''), o.room.tang && `tầng ${o.room.tang}`].filter(Boolean).join(', ') : moTaTang(o.place); li.append(a, b);
            li.addEventListener('pointerdown', (e) => { e.preventDefault(); lay(o); }); list.append(li);
        });
        if (!opts.length) { const li = document.createElement('li'); li.className = 'combo__none'; li.textContent = 'Không có địa điểm này. Thử gõ tên tòa, ví dụ "A2".'; list.append(li); }
        list.hidden = false; input.setAttribute('aria-expanded', 'true'); at = -1;
    };
    const tro = (i) => { [...list.children].forEach((l, k) => l.setAttribute('aria-selected', String(k === i))); at = i; list.children[i]?.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', `${kind}-o${i}`); };
    const lay = (o) => { datDiem(kind, o); dong(); if (kind === 'from' && !chon.to) $('to-input').focus(); else input.blur(); };
    input.addEventListener('focus', () => { $('panel').classList.add('is-typing'); input.select(); ve(); }); input.addEventListener('click', () => list.hidden && ve());
    input.addEventListener('input', () => { chon[kind] = null; clear.hidden = !input.value; ve(); });
    input.addEventListener('blur', () => setTimeout(() => { dong(); if (!document.activeElement?.closest('.combo')) $('panel').classList.remove('is-typing'); if (!chon[kind] && input.value && opts.length && bo(input.value) === bo(tenCua(opts[0]))) datDiem(kind, opts[0]); }, 120));
    input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) ve(); if (opts.length) tro((at + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length); }
        else if (e.key === 'Enter' && !list.hidden && opts.length) { e.preventDefault(); lay(opts[Math.max(0, at)]); }
        else if (e.key === 'Escape') dong();
    });
    clear.addEventListener('click', () => { datDiem(kind, null); input.focus(); });
}
function datDiem(kind, o) {
    chon[kind] = o; $(`${kind}-input`).value = tenCua(o); document.querySelector(`[data-combo="${kind}"] .combo__clear`).hidden = !o; loi('');
}
function loi(t) { const e = $('form-error'); e.textContent = t; e.hidden = !t; }

/* =================== 3. TÌM ĐƯỜNG =================== */
const px = (id) => { const n = data.nodes[id]; return [n.x / 100 * MAP_W, n.y / 100 * MAP_H]; };
function doDai(p) { let d = 0; for (let i = 1; i < p.length; i++) { const a = px(p[i - 1]), b = px(p[i]); d += Math.hypot(a[0] - b[0], a[1] - b[1]); } return d; }

/* Hướng rẽ: dùng luật trong database, thiếu thì tính từ góc giữa hai đoạn đường */
function huongRe(a, b, c) {
    const r = data.rules.get(`${a}>${b}>${c}`); if (r) return r;
    const A = px(a), B = px(b), D = px(c), v = [B[0] - A[0], B[1] - A[1]], w = [D[0] - B[0], D[1] - B[1]];
    const g = Math.atan2(v[0] * w[1] - v[1] * w[0], v[0] * w[0] + v[1] * w[1]) * 180 / Math.PI;
    return Math.abs(g) < 35 ? 'Đi thẳng' : g > 0 ? 'Rẽ phải' : 'Rẽ trái';
}
const iconRe = (t) => (/trái/i.test(t) ? 'fa-arrow-left' : /phải/i.test(t) ? 'fa-arrow-right' : /đến/i.test(t) ? 'fa-location-dot' : 'fa-arrow-up');

/* Mốc dễ nhận ra gần ngã rẽ nhất, bỏ qua điểm đi và điểm đến */
function mocGan(id, boQua) {
    const c = px(id); let best = null, bd = 190;
    Object.values(data.nodes).forEach((n) => { if (n.type !== 'red' || boQua.includes(n.name)) return; const p = px(n.id), d = Math.hypot(p[0] - c[0], p[1] - c[1]); if (d < bd) { bd = d; best = n.name; } });
    return best;
}
function timDuong() {
    const { from, to } = chon;
    if (!from || !to) return loi(!from && !to ? 'Chọn điểm đi và điểm đến trong danh sách.' : !from ? 'Chọn điểm đi trong danh sách.' : 'Chọn điểm đến trong danh sách.');
    if (from.place === to.place) return loi('Điểm đi và điểm đến cùng một tòa. Chọn một nơi khác.');
    let best = [], bd = Infinity;
    from.place.nodes.forEach((s) => to.place.nodes.forEach((e) => { const p = findShortestPath(s, e, data.nodes, data.edges); if (p.length > 1 && doDai(p) < bd) { bd = doDai(p); best = p; } }));
    if (!best.length) return loi('Chưa có đường nối giữa hai điểm này trong dữ liệu.');
    path = best; loi(''); dongThe(); veKetQua(); moView('route');
    scene.setRoute(path.map(px), [from.place.khoi?.id, to.place.khoi?.id]); chonTang(to); scene.fitRoute();
}
function chonTang(o) { scene.select(o.place.khoi?.id, o.room?.tang ? o.room.tang - 1 : null); }

function veKetQua() {
    const { from, to } = chon, boQua = [from.place.name, to.place.name], steps = [{ t: `Xuất phát từ ${from.place.name}`, i: 0, ic: 'fa-circle-dot' }];
    for (let i = 1; i < path.length - 1; i++) {
        const h = huongRe(path[i - 1], path[i], path[i + 1]); if (/thẳng/i.test(h)) continue;
        const m = mocGan(path[i], boQua); steps.push({ t: h, s: m ? `gần ${m}` : '', i, ic: iconRe(h) });
    }
    steps.push({ t: `Đến ${tenCua(to)}`, s: to.room ? [to.room.tang && `Tầng ${to.room.tang}`, to.place.name].filter(Boolean).join(', ') : '', i: path.length - 1, ic: 'fa-location-dot' });
    $('route-title').textContent = `${from.place.name} đến ${tenCua(to)}`;
    const n = steps.length - 2; $('route-meta').textContent = n ? `${n} lần rẽ, ${path.length - 1} đoạn video` : `Đi thẳng, ${path.length - 1} đoạn video`;
    const ol = $('steps'); ol.textContent = '';
    steps.forEach((s) => {
        const li = document.createElement('li'), b = document.createElement('button'), ic = document.createElement('i'), d = document.createElement('div'), st = document.createElement('strong');
        b.type = 'button'; ic.className = `fas ${s.ic}`; ic.setAttribute('aria-hidden', 'true'); st.textContent = s.t; d.append(st); if (s.s) { const sm = document.createElement('small'); sm.textContent = s.s; d.append(sm); }
        b.append(ic, d); b.addEventListener('click', () => { const [x, z] = toWorld(...px(path[s.i])); scene.fly({ target: [x, 1, z], dist: hep.matches ? 95 : 68, polar: 0.75 }); }); li.append(b); ol.append(li);
    });
}

/* =================== 4. ĐI THỬ THEO VIDEO =================== */
const video = $('guideVideo');
const di = { on: false, seg: 0, speed: 1, sound: true, bao: -1, ao: null, giay: 8, daQua: 0, cache: new Map() };
/* đường vào nhà E3 chưa quay nên mượn video của C2; có F19_32.mp4 và 32_F19.mp4 rồi thì xóa dòng tương ứng */
const VIDEO_MUON = { 'F19_32': 'F19_14.1', '32_F19': '14.1_F19' };
const tenVideo = (i) => { const v = `${path[i]}_${path[i + 1]}`; return `${MEDIA}${VIDEO_MUON[v] || v}.mp4`; };

/* vài file mp3 đặt tên khác tên địa điểm trong database */
const TEN_AM_THANH = { 'Cổng ngoài': 'cổng ngoài', 'Sân pickleball': 'Sân pickeball', 'Tòa thực hành B2': 'Tòa B2' };
function doc(file) { // chỉ giữ một âm thanh tại một thời điểm
    if (!di.sound) return null; di.ao?.pause(); const a = di.ao = new Audio(encodeURI(MEDIA + file)); a.play().catch(() => {}); return a;
}
function baoHuong(t) { if (/trái/i.test(t)) doc('re-trai.mp3'); else if (/phải/i.test(t)) doc('re-phai.mp3'); else doc('di-thang.mp3'); }
function hienHuong(now, next) { $('walk-now').textContent = now; $('walk-next').textContent = next || ''; $('walk-icon').firstElementChild.className = `fas ${iconRe(now)}`; }
/* hướng ở cuối đoạn i */
const reCuoi = (i) => (i + 2 < path.length ? huongRe(path[i], path[i + 1], path[i + 2]) : `Đến ${chon.to.place.name}`);

async function taiTruoc(i) {
    if (i >= path.length - 1 || di.cache.has(i)) return; di.cache.set(i, null); const cu = path;
    try { const r = await fetch(tenVideo(i)); if (!r.ok) return; const u = URL.createObjectURL(await r.blob()); if (cu === path && di.on) di.cache.set(i, u); else URL.revokeObjectURL(u); } catch (e) { /* sẽ phát trực tiếp từ server */ }
}
function xoaCache() { di.cache.forEach((u) => u && URL.revokeObjectURL(u)); di.cache.clear(); }

function phat(i) {
    di.seg = i; di.bao = -1; di.daQua = 0; di.hong = false; $('walk-novideo').hidden = true; $('walk-prev').disabled = false;
    hienHuong('Đi thẳng', tiep(i)); video.src = di.cache.get(i) || tenVideo(i); video.playbackRate = di.speed;
    if (!di.dung) video.play().catch(() => {}); taiTruoc(i + 1);
}
const tiep = (i) => { const r = reCuoi(i); return /^Đến/.test(r) ? `Sắp tới ${chon.to.place.name}` : `Tiếp theo: ${r.toLowerCase()}`; };

function batDau() {
    di.on = true; di.dung = false; xoaCache(); moView('walk'); dongThe(); scene.startWalk(); nutPhat(); phat(0); doc('di-thang.mp3');
    di.t0 = performance.now(); requestAnimationFrame(nhip);
}
/* Mỗi khung hình: đưa người đi tới đúng chỗ video đang chiếu */
function nhip(now) {
    if (!di.on) return; requestAnimationFrame(nhip); const dt = (now - di.t0) / 1000; di.t0 = now; let k = 0, con = 99;
    if (di.hong) { if (!di.dung) di.daQua += dt * di.speed; k = Math.min(1, di.daQua / di.giay); con = di.giay - di.daQua; }
    else if (video.duration) { k = video.currentTime / video.duration; con = video.duration - video.currentTime; }
    scene.walkTo(di.seg, k); $('walk-bar').style.transform = `scaleX(${(di.seg + k) / (path.length - 1)})`;
    if (con / di.speed < 2.4 && di.bao !== di.seg && (video.duration || di.hong)) { di.bao = di.seg; const r = reCuoi(di.seg); hienHuong(r, ''); if (!/^Đến/.test(r)) baoHuong(r); }
    if (di.hong && k >= 1) het();
}
function het() { if (!di.on) return; if (di.seg < path.length - 2) phat(di.seg + 1); else toiNoi(); }
function toiNoi() {
    const to = chon.to; dungLai(false); scene.walkTo(path.length - 2, 1);
    const a = doc(`đã đến ${TEN_AM_THANH[to.place.name] || to.place.name}.mp3`); a && (a.onended = () => di.sound && doc(`${path[path.length - 1]}.mp3`));
    moThe(to.place, to.room); goiY(`Đã đến ${tenCua(to)}`);
}
function dungLai(veKhung = true) { di.on = false; video.pause(); video.removeAttribute('src'); video.load(); xoaCache(); di.ao?.pause(); scene.removeWalker(); moView('route'); if (veKhung) scene.fitRoute(); }
function nutPhat() { const b = $('walk-play'), t = di.dung ? 'Tiếp tục' : 'Tạm dừng'; b.firstElementChild.className = `fas ${di.dung ? 'fa-play' : 'fa-pause'}`; b.setAttribute('aria-label', t); b.title = t; }

function ganDiThu() {
    video.addEventListener('ended', het);
    video.addEventListener('loadedmetadata', () => { video.playbackRate = di.speed; });
    video.addEventListener('error', () => { if (!di.on || !video.getAttribute('src')) return; const a = px(path[di.seg]), b = px(path[di.seg + 1]); di.giay = Math.max(3, Math.hypot(a[0] - b[0], a[1] - b[1]) / 22); di.daQua = 0; di.hong = true; $('walk-novideo').hidden = false; });
    $('start-walk').addEventListener('click', batDau); $('walk-stop').addEventListener('click', () => dungLai());
    $('walk-play').addEventListener('click', () => { di.dung = !di.dung; if (!di.hong) di.dung ? video.pause() : video.play().catch(() => {}); nutPhat(); });
    $('walk-prev').addEventListener('click', () => { const xa = di.hong ? di.daQua > 1.5 : video.currentTime > 1.5; scene.resetWalk(); phat(xa || !di.seg ? di.seg : di.seg - 1); });
    $('walk-skip').addEventListener('click', het);
    $('walk-speed').addEventListener('change', (e) => { di.speed = +e.target.value; video.playbackRate = di.speed; });
    $('walk-sound').addEventListener('click', (e) => { di.sound = !di.sound; const b = e.currentTarget; b.setAttribute('aria-pressed', di.sound); b.firstElementChild.className = `fas ${di.sound ? 'fa-volume-high' : 'fa-volume-xmark'}`; if (!di.sound) di.ao?.pause(); });
    $('walk-follow').addEventListener('click', () => scene.setFollow(!scene.follow));
    scene.onFollow = (v) => $('walk-follow').setAttribute('aria-pressed', String(v));
}

/* =================== 5. THẺ ĐỊA ĐIỂM =================== */
const the = { place: null, anh: [], i: 0 };
function anhCua(p) {
    const b = p.ids, tuDb = data.locs.filter((l) => l.image && l.code.split('_')[0] === b), m = new Map();
    (data.photos[b] || []).forEach((n) => m.set(`${b}_${n}`, `${b}_${n}.jpg`)); tuDb.forEach((l) => m.set(l.code, l.image));
    return [...m.entries()].sort((a, c) => +a[0].split('_')[1] - +c[0].split('_')[1]).map(([code, file]) => { const l = data.locs.find((q) => q.code === code); return { code, src: IMG + encodeURIComponent(file), cap: l?.name || p.name, tang: l?.tang, desc: l?.desc || '' }; });
}
function veAnh() {
    const a = the.anh[the.i], img = $('card-img'); $('card').classList.toggle('no-photo', !a); $('card-photo').hidden = !a; if (!a) return;
    img.classList.add('is-loading'); img.onload = () => img.classList.remove('is-loading'); img.onerror = () => { the.anh.splice(the.i, 1); the.i = Math.min(the.i, Math.max(0, the.anh.length - 1)); veAnh(); };
    img.src = a.src; img.alt = `${a.cap}, ${the.place.name}`; $('card-cap').textContent = a.cap + (a.tang ? `, tầng ${a.tang}` : ''); $('card-count').textContent = the.anh.length > 1 ? `${the.i + 1}/${the.anh.length}` : '';
    document.querySelectorAll('.card__nav').forEach((b) => { b.hidden = the.anh.length < 2; }); $('card-desc').textContent = a.desc;
}
const moTaThe = (p, r) => (r ? [r.name, r.tang && `tầng ${r.tang}`].filter(Boolean).join(', ') : moTaTang(p));
function moThe(p, room = null, bay = true) {
    the.place = p; the.anh = anhCua(p); the.i = Math.max(0, room ? the.anh.findIndex((a) => a.code === room.code) : 0);
    $('card-title').textContent = p.name; $('card-sub').textContent = moTaThe(p, room); $('card-desc').textContent = ''; $('card-act').hidden = !p.duong;
    const box = $('card-rooms'); box.textContent = ''; const rs = rooms.filter((r) => r.place === p); let cu;
    rs.sort((a, b) => (a.tang || 0) - (b.tang || 0)).forEach((r) => {
        if (r.tang !== cu) { const h = document.createElement('h3'); h.textContent = r.tang ? `Tầng ${r.tang}` : 'Bên trong'; box.append(h); cu = r.tang; }
        const b = document.createElement('button'); b.type = 'button'; b.textContent = r.name; b.classList.toggle('is-active', r === room);
        b.addEventListener('click', () => { the.room = r; $('card-sub').textContent = moTaThe(p, r); box.querySelectorAll('button').forEach((x) => x.classList.toggle('is-active', x === b)); scene.select(p.khoi?.id, r.tang ? r.tang - 1 : null); const k = the.anh.findIndex((a) => a.code === r.code); if (k >= 0) { the.i = k; veAnh(); } });
        box.append(b);
    });
    the.room = room; veAnh(); $('card').hidden = false; $('card').scrollTop = 0; kv.classList.add('has-card'); khung();
    scene.select(p.khoi?.id, room?.tang ? room.tang - 1 : null); if (bay && p.khoi) scene.focus(p.khoi.id);
    document.querySelectorAll('#place-list button').forEach((b) => b.classList.toggle('is-active', b.dataset.key === p.key));
}
function dongThe() {
    if ($('card').hidden) return; $('card').hidden = true; kv.classList.remove('has-card'); the.place = null; khung();
    document.querySelectorAll('#place-list button').forEach((b) => b.classList.remove('is-active'));
    if (path.length && kv.dataset.mode !== 'find') chonTang(chon.to); else scene.select(null);
}
function bam(id) { // bấm thẳng vào mô hình
    if (di.on || kv.dataset.mode === 'hero') return; if (!id) return dongThe();
    const p = places.find((q) => q.khoi?.id === id); if (p) moThe(places.filter((q) => q.khoi?.id === id).find((q) => /^Tòa/.test(q.name)) || p);
}

/* =================== 6. BỐ CỤC, MÀN MỞ ĐẦU =================== */
function moView(v) { kv.dataset.mode = v; ['find', 'route', 'walk'].forEach((k) => { $(`view-${k}`).hidden = k !== v; }); $('panel').hidden = false; $('tools').hidden = false; $('panel').classList.remove('is-typing'); $('panel').classList.toggle('is-low', hep.matches && v !== 'walk'); khung(); }
function khung() { // phần màn hình bị bảng che, để mô hình nằm giữa phần còn trống
    if (kv.dataset.mode === 'hero') return scene.setInset(0, 0, 0, hep.matches ? innerHeight * 0.34 : innerHeight * 0.2);
    const P = $('panel').getBoundingClientRect(), C = $('card').hidden ? null : $('card').getBoundingClientRect(), h = 64;
    if (hep.matches) scene.setInset(0, 0, h, (C && kv.dataset.mode !== 'walk' ? C.height : P.height)); else scene.setInset(P.width + 20, C && kv.dataset.mode !== 'walk' ? C.width + 20 : 0, h, 0);
}
function goiY(t) { const h = $('hint'); h.hidden = true; h.textContent = t; void h.offsetWidth; h.hidden = false; }
function roiHero(nhanh) {
    const hero = $('hero'); if (kv.dataset.mode !== 'hero') return; hero.classList.add('is-out'); setTimeout(() => { hero.hidden = true; }, nhanh ? 0 : 750);
    try { sessionStorage.setItem('hvnh_kv_da_xem', '1'); } catch (e) { /* bỏ qua */ }
    scene.xoay = false; moView('find'); scene.view('home', nhanh ? 0 : 1600); if (!nhanh) goiY('Kéo để xoay, cuộn để phóng to, bấm vào tòa nhà để xem');
}
function moHero() {
    const hero = $('hero'); hero.hidden = false; let t = 350;
    hero.querySelectorAll('[data-reveal]').forEach((s) => { [...s.dataset.reveal].forEach((c) => { const e = document.createElement('span'); e.className = 'ch'; e.textContent = c === ' ' ? ' ' : c; e.style.transitionDelay = `${t}ms`; t += 46; s.append(e); }); t += 160; });
    requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('is-in'))); $('hero-start').addEventListener('click', () => { roiHero(); $('from-input').focus({ preventScroll: true }); $('from-input').blur(); });
}
function veDanhSach(nhom) {
    $('place-tabs').querySelectorAll('button').forEach((b) => { const on = b.dataset.nhom === nhom; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }); const ul = $('place-list'); ul.textContent = '';
    places.filter((p) => p.nhom === nhom).forEach((p) => {
        const li = document.createElement('li'), b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span'), m = document.createElement('small');
        b.type = 'button'; b.dataset.key = p.key; i.className = `fas ${p.icon}`; i.setAttribute('aria-hidden', 'true'); s.textContent = p.name; m.textContent = p.khoi?.caoBang ? '1 tầng' : moTaTang(p); b.append(i, s, m);
        b.addEventListener('click', () => moThe(p)); b.addEventListener('pointerenter', () => scene.hover(p.khoi?.id)); b.addEventListener('pointerleave', () => scene.hover(null)); li.append(b); ul.append(li);
    });
}
function ganSuKien() {
    combo('from'); combo('to');
    $('route-form').addEventListener('submit', (e) => { e.preventDefault(); timDuong(); });
    $('swap').addEventListener('click', () => { const a = chon.from, b = chon.to; datDiem('from', b); datDiem('to', a); });
    document.querySelector('[data-act="back"]').addEventListener('click', () => { path = []; scene.clearRoute(); scene.select(null); moView('find'); scene.view('home'); });
    const tabs = $('place-tabs'); NHOM.forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.nhom = k; b.textContent = t; b.addEventListener('click', () => veDanhSach(k)); tabs.append(b); });
    tabs.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const l = [...tabs.children], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); }); veDanhSach('hoc');
    $('card-close').addEventListener('click', () => { dongThe(); if (kv.dataset.mode === 'find') scene.view('home'); else if (path.length) scene.fitRoute(); });
    for (const [id, k] of [['card-to', 'to'], ['card-from', 'from']]) $(id).addEventListener('click', () => {
        const o = { place: the.place, room: k === 'to' ? the.room : null }; path = []; scene.clearRoute(); datDiem(k, o); dongThe(); moView('find');
        if (chon.from && chon.to && chon.from.place !== chon.to.place) timDuong(); else { scene.view('home'); $(k === 'to' ? 'from-input' : 'to-input').focus(); }
    });
    const lat = (d) => { if (the.anh.length > 1) { the.i = (the.i + d + the.anh.length) % the.anh.length; veAnh(); } };
    document.querySelector('.card__nav--prev').addEventListener('click', () => lat(-1)); document.querySelector('.card__nav--next').addEventListener('click', () => lat(1));
    let sx = null; $('card-photo').addEventListener('pointerdown', (e) => { sx = e.clientX; }); $('card-photo').addEventListener('pointerup', (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 45) { lat(e.clientX < sx ? 1 : -1); the.vuot = true; setTimeout(() => { the.vuot = false; }, 50); } sx = null; });
    const z = $('zoom'); $('card-img').draggable = false; $('card-img').addEventListener('click', () => { if (the.vuot) return; z.querySelector('img').src = $('card-img').src; z.querySelector('img').alt = $('card-img').alt; z.showModal(); });
    z.addEventListener('click', (e) => { if (e.target.tagName !== 'IMG') z.close(); });
    let top = false; $('tools').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return; const k = b.dataset.tool;
        if (k === 'in') scene.zoom(0.72); if (k === 'out') scene.zoom(1.4); if (k === 'left') scene.rotate(0.6); if (k === 'right') scene.rotate(-0.6);
        if (k === 'top' || k === 'home') { top = k === 'top' ? !top : false; $('tools').querySelector('[data-tool="top"]').setAttribute('aria-pressed', String(top)); if (di.on) scene.setFollow(false); scene.view(top ? 'top' : 'home'); }
    });
    $('grip').addEventListener('click', () => { const thap = $('panel').classList.toggle('is-low'); $('grip').setAttribute('aria-expanded', String(!thap)); khung(); });
    addEventListener('resize', khung); document.addEventListener('hvnh:theme', (e) => scene.setTheme(e.detail === 'dark'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !z.open && !$('card').hidden) dongThe(); });
    ganDiThu();
}
function ganNhan() {
    TOA_NHA.forEach((t) => { const p = places.find((q) => q.khoi === t && /^Tòa/.test(q.name)) || places.find((q) => q.khoi === t); if (p) scene.addLabel(t.id, { text: t.nhan, prio: t.id === 'BV' ? 2 : 10 + t.tang, full: p.name, onClick: () => !di.on && moThe(p) }); });
    KHU_VUC.forEach((k) => { const p = places.find((q) => q.khoi === k); if (p) scene.addLabel(k.id, { text: k.ten, icon: p.icon, prio: k.loai === 'cong' ? 6 : 4, full: k.ten, onClick: () => !di.on && moThe(p) }); });
    const ns = places.find((p) => p.name === 'Nhà sách'); if (ns) { const [x, z] = toWorld(318, 128); scene.addLabel('D6', { text: 'Nhà sách', icon: 'fa-book', prio: 3, pos: [x, 3.4, z], onClick: () => !di.on && moThe(ns) }); }
}
/* tìm theo mã điểm ("5"), mã phòng ("5_17") hoặc danh sách mã ("12.1,12.2") */
function theoMa(v) {
    if (!v) return null; const r = rooms.find((q) => q.code === v); if (r) return { place: r.place, room: r };
    const ds = String(v).split(',').map((s) => s.trim()), p = places.find((q) => q.nodes.some((n) => ds.includes(n) || ds.includes(n.split('.')[0]))); return p ? { place: p } : null;
}

/* =================== 7. KHỞI ĐỘNG =================== */
(async function () {
    const raw = await fetchMapData('../..');
    if (!raw) { $('kv-loading').innerHTML = '<strong>Chưa tải được dữ liệu bản đồ</strong><span>Kiểm tra kết nối mạng rồi tải lại trang.</span><button class="btn" onclick="location.reload()">Tải lại</button>'; return; }
    data = chuanHoa(raw); dungDanhSach();
    await Promise.race([document.fonts.load('800 40px Montserrat', 'HỌC VIỆN NGÂN HÀNG D1'), new Promise((r) => setTimeout(r, 2500))]);
    const opt = { onPick: bam };
    try { const { KhuonVien3D } = await import('./khuon-vien-3d.js'); scene = new KhuonVien3D($('kv-host'), $('kv-labels'), opt); } catch (e) {
        console.warn('Không dựng được 3D, chuyển sang bản đồ phẳng:', e); $('kv-host').textContent = ''; kv.classList.add('is-2d'); const { BanDoPhang } = await import('./ve-map.js'); scene = new BanDoPhang($('kv-host'), $('kv-labels'), opt);
    }
    window.khuonVien = scene; ganNhan(); ganSuKien();
    const q = new URLSearchParams(location.search), to = theoMa(q.get('to')), from = theoMa(q.get('from')), place = theoMa(q.get('place')); let daXem = false; try { daXem = !!sessionStorage.getItem('hvnh_kv_da_xem'); } catch (e) { /* bỏ qua */ }
    $('kv-loading').classList.add('is-done');
    if (to || from || place || daXem) {
        kv.dataset.mode = 'hero'; $('hero').hidden = true; roiHero(true); scene.intro();
        if (from) datDiem('from', from); if (to) datDiem('to', to); if (from && to) timDuong(); else if (place || to) moThe((place || to).place, (place || to).room);
    } else { khung(); scene.view('hero', 0); scene.xoay = true; scene.intro(); moHero(); }
})();
