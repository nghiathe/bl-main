/* =================================================================
   FILE: js/common.js
   MÔ TẢ: Địa chỉ API, giao diện sáng/tối, header, footer, hiệu ứng dùng chung.
          Nạp file này đầu tiên ở mọi trang.
   ================================================================= */

/* Địa chỉ backend.
   - Chạy thử trên máy (Live Server...): gọi cổng 3000 trên đúng tên máy đang mở trang
     (localhost và 127.0.0.1 bị coi là hai nơi khác nhau, lẫn lộn thì trình duyệt không gửi cookie đăng nhập)
   - Trên server thật: gọi cùng tên miền (/api/...), cần reverse proxy /api về Node cổng 3000
   - Muốn chỉ định khác: đặt window.HVNH_API_ORIGIN trước khi nạp file này */
const API_ORIGIN = window.HVNH_API_ORIGIN
    ?? (['localhost', '127.0.0.1'].includes(location.hostname) && location.port !== '3000' ? `http://${location.hostname}:3000` : '');

const WEB_GOC = 'https://phongtruyenthong.hvnh.edu.vn/';

/* ---------- Sáng / tối ---------- */
document.documentElement.classList.add('js');
function setTheme(theme, save = true) {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    if (save) { try { localStorage.setItem('hvnh_theme', theme); } catch (e) { /* trình duyệt chặn lưu trữ */ } }
    document.querySelectorAll('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === theme)));
    document.dispatchEvent(new CustomEvent('hvnh:theme', { detail: theme }));
}
(function () { let t = null; try { t = localStorage.getItem('hvnh_theme'); } catch (e) { /* bỏ qua */ } setTheme(t || 'light', false); })();

/* ---------- Tài khoản quản trị ----------
   Quyền thật nằm ở server (cookie phiên, xem backend/auth.js). Bản ghi trong localStorage chỉ để
   hiện tên và mục "Quản trị" trên menu, sửa nó không cho thêm quyền gì. */
function getCurrentUser() {
    try { return JSON.parse(localStorage.getItem('hvnh_current_user')); } catch (error) { return null; }
}
function setCurrentUser(user) { localStorage.setItem('hvnh_current_user', JSON.stringify(user)); }
function clearCurrentUser() { localStorage.removeItem('hvnh_current_user'); }

function toLogin(reason) {
    clearCurrentUser();
    location.href = `../dangnhap.html${reason ? `?ly-do=${reason}` : ''}`;
    return new Promise(() => {}); // trang đang chuyển đi, không chạy tiếp phần phía sau
}
/* Gọi API có kèm phiên đăng nhập, dùng cho thêm/sửa/xóa. Hết phiên thì đưa về trang đăng nhập. */
async function apiFetch(url, options = {}) {
    const response = await fetch(url, { credentials: 'include', ...options });
    return response.status === 401 ? toLogin('het-phien') : response;
}
/* Đặt ở đầu mỗi trang quản trị: hỏi server xem còn đăng nhập không */
async function requireAdminPage() {
    let user = null;
    try {
        const response = await fetch(`${API_ORIGIN}/api/auth/me`, { credentials: 'include' });
        if (!response.ok) throw new Error(`Lỗi HTTP ${response.status}`);
        user = (await response.json()).user;
    } catch (error) {
        console.error('Không hỏi được phiên đăng nhập:', error);
        return toLogin('mat-ket-noi');
    }
    if (!user || user.acc_type !== 'admin_web') return toLogin(getCurrentUser() ? 'het-phien' : '');
    setCurrentUser(user);
    return user;
}
async function logout() {
    try { await fetch(`${API_ORIGIN}/api/auth/logout`, { method: 'POST', credentials: 'include' }); } catch (error) {
        alert('Chưa đăng xuất được vì không kết nối được máy chủ. Thử lại sau.'); return;
    }
    clearCurrentUser(); location.reload();
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- Header ---------- */
const logoHTML = (root) => `
    <a class="site-logo" href="${root}/pages/ban-do/tim-duong.html" aria-label="Bản đồ số Học viện Ngân hàng">
        <img class="logo-sang" src="${root}/assets/images/common/logo-sang.webp" alt="" width="119" height="46">
        <img class="logo-toi" src="${root}/assets/images/common/logo-toi.webp" alt="" width="119" height="46">
    </a>`;

function loadHeader(rootPath, activePage) {
    const user = getCurrentUser();
    const isAdmin = user && user.acc_type === 'admin_web';
    const link = (key, href, text) => `<a href="${href}"${activePage === key ? ' aria-current="page"' : ''}>${text}</a>`;
    document.body.insertAdjacentHTML('afterbegin', `
    <a class="skip-link" href="#noi-dung">Tới nội dung chính</a>
    <header class="site-header">
        <div class="site-header__in">
            ${logoHTML(rootPath)}
            <nav class="site-nav" id="site-nav" aria-label="Menu chính">
                ${link('ban-do', `${rootPath}/pages/ban-do/tim-duong.html`, 'Bản đồ')}
                ${link('hoat-dong', `${rootPath}/pages/hoat-dong.html`, 'Hoạt động')}
                ${isAdmin ? link('admin', `${rootPath}/pages/admin/admin_map.html`, 'Quản trị') : ''}
                <a href="${WEB_GOC}"><i class="fas fa-vr-cardboard" aria-hidden="true"></i>Phòng truyền thống 360°</a>
            </nav>
            ${user ? `<div class="header-user"><span>${escapeHtml(user.displayName || user.username)}</span><button type="button" class="btn" id="logout-button">Đăng xuất</button></div>` : ''}
            <div class="theme-pill" role="group" aria-label="Giao diện sáng hoặc tối">
                <button type="button" data-theme-set="light" aria-label="Giao diện sáng" title="Giao diện sáng"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg></button>
                <button type="button" data-theme-set="dark" aria-label="Giao diện tối" title="Giao diện tối"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg></button>
            </div>
            <button type="button" class="menu-toggle" aria-label="Mở menu" aria-expanded="false" aria-controls="site-nav"><i class="fas fa-bars" aria-hidden="true"></i></button>
        </div>
    </header>`);

    document.querySelectorAll('[data-theme-set]').forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.themeSet)));
    setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light', false);
    document.getElementById('logout-button')?.addEventListener('click', logout);

    const nav = document.getElementById('site-nav'), btn = document.querySelector('.menu-toggle');
    const toggle = (open) => {
        nav.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', String(open)); btn.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
        btn.firstElementChild.className = `fas ${open ? 'fa-times' : 'fa-bars'}`;
    };
    btn.addEventListener('click', () => toggle(!nav.classList.contains('is-open')));
    document.addEventListener('click', (e) => { if (!nav.contains(e.target) && !btn.contains(e.target)) toggle(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
}

/* ---------- Footer ---------- */
function loadFooter(rootPath) {
    document.body.insertAdjacentHTML('beforeend', `
    <footer class="site-footer">
        <div class="wrap site-footer__in">
            <div>
                ${logoHTML(rootPath)}
                <p>Bản đồ số và chỉ dẫn khuôn viên Học viện Ngân hàng, thuộc Phòng truyền thống ảo.</p>
                <div class="social">
                    <a href="https://www.facebook.com/hocviennganhang1961" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><i class="fab fa-facebook-f" aria-hidden="true"></i></a>
                    <a href="https://www.youtube.com/@bav.1961" target="_blank" rel="noopener noreferrer" aria-label="YouTube"><i class="fab fa-youtube" aria-hidden="true"></i></a>
                </div>
            </div>
            <div>
                <h2>Nền tảng</h2>
                <ul>
                    <li><a href="${rootPath}/pages/ban-do/tim-duong.html">Bản đồ</a></li>
                    <li><a href="${rootPath}/pages/hoat-dong.html">Hoạt động</a></li>
                    <li><a href="${WEB_GOC}">Phòng truyền thống 360°</a></li>
                    <li><a href="https://www.hvnh.edu.vn/" target="_blank" rel="noopener noreferrer">Cổng thông tin Học viện</a></li>
                </ul>
            </div>
            <div>
                <h2>Vị trí</h2>
                <ul>
                    <li>12 Chùa Bộc, phường Kim Liên, Hà Nội</li>
                    <li><a href="tel:+842435726384">(+84) 24 35 726 384</a></li>
                    <li><a href="mailto:truyenthong@hvnh.edu.vn">truyenthong@hvnh.edu.vn</a></li>
                </ul>
            </div>
        </div>
        <div class="wrap site-footer__end">© Học viện Ngân hàng. Bảo lưu mọi quyền.</div>
    </footer>
    <button type="button" class="scroll-top" aria-label="Lên đầu trang">↑</button>`);

    const up = document.querySelector('.scroll-top');
    up.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    addEventListener('scroll', () => up.classList.toggle('is-on', scrollY > 420), { passive: true });
}

/* ---------- Hiện dần khi cuộn tới (phần tử có class "reveal") ---------- */
const revealObserver = 'IntersectionObserver' in window ? new IntersectionObserver((list) => {
    list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealObserver.unobserve(e.target); } });
}, { rootMargin: '0px 0px -6% 0px' }) : null;
function watchReveal(root = document) {
    root.querySelectorAll('.reveal:not(.is-in)').forEach((el, i) => {
        if (!revealObserver) { el.classList.add('is-in'); return; }
        el.style.transitionDelay = `${Math.min(i, 5) * 70}ms`; revealObserver.observe(el);
    });
}
document.addEventListener('DOMContentLoaded', () => watchReveal());
