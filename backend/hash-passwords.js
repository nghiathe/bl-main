/**
 * FILE: backend/hash-passwords.js
 * MÔ TẢ: Băm các mật khẩu đang lưu dạng chữ thường trong bảng accounts. Chạy một lần:
 *          npm run hash-passwords -- --xem      (chỉ xem, không sửa gì)
 *          npm run hash-passwords               (thực hiện)
 *        Chạy lại nhiều lần cũng không sao: mật khẩu đã băm được bỏ qua. Mật khẩu đăng nhập không đổi.
 *        Nên sao lưu bảng accounts trước khi chạy.
 */
const pool = require('./dbConfig');
const { hashPassword, isHashed, getAccountColumns } = require('./auth');

(async () => {
    const chiXem = process.argv.includes('--xem');
    const { username, password } = await getAccountColumns();
    const [rows] = await pool.query('SELECT ?? AS u, ?? AS p FROM accounts', [username.Field, password.Field]);
    const todo = rows.filter((r) => r.p !== null && String(r.p).trim() !== '' && !isHashed(r.p));
    console.log(`${rows.length} tài khoản, ${todo.length} mật khẩu chưa băm.`);

    const len = (password.Type.match(/char\((\d+)\)/i) || [])[1];
    const canMoRong = !/text/i.test(password.Type) && !(len >= 160);
    if (canMoRong) console.log(`Cột ${password.Field} (${password.Type}) quá ngắn, cần mở rộng thành VARCHAR(255).`);
    if (chiXem || !todo.length) return;

    if (canMoRong) await pool.query(`ALTER TABLE accounts MODIFY ?? VARCHAR(255) ${password.Null === 'NO' ? 'NOT NULL' : 'NULL'}`, [password.Field]);
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        for (const r of todo) {
            const [kq] = await conn.query('UPDATE accounts SET ?? = ? WHERE ?? = ? AND ?? = ?', [password.Field, await hashPassword(String(r.p).trim()), username.Field, r.u, password.Field, r.p]);
            if (!kq.affectedRows) throw new Error(`Không cập nhật được tài khoản "${r.u}"`);
        }
        await conn.commit();
        console.log(`Đã băm ${todo.length} mật khẩu.`);
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally { conn.release(); }
})().catch((error) => { console.error('Không thực hiện được, dữ liệu giữ nguyên:', error.message); process.exitCode = 1; }).finally(() => pool.end());
