const API_BASE = `${API_ORIGIN}/api`; // khai báo địa chỉ trong js/common.js
let allLocations = []; // Biến lưu trữ cục bộ để truy xuất dữ liệu khi nhấn "Sửa"
let selectedImageFile = null;
let isImageRemoved = false; // Theo dõi việc xóa ảnh hiện tại
let buildingNodeMap = {}; // Map từ building -> node_id tự động
let editingOriginalCode = null; // Lưu mã gốc khi đang chỉnh sửa
let pendingChanges = []; // Danh sách thay đổi đang chờ lưu

document.addEventListener('DOMContentLoaded', async function () {
    // Kiểm tra quyền truy cập (Người dùng phải đăng nhập và là admin_web)
    await requireAdminPage();

    await loadLocationList();
    initImageUpload();

    const buildingSelect = document.getElementById('edit-building');
    if (buildingSelect) {
        buildingSelect.addEventListener('change', function () {
            updateSelectedNodeId(this.value);
        });
    }

    // Gắn sự kiện cho Form lưu địa điểm
    const editForm = document.getElementById('edit-location-form');
    if (editForm) editForm.addEventListener('submit', saveLocation);

    // Gắn sự kiện cho nút Thêm địa điểm mới (nếu có trong HTML)
    const addBtn = document.getElementById('btn-add-location');
    if (addBtn) addBtn.addEventListener('click', openAddModal);

    // Gán sự kiện cho nút Lưu thay đổi đã có sẵn trong HTML
    const batchSaveBtn = document.getElementById('btn-save-batch');
    if (batchSaveBtn) {
        batchSaveBtn.onclick = openConfirmChangesModal;
        updateBatchBtnUI(); // Cập nhật trạng thái ban đầu
    }

    // Gắn sự kiện cho các nút đóng Modal
    const closeButtons = document.querySelectorAll('.btn-close-modal, .btn-cancel');
    closeButtons.forEach(btn => btn.addEventListener('click', closeEditModal));

    // Khởi tạo Modal xác nhận thay đổi (Batch Confirm Modal)
    initBatchConfirmModal();

    // Đóng modal khi click ra ngoài vùng overlay
    const editModal = document.getElementById('edit-modal');
    if (editModal) editModal.addEventListener('click', (e) => { if (e.target === editModal) closeEditModal(); });
    
    const confirmModal = document.getElementById('batch-confirm-modal');
    if (confirmModal) confirmModal.addEventListener('click', (e) => { if (e.target === confirmModal) closeConfirmModal(); });
});

/* ========================================================
   LƯU THAY ĐỔI
   Ẩn/hiện, đổi thứ tự và xóa được ghi vào danh sách chờ (pendingChanges), chỉ gửi lên
   server khi bấm "Lưu thay đổi". Thêm và sửa thông tin trong biểu mẫu thì lưu ngay.
======================================================== */
let isSaving = false;

function initBatchConfirmModal() {
    if (document.getElementById('batch-confirm-modal')) return;
    document.body.insertAdjacentHTML('beforeend', `
        <div id="batch-confirm-modal" class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="batch-title">
            <div class="modal-content">
                <h3 id="batch-title">Lưu các thay đổi này?</h3>
                <div id="change-list-display" class="change-list-container"></div>
                <p id="batch-error" class="batch-error" role="alert"></p>
                <div class="modal-actions">
                    <button type="button" id="btn-discard" onclick="discardChanges()">Bỏ hết thay đổi</button>
                    <button type="button" onclick="closeConfirmModal()">Để sau</button>
                    <button type="button" id="btn-execute-save" class="btn-save-all" onclick="executeBatchSave()">Lưu</button>
                </div>
            </div>
        </div>`);
}

function renderChangeList() {
    const meta = { DELETE: ['fa-trash', 'Xóa'], SWAP: ['fa-arrow-down-up-across-line', 'Thứ tự'], UPDATE_STATUS: ['fa-eye', 'Hiển thị'] };
    document.getElementById('change-list-display').innerHTML = pendingChanges.map((c) => `
        <div class="change-item"><i class="fas ${meta[c.type][0]}" aria-hidden="true"></i><span class="action-tag">${meta[c.type][1]}</span><span>${escapeHtml(c.description)}</span></div>`).join('');
}

