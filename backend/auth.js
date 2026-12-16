/**
 * FILE: backend/auth.js
 * MÔ TẢ: Đăng nhập quản trị và chặn mọi yêu cầu thay đổi dữ liệu khi chưa đăng nhập.
 *
 * - Mật khẩu chỉ được kiểm tra ở server, không bao giờ gửi bảng accounts ra ngoài.
 * - Phiên đăng nhập là một mã ngẫu nhiên trong cookie HttpOnly (JavaScript trên trang không đọc được).
 * - Phiên lưu trong bộ nhớ: khởi động lại server thì phải đăng nhập lại. Chạy MỘT tiến trình Node
 *   (không dùng chế độ cluster), nếu không các tiến trình sẽ không biết phiên của nhau.
 */
const crypto = require('crypto');
const { promisify } = require('util');
const pool = require('./dbConfig');

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'hvnh_map_sid';
const ADMIN_ROLE = 'admin_web';
const SESSION_MS = 8 * 60 * 60 * 1000;      // phiên kéo dài 8 giờ
const WINDOW_MS = 15 * 60 * 1000;           // đếm số lần đăng nhập sai trong 15 phút
const MAX_FAIL_ACCOUNT = 5;                 // trên mỗi cặp địa chỉ IP + tài khoản
const MAX_FAIL_IP = 30;                     // trên mỗi địa chỉ IP

/* ---------- Mật khẩu ---------- */
async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const key = await scrypt(String(password), salt, 64);
    return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
const isHashed = (stored) => /^scrypt\$[^$]+\$[^$]+$/.test(String(stored ?? ''));

async function verifyPassword(password, stored) {
    if (isHashed(stored)) {
        const [, salt, key] = stored.split('$');
        const expected = Buffer.from(key, 'base64');
        const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length);
        return crypto.timingSafeEqual(actual, expected);
    }
    // Mật khẩu cũ lưu dạng chữ thường: vẫn cho đăng nhập cho tới khi chạy "npm run hash-passwords"
    if (stored === null || stored === undefined || String(stored).trim() === '') return false;
    const digest = (v) => crypto.createHash('sha256').update(String(v).trim()).digest();
    return crypto.timingSafeEqual(digest(password), digest(stored));
}

/* ---------- Bảng accounts: dò tên cột, giống cách trang đăng nhập cũ vẫn làm ---------- */
const COLUMN_NAMES = {
    username: ['username', 'user', 'taikhoan', 'email', 'account', 'account_name', 'ten'],
    password: ['password', 'pass', 'matkhau', 'pwd', 'password_hash'],
    role: ['acc_type', 'type', 'role'],
    display: ['name', 'fullname', 'ho_ten', 'display_name', 'ten']
};
let columnCache = null;
async function getAccountColumns() {
    if (columnCache) return columnCache;
    const [rows] = await pool.query('SHOW COLUMNS FROM accounts');
    const find = (names) => names.map((n) => rows.find((r) => r.Field.toLowerCase() === n)).find(Boolean) || null;
    const cols = Object.fromEntries(Object.entries(COLUMN_NAMES).map(([k, names]) => [k, find(names)]));
    for (const k of ['username', 'password', 'role']) {
        if (!cols[k]) throw new Error(`Bảng accounts không có cột "${k}" (đã tìm: ${COLUMN_NAMES[k].join(', ')})`);
    }
    columnCache = cols;
    return cols;
}

async function findAccount(username) {
    const c = await getAccountColumns();
    const [rows] = await pool.query('SELECT * FROM accounts WHERE ?? = ?', [c.username.Field, username]);
    // MySQL so sánh không phân biệt hoa thường, nên kiểm tra lại cho khớp chính xác
    const row = rows.find((r) => String(r[c.username.Field]).trim() === username);
    if (!row) return null;
    return {
        username,
        password: row[c.password.Field],
        role: String(row[c.role.Field] ?? '').trim(),
        displayName: String((c.display && row[c.display.Field]) || username).trim()
    };
}

/* ---------- Phiên đăng nhập ---------- */
const sessions = new Map();     // băm(mã phiên) -> { user, expires }
const failures = new Map();     // khóa -> { count, reset }
const keyOf = (token) => crypto.createHash('sha256').update(token).digest('hex');

setInterval(() => {
    const now = Date.now();
    sessions.forEach((s, k) => { if (s.expires <= now) sessions.delete(k); });
    failures.forEach((f, k) => { if (f.reset <= now) failures.delete(k); });
}, 10 * 60 * 1000).unref();

function readToken(req) {
    for (const part of String(req.headers.cookie || '').split(';')) {
        const i = part.indexOf('=');
        if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
    }
    return null;
}
function getSessionUser(req) {
    const token = readToken(req);
    const session = token && sessions.get(keyOf(token));
    if (!session) return null;
    if (session.expires <= Date.now()) { sessions.delete(keyOf(token)); return null; }
    return session.user;
}
function cookieOptions(req) {
    // Sau IIS, Node chỉ thấy http nên xem thêm Origin mà trình duyệt gửi
    const https = req.secure || String(req.headers.origin || '').startsWith('https://');
    return { httpOnly: true, sameSite: 'strict', secure: https, path: '/api' };
}

