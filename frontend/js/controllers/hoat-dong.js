/* =================================================================
   FILE: js/controllers/hoat-dong.js
   MÔ TẢ: Danh sách hoạt động, lấy từ /api/activities
   ================================================================= */
const ITEMS_PER_PAGE = 6;
let allActivities = [];
let currentPage = 1;

const box = document.getElementById('activity-container');
const pager = document.getElementById('pagination-container');
const sortSelect = document.getElementById('sort-select');

function stateBox(icon, title, text, retry) {
    box.innerHTML = `<div class="state-box"><i class="fas ${icon}" aria-hidden="true"></i><strong>${title}</strong><p>${text}</p>${retry ? '<button type="button" class="btn">Tải lại</button>' : ''}</div>`;
    box.querySelector('button')?.addEventListener('click', initializeActivityPage);
}

async function initializeActivityPage() {
    box.innerHTML = '<div class="activity-card is-skeleton"></div>'.repeat(3);
    try {
        allActivities = await fetchActivities();
    } catch (error) {
        console.error('Lỗi tải hoạt động:', error);
        return stateBox('fa-plug-circle-xmark', 'Chưa tải được danh sách hoạt động', 'Máy chủ dữ liệu chưa phản hồi. Thử lại sau ít phút.', true);
    }
    if (!allActivities.length) return stateBox('fa-calendar', 'Chưa có hoạt động nào', 'Hoạt động mới sẽ hiện ở đây ngay khi được đăng.');
    document.querySelector('.sort').hidden = allActivities.length < 2;
    renderPage();
}

/* Thời gian nằm ở cột Time (trước đây đọc nhầm cột "ngay" nên sắp xếp không có tác dụng) */
const timeOf = (a) => { const t = new Date(a.Time).getTime(); return Number.isNaN(t) ? 0 : t; };

function renderPage() {
    const dir = sortSelect.value === 'oldest' ? 1 : -1;
    const sorted = [...allActivities].sort((a, b) => dir * (timeOf(a) - timeOf(b)));
    const total = Math.ceil(sorted.length / ITEMS_PER_PAGE);
    currentPage = Math.min(Math.max(1, currentPage), total);
    box.innerHTML = sorted.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).map(cardHTML).join('');
    box.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.remove()));
    watchReveal(box);
    renderPager(total);
}

function cardHTML(a) {
    const src = a.Anh ? (/^(https?:|\/)/.test(a.Anh) ? a.Anh : `../assets/images/pages/hoat-dong/${encodeURIComponent(a.Anh)}`) : '';
    const place = [a.Phong && `Phòng ${a.Phong}`, a.tenToa].filter(Boolean).join(', ');
    return `
        <article class="activity-card reveal">
            <div class="activity-img"><i class="fas fa-calendar-day" aria-hidden="true"></i>${src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy">` : ''}</div>
            <div class="activity-content">
                <p class="activity-date">${escapeHtml(formatDate(a.Time))}</p>
                <h2>${escapeHtml(a.THD || 'Hoạt động')}</h2>
                ${place ? `<p class="activity-place"><i class="fas fa-location-dot" aria-hidden="true"></i>${escapeHtml(place)}</p>` : ''}
                <p class="activity-desc">${escapeHtml(a.MoTa || '')}</p>
                ${a.Toa ? `<a class="btn" href="ban-do/tim-duong.html?to=${encodeURIComponent(a.Toa)}">Xem trên bản đồ</a>` : ''}
            </div>
        </article>`;
}

function renderPager(total) {
    pager.hidden = total <= 1; pager.textContent = '';
    if (total <= 1) return;
    const add = (label, page, o = {}) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = label; b.disabled = !!o.off;
        if (o.now) b.setAttribute('aria-current', 'page');
        b.addEventListener('click', () => { currentPage = page; renderPage(); window.scrollTo({ top: 0, behavior: 'smooth' }); }); pager.append(b);
    };
    add('Trước', currentPage - 1, { off: currentPage === 1 });
    for (let i = 1; i <= total; i++) add(String(i), i, { now: i === currentPage });
    add('Sau', currentPage + 1, { off: currentPage === total });
}

function formatDate(value) {
    const d = new Date(value);
    if (!value || Number.isNaN(d.getTime())) return value || 'Chưa có thời gian';
    return d.toLocaleString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

sortSelect.addEventListener('change', () => { currentPage = 1; renderPage(); });
initializeActivityPage();