function openConfirmChangesModal() {
    if (!pendingChanges.length) return;
    renderChangeList();
    document.getElementById('batch-error').textContent = '';
    document.getElementById('batch-confirm-modal').style.display = 'flex';
    document.getElementById('btn-execute-save').focus();
}

function closeConfirmModal() {
    if (!isSaving) document.getElementById('batch-confirm-modal').style.display = 'none';
}

/* Gửi lần lượt theo đúng thứ tự đã thao tác. Gặp lỗi thì dừng, giữ lại phần chưa lưu.
   Trả về '' nếu xong hết, ngược lại là nội dung lỗi. */
async function runPendingChanges() {
    while (pendingChanges.length) {
        const change = pendingChanges[0];
        try {
            const response = await change.execute();
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                return `Chưa lưu được "${change.description}": ${data.error || `lỗi ${response.status}`}`;
            }
        } catch (error) {
            console.error('Lỗi lưu thay đổi:', error);
            return 'Không kết nối được máy chủ. Các thay đổi trong danh sách chưa được lưu.';
        }
        pendingChanges.shift();
        updateBatchBtnUI();
    }
    return '';
}

async function executeBatchSave() {
    if (isSaving) return;
    isSaving = true;
    const buttons = document.querySelectorAll('#batch-confirm-modal button');
    buttons.forEach((b) => { b.disabled = true; });
    const total = pendingChanges.length;
    const error = await runPendingChanges();
    buttons.forEach((b) => { b.disabled = false; });
    isSaving = false;
    if (error) {
        renderChangeList();
        document.getElementById('batch-error').textContent = error;
        return;
    }
    closeConfirmModal();
    await loadLocationList();
    showToast(`Đã lưu ${total} thay đổi`);
}

async function discardChanges() {
    pendingChanges = [];
    updateBatchBtnUI();
    closeConfirmModal();
    await loadLocationList();
    showToast('Đã bỏ các thay đổi chưa lưu');
}

window.addEventListener('beforeunload', (e) => { if (pendingChanges.length) e.preventDefault(); });

function initImageUpload() {
    const dropZone = document.getElementById('image-drop-zone');
    const fileInput = document.getElementById('edit-image-input');
    const changeBtn = document.getElementById('btn-change-image');

    if (!dropZone || !fileInput) return;

    dropZone.onclick = () => fileInput.click();

    if (changeBtn) {
        changeBtn.onclick = () => fileInput.click();
    }

    fileInput.onchange = (e) => handleFiles(e.target.files);

    dropZone.ondragover = (e) => { e.preventDefault(); dropZone.classList.add('is-over'); };
    dropZone.ondragleave = (e) => { e.preventDefault(); dropZone.classList.remove('is-over'); };
    dropZone.ondrop = (e) => {
        e.preventDefault();
        dropZone.classList.remove('is-over');
        handleFiles(e.dataTransfer.files);
    };
}

