/* =================================================================
   FILE: js/controllers/dangnhap.js
   MÔ TẢ: Gửi tài khoản và mật khẩu cho server kiểm tra (backend/auth.js)
   ================================================================= */
(function () {
    const form = document.getElementById('login-form');
    const errorEl = document.getElementById('login-error');
    const button = form.querySelector('button[type="submit"]');

    const lyDo = {
        'het-phien': 'Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục.',
        'mat-ket-noi': 'Không kết nối được máy chủ. Kiểm tra backend rồi thử lại.'
    }[new URLSearchParams(location.search).get('ly-do')];
    if (lyDo) errorEl.textContent = lyDo;

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        errorEl.textContent = '';
        button.disabled = true;
        try {
            const response = await fetch(`${API_ORIGIN}/api/auth/login`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: form.username.value, password: form.password.value })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                errorEl.textContent = data.error || 'Không đăng nhập được. Thử lại sau ít phút.';
                form.password.value = ''; form.password.focus();
                return;
            }
            setCurrentUser(data.user);
            location.href = 'admin/admin_map.html';
        } catch (error) {
            console.error('Lỗi đăng nhập:', error);
            errorEl.textContent = 'Không kết nối được máy chủ. Thử lại sau ít phút.';
        } finally { button.disabled = false; }
    });
})();
