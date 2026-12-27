/* =================================================================
   FILE: js/data/khuon-vien.js
   MÔ TẢ: Cấu hình khuôn viên cho bản đồ 3D.

   MUỐN SỬA SỐ TẦNG: đổi "tang" của tòa tương ứng rồi lưu, không cần sửa chỗ khác.

   - rect:  [x, y, rộng, sâu] lấy đúng theo sơ đồ mapfinal.drawio.svg (1120 x 1760)
   - nodes: các mã điểm (Nodes.id) trong database thuộc về tòa này
   - nhan:  chữ ngắn hiện trên bản đồ khi nhìn từ xa
   - moTa:  dòng mô tả thay cho số tầng (không bắt buộc)
   ================================================================= */

export const MAP_W = 1120;
export const MAP_H = 1760;

export const TOA_NHA = [
    { id: 'A1', ten: 'Tòa A1', nhan: 'A1', nodes: ['4'], tang: 3, rect: [360, 881, 480, 80] },
    { id: 'A2', ten: 'Tòa A2', nhan: 'A2', nodes: ['5'], tang: 7, rect: [440, 761, 360, 120] },
    { id: 'A3', ten: 'Tòa A3', nhan: 'A3', nodes: ['17'], tang: 2, rect: [840, 821, 80, 220] },
    { id: 'B1', ten: 'Tòa B1', nhan: 'B1', nodes: ['2'], tang: 3, rect: [240, 1081, 160, 280] },
    { id: 'B2', ten: 'Tòa thực hành B2', nhan: 'B2', nodes: ['6'], tang: 5, rect: [0, 881, 320, 80] },
    { id: 'B3', ten: 'Thư viện', nhan: 'Thư viện', nodes: ['7'], tang: 7, rect: [0, 801, 100, 80] },
    { id: 'C1', ten: 'Kí túc xá C1', nhan: 'C1', nodes: ['16'], tang: 4, rect: [1040, 601, 80, 160] },
    { id: 'C2', ten: 'Kí túc xá C2', nhan: 'C2', nodes: ['14.1', '14.2'], tang: 4, rect: [840, 601, 80, 160] },
    { id: 'C3', ten: 'Kí túc xá C3', nhan: 'C3', nodes: ['8.1', '8.2'], tang: 4, rect: [200, 601, 120, 200] },
    { id: 'C4', ten: 'Kí túc xá C4', nhan: 'C4', nodes: ['9'], tang: 4, rect: [0, 601, 120, 200] },
    { id: 'D1', ten: 'Hội trường D1', nhan: 'D1', nodes: ['12.1', '12.2'], tang: 2, rect: [370, 361, 430, 200] },
    { id: 'D2', ten: 'Tòa D2', nhan: 'D2', nodes: ['11'], tang: 9, rect: [80, 361, 160, 120] },
    { id: 'D3', ten: 'Tòa D3', nhan: 'D3', nodes: ['19'], tang: 6, rect: [960, 361, 160, 160] },
    { id: 'D4', ten: 'Tòa D4', nhan: 'D4', nodes: ['23'], tang: 3, rect: [360, 161, 80, 160] },
    { id: 'D5', ten: 'Tòa D5', nhan: 'D5', nodes: ['22'], tang: 3, rect: [680, 161, 80, 160] },
    // Nhà sách nằm trong tòa D6 (tầng 1, đầu phía tây) nên dùng chung một khối
    { id: 'D6', ten: 'Tòa D6', nhan: 'D6', nodes: ['24', '25'], tang: 5, rect: [280, 1, 480, 120] },
    { id: 'E2', ten: 'Căng tin', nhan: 'Căng tin', nodes: ['26'], tang: 3, rect: [0, 41, 240, 80] },
    // nằm cuối sân giữa C1 và C2
    { id: 'E3', ten: 'Văn phòng đoàn', nhan: 'E3', nodes: ['32'], tang: 2, moTa: 'Nhà E3, 2 tầng', rect: [928, 768, 110, 40] },
    // 1 tầng nhưng trần cao bằng tòa 2 tầng
    { id: 'GYM', ten: 'Nhà thể chất', nhan: 'Nhà thể chất', nodes: ['27'], tang: 1, caoBang: 2, rect: [0, 161, 160, 160] },
    { id: 'BV', ten: 'Phòng bảo vệ', nhan: 'Bảo vệ', nodes: ['29'], tang: 1, rect: [240, 1041, 160, 40] }
];

/* Khu vực không phải tòa nhà nhưng vẫn bấm được */
export const KHU_VUC = [
    { id: 'G1', ten: 'Cổng ngoài', nodes: ['1.1', '1.2'], loai: 'cong', rect: [400, 1681, 360, 40] },
    { id: 'G2', ten: 'Cổng trong', nodes: ['3'], loai: 'cong', rect: [400, 1041, 360, 40] },
    { id: 'G3', ten: 'Cổng sau', nodes: ['15'], loai: 'cong', rect: [1050, 561, 70, 40] },
    { id: 'P1', ten: 'Trạm gửi xe 1', nodes: ['10'], loai: 'xe', rect: [190, 561, 50, 40] },
    { id: 'P2', ten: 'Trạm gửi xe 2', nodes: ['13'], loai: 'xe', rect: [800, 381, 40, 40] },
    { id: 'P3', ten: 'Trạm gửi xe 3', nodes: ['28'], loai: 'xe', rect: [200, 321, 40, 40] },
    { id: 'S1', ten: 'Sân bóng', nodes: ['21'], loai: 'san', rect: [960, 1, 160, 220] },
    { id: 'S2', ten: 'Sân pickleball', nodes: ['20'], loai: 'san', rect: [800, 1, 160, 260] },
    { id: 'S3', ten: 'Sân thể dục', nodes: ['18'], loai: 'san', rect: [840, 361, 120, 160] },
    { id: 'K1', ten: 'Khuôn viên trong', nodes: ['30'], loai: 'vuon', rect: [480, 161, 160, 160], tam: [560, 241] },
    { id: 'K2', ten: 'Khuôn viên ngoài', nodes: ['31'], loai: 'vuon', rect: [370, 601, 430, 160], tam: [585, 681] }
];

/* Sơ đồ (px) -> toạ độ 3D. 10px = 1 đơn vị, gốc toạ độ ở giữa sơ đồ */
export const toWorld = (px, py) => [(px - MAP_W / 2) / 10, (py - MAP_H / 2) / 10];
