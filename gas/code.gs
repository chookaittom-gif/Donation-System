/**
 * ระบบบริจาค (Donation System)
 * Backend - Google Apps Script
 * V8 Runtime Compatible
 * 
 * @author System
 * @version 1.0.0
 */

// ===== CONFIGURATION =====
const CONFIG = {
  SHEETS: {
    PROJECTS: 'Projects',
    SETTINGS: 'Settings',
    DONATIONS: 'Donations',
    BANK_ACCOUNTS: 'BankAccounts',
    USERS: 'Users'
  },
  PROJECT_HEADERS: [
    'ProjectId', 'ProjectName', 'ProjectDescription', 'ProjectType', 'Tags',
    'StartDate', 'EndDate', 'TargetAmount', 'OpeningBalance', 'DriveFolderId',
    'ProjectCoverUrl', 'SidebarTitle', 'ContactPerson', 'ContactPhone',
    'ContactPhone2', 'ContactEmail', 'ContactAttendanceType',
    'AutoApproveEnabled', 'AutoApproveWithSlip', 'AutoApproveReturning',
    'AutoApproveAll', 'AutoApproveAmount', 'EventStatus',
    'AutoUpdateEventStatus', 'ActivityType', 'DonationChannelOnline',
    'DonationChannelOnsite', 'GiftDonationEnabled', 'IsPublic', 'DisplayOrder', 'CreatedAt', 'UpdatedAt'
  ],
  DEFAULT_SETTINGS: {
    ProjectName: 'โครงการบริจาค',
    ProjectDescription: 'รายละเอียดโครงการ',
    ProjectType: 'การศึกษา & เยาวชน',
    Tags: '#บริจาค',
    StartDate: '',
    EndDate: '',
    TargetAmount: '0',
    OpeningBalance: '0',
    DriveFolderId: '',
    ProjectCoverUrl: '',
    SidebarTitle: 'Your Gift Matters',
    ContactPerson: '',
    ContactPhone: '',
    ContactPhone2: '',
    ContactEmail: '',
    ContactAttendanceType: 'Onsite',
    AdminPassword: '',
    CacheTTL: '5',
    AutoApproveEnabled: 'false',
    AutoApproveWithSlip: 'false',
    AutoApproveReturning: 'false',
    AutoApproveAll: 'false',
    AutoApproveAmount: '0',
    EventStatus: 'OPEN',
    AutoUpdateEventStatus: 'false',
    ActivityType: 'BOTH',
    DonationChannelOnline: 'true',
    DonationChannelOnsite: 'true',
    GiftDonationEnabled: 'true'
  },
  DONATION_HEADERS: [
    'ID', 'Timestamp', 'DonorName', 'DonorPhone', 'Amount',
    'TransferDate', 'BankCode', 'SlipFileId', 'SlipUrl',
    'Status', 'ApprovedBy', 'ApprovedDate', 'Note',
    'Position', 'Organization', 'AttendanceType', 'BankName',
    'ContributionType', 'PreviousDonationReference', 'DonationPhase', 'DonationChannel', 'PaymentMethod',
    'GiftDescription', 'GiftQuantity', 'ProjectId'
  ],
  BANK_HEADERS: [
    'ID', 'BankCode', 'BankName', 'AccountNumber', 'AccountName',
    'Branch', 'AccountType', 'IsActive', 'DisplayOrder',
    'PromptPayId', 'QRCodeType', 'QRCodeUrl', 'ProjectId'
  ],
  BANK_ICONS: {
    KBANK: { name: 'ธนาคารกสิกรไทย', color: '#138F2D' },
    SCB: { name: 'ธนาคารไทยพาณิชย์', color: '#4E2E7F' },
    BBL: { name: 'ธนาคารกรุงเทพ', color: '#1E4598' },
    KTB: { name: 'ธนาคารกรุงไทย', color: '#1BA5E0' },
    TMB: { name: 'ธนาคารทหารไทยธนชาต', color: '#1279BE' },
    TTB: { name: 'ธนาคารทหารไทยธนชาต', color: '#1279BE' },
    BAY: { name: 'ธนาคารกรุงศรีอยุธยา', color: '#FEC43B' },
    GSB: { name: 'ธนาคารออมสิน', color: '#EB198D' },
    BAAC: { name: 'ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร', color: '#4BA648' },
    CIMBT: { name: 'ธนาคารซีไอเอ็มบี ไทย', color: '#C41230' },
    UOB: { name: 'ธนาคารยูโอบี', color: '#0033A0' },
    LHBANK: { name: 'ธนาคารแลนด์ แอนด์ เฮ้าส์', color: '#2E3092' },
    KKP: { name: 'ธนาคารเกียรตินาคินภัทร', color: '#005C8A' },
    PROMPTPAY: { name: 'พร้อมเพย์', color: '#1A4B9C' },
    GIFT: { name: 'มอบของขวัญ', color: '#E91E63' },
    OTHER: { name: 'อื่นๆ', color: '#666666' }
  },
  userHeaders: [
    'UserID', 'Username', 'DisplayName', 'Password', 'Role', 
    'IsActive', 'LastLogin', 'CreatedAt', 'UpdatedAt', 'Note'
  ]
};

// ===== CACHE CONFIGURATION =====
const CACHE_KEYS = {
  PROJECT_LIST: 'prj_list_v1',
  DASHBOARD: 'dashboard_data_v1',
  SETTINGS: 'SETTINGS',
  BANK_ACCOUNTS: 'BANK_ACCOUNTS',
  projectMeta: (projectId) => `prj_meta_${projectId}`,
  projectPublic: (projectId) => `prj_public_${projectId}`,
  projectDashboard: (projectId) => `prj_dash_${projectId}`,
  projectBanks: (projectId) => `prj_banks_${projectId}`
};

/**
 * ดึงค่า Cache TTL จาก Settings (ค่าเริ่มต้น 5 นาที, ช่วง 1-30 นาที)
 */
function getCacheTTL() {
  try {
    // ใช้ SpreadsheetApp โดยตรงเพื่อหลีกเลี่ยงปัญหา circular dependency
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEETS.SETTINGS);
    if (!sheet) return 300;
    
    const data = sheet.getDataRange().getValues();
    for (let i = 0; i < data.length; i++) {
      if (data[i][0] === 'CacheTTL') {
        const minutes = parseInt(data[i][1]) || 5;
        return Math.max(1, Math.min(30, minutes)) * 60; // แปลงเป็นวินาที
      }
    }
    return 300; // ค่าเริ่มต้น 5 นาที
  } catch (error) {
    console.error('getCacheTTL error:', error);
    return 300;
  }
}

/**
 * ดึงข้อมูลจาก Cache
 */
function getCache(key) {
  try {
    const cache = CacheService.getScriptCache();
    const cached = cache.get(key);
    if (cached) {
      return JSON.parse(cached);
    }
    return null;
  } catch (error) {
    console.error('getCache error:', error);
    return null;
  }
}

/**
 * บันทึกข้อมูลลง Cache
 */
function setCache(key, data) {
  try {
    const cache = CacheService.getScriptCache();
    const ttl = getCacheTTL();
    const jsonData = JSON.stringify(data);
    // CacheService มี limit 100KB ต่อ key
    if (jsonData.length > 100000) {
      console.warn('Cache data too large, skipping cache');
      return;
    }
    cache.put(key, jsonData, ttl);
  } catch (error) {
    console.error('setCache error:', error);
  }
}

/**
 * ลบ Cache เฉพาะโครงการที่ระบุและรายการโครงการสาธารณะ
 */
function clearProjectCache(projectId) {
  try {
    const cache = CacheService.getScriptCache();
    const keys = [CACHE_KEYS.PROJECT_LIST];
    const pid = String(projectId || '').trim();
    if (pid) {
      keys.push(
        CACHE_KEYS.projectMeta(pid),
        CACHE_KEYS.projectPublic(pid),
        CACHE_KEYS.projectDashboard(pid),
        CACHE_KEYS.projectBanks(pid)
      );
    }
    cache.removeAll(keys);
  } catch (error) {
    console.error('clearProjectCache error:', error);
  }
}

/**
 * ลบ Cache Dashboard (เรียกเมื่อข้อมูลเปลี่ยน)
 */
function clearDashboardCache(projectId) {
  try {
    const cache = CacheService.getScriptCache();
    const keys = [CACHE_KEYS.DASHBOARD, CACHE_KEYS.PROJECT_LIST];
    const pid = String(projectId || '').trim();
    if (pid) {
      keys.push(
        CACHE_KEYS.projectDashboard(pid),
        CACHE_KEYS.projectPublic(pid)
      );
    }
    cache.removeAll(keys);
  } catch (error) {
    console.error('clearDashboardCache error:', error);
  }
}

/**
 * ล้าง Cache ทั้งหมดของแอปพลิเคชัน (หรือเฉพาะโครงการ + legacy keys)
 */
function clearAppCache(projectId) {
  try {
    const cache = CacheService.getScriptCache();
    const keys = [
      'SETTINGS',
      'PUBLIC_PROJECT_INFO',
      'DASHBOARD_STATS',
      'DASHBOARD_DATA_ALL',
      'BANK_ACCOUNTS',
      'dashboard_data_v1',
      CACHE_KEYS.PROJECT_LIST
    ];
    const pid = String(projectId || '').trim();
    if (pid) {
      keys.push(
        CACHE_KEYS.projectMeta(pid),
        CACHE_KEYS.projectPublic(pid),
        CACHE_KEYS.projectDashboard(pid),
        CACHE_KEYS.projectBanks(pid)
      );
    }
    cache.removeAll(keys);
  } catch (error) {
    console.error('clearAppCache error:', error);
  }
}

// ===== CORE FUNCTIONS =====

/**
 * Entry point สำหรับ Web App
 */
