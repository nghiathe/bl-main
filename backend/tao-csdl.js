/**
 * FILE: backend/tao-csdl.js
 * MÔ TẢ: Dựng CSDL bản đồ từ frontend/data/map-data.json. Chạy một lần trên máy chủ:
 *          node tao-csdl.js              (tạo CSDL, tài khoản MySQL trong .env và tài khoản quản trị)
 *          node tao-csdl.js --quan-tri   (chỉ thêm tài khoản quản trị hoặc đặt lại mật khẩu)
 *        Không ghi đè: CSDL đã có sẵn thì dừng lại. Mật khẩu gõ vào không hiện và không lưu ra file.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const { DB_HOST = 'localhost', DB_USER, DB_PASS, DB_NAME } = process.env;
const CONG = Number(process.env.DB_PORT) || 3306;
const TOI_THIEU = 10;

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let cauAn = null;      // khác null: đang gõ mật khẩu, chỉ hiện câu hỏi, không hiện ký tự
const ghi = rl._writeToOutput.bind(rl);
rl._writeToOutput = (s) => { if (cauAn === null) ghi(s); else if (String(s).startsWith(cauAn)) ghi(cauAn); };
rl.on('SIGINT', () => { console.log('\nĐã hủy.'); process.exit(1); });
const hoi = (cau, an = false) => new Promise((xong) => {
    rl.question(cau, (tl) => { cauAn = null; if (an) process.stdout.write('\n'); xong(tl); });
    if (an) cauAn = cau;
});

async function hoiQuanTri() {
    console.log('\nTài khoản quản trị trang bản đồ (bạn tự đặt):');
    let ten = '', mk = '';
    while (!/^[A-Za-z0-9._@-]{3,50}$/.test(ten)) ten = (await hoi('  Tên đăng nhập (3-50 ký tự, không dấu): ')).trim();
    for (;;) {
        mk = (await hoi(`  Mật khẩu (ít nhất ${TOI_THIEU} ký tự, gõ sẽ không hiện): `, true)).trim();
        if (mk.length < TOI_THIEU) { console.log('  Mật khẩu quá ngắn.'); continue; }
        if (mk === (await hoi('  Gõ lại mật khẩu: ', true)).trim()) return { ten, mk };
        console.log('  Hai lần gõ không khớp.');
    }
}

const BANG = [
    `CREATE TABLE Nodes (
        id VARCHAR(20) NOT NULL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        pos_x DOUBLE NOT NULL,
        pos_y DOUBLE NOT NULL,
        node_type VARCHAR(20) NOT NULL)`,
    `CREATE TABLE Edges (
        from_node_id VARCHAR(20) NOT NULL,
        to_node_id VARCHAR(20) NOT NULL,
        type INT NOT NULL DEFAULT 1,
        PRIMARY KEY (from_node_id, to_node_id),
        FOREIGN KEY (from_node_id) REFERENCES Nodes(id) ON UPDATE CASCADE ON DELETE CASCADE,
        FOREIGN KEY (to_node_id) REFERENCES Nodes(id) ON UPDATE CASCADE ON DELETE CASCADE)`,
    `CREATE TABLE TurnRules (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        from_node VARCHAR(20) NOT NULL,
        via_node VARCHAR(20) NOT NULL,
        to_node VARCHAR(20) NOT NULL,
        turn_direction VARCHAR(50) NOT NULL,
        KEY (from_node, via_node, to_node))`,
    `CREATE TABLE Locations (
        location_code VARCHAR(50) NOT NULL PRIMARY KEY,
        node_id VARCHAR(20) NULL,
        building VARCHAR(255) NULL,
        specific_location VARCHAR(255) NULL,
        floor VARCHAR(50) NULL,
        description TEXT NULL,
        type VARCHAR(10) NULL DEFAULT '1',
        image VARCHAR(255) NULL,
        KEY (node_id))`,
    `CREATE SQL SECURITY INVOKER VIEW view_locations_sorted AS
        SELECT location_code, node_id, building, specific_location, floor, description, type, image FROM Locations`,
    `CREATE TABLE hoatdong (
        MHD VARCHAR(50) NOT NULL PRIMARY KEY,
        THD VARCHAR(255) NOT NULL,
        Time DATETIME NULL,
        Phong VARCHAR(150) NULL,
        Toa VARCHAR(20) NULL,
        MoTa TEXT NULL,
        Anh VARCHAR(255) NULL)`,
    `CREATE TABLE tintuc (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        tieuDe VARCHAR(255) NULL,
        ngay VARCHAR(50) NULL,
        anhDaiDien VARCHAR(255) NULL,
        noiDung MEDIUMTEXT NULL,
        ${Array.from({ length: 20 }, (_, i) => `ct${i + 1} TEXT NULL, img${i + 1} VARCHAR(255) NULL`).join(', ')})`,
    `CREATE TABLE accounts (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        acc_type VARCHAR(30) NOT NULL,
        name VARCHAR(150) NULL)`
];

async function luuQuanTri(db, { ten, mk }) {
    const { hashPassword } = require('./auth');
    await db.query(
        `INSERT INTO accounts (username, password, acc_type, name) VALUES (?, ?, 'admin_web', ?)
         ON DUPLICATE KEY UPDATE password = VALUES(password), acc_type = 'admin_web'`,
        [ten, await hashPassword(mk), ten]);
    console.log(`Đã lưu tài khoản quản trị "${ten}".`);
}

const noiBangApp = () => mysql.createConnection({ host: DB_HOST, port: CONG, user: DB_USER, password: DB_PASS, database: DB_NAME });

async function main() {
    if (!DB_USER || !DB_PASS || !DB_NAME) throw new Error('Thiếu DB_USER, DB_PASS hoặc DB_NAME trong file .env');

    if (process.argv.includes('--quan-tri')) {
        const db = await noiBangApp();
        try { await luuQuanTri(db, await hoiQuanTri()); } finally { await db.end(); }
        return;
    }

    const d = JSON.parse(fs.readFileSync(path.join(__dirname, '../frontend/data/map-data.json'), 'utf8'));
    const mkRoot = process.env.DB_ROOT_PASS || await hoi('Mật khẩu root MySQL của máy chủ này (gõ sẽ không hiện): ', true);
    const root = await mysql.createConnection({ host: DB_HOST, port: CONG, user: 'root', password: mkRoot, charset: 'utf8mb4', allowPublicKeyRetrieval: true });
    let vuaTao = false;
    try {
        const [co] = await root.query('SELECT 1 FROM information_schema.schemata WHERE schema_name = ?', [DB_NAME]);
        if (co.length) throw new Error(`CSDL "${DB_NAME}" đã tồn tại, không ghi đè.`);
        const quanTri = await hoiQuanTri();

        await root.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [DB_NAME]);
        vuaTao = true;
        await root.query('USE ??', [DB_NAME]);
        for (const sql of BANG) await root.query(sql);

        await root.beginTransaction();
        const them = (bang, cot, hang) => root.query('INSERT INTO ?? (??) VALUES ?', [bang, cot, hang]);
        await them('Nodes', ['id', 'name', 'pos_x', 'pos_y', 'node_type'], d.nodes.map((n) => [n.id, n.name, n.pos_x, n.pos_y, n.node_type]));
        await them('Edges', ['from_node_id', 'to_node_id', 'type'], d.edges.map((e) => [e.from_node, e.to_node, e.type]));
        await them('TurnRules', ['from_node', 'via_node', 'to_node', 'turn_direction'], d.turnRules.map((r) => [r.from_node, r.via_node, r.to_node, r.turn_direction]));
        await them('Locations', ['location_code', 'node_id', 'building', 'specific_location', 'floor', 'description', 'type', 'image'],
            d.locations.map((l) => [l.location_code, l.node_id, l.building, l.specific_location, l.floor, l.description, l.type, l.image]));
        await luuQuanTri(root, quanTri);
        await root.commit();

        if (DB_USER !== 'root') {
            for (const may of ['localhost', '127.0.0.1', '::1']) {
                await root.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED WITH mysql_native_password BY ?', [DB_USER, may, DB_PASS]);
                await root.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ??.* TO ?@?', [DB_NAME, DB_USER, may]);
            }
        }
        const app = await noiBangApp();
        for (const bang of ['Nodes', 'Edges', 'TurnRules', 'view_locations_sorted', 'hoatdong', 'accounts']) {
            const [[{ n }]] = await app.query('SELECT COUNT(*) AS n FROM ??', [bang]);
            console.log(`  ${bang}: ${n} dòng`);
        }
        await app.end();
        console.log(`\nXONG. Đã dựng CSDL "${DB_NAME}".`);
    } catch (error) {
        if (vuaTao) { await root.query('DROP DATABASE ??', [DB_NAME]); console.error('Đã gỡ CSDL tạo dở để chạy lại được.'); }
        throw error;
    } finally { await root.end(); }
}

main().catch((error) => { console.error('\nKhông thực hiện được:', error.message); process.exitCode = 1; })
    .finally(() => { rl.close(); require('./dbConfig').end(); });
