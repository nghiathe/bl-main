/**
 * FILE: backend/cap-nhat-e3.js
 * MÔ TẢ: Cập nhật CSDL bản đồ đang chạy:
 *          - thêm nhà E3 (Văn phòng đoàn), đổi tên điểm 17 thành Tòa A3
 *          - chuyển Văn phòng đoàn Hội sinh viên từ Căng tin sang E3
 *          - dời hai điểm cửa Hội trường D1 cho khớp mô hình mới
 *          node cap-nhat-e3.js
 *        Chạy lại nhiều lần không sao. Có lỗi giữa chừng thì không thay đổi gì.
 */
require('dotenv').config({ path: require('path').join(__dirname, '.env'), quiet: true });
const pool = require('./dbConfig');

const E3 = ['32', 'Văn phòng đoàn', 87.7, 43.2, 'red'];
const TEN_CU = 'Văn phòng đoàn A3', TEN_MOI = 'Tòa A3';

async function main() {
    const db = await pool.getConnection();
    try {
        await db.beginTransaction();
        const [[cu]] = await db.query('SELECT name FROM Nodes WHERE id = ?', [E3[0]]);
        if (cu && cu.name !== E3[1]) throw new Error(`Mã điểm ${E3[0]} đang dùng cho "${cu.name}".`);
        if (!cu) await db.query('INSERT INTO Nodes (id, name, pos_x, pos_y, node_type) VALUES (?)', [E3]);
        await db.query('INSERT IGNORE INTO Edges (from_node_id, to_node_id, type) VALUES ?', [[['F19', E3[0], 1], [E3[0], 'F19', 1]]]);
        await db.query('UPDATE Nodes SET name = ? WHERE id = ? AND name = ?', [TEN_MOI, '17', TEN_CU]);
        const [phong] = await db.query('UPDATE Locations SET building = ? WHERE building = ?', [TEN_MOI, TEN_CU]);
        const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM Edges WHERE ? IN (from_node_id, to_node_id)', [E3[0]]);
        if (n !== 2) throw new Error('Chưa nối được đường vào E3 (thiếu điểm F19).');
        const [hsv] = await db.query(
            "UPDATE Locations SET location_code = '32_2', node_id = ?, building = ?, floor = 'none', image = NULL WHERE location_code = '26_5' AND specific_location = 'Văn phòng đoàn Hội sinh viên'", [E3[0], E3[1]]);
        for (const [id, cuX, moiX] of [['12.2', 42.5, 39.4], ['12.1', 57, 65.1]]) await db.query('UPDATE Nodes SET pos_x = ? WHERE id = ? AND ABS(pos_x - ?) < 0.01', [moiX, id, cuX]);
        await db.commit();
        console.log(cu ? 'Nhà E3 đã có từ trước.' : 'Đã thêm nhà E3 (Văn phòng đoàn).');
        if (hsv.affectedRows) console.log('Đã chuyển Văn phòng đoàn Hội sinh viên sang E3.');
        const [ds] = await db.query('SELECT id, name FROM Nodes WHERE id IN (?)', [['17', E3[0]]]);
        ds.forEach((d) => console.log(`  ${d.id}: ${d.name}`));
        if (phong.affectedRows) console.log(`  ${phong.affectedRows} địa điểm bên trong đã đổi sang "${TEN_MOI}". Nếu là phòng của Đoàn thì vào trang quản trị chuyển sang "${E3[1]}".`);
    } catch (error) { await db.rollback(); throw error; } finally { db.release(); }
}

main().catch((error) => { console.error('Không cập nhật được:', error.message); process.exitCode = 1; }).finally(() => pool.end());