function doGet(e) {
  const projectParam = (e && e.parameter && e.parameter.project)
    ? String(e.parameter.project).trim()
    : '';
  const vercelUrl = projectParam
    ? `https://donation-system-beige.vercel.app/?project=${encodeURIComponent(projectParam)}`
    : 'https://donation-system-beige.vercel.app';
  
  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>ระบบบริจาคออนไลน์ (กำลังนำทาง...)</title>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            margin: 0;
            background-color: #f8fafc;
            color: #1e293b;
            text-align: center;
          }
          .card {
            background: white;
            padding: 2.5rem;
            border-radius: 16px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 10px 15px -3px rgba(0, 0, 0, 0.1);
            max-width: 400px;
            width: 90%;
          }
          .spinner {
            border: 3px solid #e2e8f0;
            border-top: 3px solid #f57a00;
            border-radius: 50%;
            width: 28px;
            height: 28px;
            animation: spin 0.8s linear infinite;
            margin: 1.5rem auto;
          }
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
          h2 {
            margin-top: 0;
            color: #1e293b;
            font-size: 1.5rem;
          }
          p {
            color: #64748b;
            font-size: 0.95rem;
            line-height: 1.5;
          }
          a {
            color: #f57a00;
            text-decoration: none;
            font-weight: bold;
          }
          a:hover {
            text-decoration: underline;
          }
        </style>
        <script>
          setTimeout(function() {
            window.location.href = "${vercelUrl}";
          }, 1000);
        </script>
      </head>
      <body>
        <div class="card">
          <h2>ระบบบริจาคออนไลน์</h2>
          <p>กำลังนำคุณไปยังหน้าหลักหลักของระบบ...</p>
          <div class="spinner"></div>
          <p style="font-size: 0.85rem; margin-bottom: 0;">หากไม่นำทางโดยอัตโนมัติ <a href="${vercelUrl}">คลิกที่นี่เพื่อไปต่อ</a></p>
        </div>
      </body>
    </html>
  `;
  
  return HtmlService.createHtmlOutput(htmlContent)
    .setTitle('ระบบบริจาคออนไลน์')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Endpoint สำหรับประมวลผล POST requests จาก Vercel (API Router)
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        message: 'No data received'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const requestData = JSON.parse(e.postData.contents);
    const action = requestData.action;
    const args = requestData.args || [];

    const actionHandlers = {
      getPublicProjects: getPublicProjects,
      getProjects: getProjects,
      createProject: createProject,
      updateProject: updateProject,
      deleteProject: deleteProject,
      migrateToMultiProject: migrateToMultiProject,
      getPublicProjectInfo: getPublicProjectInfo,
      getDashboardDataAll: (projectId, session) => { requirePermission(session, 'dashboard'); return getDashboardDataAll(projectId, session); },
      getSettings: getSettings,
      saveSettings: saveSettings,
      getBankAccounts: getBankAccounts,
      createBankAccount: createBankAccount,
      updateBankAccount: updateBankAccount,
      deleteBankAccount: deleteBankAccount,
      getDonations: (filter, session) => { requirePermission(session, 'donations.view'); return getDonations(filter, session); },
      approveDonation: approveDonation,
      rejectDonation: rejectDonation,
      deleteDonation: deleteDonation,
      getUsers: getUsers,
      saveUser: saveUser,
      deleteUser: deleteUser,
      submitDonation: submitDonation,
      createDonation: createDonation,
      createOnsiteDonation: createOnsiteDonation,
      saveFileFromBase64: saveFileFromBase64,
      uploadProjectCover: uploadProjectCover,
      getSlipImage: getSlipImage,
      revokePublicAccessOnExistingSlips: revokePublicAccessOnExistingSlips,
      loginUser: loginUser,
      logoutUser: logoutUser,
      getDashboardStats: (projectId, session) => { requirePermission(session, 'dashboard'); return getDashboardStats(projectId, session); },
      getChartData: (days, projectId, session) => { requirePermission(session, 'dashboard'); return getChartData(days, projectId, session); },
      getRecentDonations: (limit, projectId, session) => { requirePermission(session, 'dashboard'); return getRecentDonations(limit, projectId, session); },
      getTopDonors: (limit, projectId, session) => { requirePermission(session, 'dashboard'); return getTopDonors(limit, projectId, session); },
      getDonorsSummary: (filter, session) => { requirePermission(session, 'donations.view'); return getDonorsSummary(filter, session); },
      generateDonationReport: generateDonationReport
    };

    const handler = Object.prototype.hasOwnProperty.call(actionHandlers, action)
      ? actionHandlers[action]
      : null;

    if (typeof handler !== 'function') {
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        message: 'Action not allowed'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const result = handler(...args);

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      data: result
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Include HTML files
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * ดึง Active Spreadsheet
 */
function getSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss;
}

/**
 * ดึง Sheet ตามชื่อ
 */
function getSheet(sheetName) {
  const ss = getSheets();
  let sheet = ss.getSheetByName(sheetName);
  
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    initializeSheet(sheet, sheetName);
  }
  
  return sheet;
}

/**
 * Initialize sheet with headers
 */
function initializeSheet(sheet, sheetName) {
  switch (sheetName) {
    case CONFIG.SHEETS.PROJECTS:
      sheet.getRange(1, 1, 1, CONFIG.PROJECT_HEADERS.length)
        .setValues([CONFIG.PROJECT_HEADERS])
        .setFontWeight('bold')
        .setBackground('#F5A623')
        .setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
      break;

    case CONFIG.SHEETS.SETTINGS:
      // Settings sheet uses key-value pairs
      Object.entries(CONFIG.DEFAULT_SETTINGS).forEach(([key, value], index) => {
        sheet.getRange(index + 1, 1).setValue(key);
        sheet.getRange(index + 1, 2).setValue(value);
      });
      break;
      
    case CONFIG.SHEETS.DONATIONS:
      sheet.getRange(1, 1, 1, CONFIG.DONATION_HEADERS.length)
        .setValues([CONFIG.DONATION_HEADERS])
        .setFontWeight('bold')
        .setBackground('#F5A623')
        .setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
      break;
      
    case CONFIG.SHEETS.BANK_ACCOUNTS:
      sheet.getRange(1, 1, 1, CONFIG.BANK_HEADERS.length)
        .setValues([CONFIG.BANK_HEADERS])
        .setFontWeight('bold')
        .setBackground('#F5A623')
        .setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
      break;

    case CONFIG.SHEETS.USERS:
      sheet.getRange(1, 1, 1, CONFIG.userHeaders.length)
        .setValues([CONFIG.userHeaders])
        .setFontWeight('bold')
        .setBackground('#F5A623')
        .setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
      
      const now = new Date();
      const seedData = [
        ['U001', 'admin', 'ผู้ดูแลระบบ', 'admin123', 'admin', true, '', now, now, 'บัญชีแอดมินเริ่มต้น'],
        ['U002', 'staff', 'เจ้าหน้าที่', 'staff123', 'staff', true, '', now, now, 'บัญชีเจ้าหน้าที่เริ่มต้น']
      ];
      sheet.getRange(2, 1, seedData.length, seedData[0].length).setValues(seedData);
      break;
  }
}

/**
 * Initialize all sheets if not exists
 */
function initializeSheets() {
  Object.values(CONFIG.SHEETS).forEach(sheetName => {
    const sheet = getSheet(sheetName);
    
    // Auto-migration for Donation sheet headers
    if (sheetName === CONFIG.SHEETS.DONATIONS) {
      const lastCol = sheet.getLastColumn();
      if (lastCol > 0) {
        const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const missingHeaders = CONFIG.DONATION_HEADERS.filter(h => !currentHeaders.includes(h));
        if (missingHeaders.length > 0) {
          // Append missing headers at the end
          const newHeaders = [...currentHeaders, ...missingHeaders];
          sheet.getRange(1, 1, 1, newHeaders.length)
            .setValues([newHeaders])
            .setFontWeight('bold')
            .setBackground('#F5A623')
            .setFontColor('#FFFFFF');
        }
      }
    }

    if (sheetName === CONFIG.SHEETS.BANK_ACCOUNTS) {
      const lastCol = sheet.getLastColumn();
      if (lastCol > 0) {
        const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const missingHeaders = CONFIG.BANK_HEADERS.filter(h => !currentHeaders.includes(h));
        if (missingHeaders.length > 0) {
          const newHeaders = [...currentHeaders, ...missingHeaders];
          sheet.getRange(1, 1, 1, newHeaders.length)
            .setValues([newHeaders])
            .setFontWeight('bold')
            .setBackground('#F5A623')
            .setFontColor('#FFFFFF');
        }
      }
    }

    if (sheetName === CONFIG.SHEETS.PROJECTS) {
      const lastCol = sheet.getLastColumn();
      if (lastCol > 0) {
        const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const missingHeaders = CONFIG.PROJECT_HEADERS.filter(h => !currentHeaders.includes(h));
        if (missingHeaders.length > 0) {
          const newHeaders = [...currentHeaders, ...missingHeaders];
          sheet.getRange(1, 1, 1, newHeaders.length)
            .setValues([newHeaders])
            .setFontWeight('bold')
            .setBackground('#F5A623')
            .setFontColor('#FFFFFF');
        }
      }
    }

    if (sheetName === CONFIG.SHEETS.USERS) {
      const lastCol = sheet.getLastColumn();
      if (lastCol > 0) {
        const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const missingHeaders = CONFIG.userHeaders.filter(h => !currentHeaders.includes(h));
        if (missingHeaders.length > 0) {
          const newHeaders = [...currentHeaders, ...missingHeaders];
          sheet.getRange(1, 1, 1, newHeaders.length)
            .setValues([newHeaders])
            .setFontWeight('bold')
            .setBackground('#F5A623')
            .setFontColor('#FFFFFF');
        }
      }
    }
  });
}

/**
 * Generate UUID
 */
function generateUUID() {
  return Utilities.getUuid();
}

/**
 * Format date to Thai format
 */
function formatThaiDate(date) {
  if (!date) return '';
  const d = new Date(date);
  const options = { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  };
  return d.toLocaleDateString('th-TH', options);
}

// ===== SYSTEM SETTINGS & MULTI-PROJECT FUNCTIONS =====

/**
 * Helper: แปลงค่า boolean จาก Sheet/Payload
 */
function parseBooleanFlag(val, defaultValue) {
  if (val === undefined || val === null || val === '') return defaultValue;
  if (typeof val === 'boolean') return val;
  const str = String(val).trim().toLowerCase();
  if (str === 'false' || str === '0' || str === 'no') return false;
  if (str === 'true' || str === '1' || str === 'yes') return true;
  return defaultValue;
}

/**
 * Helper: อ่าน Settings ระดับระบบจากชีต Settings (key-value)
 */
function getSystemSettings() {
  try {
    const cached = getCache(CACHE_KEYS.SETTINGS);
    if (cached) return { ...CONFIG.DEFAULT_SETTINGS, ...cached };

    const sheet = getSheet(CONFIG.SHEETS.SETTINGS);
    const data = sheet.getDataRange().getValues();
    const settings = {};

    data.forEach(row => {
      if (row[0]) {
        let val = row[1];
        if (val instanceof Date) {
          val = val ? Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd') : '';
        } else {
          val = (val === null || val === undefined) ? '' : String(val);
        }
        settings[String(row[0]).trim()] = val;
      }
    });

    const result = { ...CONFIG.DEFAULT_SETTINGS, ...settings };
    setCache(CACHE_KEYS.SETTINGS, result);
    return result;
  } catch (error) {
    console.error('getSystemSettings error:', error);
    return { ...CONFIG.DEFAULT_SETTINGS };
  }
}

/**
 * Helper: คืนค่า DefaultProjectId ของระบบ
 */
function getDefaultProjectId() {
  const sys = getSystemSettings();
  return String(sys.DefaultProjectId || 'PRJ-001').trim() || 'PRJ-001';
}

/**
 * Helper: แปลงแถวจากชีต Projects เป็น Object มาตรฐาน
 */
function normalizeProjectRow(headers, row) {
  const obj = { ...CONFIG.DEFAULT_SETTINGS };
  headers.forEach((header, idx) => {
    const key = String(header || '').trim();
    if (!key) return;
    let val = row[idx];
    if (val instanceof Date) {
      if (key === 'StartDate' || key === 'EndDate') {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      } else {
        val = val.toISOString();
      }
    } else if (key === 'IsPublic') {
      val = parseBooleanFlag(val, true);
    } else if (key === 'DisplayOrder') {
      const num = parseInt(val, 10);
      val = isNaN(num) ? 999 : num;
    } else {
      val = (val === null || val === undefined) ? '' : String(val);
    }
    obj[key] = val;
  });

  obj.ProjectId = String(obj.ProjectId || '').trim();
  obj.IsPublic = parseBooleanFlag(obj.IsPublic, true);
  obj.DisplayOrder = parseInt(obj.DisplayOrder, 10);
  if (isNaN(obj.DisplayOrder)) obj.DisplayOrder = 999;
  obj.DonationChannelOnline = obj.DonationChannelOnline !== '' ? String(obj.DonationChannelOnline) : 'true';
  obj.DonationChannelOnsite = obj.DonationChannelOnsite !== '' ? String(obj.DonationChannelOnsite) : 'true';
  obj.GiftDonationEnabled = obj.GiftDonationEnabled !== '' ? String(obj.GiftDonationEnabled) : 'true';
  obj.ActivityType = obj.ActivityType || 'BOTH';
  obj.EventStatus = obj.EventStatus || 'OPEN';
  return obj;
}

/**
 * Helper: อ่านรายการโครงการทั้งหมดจากชีต Projects (fallback เป็น PRJ-001 จาก Settings เดิมหากยังไม่ migrate)
 */
function readAllProjectRecords() {
  const ss = getSheets();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.PROJECTS);
  if (sheet && sheet.getLastRow() > 1) {
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => String(h).trim());
    const projects = data.slice(1)
      .map(row => normalizeProjectRow(headers, row))
      .filter(p => p.ProjectId);
    if (projects.length > 0) {
      return projects;
    }
  }

  // Graceful fallback ก่อนรัน migrateToMultiProject
  const legacy = getSystemSettings();
  return [{
    ...CONFIG.DEFAULT_SETTINGS,
    ...legacy,
    ProjectId: 'PRJ-001',
    IsPublic: parseBooleanFlag(legacy.IsPublic, true),
    DisplayOrder: 1,
    CreatedAt: '',
    UpdatedAt: ''
  }];
}

/**
 * Helper: ดึงข้อมูลโครงการตาม ProjectId (ใช้ scoped cache)
 */
function getProjectById(projectId) {
  const pid = String(projectId || '').trim();
  if (!pid) return null;

  const cached = getCache(CACHE_KEYS.projectMeta(pid));
  if (cached) return cached;

  const projects = readAllProjectRecords();
  const found = projects.find(p => p.ProjectId === pid) || null;
  if (found) {
    setCache(CACHE_KEYS.projectMeta(pid), found);
  }
  return found;
}

/**
 * Helper: ตรวจสอบและเติมหัวคอลัมน์ที่ขาดให้ชีต
 */
function ensureSheetHeaders(sheet, requiredHeaders) {
  const lastCol = sheet.getLastColumn();
  let currentHeaders = [];
  if (lastCol > 0) {
    currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  }
  const missingHeaders = requiredHeaders.filter(h => !currentHeaders.includes(h));
  if (missingHeaders.length > 0) {
    const finalHeaders = [...currentHeaders, ...missingHeaders];
    sheet.getRange(1, 1, 1, finalHeaders.length)
      .setValues([finalHeaders])
      .setFontWeight('bold')
      .setBackground('#F5A623')
      .setFontColor('#FFFFFF');
    currentHeaders = finalHeaders;
    SpreadsheetApp.flush();
  }
  return currentHeaders;
}

/**
 * Helper: อ่านรายการบริจาคดิบทั้งหมดจากชีต Donations (ครั้งเดียวเพื่อหลีกเลี่ยง N+1)
 */
function readAllDonationsRaw() {
  const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0].map(h => String(h).trim());
  const defaultPid = getDefaultProjectId();

  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((header, idx) => {
      let val = row[idx];
      if (val instanceof Date) val = val.toISOString();
      obj[header] = val;
    });
    obj.ProjectId = String(obj.ProjectId || defaultPid).trim() || defaultPid;
    return obj;
  }).filter(d => d.ID);
}

/**
 * Helper: คำนวณสรุปยอดของแต่ละโครงการจากกลุ่มรายการบริจาค
 */
function computeProjectSummaryStats(project, projectDonations) {
  const all = projectDonations || [];
  const approved = all.filter(d => String(d.Status || '').toLowerCase() === 'approved');
  const pending = all.filter(d => String(d.Status || '').toLowerCase() === 'pending');

  const totalAmount = approved.reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
  const openingBalance = parseFloat(String(project.OpeningBalance || '').replace(/,/g, '')) || 0;
  const targetAmount = parseFloat(String(project.TargetAmount || '').replace(/,/g, '')) || 0;
  const projectTotalAmount = totalAmount + openingBalance;
  const remainingAmount = Math.max(0, targetAmount - projectTotalAmount);
  const progress = targetAmount > 0 ? Math.round(Math.min((projectTotalAmount / targetAmount) * 100, 100) * 10) / 10 : 0;

  const donorKeys = approved.map(d => {
    const phone = String(d.DonorPhone || '').replace(/^'/, '').trim();
    if (phone) return 'phone:' + phone;
    const name = String(d.DonorName || '').trim();
    if (name && name !== 'ไม่ประสงค์ออกนาม') return 'name:' + name;
    return 'id:' + d.ID;
  });

  return {
    donationCount: all.length,
    approvedCount: approved.length,
    pendingCount: pending.length,
    totalAmount,
    openingBalance,
    projectTotalAmount,
    targetAmount,
    remainingAmount,
    progress,
    totalDonors: new Set(donorKeys).size,
    effectiveEventStatus: getEffectiveEventStatus(project)
  };
}

/**
 * Helper: ลำดับการจัดเรียงสถานะโครงการ (OPEN -> POST_EVENT -> CLOSED)
 */
function getProjectStatusRank(status) {
  const s = String(status || 'OPEN').toUpperCase();
  if (s === 'OPEN') return 0;
  if (s === 'POST_EVENT') return 1;
  return 2;
}

/**
 * Public API: ดึงรายการโครงการสาธารณะ (Directory หน้าแรก)
 */
function getPublicProjects() {
  try {
    const cached = getCache(CACHE_KEYS.PROJECT_LIST);
    if (cached) return cached;

    const allProjects = readAllProjectRecords().filter(p => p.IsPublic !== false);
    const allDonations = readAllDonationsRaw();

    const donationsByProject = {};
    allDonations.forEach(d => {
      const pid = d.ProjectId;
      if (!donationsByProject[pid]) donationsByProject[pid] = [];
      donationsByProject[pid].push(d);
    });

    const projects = allProjects.map(p => {
      const summary = computeProjectSummaryStats(p, donationsByProject[p.ProjectId] || []);
      return {
        ProjectId: p.ProjectId,
        ProjectName: p.ProjectName || 'โครงการบริจาค',
        ProjectDescription: p.ProjectDescription || '',
        ProjectType: p.ProjectType || '',
        Tags: p.Tags || '',
        StartDate: p.StartDate || '',
        EndDate: p.EndDate || '',
        TargetAmount: summary.targetAmount,
        OpeningBalance: summary.openingBalance,
        ProjectCoverUrl: p.ProjectCoverUrl || '',
        EventStatus: p.EventStatus || 'OPEN',
        ActivityType: p.ActivityType || 'BOTH',
        DonationChannelOnline: String(p.DonationChannelOnline !== '' ? p.DonationChannelOnline : 'true'),
        DonationChannelOnsite: String(p.DonationChannelOnsite !== '' ? p.DonationChannelOnsite : 'true'),
        GiftDonationEnabled: String(p.GiftDonationEnabled !== '' ? p.GiftDonationEnabled : 'true'),
        IsPublic: p.IsPublic !== false,
        DisplayOrder: p.DisplayOrder || 999,
        effectiveEventStatus: summary.effectiveEventStatus,
        totalAmount: summary.totalAmount,
        openingBalance: summary.openingBalance,
        projectTotalAmount: summary.projectTotalAmount,
        targetAmount: summary.targetAmount,
        remainingAmount: summary.remainingAmount,
        progress: summary.progress,
        totalDonors: summary.totalDonors
      };
    });

    projects.sort((a, b) => {
      const rankDiff = getProjectStatusRank(a.effectiveEventStatus) - getProjectStatusRank(b.effectiveEventStatus);
      if (rankDiff !== 0) return rankDiff;
      const orderDiff = (a.DisplayOrder || 999) - (b.DisplayOrder || 999);
      if (orderDiff !== 0) return orderDiff;
      return String(a.ProjectId).localeCompare(String(b.ProjectId));
    });

    const result = { success: true, projects };
    setCache(CACHE_KEYS.PROJECT_LIST, result);
    return result;
  } catch (error) {
    console.error('getPublicProjects error:', error);
    return { success: false, projects: [], message: error.message };
  }
}

/**
 * Admin/Staff API: ดึงรายการโครงการทั้งหมด (รวมที่ซ่อน/ปิดแล้ว) พร้อมสถิติและจำนวนรายการบริจาค
 */
function getProjects(session) {
  try {
    requirePermission(session, 'projects.view');

    const ss = getSheets();
    const hasProjectsSheet = !!(ss.getSheetByName(CONFIG.SHEETS.PROJECTS) && ss.getSheetByName(CONFIG.SHEETS.PROJECTS).getLastRow() > 1);
    const allProjects = readAllProjectRecords();
    const allDonations = readAllDonationsRaw();

    const donationsByProject = {};
    allDonations.forEach(d => {
      const pid = d.ProjectId;
      if (!donationsByProject[pid]) donationsByProject[pid] = [];
      donationsByProject[pid].push(d);
    });

    const projects = allProjects.map(p => {
      const summary = computeProjectSummaryStats(p, donationsByProject[p.ProjectId] || []);
      return {
        ...p,
        effectiveEventStatus: summary.effectiveEventStatus,
        donationCount: summary.donationCount,
        approvedCount: summary.approvedCount,
        pendingCount: summary.pendingCount,
        totalAmount: summary.totalAmount,
        openingBalance: summary.openingBalance,
        projectTotalAmount: summary.projectTotalAmount,
        targetAmount: summary.targetAmount,
        remainingAmount: summary.remainingAmount,
        progress: summary.progress,
        totalDonors: summary.totalDonors
      };
    });

    projects.sort((a, b) => {
      const rankDiff = getProjectStatusRank(a.effectiveEventStatus) - getProjectStatusRank(b.effectiveEventStatus);
      if (rankDiff !== 0) return rankDiff;
      const orderDiff = (a.DisplayOrder || 999) - (b.DisplayOrder || 999);
      if (orderDiff !== 0) return orderDiff;
      return String(a.ProjectId).localeCompare(String(b.ProjectId));
    });

    return {
      success: true,
      projects: projects,
      migrated: hasProjectsSheet
    };
  } catch (error) {
    console.error('getProjects error:', error);
    return { success: false, projects: [], message: error.message };
  }
}

/**
 * Admin API: สร้างโครงการใหม่ (Auto-gen PRJ-00X)
 */
function createProject(data, session) {
  requirePermission(session, 'projects.manage');
  const payload = data || {};
  const projectName = String(payload.ProjectName || '').trim();
  if (!projectName) {
    return { success: false, message: 'กรุณาระบุชื่อโครงการ' };
  }

  // Auto-migrate legacy single-project data to PRJ-001 before creating a new project
  const existingProjSheet = getSheets().getSheetByName(CONFIG.SHEETS.PROJECTS);
  if (!existingProjSheet || existingProjSheet.getLastRow() <= 1) {
    const migRes = migrateToMultiProject(session);
    if (!migRes || !migRes.success) {
      return { success: false, message: 'ไม่สามารถย้ายข้อมูลโครงการเดิมก่อนสร้างโครงการใหม่ได้: ' + (migRes && migRes.message ? migRes.message : '') };
    }
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const sheet = getSheet(CONFIG.SHEETS.PROJECTS);
    const headers = ensureSheetHeaders(sheet, CONFIG.PROJECT_HEADERS);
    const existingData = sheet.getDataRange().getValues();
    const idCol = headers.indexOf('ProjectId');
    const orderCol = headers.indexOf('DisplayOrder');

    let maxNum = 0;
    let maxOrder = 0;
    for (let i = 1; i < existingData.length; i++) {
      const existingId = String(existingData[i][idCol] || '').trim();
      const match = existingId.match(/^PRJ-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10) || 0;
        if (num > maxNum) maxNum = num;
      }
      if (orderCol !== -1) {
        const ord = parseInt(existingData[i][orderCol], 10) || 0;
        if (ord > maxOrder) maxOrder = ord;
      }
    }

    const newProjectId = 'PRJ-' + String(maxNum + 1).padStart(3, '0');
    const now = new Date();
    const merged = {
      ...CONFIG.DEFAULT_SETTINGS,
      ...payload,
      ProjectId: newProjectId,
      ProjectName: projectName,
      ContactPhone: formatSheetTextValue(payload.ContactPhone || ''),
      ContactPhone2: formatSheetTextValue(payload.ContactPhone2 || ''),
      EventStatus: String(payload.EventStatus || 'OPEN').toUpperCase(),
      ActivityType: String(payload.ActivityType || 'BOTH').toUpperCase(),
      DonationChannelOnline: payload.DonationChannelOnline !== undefined ? String(payload.DonationChannelOnline) : 'true',
      DonationChannelOnsite: payload.DonationChannelOnsite !== undefined ? String(payload.DonationChannelOnsite) : 'true',
      GiftDonationEnabled: payload.GiftDonationEnabled !== undefined ? String(payload.GiftDonationEnabled) : 'false',
      IsPublic: parseBooleanFlag(payload.IsPublic, true),
      DisplayOrder: payload.DisplayOrder !== undefined && payload.DisplayOrder !== '' ? (parseInt(payload.DisplayOrder, 10) || (maxOrder + 1)) : (maxOrder + 1),
      CreatedAt: now,
      UpdatedAt: now
    };

    const row = headers.map(h => merged[h] !== undefined ? merged[h] : '');
    sheet.appendRow(row);
    SpreadsheetApp.flush();

    clearProjectCache(newProjectId);

    return {
      success: true,
      project: getProjectById(newProjectId),
      message: 'สร้างโครงการเรียบร้อย'
    };
  } catch (error) {
    console.error('createProject error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Admin API: แก้ไขข้อมูลโครงการ
 */
function updateProject(projectId, data, session) {
  requirePermission(session, 'projects.manage');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const pid = String(projectId || '').trim();
    if (!pid) {
      return { success: false, message: 'ไม่พบรหัสโครงการ' };
    }

    const ss = getSheets();
    const existingProjectSheet = ss.getSheetByName(CONFIG.SHEETS.PROJECTS);
    if ((!existingProjectSheet || existingProjectSheet.getLastRow() <= 1) && pid === getDefaultProjectId()) {
      const settingsSheet = getSheet(CONFIG.SHEETS.SETTINGS);
      const settingsData = settingsSheet.getDataRange().getValues();
      const keyRowMap = {};
      settingsData.forEach((row, idx) => {
        if (row[0]) keyRowMap[String(row[0]).trim()] = idx + 1;
      });

      const payload = data || {};
      Object.keys(payload).forEach(key => {
        if (key === 'ProjectId' || key === 'CreatedAt') return;
        if (!CONFIG.PROJECT_HEADERS.includes(key)) return;
        let value;
        if (key === 'ContactPhone' || key === 'ContactPhone2') {
          value = formatSheetTextValue(payload[key]);
        } else if (key === 'IsPublic') {
          value = parseBooleanFlag(payload[key], true);
        } else if (key === 'DisplayOrder') {
          const num = parseInt(payload[key], 10);
          value = isNaN(num) ? 1 : num;
        } else {
          value = payload[key];
        }
        if (keyRowMap[key]) {
          settingsSheet.getRange(keyRowMap[key], 2).setValue(value);
        } else {
          settingsSheet.appendRow([key, value]);
          keyRowMap[key] = settingsSheet.getLastRow();
        }
      });

      SpreadsheetApp.flush();
      clearAppCache(pid);

      return {
        success: true,
        project: getProjectById(pid),
        message: 'อัปเดตข้อมูลโครงการเรียบร้อย'
      };
    }

    const sheet = getSheet(CONFIG.SHEETS.PROJECTS);
    const headers = ensureSheetHeaders(sheet, CONFIG.PROJECT_HEADERS);
    const values = sheet.getDataRange().getValues();
    const idCol = headers.indexOf('ProjectId');

    let rowIndex = -1;
    let existingRow = null;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][idCol] || '').trim() === pid) {
        rowIndex = i + 1;
        existingRow = values[i];
        break;
      }
    }

    if (rowIndex === -1) {
      return { success: false, message: 'ไม่พบโครงการที่ระบุ' };
    }

    const existingObj = {};
    headers.forEach((h, idx) => {
      existingObj[h] = existingRow[idx];
    });

    const payload = data || {};
    const updatedObj = { ...existingObj };

    Object.keys(payload).forEach(key => {
      if (key === 'ProjectId' || key === 'CreatedAt') return;
      if (!headers.includes(key)) return;
      if (key === 'ContactPhone' || key === 'ContactPhone2') {
        updatedObj[key] = formatSheetTextValue(payload[key]);
      } else if (key === 'IsPublic') {
        updatedObj[key] = parseBooleanFlag(payload[key], true);
      } else if (key === 'DisplayOrder') {
        const num = parseInt(payload[key], 10);
        updatedObj[key] = isNaN(num) ? (existingObj.DisplayOrder || 999) : num;
      } else {
        updatedObj[key] = payload[key];
      }
    });

    updatedObj.ProjectId = pid;
    updatedObj.UpdatedAt = new Date();

    const row = headers.map(h => updatedObj[h] !== undefined ? updatedObj[h] : '');
    sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
    SpreadsheetApp.flush();

    clearProjectCache(pid);

    return {
      success: true,
      project: getProjectById(pid),
      message: 'อัปเดตข้อมูลโครงการเรียบร้อย'
    };
  } catch (error) {
    console.error('updateProject error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Admin API: ลบโครงการ (บล็อกหากมีรายการบริจาค >= 1 รายการ)
 */
function deleteProject(projectId, session) {
  requirePermission(session, 'projects.manage');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const pid = String(projectId || '').trim();
    if (!pid) {
      return { success: false, message: 'ไม่พบรหัสโครงการ' };
    }

    // ตรวจสอบรายการบริจาคของโครงการนี้
    const allDonations = readAllDonationsRaw();
    const projectDonationCount = allDonations.filter(d => d.ProjectId === pid).length;
    if (projectDonationCount >= 1) {
      return {
        success: false,
        message: `ไม่สามารถลบโครงการนี้ได้ เนื่องจากมีรายการบริจาคอยู่ในระบบแล้ว (${projectDonationCount} รายการ) กรุณาเปลี่ยนสถานะเป็นปิดรับ (CLOSED) หรือซ่อนจากหน้าแรกแทน`
      };
    }

    const ss = getSheets();
    const projectSheet = ss.getSheetByName(CONFIG.SHEETS.PROJECTS);
    if (!projectSheet || projectSheet.getLastRow() <= 1) {
      return { success: false, message: 'ไม่พบโครงการที่ระบุ' };
    }

    const values = projectSheet.getDataRange().getValues();
    const headers = values[0].map(h => String(h).trim());
    const idCol = headers.indexOf('ProjectId');

    let rowIndex = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][idCol] || '').trim() === pid) {
        rowIndex = i + 1;
        break;
      }
    }

    if (rowIndex === -1) {
      return { success: false, message: 'ไม่พบโครงการที่ระบุ' };
    }

    projectSheet.deleteRow(rowIndex);

    // ลบบัญชีธนาคารที่ผูกกับโครงการนี้ด้วย (ลบจากล่างขึ้นบน)
    const bankSheet = ss.getSheetByName(CONFIG.SHEETS.BANK_ACCOUNTS);
    if (bankSheet && bankSheet.getLastRow() > 1) {
      const bankValues = bankSheet.getDataRange().getValues();
      const bankHeaders = bankValues[0].map(h => String(h).trim());
      const bankPidCol = bankHeaders.indexOf('ProjectId');
      if (bankPidCol !== -1) {
        for (let i = bankValues.length - 1; i >= 1; i--) {
          if (String(bankValues[i][bankPidCol] || '').trim() === pid) {
            bankSheet.deleteRow(i + 1);
          }
        }
      }
    }

    SpreadsheetApp.flush();
    clearProjectCache(pid);

    return { success: true, message: 'ลบโครงการเรียบร้อย' };
  } catch (error) {
    console.error('deleteProject error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Admin API: ย้ายข้อมูลจาก Single-Project เข้าสู่ Multi-Project (Idempotent, Zero Data Loss)
 */
function migrateToMultiProject(session) {
  requirePermission(session, 'projects.manage');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    const ss = getSheets();
    const dateTag = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
    const backupsCreated = [];

    // 1. สำรองชีตหลัก (ข้ามหากมีชื่อสำรองวันนี้อยู่แล้ว)
    [CONFIG.SHEETS.SETTINGS, CONFIG.SHEETS.DONATIONS, CONFIG.SHEETS.BANK_ACCOUNTS].forEach(sheetName => {
      const src = ss.getSheetByName(sheetName);
      const backupName = `${sheetName}_backup_${dateTag}`;
      if (src && !ss.getSheetByName(backupName)) {
        const copy = src.copyTo(ss);
        copy.setName(backupName);
        backupsCreated.push(backupName);
      }
    });

    // 2. อ่าน Settings เดิมและสร้างแถว PRJ-001 ในชีต Projects (หากยังไม่มี)
    const legacySettings = getSystemSettings();
    const projectSheet = getSheet(CONFIG.SHEETS.PROJECTS);
    const projectHeaders = ensureSheetHeaders(projectSheet, CONFIG.PROJECT_HEADERS);
    const projectValues = projectSheet.getDataRange().getValues();
    const projIdCol = projectHeaders.indexOf('ProjectId');

    let hasPrj001 = false;
    for (let i = 1; i < projectValues.length; i++) {
      if (String(projectValues[i][projIdCol] || '').trim() === 'PRJ-001') {
        hasPrj001 = true;
        break;
      }
    }

    let createdDefaultProject = false;
    if (!hasPrj001) {
      const now = new Date();
      const prj001 = {
        ...CONFIG.DEFAULT_SETTINGS,
        ...legacySettings,
        ProjectId: 'PRJ-001',
        ContactPhone: formatSheetTextValue(legacySettings.ContactPhone || ''),
        ContactPhone2: formatSheetTextValue(legacySettings.ContactPhone2 || ''),
        IsPublic: parseBooleanFlag(legacySettings.IsPublic, true),
        DisplayOrder: 1,
        CreatedAt: now,
        UpdatedAt: now
      };
      const row = projectHeaders.map(h => prj001[h] !== undefined ? prj001[h] : '');
      projectSheet.appendRow(row);
      createdDefaultProject = true;
    }

    // 3. เติม ProjectId = 'PRJ-001' ใน Donations แบบ batch
    const donationSheet = getSheet(CONFIG.SHEETS.DONATIONS);
    const donationHeaders = ensureSheetHeaders(donationSheet, CONFIG.DONATION_HEADERS);
    const donationPidCol = donationHeaders.indexOf('ProjectId');
    let migratedDonations = 0;
    const donationLastRow = donationSheet.getLastRow();
    if (donationLastRow > 1 && donationPidCol !== -1) {
      const range = donationSheet.getRange(2, donationPidCol + 1, donationLastRow - 1, 1);
      const colValues = range.getValues();
      let changed = false;
      for (let i = 0; i < colValues.length; i++) {
        if (!String(colValues[i][0] || '').trim()) {
          colValues[i][0] = 'PRJ-001';
          migratedDonations++;
          changed = true;
        }
      }
      if (changed) {
        range.setValues(colValues);
      }
    }

    // 4. เติม ProjectId = 'PRJ-001' ใน BankAccounts แบบ batch
    const bankSheet = getSheet(CONFIG.SHEETS.BANK_ACCOUNTS);
    const bankHeaders = ensureSheetHeaders(bankSheet, CONFIG.BANK_HEADERS);
    const bankPidCol = bankHeaders.indexOf('ProjectId');
    let migratedBankAccounts = 0;
    const bankLastRow = bankSheet.getLastRow();
    if (bankLastRow > 1 && bankPidCol !== -1) {
      const range = bankSheet.getRange(2, bankPidCol + 1, bankLastRow - 1, 1);
      const colValues = range.getValues();
      let changed = false;
      for (let i = 0; i < colValues.length; i++) {
        if (!String(colValues[i][0] || '').trim()) {
          colValues[i][0] = 'PRJ-001';
          migratedBankAccounts++;
          changed = true;
        }
      }
      if (changed) {
        range.setValues(colValues);
      }
    }

    // 5. บันทึก System Settings metadata (ไม่ลบ key เดิมเพื่อรองรับ Rollback)
    const settingsSheet = getSheet(CONFIG.SHEETS.SETTINGS);
    const settingsData = settingsSheet.getDataRange().getValues();
    const keyRowMap = {};
    settingsData.forEach((row, index) => {
      if (row[0]) keyRowMap[String(row[0]).trim()] = index + 1;
    });
    const sysUpdates = {
      DefaultProjectId: 'PRJ-001',
      MigrationVersion: '2',
      DefaultDriveFolderId: legacySettings.DefaultDriveFolderId || legacySettings.DriveFolderId || ''
    };
    Object.keys(sysUpdates).forEach(key => {
      if (keyRowMap[key]) {
        settingsSheet.getRange(keyRowMap[key], 2).setValue(sysUpdates[key]);
      } else {
        settingsSheet.appendRow([key, sysUpdates[key]]);
      }
    });

    SpreadsheetApp.flush();
    clearAppCache('PRJ-001');

    return {
      success: true,
      message: `ย้ายข้อมูลเข้าสู่ Multi-Project เรียบร้อย (Donations: ${migratedDonations} รายการ, BankAccounts: ${migratedBankAccounts} บัญชี)`,
      createdDefaultProject,
      migratedDonations,
      migratedBankAccounts,
      backupsCreated
    };
  } catch (error) {
    console.error('migrateToMultiProject error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

// ===== SETTINGS FUNCTIONS =====

/**
 * ดึงค่า Settings ของโครงการที่ระบุ (merge กับ System CacheTTL)
 */
function getSettings(projectId, session) {
  try {
    const pid = (typeof projectId === 'string' && projectId.trim())
      ? projectId.trim()
      : getDefaultProjectId();

    const sys = getSystemSettings();
    const project = getProjectById(pid);
    if (project) {
      const result = {
        ...CONFIG.DEFAULT_SETTINGS,
        ...project,
        ProjectId: project.ProjectId || pid,
        CacheTTL: sys.CacheTTL || CONFIG.DEFAULT_SETTINGS.CacheTTL
      };
      delete result.AdminPassword;
      return result;
    }

    const fallback = {
      ...CONFIG.DEFAULT_SETTINGS,
      ...sys,
      ProjectId: pid
    };
    delete fallback.AdminPassword;
    return fallback;
  } catch (error) {
    console.error('getSettings error:', error);
    return { ...CONFIG.DEFAULT_SETTINGS, ProjectId: 'PRJ-001' };
  }
}

/**
 * บันทึก Settings ของโครงการที่ระบุ (และอัปเดต System Settings เช่น CacheTTL)
 */
function saveSettings(data, session) {
  requirePermission(session, 'settings.edit');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const payload = data || {};
    const pid = String(payload.ProjectId || payload.projectId || getDefaultProjectId()).trim();

    // อัปเดต System-level keys (CacheTTL, AdminPassword) ลงชีต Settings
    const systemKeys = ['CacheTTL', 'AdminPassword', 'DefaultDriveFolderId'];
    const settingsSheet = getSheet(CONFIG.SHEETS.SETTINGS);
    const settingsValues = settingsSheet.getDataRange().getValues();
    const keyRowMap = {};
    settingsValues.forEach((row, index) => {
      if (row[0]) keyRowMap[String(row[0]).trim()] = index + 1;
    });

    const ss = getSheets();
    const projectSheet = ss.getSheetByName(CONFIG.SHEETS.PROJECTS);
    let updatedInProjects = false;

    if (projectSheet && projectSheet.getLastRow() > 1) {
      const headers = ensureSheetHeaders(projectSheet, CONFIG.PROJECT_HEADERS);
      const values = projectSheet.getDataRange().getValues();
      const idCol = headers.indexOf('ProjectId');

      let rowIndex = -1;
      let existingRow = null;
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][idCol] || '').trim() === pid) {
          rowIndex = i + 1;
          existingRow = values[i];
          break;
        }
      }

      if (rowIndex !== -1) {
        const existingObj = {};
        headers.forEach((h, idx) => { existingObj[h] = existingRow[idx]; });
        const updatedObj = { ...existingObj };

        Object.keys(payload).forEach(key => {
          if (key === 'ProjectId' || key === 'CreatedAt') return;
          if (!headers.includes(key)) return;
          if (key === 'ContactPhone' || key === 'ContactPhone2') {
            updatedObj[key] = formatSheetTextValue(payload[key]);
          } else if (key === 'IsPublic') {
            updatedObj[key] = parseBooleanFlag(payload[key], true);
          } else {
            updatedObj[key] = payload[key];
          }
        });
        updatedObj.ProjectId = pid;
        updatedObj.UpdatedAt = new Date();

        const row = headers.map(h => updatedObj[h] !== undefined ? updatedObj[h] : '');
        projectSheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
        updatedInProjects = true;
      }

      // อัปเดต systemKeys ลงชีต Settings ด้วย
      systemKeys.forEach(key => {
        if (payload[key] !== undefined) {
          if (keyRowMap[key]) {
            settingsSheet.getRange(keyRowMap[key], 2).setValue(payload[key]);
          } else {
            settingsSheet.appendRow([key, payload[key]]);
          }
        }
      });
    }

    if (!updatedInProjects) {
      // Pre-migration fallback: เขียนลงชีต Settings เดิม
      Object.keys(payload).forEach(key => {
        if (key === 'ProjectId' || key === 'projectId') return;
        const value = (key === 'ContactPhone' || key === 'ContactPhone2')
          ? formatSheetTextValue(payload[key])
          : payload[key];
        const row = keyRowMap[key];
        if (row) {
          settingsSheet.getRange(row, 2).setValue(value);
        } else {
          settingsSheet.appendRow([key, value]);
        }
      });
    }

    clearAppCache(pid);
    SpreadsheetApp.flush();

    return {
      success: true,
      message: 'บันทึกการตั้งค่าเรียบร้อย',
      settings: getSettings(pid)
    };
  } catch (error) {
    console.error('saveSettings error:', error);
    return {
      success: false,
      message: error.message
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ดึง Drive Folder ID ของโครงการ (fallback ไป DefaultDriveFolderId ของระบบ)
 */
function getDriveFolderId(projectId) {
  const settings = getSettings(projectId);
  if (settings && settings.DriveFolderId) {
    return String(settings.DriveFolderId).trim();
  }
  const sys = getSystemSettings();
  return String(sys.DefaultDriveFolderId || sys.DriveFolderId || '').trim();
}

// ===== BANK ACCOUNTS FUNCTIONS =====

/**
 * ดึงรายการบัญชีธนาคาร (กรองตาม ProjectId)
 */
function getBankAccounts(projectId) {
  try {
    const defaultPid = getDefaultProjectId();
    const pid = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : defaultPid;
    const cacheKey = CACHE_KEYS.projectBanks(pid);
    const cached = getCache(cacheKey);
    if (cached) return cached;

    const sheet = getSheet(CONFIG.SHEETS.BANK_ACCOUNTS);
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) {
      setCache(cacheKey, []);
      return [];
    }
    
    const headers = data[0].map(h => String(h).trim());
    const accounts = data.slice(1).map(row => {
      const account = {};
      headers.forEach((header, index) => {
        account[header] = row[index];
      });
      account.ProjectId = String(account.ProjectId || defaultPid).trim() || defaultPid;
      // Add bank info
      const bankInfo = CONFIG.BANK_ICONS[account.BankCode] || CONFIG.BANK_ICONS.OTHER;
      account.BankDisplayName = bankInfo.name;
      account.BankColor = bankInfo.color;
      return account;
    }).filter(account => account.ID && account.ProjectId === pid);
    
    // Sort by DisplayOrder
    accounts.sort((a, b) => (a.DisplayOrder || 999) - (b.DisplayOrder || 999));
    
    setCache(cacheKey, accounts);
    return accounts;
  } catch (error) {
    console.error('getBankAccounts error:', error);
    return [];
  }
}

/**
 * ดึงเฉพาะบัญชีที่เปิดใช้งาน (กรองตาม ProjectId)
 */
function getActiveBankAccounts(projectId) {
  const accounts = getBankAccounts(projectId);
  return accounts.filter(account => 
    account.IsActive === true || 
    account.IsActive === 'TRUE' || 
    account.IsActive === 'true'
  );
}

/**
 * Helper: บันทึกเลขที่บัญชี/พร้อมเพย์เป็นข้อความ เพื่อไม่ให้ Google Sheets ตัดเลข 0 นำหน้า
 */
function formatSheetTextValue(val) {
  const str = String(val === undefined || val === null ? '' : val).trim();
  if (!str) return '';
  return str.startsWith("'") ? str : "'" + str;
}

/**
 * เพิ่มบัญชีธนาคาร
 */
function createBankAccount(data, session) {
  requirePermission(session, 'bank.edit');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSheet(CONFIG.SHEETS.BANK_ACCOUNTS);
    const id = generateUUID();
    const headers = ensureSheetHeaders(sheet, CONFIG.BANK_HEADERS);
    const pid = String((data && (data.ProjectId || data.projectId)) || getDefaultProjectId()).trim();
    
    // Generate QR URL based on type
    const qrCodeType = data.QRCodeType || 'none';
    let qrCodeUrl = String(data.QRCodeUrl || '').trim();
    const cleanPromptPay = String(data.PromptPayId || '').trim().replace(/^'/, '');
    
    // If auto mode and has PromptPayId, generate URL from promptpay.io
    if (qrCodeType === 'auto' && cleanPromptPay) {
      qrCodeUrl = `https://promptpay.io/${cleanPromptPay.replace(/-/g, '')}`;
    }
    
    const rowData = {
      ID: id,
      BankCode: String(data.BankCode || '').trim(),
      BankName: String(data.BankName || '').trim(),
      AccountNumber: formatSheetTextValue(data.AccountNumber),
      AccountName: String(data.AccountName || '').trim(),
      Branch: String(data.Branch || '').trim(),
      AccountType: data.AccountType || 'savings',
      IsActive: data.IsActive !== false && String(data.IsActive).toLowerCase() !== 'false',
      DisplayOrder: Number(data.DisplayOrder) || 999,
      PromptPayId: formatSheetTextValue(cleanPromptPay),
      QRCodeType: qrCodeType,
      QRCodeUrl: qrCodeUrl,
      ProjectId: pid
    };
    
    const row = headers.map(header => rowData[header] !== undefined ? rowData[header] : '');
    sheet.appendRow(row);
    
    // Invalidate caches
    clearProjectCache(pid);
    clearAppCache(pid);
    clearDashboardCache(pid);
    
    return { success: true, message: 'เพิ่มบัญชีธนาคารเรียบร้อย', id: id };
  } catch (error) {
    console.error('createBankAccount error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * แก้ไขบัญชีธนาคาร
 */
function updateBankAccount(id, data, session) {
  requirePermission(session, 'bank.edit');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSheet(CONFIG.SHEETS.BANK_ACCOUNTS);
    const headers = ensureSheetHeaders(sheet, CONFIG.BANK_HEADERS);
    const dataRange = sheet.getDataRange().getValues();
    if (dataRange.length <= 1) {
      return { success: false, message: 'ไม่พบบัญชีธนาคาร' };
    }
    
    const targetId = String(id || '').trim();
    let rowIndex = -1;
    let existingValues = null;
    for (let i = 1; i < dataRange.length; i++) {
      if (String(dataRange[i][0]).trim() === targetId) {
        rowIndex = i + 1;
        existingValues = dataRange[i];
        break;
      }
    }
    
    if (rowIndex === -1) {
      return { success: false, message: 'ไม่พบบัญชีธนาคาร' };
    }
    
    const existingObj = {};
    headers.forEach((h, idx) => {
      existingObj[h] = existingValues[idx];
    });
    
    // Generate QR URL based on type
    const qrCodeType = data.QRCodeType !== undefined ? (data.QRCodeType || 'none') : (existingObj.QRCodeType || 'none');
    let qrCodeUrl = data.QRCodeUrl !== undefined ? String(data.QRCodeUrl || '').trim() : String(existingObj.QRCodeUrl || '').trim();
    const rawPromptPay = data.PromptPayId !== undefined ? data.PromptPayId : existingObj.PromptPayId;
    const cleanPromptPay = String(rawPromptPay || '').trim().replace(/^'/, '');
    
    // If auto mode and has PromptPayId, generate URL from promptpay.io
    if (qrCodeType === 'auto' && cleanPromptPay) {
      qrCodeUrl = `https://promptpay.io/${cleanPromptPay.replace(/-/g, '')}`;
    }
    
    const isActive = data.IsActive !== undefined
      ? (data.IsActive === true || String(data.IsActive).toLowerCase() === 'true')
      : (existingObj.IsActive === true || String(existingObj.IsActive).toLowerCase() === 'true');
    
    const pid = String((data && (data.ProjectId || data.projectId)) || existingObj.ProjectId || getDefaultProjectId()).trim();
    const updatedObj = {
      ...existingObj,
      ID: existingObj.ID || targetId,
      BankCode: data.BankCode !== undefined ? String(data.BankCode || '').trim() : existingObj.BankCode,
      BankName: data.BankName !== undefined ? String(data.BankName || '').trim() : existingObj.BankName,
      AccountNumber: data.AccountNumber !== undefined ? formatSheetTextValue(data.AccountNumber) : formatSheetTextValue(existingObj.AccountNumber),
      AccountName: data.AccountName !== undefined ? String(data.AccountName || '').trim() : existingObj.AccountName,
      Branch: data.Branch !== undefined ? String(data.Branch || '').trim() : existingObj.Branch,
      AccountType: data.AccountType !== undefined ? (data.AccountType || 'savings') : (existingObj.AccountType || 'savings'),
      IsActive: isActive,
      DisplayOrder: data.DisplayOrder !== undefined ? (Number(data.DisplayOrder) || 999) : (Number(existingObj.DisplayOrder) || 999),
      PromptPayId: formatSheetTextValue(cleanPromptPay),
      QRCodeType: qrCodeType,
      QRCodeUrl: qrCodeUrl,
      ProjectId: pid
    };
    
    const row = headers.map(h => updatedObj[h] !== undefined ? updatedObj[h] : '');
    sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
    
    // Invalidate caches
    clearProjectCache(pid);
    clearAppCache(pid);
    clearDashboardCache(pid);
    
    return { success: true, message: 'แก้ไขบัญชีธนาคารเรียบร้อย' };
  } catch (error) {
    console.error('updateBankAccount error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ลบบัญชีธนาคาร
 */
function deleteBankAccount(id, session) {
  requirePermission(session, 'bank.edit');
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSheet(CONFIG.SHEETS.BANK_ACCOUNTS);
    const dataRange = sheet.getDataRange().getValues();
    if (dataRange.length <= 1) {
      return { success: false, message: 'ไม่พบบัญชีธนาคาร' };
    }
    const headers = dataRange[0].map(h => String(h).trim());
    const pidCol = headers.indexOf('ProjectId');
    
    let rowIndex = -1;
    let rowProjectId = getDefaultProjectId();
    for (let i = 1; i < dataRange.length; i++) {
      if (dataRange[i][0] === id) {
        rowIndex = i + 1;
        if (pidCol !== -1 && dataRange[i][pidCol]) {
          rowProjectId = String(dataRange[i][pidCol]).trim();
        }
        break;
      }
    }
    
    if (rowIndex === -1) {
      return { success: false, message: 'ไม่พบบัญชีธนาคาร' };
    }
    
    sheet.deleteRow(rowIndex);
    
    // Invalidate cache
    clearProjectCache(rowProjectId);
    clearAppCache(rowProjectId);
    
    return { success: true, message: 'ลบบัญชีธนาคารเรียบร้อย' };
  } catch (error) {
    console.error('deleteBankAccount error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

// ===== DONATIONS FUNCTIONS =====

/**
 * ตรวจสอบว่าควร Auto-approve รายการบริจาคหรือไม่
 * @param {Object} data - ข้อมูลการบริจาค
 * @returns {boolean} - true ถ้าควร auto-approve
 */
function shouldAutoApprove(data, projectId) {
  try {
    const pid = String(projectId || (data && (data.ProjectId || data.projectId)) || getDefaultProjectId()).trim();
    const settings = getSettings(pid);
    
    // Helper function to check boolean-like values
    const isTruthy = (val) => val === true || val === 'true' || val === 'on' || val === '1';
    const isGift = String(data.PaymentMethod || '').toUpperCase() === 'GIFT' || String(data.SupportMode || '').toUpperCase() === 'GIFT';
    
    // ถ้าไม่เปิด Auto-approve → return false
    if (!isTruthy(settings.AutoApproveEnabled)) {
      return false;
    }
    
    // เงื่อนไข 1: อนุมัติทุกรายการ
    if (isTruthy(settings.AutoApproveAll)) {
      return true;
    }
    
    if (!isGift) {
      // เงื่อนไข 2: อนุมัติเฉพาะยอด ≤ X บาท
      const amount = parseFloat(data.Amount) || 0;
      const maxAmount = parseFloat(settings.AutoApproveAmount) || 0;
      if (maxAmount > 0 && amount <= maxAmount) {
        return true;
      }
      
      // เงื่อนไข 3: อนุมัติเมื่อแนบสลิป
      if (isTruthy(settings.AutoApproveWithSlip) && data.SlipUrl && data.SlipUrl.trim()) {
        return true;
      }
    }
    
    // เงื่อนไข 4: อนุมัติผู้บริจาคซ้ำ (เบอร์เดียวกัน)
    if (isTruthy(settings.AutoApproveReturning) && data.DonorPhone) {
      const phone = String(data.DonorPhone || '').trim();
      if (phone) {
        // ตรวจสอบว่าเบอร์นี้เคยบริจาคมาก่อนหรือไม่ (เฉพาะโครงการนี้)
        const existingDonations = getDonations({ projectId: pid });
        const isReturningDonor = existingDonations.some(d => {
          const existingPhone = String(d.DonorPhone || '').replace(/^'/, '').trim();
          return existingPhone === phone && (d.Status || '').toLowerCase() === 'approved';
        });
        if (isReturningDonor) {
          return true;
        }
      }
    }
    
    return false;
  } catch (error) {
    console.error('shouldAutoApprove error:', error);
    return false;
  }
}

/**
 * สร้างรายการบริจาคใหม่
 */
function createDonation(data) {
  const lock = LockService.getScriptLock();
  try {
    // รอ lock สูงสุด 10 วินาที
    lock.waitLock(10000);
    
    const explicitPid = String((data && (data.ProjectId || data.projectId)) || '').trim();
    const pid = explicitPid || getDefaultProjectId();
    const projectRecord = getProjectById(pid);
    if (!projectRecord) {
      throw new Error('ไม่พบโครงการที่ระบุ');
    }

    const settings = getSettings(pid);
    if (settings.DonationChannelOnline !== undefined && String(settings.DonationChannelOnline) === 'false') {
      throw new Error('ขออภัย โครงการนี้ปิดรับการบริจาคผ่านช่องทาง Online แล้ว');
    }
    const status = getEffectiveEventStatus(settings);
    if (status === 'CLOSED') {
      throw new Error('ขออภัย โครงการนี้ปิดรับการสนับสนุนแล้ว');
    }
    const isGift = String(data.PaymentMethod || '').toUpperCase() === 'GIFT' || String(data.SupportMode || '').toUpperCase() === 'GIFT';
    const giftDescription = isGift ? String(data.GiftDescription || '').trim() : '';
    const giftQuantity = isGift ? String(data.GiftQuantity || '').trim() : '';
    
    if (isGift) {
      if (settings.GiftDonationEnabled !== undefined && String(settings.GiftDonationEnabled) === 'false') {
        throw new Error('ขออภัย โครงการนี้ไม่ได้เปิดรับมอบของขวัญ');
      }
      if (!giftDescription) {
        throw new Error('กรุณาระบุรายละเอียดของขวัญ/สิ่งของ');
      }
    } else {
      const transferAmount = parseFloat(data.Amount);
      if (!isFinite(transferAmount) || transferAmount <= 0) {
        return { success: false, message: 'จำนวนเงินบริจาคต้องมากกว่า 0 บาท' };
      }
      if (!data.SlipUrl || !String(data.SlipUrl).trim()) {
        throw new Error('กรุณาอัปโหลดสลิปการโอนเงิน');
      }
    }
    
    let attendanceType = String(data.AttendanceType || '').trim();
    let contributionType = String(data.ContributionType || 'NEW').trim().toUpperCase();
    let previousDonationReference = String(data.PreviousDonationReference || '').trim();
    let donationPhase = 'EVENT_PERIOD';
    const activityType = String(settings.ActivityType || 'BOTH').toUpperCase();
    
    if (status === 'OPEN') {
      donationPhase = 'EVENT_PERIOD';
      if (activityType === 'NONE') {
        attendanceType = '-';
      } else if (activityType === 'ONSITE') {
        attendanceType = 'Onsite';
      } else if (activityType === 'ONLINE') {
        attendanceType = 'Online';
      } else {
        if (attendanceType !== 'Onsite' && attendanceType !== 'Online') {
          throw new Error('กรุณาเลือกการเข้าร่วมกิจกรรม: Onsite หรือ Online');
        }
      }
      contributionType = 'NEW';
      previousDonationReference = '';
    } else if (status === 'POST_EVENT') {
      donationPhase = 'POST_EVENT';
      attendanceType = 'PostEvent';
      if (contributionType !== 'NEW' && contributionType !== 'ADDITIONAL') {
        throw new Error('กรุณาเลือกลักษณะการสนับสนุน');
      }
      if (contributionType === 'NEW') {
        previousDonationReference = '';
      } else {
        if (previousDonationReference.length > 200) {
          previousDonationReference = previousDonationReference.substring(0, 200);
        }
      }
    }
    
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    
    // ตรวจสอบและอัปเดต Header ในชีตเพื่อป้องกันคอลัมน์ซ้ำ/เรียงผิด
    let lastCol = sheet.getLastColumn();
    let currentHeaders = [];
    if (lastCol > 0) {
      currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
    }
    const newHeadersToMigrate = CONFIG.DONATION_HEADERS;
    const missingHeaders = newHeadersToMigrate.filter(h => !currentHeaders.includes(h));
    if (missingHeaders.length > 0) {
      const finalHeaders = [...currentHeaders, ...missingHeaders];
      sheet.getRange(1, 1, 1, finalHeaders.length)
        .setValues([finalHeaders])
        .setFontWeight('bold')
        .setBackground('#F5A623')
        .setFontColor('#FFFFFF');
      currentHeaders = finalHeaders;
      SpreadsheetApp.flush();
    }
    
    const id = generateUUID();
    const timestamp = new Date();
    
    // Auto-populate BankCode and BankName if missing (transfer only)
    if (isGift) {
      data.BankCode = 'GIFT';
      data.BankName = 'มอบของขวัญ';
      data.PaymentMethod = 'GIFT';
      data.Amount = 0;
    } else {
      data.PaymentMethod = 'TRANSFER';
      if (!data.BankCode) {
        const activeAccounts = getActiveBankAccounts(pid);
        if (activeAccounts && activeAccounts.length > 0) {
          const defaultAccount = activeAccounts[0];
          data.BankCode = defaultAccount.BankCode || 'OTHER';
          data.BankName = defaultAccount.BankDisplayName || defaultAccount.BankName || '';
        }
      }
    }
    
    // Add apostrophe prefix to preserve leading zeros in phone numbers
    const donorPhone = data.DonorPhone ? "'" + data.DonorPhone.toString() : '';
    
    // ตรวจสอบ Auto-approve
    const autoApprove = shouldAutoApprove(data, pid);
    const donationStatus = autoApprove ? 'approved' : 'pending';
    const approvedBy = autoApprove ? 'Auto-Approved' : '';
    const approvedDate = autoApprove ? timestamp : '';
    
    const donationAmount = isGift ? 0 : (parseFloat(data.Amount) || 0);
    const donationName = data.DonorName || 'ไม่ประสงค์ออกนาม';
    const donationTransferDate = data.TransferDate || timestamp;
    const donationSlipFileId = String(data.SlipFileId || '').trim();

    // กันส่งรายการบริจาคซ้ำ (เฉพาะรายการที่ไม่ถูก rejected)
    const existingValues = sheet.getDataRange().getValues();
    if (existingValues.length > 1) {
      const tz = Session.getScriptTimeZone();
      const normDate = (val) => {
        if (!val) return '';
        if (val instanceof Date) return Utilities.formatDate(val, tz, 'yyyy-MM-dd HH:mm');
        const parsed = new Date(val);
        if (!isNaN(parsed.getTime())) return Utilities.formatDate(parsed, tz, 'yyyy-MM-dd HH:mm');
        return String(val).trim().replace('T', ' ').substring(0, 16);
      };
      const colPid = currentHeaders.indexOf('ProjectId');
      const colName = currentHeaders.indexOf('DonorName');
      const colAmount = currentHeaders.indexOf('Amount');
      const colDate = currentHeaders.indexOf('TransferDate');
      const colSlipId = currentHeaders.indexOf('SlipFileId');
      const colStatus = currentHeaders.indexOf('Status');
      const targetName = String(donationName).trim().toLowerCase();
      const targetDate = normDate(donationTransferDate);

      for (let i = 1; i < existingValues.length; i++) {
        const r = existingValues[i];
        const statusVal = colStatus !== -1 ? String(r[colStatus] || '').trim().toLowerCase() : '';
        if (statusVal === 'rejected') continue;
        const rowSlipId = colSlipId !== -1 ? String(r[colSlipId] || '').trim() : '';
        if (donationSlipFileId && rowSlipId && rowSlipId === donationSlipFileId) {
          return { success: false, message: 'พบรายการบริจาคที่ใช้หลักฐานซ้ำในระบบแล้ว (กรุณาตรวจสอบว่าไม่ได้ส่งซ้ำ)' };
        }
        const rowPid = colPid !== -1 ? String(r[colPid] || '').trim() : '';
        const rowName = colName !== -1 ? String(r[colName] || '').trim().toLowerCase() : '';
        const rowAmount = colAmount !== -1 ? (parseFloat(r[colAmount]) || 0) : 0;
        const rowDate = colDate !== -1 ? normDate(r[colDate]) : '';
        if (!isGift && rowPid === pid && rowName === targetName && rowAmount === donationAmount && targetDate && rowDate === targetDate) {
          return { success: false, message: 'พบรายการบริจาคที่ข้อมูลตรงกันในระบบแล้ว (กรุณาตรวจสอบว่าไม่ได้ส่งซ้ำ)' };
        }
      }
    }

    const donationData = {
      ID: id,
      Timestamp: timestamp,
      DonorName: donationName,
      DonorPhone: donorPhone,
      Amount: donationAmount,
      TransferDate: donationTransferDate,
      BankCode: data.BankCode || '',
      SlipFileId: donationSlipFileId,
      SlipUrl: data.SlipUrl || '',
      Status: donationStatus,
      ApprovedBy: approvedBy,
      ApprovedDate: approvedDate,
      Note: data.Note || '',
      Position: data.Position || '',
      Organization: data.Organization || '',
      AttendanceType: attendanceType,
      BankName: data.BankName || '',
      ContributionType: contributionType,
      PreviousDonationReference: previousDonationReference,
      DonationPhase: donationPhase,
      DonationChannel: 'ONLINE',
      PaymentMethod: isGift ? 'GIFT' : 'TRANSFER',
      GiftDescription: giftDescription,
      GiftQuantity: giftQuantity,
      ProjectId: pid
    };
    
    const row = currentHeaders.map(header => donationData[header] !== undefined ? donationData[header] : '');
    sheet.appendRow(row);
    
    // ลบ cache เพื่อให้ Dashboard โหลดข้อมูลใหม่
    clearDashboardCache(pid);
    
    const message = autoApprove 
      ? (isGift ? 'แจ้งมอบของขวัญเรียบร้อย อนุมัติอัตโนมัติ' : 'บริจาคเรียบร้อย อนุมัติอัตโนมัติ')
      : (isGift ? 'แจ้งมอบของขวัญเรียบร้อย รอการตรวจสอบ' : 'แจ้งโอนเงินบริจาคเรียบร้อย รอการตรวจสอบ');
    
    return { 
      success: true, 
      message: message, 
      id: id,
      autoApproved: autoApprove
    };
  } catch (error) {
    console.error('createDonation error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * สร้างรายการบริจาคหน้างาน (Onsite Donation) สำหรับ Admin
 */
function createOnsiteDonation(data, session) {
  requirePermission(session, 'donations.edit');
  
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const explicitPid = String((data && (data.ProjectId || data.projectId)) || '').trim();
    const pid = explicitPid || getDefaultProjectId();
    const projectRecord = getProjectById(pid);
    if (!projectRecord) {
      throw new Error('ไม่พบโครงการที่ระบุ');
    }
    const settings = getSettings(pid);
    if (settings.DonationChannelOnsite !== undefined && String(settings.DonationChannelOnsite) === 'false') {
      throw new Error('ขออภัย โครงการนี้ปิดรับการบริจาคผ่านช่องทาง Onsite แล้ว');
    }
    const status = getEffectiveEventStatus(settings);
    if (status === 'CLOSED') {
      throw new Error('ขออภัย โครงการนี้ปิดรับการสนับสนุนแล้ว');
    }
    
    const paymentMethod = String(data.PaymentMethod || 'CASH').toUpperCase();
    if (!['CASH', 'TRANSFER', 'QR', 'GIFT'].includes(paymentMethod)) {
      throw new Error('วิธีรับเงินไม่ถูกต้อง');
    }
    const isGift = paymentMethod === 'GIFT';
    const giftDescription = isGift ? String(data.GiftDescription || '').trim() : '';
    const giftQuantity = isGift ? String(data.GiftQuantity || '').trim() : '';
    
    if (!data.DonorName || !String(data.DonorName).trim()) {
      throw new Error('กรุณาระบุชื่อผู้บริจาค');
    }
    if (isGift) {
      if (settings.GiftDonationEnabled !== undefined && String(settings.GiftDonationEnabled) === 'false') {
        throw new Error('ขออภัย โครงการนี้ไม่ได้เปิดรับมอบของขวัญ');
      }
      if (!giftDescription) {
        throw new Error('กรุณาระบุรายละเอียดของขวัญ/สิ่งของ');
      }
    } else if (!data.Amount || parseFloat(data.Amount) <= 0) {
      throw new Error('กรุณาระบุจำนวนเงินบริจาค');
    }
    if (!data.TransferDate || isNaN(new Date(data.TransferDate).getTime())) {
      throw new Error('กรุณาระบุวันที่และเวลาบริจาค');
    }
    
    let bankCode = isGift ? 'GIFT' : (data.BankCode || (paymentMethod === 'CASH' ? 'CASH' : 'OTHER'));
    let bankName = isGift ? 'มอบของขวัญ' : (data.BankName || (paymentMethod === 'CASH' ? 'เงินสด' : ''));
    
    if ((paymentMethod === 'TRANSFER' || paymentMethod === 'QR') && (!data.BankCode || data.BankCode === 'CASH')) {
      const activeAccounts = getActiveBankAccounts(pid);
      if (activeAccounts && activeAccounts.length > 0) {
        bankCode = activeAccounts[0].BankCode || 'OTHER';
        bankName = activeAccounts[0].BankDisplayName || activeAccounts[0].BankName || '';
      }
    }
    
    const activityType = String(settings.ActivityType || 'BOTH').toUpperCase();
    let attendanceType = String(data.AttendanceType || '').trim();
    if (status === 'POST_EVENT') {
      attendanceType = 'PostEvent';
    } else {
      if (activityType === 'NONE') {
        attendanceType = '-';
      } else if (activityType === 'ONSITE') {
        attendanceType = 'Onsite';
      } else if (activityType === 'ONLINE') {
        attendanceType = 'Online';
      } else {
        if (attendanceType !== 'Onsite' && attendanceType !== 'Online') {
          attendanceType = 'Onsite';
        }
      }
    }
    
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    let lastCol = sheet.getLastColumn();
    let currentHeaders = [];
    if (lastCol > 0) {
      currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
    }
    const newHeadersToMigrate = CONFIG.DONATION_HEADERS;
    const missingHeaders = newHeadersToMigrate.filter(h => !currentHeaders.includes(h));
    if (missingHeaders.length > 0) {
      const finalHeaders = [...currentHeaders, ...missingHeaders];
      sheet.getRange(1, 1, 1, finalHeaders.length)
        .setValues([finalHeaders])
        .setFontWeight('bold')
        .setBackground('#F5A623')
        .setFontColor('#FFFFFF');
      currentHeaders = finalHeaders;
      SpreadsheetApp.flush();
    }
    
    const id = generateUUID();
    const timestamp = new Date();
    const donorPhone = data.DonorPhone ? "'" + data.DonorPhone.toString() : '';
    const adminUser = (session && session.username) ? session.username : 'Admin Onsite';
    
    const donationData = {
      ID: id,
      Timestamp: timestamp,
      DonorName: String(data.DonorName).trim(),
      DonorPhone: donorPhone,
      Amount: isGift ? 0 : (parseFloat(data.Amount) || 0),
      TransferDate: data.TransferDate || timestamp,
      BankCode: bankCode,
      SlipFileId: data.SlipFileId || '',
      SlipUrl: data.SlipUrl || '',
      Status: 'approved',
      ApprovedBy: adminUser,
      ApprovedDate: timestamp,
      Note: data.Note || (isGift ? 'บันทึกมอบของขวัญหน้างาน (Onsite)' : 'บันทึกบริจาคหน้างาน (Onsite)'),
      Position: String(data.Position || '').trim(),
      Organization: String(data.Organization || '').trim(),
      AttendanceType: attendanceType,
      BankName: bankName,
      ContributionType: data.ContributionType || 'NEW',
      PreviousDonationReference: data.PreviousDonationReference || '',
      DonationPhase: status === 'POST_EVENT' ? 'POST_EVENT' : 'EVENT_PERIOD',
      DonationChannel: 'ONSITE',
      PaymentMethod: paymentMethod,
      GiftDescription: giftDescription,
      GiftQuantity: giftQuantity,
      ProjectId: pid
    };
    
    const row = currentHeaders.map(header => donationData[header] !== undefined ? donationData[header] : '');
    sheet.appendRow(row);
    
    clearDashboardCache(pid);
    return { success: true, message: 'บันทึกบริจาคหน้างานเรียบร้อย', id: id };
  } catch (error) {
    console.error('createOnsiteDonation error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ดึงรายการบริจาค (รองรับ filter.projectId)
 */
function getDonations(filter = {}, session) {
  try {
    const safeFilter = (filter && typeof filter === 'object' && !filter.sessionToken) ? filter : {};
    const defaultPid = getDefaultProjectId();
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) return [];
    
    const headers = data[0].map(h => String(h).trim());
    let donations = data.slice(1).map(row => {
      const donation = {};
      headers.forEach((header, index) => {
        let value = row[index];
        // Convert Date objects to ISO string for proper serialization
        if (value instanceof Date) {
          value = value.toISOString();
        }
        donation[header] = value;
      });
      
      // Fallback for old data
      donation.ProjectId = String(donation.ProjectId || defaultPid).trim() || defaultPid;
      if (donation.ContributionType === undefined || donation.ContributionType === '') {
        donation.ContributionType = 'NEW';
      }
      if (donation.PreviousDonationReference === undefined || donation.PreviousDonationReference === '') {
        donation.PreviousDonationReference = '';
      }
      if (donation.DonationPhase === undefined || donation.DonationPhase === '') {
        const attType = String(donation.AttendanceType || '').trim();
        if (attType === 'Onsite' || attType === 'Online') {
          donation.DonationPhase = 'EVENT_PERIOD';
        } else if (attType === 'PostEvent') {
          donation.DonationPhase = 'POST_EVENT';
        } else {
          donation.DonationPhase = 'EVENT_PERIOD';
        }
      }
      if (donation.DonationChannel === undefined || donation.DonationChannel === '') {
        donation.DonationChannel = 'ONLINE';
      }
      if (donation.PaymentMethod === undefined || donation.PaymentMethod === '') {
        donation.PaymentMethod = donation.BankCode === 'CASH' ? 'CASH' : 'TRANSFER';
      }
      
      // Format dates
      donation.TimestampFormatted = formatThaiDate(donation.Timestamp);
      donation.TransferDateFormatted = formatThaiDate(donation.TransferDate);
      // Add bank info
      const bankInfo = CONFIG.BANK_ICONS[donation.BankCode] || CONFIG.BANK_ICONS.OTHER;
      donation.BankDisplayName = donation.BankCode === 'CASH'
        ? (donation.BankName || 'เงินสด')
        : ((donation.BankCode === 'OTHER' && donation.BankName) ? donation.BankName : bankInfo.name);
      donation.BankColor = bankInfo.color;
      return donation;
    }).filter(d => d.ID); // Filter out empty rows
    
    // Apply projectId filter
    const targetPid = String(safeFilter.projectId || safeFilter.ProjectId || '').trim();
    if (targetPid) {
      donations = donations.filter(d => d.ProjectId === targetPid);
    }

    // Apply filters
    if (safeFilter.status) {
      donations = donations.filter(d => d.Status === safeFilter.status);
    }
    
    if (safeFilter.contributionType) {
      donations = donations.filter(d => d.ContributionType === safeFilter.contributionType);
    }
    
    if (safeFilter.donationPhase) {
      donations = donations.filter(d => d.DonationPhase === safeFilter.donationPhase);
    }
    
    if (safeFilter.search) {
      const searchLower = String(safeFilter.search).toLowerCase();
      donations = donations.filter(d => 
        (d.DonorName || '').toLowerCase().includes(searchLower) ||
        String(d.DonorPhone || '').includes(safeFilter.search) ||
        (d.ID || '').toLowerCase().includes(searchLower)
      );
    }
    
    // Sort by timestamp (newest first)
    donations.sort((a, b) => new Date(b.Timestamp) - new Date(a.Timestamp));
    
    // Pagination
    if (safeFilter.page && safeFilter.limit) {
      const start = (safeFilter.page - 1) * safeFilter.limit;
      const end = start + safeFilter.limit;
      return {
        data: donations.slice(start, end),
        total: donations.length,
        page: safeFilter.page,
        totalPages: Math.ceil(donations.length / safeFilter.limit)
      };
    }
    
    return donations;
  } catch (error) {
    console.error('getDonations error:', error);
    return [];
  }
}

/**
 * ดึงรายการบริจาคตาม ID
 */
function getDonation(id) {
  try {
    const donations = getDonations();
    return donations.find(d => d.ID === id) || null;
  } catch (error) {
    console.error('getDonation error:', error);
    return null;
  }
}

/**
 * แก้ไขรายการบริจาค (Header-based mapping เพื่อไม่ตัดคอลัมน์ท้ายตารางรวมถึง ProjectId)
 */
function updateDonation(id, data) {
  const lock = LockService.getScriptLock();
  try {
    // รอ lock สูงสุด 10 วินาที
    lock.waitLock(10000);
    
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    const dataRange = sheet.getDataRange().getValues();
    if (dataRange.length <= 1) {
      return { success: false, message: 'ไม่พบรายการบริจาค' };
    }
    
    const headers = dataRange[0].map(h => String(h).trim());
    let rowIndex = -1;
    for (let i = 1; i < dataRange.length; i++) {
      if (dataRange[i][0] === id) {
        rowIndex = i + 1;
        break;
      }
    }
    
    if (rowIndex === -1) {
      return { success: false, message: 'ไม่พบรายการบริจาค' };
    }
    
    const existingRow = dataRange[rowIndex - 1];
    const existingObj = {};
    headers.forEach((h, idx) => {
      existingObj[h] = existingRow[idx];
    });
    
    const payload = data || {};
    const updatedObj = { ...existingObj };
    Object.keys(payload).forEach(key => {
      if (key === 'ID' || key === 'Timestamp') return;
      if (!headers.includes(key)) return;
      if (payload[key] === undefined) return;
      if (key === 'Amount') {
        const parsed = parseFloat(payload.Amount);
        updatedObj.Amount = isNaN(parsed) ? existingObj.Amount : parsed;
      } else {
        updatedObj[key] = payload[key];
      }
    });
    updatedObj.ID = existingObj.ID || id;
    
    const row = headers.map(h => updatedObj[h] !== undefined ? updatedObj[h] : '');
    sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
    
    // ลบ cache เพื่อให้ Dashboard โหลดข้อมูลใหม่
    const pid = String(updatedObj.ProjectId || getDefaultProjectId()).trim();
    clearDashboardCache(pid);
    
    return { success: true, message: 'แก้ไขรายการบริจาคเรียบร้อย' };
  } catch (error) {
    console.error('updateDonation error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ลบรายการบริจาค
 */
function deleteDonation(id, session) {
  requirePermission(session, 'donations.delete');
  const lock = LockService.getScriptLock();
  try {
    // รอ lock สูงสุด 10 วินาที
    lock.waitLock(10000);
    
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    const dataRange = sheet.getDataRange().getValues();
    if (dataRange.length <= 1) {
      return { success: false, message: 'ไม่พบรายการบริจาค' };
    }
    const headers = dataRange[0].map(h => String(h).trim());
    const pidCol = headers.indexOf('ProjectId');
    
    let rowIndex = -1;
    let rowProjectId = getDefaultProjectId();
    for (let i = 1; i < dataRange.length; i++) {
      if (dataRange[i][0] === id) {
        rowIndex = i + 1;
        if (pidCol !== -1 && dataRange[i][pidCol]) {
          rowProjectId = String(dataRange[i][pidCol]).trim();
        }
        break;
      }
    }
    
    if (rowIndex === -1) {
      return { success: false, message: 'ไม่พบรายการบริจาค' };
    }
    
    sheet.deleteRow(rowIndex);
    
    // ลบ cache เพื่อให้ Dashboard โหลดข้อมูลใหม่
    clearDashboardCache(rowProjectId);
    
    return { success: true, message: 'ลบรายการบริจาคเรียบร้อย' };
  } catch (error) {
    console.error('deleteDonation error:', error);
    return { success: false, message: error.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * อนุมัติรายการบริจาค
 */
function approveDonation(id, sessionOrName) {
  requirePermission(sessionOrName, 'donations.approve');
  const approverName = sessionOrName.displayName || sessionOrName.username || 'Admin';
  try {
    return updateDonation(id, {
      Status: 'approved',
      ApprovedBy: approverName,
      ApprovedDate: new Date()
    });
  } catch (error) {
    console.error('approveDonation error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * ปฏิเสธรายการบริจาค
 */
function rejectDonation(id, note = '', sessionOrName) {
  requirePermission(sessionOrName, 'donations.reject');
  const approverName = sessionOrName.displayName || sessionOrName.username || 'Admin';
  try {
    return updateDonation(id, {
      Status: 'rejected',
      ApprovedBy: approverName,
      ApprovedDate: new Date(),
      Note: note
    });
  } catch (error) {
    console.error('rejectDonation error:', error);
    return { success: false, message: error.message };
  }
}

// ===== DASHBOARD FUNCTIONS =====

/**
 * ดึงข้อมูล Dashboard ทั้งหมดในครั้งเดียว (รวม 4 APIs)
 * ใช้ CacheService เพื่อเพิ่มประสิทธิภาพ
 */
function getDashboardDataAll(projectId, session) {
  try {
    const defaultPid = getDefaultProjectId();
    const pid = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : defaultPid;
    const cacheKey = CACHE_KEYS.projectDashboard(pid);

    // ตรวจสอบ cache ก่อน
    const cached = getCache(cacheKey);
    if (cached) {
      return cached;
    }
    
    // อ่าน Sheet เพียง 1 ครั้ง
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    const data = sheet.getDataRange().getValues();
    const settings = getSettings(pid);
    
    // แปลงข้อมูลเป็น donations array
    let donations = [];
    if (data.length > 1) {
      const headers = data[0].map(h => String(h).trim());
      donations = data.slice(1).map(row => {
        const donation = {};
        headers.forEach((header, index) => {
          let value = row[index];
          if (value instanceof Date) {
            value = value.toISOString();
          }
          donation[header] = value;
        });
        donation.ProjectId = String(donation.ProjectId || defaultPid).trim() || defaultPid;
        
        // Fallback for old data
        if (donation.ContributionType === undefined || donation.ContributionType === '') {
          donation.ContributionType = 'NEW';
        }
        if (donation.PreviousDonationReference === undefined || donation.PreviousDonationReference === '') {
          donation.PreviousDonationReference = '';
        }
        if (donation.DonationPhase === undefined || donation.DonationPhase === '') {
          const attType = String(donation.AttendanceType || '').trim();
          if (attType === 'Onsite' || attType === 'Online') {
            donation.DonationPhase = 'EVENT_PERIOD';
          } else if (attType === 'PostEvent') {
            donation.DonationPhase = 'POST_EVENT';
          } else {
            donation.DonationPhase = 'EVENT_PERIOD';
          }
        }

        donation.TimestampFormatted = formatThaiDate(donation.Timestamp);
        donation.TransferDateFormatted = formatThaiDate(donation.TransferDate);
        const bankInfo = CONFIG.BANK_ICONS[donation.BankCode] || CONFIG.BANK_ICONS.OTHER;
        donation.BankDisplayName = bankInfo.name;
        donation.BankColor = bankInfo.color;
        return donation;
      }).filter(d => d.ID && d.ProjectId === pid);
      
      donations.sort((a, b) => new Date(b.Timestamp) - new Date(a.Timestamp));
    }
    
    const approvedDonations = donations.filter(d => (d.Status || '').toLowerCase() === 'approved');
    const pendingDonations = donations.filter(d => (d.Status || '').toLowerCase() === 'pending');
    
    // ===== คำนวณ Stats =====
    const totalAmount = approvedDonations.reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
    const targetAmount = parseFloat(String(settings.TargetAmount || '').replace(/,/g, '')) || 0;
    const openingBalance = parseFloat(String(settings.OpeningBalance || '').replace(/,/g, '')) || 0;
    const projectTotalAmount = totalAmount + openingBalance;
    
    const eventPeriodAmount = approvedDonations
      .filter(d => d.DonationPhase === 'EVENT_PERIOD')
      .reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
      
    const postEventAmount = approvedDonations
      .filter(d => d.DonationPhase === 'POST_EVENT')
      .reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
      
    const additionalCount = approvedDonations
      .filter(d => d.ContributionType === 'ADDITIONAL')
      .length;
    
    const donorKeys = approvedDonations.map(d => {
      const phone = String(d.DonorPhone || '').trim();
      if (phone) return 'phone:' + phone;
      const name = String(d.DonorName || '').trim();
      if (name && name !== 'ไม่ประสงค์ออกนาม') return 'name:' + name;
      return 'id:' + d.ID;
    });
    const uniqueDonors = new Set(donorKeys).size;
    
    const moneyDonations = approvedDonations.filter(d => String(d.PaymentMethod || '').toUpperCase() !== 'GIFT' && (parseFloat(d.Amount) || 0) > 0);
    const averageAmount = moneyDonations.length > 0 ? totalAmount / moneyDonations.length : 0;
    const progress = targetAmount > 0 ? Math.min((projectTotalAmount / targetAmount) * 100, 100) : 0;
    
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    
    const lastMonthTotal = approvedDonations.filter(d => {
      const date = new Date(d.Timestamp);
      return date >= lastMonth && date < thisMonthStart;
    }).reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
    
    const thisMonthTotal = approvedDonations.filter(d => {
      return new Date(d.Timestamp) >= thisMonthStart;
    }).reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
    
    const growthPercent = lastMonthTotal > 0 ? ((thisMonthTotal - lastMonthTotal) / lastMonthTotal) * 100 : 0;
    
    const stats = {
      totalAmount,
      openingBalance,
      projectTotalAmount,
      totalDonors: uniqueDonors,
      pendingCount: pendingDonations.length,
      averageAmount: Math.round(averageAmount),
      targetAmount,
      progress: Math.round(progress * 10) / 10,
      growthPercent: Math.round(growthPercent),
      remainingAmount: Math.max(0, targetAmount - projectTotalAmount),
      eventPeriodAmount,
      postEventAmount,
      additionalCount
    };
    
    // ===== คำนวณ Chart Data (7 วัน) =====
    const thaiDays = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];
    const labels = [];
    const chartValues = [];
    
    for (let i = 6; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      date.setHours(0, 0, 0, 0);
      
      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);
      
      const dayTotal = approvedDonations.filter(d => {
        const dDate = new Date(d.Timestamp);
        return dDate >= date && dDate < nextDate;
      }).reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
      
      labels.push(thaiDays[date.getDay()]);
      chartValues.push(dayTotal);
    }
    
    const chartData = { labels, data: chartValues };
    
    // ===== Recent Donations (5 รายการ) =====
    const recentDonations = donations.slice(0, 5);
    
    // ===== Top Donors (5 คน) =====
    const donorMap = {};
    approvedDonations.forEach(d => {
      const key = String(d.DonorPhone || '').trim() || String(d.DonorName || '').trim() || 'anonymous';
      if (!donorMap[key]) {
        donorMap[key] = {
          name: d.DonorName || 'ไม่ประสงค์ออกนาม',
          phone: d.DonorPhone,
          total: 0,
          count: 0,
          lastDonation: d.Timestamp
        };
      }
      donorMap[key].total += parseFloat(d.Amount) || 0;
      donorMap[key].count++;
      if (new Date(d.Timestamp) > new Date(donorMap[key].lastDonation)) {
        donorMap[key].lastDonation = d.Timestamp;
      }
    });
    
    const topDonors = Object.values(donorMap)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
      .map(donor => ({
        ...donor,
        lastDonationFormatted: formatThaiDate(donor.lastDonation)
      }));
    
    // รวมผลลัพธ์
    const result = {
      stats,
      chartData,
      recentDonations,
      topDonors
    };
    
    // บันทึก cache
    setCache(cacheKey, result);
    
    return result;
  } catch (error) {
    console.error('getDashboardDataAll error:', error);
    return {
      stats: { totalAmount: 0, totalDonors: 0, pendingCount: 0, averageAmount: 0, targetAmount: 0, progress: 0, growthPercent: 0, remainingAmount: 0 },
      chartData: { labels: [], data: [] },
      recentDonations: [],
      topDonors: []
    };
  }
}

/**
 * สถิติสำหรับ Dashboard
 */
function getDashboardStats(projectId, session) {
  try {
    const pid = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : getDefaultProjectId();
    const donations = getDonations({ projectId: pid });
    const approvedDonations = donations.filter(d => (d.Status || '').toLowerCase() === 'approved');
    const pendingDonations = donations.filter(d => (d.Status || '').toLowerCase() === 'pending');
    const settings = getSettings(pid);
    
    const totalAmount = approvedDonations.reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
    const targetAmount = parseFloat(String(settings.TargetAmount || '').replace(/,/g, '')) || 0;
    const openingBalance = parseFloat(String(settings.OpeningBalance || '').replace(/,/g, '')) || 0;
    const projectTotalAmount = totalAmount + openingBalance;
    
    const eventPeriodAmount = approvedDonations
      .filter(d => d.DonationPhase === 'EVENT_PERIOD')
      .reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
      
    const postEventAmount = approvedDonations
      .filter(d => d.DonationPhase === 'POST_EVENT')
      .reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
      
    const additionalCount = approvedDonations
      .filter(d => d.ContributionType === 'ADDITIONAL')
      .length;
    
    // Calculate unique donors - use ID as fallback to count anonymous donors separately
    const donorKeys = approvedDonations.map(d => {
      // If has phone, use phone as key (แปลงเป็น string ก่อน)
      const phone = String(d.DonorPhone || '').trim();
      if (phone) {
        return 'phone:' + phone;
      }
      // If has name, use name as key (แปลงเป็น string ก่อน)
      const name = String(d.DonorName || '').trim();
      if (name && name !== 'ไม่ประสงค์ออกนาม') {
        return 'name:' + name;
      }
      // Anonymous or empty - use donation ID as unique key
      return 'id:' + d.ID;
    });
    const uniqueDonors = new Set(donorKeys).size;
    
    // Calculate average (exclude gift items)
    const moneyDonations = approvedDonations.filter(d => String(d.PaymentMethod || '').toUpperCase() !== 'GIFT' && (parseFloat(d.Amount) || 0) > 0);
    const averageAmount = moneyDonations.length > 0 
      ? totalAmount / moneyDonations.length 
      : 0;
    
    // Calculate progress
    const progress = targetAmount > 0 
      ? Math.min((projectTotalAmount / targetAmount) * 100, 100) 
      : 0;
    
    // Calculate growth (compare with last month)
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    
    const lastMonthDonations = approvedDonations.filter(d => {
      const date = new Date(d.Timestamp);
      return date >= lastMonth && date < thisMonthStart;
    });
    
    const thisMonthDonations = approvedDonations.filter(d => {
      const date = new Date(d.Timestamp);
      return date >= thisMonthStart;
    });
    
    const lastMonthTotal = lastMonthDonations.reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
    const thisMonthTotal = thisMonthDonations.reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
    
    const growthPercent = lastMonthTotal > 0 
      ? ((thisMonthTotal - lastMonthTotal) / lastMonthTotal) * 100 
      : 0;
    
    return {
      totalAmount,
      openingBalance,
      projectTotalAmount,
      totalDonors: uniqueDonors,
      pendingCount: pendingDonations.length,
      averageAmount: Math.round(averageAmount),
      targetAmount,
      progress: Math.round(progress * 10) / 10,
      growthPercent: Math.round(growthPercent),
      remainingAmount: Math.max(0, targetAmount - projectTotalAmount),
      eventPeriodAmount,
      postEventAmount,
      additionalCount
    };
  } catch (error) {
    console.error('getDashboardStats error:', error);
    return {
      totalAmount: 0,
      totalDonors: 0,
      pendingCount: 0,
      averageAmount: 0,
      targetAmount: 0,
      progress: 0,
      growthPercent: 0,
      remainingAmount: 0
    };
  }
}

/**
 * ข้อมูลสำหรับกราฟ
 */
function getChartData(days = 7, projectId, session) {
  try {
    const pid = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : getDefaultProjectId();
    const donations = getDonations({ projectId: pid });
    const approvedDonations = donations.filter(d => (d.Status || '').toLowerCase() === 'approved');
    
    const now = new Date();
    const labels = [];
    const data = [];
    
    const thaiDays = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];
    
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      date.setHours(0, 0, 0, 0);
      
      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);
      
      const dayDonations = approvedDonations.filter(d => {
        const dDate = new Date(d.Timestamp);
        return dDate >= date && dDate < nextDate;
      });
      
      const dayTotal = dayDonations.reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
      
      labels.push(thaiDays[date.getDay()]);
      data.push(dayTotal);
    }
    
    return { labels, data };
  } catch (error) {
    console.error('getChartData error:', error);
    return { labels: [], data: [] };
  }
}

/**
 * รายการล่าสุด
 */
function getRecentDonations(limit = 5, projectId, session) {
  try {
    const pid = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : getDefaultProjectId();
    const donations = getDonations({ projectId: pid });
    return donations.slice(0, limit);
  } catch (error) {
    console.error('getRecentDonations error:', error);
    return [];
  }
}

/**
 * ผู้บริจาคยอดเยี่ยม
 */
function getTopDonors(limit = 5, projectId, session) {
  try {
    const pid = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : getDefaultProjectId();
    const donations = getDonations({ projectId: pid });
    const approvedDonations = donations.filter(d => (d.Status || '').toLowerCase() === 'approved');
    
    // Group by donor
    const donorMap = {};
    approvedDonations.forEach(d => {
      const key = String(d.DonorPhone || '').trim() || String(d.DonorName || '').trim() || 'anonymous';
      if (!donorMap[key]) {
        donorMap[key] = {
          name: d.DonorName || 'ไม่ประสงค์ออกนาม',
          phone: d.DonorPhone,
          total: 0,
          count: 0,
          lastDonation: d.Timestamp
        };
      }
      donorMap[key].total += parseFloat(d.Amount) || 0;
      donorMap[key].count++;
      if (new Date(d.Timestamp) > new Date(donorMap[key].lastDonation)) {
        donorMap[key].lastDonation = d.Timestamp;
      }
    });
    
    // Sort by total amount and format dates
    const topDonors = Object.values(donorMap)
      .sort((a, b) => b.total - a.total)
      .slice(0, limit)
      .map(donor => ({
        ...donor,
        lastDonationFormatted: formatThaiDate(donor.lastDonation)
      }));
    
    return topDonors;
  } catch (error) {
    console.error('getTopDonors error:', error);
    return [];
  }
}

// ===== FILE UPLOAD FUNCTIONS =====

/**
 * Get OAuth Token for file upload
 */
function getOAuthToken() {
  return ScriptApp.getOAuthToken();
}

/**
 * Get folder for uploads
 */
function getUploadFolder(projectId) {
  try {
    const folderId = getDriveFolderId(projectId);
    
    if (folderId) {
      try {
        return DriveApp.getFolderById(folderId);
      } catch (e) {
        console.warn('Folder not found, using root');
      }
    }
    
    // Use root folder if no folder specified
    return DriveApp.getRootFolder();
  } catch (error) {
    console.error('getUploadFolder error:', error);
    return DriveApp.getRootFolder();
  }
}

/**
 * Save file from base64
 */
function saveFileFromBase64(base64Data, fileName, mimeType, projectId, skipClosedCheck, isPublicAsset) {
  try {
    const pid = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : getDefaultProjectId();
    if (!skipClosedCheck) {
      const settings = getSettings(pid);
      if (getEffectiveEventStatus(settings) === 'CLOSED') {
        throw new Error('ขออภัย โครงการนี้ปิดรับการสนับสนุนแล้ว');
      }
    }
    if (!['image/jpeg', 'image/png'].includes(mimeType)) {
      throw new Error('รองรับเฉพาะไฟล์ JPG หรือ PNG');
    }
    const base64Content = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
    const decodedBytes = Utilities.base64Decode(base64Content);
    if (decodedBytes.length > 5 * 1024 * 1024) {
      throw new Error('ขนาดไฟล์ต้องไม่เกิน 5MB');
    }
    const folder = getUploadFolder(pid);
    const blob = Utilities.newBlob(
      decodedBytes,
      mimeType,
      fileName || 'evidence.png'
    );
    
    const file = folder.createFile(blob);
    // สลิป/หลักฐานการบริจาคไม่เปิดสาธารณะตาม PDPA เปิดเฉพาะ asset หน้าโครงการ
    if (isPublicAsset === true) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
    
    return {
      success: true,
      fileId: file.getId(),
      fileUrl: `https://lh3.googleusercontent.com/d/${file.getId()}`
    };
  } catch (error) {
    console.error('saveFileFromBase64 error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Upload project cover image from base64
 */
function uploadProjectCover(base64Data, mimeType, projectId, session) {
  // รองรับทั้ง signature (base64, mimeType, projectId, session) และ legacy (base64, mimeType, session)
  let pid = projectId;
  let sess = session;
  if (pid && typeof pid === 'object' && pid.sessionToken && !sess) {
    sess = pid;
    pid = '';
  }
  requirePermission(sess, 'settings.edit');
  return saveFileFromBase64(base64Data, 'project_cover_' + Date.now(), mimeType || 'image/jpeg', pid, true, true);
}

function extractDriveFileId(fileIdOrUrl) {
  const raw = String(fileIdOrUrl || '').trim();
  if (!raw) return '';
  const patterns = [
    /googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/,
    /\/file\/d\/([a-zA-Z0-9_-]+)/,
    /[?&]id=([a-zA-Z0-9_-]+)/
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = raw.match(patterns[i]);
    if (m && m[1]) return m[1];
  }
  return /^[a-zA-Z0-9_-]{10,}$/.test(raw) ? raw : '';
}

function getSlipImage(fileIdOrUrl, session) {
  try {
    requirePermission(session, 'slip.view');
    const fileId = extractDriveFileId(fileIdOrUrl);
    if (!fileId) {
      return { success: false, message: 'ไม่พบรหัสไฟล์หลักฐาน' };
    }
    const file = DriveApp.getFileById(fileId);
    const blob = file.getBlob();
    const mimeType = blob.getContentType() || 'image/jpeg';
    return {
      success: true,
      dataUrl: `data:${mimeType};base64,${Utilities.base64Encode(blob.getBytes())}`
    };
  } catch (error) {
    console.error('getSlipImage error:', error);
    return { success: false, message: error.message || 'ไม่สามารถโหลดหลักฐานได้' };
  }
}

function revokePublicAccessOnExistingSlips(session) {
  try {
    requirePermission(session, 'settings.edit');
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    const values = sheet.getDataRange().getValues();
    if (values.length <= 1) return { success: true, updated: 0, skipped: 0, errors: [] };
    const headers = values[0].map(h => String(h).trim());
    const slipIdCol = headers.indexOf('SlipFileId');
    const slipUrlCol = headers.indexOf('SlipUrl');
    const seen = {};
    let updated = 0;
    let skipped = 0;
    const errors = [];
    for (let i = 1; i < values.length; i++) {
      const fid = extractDriveFileId(
        (slipIdCol !== -1 && values[i][slipIdCol]) || (slipUrlCol !== -1 && values[i][slipUrlCol]) || ''
      );
      if (!fid || seen[fid]) {
        skipped++;
        continue;
      }
      seen[fid] = true;
      try {
        DriveApp.getFileById(fid).setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
        updated++;
      } catch (e) {
        errors.push({ fileId: fid, message: e.message });
      }
    }
    return { success: true, updated: updated, skipped: skipped, errors: errors };
  } catch (error) {
    console.error('revokePublicAccessOnExistingSlips error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Get resumable upload URL for large files
 */
function getResumableUploadUrl(fileName, mimeType, fileSize) {
  try {
    const folder = getUploadFolder();
    const token = ScriptApp.getOAuthToken();
    
    const metadata = {
      name: fileName,
      parents: [folder.getId()]
    };
    
    const url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable';
    
    const response = UrlFetchApp.fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': fileSize
      },
      payload: JSON.stringify(metadata),
      muteHttpExceptions: true
    });
    
    if (response.getResponseCode() === 200) {
      const uploadUrl = response.getHeaders()['Location'] || response.getHeaders()['location'];
      return {
        success: true,
        uploadUrl: uploadUrl,
        token: token
      };
    } else {
      return { 
        success: false, 
        message: 'Failed to get upload URL: ' + response.getContentText() 
      };
    }
  } catch (error) {
    console.error('getResumableUploadUrl error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Set file sharing after upload
 */
function setFileSharing(fileId) {
  try {
    const file = DriveApp.getFileById(fileId);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    
    return {
      success: true,
      fileId: fileId,
      fileUrl: `https://lh3.googleusercontent.com/d/${fileId}`
    };
  } catch (error) {
    console.error('setFileSharing error:', error);
    return { success: false, message: error.message };
  }
}

// ===== AUTHENTICATION =====

const rolePermissions = {
  admin: [
    'dashboard',
    'projects.view', 'projects.manage',
    'donations.view', 'donations.edit', 'donations.approve', 'donations.reject', 'donations.delete',
    'slip.view', 'slip.verify',
    'report.export', 'report.pdf', 'report.excel',
    'settings.view', 'settings.edit',
    'bank.edit',
    'users.manage'
  ],
  staff: [
    'dashboard',
    'projects.view',
    'donations.view', 'donations.edit', 'donations.approve', 'donations.reject',
    'slip.view', 'slip.verify',
    'report.export', 'report.pdf', 'report.excel'
  ]
};

function getRolePermissions(role) {
  const normRole = String(role || '').toLowerCase();
  return rolePermissions[normRole] || [];
}

function hasPermission(session, permission) {
  if (!session || !session.sessionToken) {
    return false;
  }
  
  try {
    const cache = CacheService.getScriptCache();
    const cachedSessionStr = cache.get(session.sessionToken);
    if (!cachedSessionStr) {
      return false;
    }
    
    const cachedSession = JSON.parse(cachedSessionStr);
    if (cachedSession.username !== session.username || cachedSession.role !== session.role) {
      return false;
    }
    
    const permissions = getRolePermissions(cachedSession.role);
    return permissions.includes(permission);
  } catch (error) {
    console.error('hasPermission error:', error);
    return false;
  }
}

function requirePermission(session, permission) {
  if (!hasPermission(session, permission)) {
    throw new Error('คุณไม่มีสิทธิ์เข้าถึงหรือดำเนินการในส่วนนี้ (Unauthorized)');
  }
}

function logoutUser(session) {
  const sessionToken = String(session?.sessionToken || '').trim();
  if (!sessionToken) {
    return { success: false, message: 'ไม่พบเซสชัน' };
  }

  try {
    CacheService.getScriptCache().remove(sessionToken);
    return { success: true };
  } catch (error) {
    console.error('logoutUser error:', error);
    return { success: false, message: error.message };
  }
}

function loginUser(username, password) {
  try {
    const targetUser = String(username || 'admin').trim();
    const targetPass = String(password || '').trim();
    
    if (!targetPass) {
      return { success: false, message: 'กรุณากรอกรหัสผ่าน' };
    }
    
    const sheet = getSheet(CONFIG.SHEETS.USERS);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    
    const usernameCol = headers.indexOf('Username');
    const passwordCol = headers.indexOf('Password');
    const isActiveCol = headers.indexOf('IsActive');
    const displayNameCol = headers.indexOf('DisplayName');
    const roleCol = headers.indexOf('Role');
    const lastLoginCol = headers.indexOf('LastLogin');
    
    let userFoundRow = -1;
    let userData = null;
    
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][usernameCol]).trim().toLowerCase() === targetUser.toLowerCase()) {
        userFoundRow = i + 1;
        userData = values[i];
        break;
      }
    }
    
    if (userFoundRow !== -1 && userData) {
      const isActive = String(userData[isActiveCol]).toUpperCase() === 'TRUE' || userData[isActiveCol] === true;
      if (!isActive) {
        return { success: false, message: 'บัญชีนี้ถูกปิดใช้งาน' };
      }
      
      const correctPassword = String(userData[passwordCol]).trim();
      if (isPasswordMatch(targetPass, correctPassword)) {
        // Zero-lockout: อัปเกรดรหัสผ่าน plaintext เดิมเป็น sha256 เมื่อ login สำเร็จ
        if (!correctPassword.startsWith('sha256:')) {
          sheet.getRange(userFoundRow, passwordCol + 1).setValue('sha256:' + hashPassword(targetPass));
        }
        // อัปเดตเวลาเข้าใช้งานล่าสุด
        const now = new Date();
        sheet.getRange(userFoundRow, lastLoginCol + 1).setValue(now);
        SpreadsheetApp.flush();
        
        const sessionToken = generateUUID();
        const session = {
          username: String(userData[usernameCol]).trim(),
          displayName: String(userData[displayNameCol]).trim(),
          role: String(userData[roleCol]).trim(),
          permissions: getRolePermissions(String(userData[roleCol]).trim()),
          loginAt: now.toISOString(),
          sessionToken: sessionToken
        };
        
        const cache = CacheService.getScriptCache();
        cache.put(sessionToken, JSON.stringify(session), 21600); // 6 ชั่วโมง
        
        return { success: true, session: session, message: 'เข้าสู่ระบบสำเร็จ' };
      }
    }
    
    return { success: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
  } catch (error) {
    console.error('loginUser error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * ตรวจสอบรหัสผ่าน Admin (Legacy Wrapper)
 */
function verifyAdminPassword(password) {
  try {
    const loginResult = loginUser('admin', password);
    if (loginResult.success) {
      return { success: true, message: 'เข้าสู่ระบบสำเร็จ', session: loginResult.session };
    } else {
      return { success: false, message: loginResult.message };
    }
  } catch (error) {
    console.error('verifyAdminPassword error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Hash password (SHA-256)
 */
function hashPassword(password) {
  const rawHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password);
  return rawHash.map(byte => {
    const hex = (byte < 0 ? byte + 256 : byte).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function isPasswordMatch(plain, stored) {
  const raw = String(stored || '');
  if (raw.startsWith('sha256:')) {
    return ('sha256:' + hashPassword(String(plain || ''))) === raw;
  }
  return String(plain || '') === raw;
}

/**
 * ดึงรายการผู้ใช้ทั้งหมด (ตรวจสอบสิทธิ์ users.manage)
 */
function getUsers(session) {
  try {
    requirePermission(session, 'users.manage');
    const sheet = getSheet(CONFIG.SHEETS.USERS);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    const users = [];
    
    for (let i = 1; i < values.length; i++) {
      const user = {};
      headers.forEach((header, index) => {
        if (header === 'Password') return;
        let val = values[i][index];
        if (val instanceof Date) {
          val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
        }
        user[header] = val;
      });
      users.push(user);
    }
    
    return { success: true, users: users };
  } catch (error) {
    console.error('getUsers error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * สร้างหรือแก้ไขข้อมูลผู้ใช้ (ตรวจสอบสิทธิ์ users.manage)
 */
function saveUser(user, session) {
  const lock = LockService.getScriptLock();
  try {
    requirePermission(session, 'users.manage');
    lock.waitLock(10000);
    
    const targetUser = user || {};
    const targetId = String(targetUser.UserID || '').trim();
    const username = String(targetUser.Username || '').trim();
    const password = String(targetUser.Password || '').trim();
    const role = String(targetUser.Role || 'staff').trim();
    const displayName = String(targetUser.DisplayName || '').trim();
    const isActive = targetUser.IsActive === true || String(targetUser.IsActive).toUpperCase() === 'TRUE';
    const note = String(targetUser.Note || '').trim();
    
    if (!username || !displayName || (!targetId && !password)) {
      return { success: false, message: 'กรุณากรอกข้อมูล Username, Password และ DisplayName ให้ครบถ้วน' };
    }
    
    const sheet = getSheet(CONFIG.SHEETS.USERS);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    
    const idCol = headers.indexOf('UserID');
    const usernameCol = headers.indexOf('Username');
    const displayNameCol = headers.indexOf('DisplayName');
    const passwordCol = headers.indexOf('Password');
    const roleCol = headers.indexOf('Role');
    const isActiveCol = headers.indexOf('IsActive');
    const createdAtCol = headers.indexOf('CreatedAt');
    const updatedAtCol = headers.indexOf('UpdatedAt');
    const noteCol = headers.indexOf('Note');
    
    let foundRowIndex = -1;
    
    // ตรวจสอบ Username ซ้ำ
    for (let i = 1; i < values.length; i++) {
      const rowId = String(values[i][idCol]).trim();
      const rowUsername = String(values[i][usernameCol]).trim().toLowerCase();
      
      if (rowUsername === username.toLowerCase() && rowId !== targetId) {
        return { success: false, message: 'มีชื่อผู้ใช้นี้ (Username) อยู่ในระบบแล้ว' };
      }
      
      if (rowId === targetId && targetId !== '') {
        foundRowIndex = i + 1;
      }
    }
    
    const now = new Date();
    if (foundRowIndex !== -1) {
      // อัปเดตข้อมูลผู้ใช้งานเดิม
      sheet.getRange(foundRowIndex, displayNameCol + 1).setValue(displayName);
      if (password) {
        sheet.getRange(foundRowIndex, passwordCol + 1).setValue('sha256:' + hashPassword(password));
      }
      sheet.getRange(foundRowIndex, roleCol + 1).setValue(role);
      sheet.getRange(foundRowIndex, isActiveCol + 1).setValue(isActive);
      sheet.getRange(foundRowIndex, updatedAtCol + 1).setValue(now);
      sheet.getRange(foundRowIndex, noteCol + 1).setValue(note);
    } else {
      // คำนวณหา UserID ใหม่ (U00X)
      let maxNum = 0;
      for (let i = 1; i < values.length; i++) {
        const rowId = String(values[i][idCol]).trim();
        if (rowId.startsWith('U')) {
          const num = parseInt(rowId.substring(1)) || 0;
          if (num > maxNum) maxNum = num;
        }
      }
      const nextId = 'U' + String(maxNum + 1).padStart(3, '0');
      const hashedPassword = 'sha256:' + hashPassword(password);
      
      // เพิ่มแถวผู้ใช้งานใหม่
      const newRow = [];
      headers.forEach(header => {
        if (header === 'UserID') newRow.push(nextId);
        else if (header === 'Username') newRow.push(username);
        else if (header === 'DisplayName') newRow.push(displayName);
        else if (header === 'Password') newRow.push(hashedPassword);
        else if (header === 'Role') newRow.push(role);
        else if (header === 'IsActive') newRow.push(isActive);
        else if (header === 'LastLogin') newRow.push('');
        else if (header === 'CreatedAt') newRow.push(now);
        else if (header === 'UpdatedAt') newRow.push(now);
        else if (header === 'Note') newRow.push(note);
        else newRow.push('');
      });
      sheet.appendRow(newRow);
    }
    
    SpreadsheetApp.flush();
    return { success: true, message: 'บันทึกข้อมูลผู้ใช้งานเรียบร้อย' };
  } catch (error) {
    console.error('saveUser error:', error);
    return { success: false, message: error.message };
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

/**
 * ลบผู้ใช้ (ตรวจสอบสิทธิ์ users.manage และป้องกันการลบตัวเอง)
 */
function deleteUser(userId, session) {
  const lock = LockService.getScriptLock();
  try {
    requirePermission(session, 'users.manage');
    lock.waitLock(10000);
    const targetId = String(userId || '').trim();
    
    if (!targetId) {
      return { success: false, message: 'ไม่พบ ID ผู้ใช้งานที่ต้องการลบ' };
    }
    
    const sheet = getSheet(CONFIG.SHEETS.USERS);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    
    const idCol = headers.indexOf('UserID');
    const usernameCol = headers.indexOf('Username');
    
    let foundRowIndex = -1;
    let targetUsername = '';
    
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][idCol]).trim() === targetId) {
        foundRowIndex = i + 1;
        targetUsername = String(values[i][usernameCol]).trim();
        break;
      }
    }
    
    if (foundRowIndex === -1) {
      return { success: false, message: 'ไม่พบข้อมูลผู้ใช้งานนี้ในระบบ' };
    }
    
    // ป้องกันการลบตัวเอง
    if (session && session.username && session.username.toLowerCase() === targetUsername.toLowerCase()) {
      return { success: false, message: 'ไม่สามารถลบบัญชีผู้ใช้งานของตัวเองที่กำลังใช้งานอยู่ได้' };
    }
    
    sheet.deleteRow(foundRowIndex);
    SpreadsheetApp.flush();
    
    return { success: true, message: 'ลบผู้ใช้งานเรียบร้อย' };
  } catch (error) {
    console.error('deleteUser error:', error);
    return { success: false, message: error.message };
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

// ===== PUBLIC API =====

/**
 * คำนวณ EventStatus จริงโดยคำนวณจาก EndDate และ AutoUpdateEventStatus
 */
function getEffectiveEventStatus(settings) {
  if (!settings) settings = getSettings();
  const eventStatus = settings.EventStatus || 'OPEN';
  if (eventStatus === 'CLOSED') return 'CLOSED';
  
  const isAuto = settings.AutoUpdateEventStatus === true || settings.AutoUpdateEventStatus === 'true';
  if (isAuto && settings.EndDate) {
    try {
      const parts = settings.EndDate.split('-');
      if (parts.length === 3) {
        // นับถึง 23:59:59 ใน Timezone ของระบบ
        const endDateTime = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 23, 59, 59, 999);
        return new Date() > endDateTime ? 'POST_EVENT' : 'OPEN';
      }
    } catch (e) {
      console.error('getEffectiveEventStatus parse EndDate error:', e);
    }
  }
  return eventStatus;
}

/**
 * Get public project info for landing page
 */
function getPublicProjectInfo(projectId) {
  try {
    const explicitId = (typeof projectId === 'string' && projectId.trim()) ? projectId.trim() : '';
    const pid = explicitId || getDefaultProjectId();

    const cacheKey = CACHE_KEYS.projectPublic(pid);
    const cached = getCache(cacheKey);
    if (cached) return cached;

    const projectRecord = getProjectById(pid);
    if (!projectRecord) {
      if (explicitId) {
        return { notFound: true };
      }
      return null;
    }

    const settings = getSettings(pid);
    const stats = getDashboardStats(pid);
    const bankAccounts = getActiveBankAccounts(pid);
    const recentDonors = getRecentDonations(200, pid);
    
    const result = {
      project: {
        projectId: pid,
        ProjectId: pid,
        name: settings.ProjectName || 'โครงการบริจาค',
        description: settings.ProjectDescription || '',
        type: settings.ProjectType || '',
        tags: settings.Tags || '',
        coverUrl: settings.ProjectCoverUrl || '',
        sidebarTitle: settings.SidebarTitle || '',
        startDate: settings.StartDate || '',
        endDate: settings.EndDate || '',
        contactPerson: settings.ContactPerson || '',
        contactPhone: settings.ContactPhone || '',
        contactPhone2: settings.ContactPhone2 || '',
        contactEmail: settings.ContactEmail || '',
        effectiveEventStatus: getEffectiveEventStatus(settings),
        ActivityType: settings.ActivityType || 'BOTH',
        DonationChannelOnline: settings.DonationChannelOnline !== undefined ? String(settings.DonationChannelOnline) : 'true',
        DonationChannelOnsite: settings.DonationChannelOnsite !== undefined ? String(settings.DonationChannelOnsite) : 'true',
        GiftDonationEnabled: settings.GiftDonationEnabled !== undefined ? String(settings.GiftDonationEnabled) : 'true',
        IsPublic: parseBooleanFlag(settings.IsPublic, true)
      },
      stats: {
        totalAmount: stats.totalAmount,
        openingBalance: stats.openingBalance,
        projectTotalAmount: stats.projectTotalAmount,
        targetAmount: stats.targetAmount,
        remainingAmount: stats.remainingAmount,
        progress: stats.progress,
        totalDonors: stats.totalDonors
      },
      bankAccounts: bankAccounts,
      recentDonors: recentDonors
        .filter(d => (d.Status || '').toLowerCase() === 'approved')
        .slice(0, 200)
        .map(d => ({
          name: d.DonorName || 'ไม่ประสงค์ออกนาม',
          amount: d.Amount,
          date: d.TimestampFormatted,
          paymentMethod: d.PaymentMethod || 'TRANSFER',
          giftDescription: d.GiftDescription || '',
          giftQuantity: d.GiftQuantity || ''
        }))
    };

    setCache(cacheKey, result);
    return result;
  } catch (error) {
    console.error('getPublicProjectInfo error:', error);
    return null;
  }
}

/**
 * Get bank icons config
 */
function getBankIcons() {
  return CONFIG.BANK_ICONS;
}

/**
 * DEBUG: ตรวจสอบข้อมูล donations
 * เรียกใช้ใน Script Editor: เลือก debugDonations แล้วกด Run
 */
function debugDonations() {
  const donations = getDonations();
  console.log('Total donations:', donations.length);
  
  donations.forEach((d, i) => {
    console.log(`[${i}] ID: ${d.ID}, Status: "${d.Status}", Amount: ${d.Amount}, Name: ${d.DonorName}`);
  });
  
  const approved = donations.filter(d => (d.Status || '').toLowerCase() === 'approved');
  console.log('Approved donations:', approved.length);
  
  const totalAmount = approved.reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
  console.log('Total amount:', totalAmount);
  
  return {
    totalDonations: donations.length,
    approvedCount: approved.length,
    totalAmount: totalAmount,
    statuses: donations.map(d => d.Status)
  };
}

/**
 * FIX: แก้ไขเบอร์โทรศัพท์เก่าให้มี ' นำหน้า
 * เรียกใช้ใน Script Editor: เลือก fixPhoneNumbers แล้วกด Run
 * 
 * ฟังก์ชันนี้จะ:
 * 1. อ่านข้อมูลทั้งหมดจาก Donations sheet
 * 2. หาคอลัมน์ DonorPhone
 * 3. เพิ่ม ' นำหน้าถ้ายังไม่มี
 * 4. บันทึกกลับลง Sheet
 */
function fixPhoneNumbers() {
  try {
    const sheet = getSheet(CONFIG.SHEETS.DONATIONS);
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) {
      console.log('No data to fix');
      return { success: true, message: 'ไม่มีข้อมูลที่ต้องแก้ไข', fixed: 0 };
    }
    
    const headers = data[0];
    const phoneColIndex = headers.indexOf('DonorPhone');
    
    if (phoneColIndex === -1) {
      console.log('DonorPhone column not found');
      return { success: false, message: 'ไม่พบคอลัมน์ DonorPhone' };
    }
    
    let fixedCount = 0;
    
    // Loop through each row (skip header)
    for (let i = 1; i < data.length; i++) {
      let phone = data[i][phoneColIndex];
      
      // Skip if empty
      if (!phone) continue;
      
      // Convert to string
      let phoneStr = String(phone);
      
      // Check if already has apostrophe prefix
      if (phoneStr.startsWith("'")) {
        console.log(`Row ${i + 1}: Already has prefix: ${phoneStr}`);
        continue;
      }
      
      // Add apostrophe prefix
      const newPhone = "'" + phoneStr;
      
      // Update the cell (column is 1-indexed)
      sheet.getRange(i + 1, phoneColIndex + 1).setValue(newPhone);
      
      console.log(`Row ${i + 1}: Fixed ${phoneStr} -> ${newPhone}`);
      fixedCount++;
    }
    
    console.log(`Fixed ${fixedCount} phone numbers`);
    
    return { 
      success: true, 
      message: `แก้ไขเบอร์โทรศัพท์เรียบร้อย ${fixedCount} รายการ`,
      fixed: fixedCount
    };
  } catch (error) {
    console.error('fixPhoneNumbers error:', error);
    return { success: false, message: error.message };
  }
}

/**
 * TEST: ทดสอบระบบ Auto-approve
 * เรียกใช้ใน Script Editor: เลือก testAutoApprove แล้วกด Run
 */
function testAutoApprove() {
  const settings = getSettings();
  
  console.log('=== Auto-Approve Settings ===');
  console.log('AutoApproveEnabled:', settings.AutoApproveEnabled);
  console.log('AutoApproveAll:', settings.AutoApproveAll);
  console.log('AutoApproveAmount:', settings.AutoApproveAmount);
  console.log('AutoApproveWithSlip:', settings.AutoApproveWithSlip);
  console.log('AutoApproveReturning:', settings.AutoApproveReturning);
  
  // ทดสอบกับข้อมูลจำลอง
  const testData = {
    Amount: 100,
    SlipUrl: '',
    DonorPhone: '0812345678'
  };
  
  console.log('\n=== Test Data ===');
  console.log('Amount:', testData.Amount);
  console.log('SlipUrl:', testData.SlipUrl);
  console.log('DonorPhone:', testData.DonorPhone);
  
  const result = shouldAutoApprove(testData);
  console.log('\n=== Result ===');
  console.log('Should Auto-approve:', result);
  
  return {
    settings: {
      AutoApproveEnabled: settings.AutoApproveEnabled,
      AutoApproveAll: settings.AutoApproveAll,
      AutoApproveAmount: settings.AutoApproveAmount,
      AutoApproveWithSlip: settings.AutoApproveWithSlip,
      AutoApproveReturning: settings.AutoApproveReturning
    },
    testData: testData,
    result: result
  };
}

/**
 * ดึงข้อมูลสรุปผู้บริจาค (Task 2)
 */
function getDonorsSummary(filter = {}, session) {
  try {
    const safeFilter = (filter && typeof filter === 'object' && !filter.sessionToken) ? filter : {};
    const targetPid = String(safeFilter.projectId || safeFilter.ProjectId || '').trim();
    const donations = getDonations(targetPid ? { projectId: targetPid } : {});
    const approvedOnly = donations.filter(d => (d.Status || '').toLowerCase() === 'approved');
    
    const donorGroups = {};
    approvedOnly.forEach(d => {
      const phone = String(d.DonorPhone || '').replace(/^'/, '').trim();
      const name = String(d.DonorName || '').trim();
      const key = phone ? ('phone:' + phone) : ('name:' + name);
      
      if (!donorGroups[key]) {
        donorGroups[key] = {
          name: name || 'ไม่ประสงค์ออกนาม',
          phone: phone,
          count: 0,
          totalAmount: 0,
          lastDonationDate: d.Timestamp,
          donations: []
        };
      }
      
      donorGroups[key].count++;
      donorGroups[key].totalAmount += parseFloat(d.Amount) || 0;
      donorGroups[key].donations.push({
        id: d.ID,
        timestamp: d.Timestamp,
        timestampFormatted: d.TimestampFormatted,
        amount: d.Amount,
        bankDisplayName: d.BankDisplayName,
        bankColor: d.BankColor,
        slipUrl: d.SlipUrl,
        status: d.Status,
        note: d.Note
      });
      
      if (new Date(d.Timestamp) > new Date(donorGroups[key].lastDonationDate)) {
        donorGroups[key].lastDonationDate = d.Timestamp;
      }
    });
    
    let donors = Object.values(donorGroups);
    
    donors.forEach(donor => {
      donor.lastDonationDateFormatted = formatThaiDate(donor.lastDonationDate);
      donor.donations.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    });
    
    // Apply search filter
    if (safeFilter.search) {
      const searchLower = String(safeFilter.search).toLowerCase();
      donors = donors.filter(d => 
        d.name.toLowerCase().includes(searchLower) ||
        d.phone.includes(searchLower)
      );
    }
    
    // Apply tab filters
    if (safeFilter.type === 'returning') {
      donors = donors.filter(d => d.count > 1);
    }
    
    // Apply sorting
    if (safeFilter.type === 'top') {
      donors.sort((a, b) => b.totalAmount - a.totalAmount);
    } else if (safeFilter.type === 'recent') {
      donors.sort((a, b) => new Date(b.lastDonationDate) - new Date(a.lastDonationDate));
    } else {
      // Default: recent
      donors.sort((a, b) => new Date(b.lastDonationDate) - new Date(a.lastDonationDate));
    }
    
    return donors;
  } catch (error) {
    console.error('getDonorsSummary error:', error);
    return [];
  }
}

/**
 * ฟังก์ชันสำหรับรัน Unit Test ระบบเพื่อตรวจเช็คการทำงานของ flow ข้อมูลและการล้าง Cache
 */
function runAppTests() {
  console.log('=== เริ่มต้นการทดสอบระบบ (Sync Fix Unit Tests) ===');
  
  // 1. สำรองข้อมูล Settings ปัจจุบัน
  console.log('1. กำลังสำรองข้อมูล Settings ปัจจุบัน...');
  let originalSettings = null;
  try {
    originalSettings = getSettings();
    console.log('   - สำรองข้อมูล Settings สำเร็จ');
  } catch (e) {
    console.error('   - เกิดข้อผิดพลาดในการสำรองข้อมูล:', e);
    return;
  }
  
  try {
    // 2. ทดสอบการล้าง Cache
    console.log('2. ทดสอบการล้าง Cache (clearAppCache)...');
    clearAppCache();
    console.log('   - เรียกใช้งาน clearAppCache() สำเร็จโดยไม่มีข้อผิดพลาด');
    
    // 3. ทดสอบบันทึก Settings แบบปลอดภัย (ไม่เคลียร์ชีต)
    console.log('3. ทดสอบการบันทึก Settings (saveSettings)...');
    const testData = {
      ProjectName: 'โครงการทดสอบระบบอัตโนมัติ',
      ProjectDescription: 'รายละเอียดสำหรับการทดสอบระบบ',
      TargetAmount: '1,500,000', // ทดสอบการจัดการลูกน้ำ
      Tags: '#TestTag',
      ProjectCoverUrl: 'https://images.unsplash.com/photo-test'
    };
    
    const saveResult = saveSettings(testData);
    if (!saveResult.success) {
      throw new Error('การบันทึกการตั้งค่าล้มเหลว: ' + saveResult.message);
    }
    console.log('   - บันทึก Settings จำลองสำเร็จ:', JSON.stringify(saveResult));
    
    // 4. ทดสอบความถูกต้องหลังบันทึก
    console.log('4. ตรวจสอบการดึงข้อมูลโครงการและล้าง cache หลังบันทึก...');
    const updatedSettings = getSettings();
    
    if (updatedSettings.ProjectName !== testData.ProjectName) {
      throw new Error('ชื่อโครงการไม่อัปเดต! ได้รับ: ' + updatedSettings.ProjectName);
    }
    if (updatedSettings.ProjectDescription !== testData.ProjectDescription) {
      throw new Error('รายละเอียดโครงการไม่อัปเดต!');
    }
    const cleanUpdatedTarget = String(updatedSettings.TargetAmount || '').replace(/,/g, '');
    const cleanTestTarget = String(testData.TargetAmount || '').replace(/,/g, '');
    if (cleanUpdatedTarget !== cleanTestTarget) {
      throw new Error('TargetAmount ไม่อัปเดต! ได้รับ: ' + updatedSettings.TargetAmount);
    }
    console.log('   - ข้อมูลการตั้งค่าอัปเดตและดึงขึ้นมาถูกต้อง');
    
    // 5. ทดสอบการแปลงค่า TargetAmount และ Progress
    console.log('5. ทดสอบการแปลงยอดเงินเป้าหมายและลบจุลภาค (TargetAmount Parsing)...');
    const stats = getDashboardStats();
    if (stats.targetAmount !== 1500000) {
      throw new Error('แปลง TargetAmount ผิดพลาด! ควรเป็น 1500000 แต่ได้รับ: ' + stats.targetAmount);
    }
    console.log('   - แปลงเป้าหมายบริจาค "1,500,000" เป็นตัวเลข 1500000 สำเร็จ');
    if (isNaN(stats.progress) || stats.progress < 0 || stats.progress > 100) {
      throw new Error('คำนวณ progress ผิดพลาด! progress: ' + stats.progress);
    }
    console.log('   - คำนวณ progress และยอดเงินคงเหลือถูกต้อง ปลอดภัยจาก NaN');
    
    // 6. ทดสอบการดึงข้อมูลเพื่อแสดงผลหน้า Public (getPublicProjectInfo)
    console.log('6. ทดสอบโครงสร้างข้อมูล getPublicProjectInfo()...');
    const publicInfo = getPublicProjectInfo();
    if (!publicInfo) {
      throw new Error('getPublicProjectInfo() คืนค่า null!');
    }
    if (!publicInfo.project || publicInfo.project.name !== testData.ProjectName) {
      throw new Error('getPublicProjectInfo project name ไม่ถูกต้อง!');
    }
    if (publicInfo.stats.targetAmount !== 1500000) {
      throw new Error('getPublicProjectInfo stats targetAmount ไม่ถูกต้อง!');
    }
    console.log('   - โครงสร้างข้อมูล publicInfo ครบถ้วน ถูกต้องตามสัญญา API');
    
    console.log('✔ การทดสอบทั้งหมดผ่านการตรวจสอบเรียบร้อย (ALL TESTS PASSED)');
  } catch (error) {
    console.error('❌ การทดสอบล้มเหลว:', error.message);
  } finally {
    // 7. คืนค่าข้อมูลดั้งเดิมเพื่อความปลอดภัย
    if (originalSettings) {
      console.log('7. กำลังคืนค่าข้อมูล Settings ดั้งเดิมกลับสู่ตารางเพื่อความปลอดภัย...');
      try {
        saveSettings(originalSettings);
        console.log('   - คืนค่าข้อมูลเดิมเรียบร้อย');
      } catch (e) {
        console.error('   - เกิดข้อผิดพลาดในการคืนค่าข้อมูลเดิม:', e);
      }
    }
    console.log('=== จบการทดสอบระบบ ===');
  }
}

// ===== PDF REPORT GENERATION MODULE =====

const REPORT_CONFIG = {
  TEMPLATE_ID: '1lfvdHjb7yhoMPz2VWBpLF9i5Kx58xChBB0eaUiMkQo0',
  OUTPUT_FOLDER_ID: '1YnyL85nxKQ5zuA5HFB1-XNqR7Ytgc-jN',
  ROWS_PER_PAGE: 25,
  REPORT_FOLDER_NAME: 'report',
  RETENTION_DAYS: 7,
  VERSION: '1.0.0'
};

const REPORT_LAYOUT = {
  PT_PER_CM: 28.3464567,
  MARGIN_TOP_CM: 1.5,
  MARGIN_BOTTOM_CM: 1.5,
  MARGIN_LEFT_CM: 1.8,
  MARGIN_RIGHT_CM: 1.8,
  FONT_FAMILY: 'TH Sarabun PSK',
  PAGE_WIDTH_PT: 595.28,
  TITLE_FONT_SIZE: 18,
  SECTION_FONT_SIZE: 17,
  BODY_FONT_SIZE: 14,
  TABLE_FONT_SIZE: 13,
  FOOTER_FONT_SIZE: 10,
  MIN_FONT_SIZE: 13,
  FOOTER_HEIGHT_PT: 72
};

/**
 * ฟังก์ชันหลักในการสร้างรายงาน PDF
 */
function generateDonationReport(options = {}, session) {
  requirePermission(session, 'report.export');
  try {
    console.log(`[Report Gen] Starting PDF Report Generation...`);
    console.log(`[Report Gen] Google Docs Template ID: ${REPORT_CONFIG.TEMPLATE_ID}`);
    
    const safeOptions = (options && typeof options === 'object') ? options : {};
    const pid = String(safeOptions.projectId || safeOptions.ProjectId || getDefaultProjectId()).trim();
    const now = new Date();
    const timestamp = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyyMMdd_HHmm');
    const fileName = `Donation_Report_${pid}_${timestamp}.pdf`;
    
    // 1. รวบรวมข้อมูลทั้งหมด
    const reportData = collectReportData({ ...safeOptions, projectId: pid });
    
    // 2. คัดลอก Template Google Docs
    const templateFile = DriveApp.getFileById(REPORT_CONFIG.TEMPLATE_ID);
    const tempFile = templateFile.makeCopy('temp_report_' + timestamp);
    const documentId = tempFile.getId();
    console.log(`[Report Gen] Copied Google Doc ID: ${documentId}`);
    
    const document = DocumentApp.openById(documentId);
    
    // 3. สร้างเนื้อหาใน Temp Doc ใหม่เพื่อไม่รับ page break/footer body จาก template
    buildGoogleDocDonationReport(document, reportData, options);
    
    // 4. บันทึกเอกสารและหน่วงเวลาเพื่อป้องกันการดีเลย์
    document.saveAndClose();
    Utilities.sleep(1000);
    
    // 5. Export เป็น PDF
    const pdfBlob = exportGoogleDocToPdf(documentId, fileName);
    
    // 6. บันทึกไฟล์ลงโฟลเดอร์ปลายทาง
    const reportFolder = getOrCreateReportFolder();
    const pdfFile = reportFolder.createFile(pdfBlob);
    pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    console.log(`[Report Gen] PDF File ID: ${pdfFile.getId()}`);
    
    // 7. ลบไฟล์ Google Docs จำลอง
    try {
      tempFile.setTrashed(true);
    } catch (e) {
      console.warn('Failed to delete temp doc:', e);
    }
    
    return {
      success: true,
      pdfId: pdfFile.getId(),
      pdfUrl: pdfFile.getUrl(),
      fileName: fileName
    };
    
  } catch (error) {
    console.error('generateDonationReport error:', error);
    return {
      success: false,
      message: error.message || 'เกิดข้อผิดพลาดในการสร้างรายงาน PDF'
    };
  }
}

/**
 * ย้ายไฟล์รายงาน PDF ที่หมดอายุลงถังขยะ
 */
function cleanupExpiredDonationReports() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    console.warn('[Report Cleanup] Another cleanup is already running.');
    return { success: false, skipped: true, message: 'มีงานล้างรายงานกำลังทำงานอยู่' };
  }

  try {
    const cutoff = new Date(Date.now() - REPORT_CONFIG.RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const files = getOrCreateReportFolder().getFiles();
    const reportNamePattern = /^Donation_Report_(?:[A-Za-z0-9-]+_)?\d{8}_\d{4}\.pdf$/;
    let trashedCount = 0;
    let retainedCount = 0;
    let failedCount = 0;

    while (files.hasNext()) {
      const file = files.next();
      if (!reportNamePattern.test(file.getName()) || file.getDateCreated() >= cutoff) {
        retainedCount += 1;
        continue;
      }

      try {
        file.setTrashed(true);
        trashedCount += 1;
      } catch (error) {
        failedCount += 1;
        console.error(`[Report Cleanup] Failed to trash ${file.getId()}:`, error);
      }
    }

    console.log(`[Report Cleanup] cutoff=${cutoff.toISOString()} trashed=${trashedCount} retained=${retainedCount} failed=${failedCount}`);
    return {
      success: failedCount === 0,
      trashedCount: trashedCount,
      retainedCount: retainedCount,
      failedCount: failedCount,
      cutoff: cutoff.toISOString()
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * สร้าง trigger รายวันสำหรับล้างไฟล์รายงาน โดยไม่สร้างซ้ำ
 */
function setupDonationReportCleanupTrigger() {
  const handler = 'cleanupExpiredDonationReports';
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    throw new Error('มีการตั้งค่า trigger รายงานจากคำขออื่นอยู่');
  }

  try {
    const existingTrigger = ScriptApp.getProjectTriggers().some(trigger =>
      trigger.getHandlerFunction() === handler
    );
    if (existingTrigger) {
      return { success: true, created: false, message: 'มี trigger ล้างรายงานอยู่แล้ว' };
    }

    ScriptApp.newTrigger(handler)
      .timeBased()
      .atHour(3)
      .everyDays(1)
      .create();
    return { success: true, created: true, message: 'สร้าง trigger ล้างรายงานรายวันแล้ว' };
  } finally {
    lock.releaseLock();
  }
}

/**
 * รวบรวมและจัดรูปแบบข้อมูลสำหรับสร้างรายงาน
 */
function collectReportData(options) {
  const safeOptions = (options && typeof options === 'object') ? options : {};
  const pid = String(safeOptions.projectId || safeOptions.ProjectId || getDefaultProjectId()).trim();
  const settings = getSettings(pid);
  const dashboard = getDashboardDataAll(pid);
  let donations = getDonations({ projectId: pid });
  
  // กรองข้อมูลช่วงเวลา
  let startDateText = 'ตั้งแต่เริ่มโครงการ';
  let endDateText = 'ปัจจุบัน';
  
  if (safeOptions.startDate) {
    const start = new Date(safeOptions.startDate);
    start.setHours(0, 0, 0, 0);
    donations = donations.filter(d => {
      const date = d.TransferDate ? new Date(d.TransferDate) : new Date(d.Timestamp);
      return date >= start;
    });
    startDateText = formatThaiDate(safeOptions.startDate);
  }
  
  if (safeOptions.endDate) {
    const end = new Date(safeOptions.endDate);
    end.setHours(23, 59, 59, 999);
    donations = donations.filter(d => {
      const date = d.TransferDate ? new Date(d.TransferDate) : new Date(d.Timestamp);
      return date <= end;
    });
    endDateText = formatThaiDate(safeOptions.endDate);
  }
  
  // เรียงข้อมูลผู้บริจาคใหม่ ตามวันที่ทำรายการ (เก่าไปใหม่) สำหรับหน้ารายละเอียด
  donations.sort((a, b) => {
    const dateA = a.TransferDate ? new Date(a.TransferDate) : new Date(a.Timestamp);
    const dateB = b.TransferDate ? new Date(b.TransferDate) : new Date(b.Timestamp);
    return dateA - dateB;
  });
  
  const reportPeriod = safeOptions.startDate || safeOptions.endDate 
    ? `${startDateText} ถึง ${endDateText}`
    : 'ข้อมูลทั้งหมด ณ ปัจจุบัน';
    
  const topDonorsLimit = getTopDonors(10, pid);
  
  const approvedFiltered = donations.filter(d => (d.Status || '').toLowerCase() === 'approved');
  const eventPeriodAmount = approvedFiltered
    .filter(d => d.DonationPhase === 'EVENT_PERIOD')
    .reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
  const postEventAmount = approvedFiltered
    .filter(d => d.DonationPhase === 'POST_EVENT')
    .reduce((sum, d) => sum + (parseFloat(d.Amount) || 0), 0);
  const additionalCount = approvedFiltered
    .filter(d => d.ContributionType === 'ADDITIONAL')
    .length;

  const openingBalanceVal = parseFloat(String(settings.OpeningBalance || '').replace(/,/g, '')) || 0;
  const projectTotalAmountVal = (dashboard.stats && dashboard.stats.projectTotalAmount !== undefined)
    ? dashboard.stats.projectTotalAmount
    : (dashboard.stats.totalAmount + openingBalanceVal);
  const targetAmountVal = parseReportNumber(dashboard.stats.targetAmount);
  const hasTarget = targetAmountVal > 0;

  return {
    projectName: settings.ProjectName || 'โครงการบริจาค',
    projectDescription: settings.ProjectDescription || 'ไม่มีรายละเอียดโครงการ',
    projectType: settings.ProjectType || 'การศึกษา & เยาวชน',
    reportDate: formatThaiDate(new Date()),
    reportPeriod: reportPeriod,
    totalAmount: formatNumberForReport(dashboard.stats.totalAmount),
    openingBalance: formatNumberForReport(openingBalanceVal),
    projectTotalAmount: formatNumberForReport(projectTotalAmountVal),
    totalDonors: dashboard.stats.totalDonors,
    totalRecords: donations.length,
    targetAmount: formatNumberForReport(dashboard.stats.targetAmount),
    targetDisplay: hasTarget ? formatNumberForReport(dashboard.stats.targetAmount) + ' บาท' : 'ไม่กำหนดเป้าหมาย',
    progress: dashboard.stats.progress,
    progressDisplay: hasTarget ? dashboard.stats.progress + '%' : '—',
    summary: generateExecutiveSummary(dashboard.stats, settings, donations),
    topDonorTableText: formatTopDonorsTable(topDonorsLimit),
    contactPerson: settings.ContactPerson || '-',
    contactPhone: [String(settings.ContactPhone || '').trim(), String(settings.ContactPhone2 || '').trim()].filter(Boolean).join(', ') || '-',
    contactEmail: settings.ContactEmail || '-',
    contactPosition: settings.ContactPosition || '-',
    contactOrganization: settings.ContactOrganization || '-',
    contactAttendanceType: settings.ContactAttendanceType || '-',
    note: safeOptions.note || '-',
    publicUrl: `https://donation-system-beige.vercel.app/?project=${encodeURIComponent(pid)}`,
    chartData: dashboard.chartData || null,
    donations: donations,
    settings: settings,
    eventPeriodAmount: formatNumberForReport(eventPeriodAmount),
    postEventAmount: formatNumberForReport(postEventAmount),
    additionalCount: additionalCount
  };
}

/**
 * แทนที่ Placeholders ข้อความใน Presentation ทั้งหมด
 */
function replaceTextPlaceholders(presentation, data) {
  const mappings = {
    '{{PROJECT_NAME}}': data.projectName,
    '{{PROJECT_DESCRIPTION}}': data.projectDescription,
    '{{PROJECT_TYPE}}': data.projectType,
    '{{REPORT_DATE}}': data.reportDate,
    '{{REPORT_PERIOD}}': data.reportPeriod,
    '{{TOTAL_AMOUNT}}': data.totalAmount + ' บาท',
    '{{TOTAL_DONORS}}': data.totalDonors + ' คน',
    '{{TOTAL_RECORDS}}': data.totalRecords + ' รายการ',
    '{{TARGET_AMOUNT}}': data.targetAmount + ' บาท',
    '{{PROGRESS}}': data.progress + '%',
    '{{SUMMARY}}': data.summary,
    '{{TOP_DONOR_TABLE}}': data.topDonorTableText,
    '{{CONTACT_PERSON}}': data.contactPerson,
    '{{CONTACT_PHONE}}': data.contactPhone,
    '{{CONTACT_EMAIL}}': data.contactEmail,
    '{{PUBLIC_URL}}': data.publicUrl,
    '{{NOTE}}': data.note
  };
  
  Object.keys(mappings).forEach(placeholder => {
    replaceAllTextInPresentation(presentation, placeholder, mappings[placeholder]);
  });
}

/**
 * แทนที่และแทรกรูปภาพ (Logo, Project Image, Chart, QR Code)
 */
function replaceImagePlaceholders(presentation, reportData, options) {
  const slides = presentation.getSlides();
  if (slides.length === 0) return;
  
  const slide1 = slides[0];
  const slide2 = slides.length > 1 ? slides[1] : null;
  
  // 1. Logo
  const logoBlob = getLogoBlob(reportData.settings);
  if (logoBlob) {
    replaceImagePlaceholder(slide1, 'LOGO', logoBlob);
  } else {
    slide1.replaceAllText('LOGO', '');
  }
  
  // 2. Project Image (Cover Image)
  const projectImageBlob = getLogoBlob(reportData.settings);
  let replacedCover = false;
  if (projectImageBlob) {
    replacedCover = replaceImagePlaceholder(slide1, '{{PROJECT_IMAGE}}', projectImageBlob);
    if (!replacedCover && slide2) {
      replacedCover = replaceImagePlaceholder(slide2, '{{PROJECT_IMAGE}}', projectImageBlob);
    }
  }
  if (!replacedCover) {
    presentation.replaceAllText('{{PROJECT_IMAGE}}', 'ไม่มีรูปภาพโครงการ');
  }
  
  // 3. Chart
  if (options.chartImageBase64) {
    const chartBlob = getBlobFromBase64(options.chartImageBase64, 'chart.png');
    replaceImagePlaceholder(slide1, '{{CHART_IMAGE}}', chartBlob);
  } else {
    presentation.replaceAllText('{{CHART_IMAGE}}', 'ไม่มีข้อมูลกราฟ');
  }
  
  // 4. QR Code
  if (slide2) {
    const qrBlob = getQRCodeBlob(reportData.publicUrl);
    if (qrBlob) {
      replaceImagePlaceholder(slide2, '{{QR_CODE}}', qrBlob);
    } else {
      presentation.replaceAllText('{{QR_CODE}}', 'ไม่มี QR Code');
    }
  }
}

/**
 * ทำการ duplicate slide 3 และกรอกข้อมูลผู้บริจาคแบบแบ่งหน้า
 */
function buildDonationDetailSlides(presentation, donations, reportPeriod) {
  const slides = presentation.getSlides();
  if (slides.length < 3) return;
  
  const detailTemplate = slides[2]; // Slide 3 (0-based)
  const pageSize = REPORT_CONFIG.ROWS_PER_PAGE || 25;
  const chunks = chunkArray(donations, pageSize);
  
  if (chunks.length === 0) {
    // ถ้าไม่มีข้อมูลผู้บริจาคเลย
    fillDonationDetailSlide(detailTemplate, [], 0, pageSize, reportPeriod);
    return;
  }
  
  // สร้างและเก็บสไลด์ทั้งหมดที่ต้องใช้
  const detailSlides = [detailTemplate];
  let lastSlide = detailTemplate;
  for (let i = 1; i < chunks.length; i++) {
    const dup = lastSlide.duplicate();
    lastSlide = dup;
    detailSlides.push(dup);
  }
  
  chunks.forEach((chunk, pageIndex) => {
    const slide = detailSlides[pageIndex];
    fillDonationDetailSlide(slide, chunk, pageIndex, pageSize, reportPeriod);
  });
}

/**
 * กรอกรายละเอียดข้อความลงในสไลด์ตารางผู้บริจาค
 */
function fillDonationDetailSlide(slide, rows, pageIndex, pageSize, reportPeriod) {
  slide.replaceAllText('{{REPORT_PERIOD}}', reportPeriod || '-');
  
  for (let i = 1; i <= pageSize; i++) {
    const row = rows[i - 1];
    const no = String(i).padStart(2, '0');
    
    if (row) {
      let dateVal = '-';
      if (row.TransferDate) {
        dateVal = formatThaiDate(row.TransferDate);
      } else if (row.Timestamp) {
        dateVal = formatThaiDate(row.Timestamp);
      }
      
      const displayNo = String(pageIndex * pageSize + i);
      const nameVal = row.DonorName || 'ไม่ประสงค์ออกนาม';
      const bankVal = row.BankDisplayName || '-';
      const amountVal = formatNumberForReport(row.Amount);
      const statusVal = translateStatus(row.Status);
      
      replaceAllTextInSlide(slide, `{{NO_${no}}}`, displayNo);
      replaceAllTextInSlide(slide, `{{DATE_${no}}}`, dateVal);
      replaceAllTextInSlide(slide, `{{NAME_${no}}}`, nameVal);
      replaceAllTextInSlide(slide, `{{PHONE_${no}}}`, '');
      replaceAllTextInSlide(slide, `{{BANK_${no}}}`, bankVal);
      replaceAllTextInSlide(slide, `{{AMOUNT_${no}}}`, amountVal);
      replaceAllTextInSlide(slide, `{{STATUS_${no}}}`, statusVal);
    } else {
      // แถวที่ไม่มีข้อมูล ให้แทนค่าด้วยช่องว่าง
      // หากหน้าแรก 0 รายการ ให้แสดงข้อความแจ้งแถวแรก
      if (rows.length === 0 && i === 1) {
        replaceAllTextInSlide(slide, `{{NO_${no}}}`, '-');
        replaceAllTextInSlide(slide, `{{DATE_${no}}}`, '-');
        replaceAllTextInSlide(slide, `{{NAME_${no}}}`, 'ไม่มีข้อมูลผู้บริจาคในช่วงเวลาที่เลือก');
        replaceAllTextInSlide(slide, `{{PHONE_${no}}}`, '');
        replaceAllTextInSlide(slide, `{{BANK_${no}}}`, '-');
        replaceAllTextInSlide(slide, `{{AMOUNT_${no}}}`, '-');
        replaceAllTextInSlide(slide, `{{STATUS_${no}}}`, '-');
      } else {
        replaceAllTextInSlide(slide, `{{NO_${no}}}`, '');
        replaceAllTextInSlide(slide, `{{DATE_${no}}}`, '');
        replaceAllTextInSlide(slide, `{{NAME_${no}}}`, '');
        replaceAllTextInSlide(slide, `{{PHONE_${no}}}`, '');
        replaceAllTextInSlide(slide, `{{BANK_${no}}}`, '');
        replaceAllTextInSlide(slide, `{{AMOUNT_${no}}}`, '');
        replaceAllTextInSlide(slide, `{{STATUS_${no}}}`, '');
      }
    }
  }
}

/**
 * อัปเดตเลขหน้า {{PAGE}} / {{TOTAL_PAGES}} ของสไลด์ทุกหน้า
 */
function updateFooterPageNumbers(presentation) {
  const slides = presentation.getSlides();
  const totalPages = slides.length;
  
  slides.forEach((slide, idx) => {
    replaceAllTextInSlide(slide, '{{PAGE}}', String(idx + 1));
    replaceAllTextInSlide(slide, '{{TOTAL_PAGES}}', String(totalPages));
  });
}

/**
 * ส่งออก Google Slides เป็นไฟล์ PDF Blob
 */
function exportSlidesToPdf(presentationId, fileName) {
  const url = 'https://docs.google.com/presentation/d/' + presentationId + '/export/pdf';
  const response = UrlFetchApp.fetch(url, {
    headers: {
      'Authorization': 'Bearer ' + ScriptApp.getOAuthToken()
    },
    muteHttpExceptions: true
  });
  
  if (response.getResponseCode() !== 200) {
    throw new Error('ไม่สามารถแปลงรายงานเป็น PDF ได้: ' + response.getContentText());
  }
  
  const blob = response.getBlob().setName(fileName);
  return blob;
}

/**
 * ส่งออก Google Docs เป็นไฟล์ PDF Blob
 */
function exportGoogleDocToPdf(documentId, fileName) {
  const url = 'https://docs.google.com/document/d/' + documentId + '/export?format=pdf';
  const response = UrlFetchApp.fetch(url, {
    headers: {
      'Authorization': 'Bearer ' + ScriptApp.getOAuthToken()
    },
    muteHttpExceptions: true
  });
  
  if (response.getResponseCode() !== 200) {
    throw new Error('ไม่สามารถแปลงรายงานเป็น PDF ได้: ' + response.getContentText());
  }
  
  return response.getBlob().setName(fileName);
}

/**
 * ค้นหาหรือสร้างโฟลเดอร์ report ในโฟลเดอร์หลักของระบบ
 */
function getOrCreateReportFolder() {
  if (REPORT_CONFIG.OUTPUT_FOLDER_ID) {
    return DriveApp.getFolderById(REPORT_CONFIG.OUTPUT_FOLDER_ID);
  }
  
  const parentFolder = getUploadFolder();
  const folders = parentFolder.getFoldersByName(REPORT_CONFIG.REPORT_FOLDER_NAME || 'report');
  
  if (folders.hasNext()) {
    return folders.next();
  } else {
    const newFolder = parentFolder.createFolder(REPORT_CONFIG.REPORT_FOLDER_NAME || 'report');
    return newFolder;
  }
}

/**
 * สร้างรายงานใน Google Docs temp file แบบ flow layout เพื่อกัน footer ลอยและ page break เกิน
 */
function buildGoogleDocDonationReport(document, data, options) {
  const body = document.getBody();
  body.clear();
  normalizeDocumentPageSetup(body);
  
  const imageBlobs = getReportImageBlobs(data, options);
  
  // หน้า 1: Executive Summary
  appendExecutiveSummaryPage(body, data, imageBlobs);
  appendReportPageBreakAfterTable(body);
  
  // หน้า 2: Chart & Analytics Visuals
  appendChartPage(body, data, imageBlobs);
  body.appendPageBreak();
  
  // หน้า 3: Project Information
  appendProjectInformationPage(body, data, imageBlobs);
  body.appendPageBreak();
  
  // หน้า 4: Donation Detail Table & Footer
  appendDonationDetailPage(body, data);
}

function appendReportPageBreakAfterTable(body) {
  try {
    const lastChildIndex = body.getNumChildren() - 1;
    if (lastChildIndex >= 0) {
      const lastChild = body.getChild(lastChildIndex);
      if (lastChild.getType() === DocumentApp.ElementType.PARAGRAPH) {
        const paragraph = lastChild.asParagraph();
        if (!paragraph.getText()) {
          body.removeChild(paragraph);
        }
      }
    }
  } catch (e) {
    console.warn('[Report Gen] Unable to trim trailing paragraph before page break:', e);
  }
  body.appendPageBreak();
}

function normalizeDocumentPageSetup(body) {
  try {
    const pt = REPORT_LAYOUT.PT_PER_CM;
    body.setPageWidth(REPORT_LAYOUT.PAGE_WIDTH_PT);
    body.setPageHeight(841.89);
    body.setMarginTop(REPORT_LAYOUT.MARGIN_TOP_CM * pt);
    body.setMarginBottom(REPORT_LAYOUT.MARGIN_BOTTOM_CM * pt);
    body.setMarginLeft(REPORT_LAYOUT.MARGIN_LEFT_CM * pt);
    body.setMarginRight(REPORT_LAYOUT.MARGIN_RIGHT_CM * pt);
  } catch (e) {
    console.warn('[Report Gen] Unable to set page setup:', e);
  }
}

function getReportUsableWidthPt() {
  const pt = REPORT_LAYOUT.PT_PER_CM;
  return REPORT_LAYOUT.PAGE_WIDTH_PT
    - (REPORT_LAYOUT.MARGIN_LEFT_CM * pt)
    - (REPORT_LAYOUT.MARGIN_RIGHT_CM * pt);
}

function getReportImageBlobs(data, options) {
  options = options || {};
  const projectImageBlob = getValidatedReportImageBlob(getLogoBlob(data.settings), 'PROJECT_IMAGE');
  const qrBlob = getValidatedReportImageBlob(getQRCodeBlob(data.publicUrl), 'QR_CODE');
  let chartBlob = null;

  if (hasSufficientReportChartData(data)) {
    chartBlob = createFallbackDonationChartBlob(data);

    if (!chartBlob && options.chartImageBase64) {
      try {
        chartBlob = getValidatedReportImageBlob(
          getBlobFromBase64(options.chartImageBase64, 'chart.png'),
          'CHART_IMAGE_BASE64'
        );
      } catch (e) {
        console.error('[Report Gen] Failed to use chartImageBase64:', e);
      }
    }
  }
  
  return {
    projectImage: projectImageBlob,
    qr: qrBlob,
    chart: chartBlob
  };
}

function hasSufficientReportChartData(data) {
  const values = data && data.chartData && Array.isArray(data.chartData.data)
    ? data.chartData.data.map(value => parseReportNumber(value))
    : [];
  return values.some(value => value > 0);
}

function getValidatedReportImageBlob(blob, label) {
  if (!blob) {
    console.warn(`[Report Gen] ${label} blob is null`);
    return null;
  }
  
  const contentType = blob.getContentType();
  const byteLength = blob.getBytes().length;
  console.log(`[Report Gen] ${label} contentType=${contentType}, bytes=${byteLength}`);
  
  if (byteLength <= 0) {
    console.warn(`[Report Gen] ${label} blob is empty`);
    return null;
  }
  
  if (contentType !== 'image/png' && contentType !== 'image/jpeg' && contentType !== 'image/jpg') {
    console.warn(`[Report Gen] ${label} unsupported contentType=${contentType}`);
    return null;
  }
  
  return blob;
}

function createFallbackDonationChartBlob(data) {
  try {
    const labels = data && data.chartData && Array.isArray(data.chartData.labels)
      ? data.chartData.labels
      : [];
    const values = data && data.chartData && Array.isArray(data.chartData.data)
      ? data.chartData.data.map(value => parseReportNumber(value))
      : [];

    if (!values.some(value => value > 0)) return null;

    const chartDataBuilder = Charts.newDataTable()
      .addColumn(Charts.ColumnType.STRING, 'รายการ')
      .addColumn(Charts.ColumnType.NUMBER, 'จำนวนเงิน');

    values.forEach((value, index) => {
      const label = labels[index] === null || labels[index] === undefined
        ? ''
        : String(labels[index]);
      chartDataBuilder.addRow([label, value]);
    });

    const chartData = chartDataBuilder.build();
    
    const chart = Charts.newColumnChart()
      .setDataTable(chartData)
      .setDimensions(960, 640)
      .setLegendPosition(Charts.Position.NONE)
      .setTitle('แนวโน้มยอดรับบริจาค 7 วันล่าสุด')
      .setXAxisTitle('วันที่')
      .setYAxisTitle('ยอดบริจาค (บาท)')
      .setOption('colors', ['#F5A623'])
      .setOption('hAxis.slantedText', false)
      .build();
    
    const blob = chart.getAs('image/png').setName('donation-chart.png');
    return getValidatedReportImageBlob(blob, 'CHART_IMAGE_FALLBACK');
  } catch (e) {
    console.error('[Report Gen] Failed to create fallback chart:', e);
    return null;
  }
}

function parseReportNumber(value) {
  const num = parseFloat(String(value || '0').replace(/,/g, ''));
  return Number.isFinite(num) ? num : 0;
}

function appendExecutiveSummaryPage(body, data, images) {
  appendReportParagraph(body, 'มหาวิทยาลัยสวนดุสิต ศูนย์การศึกษาลำปาง', 11, false, DocumentApp.HorizontalAlignment.CENTER);
  appendReportParagraph(body, 'SDU Lampang Online Donation System', 11, false, DocumentApp.HorizontalAlignment.CENTER);
  const reportTitle = appendReportParagraph(body, 'DONATION SUMMARY REPORT', REPORT_LAYOUT.TITLE_FONT_SIZE, true, DocumentApp.HorizontalAlignment.CENTER);
  reportTitle.setSpacingBefore(2).setSpacingAfter(3);
  appendReportParagraph(body, 'วันที่ออกรายงาน : ' + data.reportDate, 11, false, DocumentApp.HorizontalAlignment.CENTER);
  appendReportSpacer(body, 2);

  appendReportHeading(body, 'ข้อมูลโครงการ');
  appendProjectInfoCoverRow(body, data, images.projectImage);

  appendReportHeading(body, 'Summary');
  const summaryTable = body.appendTable([
    ['🏦 ยอดยกมา', data.openingBalance + ' บาท'],
    ['💰 ยอดเงินบริจาคในระบบ', data.totalAmount + ' บาท'],
    ['📊 ยอดเงินโครงการรวม', data.projectTotalAmount + ' บาท'],
    ['📅 ยอดระหว่างกิจกรรม', data.eventPeriodAmount + ' บาท'],
    ['🕒 ยอดหลังจบกิจกรรม', data.postEventAmount + ' บาท'],
    ['➕ จำนวนรายการสนับสนุนเพิ่มเติม', data.additionalCount + ' รายการ'],
    ['👥 ผู้บริจาคทั้งหมด', data.totalDonors + ' คน'],
    ['🧾 จำนวนรายการ', data.totalRecords + ' รายการ'],
    ['🎯 เป้าหมาย', data.targetDisplay],
    ['📈 ความสำเร็จ', data.progressDisplay]
  ]);
  styleCompactReportTable(summaryTable, false);
}

/**
 * Page 1 project block: text left (~60%) + cover right (~40%), contain/aspect-safe.
 * ponytail: Docs table layout; no CSS object-fit in DocumentApp.
 */
function appendProjectInfoCoverRow(body, data, projectImageBlob) {
  const contentWidth = getReportUsableWidthPt();
  // ponytail: 40% gives ~180pt image column (≈6.4cm) — visible on A4 100% zoom
  const imageColWidth = Math.round(contentWidth * 0.40);
  const textColWidth = Math.round(contentWidth - imageColWidth);
  // ~160–220pt tall; portrait constrained by height, landscape by width
  const imageMaxWidth = imageColWidth - 8;
  const imageMaxHeight = 220;

  const table = body.appendTable([['', '']]);
  try {
    table.setBorderWidth(0);
  } catch (e) { /* best-effort */ }

  const textCell = table.getCell(0, 0);
  const imageCell = table.getCell(0, 1);
  textCell.clear();
  imageCell.clear();

  try {
    textCell.setWidth(textColWidth);
    imageCell.setWidth(imageColWidth);
    textCell.setVerticalAlignment(DocumentApp.VerticalAlignment.TOP);
    imageCell.setVerticalAlignment(DocumentApp.VerticalAlignment.MIDDLE);
    textCell.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(0).setPaddingRight(6);
    imageCell.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(6).setPaddingRight(0);
  } catch (e) { /* best-effort */ }

  appendReportLabelValue(textCell, 'ชื่อโครงการ', data.projectName);
  appendReportLabelValue(textCell, 'รายละเอียดโครงการ', data.projectDescription);
  appendReportParagraph(textCell, 'รูปภาพโครงการ', 12, false, DocumentApp.HorizontalAlignment.LEFT)
    .setSpacingBefore(2).setSpacingAfter(1);

  const imageParagraph = imageCell.appendParagraph('');
  imageParagraph.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  imageParagraph.setSpacingBefore(0).setSpacingAfter(0).setLineSpacing(1);

  if (projectImageBlob) {
    const image = imageParagraph.appendInlineImage(projectImageBlob);
    fitDocumentInlineImage(image, imageMaxWidth, imageMaxHeight, true);
  }
  // ponytail: no empty image frame when missing cover
}

/**
 * หน้าที่ 2: Executive Summary, Chart & Analytics Visuals
 */
function appendChartPage(body, data, images) {
  if (images.chart) {
    const sectionTitle = appendReportParagraph(body, 'แนวโน้มและการวิเคราะห์การรับบริจาค', REPORT_LAYOUT.SECTION_FONT_SIZE, true, DocumentApp.HorizontalAlignment.CENTER);
    sectionTitle.setSpacingBefore(4).setSpacingAfter(5);
    appendReportSpacer(body, 2);
  }

  appendReportHeading(body, 'สรุปผู้บริหาร');
  const summaryParagraph = appendReportParagraph(body, data.summary, REPORT_LAYOUT.BODY_FONT_SIZE, false, DocumentApp.HorizontalAlignment.LEFT);
  try {
    summaryParagraph.setIndentFirstLine(REPORT_LAYOUT.PT_PER_CM * 0.5);
  } catch (e) { /* best-effort */ }

  if (images.chart) {
    // Google Docs' PDF export shrinks inline images to ~0.75x of the size set
    // via setWidth/setHeight (confirmed empirically against production output).
    // Compensate so the final rendered chart lands at the intended usable width.
    const DOCS_PDF_EXPORT_IMAGE_SHRINK = 0.75;
    const targetChartWidth = Math.round(getReportUsableWidthPt() * 0.92);
    const chartMaxWidth = Math.round(targetChartWidth / DOCS_PDF_EXPORT_IMAGE_SHRINK);
    const chartMaxHeight = Math.round(chartMaxWidth * (640 / 960));
    appendReportSpacer(body, 4);
    appendReportHeading(body, 'แนวโน้มยอดรับบริจาค 7 วันล่าสุด');
    appendReportImage(body, images.chart, chartMaxWidth, chartMaxHeight, 'ไม่มีข้อมูลบริจาค', undefined, true);
  }
}

function appendProjectInformationPage(body, data, images) {
  const sectionTitle = appendReportParagraph(body, 'ข้อมูลโครงการ', REPORT_LAYOUT.SECTION_FONT_SIZE, true, DocumentApp.HorizontalAlignment.CENTER);
  sectionTitle.setSpacingBefore(4).setSpacingAfter(5);
  appendReportSpacer(body, 2);
  
  appendReportHeading(body, 'รายละเอียดโครงการ');
  const projectTable = body.appendTable([
    ['ชื่อโครงการ', data.projectName],
    ['ประเภทโครงการ', data.projectType],
    ['เป้าหมาย', data.targetDisplay],
    ['ช่วงเวลารายงาน', data.reportPeriod],
    ['เว็บไซต์', formatReportUrlForWrap(data.publicUrl)]
  ]);
  styleCompactReportTable(projectTable, false);
  
  if (images.qr) {
    appendReportHeading(body, 'QR Code');
    appendReportImage(body, images.qr, 113, 113, '');
    appendReportParagraph(body, 'สแกนเพื่อเข้าหน้าโครงการ', REPORT_LAYOUT.BODY_FONT_SIZE, false, DocumentApp.HorizontalAlignment.CENTER);
  }
  
  appendReportHeading(body, 'ผู้ประสานงาน');
  const contactTable = body.appendTable([
    ['ชื่อ', data.contactPerson],
    ['โทรศัพท์', data.contactPhone],
    ['Email', data.contactEmail],
    ['การเข้าร่วมกิจกรรม', data.contactAttendanceType]
  ]);
  styleCompactReportTable(contactTable, false);
  
  appendReportHeading(body, 'หมายเหตุ');
  appendReportParagraph(body, normalizeReportNote(data.note), REPORT_LAYOUT.BODY_FONT_SIZE, false, DocumentApp.HorizontalAlignment.LEFT);
}

function appendDonationDetailPage(body, data) {
  const rowsPerPage = REPORT_CONFIG.ROWS_PER_PAGE || 25;
  const totalPagesEstimate = Math.max(3, 2 + Math.ceil((data.donations || []).length / rowsPerPage));
  
  const sectionTitle = appendReportParagraph(body, 'รายละเอียดรายการรับบริจาค', REPORT_LAYOUT.SECTION_FONT_SIZE, true, DocumentApp.HorizontalAlignment.CENTER);
  sectionTitle.setSpacingBefore(4).setSpacingAfter(5);
  appendReportSpacer(body, 2);
  appendReportLabelValue(body, 'ช่วงข้อมูล', data.reportPeriod);
  
  const tableData = buildDonationTableData(data.donations || []);
  const table = body.appendTable(tableData);
  styleDonationDetailTable(table);
  appendFinalReportFooter(body, data, totalPagesEstimate);
}

function appendReportHeading(body, text) {
  const paragraph = appendReportParagraph(body, text, REPORT_LAYOUT.SECTION_FONT_SIZE, false, DocumentApp.HorizontalAlignment.LEFT);
  paragraph.setSpacingBefore(text === 'สรุปผู้บริหาร' ? 5 : 2).setSpacingAfter(2);
  return paragraph;
}

function appendReportLabelValue(body, label, value) {
  const textValue = String(value || '-');
  const paragraph = appendReportParagraph(body, label + '\n' + textValue, REPORT_LAYOUT.BODY_FONT_SIZE, false, DocumentApp.HorizontalAlignment.LEFT);
  paragraph.setSpacingBefore(0).setSpacingAfter(1);
  const text = paragraph.editAsText();
  const labelLen = String(label).length;
  text.setFontSize(0, Math.max(0, labelLen - 1), REPORT_LAYOUT.TABLE_FONT_SIZE);
  text.setBold(0, Math.max(0, labelLen - 1), false);
  if (textValue.length > 0) {
    const valueStart = labelLen + 1; // +1 for the \n
    text.setFontSize(valueStart, valueStart + textValue.length - 1, REPORT_LAYOUT.BODY_FONT_SIZE);
    text.setBold(valueStart, valueStart + textValue.length - 1, false);
  }
  return paragraph;
}

function appendReportParagraph(body, text, fontSize, bold, alignment) {
  const paragraph = body.appendParagraph(String(text || ''));
  paragraph.setAlignment(alignment || DocumentApp.HorizontalAlignment.LEFT);
  paragraph.setSpacingBefore(0).setSpacingAfter(1).setLineSpacing(1.15);
  paragraph.editAsText()
    .setFontFamily(REPORT_LAYOUT.FONT_FAMILY)
    .setFontSize(fontSize)
    .setBold(!!bold);
  return paragraph;
}

function appendReportSpacer(body, fontSize) {
  appendReportParagraph(body, '', fontSize || 4, false, DocumentApp.HorizontalAlignment.LEFT);
}

function appendReportImage(body, imageBlob, maxWidth, maxHeight, fallbackText, fallbackFontSize, allowUpscale) {
  const paragraph = body.appendParagraph('');
  paragraph.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  paragraph.setSpacingBefore(0).setSpacingAfter(2).setLineSpacing(1);
  
  if (!imageBlob) {
    paragraph.appendText(fallbackText || '-');
    paragraph.editAsText()
      .setFontFamily(REPORT_LAYOUT.FONT_FAMILY)
      .setFontSize(fallbackFontSize || REPORT_LAYOUT.BODY_FONT_SIZE)
      .setBold(false);
    return null;
  }
  
  const image = paragraph.appendInlineImage(imageBlob);
  fitDocumentInlineImage(image, maxWidth, maxHeight, allowUpscale);
  return image;
}

function normalizeReportNote(note) {
  const text = String(note || '').trim();
  return (!text || text === '-' || text.toLowerCase() === 'null' || text.toLowerCase() === 'undefined')
    ? 'ไม่มีหมายเหตุ'
    : text;
}

function formatReportUrlForWrap(url) {
  const text = String(url || '-');
  if (text === '-') return text;
  return text.replace(/([/?&=_-])/g, '$1\u200B');
}

function styleCompactReportTable(table, headerRow) {
  try {
    table.setBorderColor('#cbd5e1');
    table.setBorderWidth(0.5);
  } catch (e) {
    // Border styling is best-effort in DocumentApp.
  }
  for (let r = 0; r < table.getNumRows(); r++) {
    const row = table.getRow(r);
    for (let c = 0; c < row.getNumCells(); c++) {
      const cell = row.getCell(c);
      cell.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(3).setPaddingRight(3);
      try {
        cell.setWidth(c === 0 ? 293 : 158);
        cell.setVerticalAlignment(DocumentApp.VerticalAlignment.MIDDLE);
      } catch (e) {
        // Fixed width / vertical alignment are best-effort in DocumentApp.
      }
      
      for (let i = 0; i < cell.getNumChildren(); i++) {
        const child = cell.getChild(i);
        if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
          const para = child.asParagraph();
          para.setAlignment(c === 1 ? DocumentApp.HorizontalAlignment.RIGHT : DocumentApp.HorizontalAlignment.LEFT);
          para.setSpacingBefore(1).setSpacingAfter(1).setLineSpacing(1.15);
        }
      }
      
      const text = cell.editAsText();
      const cellText = String(text.getText());
      text.setFontFamily(REPORT_LAYOUT.FONT_FAMILY);
      text.setFontSize(cellText.indexOf('http') !== -1 ? 11 : REPORT_LAYOUT.TABLE_FONT_SIZE);
      text.setBold(false);
    }
  }
}

/**
 * แทนที่ Placeholders ข้อความใน Google Docs
 */
function replaceDocumentTextPlaceholders(document, data) {
  const totalPagesEstimate = Math.max(3, 2 + Math.ceil((data.donations || []).length / (REPORT_CONFIG.ROWS_PER_PAGE || 25)));
  const mappings = {
    '{{PROJECT_NAME}}': data.projectName,
    '{{PROJECT_DESCRIPTION}}': data.projectDescription,
    '{{PROJECT_TYPE}}': data.projectType,
    '{{REPORT_DATE}}': data.reportDate,
    '{{REPORT_PERIOD}}': data.reportPeriod,
    '{{TOTAL_AMOUNT}}': data.totalAmount + ' บาท',
    '{{TOTAL_DONORS}}': data.totalDonors + ' คน',
    '{{TOTAL_RECORDS}}': data.totalRecords + ' รายการ',
    '{{TARGET_AMOUNT}}': data.targetAmount + ' บาท',
    '{{PROGRESS}}': data.progress + '%',
    '{{SUMMARY}}': data.summary,
    '{{CONTACT_PERSON}}': data.contactPerson,
    '{{CONTACT_PHONE}}': data.contactPhone,
    '{{CONTACT_EMAIL}}': data.contactEmail,
    '{{PUBLIC_URL}}': data.publicUrl,
    '{{NOTE}}': data.note,
    '{{PAGE}}': '3',
    '{{TOTAL_PAGES}}': String(totalPagesEstimate)
  };
  
  const body = document.getBody();
  Object.keys(mappings).forEach(placeholder => {
    body.replaceText(escapeReportRegex(placeholder), String(mappings[placeholder] || ''));
  });
}

/**
 * แทรกรูปภาพลงตำแหน่ง Placeholder ใน Google Docs
 */
function replaceDocumentImagePlaceholders(document, reportData, options) {
  const body = document.getBody();
  const logoBlob = getLogoBlob(reportData.settings);
  const projectImageBlob = getLogoBlob(reportData.settings);
  const chartBlob = options.chartImageBase64 ? getBlobFromBase64(options.chartImageBase64, 'chart.png') : null;
  const qrBlob = getQRCodeBlob(reportData.publicUrl);
  
  replaceDocumentInlineImage(body, 'LOGO', logoBlob, 80, 80, '');
  replaceDocumentInlineImage(body, '{{PROJECT_IMAGE}}', projectImageBlob, 420, 180, 'ไม่มีรูปภาพโครงการ');
  replaceDocumentInlineImage(body, '{{CHART_IMAGE}}', chartBlob, 420, 180, 'ไม่มีข้อมูลกราฟ');
  replaceDocumentInlineImage(body, '{{QR_CODE}}', qrBlob, 150, 150, 'ไม่มี QR Code');
}

function replaceDocumentInlineImage(body, placeholder, imageBlob, maxWidth, maxHeight, fallbackText) {
  const found = body.findText(escapeReportRegex(placeholder));
  if (!found) return false;
  
  const text = found.getElement().asText();
  const start = found.getStartOffset();
  const end = found.getEndOffsetInclusive();
  const parent = text.getParent();
  text.deleteText(start, end);
  
  if (!imageBlob) {
    if (fallbackText) {
      text.insertText(start, fallbackText);
    }
    return false;
  }
  
  if (parent.getType() === DocumentApp.ElementType.PARAGRAPH) {
    const paragraph = parent.asParagraph();
    const image = paragraph.appendInlineImage(imageBlob);
    fitDocumentInlineImage(image, maxWidth, maxHeight);
    return true;
  }
  
  const paragraph = body.appendParagraph('');
  const image = paragraph.appendInlineImage(imageBlob);
  fitDocumentInlineImage(image, maxWidth, maxHeight);
  return true;
}

function fitDocumentInlineImage(image, maxWidth, maxHeight, allowUpscale) {
  const width = image.getWidth();
  const height = image.getHeight();
  if (!width || !height) return;
  
  const scaleCap = allowUpscale ? Number.POSITIVE_INFINITY : 1;
  const scale = Math.min(maxWidth / width, maxHeight / height, scaleCap);
  image.setWidth(Math.max(1, Math.round(width * scale)));
  image.setHeight(Math.max(1, Math.round(height * scale)));
}

/**
 * สร้างตาราง Donation Detail จริงแทน <<DONATION_TABLE>>
 */
function insertDonationDetailTable(document, donations) {
  const body = document.getBody();
  const found = body.findText('<<DONATION_TABLE>>');
  if (!found) return false;
  
  const text = found.getElement().asText();
  const start = found.getStartOffset();
  const end = found.getEndOffsetInclusive();
  const paragraph = text.getParent().asParagraph();
  const paragraphIndex = body.getChildIndex(paragraph);
  text.deleteText(start, end);
  
  const tableData = buildDonationTableData(donations || []);
  const table = body.insertTable(paragraphIndex + 1, tableData);
  styleDonationDetailTable(table);
  return true;
}

function buildDonationTableData(donations) {
  const rows = [['ลำดับ', 'วันที่', 'ชื่อผู้บริจาค', 'ช่องทางบริจาค / วิธีรับเงิน', 'ยอดเงิน', 'การเข้าร่วมกิจกรรม', 'ลักษณะการสนับสนุน', 'ช่วงการบริจาค']];
  
  if (!donations || donations.length === 0) {
    rows.push(['-', '-', 'ไม่มีข้อมูลผู้บริจาคในช่วงเวลาที่เลือก', '-', '-', '-', '-', '-']);
    return rows;
  }
  
  donations.forEach((row, idx) => {
    let dateVal = '-';
    if (row.TransferDate) {
      dateVal = formatThaiDate(row.TransferDate);
    } else if (row.Timestamp) {
      dateVal = formatThaiDate(row.Timestamp);
    }
    
    // Backward compatibility & PostEvent check
    let attendanceTypeVal = row.AttendanceType || '-';
    if (attendanceTypeVal === 'PostEvent') {
      attendanceTypeVal = '—';
    }
    
    // Translate ContributionType
    let contributionTypeVal = 'บริจาคครั้งแรก';
    if (row.ContributionType === 'ADDITIONAL') {
      contributionTypeVal = 'สนับสนุนเพิ่มเติม';
      if (row.PreviousDonationReference) {
        contributionTypeVal += '\n(' + row.PreviousDonationReference + ')';
      }
    }
    
    // Translate DonationPhase
    let donationPhaseVal = 'กิจกรรมหลัก';
    if (row.DonationPhase === 'POST_EVENT') {
      donationPhaseVal = 'หลังจบกิจกรรม';
    }
    
    let donorNameWithDetails = row.DonorName || 'ไม่ประสงค์ออกนาม';
    const position = row.Position ? String(row.Position).trim() : '';
    const organization = row.Organization ? String(row.Organization).trim() : '';
    if (position || organization) {
      const details = [];
      if (position) details.push(position);
      if (organization) details.push(organization);
      donorNameWithDetails += '\n(' + details.join(', ') + ')';
    }
    
    const paymentMethod = ({ CASH: 'เงินสด', TRANSFER: 'โอนเงิน', QR: 'QR', GIFT: 'มอบของขวัญ' })[row.PaymentMethod] || '';
    const paymentDetail = row.PaymentMethod === 'GIFT'
      ? ([row.GiftDescription, row.GiftQuantity ? `(${row.GiftQuantity})` : ''].filter(Boolean).join(' ') || '-')
      : (row.BankDisplayName || row.BankCode || '-');
    const channelBankVal = `${row.DonationChannel === 'ONSITE' ? 'Onsite' : 'Online'}\n${paymentMethod ? paymentMethod + ': ' : ''}${paymentDetail}`;

    rows.push([
      String(idx + 1),
      dateVal,
      donorNameWithDetails,
      channelBankVal,
      formatNumberForReport(row.Amount),
      attendanceTypeVal,
      contributionTypeVal,
      donationPhaseVal
    ]);
  });
  
  return rows;
}

function styleDonationDetailTable(table) {
  const headerBg = '#f1f5f9';
  
  // Set column widths to prevent text overflow and wrap nicely
  // Total width ~ 445pt
  const colWidths = [22, 68, 90, 80, 45, 55, 55, 35];
  
  for (let r = 0; r < table.getNumRows(); r++) {
    const row = table.getRow(r);
    for (let c = 0; c < row.getNumCells(); c++) {
      const cell = row.getCell(c);
      cell.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(2).setPaddingRight(2);
      if (r === 0) {
        cell.setBackgroundColor(headerBg);
      }
      
      // Alignments: Header row, index, AttendanceType, ContributionType, Phase centered
      let alignment = DocumentApp.HorizontalAlignment.LEFT;
      if (r === 0 || c === 0 || c === 5 || c === 6 || c === 7) {
        alignment = DocumentApp.HorizontalAlignment.CENTER;
      }
      
      for (let i = 0; i < cell.getNumChildren(); i++) {
        const child = cell.getChild(i);
        if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
          child.asParagraph()
            .setAlignment(alignment)
            .setSpacingBefore(0)
            .setSpacingAfter(0)
            .setLineSpacing(1.1);
        }
      }
      // Format donor details or reference on a new line
      if (c === 2 && r > 0) {
        const text = cell.editAsText();
        const cellText = String(text.getText());
        text.setFontFamily(REPORT_LAYOUT.FONT_FAMILY);
        text.setFontSize(10.5);
        text.setBold(false);
        
        const newLineIdx = cellText.indexOf('\n');
        if (newLineIdx !== -1) {
          text.setFontSize(newLineIdx, cellText.length - 1, 9.0);
          text.setForegroundColor(newLineIdx, cellText.length - 1, '#64748b'); // Slate gray
          text.setBold(newLineIdx, cellText.length - 1, false);
        }
      } else if (c === 6 && r > 0) {
        const text = cell.editAsText();
        const cellText = String(text.getText());
        text.setFontFamily(REPORT_LAYOUT.FONT_FAMILY);
        text.setFontSize(10);
        text.setBold(false);
        
        const newLineIdx = cellText.indexOf('\n');
        if (newLineIdx !== -1) {
          text.setFontSize(newLineIdx, cellText.length - 1, 8.5);
          text.setForegroundColor(newLineIdx, cellText.length - 1, '#f59e0b'); // Amber color for reference
          text.setBold(newLineIdx, cellText.length - 1, false);
        }
      } else {
        const text = cell.editAsText();
        const cellText = String(text.getText());
        text.setFontFamily(REPORT_LAYOUT.FONT_FAMILY);
        text.setFontSize(cellText.indexOf('ไม่มีข้อมูลผู้บริจาค') !== -1 ? 10 : (r === 0 ? 10 : 10.5));
        text.setBold(false);
      }
    }
  }
  
  // Apply column widths
  colWidths.forEach((width, index) => {
    if (index < table.getRow(0).getNumCells()) {
      table.setColumnWidth(index, width);
    }
  });
}

function appendFinalReportFooter(body, data, totalPagesEstimate) {
  const reportData = data || {};
  
  // ใช้ Spacer แบบระบุระยะที่แน่นอนและปลอดภัย เพื่อไม่ให้ Footer ล้นไปหน้าที่ 5
  appendReportSpacer(body, 14);
  
  const lines = [
    `SDU Lampang Online Donation System (Version ${REPORT_CONFIG.VERSION || '1.0.0'})`,
    `วันที่ออกรายงาน: ${reportData.reportDate || '-'}`
  ];
  
  lines.forEach(line => {
    const paragraph = body.appendParagraph(line);
    paragraph.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    paragraph.setSpacingBefore(0).setSpacingAfter(0).setLineSpacing(1);
    paragraph.editAsText()
      .setFontFamily(REPORT_LAYOUT.FONT_FAMILY)
      .setFontSize(REPORT_LAYOUT.FOOTER_FONT_SIZE)
      .setBold(false);
  });
}

function escapeReportRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * จัดตำแหน่ง Placeholder รายงานให้ใช้ Safe Area ของ A4 Portrait ก่อนแทนค่าจริง
 */
function applyReportTemplateLayout(presentation, reportData) {
  const slides = presentation.getSlides();
  const metrics = getReportPageMetrics(presentation);
  if (slides.length > 0) {
    layoutExecutiveSummarySlide(slides[0], metrics, reportData);
  }
  if (slides.length > 1) {
    layoutProjectInformationSlide(slides[1], metrics, reportData);
  }
  if (slides.length > 2) {
    layoutDonationDetailSlide(slides[2], metrics);
  }
}

function getReportPageMetrics(presentation) {
  const width = presentation.getPageWidth();
  const height = presentation.getPageHeight();
  const left = REPORT_LAYOUT.MARGIN_LEFT_CM * REPORT_LAYOUT.PT_PER_CM;
  const right = width - (REPORT_LAYOUT.MARGIN_RIGHT_CM * REPORT_LAYOUT.PT_PER_CM);
  const top = REPORT_LAYOUT.MARGIN_TOP_CM * REPORT_LAYOUT.PT_PER_CM;
  const bottom = height - (REPORT_LAYOUT.MARGIN_BOTTOM_CM * REPORT_LAYOUT.PT_PER_CM);
  const footerTop = bottom - REPORT_LAYOUT.FOOTER_HEIGHT_PT;
  return {
    width: width,
    height: height,
    left: left,
    right: right,
    top: top,
    bottom: bottom,
    contentWidth: right - left,
    contentBottom: footerTop - 10,
    footerTop: footerTop,
    footerHeight: REPORT_LAYOUT.FOOTER_HEIGHT_PT
  };
}

function layoutExecutiveSummarySlide(slide, metrics, data) {
  const gap = 10;
  const availableHeight = metrics.contentBottom - metrics.top;
  const headerHeight = Math.max(92, availableHeight * 0.15);
  const cardHeight = 62;
  const progressHeight = 54;
  const chartHeight = Math.max(160, availableHeight * 0.30);
  const summaryTop = metrics.top + headerHeight + 12 + cardHeight + 14 + progressHeight + 14 + chartHeight + 14;
  const summaryHeight = Math.max(80, metrics.contentBottom - summaryTop);
  const logoWidth = metrics.contentWidth * 0.15;
  const dateWidth = metrics.contentWidth * 0.30;
  const titleWidth = metrics.contentWidth - logoWidth - dateWidth - (gap * 2);
  const titleLeft = metrics.left + logoWidth + gap;
  const dateLeft = titleLeft + titleWidth + gap;
  const cardsTop = metrics.top + headerHeight + 12;
  const cardWidth = (metrics.contentWidth - (gap * 3)) / 4;
  const progressTop = cardsTop + cardHeight + 14;
  const visualTop = progressTop + progressHeight + 14;
  const chartWidth = (metrics.contentWidth - gap) * 0.60;
  const donorWidth = metrics.contentWidth - chartWidth - gap;

  layoutReportTextBox(slide, 'LOGO', { left: metrics.left, top: metrics.top, width: logoWidth, height: headerHeight }, 14, true, data.projectName);
  layoutReportTextBox(slide, '{{PROJECT_NAME}}', { left: titleLeft, top: metrics.top, width: titleWidth, height: headerHeight * 0.45 }, REPORT_LAYOUT.TITLE_FONT_SIZE, true, data.projectName);
  layoutReportTextBox(slide, '{{PROJECT_DESCRIPTION}}', { left: titleLeft, top: metrics.top + (headerHeight * 0.45), width: titleWidth, height: headerHeight * 0.55 }, REPORT_LAYOUT.BODY_FONT_SIZE, false, data.projectDescription);
  layoutReportTextBox(slide, '{{REPORT_DATE}}', { left: dateLeft, top: metrics.top, width: dateWidth, height: headerHeight }, REPORT_LAYOUT.BODY_FONT_SIZE, false, data.reportDate);

  ['{{TOTAL_AMOUNT}}', '{{TOTAL_DONORS}}', '{{TOTAL_RECORDS}}', '{{TARGET_AMOUNT}}'].forEach((marker, idx) => {
    const value = idx === 0 ? data.totalAmount : idx === 1 ? data.totalDonors : idx === 2 ? data.totalRecords : data.targetAmount;
    layoutReportTextBox(slide, marker, {
      left: metrics.left + ((cardWidth + gap) * idx),
      top: cardsTop,
      width: cardWidth,
      height: cardHeight
    }, REPORT_LAYOUT.BODY_FONT_SIZE, false, value);
  });

  layoutReportTextBox(slide, '{{PROGRESS}}', { left: metrics.left, top: progressTop, width: metrics.contentWidth, height: progressHeight }, REPORT_LAYOUT.BODY_FONT_SIZE, true, data.progress);
  layoutReportTextBox(slide, '{{CHART_IMAGE}}', { left: metrics.left, top: visualTop, width: chartWidth, height: chartHeight }, REPORT_LAYOUT.BODY_FONT_SIZE, false, '');
  layoutReportTextBox(slide, '{{TOP_DONOR_TABLE}}', { left: metrics.left + chartWidth + gap, top: visualTop, width: donorWidth, height: chartHeight }, REPORT_LAYOUT.TABLE_FONT_SIZE, false, data.topDonorTableText);
  layoutReportTextBox(slide, '{{SUMMARY}}', { left: metrics.left, top: summaryTop, width: metrics.contentWidth, height: summaryHeight }, REPORT_LAYOUT.BODY_FONT_SIZE, false, data.summary);
}

function layoutProjectInformationSlide(slide, metrics, data) {
  const titleHeight = 34;
  const gap = 18;
  const bodyTop = metrics.top + titleHeight + 16;
  const leftWidth = (metrics.contentWidth - gap) * 0.65;
  const rightWidth = metrics.contentWidth - leftWidth - gap;
  const rowGap = 9;
  let fieldHeight = 48;
  const labelValueMarkers = [
    ['{{PROJECT_NAME}}', data.projectName],
    ['{{PROJECT_DESCRIPTION}}', data.projectDescription],
    ['{{PROJECT_TYPE}}', data.projectType],
    ['{{TARGET_AMOUNT}}', data.targetAmount],
    ['{{PUBLIC_URL}}', data.publicUrl],
    ['{{CONTACT_PERSON}}', data.contactPerson],
    ['{{CONTACT_PHONE}}', data.contactPhone],
    ['{{CONTACT_EMAIL}}', data.contactEmail],
    ['{{NOTE}}', data.note]
  ];

  layoutReportTextBox(slide, 'Project Information', { left: metrics.left, top: metrics.top, width: metrics.contentWidth, height: titleHeight }, REPORT_LAYOUT.TITLE_FONT_SIZE, true, 'Project Information');

  fieldHeight = Math.min(fieldHeight, (metrics.contentBottom - bodyTop - (rowGap * (labelValueMarkers.length - 1))) / labelValueMarkers.length);
  labelValueMarkers.forEach((item, idx) => {
    layoutReportTextBox(slide, item[0], {
      left: metrics.left,
      top: bodyTop + ((fieldHeight + rowGap) * idx),
      width: leftWidth,
      height: fieldHeight
    }, REPORT_LAYOUT.BODY_FONT_SIZE, false, item[1]);
  });

  const qrSize = 5 * REPORT_LAYOUT.PT_PER_CM;
  const qrLeft = metrics.left + leftWidth + gap + ((rightWidth - qrSize) / 2);
  const qrTop = bodyTop + 20;
  layoutReportTextBox(slide, '{{QR_CODE}}', { left: qrLeft, top: qrTop, width: qrSize, height: qrSize }, REPORT_LAYOUT.BODY_FONT_SIZE, false, '');
  layoutReportTextBox(slide, 'สแกนเพื่อเข้าชมโครงการ', { left: metrics.left + leftWidth + gap, top: qrTop + qrSize + 10, width: rightWidth, height: 28 }, REPORT_LAYOUT.BODY_FONT_SIZE, false, 'สแกนเพื่อเข้าชมโครงการ');
}

function layoutDonationDetailSlide(slide, metrics) {
  const titleHeight = 30;
  const periodHeight = 32;
  const headerHeight = 22;
  const tableTop = metrics.top + titleHeight + periodHeight + 34;
  const tableBottom = metrics.contentBottom - 12;
  const rowHeight = Math.min(22, (tableBottom - tableTop - headerHeight) / REPORT_CONFIG.ROWS_PER_PAGE);
  const tableHeight = headerHeight + (rowHeight * REPORT_CONFIG.ROWS_PER_PAGE);
  const columns = [
    ['NO', 0.08],
    ['DATE', 0.16],
    ['NAME', 0.28],
    ['BANK', 0.18],
    ['AMOUNT', 0.15],
    ['STATUS', 0.15]
  ];
  let currentLeft = metrics.left;

  layoutReportTextBox(slide, 'Donation Detail', { left: metrics.left, top: metrics.top, width: metrics.contentWidth, height: titleHeight }, REPORT_LAYOUT.TITLE_FONT_SIZE, true, 'Donation Detail');
  layoutReportTextBox(slide, '{{REPORT_PERIOD}}', { left: metrics.left, top: metrics.top + titleHeight, width: metrics.contentWidth, height: periodHeight }, REPORT_LAYOUT.BODY_FONT_SIZE, false, '');
  layoutReportTableByText(slide, '{{NO_01}}', { left: metrics.left, top: tableTop, width: metrics.contentWidth, height: tableHeight });

  columns.forEach(col => {
    const colWidth = metrics.contentWidth * col[1];
    for (let i = 1; i <= REPORT_CONFIG.ROWS_PER_PAGE; i++) {
      const no = String(i).padStart(2, '0');
      layoutReportTextBox(slide, `{{${col[0]}_${no}}}`, {
        left: currentLeft,
        top: tableTop + headerHeight + ((i - 1) * rowHeight),
        width: colWidth,
        height: rowHeight
      }, REPORT_LAYOUT.TABLE_FONT_SIZE, false, '');
    }
    currentLeft += colWidth;
  });

  for (let i = 1; i <= REPORT_CONFIG.ROWS_PER_PAGE; i++) {
    const no = String(i).padStart(2, '0');
    layoutReportTextBox(slide, `{{PHONE_${no}}}`, { left: metrics.left, top: tableBottom, width: 1, height: 1 }, REPORT_LAYOUT.MIN_FONT_SIZE, false, '');
  }
}

function layoutReportTextBox(slide, marker, bounds, fontSize, bold, sampleText) {
  const shapes = findReportShapesByText(slide, marker);
  shapes.forEach(shape => {
    setReportElementBounds(shape, bounds);
    styleReportTextShape(shape, getFittedReportFontSize(sampleText, bounds, fontSize), bold);
  });
}

function layoutReportTableByText(slide, marker, bounds) {
  const tables = findReportTablesByText(slide, marker);
  tables.forEach(table => {
    setReportElementBounds(table, bounds);
    styleReportTable(table, REPORT_LAYOUT.TABLE_FONT_SIZE);
  });
}

function findReportShapesByText(slide, marker) {
  const result = [];
  slide.getPageElements().forEach(el => collectReportShapesByText(el, marker, result));
  return result;
}

function findReportTablesByText(slide, marker) {
  const result = [];
  slide.getTables().forEach(table => {
    try {
      for (let r = 0; r < table.getNumRows(); r++) {
        for (let c = 0; c < table.getNumColumns(); c++) {
          if (table.getCell(r, c).getText().asString().indexOf(marker) !== -1) {
            result.push(table);
            return;
          }
        }
      }
    } catch (e) {
      // Ignore malformed table cells.
    }
  });
  return result;
}

function collectReportShapesByText(el, marker, result) {
  try {
    const type = el.getPageElementType();
    if (type === SlidesApp.PageElementType.SHAPE) {
      const shape = el.asShape();
      if (shape.getText && shape.getText().asString().indexOf(marker) !== -1) {
        result.push(shape);
      }
    } else if (type === SlidesApp.PageElementType.GROUP) {
      el.asGroup().getChildren().forEach(child => collectReportShapesByText(child, marker, result));
    }
  } catch (e) {
    // Ignore non-text elements.
  }
}

function setReportElementBounds(el, bounds) {
  try {
    el.setLeft(bounds.left);
    el.setTop(bounds.top);
    el.setWidth(bounds.width);
    el.setHeight(bounds.height);
  } catch (e) {
    // Some grouped elements cannot be resized independently.
  }
}

function styleReportTextShape(shape, fontSize, bold) {
  try {
    const textRange = shape.getText();
    textRange.getTextStyle()
      .setFontFamily(REPORT_LAYOUT.FONT_FAMILY)
      .setFontSize(fontSize)
      .setBold(!!bold);
    textRange.getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.START);
    shape.setContentAlignment(SlidesApp.ContentAlignment.MIDDLE);
  } catch (e) {
    // Keep generation running even if a placeholder has no editable text style.
  }
}

function styleReportTable(table, fontSize) {
  try {
    for (let r = 0; r < table.getNumRows(); r++) {
      for (let c = 0; c < table.getNumColumns(); c++) {
        const textRange = table.getCell(r, c).getText();
        textRange.getTextStyle()
          .setFontFamily(REPORT_LAYOUT.FONT_FAMILY)
          .setFontSize(fontSize)
          .setBold(r === 0);
        textRange.getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.START);
      }
    }
  } catch (e) {
    // Keep generation running if table styling is partially unavailable.
  }
}

function getFittedReportFontSize(text, bounds, preferredSize) {
  const val = String(text || '');
  if (!val) return preferredSize;
  const maxChars = Math.max(12, Math.floor(bounds.width / Math.max(6, preferredSize * 0.35)) * Math.max(1, Math.floor(bounds.height / Math.max(14, preferredSize * 1.2))));
  if (val.length <= maxChars) return preferredSize;
  const fitted = Math.floor(preferredSize * (maxChars / val.length));
  return Math.max(REPORT_LAYOUT.MIN_FONT_SIZE, Math.min(preferredSize, fitted));
}

function normalizeReportFooters(presentation) {
  const slides = presentation.getSlides();
  const metrics = getReportPageMetrics(presentation);
  const totalPages = slides.length;
  slides.forEach((slide, idx) => {
    const footerShapes = getReportFooterShapes(slide);
    removeDuplicateReportFooterShapes(footerShapes);
    const remaining = getReportFooterShapes(slide);
    if (remaining.length === 0) {
      insertReportFooter(slide, metrics, idx + 1, totalPages);
    } else {
      remaining.forEach(shape => {
        const text = shape.getText().asString();
        const isPageLine = text.indexOf('Page ') !== -1 && text.indexOf('SDU Lampang Online Donation System') === -1;
        const bounds = isPageLine
          ? { left: metrics.left, top: metrics.footerTop + metrics.footerHeight - 16, width: metrics.contentWidth, height: 16 }
          : { left: metrics.left, top: metrics.footerTop, width: metrics.contentWidth, height: metrics.footerHeight };
        setReportElementBounds(shape, bounds);
        styleReportTextShape(shape, REPORT_LAYOUT.FOOTER_FONT_SIZE, false);
      });
    }
  });
}

function getReportFooterShapes(slide) {
  const markers = [
    'SDU Lampang Online Donation System',
    'พัฒนาโดย',
    'Copyright',
    'Page '
  ];
  const result = [];
  slide.getPageElements().forEach(el => {
    try {
      if (el.getPageElementType() === SlidesApp.PageElementType.SHAPE) {
        const shape = el.asShape();
        const text = shape.getText().asString();
        if (markers.some(marker => text.indexOf(marker) !== -1)) {
          result.push(shape);
        }
      }
    } catch (e) {
      // Ignore non-text elements.
    }
  });
  return result;
}

function removeDuplicateReportFooterShapes(shapes) {
  const byText = {};
  shapes.forEach(shape => {
    const text = shape.getText().asString().trim();
    if (!byText[text] || shape.getTop() > byText[text].getTop()) {
      if (byText[text]) {
        byText[text].remove();
      }
      byText[text] = shape;
    } else {
      shape.remove();
    }
  });
}

function insertReportFooter(slide, metrics, pageNumber, totalPages) {
  const footerText = [
    `SDU Lampang Online Donation System (Version ${REPORT_CONFIG.VERSION})`,
    'พัฒนาโดย นายชูเกียรติ กุศลสถิตย์ มหาวิทยาลัยสวนดุสิต ศูนย์การศึกษาลำปาง',
    'Copyright © 2026 All Rights Reserved.',
    `Page ${pageNumber} of ${totalPages}`
  ].join('\n');
  const shape = slide.insertTextBox(footerText, metrics.left, metrics.footerTop, metrics.contentWidth, metrics.footerHeight);
  styleReportTextShape(shape, REPORT_LAYOUT.FOOTER_FONT_SIZE, false);
}

// ===== HELPER FUNCTIONS FOR REPORT =====

/**
 * แยกข้อมูลอาร์เรย์ออกเป็นชุดละตามจำนวนที่กำหนด
 */
function chunkArray(array, size) {
  const result = [];
  for (let i = 0; i < array.length; i += size) {
    result.push(array.slice(i, i + size));
  }
  return result;
}

/**
 * ค้นหาตำแหน่งและแทนที่ Shape ที่มีข้อความ placeholder ด้วยรูปภาพ
 */
function replaceImagePlaceholder(slide, placeholderText, imageBlob) {
  if (!imageBlob) {
    console.log(`[Report Gen] Image Blob is null for ${placeholderText} (false)`);
    return false;
  }
  
  const pageElements = slide.getPageElements();

  for (const el of pageElements) {
    try {
      if (el.getPageElementType() === SlidesApp.PageElementType.SHAPE) {
        const shape = el.asShape();
        const text = shape.getText().asString();

        if (text.indexOf(placeholderText) !== -1) {
          const left = el.getLeft();
          const top = el.getTop();
          const width = el.getWidth();
          const height = el.getHeight();

          el.remove();

          const image = slide.insertImage(imageBlob);
          fitReportImageInBounds(image, left, top, width, height);

          console.log(`[Report Gen] Found and replaced image placeholder: ${placeholderText} (true)`);
          return true;
        }
      }
    } catch (err) {
      // skip non-text element
    }
  }

  console.log(`[Report Gen] Image placeholder NOT found: ${placeholderText} (false)`);
  return false;
}

function fitReportImageInBounds(image, left, top, width, height) {
  const originalWidth = image.getWidth();
  const originalHeight = image.getHeight();
  if (!originalWidth || !originalHeight) {
    image.setLeft(left);
    image.setTop(top);
    image.setWidth(width);
    image.setHeight(height);
    return;
  }

  const scale = Math.min(width / originalWidth, height / originalHeight);
  const fittedWidth = originalWidth * scale;
  const fittedHeight = originalHeight * scale;
  image.setWidth(fittedWidth);
  image.setHeight(fittedHeight);
  image.setLeft(left + ((width - fittedWidth) / 2));
  image.setTop(top + ((height - fittedHeight) / 2));
}

/**
 * แปลง Base64 String เป็น Image Blob
 */
function getBlobFromBase64(base64Data, fileName) {
  try {
    const base64Content = base64Data.replace(/^data:[^;]+;base64,/, '');
    const bytes = Utilities.base64Decode(base64Content);
    return Utilities.newBlob(bytes, 'image/png', fileName);
  } catch (e) {
    console.error('Error decoding base64 image:', e);
    return null;
  }
}

/**
 * ค้นหาและดึง Blob ของโลโก้
 */
function getLogoBlob(settings) {
  const url = settings.ProjectCoverUrl;
  if (!url) return null;
  
  try {
    let cleanUrl = url;
    if (url.indexOf('drive.google.com') !== -1) {
      const match = url.match(/id=([^&]+)/) || url.match(/\/file\/d\/([^/]+)/);
      if (match && match[1]) {
        cleanUrl = 'https://docs.google.com/uc?export=download&id=' + match[1];
      }
    }
    
    const resp = UrlFetchApp.fetch(cleanUrl, { muteHttpExceptions: true });
    if (resp.getResponseCode() === 200) {
      return resp.getBlob();
    }
  } catch (e) {
    console.error('Error fetching logo image:', e);
  }
  return null;
}

/**
 * สร้าง Website QR Code แบบไดนามิกจาก URL ของหน้าเว็บไซต์โครงการ (publicUrl)
 */
function getQRCodeBlob(publicUrl) {
  try {
    const targetUrl = String(publicUrl || 'https://donation-system-beige.vercel.app').trim();
    const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&format=png&margin=10&data=${encodeURIComponent(targetUrl)}`;
    const resp = UrlFetchApp.fetch(qrApiUrl, { muteHttpExceptions: true });
    if (resp.getResponseCode() === 200) {
      return resp.getBlob().setName('website-qr.png');
    }
    console.warn('[Report Gen] Website QR API returned status:', resp.getResponseCode());
  } catch (e) {
    console.error('Error generating Website QR code:', e);
  }
  return null;
}

/**
 * จัดรูปแบบตัวเลขสำหรับแสดงในรายงาน เช่น 1234567.89 -> "1,234,567.89"
 */
function formatNumberForReport(val) {
  const num = parseFloat(String(val).replace(/,/g, ''));
  if (isNaN(num)) return '0';
  if (num % 1 === 0) {
    return num.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  } else {
    return num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
}

/**
 * แปลงสถานะรายการบริจาคเป็นภาษาไทย
 */
function translateStatus(status) {
  const s = String(status || '').toLowerCase().trim();
  const map = {
    'approved': 'อนุมัติ',
    'pending': 'รอตรวจสอบ',
    'rejected': 'ไม่อนุมัติ'
  };
  return map[s] || status || '-';
}

/**
 * สร้างบทวิเคราะห์รายงานบริจาคแบบย่ออัตโนมัติ (Executive Summary)
 */
function generateExecutiveSummary(stats, settings, donations) {
  const projName = settings.ProjectName || 'โครงการบริจาค';
  const totalAmount = formatNumberForReport(stats.totalAmount);
  const openingBalance = formatNumberForReport(stats.openingBalance || 0);
  const projectTotalAmount = formatNumberForReport(stats.projectTotalAmount !== undefined ? stats.projectTotalAmount : stats.totalAmount);
  const totalDonors = stats.totalDonors;
  const totalRecords = donations.length;
  const targetAmount = formatNumberForReport(stats.targetAmount);
  const progress = stats.progress;
  
  let text = `รายงานสรุปยอดเงินบริจาคโครงการ "${projName}"\n`;
  if (stats.openingBalance > 0) {
    text += `โครงการมียอดยกมาเริ่มต้น ${openingBalance} บาท และมียอดเงินบริจาคในระบบรวม ${totalAmount} บาท `;
    text += `(รวมเป็นเงินโครงการทั้งสิ้น ${projectTotalAmount} บาท) จากผู้บริจาคทั้งหมด ${totalDonors} คน `;
  } else {
    text += `มียอดเงินบริจาครวมทั้งสิ้น ${totalAmount} บาท จากผู้บริจาคทั้งหมด ${totalDonors} คน `;
  }
  text += `รวมเป็นจำนวนรายการโอนเงิน ${totalRecords} รายการ\n`;
  
  if (stats.targetAmount > 0) {
    text += `คิดเป็น ${progress}% ของเป้าหมายโครงการที่ตั้งไว้ที่ ${targetAmount} บาท `;
    const checkTotal = stats.projectTotalAmount !== undefined ? stats.projectTotalAmount : stats.totalAmount;
    if (checkTotal >= stats.targetAmount) {
      text += `ซึ่งบรรลุยอดเงินเป้าหมายโครงการเรียบร้อยแล้ว ขอขอบพระคุณผู้บริจาคทุกท่านเป็นอย่างสูง`;
    } else {
      const remaining = formatNumberForReport(stats.remainingAmount);
      text += `โดยยังขาดอีกจำนวน ${remaining} บาท จะบรรลุเป้าหมายโครงการ`;
    }
  } else {
    text += `ขอขอบพระคุณผู้บริจาคทุกท่านเป็นอย่างสูงที่ร่วมสนับสนุนโครงการของเรา`;
  }
  return text;
}

/**
 * แทนที่ข้อความ Mapping ทั้งหมดภายใน Presentation
 */
function replaceAllTextInPresentation(presentation, placeholder, value) {
  const valStr = (value === null || value === undefined) ? '' : String(value);
  presentation.getSlides().forEach(slide => {
    replaceAllTextInSlide(slide, placeholder, valStr);
  });
}

/**
 * แทนที่ข้อความภายในสไลด์เดียว (รองรับ Shapes, Tables, และ Groups)
 */
function replaceAllTextInSlide(slide, placeholder, value) {
  const valStr = (value === null || value === undefined) ? '' : String(value);
  
  // 1. ตรวจสอบ Shapes
  slide.getShapes().forEach(shape => {
    if (shape.getText()) {
      shape.getText().replaceAllText(placeholder, valStr);
    }
  });
  
  // 2. ตรวจสอบ Tables
  slide.getTables().forEach(table => {
    for (let r = 0; r < table.getNumRows(); r++) {
      for (let c = 0; c < table.getNumColumns(); c++) {
        const cell = table.getCell(r, c);
        if (cell.getText()) {
          cell.getText().replaceAllText(placeholder, valStr);
        }
      }
    }
  });
  
  // 3. ตรวจสอบ Groups
  slide.getGroups().forEach(group => {
    replaceTextInGroup(group, placeholder, valStr);
  });
}

/**
 * แทนที่ข้อความภายใน Group แบบ recursive
 */
function replaceTextInGroup(group, placeholder, value) {
  group.getChildren().forEach(child => {
    const type = child.getPageElementType();
    if (type === SlidesApp.PageElementType.SHAPE) {
      const shape = child.asShape();
      if (shape.getText()) {
        shape.getText().replaceAllText(placeholder, value);
      }
    } else if (type === SlidesApp.PageElementType.TABLE) {
      const table = child.asTable();
      for (let r = 0; r < table.getNumRows(); r++) {
        for (let c = 0; c < table.getNumColumns(); c++) {
          const cell = table.getCell(r, c);
          if (cell.getText()) {
            cell.getText().replaceAllText(placeholder, value);
          }
        }
      }
    } else if (type === SlidesApp.PageElementType.GROUP) {
      replaceTextInGroup(child.asGroup(), placeholder, value);
    }
  });
}

/**
 * จัดรูปแบบตาราง Top Donors เป็นข้อความหลายบรรทัด
 */
function formatTopDonorsTable(topDonors) {
  if (!topDonors || topDonors.length === 0) return 'ไม่มีข้อมูลผู้บริจาคสูงสุด';
  return topDonors.map((d, idx) => {
    const name = d.name || 'ไม่ประสงค์ออกนาม';
    const amount = formatNumberForReport(d.total);
    const count = d.count;
    return `${idx + 1}. ${name} - ยอดรวม ${amount} บาท (${count} ครั้ง)`;
  }).join('\n');
}

/**
 * ฟังก์ชันทดสอบระบบสร้างรายงาน PDF
 * เรียกใช้ใน Script Editor: เลือก runReportTests แล้วกด Run
 */
function runReportTests() {
  console.log('=== เริ่มต้นทดสอบการสร้างรายงาน PDF ===');
  try {
    const options = {
      startDate: null,
      endDate: null,
      note: 'ทดสอบสร้างรายงานอัตโนมัติ (Integration Test)',
      chartImageBase64: null // จำลองแบบไม่มีรูปชาร์ต
    };
    
    console.log('1. กำลังรัน generateDonationReport...');
    const result = generateDonationReport(options);
    
    console.log('2. ผลลัพธ์การรัน:', JSON.stringify(result));
    if (result.success) {
      console.log('✔ ทดสอบการสร้างรายงาน PDF สำเร็จ!');
      console.log('   - ID ไฟล์ PDF:', result.pdfId);
      console.log('   - URL ไฟล์ PDF:', result.pdfUrl);
      console.log('   - ชื่อไฟล์:', result.fileName);
    } else {
      throw new Error('การสร้างรายงานล้มเหลว: ' + result.message);
    }
  } catch (error) {
    console.error('❌ การทดสอบล้มเหลว:', error.message);
  }
  console.log('=== สิ้นสุดการทดสอบ ===');
}

/**
 * Wrapper สำหรับการบันทึกรายการบริจาค
 */
function saveDonation(data) {
  return createDonation(data);
}

/**
 * Wrapper สำหรับการส่งรายการบริจาค
 */
function submitDonation(data) {
  return createDonation(data);
}

/**
 * Wrapper สำหรับการสร้างรายงาน
 */
function generateReport(options) {
  return generateDonationReport(options);
}