function handleFiles(files) {
    if (files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return alert('Vui lòng chỉ chọn file ảnh!');

    selectedImageFile = file;
    isImageRemoved = false; // Reset cờ xóa khi đã chọn file mới
    const reader = new FileReader();
    reader.onload = (e) => {
        const preview = document.getElementById('image-preview');
        preview.src = e.target.result;
        document.getElementById('image-preview-container').style.display = 'block';
        const dropZone = document.getElementById('image-drop-zone');
        if (dropZone) dropZone.style.display = 'none';
    };
    reader.readAsDataURL(file);
}

function removeSelectedImage() {
    selectedImageFile = null;
    isImageRemoved = true; // Đánh dấu là muốn xóa ảnh khỏi server
    document.getElementById('edit-image-input').value = '';
    document.getElementById('image-preview-container').style.display = 'none';
    const dropZone = document.getElementById('image-drop-zone');
    if (dropZone) dropZone.style.display = 'block';
}

function updateBatchBtnUI() {
    const btn = document.getElementById('btn-save-batch');
    const badge = document.getElementById('change-count');
    if (!btn) return;
    
    if (pendingChanges.length > 0) {
        btn.classList.add('has-changes');
        btn.disabled = false;
        btn.title = `Bạn có ${pendingChanges.length} thay đổi chưa lưu`;
    } else {
        btn.classList.remove('has-changes');
        btn.disabled = true;
        btn.title = "Chưa có thay đổi nào để lưu";
    }
    
    if (badge) badge.innerText = pendingChanges.length;
}

async function loadLocationList() {
    try {
        const response = await fetch(`${API_BASE}/map-data`);
        const data = await response.json();
        allLocations = data.locations || [];
        const nodes = data.nodes || [];

        // Sắp xếp theo mã địa điểm (1_x, 2_x,...) để danh sách hiện theo thứ tự ID tòa nhà
        // Sử dụng localeCompare với numeric: true để hiểu số tự nhiên (ví dụ: 1_2 đứng trước 1_10)
        allLocations.sort((a, b) => {
            const codeA = a.location_code || '';
            const codeB = b.location_code || '';
            return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
        });

        populateBuildingDropdown(nodes);
        renderLocationTable();
    } catch (error) {
        console.error("Lỗi tải danh sách:", error);
        const tableBody = document.getElementById('location-table-body');
        if (tableBody) tableBody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--danger);">Lỗi kết nối Server.</td></tr>';
    }
}

function renderLocationTable() {
    const tableBody = document.getElementById('location-table-body');
    if (!tableBody) return;

        if (allLocations.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="8" style="text-align:center;">Không có dữ liệu.</td></tr>';
            return;
        }

        let html = '';
        let lastBuilding = null;
        let groupIndex = 0; // Đếm thứ tự địa điểm trong cùng một tòa nhà

        allLocations.forEach(loc => {
            // Chèn dòng tiêu đề nếu chuyển sang tòa nhà mới
            if (loc.building !== lastBuilding) {
                lastBuilding = loc.building;
                groupIndex = 0; // Reset đếm khi sang tòa mới
                html += `
                    <tr class="building-group-header">
                        <td colspan="8">
                            <i class="fas fa-university"></i> ${lastBuilding || 'KHÁC'}
                        </td>
                    </tr>
                `;
            }

            // Nút đổi vị trí (mũi tên lên) chỉ hiện từ địa điểm thứ 2 trở đi
            const swapBtnHtml = groupIndex > 0 ? 
                `<button class="btn-swap-up" onclick="swapPosition('${loc.location_code}')" title="Đổi vị trí lên trên">
                    <i class="fas fa-arrow-up"></i>
                </button>` : '';

            html += `
                <tr class="location-row">
                    <td class="td-swap">${swapBtnHtml}</td>
                    <td><strong>${loc.location_code}</strong></td>
                    <td>${loc.building || '-'}</td>
                    <td>${loc.specific_location || '-'}</td>
                    <td>${loc.floor || '-'}</td>
                    <td class="td-desc" title="${loc.description || ''}">${loc.description || '-'}</td>
                    <td>
                        <select class="status-select ${loc.type == 1 ? 'active' : 'hidden'}" onchange="updateSearchType('${loc.location_code}', this.value, this)">
                            <option value="1" ${loc.type == 1 ? 'selected' : ''}>Có (Hiện)</option>
                            <option value="null" ${loc.type == null ? 'selected' : ''}>Không (Ẩn)</option>
                        </select>
                    </td>
                    <td>
                        <button class="btn-edit" onclick="openEditModal('${loc.location_code}')">
                            <i class="fas fa-edit"></i> Sửa
                        </button>
                    </td>
                </tr>
            `;
            groupIndex++;
        });
        tableBody.innerHTML = html;
}

