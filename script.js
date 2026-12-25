    /**
     * ระบบบริจาค - Client-side JavaScript
     * @version 1.0.0
     */

    // ===== GLOBAL STATE =====
    const activeRequests = new Map();
    const AppState = {
        currentPage: 'projectList',
        currentAdminPage: 'dashboard',
        currentProjectId: null,
        projects: [],
        publicProjects: [],
        isAdmin: false,
        session: null, // เพิ่มฟิลด์เก็บเซสชัน
        isLoading: false,
        settings: null,
        bankAccounts: [],
        donations: [],
        recentDonors: [], // เพิ่มฟิลด์เก็บรายชื่อผู้บริจาคล่าสุดสาธารณะ
        donorsLimit: 20, // จำนวนเริ่มต้นที่จะแสดงใน Modal
        currentVisibleDonors: 20, // จำนวนปัจจุบันที่แสดงใน Modal
        editingId: null,
        uploadedFile: null,
        uploadedCoverFile: null,
        chart: null
    };

    function getProjectIdFromUrl() {
        const raw = new URLSearchParams(window.location.search).get('project');
        return raw ? raw.trim() : null;
    }

    // ===== DOM READY =====
    document.addEventListener('DOMContentLoaded', () => {
        initApp();
    });

    // ===== INITIALIZATION =====
    async function initApp() {
        showPublicSkeleton();

        try {
            AppState.currentProjectId = getProjectIdFromUrl();

            // Setup event listeners early
            setupEventListeners();

            // ดึงเซสชันจาก localStorage (อายุ 6 ชั่วโมง)
            const sessionStr = localStorage.getItem('donationAdminSession');
            let hasValidSession = false;
            if (sessionStr) {
                try {
                    const restoredSession = JSON.parse(sessionStr);
                    const now = new Date().getTime();
                    if (restoredSession && restoredSession.expiresAt && now < restoredSession.expiresAt) {
                        AppState.session = restoredSession;
                        AppState.isAdmin = true;
                        hasValidSession = true;
                        applySessionPermissions(restoredSession);
                    } else {
                        localStorage.removeItem('donationAdminSession');
                        AppState.session = null;
                        AppState.isAdmin = false;
                        window.location.hash = '';
                        showAlert('เซสชันหมดอายุ', 'กรุณาเข้าสู่ระบบใหม่', 'warning');
                    }
                } catch (e) {
                    console.error('Session restore error:', e);
                    localStorage.removeItem('donationAdminSession');
                }
            }

            if (hasValidSession && window.location.hash === '#admin') {
                await loadAdminProjects();
                navigateTo('admin');
                navigateAdmin('dashboard');
                showToast('ยินดีต้อนรับกลับ, ' + AppState.session.displayName, 'success');
            } else if (AppState.currentProjectId) {
                const [found] = await Promise.all([
                    loadPublicData(AppState.currentProjectId),
                    loadPublicProjects()
                ]);
                if (found) {
                    navigateTo(window.location.hash === '#donate' ? 'donate' : 'public');
                }
                if (hasValidSession) {
                    loadAdminProjects();
                } else if (window.location.hash === '#admin') {
                    showAdminLogin();
                }
            } else {
                await showProjectListOrSingle({ allowDonateHash: true });
                if (hasValidSession) {
                    loadAdminProjects();
                } else if (window.location.hash === '#admin') {
                    showAdminLogin();
                }
            }

            // Update public nav authentication UI
            updatePublicNavAuthUI();

        } catch (error) {
            console.error('Init error:', error);
            showToast('เกิดข้อผิดพลาดในการโหลดข้อมูล', 'error');
        } finally {
            hidePublicSkeleton();
        }
    }

    // ===== EVENT LISTENERS =====
    function setupEventListeners() {
        // Load More Donors handler
        const btnLoadMore = document.getElementById('btnLoadMoreDonors');
        if (btnLoadMore) {
            btnLoadMore.addEventListener('click', () => {
                const totalDonors = AppState.recentDonors ? AppState.recentDonors.length : 0;
                AppState.currentVisibleDonors += AppState.donorsLimit;
                
                renderAllDonorsList(AppState.currentVisibleDonors);
                
                if (AppState.currentVisibleDonors >= totalDonors) {
                    btnLoadMore.style.display = 'none';
                }
            });
        }

        // Navigation toggle (mobile)
        const navToggle = document.querySelector('.nav-toggle');
        if (navToggle) {
            navToggle.addEventListener('click', () => {
                document.querySelector('.nav-links').classList.toggle('active');
            });
        }

        // Sticky Header CTA scroll handler (UX Optimization)
        const navCta = document.querySelector('.public-nav .nav-cta');
        if (navCta) {
            window.addEventListener('scroll', () => {
                if (AppState.currentPage === 'public') {
                    if (window.scrollY >= 250) {
                        navCta.classList.add('visible');
                    } else {
                        navCta.classList.remove('visible');
                    }
                } else {
                    navCta.classList.remove('visible');
                }
            }, { passive: true });
        }

        // Modal close ONLY by buttons (Cancel/X), NOT by backdrop click
        // Removed backdrop click handler - Modal can only be closed by Cancel or X button

        // File upload drag and drop
        setupFileUpload();
        setupProjectCoverUpload();

        // Form submissions
        setupFormHandlers();

        // Hash change & browser back/forward for navigation
        window.addEventListener('hashchange', handleHashChange);
        window.addEventListener('popstate', handlePopState);


        // Key bindings for userModal (Esc = Cancel, Enter = Save)
        document.addEventListener('keydown', function(e) {
            const userModal = document.getElementById('userModal');
            if (userModal && userModal.classList.contains('active')) {
                if (e.key === 'Escape') {
                    if (typeof isSavingUser === 'undefined' || !isSavingUser) {
                        e.preventDefault();
                        closeModal('userModal');
                    }
                } else if (e.key === 'Enter') {
                    if (typeof isSavingUser !== 'undefined' && !isSavingUser) {
                        e.preventDefault();
                        saveUser();
                    }
                }
            }
        });
    }

    // ===== LOADING FUNCTIONS =====
    function showLoading(message = 'กำลังโหลด...', soft = false) {
        AppState.isLoading = true;
        const overlay = document.getElementById('loadingOverlay');
        const text = overlay.querySelector('.loading-text');
        if (text) text.textContent = message;
        overlay.classList.toggle('soft', !!soft);
        overlay.classList.add('active');
    }

    function hideLoading() {
        AppState.isLoading = false;
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.classList.remove('soft');
        }
    }

    function showPublicSkeleton() {
        document.getElementById('publicSkeleton')?.classList.add('active');
        ['publicSection', 'projectListSection'].forEach(id => {
            const section = document.getElementById(id);
            if (section) {
                section.classList.add('content-hidden');
                section.classList.remove('content-visible');
            }
        });
    }

    function hidePublicSkeleton() {
        const skeleton = document.getElementById('publicSkeleton');

        if (skeleton) {
            skeleton.style.opacity = '0';
            skeleton.style.transition = 'opacity 0.25s ease';

            setTimeout(() => {
                skeleton.classList.remove('active');
                skeleton.style.opacity = '';
                skeleton.style.transition = '';
            }, 250);
        }

        ['publicSection', 'projectListSection'].forEach(id => {
            const section = document.getElementById(id);
            if (section) {
                section.classList.remove('content-hidden');
                section.classList.add('content-visible');
            }
        });

        hideLoading();
    }

    // Set button loading state to prevent double-click
    function setButtonLoading(btn, isLoading, loadingText = '⏳ กำลังบันทึก...') {
        if (!btn) return;
        if (isLoading) {
            btn.disabled = true;
            btn.dataset.originalText = btn.innerHTML;
            btn.innerHTML = loadingText;
            btn.style.opacity = '0.7';
            btn.style.cursor = 'not-allowed';
        } else {
            btn.disabled = false;
            btn.innerHTML = btn.dataset.originalText || '💾 บันทึก';
            btn.style.opacity = '';
            btn.style.cursor = '';
        }
    }

    // ===== TOAST / ALERT FUNCTIONS =====
    function showToast(message, type = 'success') {
        const Toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 3000,
            timerProgressBar: true,
            didOpen: (toast) => {
                toast.addEventListener('mouseenter', Swal.stopTimer);
                toast.addEventListener('mouseleave', Swal.resumeTimer);
            }
        });

        Toast.fire({
            icon: type,
            title: message
        });
    }

    function showAlert(title, text, type = 'info') {
        return Swal.fire({
            title: title,
            text: text,
            icon: type,
            confirmButtonText: 'ตกลง'
        });
    }

    function showConfirm(title, text, confirmText = 'ยืนยัน', cancelText = 'ยกเลิก') {
        return Swal.fire({
            title: title,
            text: text,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#F5A623',
            cancelButtonColor: '#666',
            confirmButtonText: confirmText,
            cancelButtonText: cancelText
        });
    }

    // ===== API WRAPPER =====
    async function callApi(functionName, ...args) {
        // แซงแทรกเพื่อเติม session อัตโนมัติในฟังก์ชันที่ต้องกั้นสิทธิ์หลังบ้าน
        const protectedApis = [
            'saveSettings',
            'createBankAccount',
            'updateBankAccount',
            'deleteBankAccount',
            'deleteDonation',
            'approveDonation',
            'createOnsiteDonation',
            'rejectDonation',
            'generateDonationReport',
            'getUsers',
            'saveUser',
            'deleteUser',
            'uploadProjectCover',
            'getDonations',
            'getDonorsSummary',
            'getDashboardDataAll',
            'getDashboardStats',
            'getChartData',
            'getRecentDonations',
            'getTopDonors',
            'getSlipImage',
            'revokePublicAccessOnExistingSlips',
            'getProjects',
            'createProject',
            'updateProject',
            'deleteProject',
            'migrateToMultiProject'
        ];
        if (protectedApis.includes(functionName)) {
            args.push(AppState.session);
        }

        // กัน double submit / duplicate request
        const requestKey = JSON.stringify({ functionName, args });
        if (activeRequests.has(requestKey)) {
            return activeRequests.get(requestKey);
        }

        const requestPromise = (async () => {
            try {
                // Check if running within Google Apps Script sandbox
                if (typeof google !== 'undefined' && google.script && google.script.run && typeof google.script.run[functionName] === 'function') {
                    return await new Promise((resolve, reject) => {
                        google.script.run
                            .withSuccessHandler((result) => {
                                resolve(result);
                            })
                            .withFailureHandler((error) => {
                                reject(error);
                            })[functionName](...args);
                    });
                }

                // Fallback to Vercel API proxy
                const response = await fetch('/api/gas', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        action: functionName,
                        args: args
                    })
                });

                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }

                const result = await response.json();
                if (result.success) {
                    return result.data;
                } else {
                    throw new Error(result.message || 'เกิดข้อผิดพลาดในการประมวลผลข้อมูล');
                }
            } catch (error) {
                console.error(`API Error on ${functionName}:`, error);
                throw error;
            } finally {
                activeRequests.delete(requestKey);
            }
        })();

        activeRequests.set(requestKey, requestPromise);
        return requestPromise;
    }

    /**
     * API Wrapper พร้อม Retry Logic
     * @param {string} functionName - ชื่อฟังก์ชัน
     * @param {Array} args - arguments สำหรับฟังก์ชัน
     * @param {number} maxRetries - จำนวนครั้งที่ลองใหม่ (default: 3)
     */
    async function callApiWithRetry(functionName, args = [], maxRetries = 3) {
        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                return await callApi(functionName, ...args);
            } catch (error) {
                console.warn(`API call ${functionName} failed (attempt ${attempt + 1}/${maxRetries}):`, error);
                if (attempt === maxRetries - 1) {
                    throw error;
                }
                // Exponential backoff: 1s, 2s, 4s...
                await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt)));
            }
        }
    }

    function isOnlineChannelEnabled(settings) {
        return !(settings && String(settings.DonationChannelOnline) === 'false');
    }

    function isGiftDonationEnabled(settings) {
        return !(settings && String(settings.GiftDonationEnabled) === 'false');
    }

    function updateAdminOnsiteButton() {
        const btn = document.getElementById('btnAdminOnsiteDonation');
        if (!btn) return;
        const role = String(AppState.session?.role || '').toLowerCase();
        const perms = AppState.session?.permissions;
        const canEdit = role === 'admin' || role === 'staff' || (Array.isArray(perms) && perms.includes('donations.edit'));
        const onsiteEnabled = !(AppState.settings && String(AppState.settings.DonationChannelOnsite) === 'false');
        const status = String(AppState.settings?.effectiveEventStatus || AppState.settings?.EventStatus || 'OPEN').toUpperCase();
        btn.style.display = (canEdit && onsiteEnabled && status !== 'CLOSED') ? '' : 'none';
    }

    // ===== DATA LOADING =====
    function getProjectStatusMeta(status) {
        const norm = String(status || 'OPEN').toUpperCase();
        if (norm === 'POST_EVENT') return { cls: 'post-event', label: '🕒 เปิดรับเพิ่มเติม' };
        if (norm === 'CLOSED') return { cls: 'closed', label: '🚫 ปิดรับบริจาค' };
        return { cls: 'open', label: '🟢 เปิดรับบริจาค' };
    }

    function updateBackToProjectsVisibility() {
        const list = Array.isArray(AppState.publicProjects) ? AppState.publicProjects : [];
        const showBack = list.length > 1 || (list.length === 1 && String(list[0]?.ProjectId || '').trim() !== String(AppState.currentProjectId || '').trim());
        document.querySelectorAll('.nav-back-projects-btn').forEach(btn => {
            btn.style.display = showBack ? '' : 'none';
        });
    }

    async function showProjectListOrSingle({ allowDonateHash = false } = {}) {
        await loadPublicProjects();
        if (AppState.publicProjects.length === 1 && AppState.publicProjects[0]?.ProjectId) {
            const singleId = String(AppState.publicProjects[0].ProjectId).trim();
            AppState.currentProjectId = singleId;
            const donateHash = allowDonateHash && window.location.hash === '#donate' ? '#donate' : '';
            const found = await loadPublicData(singleId);
            if (found) {
                navigateTo(donateHash ? 'donate' : 'public');
            }
            return;
        }
        AppState.currentProjectId = null;
        navigateTo('projectList');
    }

    async function loadPublicProjects() {
        const grid = document.getElementById('publicProjectsGrid');
        try {
            const response = await callApi('getPublicProjects');
            const list = Array.isArray(response) ? response : (response?.projects || []);
            AppState.publicProjects = list;
            updateBackToProjectsVisibility();
            renderPublicProjectsGrid(list);
        } catch (error) {
            console.error('loadPublicProjects error:', error);
            if (grid) {
                grid.innerHTML = `
                    <div class="empty-state" style="grid-column: 1 / -1;">
                        <div class="empty-icon">⚠️</div>
                        <div class="empty-title">ไม่สามารถโหลดรายการโครงการได้</div>
                        <div class="empty-text">${escapeHtml(error.message || 'กรุณาลองใหม่อีกครั้ง')}</div>
                        <button type="button" class="btn btn-primary" onclick="loadPublicProjects()">ลองใหม่</button>
                    </div>
                `;
            }
        }
    }

    function renderPublicProjectsGrid(projects) {
        const grid = document.getElementById('publicProjectsGrid');
        if (!grid) return;

        if (!projects || projects.length === 0) {
            const isAdminRole = AppState.isAdmin && String(AppState.session?.role || '').toLowerCase() === 'admin';
            grid.innerHTML = `
                <div class="empty-state" style="grid-column: 1 / -1;">
                    <div class="empty-icon">📭</div>
                    <div class="empty-title">ยังไม่มีโครงการที่เปิดแสดงสาธารณะ</div>
                    <div class="empty-text">กรุณาติดตามโครงการใหม่จากมหาวิทยาลัยสวนดุสิต ศูนย์การศึกษาลำปาง</div>
                    ${isAdminRole ? '<button type="button" class="btn btn-primary" style="margin-top: 16px; min-height: 44px;" onclick="openAdminProjectsFromHome()">📁 จัดการโครงการ</button>' : ''}
                </div>
            `;
            return;
        }

        const statusOrder = { OPEN: 0, POST_EVENT: 1, CLOSED: 2 };
        const sorted = projects.slice().sort((a, b) => {
            const sa = statusOrder[String(a.effectiveEventStatus || a.EventStatus || 'OPEN').toUpperCase()] ?? 9;
            const sb = statusOrder[String(b.effectiveEventStatus || b.EventStatus || 'OPEN').toUpperCase()] ?? 9;
            if (sa !== sb) return sa - sb;
            return (Number(a.DisplayOrder) || 999) - (Number(b.DisplayOrder) || 999);
        });

        grid.innerHTML = sorted.map(p => {
            const pid = p.ProjectId || '';
            const name = p.ProjectName || 'โครงการบริจาค';
            const desc = p.ProjectDescription || '';
            const coverUrl = p.ProjectCoverUrl || '';
            const status = String(p.effectiveEventStatus || p.EventStatus || 'OPEN').toUpperCase();
            const statusMeta = getProjectStatusMeta(status);
            const totalAmount = Number(p.projectTotalAmount !== undefined ? p.projectTotalAmount : (p.totalAmount || 0));
            const targetAmount = Number(String(p.TargetAmount || 0).replace(/,/g, '')) || 0;
            const totalDonors = Number(p.totalDonors || 0);
            const progress = p.progress !== undefined
                ? Number(p.progress)
                : (targetAmount > 0 ? Math.min(100, Math.round((totalAmount / targetAmount) * 1000) / 10) : 0);

            return `
                <article class="project-card" onclick="openPublicProject('${escapeHtml(pid)}')">
                    <div class="project-card-cover">
                        ${coverUrl
                            ? `<img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(name)}" loading="lazy">`
                            : `<div class="project-card-cover-placeholder">🎁</div>`}
                        <span class="project-status-pill ${statusMeta.cls}">${statusMeta.label}</span>
                    </div>
                    <div class="project-card-body">
                        <h3 class="project-card-title">${escapeHtml(name)}</h3>
                        ${desc ? `<p class="project-card-desc">${escapeHtml(desc)}</p>` : ''}
                        <div class="project-card-stats">
                            <div class="project-card-amounts">
                                <span class="project-card-total">${formatCurrency(totalAmount)}</span>
                                ${targetAmount > 0 ? `<span class="project-card-target">เป้าหมาย ${formatCurrency(targetAmount)} (${progress}%)</span>` : '<span class="project-card-target">รับบริจาคไม่จำกัดจำนวน</span>'}
                            </div>
                            ${targetAmount > 0 ? `
                                <div class="progress-bar" style="height: 8px; margin-bottom: 6px;">
                                    <div class="progress-fill" style="width: ${Math.min(100, Math.max(0, progress))}%"></div>
                                </div>
                            ` : ''}
                            <div class="project-card-footer">
                                <span class="project-card-donors">👥 ${totalDonors} คน</span>
                                <span class="btn btn-primary project-card-cta">ดูรายละเอียด →</span>
                            </div>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    async function openPublicProject(projectId) {
        if (!projectId) return;
        const pid = String(projectId).trim();
        showLoading('กำลังโหลดข้อมูลโครงการ...');
        try {
            AppState.currentProjectId = pid;
            history.pushState({ projectId: pid }, '', '/?project=' + encodeURIComponent(pid));
            const found = await loadPublicData(pid);
            if (found) {
                navigateTo('public');
                window.scrollTo(0, 0);
            }
        } catch (error) {
            console.error('openPublicProject error:', error);
            showToast('ไม่สามารถเปิดข้อมูลโครงการได้', 'error');
        } finally {
            hideLoading();
        }
    }

    async function navigateToProjectList() {
        showLoading('กำลังโหลดรายการโครงการ...');
        try {
            AppState.currentProjectId = null;
            history.pushState({}, '', '/');
            await showProjectListOrSingle();
            window.scrollTo(0, 0);
        } catch (error) {
            console.error('navigateToProjectList error:', error);
        } finally {
            hideLoading();
        }
    }

    function openAdminProjectsFromHome() {
        AppState.currentAdminPage = 'projects';
        window.location.hash = '#admin';
    }

    async function loadPublicData(projectId) {
        const pid = projectId || AppState.currentProjectId;
        if (!pid) return false;
        try {
            const data = await callApi('getPublicProjectInfo', pid);
            if (data && data.notFound) {
                showToast('ไม่พบโครงการที่ระบุ', 'warning');
                AppState.currentProjectId = null;
                history.replaceState({}, '', '/');
                await showProjectListOrSingle();
                return false;
            }
            if (data) {
                AppState.currentProjectId = data.project?.projectId || pid;
                AppState.settings = data.project;
                AppState.bankAccounts = data.bankAccounts || [];
                updateBackToProjectsVisibility();
                renderPublicPage(data);
                if (AppState.isAdmin) {
                    updateAdminOnsiteButton();
                }
                return true;
            }
            return false;
        } catch (error) {
            console.error('loadPublicData error:', error);
            return false;
        }
    }

    async function loadDashboardData() {
        const projectId = AppState.currentProjectId;
        try {
            showLoading('กำลังโหลดข้อมูล Dashboard...');

            // เรียก API เดียวแทน 4 APIs (เร็วขึ้น 60-75%)
            let data = null;
            try {
                data = await callApiWithRetry('getDashboardDataAll', [projectId]);
            } catch (err) {
                console.warn('getDashboardDataAll failed, trying fallback...', err);
            }

            if (data && data.stats) {
                renderDashboard(data.stats, data.chartData, data.recentDonations, data.topDonors);
            } else {
                // Fallback: ใช้ API เดิมถ้า getDashboardDataAll ล้มเหลว
                console.warn('Using fallback APIs...');
                const [stats, chartData, recentDonations, topDonors] = await Promise.all([
                    callApi('getDashboardStats', projectId),
                    callApi('getChartData', 7, projectId),
                    callApi('getRecentDonations', 5, projectId),
                    callApi('getTopDonors', 5, projectId)
                ]);
                renderDashboard(stats, chartData, recentDonations, topDonors);
            }
        } catch (error) {
            console.error('loadDashboardData error:', error);
            showToast('เกิดข้อผิดพลาดในการโหลดข้อมูล', 'error');
        } finally {
            hideLoading();
        }
    }

    async function loadDonations(filter = {}) {
        try {
            showLoading('กำลังโหลดรายการบริจาค...');
            const scopedFilter = { ...filter, projectId: AppState.currentProjectId };
            AppState.donations = await callApi('getDonations', scopedFilter);
            renderDonationsList(AppState.donations);
            updateAdminOnsiteButton();
        } catch (error) {
            console.error('loadDonations error:', error);
            showToast('เกิดข้อผิดพลาดในการโหลดข้อมูล', 'error');
        } finally {
            hideLoading();
        }
    }

    async function loadBankAccounts() {
        try {
            AppState.bankAccounts = await callApi('getBankAccounts', AppState.currentProjectId);
            renderBankAccountsList();
            renderBankSelector();
        } catch (error) {
            console.error('loadBankAccounts error:', error);
        }
    }

    async function loadSettings() {
        try {
            showLoading('กำลังโหลดการตั้งค่า...');
            const settings = await callApi('getSettings', AppState.currentProjectId);
            AppState.settings = settings || {};
            renderSettingsForm(AppState.settings);
            updateAdminOnsiteButton();
            await loadBankAccounts();
        } catch (error) {
            console.error('loadSettings error:', error);
            showToast('เกิดข้อผิดพลาดในการโหลดการตั้งค่า', 'error');
        } finally {
            hideLoading();
        }
    }

    // ===== RENDER FUNCTIONS =====
    function renderPublicPage(data) {
        const project = data.project || {};
        const stats = data.stats || {};

        const projectName = project.name || 'โครงการบริจาค';
        const projectDescription = project.description || '';
        const projectCoverUrl = project.coverUrl || '';
        const projectTags = project.tags || '';

        document.querySelectorAll('.project-name').forEach(el => el.textContent = projectName);
        document.querySelectorAll('.project-description').forEach(el => el.textContent = projectDescription);

        const projectTitle = document.getElementById('projectTitle');
        if (projectTitle) projectTitle.textContent = projectName;

        const projectDesc = document.getElementById('projectDescription');
        if (projectDesc) projectDesc.textContent = projectDescription;

        const tagsEl = document.getElementById('projectTags');
        if (tagsEl) {
            tagsEl.textContent = projectTags || '#Donation';
            tagsEl.style.display = projectTags ? '' : 'none';
        }

        const coverImage = document.getElementById('projectCoverImage');
        const heroCoverBlur = document.getElementById('heroCoverBlur');
        const heroCoverFrame = document.getElementById('heroCoverFrame');
        if (coverImage) {
            if (projectCoverUrl) {
                coverImage.src = projectCoverUrl;
                coverImage.style.display = '';
                if (heroCoverBlur) heroCoverBlur.style.backgroundImage = `url(${projectCoverUrl})`;
                if (heroCoverFrame) heroCoverFrame.style.display = '';
            } else {
                coverImage.removeAttribute('src');
                coverImage.style.display = 'none';
                if (heroCoverBlur) heroCoverBlur.style.backgroundImage = '';
            }
        }

        const copyrightText = document.getElementById('copyrightText');
        if (copyrightText) {
            const year = new Date().getFullYear() + 543; // พ.ศ.
            copyrightText.innerHTML = `&copy; ${year} ${projectName}. All rights reserved.`;
        }

        const sidebarImage = document.getElementById('sidebarCoverImage');
        const sidebarCoverBlur = document.getElementById('sidebarCoverBlur');
        const sidebarCoverFrame = document.getElementById('sidebarCoverFrame');
        if (sidebarImage) {
            if (projectCoverUrl) {
                sidebarImage.src = projectCoverUrl;
                sidebarImage.style.display = '';
                if (sidebarCoverBlur) sidebarCoverBlur.style.backgroundImage = `url(${projectCoverUrl})`;
                if (sidebarCoverFrame) sidebarCoverFrame.style.display = '';
            } else {
                sidebarImage.removeAttribute('src');
                sidebarImage.style.display = 'none';
                if (sidebarCoverBlur) sidebarCoverBlur.style.backgroundImage = '';
            }
        }

        const sidebarTitleEl = document.getElementById('sidebarTitle');
        if (sidebarTitleEl) {
            const customSidebarTitle = (project.sidebarTitle || '').trim();
            sidebarTitleEl.textContent = customSidebarTitle;
            sidebarTitleEl.style.display = customSidebarTitle ? '' : 'none';
        }

        const sidebarDesc = document.getElementById('sidebarDescription');
        if (sidebarDesc) {
            sidebarDesc.textContent = projectDescription;
        }

        // Stats
        document.querySelectorAll('.total-amount').forEach(el => {
            el.textContent = formatCurrency(stats.totalAmount || 0);
        });

        const hasTarget = Number(stats.targetAmount) > 0;
        const targetStatCard = document.getElementById('targetStatCard');
        if (targetStatCard) targetStatCard.style.display = '';
        const targetRemainingLine = document.getElementById('targetRemainingLine');
        if (targetRemainingLine) targetRemainingLine.style.display = hasTarget ? '' : 'none';
        const progressContainer = document.getElementById('projectProgressContainer');
        if (progressContainer) progressContainer.style.display = hasTarget ? '' : 'none';

        document.querySelectorAll('.target-amount').forEach(el => {
            if (hasTarget) {
                el.textContent = formatCurrency(stats.targetAmount);
                el.style.fontSize = '';
                el.style.lineHeight = '';
            } else {
                el.textContent = 'รับบริจาคไม่จำกัดจำนวน';
                el.style.fontSize = '1.15rem';
                el.style.lineHeight = '1.35';
            }
        });

        document.querySelectorAll('.total-donors').forEach(el => {
            el.textContent = (stats.totalDonors || 0) + ' คน';
        });

        document.querySelectorAll('.remaining-amount').forEach(el => {
            el.textContent = formatCurrency(stats.remainingAmount || 0);
        });

        const progressFill = document.querySelector('.progress-fill');
        if (progressFill) {
            progressFill.style.width = (stats.progress || 0) + '%';
        }

        const progressPercent = document.querySelector('.progress-percent');
        if (progressPercent) {
            progressPercent.textContent = (stats.progress || 0) + '%';
        }

        // Render Footer Contact Info
        const contactPerson = project.contactPerson || '';
        const contactPhone = String(project.contactPhone || '').trim();
        const contactPhone2 = String(project.contactPhone2 || '').trim();
        const phones = [contactPhone, contactPhone2].filter(Boolean);
        const contactEmail = project.contactEmail || '';

        document.querySelectorAll('.footerContactInfo').forEach(el => {
            if (contactPerson || phones.length > 0 || contactEmail) {
                el.style.display = 'block';
            } else {
                el.style.display = 'none';
            }
        });

        document.querySelectorAll('.footerContactPerson').forEach(el => {
            el.textContent = contactPerson;
        });

        document.querySelectorAll('.footerContactPhoneWrapper').forEach(el => {
            el.style.display = phones.length > 0 ? '' : 'none';
        });

        document.querySelectorAll('.footerContactPhones').forEach(el => {
            el.innerHTML = phones.map(p => `<a class="footerContactPhone" href="tel:${escapeHtml(p.replace(/\s+/g, ''))}" style="color: #FFC107; text-decoration: underline; font-weight: 500; min-height: 44px; display: inline-flex; align-items: center;">${escapeHtml(p)}</a>`).join(', ');
        });

        document.querySelectorAll('.footerContactEmail').forEach(el => {
            if (contactEmail) {
                el.textContent = contactEmail;
                el.href = `mailto:${contactEmail}`;
            }
        });

        document.querySelectorAll('.footerContactEmailWrapper').forEach(el => {
            if (contactEmail) {
                el.style.display = '';
            } else {
                el.style.display = 'none';
            }
        });

        // Bank accounts for public
        renderPublicBankAccounts(data.bankAccounts);

        // Recent donors
        AppState.recentDonors = data.recentDonors || [];
        renderRecentDonors(data.recentDonors);

        // Bank selector in form
        renderBankSelector(data.bankAccounts);

        // Handle Status Controls (OPEN, POST_EVENT, CLOSED)
        const status = project.effectiveEventStatus || 'OPEN';
        const bannerEl = document.getElementById('statusBanner');
        const navCtaBtn = document.getElementById('navCtaBtn');
        const heroCtaBtn = document.getElementById('heroCtaBtn');

        if (status === 'CLOSED') {
            // Hide CTA buttons
            if (navCtaBtn) navCtaBtn.style.display = 'none';
            if (heroCtaBtn) heroCtaBtn.style.display = 'none';
            
            // Show CLOSED banner
            if (bannerEl) {
                bannerEl.className = 'status-banner closed';
                bannerEl.innerHTML = '🚫 ขณะนี้โครงการปิดรับการสนับสนุนแล้ว ขอบคุณทุกท่านที่ร่วมสนับสนุน';
                bannerEl.style.display = '';
            }
        } else if (status === 'POST_EVENT') {
            // Show "บริจาคเพิ่มเติม" and display POST_EVENT banner
            if (navCtaBtn) {
                navCtaBtn.style.display = '';
                navCtaBtn.textContent = 'บริจาคเพิ่มเติม';
            }
            if (heroCtaBtn) {
                heroCtaBtn.style.display = '';
                heroCtaBtn.innerHTML = '🎁 บริจาคเพิ่มเติม';
            }
            if (bannerEl) {
                bannerEl.className = 'status-banner post-event';
                bannerEl.innerHTML = '🕒 กิจกรรมสิ้นสุดแล้ว แต่ยังเปิดรับการสนับสนุนเพิ่มเติม';
                bannerEl.style.display = '';
            }
            
            // Set up form fields for POST_EVENT phase
            setupDonationFormForStatus('POST_EVENT');
        } else {
            // OPEN status
            if (navCtaBtn) {
                navCtaBtn.style.display = '';
                navCtaBtn.textContent = 'บริจาคเลย';
            }
            if (heroCtaBtn) {
                heroCtaBtn.style.display = '';
                heroCtaBtn.innerHTML = '🎁 บริจาคเลย';
            }
            if (bannerEl) {
                bannerEl.style.display = 'none';
            }
            
            // Set up form fields for OPEN phase
            setupDonationFormForStatus('OPEN');
        }

        if (status !== 'CLOSED' && !isOnlineChannelEnabled(project)) {
            if (navCtaBtn) navCtaBtn.style.display = 'none';
            if (heroCtaBtn) heroCtaBtn.style.display = 'none';
            if (bannerEl) {
                bannerEl.className = 'status-banner closed';
                bannerEl.innerHTML = '🏢 โครงการนี้ปิดรับบริจาคผ่านช่องทาง Online (เปิดรับบริจาคเฉพาะหน้างาน Onsite)';
                bannerEl.style.display = '';
            }
        }

        updateHiddenProjectNotice();
    }

    function setupDonationFormForStatus(status) {
        const attendanceContainer = document.getElementById('attendanceTypeContainer');
        const attendanceOptions = document.getElementById('attendanceTypeOptions');
        const attendanceFixedInfo = document.getElementById('attendanceFixedInfo');
        const attendanceFixedIcon = document.getElementById('attendanceFixedIcon');
        const attendanceFixedText = document.getElementById('attendanceFixedText');
        const onsiteInput = document.querySelector('input[name="AttendanceType"][value="Onsite"]');
        const onlineInput = document.querySelector('input[name="AttendanceType"][value="Online"]');
        const activityType = String(AppState.settings?.ActivityType || 'BOTH').toUpperCase();
        
        const contributionContainer = document.getElementById('contributionTypeContainer');
        const prevRefContainer = document.getElementById('previousReferenceContainer');
        const prevRefInput = document.querySelector('input[name="PreviousDonationReference"]');
        const noticeEl = document.getElementById('donationFormStatusNotice');
        const supportModeContainer = document.getElementById('supportModeContainer');
        const giftEnabled = isGiftDonationEnabled(AppState.settings);
        if (supportModeContainer) {
            supportModeContainer.style.display = giftEnabled ? '' : 'none';
        }
        if (!giftEnabled) {
            const transferRadio = document.querySelector('input[name="SupportMode"][value="TRANSFER"]');
            if (transferRadio) transferRadio.checked = true;
            toggleSupportMode('TRANSFER');
        }
        
        if (noticeEl) {
            if (status === 'POST_EVENT') {
                noticeEl.className = 'status-banner post-event';
                noticeEl.innerHTML = '🕒 กิจกรรมหลักสิ้นสุดแล้ว ท่านยังสามารถร่วมบริจาคสนับสนุนเพิ่มเติมได้ผ่านช่องทางนี้';
                noticeEl.style.display = 'block';
            } else {
                noticeEl.style.display = 'none';
            }
        }
        
        if (status === 'POST_EVENT') {
            if (attendanceContainer) attendanceContainer.style.display = 'none';
            if (attendanceFixedInfo) attendanceFixedInfo.style.display = 'none';
            if (onsiteInput) onsiteInput.required = false;
            if (onlineInput) onlineInput.required = false;
            if (contributionContainer) contributionContainer.style.display = '';
            
            // Setup change listeners for ContributionType radio buttons
            const radios = document.querySelectorAll('input[name="ContributionType"]');
            radios.forEach(radio => {
                radio.onchange = function() {
                    if (this.value === 'ADDITIONAL') {
                        if (prevRefContainer) prevRefContainer.style.display = '';
                    } else {
                        if (prevRefContainer) prevRefContainer.style.display = 'none';
                        if (prevRefInput) prevRefInput.value = '';
                    }
                };
            });
            // Trigger initial visibility
            const selectedRadio = document.querySelector('input[name="ContributionType"]:checked');
            if (selectedRadio && selectedRadio.value === 'ADDITIONAL') {
                if (prevRefContainer) prevRefContainer.style.display = '';
            } else {
                if (prevRefContainer) prevRefContainer.style.display = 'none';
            }
        } else {
            if (contributionContainer) contributionContainer.style.display = 'none';
            if (prevRefContainer) prevRefContainer.style.display = 'none';
            if (prevRefInput) prevRefInput.value = '';

            if (activityType === 'NONE') {
                if (attendanceContainer) attendanceContainer.style.display = 'none';
                if (attendanceFixedInfo) attendanceFixedInfo.style.display = 'none';
                if (onsiteInput) {
                    onsiteInput.required = false;
                    onsiteInput.checked = false;
                }
                if (onlineInput) {
                    onlineInput.required = false;
                    onlineInput.checked = false;
                }
            } else if (activityType === 'ONSITE') {
                if (attendanceContainer) attendanceContainer.style.display = '';
                if (attendanceOptions) attendanceOptions.style.display = 'none';
                if (onsiteInput) {
                    onsiteInput.required = false;
                    onsiteInput.checked = true;
                }
                if (onlineInput) {
                    onlineInput.required = false;
                    onlineInput.checked = false;
                }
                if (attendanceFixedInfo) attendanceFixedInfo.style.display = 'flex';
                if (attendanceFixedIcon) attendanceFixedIcon.textContent = '🏢';
                if (attendanceFixedText) attendanceFixedText.textContent = 'การเข้าร่วมกิจกรรม: Onsite';
            } else if (activityType === 'ONLINE') {
                if (attendanceContainer) attendanceContainer.style.display = '';
                if (attendanceOptions) attendanceOptions.style.display = 'none';
                if (onsiteInput) {
                    onsiteInput.required = false;
                    onsiteInput.checked = false;
                }
                if (onlineInput) {
                    onlineInput.required = false;
                    onlineInput.checked = true;
                }
                if (attendanceFixedInfo) attendanceFixedInfo.style.display = 'flex';
                if (attendanceFixedIcon) attendanceFixedIcon.textContent = '💻';
                if (attendanceFixedText) attendanceFixedText.textContent = 'การเข้าร่วมกิจกรรม: Online';
            } else {
                if (attendanceContainer) attendanceContainer.style.display = '';
                if (attendanceOptions) attendanceOptions.style.display = 'flex';
                if (attendanceFixedInfo) attendanceFixedInfo.style.display = 'none';
                if (onsiteInput) onsiteInput.required = true;
                if (onlineInput) onlineInput.required = true;
            }
        }
    }

    function renderPublicBankAccounts(accounts) {
        const container = document.getElementById('bankAccountsContainer');
        if (!container || !accounts) return;

        container.innerHTML = accounts.map(acc => {
            const bankColor = acc.bankColor || acc.BankColor || '#1A4B9C';
            const bankName = acc.bankName || acc.BankName || acc.BankDisplayName || 'ธนาคาร';
            const accountName = acc.accountName || acc.AccountName || '';
            const accountNumber = acc.accountNumber || acc.AccountNumber || '';
            const branch = acc.branch || acc.Branch || '-';
            const accountType = acc.accountType || acc.AccountType || 'savings';
            
            return `
                <div class="bank-info-box" style="background: linear-gradient(135deg, ${bankColor} 0%, ${adjustColor(bankColor, -30)} 100%);">
                    <div class="bank-info-content" style="display: flex; align-items: center; gap: 24px;">
                        <div class="bank-info-left" style="flex: 1;">
                            <div class="bank-title">${bankName}</div>
                            <div class="bank-name">ชื่อบัญชี: ${accountName}</div>
                            <div class="account-number">
                                ${formatAccountNumber(accountNumber)}
                                <button class="copy-btn" onclick="copyToClipboard('${accountNumber}')" title="คัดลอก">
                                    📋
                                </button>
                            </div>
                            <div class="bank-details">
                                <span>สาขา: ${branch}</span>
                                <span>ประเภท: ${getAccountTypeText(accountType)}</span>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Render compact bank account for sidebar in donation form
    function renderSidebarBankAccounts() {
        const container = document.getElementById('sidebarBankAccounts');
        if (!container) return;

        const allAccounts = AppState.bankAccounts || [];
        const accounts = allAccounts.filter(acc => acc.IsActive === true || acc.IsActive === 'TRUE' || acc.IsActive === 'true' || acc.isActive === true);

        // Get primary account (first one or lowest DisplayOrder)
        const primaryAccount = accounts.length > 0 ?
            accounts.sort((a, b) => (a.DisplayOrder || 999) - (b.DisplayOrder || 999))[0] : null;

        if (!primaryAccount) {
            container.innerHTML = `
                <div class="text-center text-muted" style="padding: 20px;">
                    <p>ไม่พบข้อมูลบัญชีธนาคาร</p>
                </div>
            `;
            return;
        }

        // Use camelCase or PascalCase field names
        const bankName = primaryAccount.bankName || primaryAccount.BankName || 'ธนาคาร';
        const accountName = primaryAccount.accountName || primaryAccount.AccountName || '-';
        const accountNumber = primaryAccount.accountNumber || primaryAccount.AccountNumber || '-';
        const bankColor = primaryAccount.bankColor || primaryAccount.BankColor || '#1976D2';
        const branch = primaryAccount.branch || primaryAccount.Branch || '-';
        const accountType = primaryAccount.accountType || primaryAccount.AccountType || 'savings';
        const qrCodeType = (primaryAccount.qrCodeType || primaryAccount.QRCodeType || 'none').toLowerCase();
        const rawQrUrl = primaryAccount.qrCodeUrl || primaryAccount.QRCodeUrl || '';
        const qrCodeUrl = (qrCodeType !== 'none' && rawQrUrl && String(rawQrUrl).trim() !== '') ? String(rawQrUrl).trim() : '';

        container.innerHTML = `
            <div class="sidebar-bank-card" style="
                background: linear-gradient(135deg, ${bankColor} 0%, ${adjustColor(bankColor, -30)} 100%);
                border-radius: 12px;
                padding: 20px;
                color: white;
            ">
                <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 16px;">
                    <div class="bank-logo-badge" style="background-color: white; color: ${escapeHtml(bankColor)}; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.85rem; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        ${escapeHtml((primaryAccount.bankCode || primaryAccount.BankCode || 'OTHER').substring(0, 2))}
                    </div>
                    <div style="font-size: 1.1rem; font-weight: 600;">${escapeHtml(bankName)}</div>
                </div>
                <div style="font-size: 0.9rem; font-weight: 500; margin-bottom: 8px; overflow-wrap: anywhere;">ชื่อบัญชี: ${escapeHtml(accountName)}</div>
                <div style="font-size: 1.4rem; font-weight: 700; letter-spacing: 1px; margin-bottom: 8px; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; word-break: break-word;">
                    <span>${escapeHtml(formatAccountNumber(accountNumber))}</span>
                    <button class="copy-btn" onclick="copyToClipboard('${escapeHtml(accountNumber)}')" 
                        style="background: rgba(255,255,255,0.2); border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: white; font-size: 0.8rem;" 
                        title="คัดลอกเลขบัญชี">📋</button>
                </div>
                <div style="font-size: 0.75rem; opacity: 0.8; display: flex; flex-wrap: wrap; gap: 6px 16px; margin-bottom: 16px;">
                    <span>สาขา: ${escapeHtml(branch)}</span>
                    <span>ประเภท: ${escapeHtml(getAccountTypeText(accountType))}</span>
                </div>
                ${qrCodeUrl ? `
                <div class="sidebar-qr-container" style="text-align: center; background: white; padding: 12px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.1); display: flex; flex-direction: column; align-items: center; justify-content: center; margin: 0 auto; width: fit-content; max-width: 100%;">
                    <img src="${escapeHtml(qrCodeUrl)}" alt="QR Code พร้อมเพย์" class="sidebar-qr-image" style="object-fit: contain; border-radius: 8px; max-width: 100%; height: auto;">
                    <div class="qr-label" style="color: #333; font-size: 0.75rem; margin-top: 8px; font-weight: 600;">สแกน QR เพื่อโอนเงิน</div>
                </div>
                ` : ''}
            </div>
        `;
    }



    function renderBankSelector(accounts) {
        // ไม่มีผลการทำงานเนื่องจากเปลี่ยนมาใช้ Dropdown List แบบคงตัวแทนแล้ว
    }

    function selectBank(bankCode) {
        // ไม่มีผลการทำงานเนื่องจากใช้ event change ของ select element แทน
    }

    function escapeHtml(str) {
        return String(str === undefined || str === null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatDonorAmountOrGift(donor) {
        if (String(donor.paymentMethod || donor.PaymentMethod || '').toUpperCase() === 'GIFT') {
            const desc = String(donor.giftDescription || donor.GiftDescription || '').trim() || 'มอบของขวัญ';
            const qty = String(donor.giftQuantity || donor.GiftQuantity || '').trim();
            return `🎁 ${escapeHtml(desc)}${qty ? ' (' + escapeHtml(qty) + ')' : ''}`;
        }
        return `+฿${formatNumber(donor.amount !== undefined ? donor.amount : donor.Amount)}`;
    }

    function renderRecentDonors(donors) {
        const container = document.getElementById('recentDonorsList');
        if (!container || !donors) return;

        if (donors.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>ยังไม่มีผู้บริจาค</p></div>';
            return;
        }

        const colors = ['#F5A623', '#4CAF50', '#2196F3', '#9C27B0', '#FF5722'];
        // แสดงสูงสุดเพียง 5 รายชื่อในหน้าแรก
        const displayDonors = donors.slice(0, 5);

        container.innerHTML = displayDonors.map((donor, index) => `
    <div class="donor-item">
      <div class="donor-avatar" style="background-color: ${colors[index % colors.length]}20; color: ${colors[index % colors.length]}">
        ${escapeHtml((donor.name || 'ไ').charAt(0).toUpperCase())}
      </div>
      <div class="donor-info">
        <div class="donor-name">${escapeHtml(donor.name || 'ไม่ประสงค์ออกนาม')}</div>
        <div class="donor-time">${escapeHtml(donor.date || '')}</div>
      </div>
      <div class="donor-amount">${formatDonorAmountOrGift(donor)}</div>
    </div>
  `).join('');
    }

    function renderDashboard(stats, chartData, recentDonations, topDonors) {
        document.querySelector('.stat-total-amount').textContent = '฿' + formatNumber(stats.totalAmount);
        document.querySelector('.stat-total-donors').textContent = stats.totalDonors + ' คน';
        document.querySelector('.stat-pending-count').textContent = stats.pendingCount + ' รายการ';
        document.querySelector('.stat-average-amount').textContent = '฿' + formatNumber(stats.averageAmount);
        
        // New stats fields
        const eventPeriodEl = document.querySelector('.stat-event-period-amount');
        if (eventPeriodEl) eventPeriodEl.textContent = '฿' + formatNumber(stats.eventPeriodAmount || 0);
        
        const postEventEl = document.querySelector('.stat-post-event-amount');
        if (postEventEl) postEventEl.textContent = '฿' + formatNumber(stats.postEventAmount || 0);
        
        const additionalEl = document.querySelector('.stat-additional-count');
        if (additionalEl) additionalEl.textContent = (stats.additionalCount || 0) + ' รายการ';

        // Update notification badge with pending count
        updatePendingBadge(stats.pendingCount);

        // Growth percentage
        const growthEl = document.querySelector('.stat-growth');
        if (growthEl) {
            const isPositive = stats.growthPercent >= 0;
            growthEl.className = `stat-change ${isPositive ? 'positive' : 'negative'}`;
            growthEl.innerHTML = `${isPositive ? '↑' : '↓'} ${Math.abs(stats.growthPercent)}% จากเดือนก่อน`;
        }

        // Chart
        renderChart(chartData);

        // Recent donations
        renderRecentDonationsTable(recentDonations);

        // Top donors
        renderTopDonorsList(topDonors);
    }

    function updatePendingBadge(count) {
        const badge = document.getElementById('pendingBadge');
        if (badge) {
            badge.textContent = count || 0;
            // ซ่อน badge ถ้าไม่มีรายการรอตรวจสอบ
            badge.style.display = count > 0 ? 'flex' : 'none';
        }
    }

    function renderChart(chartData) {
        const ctx = document.getElementById('donationChart');
        if (!ctx) return;

        // Destroy existing chart
        if (AppState.chart) {
            AppState.chart.destroy();
            AppState.chart = null;
        }

        if (!chartData || !Array.isArray(chartData.data) || chartData.data.length === 0) {
            return;
        }

        AppState.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: chartData.labels || [],
                datasets: [{
                    label: 'ยอดบริจาค',
                    data: chartData.data,
                    backgroundColor: '#F5A623',
                    hoverBackgroundColor: '#E08E1D',
                    borderRadius: 6,
                    borderSkipped: false,
                    maxBarThickness: 36,
                    barPercentage: 0.6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        padding: 12,
                        titleFont: { size: 14, family: 'Kanit' },
                        bodyFont: { size: 13, family: 'Kanit' },
                        callbacks: {
                            label: function (context) {
                                return '฿' + formatNumber(context.raw);
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { font: { family: 'Kanit' } }
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(0, 0, 0, 0.05)' },
                        ticks: {
                            font: { family: 'Kanit' },
                            callback: function (value) {
                                return '฿' + formatNumber(value);
                            }
                        }
                    }
                }
            }
        });
    }

    function renderRecentDonationsTable(donations) {
        const tbody = document.getElementById('recentDonationsTable');
        if (!tbody) return;

        if (!donations || donations.length === 0) {
            tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center p-lg">
          <div class="empty-state">
            <div class="empty-icon">📭</div>
            <div class="empty-title">ยังไม่มีรายการบริจาค</div>
          </div>
        </td>
      </tr>
    `;
            return;
        }

        tbody.innerHTML = donations.map(d => `
    <tr>
      <td data-label="วันที่/เวลา">${escapeHtml(d.TimestampFormatted || '')}</td>
      <td data-label="ชื่อผู้บริจาค">
        <div class="d-flex align-center gap-sm">
          <div class="donor-avatar" style="width: 32px; height: 32px; font-size: 0.8rem; flex-shrink: 0; background: ${escapeHtml(d.BankColor)}20; color: ${escapeHtml(d.BankColor)}">
            ${escapeHtml((d.DonorName || 'ไ').charAt(0))}
          </div>
          <span>${escapeHtml(d.DonorName || 'ไม่ประสงค์ออกนาม')}</span>
        </div>
      </td>
      <td data-label="หลักฐาน">
        ${(d.SlipFileId || d.SlipUrl) ? `<button onclick="viewSlip('${escapeHtml(d.SlipFileId || d.SlipUrl)}')" class="btn btn-sm btn-secondary">🖼️ ดูสลิป</button>` : '-'}
      </td>
      <td data-label="จำนวนเงิน"><strong>฿${formatNumber(d.Amount)}</strong></td>
      <td data-label="สถานะ">
        <span class="status-badge ${escapeHtml(d.Status)}">
          ${getStatusText(d.Status)}
        </span>
      </td>
      <td data-label="จัดการ">
        <div class="actions">
          ${d.Status === 'pending' ? `
            <button class="action-btn approve" onclick="approveDonation('${escapeHtml(d.ID)}')" title="อนุมัติ">✓</button>
            <button class="action-btn reject" onclick="rejectDonation('${escapeHtml(d.ID)}')" title="ปฏิเสธ">✗</button>
          ` : ''}
        </div>
      </td>
    </tr>
  `).join('');
    }

    function renderTopDonorsList(donors) {
        const container = document.getElementById('topDonorsList');
        if (!container) return;

        if (!donors || donors.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>ยังไม่มีข้อมูล</p></div>';
            return;
        }

        const colors = ['#F5A623', '#4CAF50', '#2196F3', '#9C27B0', '#FF5722'];

        container.innerHTML = donors.map((donor, index) => `
    <div class="donor-item">
      <div class="donor-avatar" style="background-color: ${colors[index % colors.length]}20; color: ${colors[index % colors.length]}">
        ${escapeHtml((donor.name || 'ไ').charAt(0).toUpperCase())}
      </div>
      <div class="donor-info">
        <div class="donor-name">${escapeHtml(donor.name)}</div>
        <div class="donor-time">${escapeHtml(donor.lastDonationFormatted || '')}</div>
      </div>
      <div class="donor-amount">+฿${formatNumber(donor.total)}</div>
    </div>
  `).join('');
    }

    function renderDonationsList(donations) {
        const tbody = document.getElementById('donationsTableBody');
        if (!tbody) return;

        if (!donations || donations.length === 0) {
            tbody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center p-lg">
          <div class="empty-state">
            <div class="empty-icon">📭</div>
            <div class="empty-title">ไม่พบรายการบริจาค</div>
            <div class="empty-text">ยังไม่มีรายการบริจาคในระบบ</div>
          </div>
        </td>
      </tr>
    `;
            return;
        }

        const role = String(AppState.session?.role || 'staff').toLowerCase();

        tbody.innerHTML = donations.map(d => `
    <tr>
      <td data-label="วันที่/เวลา">${escapeHtml(d.TimestampFormatted || '')}</td>
      <td data-label="ชื่อผู้บริจาค">
        <div>
          <strong>${escapeHtml(d.DonorName || 'ไม่ประสงค์ออกนาม')}</strong>
          <div class="text-muted" style="font-size: 0.8rem">${escapeHtml(d.DonorPhone || '-')}</div>
          <div style="margin-top: 4px; display: flex; flex-direction: column; gap: 2px; align-items: flex-start;">
              <span class="phase-badge ${d.DonationPhase === 'POST_EVENT' ? 'post-event' : 'event-period'}">
                  ${d.DonationPhase === 'POST_EVENT' ? 'หลังจบกิจกรรม' : 'กิจกรรมหลัก'}
              </span>
              ${d.ContributionType === 'ADDITIONAL' ? `
                  <span class="phase-badge post-event" style="background-color: #f3e8ff; color: #7e22ce;">สนับสนุนเพิ่มเติม</span>
                  ${d.PreviousDonationReference ? `<div class="ref-text" title="อ้างอิง: ${escapeHtml(d.PreviousDonationReference)}">🔗 ${escapeHtml(d.PreviousDonationReference)}</div>` : ''}
              ` : ''}
          </div>
        </div>
      </td>
      <td data-label="ธนาคาร">
        ${String(d.PaymentMethod || '').toUpperCase() === 'GIFT'
            ? '<span style="color: #E91E63; font-weight: 500;">🎁 มอบของขวัญ</span>'
            : `<span style="color: ${escapeHtml(d.BankColor)}">${escapeHtml(d.BankDisplayName || d.BankCode)}</span>`}
      </td>
      <td data-label="หลักฐาน">
        ${(d.SlipFileId || d.SlipUrl)
            ? `<button onclick="viewSlip('${escapeHtml(d.SlipFileId || d.SlipUrl)}')" class="btn btn-sm btn-secondary">${String(d.PaymentMethod || '').toUpperCase() === 'GIFT' ? '🖼️ ดูรูปของขวัญ' : '🖼️ ดูสลิป'}</button>`
            : '-'}
      </td>
      <td data-label="จำนวนเงิน"><strong>${String(d.PaymentMethod || '').toUpperCase() === 'GIFT'
            ? formatDonorAmountOrGift(d)
            : '฿' + formatNumber(d.Amount)}</strong></td>
      <td data-label="สถานะ">
        <span class="status-badge ${escapeHtml(d.Status)}">
          ${getStatusText(d.Status)}
        </span>
      </td>
      <td data-label="จัดการ">
        <div class="actions">
          ${d.Status === 'pending' ? `
            <button class="action-btn approve" onclick="approveDonation('${escapeHtml(d.ID)}')" title="อนุมัติ">✓</button>
            <button class="action-btn reject" onclick="rejectDonation('${escapeHtml(d.ID)}')" title="ปฏิเสธ">✗</button>
          ` : ''}
          <button class="action-btn" onclick="viewDonation('${d.ID}')" title="ดูรายละเอียด" style="background: var(--info-light); color: var(--info-color);">👁</button>
          ${role === 'admin' ? `
            <button class="action-btn reject" onclick="deleteDonation('${d.ID}')" title="ลบ">🗑</button>
          ` : ''}
        </div>
      </td>
    </tr>
  `).join('');
    }

    function renderBankAccountsList() {
        const container = document.getElementById('bankAccountsList');
        if (!container) return;

        if (!AppState.bankAccounts || AppState.bankAccounts.length === 0) {
            container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🏦</div>
        <div class="empty-title">ยังไม่มีบัญชีธนาคาร</div>
        <div class="empty-text">เพิ่มบัญชีธนาคารเพื่อรับเงินบริจาค</div>
        <button class="btn btn-primary" onclick="openBankAccountModal()">+ เพิ่มบัญชี</button>
      </div>
    `;
            return;
        }

        container.innerHTML = AppState.bankAccounts.map(acc => {
            const bankCode = acc.BankCode || 'OTHER';
            const bankColor = acc.BankColor || '#666';
            const bankName = acc.BankDisplayName || acc.BankName || bankCode;
            const accountNumber = acc.AccountNumber || '';
            const accountName = acc.AccountName || '';
            const isActive = acc.IsActive === true || acc.IsActive === 'TRUE' || acc.IsActive === 'true';

            return `
                <div class="bank-account-item">
                    <div class="bank-account-info">
                        <div class="bank-account-icon" style="background-color: ${escapeHtml(bankColor)}">
                            ${escapeHtml(bankCode.substring(0, 2))}
                        </div>
                        <div class="bank-account-details">
                            <h4>${escapeHtml(bankName)}</h4>
                            <p>${escapeHtml(formatAccountNumber(accountNumber))} - ${escapeHtml(accountName)}</p>
                        </div>
                    </div>
                    <div class="bank-account-actions">
                        <label class="toggle-label">
                            <input type="checkbox" class="toggle-input" ${isActive ? 'checked' : ''} onchange="toggleBankAccount('${escapeHtml(acc.ID)}', this.checked)">
                            <span class="toggle-switch"></span>
                        </label>
                        <button type="button" class="btn btn-sm btn-secondary" onclick="editBankAccount('${escapeHtml(acc.ID)}')">แก้ไข</button>
                        <button type="button" class="btn btn-sm btn-danger" onclick="deleteBankAccount('${escapeHtml(acc.ID)}')">ลบ</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderSettingsForm(settings) {
        if (!settings) return;

        const toBoolean = (val) => val === true || val === 'true' || val === 'on' || val === '1';
        const formatDateForInput = (dateStr) => {
            if (!dateStr) return '';
            try {
                const d = new Date(dateStr);
                if (isNaN(d.getTime())) return dateStr;
                return d.toISOString().split('T')[0];
            } catch (e) {
                return dateStr;
            }
        };
        const setInputValue = (name, val) => {
            const el = document.querySelector(`#settingsForm [name="${name}"]`);
            if (el) el.value = val;
        };
        const setCheckboxValue = (name, checked) => {
            const el = document.querySelector(`#settingsForm [name="${name}"]`);
            if (el) el.checked = checked;
        };

        setInputValue('ProjectName', settings.ProjectName || '');
        setInputValue('ProjectDescription', settings.ProjectDescription || '');
        setInputValue('ProjectType', settings.ProjectType || '');
        setInputValue('Tags', settings.Tags || '');
        setInputValue('ProjectCoverUrl', settings.ProjectCoverUrl || '');
        setInputValue('SidebarTitle', settings.SidebarTitle || '');
        setInputValue('TargetAmount', settings.TargetAmount || '');
        setInputValue('OpeningBalance', settings.OpeningBalance || '0');
        setInputValue('StartDate', formatDateForInput(settings.StartDate));
        setInputValue('EndDate', formatDateForInput(settings.EndDate));
        setInputValue('DriveFolderId', settings.DriveFolderId || '');
        setInputValue('ContactPerson', settings.ContactPerson || '');
        setInputValue('ContactPhone', settings.ContactPhone || '');
        setInputValue('ContactPhone2', settings.ContactPhone2 || '');
        setInputValue('ContactEmail', settings.ContactEmail || '');
        setInputValue('ContactAttendanceType', settings.ContactAttendanceType || 'Onsite');

        setCheckboxValue('AutoApproveEnabled', toBoolean(settings.AutoApproveEnabled));
        setCheckboxValue('AutoApproveWithSlip', toBoolean(settings.AutoApproveWithSlip));
        setCheckboxValue('AutoApproveReturning', toBoolean(settings.AutoApproveReturning));
        setCheckboxValue('AutoApproveAll', toBoolean(settings.AutoApproveAll));
        setInputValue('AutoApproveAmount', settings.AutoApproveAmount || '');
        setInputValue('CacheTTL', settings.CacheTTL || '');
        setInputValue('EventStatus', settings.EventStatus || 'OPEN');
        setCheckboxValue('AutoUpdateEventStatus', toBoolean(settings.AutoUpdateEventStatus));
        setInputValue('ActivityType', settings.ActivityType || 'BOTH');
        setCheckboxValue('DonationChannelOnline', settings.DonationChannelOnline === undefined || settings.DonationChannelOnline === null || settings.DonationChannelOnline === '' ? true : toBoolean(settings.DonationChannelOnline));
        setCheckboxValue('DonationChannelOnsite', settings.DonationChannelOnsite === undefined || settings.DonationChannelOnsite === null || settings.DonationChannelOnsite === '' ? true : toBoolean(settings.DonationChannelOnsite));
        setCheckboxValue('GiftDonationEnabled', settings.GiftDonationEnabled === undefined || settings.GiftDonationEnabled === null || settings.GiftDonationEnabled === '' ? true : toBoolean(settings.GiftDonationEnabled));

        // Render project cover preview
        const coverUrl = settings.ProjectCoverUrl || '';
        const previewFrame = document.getElementById('projectCoverPreviewFrame');
        const previewImg = document.getElementById('projectCoverPreview');
        const previewBlur = document.getElementById('projectCoverPreviewBlur');
        const uploadName = document.getElementById('projectCoverUploadName');
        if (coverUrl) {
            if (previewImg) previewImg.src = coverUrl;
            if (previewBlur) previewBlur.style.backgroundImage = `url(${coverUrl})`;
            if (previewFrame) previewFrame.style.display = 'block';
            if (uploadName) uploadName.textContent = 'มีภาพปกปัจจุบันแล้ว (เลือกภาพใหม่หากต้องการเปลี่ยน)';
        } else {
            if (previewImg) previewImg.removeAttribute('src');
            if (previewBlur) previewBlur.style.backgroundImage = '';
            if (previewFrame) previewFrame.style.display = 'none';
            if (uploadName) uploadName.textContent = 'ยังไม่ได้เลือกภาพใหม่';
        }
        AppState.uploadedCoverFile = null;
        const coverFileInput = document.getElementById('projectCoverFile');
        if (coverFileInput) coverFileInput.value = '';
    }

    function collectSettingsFormData() {
        const getInputValue = (name) => {
            const el = document.querySelector(`#settingsForm [name="${name}"]`);
            return el ? el.value : '';
        };
        const getCheckboxValue = (name) => {
            const el = document.querySelector(`#settingsForm [name="${name}"]`);
            return el ? (el.checked ? 'true' : 'false') : 'false';
        };

        return {
            ProjectName: getInputValue('ProjectName'),
            ProjectDescription: getInputValue('ProjectDescription'),
            ProjectType: getInputValue('ProjectType'),
            Tags: getInputValue('Tags'),
            ProjectCoverUrl: getInputValue('ProjectCoverUrl'),
            SidebarTitle: getInputValue('SidebarTitle'),
            TargetAmount: getInputValue('TargetAmount'),
            OpeningBalance: getInputValue('OpeningBalance'),
            StartDate: getInputValue('StartDate'),
            EndDate: getInputValue('EndDate'),
            DriveFolderId: getInputValue('DriveFolderId'),
            AdminPassword: getInputValue('AdminPassword'),
            CacheTTL: getInputValue('CacheTTL'),
            AutoApproveEnabled: getCheckboxValue('AutoApproveEnabled'),
            AutoApproveWithSlip: getCheckboxValue('AutoApproveWithSlip'),
            AutoApproveReturning: getCheckboxValue('AutoApproveReturning'),
            AutoApproveAll: getCheckboxValue('AutoApproveAll'),
            AutoApproveAmount: getInputValue('AutoApproveAmount'),
            ContactPerson: getInputValue('ContactPerson'),
            ContactPhone: getInputValue('ContactPhone'),
            ContactPhone2: getInputValue('ContactPhone2'),
            ContactEmail: getInputValue('ContactEmail'),
            ContactAttendanceType: getInputValue('ContactAttendanceType'),
            EventStatus: getInputValue('EventStatus'),
            AutoUpdateEventStatus: getCheckboxValue('AutoUpdateEventStatus'),
            ActivityType: getInputValue('ActivityType') || 'BOTH',
            DonationChannelOnline: getCheckboxValue('DonationChannelOnline'),
            DonationChannelOnsite: getCheckboxValue('DonationChannelOnsite'),
            GiftDonationEnabled: getCheckboxValue('GiftDonationEnabled')
        };
    }

    // ===== NAVIGATION =====
    function navigateTo(page) {
        if (page === 'donate' && AppState.settings && AppState.settings.effectiveEventStatus === 'CLOSED') {
            showToast('ขออภัย โครงการนี้ปิดรับการสนับสนุนแล้ว', 'error');
            page = 'public';
        } else if (page === 'donate' && !isOnlineChannelEnabled(AppState.settings)) {
            showToast('ขออภัย โครงการนี้ปิดรับบริจาคผ่านช่องทาง Online', 'error');
            page = 'public';
        }

        document.querySelectorAll('.page-section').forEach(section => {
            section.classList.remove('active');
        });

        const targetSection = document.getElementById(`${page}Section`);
        if (targetSection) {
            targetSection.classList.add('active');
            AppState.currentPage = page;
        }

        // Render sidebar bank account and contact when navigating to donate page
        if (page === 'donate') {
            renderSidebarBankAccounts();
            const currentStatus = (AppState.settings && AppState.settings.effectiveEventStatus) || 'OPEN';
            setupDonationFormForStatus(currentStatus);
        }

        // Update Header CTA visibility instantly upon navigation
        const navCta = document.querySelector('.public-nav .nav-cta');
        if (navCta) {
            if (page === 'public') {
                if (window.scrollY >= 250) {
                    navCta.classList.add('visible');
                } else {
                    navCta.classList.remove('visible');
                }
            } else {
                navCta.classList.remove('visible');
            }
        }
    }

    function navigateAdmin(page) {
        const role = String(AppState.session?.role || 'staff').toLowerCase();
        if (role !== 'admin' && (page === 'settings' || page === 'users' || page === 'projects')) {
            showToast('คุณไม่มีสิทธิ์เข้าใช้งานหน้านี้', 'error');
            return;
        }

        document.querySelectorAll('.admin-page').forEach(p => {
            p.classList.remove('active');
        });

        document.querySelectorAll('.sidebar-menu .menu-item').forEach(item => {
            item.classList.remove('active');
        });

        const targetPage = document.getElementById(`admin${capitalize(page)}`);
        const menuItem = document.querySelector(`.menu-item[data-page="${page}"]`);

        if (targetPage) {
            targetPage.classList.add('active');
            AppState.currentAdminPage = page;
        }

        if (menuItem) {
            menuItem.classList.add('active');
        }

        closeSidebar();

        // Load data for page
        switch (page) {
            case 'dashboard':
                loadDashboardData();
                break;
            case 'donations':
                loadDonations();
                break;
            case 'donors':
                loadDonors();
                break;
            case 'projects':
                loadAdminProjectsPage();
                break;
            case 'settings':
                loadSettings();
                break;
            case 'users':
                loadUsers();
                break;
        }
    }

    async function navigateToPublicHome() {
        await navigateToProjectList();
    }

    async function handleHashChange() {
        const hash = window.location.hash;
        if (hash === '#admin') {
            if (!AppState.isAdmin) {
                showAdminLogin();
            } else {
                await loadAdminProjects();
                navigateTo('admin');
                navigateAdmin(AppState.currentAdminPage || 'dashboard');
            }
        } else if (hash === '#donate') {
            if (!AppState.currentProjectId) {
                navigateTo('projectList');
            } else {
                navigateTo('donate');
            }
        } else {
            const urlProjectId = getProjectIdFromUrl();
            if (urlProjectId) {
                navigateTo('public');
            } else {
                await showProjectListOrSingle();
            }
        }
    }

    async function handlePopState() {
        const urlProjectId = getProjectIdFromUrl();
        const hash = window.location.hash;
        if (hash === '#admin' && AppState.isAdmin) {
            navigateTo('admin');
            return;
        }
        if (urlProjectId) {
            AppState.currentProjectId = urlProjectId;
            showLoading('กำลังโหลดข้อมูลโครงการ...');
            try {
                const found = await loadPublicData(urlProjectId);
                if (found) {
                    navigateTo(hash === '#donate' ? 'donate' : 'public');
                }
            } finally {
                hideLoading();
            }
        } else {
            AppState.currentProjectId = null;
            await showProjectListOrSingle();
        }
    }

    // ===== ADMIN AUTH =====
    function showAdminLogin() {
        Swal.fire({
            title: 'เข้าสู่ระบบ',
            html: `
                <input type="text" id="swalUsername" class="swal2-input" placeholder="ชื่อผู้ใช้งาน (Username)" style="margin-bottom: 10px; width: 80%; box-sizing: border-box;">
                <div style="position: relative; width: 80%; margin: 0 auto; display: flex; align-items: center; box-sizing: border-box;">
                    <input type="password" id="swalPassword" class="swal2-input" placeholder="รหัสผ่าน (Password)" style="width: 100%; margin: 0; padding-right: 44px; box-sizing: border-box;">
                    <button type="button" id="togglePasswordBtn" aria-label="แสดงรหัสผ่าน" style="
                        position: absolute;
                        right: 8px;
                        background: none;
                        border: none;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        width: 44px;
                        height: 44px;
                        min-width: 44px;
                        min-height: 44px;
                        z-index: 10;
                        outline: none;
                        color: #666;
                    "></button>
                </div>
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'เข้าสู่ระบบ',
            cancelButtonText: 'ยกเลิก',
            allowOutsideClick: false,
            allowEscapeKey: false,
            didOpen: () => {
                const toggleBtn = document.getElementById('togglePasswordBtn');
                const passwordInput = document.getElementById('swalPassword');
                if (toggleBtn && passwordInput) {
                    const eyeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
                    const eyeOffSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
                    
                    toggleBtn.innerHTML = eyeSvg;
                    
                    const handleToggle = () => {
                        if (passwordInput.type === 'password') {
                            passwordInput.type = 'text';
                            toggleBtn.innerHTML = eyeOffSvg;
                            toggleBtn.setAttribute('aria-label', 'ซ่อนรหัสผ่าน');
                        } else {
                            passwordInput.type = 'password';
                            toggleBtn.innerHTML = eyeSvg;
                            toggleBtn.setAttribute('aria-label', 'แสดงรหัสผ่าน');
                        }
                    };
                    
                    toggleBtn.addEventListener('click', (e) => {
                        e.preventDefault();
                        handleToggle();
                        passwordInput.focus();
                    });
                    
                    toggleBtn.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            handleToggle();
                            passwordInput.focus();
                        }
                    });
                }
            },
            preConfirm: () => {
                const username = document.getElementById('swalUsername').value.trim();
                const password = document.getElementById('swalPassword').value.trim();
                if (!username) {
                    Swal.showValidationMessage('กรุณากรอกชื่อผู้ใช้งาน');
                    return false;
                }
                if (!password) {
                    Swal.showValidationMessage('กรุณากรอกรหัสผ่าน');
                    return false;
                }
                return { username: username, password: password };
            }
        }).then(async (result) => {
            if (result.isConfirmed) {
                showLoading('กำลังตรวจสอบ...');
                try {
                    const response = await callApi('loginUser', result.value.username, result.value.password);
                    if (response.success) {
                        AppState.isAdmin = true;
                        AppState.session = response.session;
                        
                        // Save session to localStorage (expires in 6 hours)
                        const loginAtTime = new Date(response.session.loginAt || new Date()).getTime();
                        const expiresAt = loginAtTime + (6 * 60 * 60 * 1000); // 6 hours
                        const sessionData = {
                            username: response.session.username,
                            displayName: response.session.displayName,
                            role: response.session.role,
                            permissions: response.session.permissions,
                            loginAt: response.session.loginAt,
                            expiresAt: expiresAt,
                            sessionToken: response.session.sessionToken
                        };
                        localStorage.setItem('donationAdminSession', JSON.stringify(sessionData));
                        
                        applySessionPermissions(response.session);
                        await loadAdminProjects();
                        navigateTo('admin');
                        navigateAdmin('dashboard');
                        showToast('เข้าสู่ระบบสำเร็จ', 'success');
                    } else {
                        window.location.hash = '';
                        showAlert('ไม่สำเร็จ', response.message || 'รหัสผ่านไม่ถูกต้อง', 'error');
                    }
                } catch (error) {
                    window.location.hash = '';
                    showAlert('ข้อผิดพลาด', error.message, 'error');
                } finally {
                    hideLoading();
                }
            } else {
                window.location.hash = '';
            }
        });
    }

    function applySessionPermissions(session) {
        if (!session) return;
        
        const role = String(session.role || 'staff').toLowerCase();
        
        // เปลี่ยนชื่อโปรไฟล์และบทบาทมุมขวาบน
        const displaySpan = document.getElementById('loggedInUserDisplay');
        const avatarDiv = document.getElementById('loggedInUserAvatar');
        
        if (displaySpan) {
            displaySpan.textContent = `${session.displayName} (${role === 'admin' ? 'ผู้ดูแลระบบ' : 'เจ้าหน้าที่'})`;
        }
        if (avatarDiv) {
            avatarDiv.textContent = session.displayName ? session.displayName.substring(0, 1).toUpperCase() : 'U';
        }
        
        // เปิด/ปิด การแสดงผลปุ่มเมนูสิทธิ์ต่างๆ
        const menuItemUsers = document.getElementById('menuItemUsers');
        if (menuItemUsers) {
            menuItemUsers.style.display = role === 'admin' ? 'flex' : 'none';
        }

        const menuItemProjects = document.getElementById('menuItemProjects');
        if (menuItemProjects) {
            menuItemProjects.style.display = role === 'admin' ? 'flex' : 'none';
        }
        
        const menuItemSettings = document.querySelector('.menu-item[data-page="settings"]');
        if (menuItemSettings) {
            menuItemSettings.style.display = role === 'admin' ? 'flex' : 'none';
        }

        updatePublicNavAuthUI();
    }

    function updateHiddenProjectNotice() {
        const noticeEl = document.getElementById('hiddenProjectBanner');
        if (!noticeEl) return;
        const isHidden = !!(AppState.settings && (AppState.settings.IsPublic === false || String(AppState.settings.IsPublic).toLowerCase() === 'false'));
        if (AppState.isAdmin && isHidden) {
            noticeEl.textContent = '🙈 โครงการนี้ถูกซ่อนจากหน้าแรก — เข้าได้เฉพาะผู้มีลิงก์ตรง';
            noticeEl.style.display = '';
        } else {
            noticeEl.style.display = 'none';
        }
    }

    function updatePublicNavAuthUI() {
        const loggedOutEls = [
            document.getElementById('navAuthLoggedOut'),
            document.getElementById('projectListAuthLoggedOut')
        ];
        const loggedInEls = [
            document.getElementById('navAuthLoggedIn'),
            document.getElementById('projectListAuthLoggedIn')
        ];
        if (AppState.isAdmin) {
            loggedOutEls.forEach(el => { if (el) el.style.display = 'none'; });
            loggedInEls.forEach(el => { if (el) el.style.display = 'flex'; });
        } else {
            loggedOutEls.forEach(el => { if (el) el.style.display = 'flex'; });
            loggedInEls.forEach(el => { if (el) el.style.display = 'none'; });
        }
        updateHiddenProjectNotice();
        if (AppState.currentPage === 'projectList' && Array.isArray(AppState.publicProjects) && AppState.publicProjects.length === 0) {
            renderPublicProjectsGrid(AppState.publicProjects);
        }
    }

    function logout() {
        showConfirm('ออกจากระบบ', 'คุณต้องการออกจากระบบใช่หรือไม่?', 'ออกจากระบบ', 'ยกเลิก')
            .then(async (result) => {
                if (result.isConfirmed) {
                    AppState.isAdmin = false;
                    AppState.session = null;
                    localStorage.removeItem('donationAdminSession');
                    
                    // Reset user display and hide admin-only menus
                    const displaySpan = document.getElementById('loggedInUserDisplay');
                    const avatarDiv = document.getElementById('loggedInUserAvatar');
                    if (displaySpan) {
                        displaySpan.textContent = 'ระบบ (admin)';
                    }
                    if (avatarDiv) {
                        avatarDiv.textContent = 'A';
                    }
                    const menuItemUsers = document.getElementById('menuItemUsers');
                    if (menuItemUsers) {
                        menuItemUsers.style.display = 'none';
                    }
                    const menuItemProjects = document.getElementById('menuItemProjects');
                    if (menuItemProjects) {
                        menuItemProjects.style.display = 'none';
                    }
                    const menuItemSettings = document.querySelector('.menu-item[data-page="settings"]');
                    if (menuItemSettings) {
                        menuItemSettings.style.display = 'none';
                    }

                    updatePublicNavAuthUI();

                    const urlPid = getProjectIdFromUrl();
                    if (urlPid) {
                        history.replaceState({}, '', window.location.pathname + window.location.search);
                        navigateTo('public');
                    } else {
                        history.replaceState({}, '', '/');
                        await showProjectListOrSingle();
                    }
                    showToast('ออกจากระบบเรียบร้อย', 'success');
                }
            });
    }

    // ===== DONATION ACTIONS =====
    async function approveDonation(id) {
        const result = await showConfirm('อนุมัติรายการ', 'คุณต้องการอนุมัติรายการบริจาคนี้ใช่หรือไม่?', 'อนุมัติ', 'ยกเลิก');

        if (result.isConfirmed) {
            showLoading('กำลังอนุมัติ...');
            try {
                const response = await callApi('approveDonation', id);
                if (response.success) {
                    showToast('อนุมัติรายการเรียบร้อย', 'success');
                    loadDashboardData();
                    loadDonations();
                } else {
                    showAlert('ไม่สำเร็จ', response.message, 'error');
                }
            } catch (error) {
                showAlert('ข้อผิดพลาด', error.message, 'error');
            } finally {
                hideLoading();
            }
        }
    }

    async function rejectDonation(id) {
        const { value: note } = await Swal.fire({
            title: 'ปฏิเสธรายการ',
            input: 'textarea',
            inputLabel: 'เหตุผลในการปฏิเสธ (ไม่บังคับ)',
            inputPlaceholder: 'กรอกเหตุผล...',
            showCancelButton: true,
            confirmButtonText: 'ปฏิเสธ',
            cancelButtonText: 'ยกเลิก',
            confirmButtonColor: '#F44336'
        });

        if (note !== undefined) {
            showLoading('กำลังดำเนินการ...');
            try {
                const response = await callApi('rejectDonation', id, note);
                if (response.success) {
                    showToast('ปฏิเสธรายการเรียบร้อย', 'success');
                    loadDashboardData();
                    loadDonations();
                } else {
                    showAlert('ไม่สำเร็จ', response.message, 'error');
                }
            } catch (error) {
                showAlert('ข้อผิดพลาด', error.message, 'error');
            } finally {
                hideLoading();
            }
        }
    }

    async function deleteDonation(id) {
        const role = String(AppState.session?.role || 'staff').toLowerCase();
        if (role !== 'admin') {
            showAlert('สิทธิ์การใช้งาน', 'เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ลบรายการบริจาค', 'error');
            return;
        }

        const result = await showConfirm('ลบรายการ', 'คุณต้องการลบรายการบริจาคนี้ใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้', 'ลบ', 'ยกเลิก');

        if (result.isConfirmed) {
            showLoading('กำลังลบ...');
            try {
                const response = await callApi('deleteDonation', id);
                if (response.success) {
                    showToast('ลบรายการเรียบร้อย', 'success');
                    loadDonations();
                } else {
                    showAlert('ไม่สำเร็จ', response.message, 'error');
                }
            } catch (error) {
                showAlert('ข้อผิดพลาด', error.message, 'error');
            } finally {
                hideLoading();
            }
        }
    }

    async function viewSlip(urlOrId) {
        if (!urlOrId) return;
        showLoading('กำลังโหลดหลักฐาน...');
        try {
            const result = await callApi('getSlipImage', urlOrId);
            if (!result || !result.success || !result.dataUrl) {
                showAlert('ไม่สามารถเปิดหลักฐานได้', result?.message || 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง', 'error');
                return;
            }
            Swal.fire({
                title: 'หลักฐานการโอนเงิน',
                imageUrl: result.dataUrl,
                imageAlt: 'สลิปโอนเงิน',
                customClass: { image: 'swal-slip-image' },
                confirmButtonText: 'ปิด',
                confirmButtonColor: 'var(--primary-color, #4CAF50)'
            });
        } catch (error) {
            showAlert('ไม่สามารถเปิดหลักฐานได้', error.message || 'เกิดข้อผิดพลาด', 'error');
        } finally {
            hideLoading();
        }
    }

    async function viewDonation(id) {
        const donation = AppState.donations.find(d => d.ID === id);
        if (!donation) return;

        // Translate details for modal display
        const isGift = String(donation.PaymentMethod || '').toUpperCase() === 'GIFT';
        const phaseText = donation.DonationPhase === 'POST_EVENT' ? 'หลังจบกิจกรรม' : 'กิจกรรมหลัก';
        const contribText = donation.ContributionType === 'ADDITIONAL' ? 'สนับสนุนเพิ่มเติม' : 'บริจาคครั้งแรก';
        const attendanceText = donation.AttendanceType === 'PostEvent' ? '— (หลังจบกิจกรรม)' : (donation.AttendanceType || '-');

        Swal.fire({
            title: isGift ? 'รายละเอียดการมอบของขวัญ' : 'รายละเอียดการบริจาค',
            html: `
      <div style="text-align: left; font-family: 'Kanit', sans-serif;">
        <p><strong>ชื่อผู้บริจาค:</strong> ${escapeHtml(donation.DonorName || 'ไม่ประสงค์ออกนาม')}</p>
        <p><strong>ตำแหน่ง:</strong> ${escapeHtml(donation.Position || '-')}</p>
        <p><strong>หน่วยงาน:</strong> ${escapeHtml(donation.Organization || '-')}</p>
        <p><strong>เบอร์โทร:</strong> ${escapeHtml(donation.DonorPhone || '-')}</p>
        <p><strong>เข้าร่วมกิจกรรม:</strong> ${escapeHtml(attendanceText)}</p>
        <p><strong>ลักษณะการสนับสนุน:</strong> ${contribText}</p>
        ${donation.ContributionType === 'ADDITIONAL' && donation.PreviousDonationReference ? `<p><strong>อ้างอิงรายการเดิม:</strong> ${escapeHtml(donation.PreviousDonationReference)}</p>` : ''}
        <p><strong>ช่วงการบริจาค:</strong> ${phaseText}</p>
        ${isGift ? `
        <p><strong>ประเภท:</strong> <span style="color: #E91E63; font-weight: 600;">🎁 มอบของขวัญ</span></p>
        <p><strong>รายละเอียดของขวัญ:</strong> ${escapeHtml(donation.GiftDescription || '-')}</p>
        ${donation.GiftQuantity ? `<p><strong>จำนวนชิ้น / ชุด:</strong> ${escapeHtml(donation.GiftQuantity)}</p>` : ''}
        <p><strong>วันที่บันทึก:</strong> ${escapeHtml(donation.TransferDateFormatted || '-')}</p>
        ` : `
        <p><strong>จำนวนเงิน:</strong> ฿${formatNumber(donation.Amount)}</p>
        <p><strong>ธนาคาร:</strong> ${escapeHtml(donation.BankDisplayName || donation.BankCode)}</p>
        <p><strong>วันที่โอน:</strong> ${escapeHtml(donation.TransferDateFormatted || '-')}</p>
        `}
        <p><strong>สถานะ:</strong> <span class="status-badge ${donation.Status}">${getStatusText(donation.Status)}</span></p>
        ${(donation.SlipFileId || donation.SlipUrl) ? `<p><strong>${isGift ? 'รูปของขวัญ' : 'สลิป'}:</strong> <button onclick="viewSlip('${escapeHtml(donation.SlipFileId || donation.SlipUrl)}')" class="btn btn-sm btn-secondary" style="margin-left: 5px;">${isGift ? '🖼️ ดูรูปของขวัญ' : '🖼️ ดูสลิป'}</button></p>` : ''}
        ${donation.Note ? `<p><strong>หมายเหตุ:</strong> ${escapeHtml(donation.Note)}</p>` : ''}
      </div>
    `,
            confirmButtonText: 'ปิด'
        });
    }

    // ===== BANK ACCOUNT ACTIONS =====
    function openBankAccountModal(account = null) {
        try {
            AppState.editingId = account?.ID || null;

            const modal = document.getElementById('bankAccountModal');
            const form = document.getElementById('bankAccountForm');

            if (!modal || !form) {
                console.error('Modal or form not found');
                return;
            }

            const title = modal.querySelector('.modal-title');
            if (title) {
                title.textContent = account ? 'แก้ไขบัญชีธนาคาร' : 'เพิ่มบัญชีธนาคาร';
            }
            form.reset();

            if (account) {
                // Safely set form values
                const setFieldValue = (name, value) => {
                    const field = form.querySelector(`[name="${name}"]`);
                    if (field) field.value = value || '';
                };

                setFieldValue('BankCode', account.BankCode);
                setFieldValue('BankName', account.BankName);
                setFieldValue('AccountNumber', account.AccountNumber);
                setFieldValue('AccountName', account.AccountName);
                setFieldValue('Branch', account.Branch);
                setFieldValue('AccountType', account.AccountType || 'savings');
                setFieldValue('QRCodeType', account.QRCodeType || 'none');
                setFieldValue('PromptPayId', account.PromptPayId);
                setFieldValue('QRCodeUrl', account.QRCodeUrl);
                setFieldValue('DisplayOrder', account.DisplayOrder || 1);
            }

            // Toggle QR fields based on selected type
            if (typeof toggleQRCodeFields === 'function') {
                toggleQRCodeFields();
            }

            openModal('bankAccountModal');
        } catch (error) {
            console.error('openBankAccountModal error:', error);
            showAlert('ข้อผิดพลาด', 'ไม่สามารถเปิดหน้าต่างแก้ไขได้: ' + error.message, 'error');
        }
    }

    function editBankAccount(id) {
        const account = AppState.bankAccounts.find(a => a.ID === id);
        if (account) {
            openBankAccountModal(account);
        }
    }

    async function toggleBankAccount(id, isActive) {
        try {
            const account = AppState.bankAccounts.find(a => a.ID === id);
            if (account) {
                await callApi('updateBankAccount', id, { ...account, IsActive: isActive, ProjectId: AppState.currentProjectId });
                showToast(isActive ? 'เปิดใช้งานบัญชี' : 'ปิดใช้งานบัญชี', 'success');
                await loadPublicData();
                await loadBankAccounts();
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
            loadBankAccounts(); // Refresh to revert
        }
    }

    async function deleteBankAccount(id) {
        const role = String(AppState.session?.role || 'staff').toLowerCase();
        if (role !== 'admin') {
            showAlert('สิทธิ์การใช้งาน', 'เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ลบบัญชีธนาคาร', 'error');
            return;
        }

        const result = await showConfirm('ลบบัญชีธนาคาร', 'คุณต้องการลบบัญชีธนาคารนี้ใช่หรือไม่?', 'ลบ', 'ยกเลิก');

        if (result.isConfirmed) {
            showLoading('กำลังลบ...');
            try {
                const response = await callApi('deleteBankAccount', id);
                if (response.success) {
                    showToast('ลบบัญชีธนาคารเรียบร้อย', 'success');
                    await loadPublicData();
                    await loadBankAccounts();
                } else {
                    showAlert('ไม่สำเร็จ', response.message, 'error');
                }
            } catch (error) {
                showAlert('ข้อผิดพลาด', error.message, 'error');
            } finally {
                hideLoading();
            }
        }
    }

    async function saveBankAccount(ev) {
        const form = document.getElementById('bankAccountForm');
        const btn = ev?.currentTarget || document.querySelector('#bankAccountModal [onclick*="saveBankAccount"]');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());

        ['BankName', 'AccountNumber', 'AccountName', 'Branch', 'PromptPayId', 'QRCodeUrl'].forEach(key => {
            if (typeof data[key] === 'string') data[key] = data[key].trim();
        });

        if (data.QRCodeType === 'none') {
            data.QRCodeUrl = '';
            data.PromptPayId = '';
        } else if (data.QRCodeType === 'auto') {
            data.QRCodeUrl = '';
        } else if (data.QRCodeType === 'custom') {
            data.PromptPayId = '';
        }

        if (!data.BankCode || !data.AccountNumber || !data.AccountName) {
            showAlert('กรุณากรอกข้อมูลให้ครบ', 'รหัสธนาคาร เลขบัญชี และชื่อบัญชี เป็นข้อมูลที่จำเป็น', 'warning');
            return;
        }

        setButtonLoading(btn, true);
        showLoading('กำลังบันทึก...');

        try {
            let response;
            const bankPayload = { ...data, ProjectId: AppState.currentProjectId };
            if (AppState.editingId) {
                response = await callApi('updateBankAccount', AppState.editingId, bankPayload);
            } else {
                response = await callApi('createBankAccount', bankPayload);
            }

            if (response.success) {
                showToast(response.message, 'success');
                closeModal('bankAccountModal');
                await loadPublicData();
                await loadBankAccounts();
            } else {
                showAlert('ไม่สำเร็จ', response.message, 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            setButtonLoading(btn, false);
            hideLoading();
        }
    }

    // ===== SETTINGS ACTIONS =====
    async function saveSettings(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();

        const btn = event?.submitter || document.querySelector('#settingsForm button[type="submit"]') || document.querySelector('[onclick="saveSettings()"]');
        setButtonLoading(btn, true, '⏳ กำลังบันทึก...');

        try {
            const data = { ...collectSettingsFormData(), ProjectId: AppState.currentProjectId };

            // หากมีการเลือกภาพปกใหม่ ให้อัปโหลดไปยัง Google Drive ก่อน
            if (AppState.uploadedCoverFile) {
                const uploadStatus = document.getElementById('projectCoverUploadStatus');
                if (uploadStatus) uploadStatus.textContent = '⏳ กำลังอัปโหลดภาพปกโครงการ...';
                
                const base64 = await fileToBase64(AppState.uploadedCoverFile);
                const uploadResult = await callApi('uploadProjectCover', base64, AppState.uploadedCoverFile.type, AppState.currentProjectId);
                
                if (uploadResult && uploadResult.success && uploadResult.fileUrl) {
                    data.ProjectCoverUrl = uploadResult.fileUrl;
                    const hiddenCoverInput = document.querySelector('#settingsForm [name="ProjectCoverUrl"]');
                    if (hiddenCoverInput) hiddenCoverInput.value = uploadResult.fileUrl;
                    AppState.uploadedCoverFile = null;
                } else {
                    throw new Error(uploadResult?.message || 'อัปโหลดภาพปกไม่สำเร็จ');
                }
            }

            const response = await callApi('saveSettings', data);

            if (!response || !response.success) {
                showAlert('ไม่สำเร็จ', response?.message || 'บันทึกไม่สำเร็จ', 'error');
                return;
            }

            AppState.settings = response.settings || data;

            renderSettingsForm(AppState.settings);

            await loadPublicData(AppState.currentProjectId);
            await loadAdminProjects();
            updateAdminOnsiteButton();

            if (AppState.currentAdminPage === 'dashboard') {
                await loadDashboardData();
            }

            showToast(response.message || 'บันทึกการตั้งค่าเรียบร้อย', 'success');
        } catch (error) {
            console.error('saveSettings error:', error);
            showToast(error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล', 'error');
        } finally {
            const uploadStatus = document.getElementById('projectCoverUploadStatus');
            if (uploadStatus) uploadStatus.textContent = 'ระบบจะบีบอัดภาพเป็น JPEG ไม่เกินประมาณ 1 MB ก่อนอัปโหลด Google Drive';
            setButtonLoading(btn, false);
        }
    }

    function setupProjectCoverUpload() {
        const coverFileInput = document.getElementById('projectCoverFile');
        if (!coverFileInput) return;

        coverFileInput.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;

            const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
            if (!allowedTypes.includes(file.type)) {
                showAlert('ไฟล์ไม่ถูกต้อง', 'กรุณาเลือกไฟล์ภาพ JPG, PNG หรือ WEBP เท่านั้น', 'warning');
                coverFileInput.value = '';
                return;
            }

            if (file.size > 5 * 1024 * 1024) {
                showAlert('ขนาดไฟล์เกินกำหนด', 'กรุณาเลือกไฟล์ภาพขนาดไม่เกิน 5 MB', 'warning');
                coverFileInput.value = '';
                return;
            }

            AppState.uploadedCoverFile = file;

            const uploadName = document.getElementById('projectCoverUploadName');
            if (uploadName) {
                uploadName.textContent = `ไฟล์ที่เลือก: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
            }

            // แสดงพรีวิวทันที
            const reader = new FileReader();
            reader.onload = (ev) => {
                const previewUrl = ev.target.result;
                const previewFrame = document.getElementById('projectCoverPreviewFrame');
                const previewImg = document.getElementById('projectCoverPreview');
                const previewBlur = document.getElementById('projectCoverPreviewBlur');
                if (previewImg) previewImg.src = previewUrl;
                if (previewBlur) previewBlur.style.backgroundImage = `url(${previewUrl})`;
                if (previewFrame) previewFrame.style.display = 'block';
            };
            reader.readAsDataURL(file);
        });
    }

    // ===== FILE UPLOAD =====
    function setupFileUpload() {
        const dropZone = document.getElementById('fileDropZone');
        const fileInput = document.getElementById('slipFile');

        if (!dropZone || !fileInput) return;

        // Click to upload
        dropZone.addEventListener('click', () => fileInput.click());

        // Drag events
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('dragover');
        });

        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('dragover');
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
            handleFiles(e.dataTransfer.files);
        });

        // File input change
        fileInput.addEventListener('change', (e) => {
            handleFiles(e.target.files);
        });
    }

    function handleFiles(files) {
        if (files.length === 0) return;

        const file = files[0];

        // Validate file type
        if (!file.type.startsWith('image/')) {
            showAlert('ไฟล์ไม่ถูกต้อง', 'กรุณาอัปโหลดไฟล์รูปภาพ (JPG, PNG)', 'warning');
            return;
        }

        // Validate file size (5MB max)
        if (file.size > 5 * 1024 * 1024) {
            showAlert('ไฟล์ใหญ่เกินไป', 'ขนาดไฟล์ต้องไม่เกิน 5MB', 'warning');
            return;
        }

        AppState.uploadedFile = file;
        showFilePreview(file);
    }

    function showFilePreview(file) {
        const previewContainer = document.getElementById('filePreview');
        const dropZone = document.getElementById('fileDropZone');

        if (!previewContainer) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            previewContainer.innerHTML = `
      <div class="file-preview">
        <img src="${e.target.result}" alt="Preview">
        <div class="file-info">
          <div class="file-name">${file.name}</div>
          <div class="file-size">${formatFileSize(file.size)}</div>
        </div>
        <button type="button" class="btn btn-sm btn-danger" onclick="removeFile()">ลบ</button>
      </div>
    `;
            previewContainer.classList.remove('d-none');
            dropZone.classList.add('d-none');
        };
        reader.readAsDataURL(file);
    }

    function removeFile() {
        AppState.uploadedFile = null;
        document.getElementById('slipFile').value = '';
        document.getElementById('filePreview').classList.add('d-none');
        document.getElementById('fileDropZone').classList.remove('d-none');
    }

    // ===== FORM HANDLERS =====
    function setupFormHandlers() {
        // Donation form
        const donationForm = document.getElementById('donationForm');
        if (donationForm) {
            donationForm.addEventListener('submit', handleDonationSubmit);
        }
    }

    function toggleSupportMode(mode) {
        const isGift = mode === 'GIFT' && isGiftDonationEnabled(AppState.settings);
        const slipSection = document.getElementById('slipUploadSection');
        const transferSection = document.getElementById('transferDetailsSection');
        const giftSection = document.getElementById('giftDetailsSection');
        const giftDescInput = document.getElementById('giftDescriptionInput');
        const submitBtn = document.getElementById('donationSubmitBtn');

        if (slipSection) slipSection.style.display = isGift ? 'none' : '';
        if (transferSection) {
            transferSection.style.display = isGift ? 'none' : '';
            transferSection.querySelectorAll('input, select').forEach(el => {
                if (el.name === 'Amount' || el.id === 'transferDay' || el.id === 'transferMonth' || el.id === 'transferYear' || el.id === 'transferTime') {
                    if (isGift) {
                        el.removeAttribute('required');
                    } else if (el.id !== '') {
                        el.setAttribute('required', 'required');
                    }
                }
            });
        }
        if (giftSection) giftSection.style.display = isGift ? '' : 'none';
        if (giftDescInput) {
            if (isGift) giftDescInput.setAttribute('required', 'required');
            else giftDescInput.removeAttribute('required');
        }
        if (submitBtn) {
            submitBtn.innerHTML = isGift ? '🎁 ยืนยันการแจ้งมอบของขวัญ' : '📤 ยืนยันการแจ้งโอน';
        }
    }
    window.toggleSupportMode = toggleSupportMode;

    async function handleDonationSubmit(e) {
        e.preventDefault();

        const form = e.target;
        const submitBtn = form.querySelector('button[type="submit"]');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        const isGift = String(data.SupportMode || 'TRANSFER').toUpperCase() === 'GIFT';

        // Validation based on status
        const isPostEvent = AppState.settings && AppState.settings.effectiveEventStatus === 'POST_EVENT';

        if (isGift) {
            data.GiftDescription = String(data.GiftDescription || '').trim();
            data.GiftQuantity = String(data.GiftQuantity || '').trim();
            if (!data.GiftDescription) {
                showAlert('กรุณาระบุรายละเอียดของขวัญ/สิ่งของ', '', 'warning');
                return;
            }
            data.PaymentMethod = 'GIFT';
            data.Amount = 0;
        } else {
            data.PaymentMethod = 'TRANSFER';
            if (!data.Amount || parseFloat(data.Amount) <= 0) {
                showAlert('กรุณากรอกจำนวนเงิน', '', 'warning');
                return;
            }
        }

        if (!data.Position || !data.Position.trim()) {
            showAlert('กรุณากรอกตำแหน่งของคุณ', '', 'warning');
            return;
        }

        if (!data.Organization || !data.Organization.trim()) {
            showAlert('กรุณากรอกหน่วยงานของคุณ', '', 'warning');
            return;
        }

        if (!isPostEvent) {
            const activityType = String(AppState.settings?.ActivityType || 'BOTH').toUpperCase();
            if (activityType === 'NONE') {
                data.AttendanceType = '-';
            } else if (activityType === 'ONSITE') {
                data.AttendanceType = 'Onsite';
            } else if (activityType === 'ONLINE') {
                data.AttendanceType = 'Online';
            } else if (!data.AttendanceType) {
                showAlert('กรุณาเลือกรูปแบบการเข้าร่วมกิจกรรม', '', 'warning');
                return;
            }
        } else {
            // Validate ContributionType
            if (!data.ContributionType) {
                showAlert('กรุณาเลือกลักษณะการสนับสนุน', '', 'warning');
                return;
            }
            if (data.ContributionType === 'ADDITIONAL' && data.PreviousDonationReference && data.PreviousDonationReference.length > 200) {
                showAlert('ข้อมูลอ้างอิงรายการเดิมยาวเกินไป', 'ความยาวต้องไม่เกิน 200 ตัวอักษร', 'warning');
                return;
            }
        }

        setButtonLoading(submitBtn, true, '⏳ กำลังบันทึก...');
        showLoading('กำลังบันทึกข้อมูล...');

        try {
            data.ProjectId = AppState.currentProjectId;
            if (isGift) {
                const giftFileInput = document.getElementById('giftFile');
                const giftFile = giftFileInput?.files?.[0];
                if (giftFile) {
                    const base64 = await fileToBase64(giftFile);
                    const uploadResult = await callApi('saveFileFromBase64', base64, giftFile.name, giftFile.type, AppState.currentProjectId);
                    if (!uploadResult || !uploadResult.success) {
                        showAlert('อัปโหลดรูปไม่สำเร็จ', uploadResult?.message || 'กรุณาลองใหม่อีกครั้ง', 'error');
                        return;
                    }
                    data.SlipFileId = uploadResult.fileId;
                    data.SlipUrl = uploadResult.fileUrl;
                }
            } else if (AppState.uploadedFile) {
                const base64 = await fileToBase64(AppState.uploadedFile);
                const uploadResult = await callApi('saveFileFromBase64', base64, AppState.uploadedFile.name, AppState.uploadedFile.type, AppState.currentProjectId);
                if (!uploadResult || !uploadResult.success) {
                    showAlert('อัปโหลดสลิปไม่สำเร็จ', uploadResult?.message || 'กรุณาลองใหม่อีกครั้ง', 'error');
                    return;
                }
                data.SlipFileId = uploadResult.fileId;
                data.SlipUrl = uploadResult.fileUrl;
            }

            // Save donation
            const response = await callApi('createDonation', data);

            if (response.success) {
                await Swal.fire({
                    icon: 'success',
                    title: isGift ? 'ขอบคุณสำหรับการมอบของขวัญ!' : 'ขอบคุณสำหรับการบริจาค!',
                    text: response.message,
                    confirmButtonText: 'ตกลง'
                });

                form.reset();
                removeFile();
                const giftFileInput = document.getElementById('giftFile');
                if (giftFileInput) giftFileInput.value = '';
                toggleSupportMode('TRANSFER');
                const otherBankGroup = document.getElementById('otherBankGroup');
                if (otherBankGroup) otherBankGroup.style.display = 'none';
                document.querySelectorAll('.bank-option').forEach(opt => opt.classList.remove('selected'));

                // Refresh public data
                await loadPublicData();
                navigateTo('public');
            } else {
                showAlert('ไม่สำเร็จ', response.message, 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            setButtonLoading(submitBtn, false);
            hideLoading();
        }
    }

    function fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // ===== MODAL FUNCTIONS =====
    function openModal(modalId) {
        document.getElementById('modalBackdrop').classList.add('active');
        document.getElementById(modalId).classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeModal(modalId) {
        document.getElementById(modalId).classList.remove('active');
        document.getElementById('modalBackdrop').classList.remove('active');
        document.body.style.overflow = '';
        AppState.editingId = null;
    }

    function closeAllModals() {
        document.querySelectorAll('.modal').forEach(modal => {
            modal.classList.remove('active');
        });
        document.getElementById('modalBackdrop').classList.remove('active');
        document.body.style.overflow = '';
        AppState.editingId = null;
    }

    function openAllDonorsModal() {
        // รีเซ็ตจำนวนที่แสดงเริ่มต้นให้กลับไปเป็น 20
        AppState.currentVisibleDonors = AppState.donorsLimit;
        
        // เรนเดอร์รายชื่อผู้บริจาคทั้งหมดตามจำนวนที่จำกัด
        renderAllDonorsList(AppState.currentVisibleDonors);
        
        // แสดง / ซ่อนปุ่มโหลดเพิ่มเติม
        const btnLoadMore = document.getElementById('btnLoadMoreDonors');
        if (btnLoadMore) {
            const totalDonors = AppState.recentDonors ? AppState.recentDonors.length : 0;
            if (totalDonors > AppState.currentVisibleDonors) {
                btnLoadMore.style.display = 'block';
            } else {
                btnLoadMore.style.display = 'none';
            }
        }

        openModal('allDonorsModal');
    }

    function renderAllDonorsList(visibleCount) {
        const container = document.getElementById('allDonorsList');
        if (!container) return;

        const donors = AppState.recentDonors || [];
        if (donors.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>ยังไม่มีผู้บริจาค</p></div>';
            return;
        }

        const colors = ['#F5A623', '#4CAF50', '#2196F3', '#9C27B0', '#FF5722'];
        // ดึงมาแสดงตามจำนวนที่กำหนด
        const displayDonors = donors.slice(0, visibleCount);

        container.innerHTML = displayDonors.map((donor, index) => `
            <div class="donor-item">
                <div class="donor-avatar" style="background-color: ${colors[index % colors.length]}20; color: ${colors[index % colors.length]}">
                    ${escapeHtml((donor.name || 'ไ').charAt(0).toUpperCase())}
                </div>
                <div class="donor-info">
                    <div class="donor-name" title="${escapeHtml(donor.name || 'ไม่ประสงค์ออกนาม')}">${escapeHtml(donor.name || 'ไม่ประสงค์ออกนาม')}</div>
                    <div class="donor-time">${escapeHtml(donor.date || '')}</div>
                </div>
                <div class="donor-amount">${formatDonorAmountOrGift(donor)}</div>
            </div>
        `).join('');
    }

    // ===== ADMIN ONSITE DONATION MODAL =====
    function openAdminOnsiteModal() {
        const form = document.getElementById('adminOnsiteForm');
        if (!form) return;
        form.reset();

        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const hh = String(now.getHours()).padStart(2, '0');
        const mi = String(now.getMinutes()).padStart(2, '0');

        const dateInput = form.querySelector('[name="TransferDate"]');
        const timeInput = form.querySelector('[name="TransferTime"]');
        if (dateInput) dateInput.value = `${yyyy}-${mm}-${dd}`;
        if (timeInput) timeInput.value = `${hh}:${mi}`;

        const attendanceGroup = document.getElementById('onsiteAttendanceGroup');
        if (attendanceGroup) {
            const isPostEvent = AppState.settings?.effectiveEventStatus === 'POST_EVENT';
            const activityType = String(AppState.settings?.ActivityType || 'BOTH').toUpperCase();
            attendanceGroup.style.display = (!isPostEvent && activityType === 'BOTH') ? '' : 'none';
        }

        const giftOption = document.getElementById('onsiteGiftMethodOption');
        const giftEnabled = isGiftDonationEnabled(AppState.settings);
        if (giftOption) giftOption.style.display = giftEnabled ? '' : 'none';
        if (!giftEnabled) {
            const giftRadio = form.querySelector('input[name="PaymentMethod"][value="GIFT"]');
            if (giftRadio && giftRadio.checked) {
                const cashRadio = form.querySelector('input[name="PaymentMethod"][value="CASH"]');
                if (cashRadio) cashRadio.checked = true;
            }
        }

        toggleOnsiteSlipUpload();
        openModal('adminOnsiteModal');
    }

    function toggleOnsiteSlipUpload() {
        const form = document.getElementById('adminOnsiteForm');
        if (!form) return;
        const selected = form.querySelector('input[name="PaymentMethod"]:checked');
        const method = selected ? selected.value : 'CASH';

        const amountGroup = document.getElementById('onsiteAmountGroup');
        const amountInput = document.getElementById('onsiteAmountInput');
        const giftGroup = document.getElementById('onsiteGiftGroup');
        const giftDescInput = document.getElementById('onsiteGiftDescriptionInput');
        const slipGroup = document.getElementById('onsiteSlipGroup');
        const slipLabel = document.getElementById('onsiteSlipLabel');

        if (method === 'GIFT') {
            if (amountGroup) amountGroup.style.display = 'none';
            if (amountInput) amountInput.removeAttribute('required');
            if (giftGroup) giftGroup.style.display = '';
            if (giftDescInput) giftDescInput.setAttribute('required', 'required');
            if (slipGroup) slipGroup.style.display = '';
            if (slipLabel) slipLabel.textContent = 'แนบรูปของขวัญ (ถ้ามี)';
        } else if (method === 'TRANSFER' || method === 'QR') {
            if (amountGroup) amountGroup.style.display = '';
            if (amountInput) amountInput.setAttribute('required', 'required');
            if (giftGroup) giftGroup.style.display = 'none';
            if (giftDescInput) giftDescInput.removeAttribute('required');
            if (slipGroup) slipGroup.style.display = '';
            if (slipLabel) slipLabel.textContent = 'แนบหลักฐานการรับเงิน (ถ้ามี)';
        } else {
            if (amountGroup) amountGroup.style.display = '';
            if (amountInput) amountInput.setAttribute('required', 'required');
            if (giftGroup) giftGroup.style.display = 'none';
            if (giftDescInput) giftDescInput.removeAttribute('required');
            if (slipGroup) slipGroup.style.display = 'none';
        }
    }

    let isSubmittingOnsite = false;

    async function submitAdminOnsiteDonation(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (isSubmittingOnsite) return;

        const form = document.getElementById('adminOnsiteForm');
        if (!form) return;

        const submitBtn = form.querySelector('button[type="submit"]');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        const method = String(data.PaymentMethod || 'CASH').toUpperCase();
        const isGift = method === 'GIFT';

        data.DonorName = String(data.DonorName || '').trim();
        if (!data.DonorName) {
            showAlert('กรุณาระบุชื่อผู้บริจาค', '', 'warning');
            return;
        }
        if (isGift) {
            data.GiftDescription = String(data.GiftDescription || '').trim();
            data.GiftQuantity = String(data.GiftQuantity || '').trim();
            if (!data.GiftDescription) {
                showAlert('กรุณาระบุรายละเอียดของขวัญ/สิ่งของ', '', 'warning');
                return;
            }
            data.Amount = 0;
        } else if (!data.Amount || parseFloat(data.Amount) <= 0) {
            showAlert('กรุณาระบุจำนวนเงินบริจาค', '', 'warning');
            return;
        }

        if (data.TransferDate && data.TransferTime) {
            data.TransferDate = `${data.TransferDate}T${data.TransferTime}:00`;
        }

        isSubmittingOnsite = true;
        setButtonLoading(submitBtn, true, '⏳ กำลังบันทึก...');
        showLoading('กำลังบันทึกข้อมูล...');

        try {
            data.ProjectId = AppState.currentProjectId;
            const fileInput = document.getElementById('onsiteSlipFile');
            const file = fileInput?.files?.[0];
            if (file && method !== 'CASH') {
                const base64 = await fileToBase64(file);
                const uploadResult = await callApi('saveFileFromBase64', base64, file.name, file.type, AppState.currentProjectId);
                if (!uploadResult || !uploadResult.success) {
                    showAlert('อัปโหลดหลักฐานไม่สำเร็จ', uploadResult?.message || 'กรุณาลองใหม่อีกครั้ง', 'error');
                    return;
                }
                data.SlipFileId = uploadResult.fileId;
                data.SlipUrl = uploadResult.fileUrl;
            }

            const response = await callApi('createOnsiteDonation', data);
            if (response && response.success) {
                showToast(response.message || 'บันทึกบริจาคหน้างานเรียบร้อย', 'success');
                closeModal('adminOnsiteModal');
                await Promise.all([loadDashboardData(), loadDonations(), loadPublicData()]);
            } else {
                showAlert('ไม่สำเร็จ', response?.message || 'ไม่สามารถบันทึกได้', 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            setButtonLoading(submitBtn, false);
            hideLoading();
            isSubmittingOnsite = false;
        }
    }

    // Expose to window scope just in case
    window.openAllDonorsModal = openAllDonorsModal;
    window.renderAllDonorsList = renderAllDonorsList;
    window.openAdminOnsiteModal = openAdminOnsiteModal;
    window.toggleOnsiteSlipUpload = toggleOnsiteSlipUpload;
    window.submitAdminOnsiteDonation = submitAdminOnsiteDonation;

    // ===== UTILITY FUNCTIONS =====
    function formatNumber(num) {
        if (num === null || num === undefined) return '0';
        return Number(num).toLocaleString('th-TH');
    }

    function formatCurrency(num) {
        if (num === null || num === undefined) return '฿0';
        return '฿' + Number(num).toLocaleString('th-TH');
    }

    function formatAccountNumber(num) {
        if (!num) return '';
        const str = num.toString();
        // Format based on length
        if (str.length === 10) {
            // Thai bank account: xxx-x-xxxxx-x
            return str.replace(/(\d{3})(\d{1})(\d{5})(\d{1})/, '$1-$2-$3-$4');
        } else if (str.length === 13) {
            // Thai ID: x-xxxx-xxxxx-xx-x
            return str.replace(/(\d{1})(\d{4})(\d{5})(\d{2})(\d{1})/, '$1-$2-$3-$4-$5');
        }
        return str;
    }

    function formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    function formatThaiDate(dateStr) {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        return date.toLocaleDateString('th-TH', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    // ===== THAI DATE (พ.ศ.) FUNCTIONS =====
    function setCurrentDateTime() {
        const now = new Date();
        const thaiYear = now.getFullYear() + 543; // Convert to Buddhist Era

        document.getElementById('transferDay').value = now.getDate();
        document.getElementById('transferMonth').value = String(now.getMonth() + 1).padStart(2, '0');
        document.getElementById('transferYear').value = thaiYear;
        document.getElementById('transferTime').value =
            String(now.getHours()).padStart(2, '0') + ':' +
            String(now.getMinutes()).padStart(2, '0');

        // Update hidden field
        updateTransferDateHidden();
    }

    function updateTransferDateHidden() {
        const day = document.getElementById('transferDay')?.value;
        const month = document.getElementById('transferMonth')?.value;
        const yearBE = document.getElementById('transferYear')?.value;
        const time = document.getElementById('transferTime')?.value;

        if (day && month && yearBE && time) {
            const yearCE = parseInt(yearBE) - 543; // Convert พ.ศ. to ค.ศ.
            const dateStr = `${yearCE}-${month}-${String(day).padStart(2, '0')}T${time}`;
            document.getElementById('transferDateHidden').value = dateStr;
        }
    }

    // Add event listeners for date fields
    document.addEventListener('DOMContentLoaded', () => {
        ['transferDay', 'transferMonth', 'transferYear', 'transferTime'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('change', updateTransferDateHidden);
            }
        });
    });

    function getStatusText(status) {
        const statusMap = {
            'pending': '⏳ รอตรวจสอบ',
            'approved': '✓ อนุมัติ',
            'rejected': '✗ ปฏิเสธ'
        };
        return statusMap[status] || status;
    }

    function getAccountTypeText(type) {
        const typeMap = {
            'savings': 'ออมทรัพย์',
            'current': 'กระแสรายวัน',
            'promptpay': 'พร้อมเพย์'
        };
        return typeMap[type] || type;
    }

    function capitalize(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    function adjustColor(color, percent) {
        const num = parseInt(color.replace('#', ''), 16);
        const amt = Math.round(2.55 * percent);
        const R = (num >> 16) + amt;
        const G = (num >> 8 & 0x00FF) + amt;
        const B = (num & 0x0000FF) + amt;
        return '#' + (0x1000000 +
            (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
            (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
            (B < 255 ? B < 1 ? 0 : B : 255)
        ).toString(16).slice(1);
    }

    function copyToClipboard(text) {
        navigator.clipboard.writeText(text.replace(/-/g, '')).then(() => {
            showToast('คัดลอกเลขบัญชีแล้ว', 'success');
        }).catch(() => {
            showToast('ไม่สามารถคัดลอกได้', 'error');
        });
    }

    // ===== DONATION FILTER =====
    let currentDonationStatus = 'all';

    function filterDonations(status) {
        currentDonationStatus = status;
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        if (event && event.target) {
            event.target.classList.add('active');
        }

        applyFilters();
    }

    function searchDonations() {
        applyFilters();
    }

    function applyFilters() {
        const searchInput = document.getElementById('donationSearch');
        const phaseSelect = document.getElementById('filterDonationPhase');
        const contribSelect = document.getElementById('filterContributionType');

        const filter = {};
        if (currentDonationStatus !== 'all') {
            filter.status = currentDonationStatus;
        }
        if (searchInput && searchInput.value.trim()) {
            filter.search = searchInput.value.trim();
        }
        if (phaseSelect && phaseSelect.value) {
            filter.donationPhase = phaseSelect.value;
        }
        if (contribSelect && contribSelect.value) {
            filter.contributionType = contribSelect.value;
        }

        loadDonations(filter);
    }

    window.filterDonations = filterDonations;
    window.searchDonations = searchDonations;
    window.applyFilters = applyFilters;
    window.navigateToPublicHome = navigateToPublicHome;

    // ===== EXPORT FUNCTION =====
    async function exportDonations() {
        const btn = document.querySelector('button[onclick="exportDonations()"]') || (event && event.target);
        const { value: formValues } = await Swal.fire({
            title: '📥 ส่งออกรายงาน PDF (A4 Landscape)',
            html: `
                <div style="text-align: left; font-family: 'Kanit', sans-serif;">
                    <div class="mb-3">
                        <label for="swal-start-date" class="form-label" style="font-weight: 500; display: block; margin-bottom: 6px;">วันเริ่มต้น:</label>
                        <input type="text" id="swal-start-date" placeholder="วว/ดด/พ.ศ. (เช่น 14/7/2569)" class="form-control" style="width: 100%; padding: 8px; border-radius: 8px; border: 1px solid #ccc; box-sizing: border-box;">
                    </div>
                    <div class="mb-3" style="margin-top: 12px;">
                        <label for="swal-end-date" class="form-label" style="font-weight: 500; display: block; margin-bottom: 6px;">วันสิ้นสุด:</label>
                        <input type="text" id="swal-end-date" placeholder="วว/ดด/พ.ศ. (เช่น 14/7/2569)" class="form-control" style="width: 100%; padding: 8px; border-radius: 8px; border: 1px solid #ccc; box-sizing: border-box;">
                    </div>
                    <div style="margin-top: 12px; display: flex; align-items: center;">
                        <input type="checkbox" id="swal-all-time" style="width: 18px; height: 18px; margin-right: 8px; cursor: pointer;">
                        <label for="swal-all-time" style="user-select: none; cursor: pointer; font-size: 0.95rem;">
                            แสดงข้อมูลทั้งหมด (ไม่กรองช่วงเวลา)
                        </label>
                    </div>
                    <div class="mb-3" style="margin-top: 16px;">
                        <label for="swal-note" class="form-label" style="font-weight: 500; display: block; margin-bottom: 6px;">หมายเหตุแนบท้ายรายงาน (ไม่บังคับ):</label>
                        <input type="text" id="swal-note" class="form-control" placeholder="เช่น รายงานประจำปีการศึกษา..." style="width: 100%; padding: 8px; border-radius: 8px; border: 1px solid #ccc; box-sizing: border-box;">
                    </div>
                </div>
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonColor: '#F5A623',
            cancelButtonColor: '#666',
            confirmButtonText: 'สร้างรายงาน',
            cancelButtonText: 'ยกเลิก',
            didOpen: () => {
                const allTimeCheck = document.getElementById('swal-all-time');
                const startInput = document.getElementById('swal-start-date');
                const endInput = document.getElementById('swal-end-date');
                
                // ตั้งค่าเริ่มต้นวันสิ้นสุดเป็นวันนี้
                const today = new Date();
                
                // ตั้งค่าเริ่มต้นวันเริ่มต้นเป็น 30 วันที่แล้ว
                const lastMonth = new Date();
                lastMonth.setDate(lastMonth.getDate() - 30);
                
                const pickerOptions = {
                    dateFormat: "d/m/Y",
                    locale: "th",
                    formatDate: (date) => {
                        const day = date.getDate();
                        const month = date.getMonth() + 1;
                        const year = date.getFullYear() + 543;
                        return `${day}/${month}/${year}`;
                    },
                    parseDate: (datestr) => {
                        const parts = datestr.split('/');
                        if (parts.length === 3) {
                            const day = parseInt(parts[0]);
                            const month = parseInt(parts[1]) - 1;
                            const year = parseInt(parts[2]) - 543;
                            return new Date(year, month, day);
                        }
                        return new Date(datestr);
                    }
                };

                const startPicker = flatpickr(startInput, {
                    ...pickerOptions,
                    defaultDate: lastMonth
                });

                const endPicker = flatpickr(endInput, {
                    ...pickerOptions,
                    defaultDate: today
                });
                
                window.activeStartPicker = startPicker;
                window.activeEndPicker = endPicker;
                
                allTimeCheck.addEventListener('change', () => {
                    const checked = allTimeCheck.checked;
                    startInput.disabled = checked;
                    endInput.disabled = checked;
                    
                    if (checked) {
                        startInput.style.pointerEvents = 'none';
                        endInput.style.pointerEvents = 'none';
                        startInput.style.backgroundColor = '#f0f0f0';
                        endInput.style.backgroundColor = '#f0f0f0';
                        startPicker.clear();
                        endPicker.clear();
                    } else {
                        startInput.style.pointerEvents = 'auto';
                        endInput.style.pointerEvents = 'auto';
                        startInput.style.backgroundColor = '#ffffff';
                        endInput.style.backgroundColor = '#ffffff';
                        startPicker.setDate(lastMonth);
                        endPicker.setDate(today);
                    }
                });
            },
            preConfirm: () => {
                const allTime = document.getElementById('swal-all-time').checked;
                const startPicker = window.activeStartPicker;
                const endPicker = window.activeEndPicker;
                
                let startDate = null;
                let endDate = null;
                
                if (!allTime) {
                    if (startPicker && startPicker.selectedDates[0]) {
                        const d = startPicker.selectedDates[0];
                        startDate = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                    }
                    if (endPicker && endPicker.selectedDates[0]) {
                        const d = endPicker.selectedDates[0];
                        endDate = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                    }
                }
                
                const note = document.getElementById('swal-note').value;
                
                if (!allTime && (!startDate || !endDate)) {
                    Swal.showValidationMessage('กรุณาระบุวันเริ่มต้นและสิ้นสุด หรือติ๊กแสดงข้อมูลทั้งหมด');
                    return false;
                }
                
                delete window.activeStartPicker;
                delete window.activeEndPicker;
                
                return {
                    startDate: startDate,
                    endDate: endDate,
                    note: note
                };
            },
            willClose: () => {
                delete window.activeStartPicker;
                delete window.activeEndPicker;
            }
        });

        if (!formValues) return; // User cancelled

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ กำลังสร้างรายงาน...';
        }
        showLoading('กำลังส่งออกรายงาน PDF...');

        try {
            // ดึงรูปภาพ Trend Chart จาก Chart.js
            let chartImageBase64 = null;
            if (AppState.chart) {
                try {
                    chartImageBase64 = AppState.chart.toBase64Image();
                } catch (e) {
                    console.error('Failed to export chart image base64:', e);
                }
            }

            const response = await callApi('generateDonationReport', {
                projectId: AppState.currentProjectId,
                startDate: formValues.startDate,
                endDate: formValues.endDate,
                note: formValues.note,
                chartImageBase64: chartImageBase64
            });

            if (response && response.success) {
                await Swal.fire({
                    title: '🎉 สร้างรายงานสำเร็จ',
                    html: `
                        <div style="font-family: 'Kanit', sans-serif; text-align: center;">
                            <p style="margin-bottom: 15px;">ไฟล์รายงานของคุณถูกจัดทำเป็น PDF เรียบร้อยแล้ว</p>
                            <p style="font-size: 0.9rem; color: #666; word-break: break-all; margin-bottom: 20px;">
                                <b>ชื่อไฟล์:</b> ${response.fileName}
                            </p>
                            <a href="${response.pdfUrl}" target="_blank" class="btn btn-primary" style="display: inline-block; padding: 10px 24px; font-weight: bold; background-color: #F5A623; border-color: #F5A623; color: white; text-decoration: none; border-radius: 8px; box-shadow: 0 4px 12px rgba(245, 166, 35, 0.3);">
                                📥 เปิดดูรายงาน PDF
                            </a>
                        </div>
                    `,
                    icon: 'success',
                    showConfirmButton: true,
                    confirmButtonText: 'เสร็จสิ้น',
                    confirmButtonColor: '#666'
                });
            } else {
                throw new Error(response ? response.message : 'ไม่ได้รับข้อมูลตอบกลับที่ถูกต้องจากเซิร์ฟเวอร์');
            }
        } catch (error) {
            console.error('Export report error:', error);
            showAlert('เกิดข้อผิดพลาด', error.message || 'ไม่สามารถสร้างรายงาน PDF ได้สำเร็จ กรุณาลองใหม่อีกครั้ง', 'error');
        } finally {
            hideLoading();
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '📥 ส่งออกรายงาน';
            }
        }
    }

    // ===== SIDEBAR TOGGLE (MOBILE) =====
    function toggleSidebar() {
        const sidebar = document.querySelector('.admin-sidebar');
        const overlay = document.querySelector('.sidebar-overlay');
        const isActive = sidebar.classList.toggle('active');
        overlay.classList.toggle('active');
        document.querySelectorAll('.nav-toggle').forEach(btn => {
            btn.setAttribute('aria-expanded', isActive ? 'true' : 'false');
        });
    }

    function closeSidebar() {
        const sidebar = document.querySelector('.admin-sidebar');
        const overlay = document.querySelector('.sidebar-overlay');
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
        document.querySelectorAll('.nav-toggle').forEach(btn => {
            btn.setAttribute('aria-expanded', 'false');
        });
    }

    // ===== QR CODE FIELD TOGGLE =====
    function toggleQRCodeFields() {
        const qrType = document.getElementById('qrCodeTypeSelect')?.value || 'none';
        const autoFields = document.getElementById('qrAutoFields');
        const customFields = document.getElementById('qrCustomFields');

        if (autoFields) {
            autoFields.style.display = qrType === 'auto' ? 'block' : 'none';
        }
        if (customFields) {
            customFields.style.display = qrType === 'custom' ? 'block' : 'none';
        }
    }

    // ===== DONORS PAGE FUNCTIONS (Task 2) =====
    const donorFilter = {
        type: 'all',
        search: ''
    };

    async function loadDonors() {
        try {
            showLoading('กำลังโหลดรายชื่อผู้บริจาค...');
            const donors = await callApi('getDonorsSummary', { ...donorFilter, projectId: AppState.currentProjectId });
            AppState.donors = donors;
            renderDonorsList(donors);
        } catch (error) {
            console.error('loadDonors error:', error);
            showToast('เกิดข้อผิดพลาดในการโหลดข้อมูลผู้บริจาค', 'error');
        } finally {
            hideLoading();
        }
    }

    function renderDonorsList(donors) {
        const tbody = document.getElementById('donorsTableBody');
        if (!tbody) return;

        if (!donors || donors.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center p-lg">
                        <div class="empty-state">
                            <div class="empty-icon">👥</div>
                            <div class="empty-title">ไม่พบรายชื่อผู้บริจาค</div>
                            <div class="empty-text">ไม่มีข้อมูลผู้บริจาคที่ตรงตามเงื่อนไข</div>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = donors.map(donor => `
            <tr>
                <td data-label="ชื่อผู้บริจาค"><strong>${donor.name}</strong></td>
                <td data-label="เบอร์โทร">${donor.phone || '-'}</td>
                <td data-label="จำนวนครั้ง">${donor.count} ครั้ง</td>
                <td data-label="ยอดรวม"><strong style="color: var(--success-color);">฿${formatNumber(donor.totalAmount)}</strong></td>
                <td data-label="บริจาคล่าสุด">${donor.lastDonationDateFormatted || ''}</td>
                <td data-label="สถานะ"><span class="status-badge approved">Active</span></td>
                <td data-label="จัดการ">
                    <button class="btn btn-sm btn-secondary" onclick="showDonorDetail('${donor.phone}', '${donor.name}')" style="min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 4px;">
                        👁️ ดูประวัติ
                    </button>
                </td>
            </tr>
        `).join('');
    }

    function searchDonors() {
        const searchInput = document.getElementById('donorSearch');
        if (searchInput) {
            donorFilter.search = searchInput.value;
            loadDonors();
        }
    }

    function filterDonors(type) {
        document.querySelectorAll('.donor-tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        if (event && event.target) {
            event.target.classList.add('active');
        }
        donorFilter.type = type;
        loadDonors();
    }

    function showDonorDetail(phone, name) {
        if (!AppState.donors) return;
        const donor = AppState.donors.find(d => (d.phone || '') === (phone || '') && d.name === name);
        if (!donor) return;

        document.getElementById('detailDonorName').textContent = donor.name;
        document.getElementById('detailDonorPhone').textContent = donor.phone || '-';
        document.getElementById('detailDonorCount').textContent = donor.count + ' ครั้ง';
        document.getElementById('detailDonorTotal').textContent = '฿' + formatNumber(donor.totalAmount);

        const tbody = document.getElementById('donorDonationsTableBody');
        if (tbody) {
            tbody.innerHTML = donor.donations.map(d => `
                <tr>
                    <td data-label="วันที่/เวลา">${d.timestampFormatted || ''}</td>
                    <td data-label="จำนวนเงิน"><strong>฿${formatNumber(d.amount)}</strong></td>
                    <td data-label="ธนาคาร"><span style="color: ${d.bankColor}">${d.bankDisplayName}</span></td>
                    <td data-label="หลักฐาน">
                        ${d.slipUrl ? `<a href="${d.slipUrl}" target="_blank" class="btn btn-sm btn-secondary" style="min-height: 44px; padding: 4px 10px; display: inline-flex; align-items: center;">🖼️ สลิป</a>` : '-'}
                    </td>
                    <td data-label="สถานะ">
                        <span class="status-badge ${d.status}">
                            ${getStatusText(d.status)}
                        </span>
                    </td>
                </tr>
            `).join('');
        }

        openModal('donorDetailModal');
    }

    // ===== USER MANAGEMENT FUNCTIONS (Task 7) =====
    let usersDataList = [];
    let isUsersLoading = false;

    async function loadUsers() {
        if (isUsersLoading) return;
        isUsersLoading = true;
        try {
            showLoading('กำลังโหลดข้อมูลผู้ใช้งาน...');
            const response = await callApi('getUsers');
            if (response.success) {
                usersDataList = response.users || [];
                renderUsersList(usersDataList);
            } else {
                showAlert('ไม่สำเร็จ', response.message, 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            hideLoading();
            isUsersLoading = false;
        }
    }

    function formatThaiDate(dateStr) {
        if (!dateStr || String(dateStr).trim() === '' || String(dateStr) === '-') {
            return '—';
        }
        
        try {
            let date;
            if (dateStr instanceof Date) {
                date = dateStr;
            } else {
                const normalizedDateStr = String(dateStr).replace(' ', 'T');
                date = new Date(normalizedDateStr);
            }
            
            if (isNaN(date.getTime())) {
                return '—';
            }
            
            const thaiMonths = [
                'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
                'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
            ];
            
            const day = date.getDate();
            const month = thaiMonths[date.getMonth()];
            const year = date.getFullYear() + 543;
            
            const hours = String(date.getHours()).padStart(2, '0');
            const minutes = String(date.getMinutes()).padStart(2, '0');
            
            return `${day} ${month} ${year}<br><span style="font-size: 0.85rem; color: var(--text-muted); font-weight: normal;">${hours}:${minutes} น.</span>`;
        } catch (e) {
            console.error('Error formatting date:', e);
            return '—';
        }
    }

    function renderUsersList(users) {
        const tbody = document.getElementById('usersListTable');
        if (!tbody) return;
        
        if (!users || users.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center;" class="p-lg">
                        <div class="empty-state">
                            <div class="empty-icon">👥</div>
                            <div class="empty-title">ไม่พบรายชื่อผู้ใช้งาน</div>
                            <div class="empty-text">ยังไม่มีบัญชีผู้ใช้ในระบบ</div>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }
        
        const currentUsername = String(AppState.session?.username || '').toLowerCase();
        
        tbody.innerHTML = users.map(user => {
            const isActive = user.IsActive === true || String(user.IsActive).toUpperCase() === 'TRUE';
            const isSelf = String(user.Username).toLowerCase() === currentUsername;
            
            let statusClass = 'suspended';
            let statusText = 'Suspended';
            
            if (isActive) {
                statusClass = 'active';
                statusText = 'Active';
            } else {
                const noteLower = String(user.Note || '').toLowerCase();
                if (noteLower.includes('inactive')) {
                    statusClass = 'inactive';
                    statusText = 'Inactive';
                } else {
                    statusClass = 'suspended';
                    statusText = 'Suspended';
                }
            }
            
            return `
                <tr>
                    <td data-label="UserID">${user.UserID}</td>
                    <td data-label="ชื่อผู้ใช้ (Username)" title="${user.Username}"><strong>${user.Username}</strong></td>
                    <td data-label="ชื่อที่แสดง" title="${user.DisplayName}">${user.DisplayName}</td>
                    <td data-label="บทบาท">
                        <span class="role-badge ${String(user.Role).toLowerCase()}">
                            ${user.Role}
                        </span>
                    </td>
                    <td data-label="สถานะ">
                        <span class="status-badge-user ${statusClass}">
                            ${statusText}
                        </span>
                    </td>
                    <td data-label="ใช้งานล่าสุด">${formatThaiDate(user.LastLogin)}</td>
                    <td>
                        <div class="user-action-group">
                            <button type="button" class="btn btn-secondary" onclick="openUserModal('${user.UserID}')">แก้ไข</button>
                            ${!isSelf ? `<button type="button" class="btn btn-danger" onclick="deleteUser('${user.UserID}')">ลบ</button>` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function openUserModal(userId = '') {
        const modal = document.getElementById('userModal');
        const titleEl = document.getElementById('userModalTitle');
        const form = document.getElementById('userForm');
        
        if (!modal || !form) return;
        
        form.reset();
        document.getElementById('userFormId').value = '';
        
        const usernameInput = document.getElementById('userFormUsername');
        if (usernameInput) usernameInput.disabled = false;
        
        const passwordInput = document.getElementById('userFormPassword');
        if (passwordInput) {
            passwordInput.value = '';
            passwordInput.required = !userId;
            passwordInput.placeholder = userId ? 'เว้นว่างหากไม่ต้องการเปลี่ยนรหัสผ่าน' : 'กรอกรหัสผ่าน';
        }
        if (userId) {
            titleEl.textContent = 'แก้ไขผู้ใช้งาน';
            const user = usersDataList.find(u => u.UserID === userId);
            if (user) {
                document.getElementById('userFormId').value = user.UserID;
                if (usernameInput) {
                    usernameInput.value = user.Username;
                    usernameInput.disabled = true;
                }
                document.getElementById('userFormDisplayName').value = user.DisplayName;
                document.getElementById('userFormRole').value = user.Role;
                
                const isActive = user.IsActive === true || String(user.IsActive).toUpperCase() === 'TRUE';
                document.getElementById('userFormIsActive').value = isActive ? 'true' : 'false';
                document.getElementById('userFormNote').value = user.Note || '';
            }
        } else {
            titleEl.textContent = 'เพิ่มผู้ใช้งาน';
        }
        
        openModal('userModal');
    }

    let isSavingUser = false;

    async function saveUser() {
        if (isSavingUser) return;
        
        const form = document.getElementById('userForm');
        if (!form) return;
        
        const userId = document.getElementById('userFormId').value;
        const username = document.getElementById('userFormUsername').value.trim();
        const displayName = document.getElementById('userFormDisplayName').value.trim();
        const password = document.getElementById('userFormPassword').value.trim();
        
        if (!username || !displayName || (!userId && !password)) {
            showToast('กรุณากรอกข้อมูลสำคัญให้ครบถ้วน', 'warning');
            return;
        }

        if (username.includes('_')) {
            showToast('Username ห้ามมีขีดล่าง (_)', 'warning');
            return;
        }
        
        const role = document.getElementById('userFormRole').value;
        const isActive = document.getElementById('userFormIsActive').value === 'true';
        const note = document.getElementById('userFormNote').value.trim();
        
        const userData = {
            UserID: userId,
            Username: username,
            DisplayName: displayName,
            Password: password,
            Role: role,
            IsActive: isActive,
            Note: note
        };
        
        const btn = document.querySelector('[onclick="saveUser()"]');
        setButtonLoading(btn, true, '⏳ กำลังบันทึก...');
        showLoading('กำลังบันทึกข้อมูล...');
        isSavingUser = true;
        
        try {
            const response = await callApi('saveUser', userData);
            if (response.success) {
                showToast(response.message, 'success');
                closeModal('userModal');
                await loadUsers();
            } else {
                showAlert('ไม่สำเร็จ', response.message, 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            setButtonLoading(btn, false);
            hideLoading();
            isSavingUser = false;
        }
    }

    let isDeletingUser = false;

    async function deleteUser(userId) {
        if (isDeletingUser) return;
        const result = await showConfirm('ลบผู้ใช้งาน', 'คุณต้องการลบบัญชีผู้ใช้งานนี้ใช่หรือไม่?', 'ลบ', 'ยกเลิก');
        
        if (result.isConfirmed) {
            showLoading('กำลังลบผู้ใช้งาน...');
            isDeletingUser = true;
            try {
                const response = await callApi('deleteUser', userId);
                if (response.success) {
                    showToast(response.message, 'success');
                    await loadUsers();
                } else {
                    showAlert('ไม่สำเร็จ', response.message, 'error');
                }
            } catch (error) {
                showAlert('ข้อผิดพลาด', error.message, 'error');
            } finally {
                hideLoading();
                isDeletingUser = false;
            }
        }
    }

    // ===== MULTI-PROJECT: ADMIN SWITCHER & PROJECTS MANAGEMENT =====
    function updateAdminActiveProjectUI() {
        const switcher = document.getElementById('adminProjectSwitcher');
        const labelEl = document.getElementById('adminActiveProjectLabel');
        const projects = AppState.projects || [];

        if (switcher) {
            if (projects.length === 0) {
                switcher.innerHTML = '<option value="PRJ-001">PRJ-001 — โครงการหลัก</option>';
            } else {
                switcher.innerHTML = projects.map(p => {
                    const pid = p.ProjectId || '';
                    const name = p.ProjectName || pid;
                    const status = String(p.effectiveEventStatus || p.EventStatus || 'OPEN').toUpperCase();
                    return `<option value="${escapeHtml(pid)}">${escapeHtml(pid)} — ${escapeHtml(name)} (${escapeHtml(status)})</option>`;
                }).join('');
            }
            if (AppState.currentProjectId) {
                switcher.value = AppState.currentProjectId;
            }
        }

        const active = projects.find(p => p.ProjectId === AppState.currentProjectId);
        if (labelEl) {
            labelEl.textContent = active ? `${active.ProjectId}: ${active.ProjectName || ''}` : (AppState.currentProjectId || 'ยังไม่ได้เลือกโครงการ');
        }
        if (active) {
            AppState.settings = { ...(AppState.settings || {}), ...active };
            updateAdminOnsiteButton();
        }
    }

    async function loadAdminProjects() {
        if (!AppState.isAdmin) return [];
        try {
            const response = await callApi('getProjects');
            const list = Array.isArray(response) ? response : (response?.projects || []);
            AppState.projects = list;

            const urlPid = getProjectIdFromUrl();
            const hasCurrent = AppState.currentProjectId && list.some(p => p.ProjectId === AppState.currentProjectId);
            const hasUrlPid = urlPid && list.some(p => p.ProjectId === urlPid);

            if (!hasCurrent) {
                if (hasUrlPid) {
                    AppState.currentProjectId = urlPid;
                } else if (list.length > 0) {
                    AppState.currentProjectId = list[0].ProjectId;
                } else {
                    AppState.currentProjectId = 'PRJ-001';
                }
            }

            updateAdminActiveProjectUI();
            return list;
        } catch (error) {
            console.error('loadAdminProjects error:', error);
            if (!AppState.currentProjectId) {
                AppState.currentProjectId = 'PRJ-001';
            }
            updateAdminActiveProjectUI();
            return [];
        }
    }

    async function switchAdminProject(projectId) {
        if (!projectId) return;
        AppState.currentProjectId = String(projectId).trim();
        updateAdminActiveProjectUI();

        const currentPage = AppState.currentAdminPage || 'dashboard';
        if (currentPage === 'dashboard') {
            await loadDashboardData();
        } else if (currentPage === 'donations') {
            await loadDonations();
        } else if (currentPage === 'donors') {
            await loadDonors();
        } else if (currentPage === 'settings') {
            await loadSettings();
        } else if (currentPage === 'projects') {
            renderAdminProjectsList(AppState.projects);
        }
    }

    async function loadAdminProjectsPage() {
        showLoading('กำลังโหลดรายการโครงการ...');
        try {
            const list = await loadAdminProjects();
            renderAdminProjectsList(list);
        } catch (error) {
            console.error('loadAdminProjectsPage error:', error);
            showToast('เกิดข้อผิดพลาดในการโหลดรายการโครงการ', 'error');
        } finally {
            hideLoading();
        }
    }

    function renderAdminProjectsList(projects) {
        const container = document.getElementById('adminProjectsList');
        if (!container) return;

        if (!projects || projects.length === 0) {
            container.innerHTML = `
                <div class="card" style="grid-column: 1 / -1;">
                    <div class="empty-state">
                        <div class="empty-icon">📁</div>
                        <div class="empty-title">ยังไม่มีโครงการในชีต Projects</div>
                        <div class="empty-text">กดปุ่ม "ย้ายข้อมูลเข้าสู่ Multi-Project" เพื่อย้ายโครงการเดิมเป็น PRJ-001 หรือสร้างโครงการใหม่</div>
                        <div class="d-flex gap-sm justify-center" style="flex-wrap: wrap;">
                            <button type="button" class="btn btn-secondary" onclick="runMultiProjectMigration()">🔄 ย้ายข้อมูลเข้าสู่ Multi-Project</button>
                            <button type="button" class="btn btn-primary" onclick="openProjectModal()">＋ สร้างโครงการใหม่</button>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        container.innerHTML = projects.map(p => {
            const pid = p.ProjectId || '';
            const name = p.ProjectName || 'โครงการบริจาค';
            const status = String(p.effectiveEventStatus || p.EventStatus || 'OPEN').toUpperCase();
            const statusMeta = getProjectStatusMeta(status);
            const isPublic = !(p.IsPublic === false || String(p.IsPublic).toLowerCase() === 'false');
            const totalAmount = Number(p.projectTotalAmount !== undefined ? p.projectTotalAmount : (p.totalAmount || 0));
            const donationCount = Number(p.donationCount || 0);
            const isActive = pid === AppState.currentProjectId;
            const deleteTitle = donationCount > 0
                ? `ไม่สามารถลบได้เนื่องจากมีรายการบริจาคแล้ว (${donationCount} รายการ) กรุณาใช้สถานะ CLOSED หรือซ่อนแทน`
                : 'ลบโครงการ';

            return `
                <div class="admin-project-card ${isActive ? 'is-active-project' : ''}">
                    <div class="admin-project-card-head">
                        <div>
                            <span class="admin-project-id">${escapeHtml(pid)}</span>
                            <h3 class="project-card-title">${escapeHtml(name)}</h3>
                        </div>
                        <div class="admin-project-badges">
                            <span class="project-status-pill ${statusMeta.cls}">${statusMeta.label}</span>
                            <span class="visibility-pill ${isPublic ? 'public' : 'hidden'}">${isPublic ? '🌐 สาธารณะ' : '🙈 ซ่อนหน้าแรก'}</span>
                        </div>
                    </div>
                    <div class="admin-project-metrics">
                        <div>
                            <div class="admin-project-metric-label">ยอดรวมโครงการ</div>
                            <div class="admin-project-metric-value">${formatCurrency(totalAmount)}</div>
                        </div>
                        <div>
                            <div class="admin-project-metric-label">จำนวนรายการบริจาค</div>
                            <div class="admin-project-metric-value">${formatNumber(donationCount)} รายการ</div>
                        </div>
                    </div>
                    <div class="admin-project-actions">
                        <button type="button" class="btn btn-primary" onclick="openAdminProject('${escapeHtml(pid)}')">📊 เปิดจัดการ</button>
                        <button type="button" class="btn btn-secondary" onclick="openProjectModal('${escapeHtml(pid)}')">✏️ แก้ไข</button>
                        <button type="button" class="btn btn-secondary" onclick="copyProjectLink('${escapeHtml(pid)}')">🔗 คัดลอกลิงก์</button>
                        <button type="button" class="btn btn-secondary" onclick="toggleProjectPublic('${escapeHtml(pid)}', ${!isPublic})">${isPublic ? '🙈 ซ่อนหน้าแรก' : '👁️ แสดงหน้าแรก'}</button>
                        <button type="button" class="btn btn-danger" ${donationCount > 0 ? 'disabled' : ''} title="${escapeHtml(deleteTitle)}" onclick="deleteProject('${escapeHtml(pid)}')">🗑️ ลบ</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    async function openAdminProject(projectId) {
        if (!projectId) return;
        AppState.currentProjectId = String(projectId).trim();
        updateAdminActiveProjectUI();
        navigateAdmin('dashboard');
    }

    function copyProjectLink(projectId) {
        const url = window.location.origin + '/?project=' + encodeURIComponent(projectId);
        navigator.clipboard.writeText(url).then(() => {
            showToast('คัดลอกลิงก์โครงการแล้ว', 'success');
        }).catch(() => {
            showToast('ไม่สามารถคัดลอกลิงก์ได้', 'error');
        });
    }

    async function toggleProjectPublic(projectId, nextIsPublic) {
        showLoading('กำลังอัปเดตการแสดงผล...');
        try {
            const response = await callApi('updateProject', projectId, { IsPublic: nextIsPublic });
            if (response && response.success) {
                showToast(nextIsPublic ? 'เปิดแสดงโครงการในหน้าแรกแล้ว' : 'ซ่อนโครงการจากหน้าแรกแล้ว', 'success');
                await loadAdminProjectsPage();
            } else {
                showAlert('ไม่สำเร็จ', response?.message || 'ไม่สามารถอัปเดตได้', 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            hideLoading();
        }
    }

    function openProjectModal(projectId = '') {
        const form = document.getElementById('projectForm');
        const titleEl = document.getElementById('projectModalTitle');
        if (!form) return;

        form.reset();
        document.getElementById('projectFormId').value = '';
        document.getElementById('projectFormChannelOnline').checked = true;
        document.getElementById('projectFormChannelOnsite').checked = true;
        document.getElementById('projectFormGiftEnabled').checked = false;
        document.getElementById('projectFormIsPublic').checked = true;

        const formatDateVal = (val) => {
            if (!val) return '';
            try {
                const d = new Date(val);
                if (isNaN(d.getTime())) return String(val).substring(0, 10);
                return d.toISOString().split('T')[0];
            } catch (e) {
                return '';
            }
        };

        if (projectId) {
            const proj = (AppState.projects || []).find(p => p.ProjectId === projectId);
            if (titleEl) titleEl.textContent = `แก้ไขโครงการ (${projectId})`;
            if (proj) {
                document.getElementById('projectFormId').value = proj.ProjectId || '';
                document.getElementById('projectFormName').value = proj.ProjectName || '';
                document.getElementById('projectFormDescription').value = proj.ProjectDescription || '';
                document.getElementById('projectFormType').value = proj.ProjectType || 'การศึกษา & เยาวชน';
                document.getElementById('projectFormEventStatus').value = proj.EventStatus || 'OPEN';
                document.getElementById('projectFormTargetAmount').value = proj.TargetAmount || '';
                document.getElementById('projectFormOpeningBalance').value = proj.OpeningBalance || '0';
                document.getElementById('projectFormStartDate').value = formatDateVal(proj.StartDate);
                document.getElementById('projectFormEndDate').value = formatDateVal(proj.EndDate);
                document.getElementById('projectFormActivityType').value = proj.ActivityType || 'BOTH';
                document.getElementById('projectFormDriveFolderId').value = proj.DriveFolderId || '';
                document.getElementById('projectFormChannelOnline').checked = String(proj.DonationChannelOnline) !== 'false';
                document.getElementById('projectFormChannelOnsite').checked = String(proj.DonationChannelOnsite) !== 'false';
                document.getElementById('projectFormGiftEnabled').checked = String(proj.GiftDonationEnabled) !== 'false';
                document.getElementById('projectFormIsPublic').checked = !(proj.IsPublic === false || String(proj.IsPublic).toLowerCase() === 'false');
            }
        } else {
            if (titleEl) titleEl.textContent = 'สร้างโครงการใหม่';
        }

        openModal('projectModal');
    }

    let isSavingProject = false;

    async function saveProjectModal(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (isSavingProject) return;

        const name = (document.getElementById('projectFormName')?.value || '').trim();
        if (!name) {
            showToast('กรุณากรอกชื่อโครงการ', 'warning');
            return;
        }

        const projectId = (document.getElementById('projectFormId')?.value || '').trim();
        const payload = {
            ProjectName: name,
            ProjectDescription: (document.getElementById('projectFormDescription')?.value || '').trim(),
            ProjectType: document.getElementById('projectFormType')?.value || 'การศึกษา & เยาวชน',
            EventStatus: document.getElementById('projectFormEventStatus')?.value || 'OPEN',
            TargetAmount: document.getElementById('projectFormTargetAmount')?.value || '0',
            OpeningBalance: document.getElementById('projectFormOpeningBalance')?.value || '0',
            StartDate: document.getElementById('projectFormStartDate')?.value || '',
            EndDate: document.getElementById('projectFormEndDate')?.value || '',
            ActivityType: document.getElementById('projectFormActivityType')?.value || 'BOTH',
            DriveFolderId: (document.getElementById('projectFormDriveFolderId')?.value || '').trim(),
            DonationChannelOnline: document.getElementById('projectFormChannelOnline')?.checked ? 'true' : 'false',
            DonationChannelOnsite: document.getElementById('projectFormChannelOnsite')?.checked ? 'true' : 'false',
            GiftDonationEnabled: document.getElementById('projectFormGiftEnabled')?.checked ? 'true' : 'false',
            IsPublic: document.getElementById('projectFormIsPublic')?.checked !== false
        };

        const btn = document.getElementById('btnSaveProjectModal');
        isSavingProject = true;
        setButtonLoading(btn, true, '⏳ กำลังบันทึก...');
        showLoading(projectId ? 'กำลังอัปเดตโครงการ...' : 'กำลังสร้างโครงการ...');

        try {
            const response = projectId
                ? await callApi('updateProject', projectId, payload)
                : await callApi('createProject', payload);

            if (response && response.success) {
                showToast(response.message || 'บันทึกโครงการเรียบร้อย', 'success');
                closeModal('projectModal');
                await loadAdminProjectsPage();
            } else {
                showAlert('ไม่สำเร็จ', response?.message || 'ไม่สามารถบันทึกโครงการได้', 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            setButtonLoading(btn, false);
            hideLoading();
            isSavingProject = false;
        }
    }

    let isDeletingProject = false;

    async function deleteProject(projectId) {
        if (isDeletingProject || !projectId) return;
        const proj = (AppState.projects || []).find(p => p.ProjectId === projectId);
        if (proj && Number(proj.donationCount || 0) > 0) {
            showAlert('ไม่สามารถลบโครงการได้', `โครงการนี้มีรายการบริจาคแล้ว (${proj.donationCount} รายการ) กรุณาเปลี่ยนสถานะเป็น CLOSED หรือซ่อนจากหน้าแรกแทน`, 'warning');
            return;
        }

        const result = await showConfirm('ลบโครงการ', `คุณต้องการลบโครงการ ${projectId} ใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้`, 'ลบโครงการ', 'ยกเลิก');
        if (!result.isConfirmed) return;

        isDeletingProject = true;
        showLoading('กำลังลบโครงการ...');
        try {
            const response = await callApi('deleteProject', projectId);
            if (response && response.success) {
                showToast(response.message || 'ลบโครงการเรียบร้อย', 'success');
                if (AppState.currentProjectId === projectId) {
                    AppState.currentProjectId = null;
                }
                await loadAdminProjectsPage();
            } else {
                showAlert('ไม่สำเร็จ', response?.message || 'ไม่สามารถลบโครงการได้', 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            hideLoading();
            isDeletingProject = false;
        }
    }

    let isMigratingProjects = false;

    async function runMultiProjectMigration() {
        if (isMigratingProjects) return;
        const result = await showConfirm(
            'ย้ายข้อมูลเข้าสู่ Multi-Project',
            'ระบบจะสำรองชีตเดิมและย้ายข้อมูลโครงการเดิมเข้าสู่ PRJ-001 (สามารถรันซ้ำได้อย่างปลอดภัย) ต้องการดำเนินการต่อหรือไม่?',
            'ดำเนินการย้ายข้อมูล',
            'ยกเลิก'
        );
        if (!result.isConfirmed) return;

        const btn = document.getElementById('btnMigrateMultiProject');
        isMigratingProjects = true;
        setButtonLoading(btn, true, '⏳ กำลังย้ายข้อมูล...');
        showLoading('กำลังย้ายข้อมูลเข้าสู่ระบบ Multi-Project...');

        try {
            const response = await callApi('migrateToMultiProject');
            if (response && response.success) {
                await showAlert('ย้ายข้อมูลสำเร็จ', response.message || 'ย้ายข้อมูลเข้าสู่ระบบ Multi-Project เรียบร้อยแล้ว', 'success');
                await loadAdminProjectsPage();
            } else {
                showAlert('ไม่สำเร็จ', response?.message || 'ไม่สามารถย้ายข้อมูลได้', 'error');
            }
        } catch (error) {
            showAlert('ข้อผิดพลาด', error.message, 'error');
        } finally {
            setButtonLoading(btn, false);
            hideLoading();
            isMigratingProjects = false;
        }
    }

    window.loadPublicProjects = loadPublicProjects;
    window.openPublicProject = openPublicProject;
    window.navigateToProjectList = navigateToProjectList;
    window.openAdminProjectsFromHome = openAdminProjectsFromHome;
    window.switchAdminProject = switchAdminProject;
    window.openAdminProject = openAdminProject;
    window.copyProjectLink = copyProjectLink;
    window.toggleProjectPublic = toggleProjectPublic;
    window.openProjectModal = openProjectModal;
    window.saveProjectModal = saveProjectModal;
    window.deleteProject = deleteProject;
    window.runMultiProjectMigration = runMultiProjectMigration;