/* ---------- Nguồn được phép ---------- */
const allowedOrigins = String(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
function isAllowedOrigin(origin) {
    if (allowedOrigins.includes(origin)) return true;
    return process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
/* Chỉ các nguồn trên mới được gọi API từ tên miền khác (cùng tên miền thì không cần CORS) */
const corsOptions = {
    credentials: true,
    origin: (origin, done) => done(null, !!origin && isAllowedOrigin(origin))
};
/* Chống trang khác lợi dụng phiên của quản trị viên để gửi yêu cầu (CSRF) */
function isTrustedSource(req) {
    const { origin, host } = req.headers;
    if (!origin) return !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin';
    if (req.headers['sec-fetch-site'] === 'same-origin' || isAllowedOrigin(origin)) return true;
    try { return new URL(origin).host === host; } catch (e) { return false; }
}

/* ---------- Chặn mặc định ----------
   Mọi phương thức ngoài GET/HEAD/OPTIONS đều cần đăng nhập quản trị, kể cả route thêm sau này.
   Đặt trước các route và trước multer, nên ảnh của người chưa đăng nhập không được ghi xuống đĩa. */
function requireAdminForWrites(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (!isTrustedSource(req)) {
        return res.status(403).json({ error: 'Nguồn gọi không được phép. Thêm địa chỉ trang web vào ALLOWED_ORIGINS trong backend/.env.' });
    }
    const user = getSessionUser(req);
    if (!user || user.acc_type !== ADMIN_ROLE) return res.status(401).json({ error: 'Cần đăng nhập quản trị.' });
    req.user = user;
    next();
}

/* ---------- Giới hạn số lần đăng nhập sai ---------- */
const clientIp = (req) => String(req.ip || '').replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1'); // IIS gửi kèm cổng
function blockedFor(key, max) {
    const f = failures.get(key);
    return f && f.reset > Date.now() && f.count >= max ? Math.ceil((f.reset - Date.now()) / 1000) : 0;
}
function addFailure(key) {
    const f = failures.get(key);
    if (f && f.reset > Date.now()) f.count += 1; else failures.set(key, { count: 1, reset: Date.now() + WINDOW_MS });
}

const DUMMY = hashPassword(crypto.randomBytes(16).toString('hex'));

async function login(req, res) {
    try {
        if (!isTrustedSource(req)) return res.status(403).json({ error: 'Nguồn gọi không được phép. Thêm địa chỉ trang web vào ALLOWED_ORIGINS trong backend/.env.' });
        const { username: u, password: p } = req.body || {};
        if (typeof u !== 'string' || typeof p !== 'string' || !u.trim() || !p.trim() || u.length > 200 || p.length > 200) {
            return res.status(400).json({ error: 'Nhập tài khoản và mật khẩu.' });
        }
        const username = u.trim(), password = p.trim(), ip = clientIp(req), keys = [`ip|${ip}`, `tk|${ip}|${username.toLowerCase()}`];
        const wait = Math.max(blockedFor(keys[0], MAX_FAIL_IP), blockedFor(keys[1], MAX_FAIL_ACCOUNT));
        if (wait) {
            res.set('Retry-After', String(wait));
            return res.status(429).json({ error: `Đăng nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(wait / 60)} phút.` });
        }
        // Tính trước khi kiểm tra để nhiều yêu cầu gửi cùng lúc không lách được giới hạn
        keys.forEach(addFailure);
        const account = await findAccount(username);
        // Tài khoản không tồn tại vẫn chạy băm, để thời gian trả lời không lộ tên tài khoản nào có thật
        const ok = await verifyPassword(password, account ? account.password : await DUMMY);
        if (!account || !ok || account.role !== ADMIN_ROLE) return res.status(401).json({ error: 'Tài khoản hoặc mật khẩu không đúng.' });

        failures.delete(keys[1]);
        const ipFail = failures.get(keys[0]); if (ipFail) ipFail.count = Math.max(0, ipFail.count - 1);
        if (!isHashed(account.password)) console.warn(`[auth] Mật khẩu của "${username}" đang lưu dạng chữ thường. Chạy: npm run hash-passwords`);
        const old = readToken(req); if (old) sessions.delete(keyOf(old));
        const token = crypto.randomBytes(32).toString('base64url');
        const user = { username, displayName: account.displayName, acc_type: account.role };
        sessions.set(keyOf(token), { user, expires: Date.now() + SESSION_MS });
        res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_MS });
        res.json({ user });
    } catch (error) {
        console.error('Lỗi đăng nhập:', error);
        res.status(500).json({ error: 'Chưa kiểm tra được tài khoản. Thử lại sau ít phút.' });
    }
}

function logout(req, res) {
    const token = readToken(req);
    if (token && isTrustedSource(req)) sessions.delete(keyOf(token));
    res.clearCookie(COOKIE, cookieOptions(req));
    res.json({ message: 'Đã đăng xuất' });
}

function me(req, res) {
    res.set('Cache-Control', 'no-store');
    res.json({ user: getSessionUser(req) });
}

module.exports = { corsOptions, login, logout, me, requireAdminForWrites, hashPassword, isHashed, getAccountColumns };