// Hàm đổ danh sách tòa nhà vào dropdown
function populateBuildingDropdown(nodes) {
    const select = document.getElementById('edit-building');
    if (!select) return;

    // Lấy danh sách tên tòa nhà duy nhất từ các node loại 'red'
    const buildings = [...new Set(nodes
        .filter(n => (n.node_type || n.type || '').toLowerCase() === 'red')
        .map(n => n.name)
    )].filter(Boolean).sort();

    buildingNodeMap = nodes.reduce((map, n) => {
        if (!n.name) return map;
        const key = String(n.name).trim();
        if (!map[key]) map[key] = [];
        map[key].push(String(n.id));
        return map;
    }, {});

    select.innerHTML = '<option value="">-- Chọn tòa nhà --</option>' + 
        buildings.map(b => `<option value="${b}">${b}</option>`).join('');
}

function ensureBuildingOption(buildingName) {
    const select = document.getElementById('edit-building');
    if (!select || !buildingName) return;
    const optionExists = Array.from(select.options).some(option => option.value === buildingName);
    if (!optionExists) {
        const option = document.createElement('option');
        option.value = buildingName;
        option.text = buildingName;
        select.appendChild(option);
    }
}

function getNodeIdForBuilding(buildingName) {
    if (!buildingName || !buildingNodeMap[buildingName]) return null;
    const ids = buildingNodeMap[buildingName];
    const preferred = ids.find(id => id.endsWith('.1'));
    return preferred || ids[0] || null;
}

function updateSelectedNodeId(buildingName) {
    const nodeIdInput = document.getElementById('edit-node-id');
    const locationCodeInput = document.getElementById('edit-location-code');
    if (!nodeIdInput) return;

    const nodeId = getNodeIdForBuilding(buildingName);
    nodeIdInput.value = nodeId || '';

    // Logic tự động điền mã địa điểm (chỉ chạy khi THÊM MỚI - editingOriginalCode === null)
    if (!editingOriginalCode && nodeId && locationCodeInput) {
        const nextCode = generateNextLocationCode(nodeId);
        locationCodeInput.value = nextCode;
    }
}

const tenDiaDiem = (loc) => `${loc.specific_location || 'địa điểm'} (${loc.location_code})`;

function updateSearchType(code, value, selectEl) {
    const typeValue = value === 'null' ? null : parseInt(value);
    
    const loc = allLocations.find(l => l.location_code === code);
    if (loc) loc.type = typeValue; // Cập nhật local ngay lập tức
    if (selectEl) selectEl.className = `status-select ${typeValue === 1 ? 'active' : 'hidden'}`;

    const last = pendingChanges[pendingChanges.length - 1];
    if (last && last.type === 'UPDATE_STATUS' && last.code === code) pendingChanges.pop(); // chỉ giữ lựa chọn cuối cùng
    pendingChanges.push({
        type: 'UPDATE_STATUS',
        code: code,
        value: typeValue,
        description: `${typeValue === 1 ? 'Hiện' : 'Ẩn'} ${tenDiaDiem(loc)} ở ô tìm kiếm`,
        execute: () => apiFetch(`${API_BASE}/locations/${code}/type`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: typeValue })
        })
    });
    updateBatchBtnUI();
}

// Hàm mở Modal để thêm địa điểm mới
function openAddModal() {
    editingOriginalCode = null;
    isImageRemoved = false;
    const codeInput = document.getElementById('edit-location-code');
    if (codeInput) {
        codeInput.value = '';
        codeInput.disabled = false; // Cho phép nhập mã khi thêm mới
    }

    removeSelectedImage();

    const deleteBtn = document.getElementById('btn-delete-location');
    if (deleteBtn) deleteBtn.style.display = 'none'; // Ẩn nút xóa khi thêm mới

    document.getElementById('edit-building').value = '';
    updateSelectedNodeId('');
    document.getElementById('edit-specific-location').value = '';
    document.getElementById('edit-floor').value = '';
    document.getElementById('edit-description').value = '';
    document.getElementById('image-preview-container').style.display = 'none';
    const dropZone = document.getElementById('image-drop-zone');
    if (dropZone) dropZone.style.display = 'block';
    
    const modalTitle = document.querySelector('#edit-modal h3');
    if (modalTitle) modalTitle.innerText = 'Thêm địa điểm mới';

    document.getElementById('edit-modal').style.display = 'flex';
}

// Hàm mở Modal và điền thông tin hiện tại vào Form
function openEditModal(code) {
    const loc = allLocations.find(l => l.location_code === code);
    if (!loc) return;

    editingOriginalCode = code;
    isImageRemoved = false;
    const codeInput = document.getElementById('edit-location-code');
    if (codeInput) {
        codeInput.value = loc.location_code;
        codeInput.disabled = false; // Cho phép sửa mã khi đang biên tập
    }

    removeSelectedImage();
    
    // Hiển thị ảnh hiện tại từ thư mục tim-duong dựa trên cột image trong DB
    const preview = document.getElementById('image-preview');
    const dropZone = document.getElementById('image-drop-zone');
    const previewContainer = document.getElementById('image-preview-container');

    if (loc.image) {
        preview.src = `../../assets/images/pages/ban-do/tim-duong/${loc.image}?t=${Date.now()}`;
        previewContainer.style.display = 'block';
        if (dropZone) dropZone.style.display = 'none';
        preview.onerror = () => { previewContainer.style.display = 'none'; if (dropZone) dropZone.style.display = 'block'; };
    } else {
        previewContainer.style.display = 'none';
        if (dropZone) dropZone.style.display = 'block';
    }

    const deleteBtn = document.getElementById('btn-delete-location');
    if (deleteBtn) deleteBtn.style.display = 'block'; // Hiện nút xóa khi chỉnh sửa

    ensureBuildingOption(loc.building);
    document.getElementById('edit-building').value = loc.building || '';
    updateSelectedNodeId(loc.building || '');
    document.getElementById('edit-specific-location').value = loc.specific_location || '';
    document.getElementById('edit-floor').value = loc.floor || '';
    document.getElementById('edit-description').value = loc.description || '';
    
    const modalTitle = document.querySelector('#edit-modal h3');
    if (modalTitle) modalTitle.innerText = 'Chỉnh sửa địa điểm';

    document.getElementById('edit-modal').style.display = 'flex';
}

// Hàm đóng Modal
function closeEditModal() {
    document.getElementById('edit-modal').style.display = 'none';
}

/**
 * Hàm xử lý đổi vị trí địa điểm
 */
function swapPosition(code) {
    const currentIndex = allLocations.findIndex(l => l.location_code === code);
    if (currentIndex <= 0) return;

    const loc1 = allLocations[currentIndex];
    const loc2 = allLocations[currentIndex - 1];

    if (loc1.building !== loc2.building) return;

    const description = `Đổi chỗ ${tenDiaDiem(loc1)} với ${tenDiaDiem(loc2)}`;
    const code1 = loc1.location_code, code2 = loc2.location_code;

    // Server giữ nguyên mã, chỉ đổi nội dung của hai mã. Làm đúng như vậy ở đây,
    // nếu không khi đổi chỗ nhiều lần liên tiếp thì kết quả lưu sẽ khác với màn hình.
    allLocations[currentIndex] = { ...loc2, location_code: code1, id: code1 };
    allLocations[currentIndex - 1] = { ...loc1, location_code: code2, id: code2 };
    renderLocationTable();

    pendingChanges.push({
        type: 'SWAP',
        description,
        execute: () => apiFetch(`${API_BASE}/locations/swap`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code1, code2 })
        })
    });
    updateBatchBtnUI();
}

// Hàm gửi yêu cầu lưu thông tin đã sửa lên Server
async function saveLocation(event) {
    if (event) event.preventDefault();
    const codeInput = document.getElementById('edit-location-code');
    const code = (codeInput?.value || '').trim().toUpperCase(); // Tự động viết hoa mã
    const isEdit = editingOriginalCode !== null;

    const building = document.getElementById('edit-building')?.value?.trim();
    const nodeId = document.getElementById('edit-node-id')?.value?.trim();
    const specificLocation = document.getElementById('edit-specific-location')?.value?.trim();
    const floor = document.getElementById('edit-floor')?.value?.trim();
    const description = document.getElementById('edit-description')?.value?.trim();

    if (!code) return alert('Vui lòng nhập Mã địa điểm.');
    if (!building) return alert('Vui lòng chọn tòa nhà.');

    // Biểu mẫu lưu ngay, nên phải lưu các thay đổi đang chờ trước để không ghi nhầm sang địa điểm khác
    if (pendingChanges.length) {
        if (!confirm(`Còn ${pendingChanges.length} thay đổi chưa lưu. Lưu các thay đổi đó trước rồi lưu địa điểm này?`)) return;
        const error = await runPendingChanges();
        if (error) return alert(error);
    }

    const formData = new FormData();
    formData.append('building', building);
    formData.append('node_id', nodeId || '');
    formData.append('specific_location', specificLocation);
    formData.append('floor', floor);
    formData.append('description', description);
    formData.append('location_code', code);

    // Gửi tín hiệu xóa ảnh nếu người dùng nhấn nút Xóa
    if (isImageRemoved) {
        formData.append('removeImage', 'true');
    }

    // Gửi file ảnh nếu có chọn mới
    if (selectedImageFile) {
        formData.append('image', selectedImageFile);
    }

    let url = `${API_BASE}/locations`;
    let method = 'POST';

    if (isEdit) {
        url = `${API_BASE}/locations/${editingOriginalCode}`;
        method = 'PUT';
    } else {
        formData.append('type', 1);
    }

    try {
        const response = await apiFetch(url, {
            method: method,
            body: formData // Gửi formData thay vì JSON
        });

        if (response.ok) {
            showToast(isEdit ? `Đã cập nhật thông tin ${code}` : `Đã thêm địa điểm ${code}`);
            closeEditModal();
            loadLocationList(); // Tải lại bảng để cập nhật dữ liệu mới
        } else {
            const errorData = await response.json();
            alert(`Lỗi: ${errorData.error || 'Không thể lưu thông tin'}`);
        }
    } catch (error) {
        console.error("Lỗi API:", error);
        alert("Không thể kết nối đến máy chủ.");
    }
}

// Hàm xử lý xóa địa điểm
async function deleteLocation() {
    const code = editingOriginalCode; // không lấy từ ô nhập vì ô đó có thể đã bị sửa
    const loc = allLocations.find(l => l.location_code === code);
    if (!loc) return;

    allLocations = allLocations.filter(l => l !== loc);
    pendingChanges.push({
        type: 'DELETE',
        code: code,
        description: `Xóa ${tenDiaDiem(loc)}`,
        execute: () => apiFetch(`${API_BASE}/locations/${encodeURIComponent(code)}`, { method: 'DELETE' })
    });

    renderLocationTable();
    updateBatchBtnUI();
    closeEditModal();
    showToast('Đã đánh dấu xóa. Bấm "Lưu thay đổi" để xóa hẳn.');
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'admin-toast';
    toast.innerText = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2000);
}
function generateNextLocationCode(nodeId) {
    // Tiền tố mong muốn, ví dụ: "1_"
    const prefix = nodeId + "_";

    // Lọc ra tất cả các location_code hiện có bắt đầu bằng "nodeId_"
    const relatedCodes = allLocations
        .map(loc => loc.location_code)
        .filter(code => code && code.startsWith(prefix));

    if (relatedCodes.length === 0) {
        // Nếu chưa có mã nào cho node này, bắt đầu từ 1_1
        return prefix + "1";
    }

    // Tách lấy phần số sau dấu "_" và chuyển thành số nguyên
    const suffixes = relatedCodes.map(code => {
        const parts = code.split('_');
        const lastPart = parts[parts.length - 1]; // Lấy phần cuối sau dấu gạch dưới
        return parseInt(lastPart, 10);
    }).filter(num => !isNaN(num)); // Loại bỏ các giá trị không phải số

    // Tìm số lớn nhất và cộng thêm 1
    const maxSuffix = suffixes.length > 0 ? Math.max(...suffixes) : 0;
    return prefix + (maxSuffix + 1);
}
/* ========================================================
   LOGIC THANH TÌM KIẾM ĐỊA ĐIỂM (DÀNH CHO ADMIN)
======================================================== */
const adminSearchInput = document.getElementById('adminSearchInput');
const adminSearchResults = document.getElementById('adminSearchResults');

if (adminSearchInput && adminSearchResults) {
    adminSearchInput.addEventListener('input', function () {
        const keyword = this.value.toLowerCase().trim();
        adminSearchResults.innerHTML = '';
        
        const rows = document.querySelectorAll('#location-table-body tr');

        // Nếu ô tìm kiếm trống, hiện lại toàn bộ bảng và ẩn dropdown
        if (keyword.length === 0) { 
            adminSearchResults.style.display = 'none'; 
            rows.forEach(tr => tr.style.display = '');
            return; 
        }
        
        // Tạm ẩn các dòng header tòa nhà khi đang tìm kiếm để tránh làm loãng kết quả
        rows.forEach(row => { if (row.classList.contains('building-group-header')) row.style.display = 'none'; });

        let foundAny = false;
        let dedupedResults = new Set(); // Dùng Set để tránh lặp kết quả trong dropdown

        rows.forEach(row => {
            // Chỉ xử lý các dòng địa điểm thực tế
            if (row.classList.contains('building-group-header') || row.cells.length < 4) return;

            // Tăng index lên 1 vì đã thêm cột nút bấm ở đầu
            const locCode = row.cells[1].innerText.toLowerCase();
            const building = row.cells[2].innerText.toLowerCase();
            const locName = row.cells[3].innerText.toLowerCase();
            
            const originalName = row.cells[3].innerText;
            const originalBuilding = row.cells[2].innerText;
            const dropdownKey = `${originalName} - ${originalBuilding}`;

            // Kiểm tra xem từ khóa có khớp với Mã, Tòa nhà hoặc Tên địa điểm không
            if (locCode.includes(keyword) || building.includes(keyword) || locName.includes(keyword)) {
                foundAny = true;
                row.style.display = ''; // Hiện dòng trong bảng
                
                // Thêm vào dropdown gợi ý (nếu chưa có)
                if (!dedupedResults.has(dropdownKey)) {
                    dedupedResults.add(dropdownKey);
                    
                    const li = document.createElement('li');
                    li.style.padding = '12px 15px';
                    li.style.borderBottom = '1px solid var(--line)';
                    li.style.cursor = 'pointer';
                    li.style.display = 'flex';
                    li.style.alignItems = 'center';
                    li.style.color = 'var(--text)';
                    
                    li.innerHTML = `
                        <i class="fas fa-map-marker-alt" style="color: var(--accent-text); margin-right: 12px;"></i>
                        <div>
                            <div style="font-weight: bold;">${originalName}</div>
                            <div style="font-size: 13px; color: var(--text-2);">Tòa nhà: ${originalBuilding}</div>
                        </div>
                    `;
                    
                    // Logic khi click vào một gợi ý trong dropdown
                    li.onclick = (e) => {
                        e.stopPropagation();
                        adminSearchInput.value = originalName;
                        adminSearchResults.style.display = 'none';
                        
                        // Lọc bảng để chỉ giữ lại dòng tương ứng với lựa chọn
                        rows.forEach(r => {
                            if (r === row) {
                                r.style.display = '';
                            } else if (r.cells.length >= 4) {
                                r.style.display = 'none';
                            }
                        });
                    };
                    
                    // Hiệu ứng hover
                    li.onmouseover = () => li.style.background = 'var(--surface-2)';
                    li.onmouseout = () => li.style.background = 'none';

                    adminSearchResults.appendChild(li);
                }
            } else {
                row.style.display = 'none'; // Ẩn dòng không khớp trong bảng
            }
        });

        // Xử lý hiển thị dropdown
        if (foundAny) {
            adminSearchResults.style.display = 'block';
        } else {
            adminSearchResults.innerHTML = '<li style="padding: 15px; color: var(--text-2); text-align: center;">Không tìm thấy địa điểm nào phù hợp</li>';
            adminSearchResults.style.display = 'block';
        }
    });

    // Ẩn dropdown khi click ra ngoài vùng tìm kiếm
    document.addEventListener('click', function (e) {
        if (!adminSearchInput.contains(e.target) && !adminSearchResults.contains(e.target)) {
            adminSearchResults.style.display = 'none';
        }
    });
}