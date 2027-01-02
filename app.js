/* ==========================================================================
   AI·BUFF 开放平台 — Round 2 前台交互逻辑
   严格对齐 /api/* 契约（多规格 variants、核款隔离、状态机、白话卡片）
   ========================================================================== */
'use strict';

(function () {
  const ECOSYSTEMS = [
    { id: 'all', name: '全平台', color: '#F5A623' },
    { id: 'openai', name: 'OpenAI / ChatGPT', color: '#10A37F' },
    { id: 'gemini', name: 'Google / Gemini', color: '#2563EB' },
    { id: 'claude', name: 'Anthropic / Claude', color: '#D97757' },
    { id: 'grok', name: 'Grok / X', color: '#0F172A' },
    { id: 'coding', name: 'AI 编程 IDE', color: '#0EA5E9' },
    { id: 'tools', name: '视频 / 设计 / 办公', color: '#7C3AED' }
  ];

  const SCENES = {
    chat: { feature: 'chat', label: '日常聊天' },
    coding: { feature: 'codex', label: '写代码' },
    topup: { feature: 'topup', label: '充自己号' },
    pro: { feature: 'pro', label: '专业高配' }
  };

  const state = {
    health: {
      demoMode: false,
      publicBaseUrl: '',
      payContact: '请在订单页联系站长微信核对收款后发号',
      alipayUrl: '',
      wechatPayUrl: ''
    },
    user: null,
    activeTab: 'market',
    products: [],
    allProducts: [],
    productStats: null,
    marketTrends: null,
    filters: {
      category: 'all',
      delivery: 'all',
      feature: '',
      quickPill: 'all',
      q: '',
      sort: 'default',
      priceDir: 'asc'
    },
    draftFilters: null,
    resources: [],
    resourceMode: 'public',
    resourceCategory: 'all',
    mySubmissions: [],
    myClaims: [],
    orders: [],
    orderStatusTab: 'all',
    revealedOrderIds: new Set(),
    expandedOrderEvents: new Set(),
    pendingActionAfterAuth: null,
    pendingOrderDraft: null,
    searchTimer: null
  };

  /* ==================== 工具函数 ==================== */
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(val) {
    if (!val) return '-';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatPriceParts(num) {
    const n = Number(num || 0);
    const fixed = Number.isFinite(n) ? n.toFixed(2) : '0.00';
    const [intPart, decPart] = fixed.split('.');
    return { intPart, decPart, full: fixed };
  }

  let toastTimer = null;
  function clearToast() {
    clearTimeout(toastTimer);
    const el = document.getElementById('toastEl');
    if (el) el.classList.add('hidden');
  }

  function showToast(msg) {
    const el = document.getElementById('toastEl');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 2600);
  }

  const BUYER_CONTACT_STORAGE_KEY = 'ab_buyer_contact';

  function getSavedBuyerContact() {
    try {
      return String(localStorage.getItem(BUYER_CONTACT_STORAGE_KEY) || '').trim();
    } catch (_e) {
      return '';
    }
  }

  function saveBuyerContact(val) {
    const clean = String(val || '').trim();
    try {
      if (clean) localStorage.setItem(BUYER_CONTACT_STORAGE_KEY, clean);
      else localStorage.removeItem(BUYER_CONTACT_STORAGE_KEY);
    } catch (_e) {
      // ignore private browsing quota errors
    }
  }

  function setInlineError(container, msg) {
    if (!container) return;
    let box = container.querySelector('.inline-error');
    if (!msg) {
      if (box) box.remove();
      return;
    }
    if (!box) {
      box = document.createElement('div');
      box.className = 'inline-error';
      container.prepend(box);
    }
    box.textContent = msg;
  }

  async function copyText(text, successMsg) {
    const raw = String(text || '');
    if (!raw) {
      showToast('没有可复制的内容');
      return;
    }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(raw);
      } else {
        const ta = document.createElement('textarea');
        ta.value = raw;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(successMsg || '已复制到剪贴板');
    } catch (_err) {
      showToast('复制失败，请长按文本手动复制');
    }
  }

  const LIVE_API_ORIGIN = 'https://node.tailcf6b7c.ts.net';
  const LIVE_GUEST_TOKEN_KEY = 'ab_live_guest_token';
  const ALIPAY_DIRECT_URL = 'https://qr.alipay.com/tsx12521okq5ppdda40ha55';
  const WECHAT_QR_IMG_LOCAL = './assets/pay/wechat-qr.jpg?v=20270102-1920';
  const ALIPAY_QR_IMG_LOCAL = './assets/pay/alipay-qr.png';
  const FIXED_WECHAT_QR_LOCAL = {
    '55.00': './assets/pay/fixed/wechat/55.00.jpg',
    '94.00': './assets/pay/fixed/wechat/94.00.jpg',
    '140.00': './assets/pay/fixed/wechat/140.00.jpg',
  };
  let liveApiOnline = true;

  function getStoredGuestToken() {
    try {
      return localStorage.getItem(LIVE_GUEST_TOKEN_KEY) || '';
    } catch (_e) {
      return '';
    }
  }

  function saveStoredGuestToken(token) {
    if (!token) return;
    try {
      localStorage.setItem(LIVE_GUEST_TOKEN_KEY, String(token));
    } catch (_e) {
      // ignore storage quota errors
    }
  }

  async function tryLiveBackendFetch(url, options = {}) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), options.timeoutMs || 12000) : null;
    try {
      const headers = { ...(options.headers || {}) };
      const guestToken = getStoredGuestToken();
      if (guestToken) headers['X-Guest-Token'] = guestToken;
      let body = options.body;
      if (body !== undefined && body !== null && typeof body !== 'string') {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(body);
      }
      const res = await fetch(`${LIVE_API_ORIGIN}${url}`, {
        method: options.method || 'GET',
        headers,
        body,
        mode: 'cors',
        credentials: 'omit',
        signal: ctrl ? ctrl.signal : undefined
      });
      let data = {};
      try {
        data = await res.json();
      } catch (_e) {
        data = {};
      }
      if (data && data.guestToken) {
        saveStoredGuestToken(data.guestToken);
      }
      liveApiOnline = true;
      if (!res.ok) {
        const err = new Error(data.error || data.message || `请求失败 (${res.status})`);
        err.status = res.status;
        err.isHttpError = true;
        throw err;
      }
      return data;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function apiFetch(url, options = {}) {
    const demo = window.__AIBUFF_DEMO_DATA__ || { products: [], resources: [] };
    const cleanUrl = String(url || '');
    const method = String(options.method || 'GET').toUpperCase();

    try {
      return await tryLiveBackendFetch(cleanUrl, options);
    } catch (err) {
      if (err && err.isHttpError) {
        throw err;
      }
      liveApiOnline = false;
    }

    if (cleanUrl === '/api/health') {
      return {
        demoMode: false,
        publicBaseUrl: '',
        payContact: '付款后如未自动同步，请复制订单号联系站长微信核款发号',
        alipayUrl: ALIPAY_DIRECT_URL,
        wechatPayUrl: WECHAT_QR_IMG_LOCAL,
        alipayQrImage: ALIPAY_QR_IMG_LOCAL,
        wechatQrImage: WECHAT_QR_IMG_LOCAL
      };
    }
    if (cleanUrl === '/api/auth/me') {
      return { user: null };
    }
    if (cleanUrl === '/api/market-trends') {
      return demo.marketTrends || { ok: false, plans: {}, slugMap: {} };
    }
    if (cleanUrl.startsWith('/api/products/')) {
      const idStr = decodeURIComponent(cleanUrl.slice('/api/products/'.length).split('?')[0]);
      const found = demo.products.find((p) => String(p.id) === idStr || p.slug === idStr);
      if (!found) throw new Error('商品不存在');
      return { item: found, product: found };
    }
    if (cleanUrl.startsWith('/api/products')) {
      const qs = cleanUrl.includes('?') ? cleanUrl.split('?')[1] : '';
      const params = new URLSearchParams(qs);
      const cat = params.get('category') || 'all';
      const del = params.get('delivery') || 'all';
      const feat = params.get('feature') || '';
      const q = (params.get('q') || '').trim().toLowerCase();
      const sort = params.get('sort') || 'default';
      let items = demo.products.slice();
      if (cat !== 'all') items = items.filter((p) => p.category === cat);
      if (del !== 'all') items = items.filter((p) => p.deliveryType === del);
      if (feat === 'chat') items = items.filter((p) => (p.sceneTags || []).includes('日常聊天'));
      if (feat === 'codex') items = items.filter((p) => p.codexSupport === 'full' || p.antigravitySupport === 'supported' || p.category === 'coding');
      if (feat === 'topup') items = items.filter((p) => p.deliveryType === 'topup');
      if (feat === 'pro') items = items.filter((p) => /100|200|500|Ultra|Max|Heavy|高配/i.test(String(p.usdTier || '') + ' ' + String(p.tierGroup || '')));
      if (feat === 'promo' || feat === 'wool') items = items.filter((p) => p.tierGroup === '官方羊毛' || (p.sceneTags || []).some((t) => /羊毛/.test(String(t))));
      if (feat === 'warranty30') items = items.filter((p) => Number(p.warrantyDays || 0) >= 30);
      if (q) {
        items = items.filter((p) => (p.name + ' ' + p.subtitle + ' ' + p.plainDesc + ' ' + p.categoryLabel).toLowerCase().includes(q));
      }
      if (sort === 'price_asc') {
        items.sort((a, b) => (Number(a.price) || 999999) - (Number(b.price) || 999999));
      } else if (sort === 'price_desc') {
        items.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
      } else {
        items.sort((a, b) => (Number(a.sortOrder) || 999) - (Number(b.sortOrder) || 999));
      }
      return { items };
    }
    if (cleanUrl.startsWith('/api/resources/mine')) {
      return { submissions: [], claims: [] };
    }
    if (cleanUrl.startsWith('/api/resources')) {
      const qs = cleanUrl.includes('?') ? cleanUrl.split('?')[1] : '';
      const params = new URLSearchParams(qs);
      const rcat = params.get('category') || 'all';
      let items = demo.resources.slice();
      if (rcat !== 'all') items = items.filter((r) => r.category === rcat);
      return { items };
    }
    if (cleanUrl === '/api/orders' && method === 'GET') {
      return { items: [] };
    }
    const offErr = new Error('实时下单服务暂时离线，请扫码付款后复制订单信息联系客服处理');
    offErr.isOffline = true;
    throw offErr;
  }

  /* ==================== 字段映射（白话卡片 + 多规格） ==================== */
  function normalizeCategory(raw) {
    const val = String(raw || '').toLowerCase();
    if (val.includes('openai') || val.includes('gpt') || val.includes('codex')) return 'openai';
    if (val.includes('gemini') || val.includes('google') || val.includes('反重力')) return 'gemini';
    if (val.includes('claude') || val.includes('anthropic')) return 'claude';
    if (val.includes('grok') || val === 'x' || val.includes('twitter')) return 'grok';
    if (val.includes('coding') || val.includes('cursor') || val.includes('kiro') || val.includes('copilot')) return 'coding';
    return 'tools';
  }

  function brandShortName(catKey) {
    if (catKey === 'openai') return 'ChatGPT';
    if (catKey === 'gemini') return 'Gemini';
    if (catKey === 'claude') return 'Claude';
    if (catKey === 'grok') return 'Grok';
    if (catKey === 'coding') return 'AI编程';
    return 'AI工具';
  }

  function formatSupportBadge(supportVal, labelVal, prefix) {
    const code = String(supportVal || '').toLowerCase();
    const desc = String(labelVal || '').trim();
    if (code === 'full' || code === 'supported' || supportVal === true) {
      return { text: `${prefix} 可用`, detail: desc || '完整支持', cls: 'ok', supported: true };
    }
    if (code === 'partial') {
      return { text: `${prefix} 部分可用`, detail: desc || '部分支持', cls: 'warn', supported: true };
    }
    if (code === 'none' || code === 'unsupported') {
      return { text: `${prefix} 不可用`, detail: desc || '不支持', cls: 'no', supported: false };
    }
    if (code === 'na') {
      return { text: `${prefix} 不适用`, detail: desc || '不适用', cls: 'no', supported: false };
    }
    if (!desc) return { text: `${prefix} 看说明`, detail: '见详情说明', cls: 'no', supported: false };
    if (/不支持|不可用|不含|无|不适用/.test(desc)) return { text: `${prefix} 不可用`, detail: desc, cls: 'no', supported: false };
    if (/部分|限|概率|需/.test(desc)) return { text: `${prefix} 部分可用`, detail: desc, cls: 'warn', supported: true };
    return { text: `${prefix} 可用`, detail: desc, cls: 'ok', supported: true };
  }

  function normalizeStock(rawStatus, rawCount, fulfillMode, requiresManualConfirm) {
    const s = String(rawStatus || '').trim();
    const count = rawCount === null || rawCount === undefined ? null : Number(rawCount);
    if (fulfillMode === 'inquiry') {
      return { label: s || '先问客服', cls: 'manual', canOrder: false };
    }
    if (s.includes('售罄') || s.includes('缺货') || count === 0) {
      return { label: '已售罄', cls: 'out', canOrder: false };
    }
    if (requiresManualConfirm || s.includes('人工') || s.includes('现开') || s.includes('先问')) {
      return { label: s || '人工确认', cls: 'manual', canOrder: true };
    }
    if (count !== null && count > 0 && count <= 3) {
      return { label: `仅剩 ${count} 件`, cls: 'low', canOrder: true };
    }
    if (s.includes('少') || s.includes('紧张') || (count !== null && count > 3 && count <= 8)) {
      return { label: '余量紧张', cls: 'low', canOrder: true };
    }
    return {
      label: '现货充足',
      cls: 'abundant',
      canOrder: true
    };
  }

  function normalizeVariant(v) {
    const fulfillMode = v.fulfillMode || v.fulfill_mode || 'manual';
    const deliveryType = v.deliveryType || v.delivery_type || 'account';
    const deliveryLabel = v.deliveryLabel || v.delivery_label || (deliveryType === 'topup' ? '本人号代充' : deliveryType === 'service' ? '配套服务' : deliveryType === 'inquiry' ? '按需另询' : '成品号');
    return {
      id: v.id,
      productId: v.productId || v.product_id,
      name: v.name || '默认规格',
      price: Number(v.price || 0),
      deliveryType,
      deliveryLabel,
      fulfillMode,
      warrantyDays: Number(v.warrantyDays ?? v.warranty_days ?? 0),
      warrantyDesc: v.warrantyDesc || v.warranty_desc || '',
      codexSupport: v.codexSupport || v.codex_support || 'na',
      codexLabel: v.codexLabel || v.codex_label || '不适用',
      antigravitySupport: v.antigravitySupport || v.antigravity_support || 'na',
      antigravityLabel: v.antigravityLabel || v.antigravity_label || '不适用',
      requiresTargetAccount: Boolean(v.requiresTargetAccount ?? v.requires_target_account),
      requiresManualConfirm: Boolean(v.requiresManualConfirm ?? v.requires_manual_confirm),
      stockCount: Number(v.stockCount ?? v.stock_count ?? 0)
    };
  }

  function getBrandVectorSvg(catKey, slug) {
    if (catKey === 'openai') {
      return (
        '<div class="brand-mark-stack">' +
          '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M11.6 3.1a3.9 3.9 0 0 1 6.1 1.7 3.9 3.9 0 0 1 2.7 5.7 3.9 3.9 0 0 1-1.6 6.2 3.9 3.9 0 0 1-6.1 1.8 3.9 3.9 0 0 1-6-1.8 3.9 3.9 0 0 1-1.6-6.2 3.9 3.9 0 0 1 2.7-5.7 3.9 3.9 0 0 1 3.8-1.7Z"/>' +
            '<path d="M9.4 7.7 14.6 10.7v4.6l-5.2-3V7.7Z" opacity="0.22" fill="currentColor" stroke="none"/>' +
            '<polygon points="12,8.4 15.1,10.2 15.1,13.8 12,15.6 8.9,13.8 8.9,10.2" stroke-width="1.7"/>' +
          '</svg>' +
          '<span class="brand-tile-label">GPT</span>' +
        '</div>'
      );
    }
    if (catKey === 'gemini') {
      return (
        '<div class="brand-mark-stack">' +
          '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">' +
            '<path d="M11.2 2.4c.7 4.4 4.1 7.8 8.5 8.5-4.4.7-7.8 4.1-8.5 8.5-.7-4.4-4.1-7.8-8.5-8.5 4.4-.7 7.8-4.1 8.5-8.5Z"/>' +
            '<path d="M18.6 14.2c.3 1.7 1.6 3 3.3 3.3-1.7.3-3 1.6-3.3 3.3-.3-1.7-1.6-3-3.3-3.3 1.7-.3 3-1.6 3.3-3.3Z" opacity="0.92"/>' +
          '</svg>' +
          '<span class="brand-tile-label">Gemini</span>' +
        '</div>'
      );
    }
    if (catKey === 'claude') {
      return '<div class="brand-mark-stack"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/><line x1="18.4" y1="5.6" x2="5.6" y2="18.4"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/></svg><span class="brand-tile-label">Claude</span></div>';
    }
    if (catKey === 'grok') {
      return '<div class="brand-mark-stack"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><line x1="7.5" y1="16.5" x2="16.5" y2="7.5"/><line x1="8" y1="8" x2="16" y2="16"/></svg><span class="brand-tile-label">Grok</span></div>';
    }
    if (catKey === 'coding') {
      return '<div class="brand-mark-stack"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="13.5" y1="5" x2="10.5" y2="19"/></svg><span class="brand-tile-label">IDE</span></div>';
    }
    const s = String(slug || '').toLowerCase();
    if (s.includes('kling') || s.includes('capcut') || s.includes('heygen') || s.includes('dreamina') || s.includes('suno')) {
      return '<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><polygon points="10,9.5 16,12 10,14.5" fill="currentColor" stroke="none"/></svg>';
    }
    if (s.includes('canva') || s.includes('muse')) {
      return '<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><circle cx="9.5" cy="10" r="1.1" fill="currentColor"/><circle cx="14.5" cy="10" r="1.1" fill="currentColor"/><circle cx="10" cy="14.5" r="1.1" fill="currentColor"/></svg>';
    }
    if (s.includes('verify') || s.includes('sms') || s.includes('antigravity-scan')) {
      return '<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-3.5 7-9V5.5L12 3 5 5.5V13c0 5.5 7 9 7 9Z"/><polyline points="9.2 12.2 11.2 14.2 15.2 10.2"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
  }

  function getSceneBadgeMeta(p) {
    if (p.isBlankNoMember) {
      return {
        cls: 'scene-blank',
        label: '空号示意',
        svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="4" y="6" width="16" height="12" rx="2" stroke-dasharray="3 2"/><line x1="8" y1="12" x2="16" y2="12"/></svg>'
      };
    }
    const tierStr = String(p.usdTier || '');
    if (tierStr.includes('100') || tierStr.includes('200') || tierStr.includes('500') || tierStr.includes('Max') || tierStr.includes('Ultra')) {
      return {
        cls: 'scene-pro',
        label: '高配算力',
        svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><polygon points="6,4 18,4 22,9.5 12,20 2,9.5"/></svg>'
      };
    }
    if (p.codexSupport === 'full' || p.antigravitySupport === 'supported') {
      return {
        cls: 'scene-coding',
        label: '写代码适用',
        svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="13.5" y1="5" x2="10.5" y2="19"/></svg>'
      };
    }
    if (p.deliveryType === 'topup') {
      return {
        cls: 'scene-topup',
        label: '充自己号',
        svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/></svg>'
      };
    }
    if (p.category === 'tools') {
      return {
        cls: 'scene-creative',
        label: '工具配套',
        svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.4-2.4 1.7-2.9Z"/></svg>'
      };
    }
    return {
      cls: 'scene-chat',
      label: '日常问答',
      svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg>'
    };
  }

  function cleanVariantDisplayName(rawName) {
    const s = String(rawName || '默认规格').trim();
    const cleaned = s.replace(/（¥[\d.,]+(?:\s*[·•]\s*|\s*-\s*)?/g, (m) => (m.endsWith('·') || m.endsWith('•') || m.endsWith('-') || m.endsWith(' ') ? '（' : ''));
    return cleaned.replace(/（\s*¥[\d.,]+\s*）/g, '').replace(/（\s*）/g, '').trim() || s;
  }

  function getDeliveryInlineHint(deliveryLabel) {
    const d = String(deliveryLabel || '');
    if (d.includes('代充') || d.includes('自己号') || d.includes('本人号')) {
      return '充到你常用账号，聊天记录保留';
    }
    if (d.includes('配套') || d.includes('验证') || d.includes('接码')) {
      return '用于辅助过验证或接码配合';
    }
    if (d.includes('另询')) {
      return '先联系核对当日现货与方式';
    }
    return '给你现成新号直接登录使用';
  }

  function getWarrantyInlineHint(warrantyDesc) {
    const w = String(warrantyDesc || '');
    if (w.includes('双保')) {
      return '“双保”指期内会员失效或非违规封号均按规则保障';
    }
    if (w.includes('仅保首登') || w.includes('首次登录')) {
      return '“保首登”指仅保障首次能成功登录，后续不包封号';
    }
    if (w.includes('不保官方封号') || w.includes('不保封号')) {
      return '保障期内会员订阅不掉，官方风控封号不在保修范围';
    }
    return '具体保障范围与限制以本规格实际说明为准';
  }

  function normalizeProduct(p) {
    const catKey = normalizeCategory(p.category || p.platform || p.ecosystem);
    const usdTier = p.usdTier || p.usd_tier || '标准档';
    const deliveryType = p.deliveryType || p.delivery_type || 'account';
    const delivery = p.deliveryLabel || p.delivery_label || (deliveryType === 'topup' ? '本人号代充' : deliveryType === 'service' ? '配套服务' : deliveryType === 'inquiry' ? '按需另询' : '成品号');
    const fulfillMode = p.fulfillMode || p.fulfill_mode || 'manual';
    const warrantyDays = Number(p.warrantyDays ?? p.warranty_days ?? 0);
    const warrantySummary = p.warrantyDesc || p.warranty_desc || (warrantyDays ? `保${warrantyDays}天` : '见说明');
    const limitation = p.boundaryDesc || p.boundary_desc || '';
    const codexRaw = p.codexSupport ?? p.codex_support;
    const codexLabel = p.codexLabel || p.codex_label;
    const agRaw = p.antigravitySupport ?? p.antigravity_support;
    const agLabel = p.antigravityLabel || p.antigravity_label;
    const stockCount = p.stockCount ?? p.stock_count ?? p.availableKeysCount;
    const requiresManualConfirm = Boolean(p.requiresManualConfirm ?? p.requires_manual_confirm);
    const stockInfo = normalizeStock(p.stockStatus || p.stock_status, stockCount, fulfillMode, requiresManualConfirm);
    const variants = Array.isArray(p.variants) ? p.variants.map(normalizeVariant) : [];
    const availVariants = variants.filter((v) => v.fulfillMode !== 'inquiry' && v.price > 0 && v.stockCount > 0);
    const purchasableVariants = availVariants.length > 0 ? availVariants : variants.filter((v) => v.fulfillMode !== 'inquiry' && v.price > 0);
    const minVariantObj = purchasableVariants.length > 0
      ? [...purchasableVariants].sort((a, b) => a.price - b.price)[0]
      : null;
    const priceNum = minVariantObj ? minVariantObj.price : Number(p.price || 0);
    const sceneTags = Array.isArray(p.sceneTags) ? p.sceneTags : Array.isArray(p.scene_tags) ? p.scene_tags : [];
    const showAntigravity = catKey === 'gemini' || (agRaw && agRaw !== 'na' && agLabel && agLabel !== '不适用');
    const deliveryModeShort = fulfillMode === 'auto' ? '自动秒发' : fulfillMode === 'inquiry' ? '按需另询' : '人工处理';

    const plainBadge = p.plainBadge || p.plain_badge || p.tierGroup || '热门配置';
    const plainDesc = p.plainDesc || p.plain_desc || p.subtitle || '按需配置 · 透明边界';
    const warrantyBadge = p.warrantyBadge || p.warranty_badge || (warrantyDays >= 30 ? '30天保' : warrantyDays > 0 ? `${warrantyDays}天保` : fulfillMode === 'inquiry' ? '另询' : '保首登');
    const isBlankNoMember = sceneTags.some((t) => String(t).includes('空号')) || /空号|纯空白/.test(plainBadge + plainDesc + (p.badgeText || ''));

    // 商品图方案 1：大品牌矢量图标 + 用途场景小插画，角标只保留交付方式与天数
    let iconText = 'TOOL';
    let iconBg = 'linear-gradient(135deg, #7C3AED, #5B21B6)';
    if (catKey === 'openai') {
      iconText = 'GPT';
      iconBg = 'linear-gradient(135deg, #0F9D7A, #056A51)';
    } else if (catKey === 'gemini') {
      iconText = 'GEM';
      iconBg = 'linear-gradient(135deg, #0EA5E9, #2563EB)';
    } else if (catKey === 'claude') {
      iconText = 'CLD';
      iconBg = 'linear-gradient(135deg, #D97757, #A84D30)';
    } else if (catKey === 'grok') {
      iconText = 'GRK';
      iconBg = 'linear-gradient(135deg, #1E293B, #090D16)';
    } else if (catKey === 'coding') {
      iconText = 'IDE';
      iconBg = 'linear-gradient(135deg, #0284C7, #1D4ED8)';
    }

    const stageDeliveryBadge = isBlankNoMember
      ? '空号'
      : deliveryType === 'topup'
      ? '充自己号'
      : deliveryType === 'service'
      ? '配套'
      : deliveryType === 'inquiry'
      ? '另询'
      : '现成号';

    const tierChipText = isBlankNoMember
      ? '无会员'
      : String(usdTier || '').replace(/\s+/g, '') || '标准';
    const isHighTier = String(usdTier).includes('100') || String(usdTier).includes('200') || String(usdTier).includes('500') || String(usdTier).includes('Max') || String(usdTier).includes('Ultra');

    const brandSvg = getBrandVectorSvg(catKey, p.slug);
    const sceneMeta = getSceneBadgeMeta({
      isBlankNoMember,
      usdTier,
      codexSupport: codexRaw,
      antigravitySupport: agRaw,
      deliveryType,
      category: catKey
    });

    const wearLabel = warrantyDays >= 30 ? '30天稳保' : warrantyDays >= 15 ? '15天双保' : fulfillMode === 'inquiry' ? '人工核价' : '保首登';
    const wearPos = warrantyDays >= 30 ? 8 : warrantyDays >= 15 ? 20 : fulfillMode === 'inquiry' ? 62 : 42;

    // 下半部白底：最多 2 个极简短标签（绝不堆长文字）
    const cardTags = [];
    if (isBlankNoMember) {
      cardTags.push({ text: '⚠️空号不含会员', cls: 'danger' });
      cardTags.push({ text: '需自充', cls: 'warn' });
    } else {
      if (codexRaw === 'full') cardTags.push({ text: '可写代码', cls: 'ok' });
      else if (codexRaw === 'partial') cardTags.push({ text: '短期试写码', cls: 'warn' });
      else if (agRaw === 'supported') cardTags.push({ text: '支持反重力', cls: 'ok' });
      else if (sceneTags.includes('日常聊天')) cardTags.push({ text: '日常问答', cls: 'ok' });

      cardTags.push({
        text: deliveryType === 'topup' ? '充自己号' : deliveryType === 'service' ? '配套服务' : deliveryType === 'inquiry' ? '人工确认' : '现成直登',
        cls: deliveryType === 'topup' ? 'warn' : 'no'
      });
    }

    let stripColor = '#0D9488';
    if (isHighTier) {
      stripColor = '#D97706';
    } else if (deliveryType === 'topup') {
      stripColor = '#2563EB';
    } else if (deliveryType === 'service') {
      stripColor = '#7C3AED';
    } else if (warrantyDays >= 30) {
      stripColor = '#E11D48';
    }

    const hasMultiPrices = variants.length > 1 && new Set(variants.map((v) => v.price)).size > 1;

    return {
      raw: p,
      id: p.id,
      slug: p.slug || '',
      category: catKey,
      brandLabel: brandShortName(catKey),
      iconText,
      iconBg,
      brandSvg,
      sceneMeta,
      tierChipText,
      isHighTier,
      stageTopLeft: stageDeliveryBadge,
      wearLabel,
      wearPos,
      cardTags: cardTags.slice(0, 2),
      title: p.name || p.title || '未命名配置',
      subtitle: p.subtitle || '',
      plainBadge,
      plainDesc,
      warrantyBadge,
      sceneTags,
      isBlankNoMember,
      deliveryModeShort,
      showAntigravity,
      usdTier,
      deliveryType,
      delivery,
      fulfillMode,
      codexSupport: codexRaw,
      antigravitySupport: agRaw,
      price: priceNum,
      minVariant: minVariantObj,
      hasMultiPrices,
      priceText: p.priceText || p.price_text || (priceNum > 0 ? `¥${priceNum}` : '按需另询'),
      codexBadge: formatSupportBadge(codexRaw, codexLabel, 'Codex'),
      agBadge: formatSupportBadge(agRaw, agLabel, '反重力'),
      warrantyDays,
      warrantySummary,
      limitation,
      stockInfo,
      stockCount,
      requiresTargetAccount: Boolean(p.requiresTargetAccount ?? p.requires_target_account),
      requiresManualConfirm,
      variants,
      stripColor
    };
  }

  function normalizeOrderStatus(raw) {
    const s = String(raw || '').toLowerCase();
    if (s === 'pending_pay') return { bucket: 'pending', label: '待付款', cls: 'pending' };
    if (s === 'awaiting_verify') return { bucket: 'pending', label: '待管理员核款', cls: 'pending' };
    if (s === 'paid_processing') return { bucket: 'processing', label: '已核款 · 待发货', cls: 'processing' };
    if (s === 'delivered') return { bucket: 'delivered', label: '已发货', cls: 'delivered' };
    if (s === 'aftersale') return { bucket: 'aftersale', label: '售后处理中', cls: 'aftersale' };
    if (s === 'resolved') return { bucket: 'aftersale', label: '售后已处理', cls: 'delivered' };
    if (s === 'refunded') return { bucket: 'aftersale', label: '已退款', cls: 'aftersale' };
    if (s === 'cancelled') return { bucket: 'aftersale', label: '已取消', cls: 'aftersale' };
    return { bucket: 'processing', label: raw || '处理中', cls: 'processing' };
  }

  function normalizeOrder(o) {
    const st = normalizeOrderStatus(o.status);
    const delivRaw = o.deliveryType || o.delivery_type || '';
    const deliveryLabel = delivRaw === 'topup' ? '本人号代充' : delivRaw === 'service' ? '配套服务' : delivRaw === 'account' ? '成品号' : delivRaw;
    return {
      raw: o,
      id: o.id,
      orderNo: o.orderNo || o.order_no || `ORD-${o.id}`,
      productId: o.productId || o.product_id,
      productTitle: o.productName || o.product_name || `商品 #${o.productId || ''}`,
      variantName: o.variantName || o.variant_name || '',
      usdTier: o.usdTier || o.usd_tier || '',
      deliveryType: deliveryLabel,
      qty: Number(o.qty || 1),
      totalPrice: Number(o.totalPrice ?? o.total_price ?? 0),
      warrantyDesc: o.warrantyDesc || o.warranty_desc || '',
      codexLabel: o.codexLabel || o.codex_label || '',
      antigravityLabel: o.antigravityLabel || o.antigravity_label || '',
      targetAccount: o.targetAccount || o.target_account || '',
      contact: o.contact || '',
      payNote: o.payNote || o.pay_note || '',
      statusRaw: o.status,
      statusBucket: st.bucket,
      statusLabel: st.label,
      statusCls: st.cls,
      isDemo: Boolean(o.isDemo ?? o.is_demo),
      deliveryPayload: o.deliveryPayload || o.delivery_payload || '',
      aftersaleNote: o.aftersaleNote || o.aftersale_note || '',
      events: Array.isArray(o.events) ? o.events : [],
      createdAt: o.createdAt || o.created_at || ''
    };
  }

  function normalizeResource(r) {
    return {
      raw: r,
      id: r.id,
      title: r.title || '未命名资源',
      category: r.category || '指南',
      summary: r.summary || '',
      content: r.content !== undefined ? r.content : null,
      extractInfo: r.extract_info ?? r.extractInfo ?? null,
      imageUrl: r.imageUrl || r.image_url || '',
      visualType: r.visualType || r.visual_type || '',
      claimedByMe: Boolean(r.claimedByMe || r.claimed_by_me),
      claimCount: Number(r.claimCount ?? r.claim_count ?? r.claimsCount ?? 0),
      status: r.status || 'approved',
      rejectReason: r.rejectReason || r.reject_reason || '',
      authorName: r.authorName || r.author_name || '官方收录',
      createdAt: r.createdAt || r.created_at || ''
    };
  }

  /* ==================== 抽屉与弹窗滚动锁定（彻底杜绝手机端/桌面端滚动穿透） ==================== */
  let sheetBodyLockCount = 0;
  let noticeModalScrollGuardBound = false;

  function updateScrollLocks() {
    const anySheetOpen = ['filterSheet', 'detailSheet', 'genericSheet'].some((id) => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
    const noticeOpen = Boolean(
      document.getElementById('presalesNoticeModal') &&
      !document.getElementById('presalesNoticeModal').classList.contains('hidden')
    );

    const lockPage = anySheetOpen || noticeOpen;
    document.documentElement.classList.toggle('is-scroll-locked', lockPage);
    document.body.classList.toggle('is-scroll-locked', lockPage);

    const detailBody = document.getElementById('detailSheetBody');
    if (detailBody) {
      detailBody.classList.toggle('is-scroll-locked', noticeOpen);
    }
    sheetBodyLockCount = noticeOpen ? 2 : anySheetOpen ? 1 : 0;
  }

  function bindNoticeModalScrollGuards() {
    if (noticeModalScrollGuardBound) return;
    noticeModalScrollGuardBound = true;

    const modalEl = document.getElementById('presalesNoticeModal');
    const backdropEl = document.getElementById('presalesNoticeBackdrop');
    const mBody = document.getElementById('presalesNoticeBody');
    if (!modalEl || !backdropEl || !mBody) return;

    let touchStartY = 0;

    // 1. 遮罩层彻底禁止拖动/滚轮穿透（但保留轻点关闭）
    backdropEl.addEventListener('touchmove', (e) => {
      e.preventDefault();
    }, { passive: false });
    backdropEl.addEventListener('wheel', (e) => {
      e.preventDefault();
    }, { passive: false });

    // 2. 弹窗内部触控边界防穿透（兼容 iOS Safari / 微信内置浏览器 / Android Chrome）
    modalEl.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length === 0) return;
      touchStartY = e.touches[0].clientY;
      // 若起始触点在滚动区内部且正好贴顶或贴底，轻推 1px 防止 iOS 立即把滑动手势移交给底层页面
      if (mBody.contains(e.target) && mBody.scrollHeight > mBody.clientHeight) {
        if (mBody.scrollTop <= 0) {
          mBody.scrollTop = 1;
        } else if (mBody.scrollTop + mBody.clientHeight >= mBody.scrollHeight) {
          mBody.scrollTop = Math.max(0, mBody.scrollHeight - mBody.clientHeight - 1);
        }
      }
    }, { passive: true });

    modalEl.addEventListener('touchmove', (e) => {
      if (!e.touches || e.touches.length === 0) return;
      // 触点在弹窗头/尾（非正文滚动区）时，彻底禁止页面滚动
      if (!mBody.contains(e.target)) {
        e.preventDefault();
        return;
      }
      const maxScroll = mBody.scrollHeight - mBody.clientHeight;
      if (maxScroll <= 0) {
        e.preventDefault();
        return;
      }
      const curY = e.touches[0].clientY;
      const deltaY = curY - touchStartY;
      const atTop = mBody.scrollTop <= 1 && deltaY > 0;
      const atBottom = mBody.scrollTop >= maxScroll - 1 && deltaY < 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    }, { passive: false });

    // 3. 桌面端鼠标滚轮/触控板防穿透
    modalEl.addEventListener('wheel', (e) => {
      if (!mBody.contains(e.target)) {
        e.preventDefault();
        return;
      }
      const maxScroll = mBody.scrollHeight - mBody.clientHeight;
      if (maxScroll <= 0) {
        e.preventDefault();
        return;
      }
      const atTop = mBody.scrollTop <= 0 && e.deltaY < 0;
      const atBottom = mBody.scrollTop >= maxScroll - 1 && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    }, { passive: false });

    // 4. 键盘 Esc 快捷关闭提醒弹窗 / 须知弹窗
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const alertEl = document.getElementById('noticeAlertOverlay');
      if (alertEl && !alertEl.classList.contains('hidden')) {
        closeNoticeAlert();
        return;
      }
      if (!modalEl.classList.contains('hidden')) {
        closePresalesModal();
      }
    });
  }

  let noZoomGuardsBound = false;
  function bindNoZoomGuards() {
    if (noZoomGuardsBound) return;
    noZoomGuardsBound = true;
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    });
    document.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    }, { passive: false });
  }

  let noticeAlertConfirmCb = null;
  function closeNoticeAlert() {
    clearToast();
    const overlay = document.getElementById('noticeAlertOverlay');
    if (overlay) overlay.classList.add('hidden');
    noticeAlertConfirmCb = null;
  }

  function showNoticeAlert(title, desc, btnText = '我知道了', onConfirm = null) {
    const overlay = document.getElementById('noticeAlertOverlay');
    const tEl = document.getElementById('noticeAlertTitle');
    const dEl = document.getElementById('noticeAlertDesc');
    const btn = document.getElementById('noticeAlertConfirmBtn');
    if (!overlay || !tEl || !dEl || !btn) return;
    tEl.textContent = title;
    dEl.textContent = desc;
    btn.textContent = btnText;
    noticeAlertConfirmCb = typeof onConfirm === 'function' ? onConfirm : null;
    overlay.classList.remove('hidden');

    btn.onclick = () => {
      const cb = noticeAlertConfirmCb;
      closeNoticeAlert();
      if (cb) cb();
    };
    overlay.onclick = (e) => {
      if (e.target === overlay) {
        closeNoticeAlert();
      }
    };
  }

  function openSheet(sheetId) {
    clearToast();
    closeAllSheets(true);
    document.getElementById('sheetBackdrop').classList.remove('hidden');
    const sheet = document.getElementById(sheetId);
    if (sheet) sheet.classList.remove('hidden');
    updateScrollLocks();
  }

  function closePresalesModal() {
    closeNoticeAlert();
    document.getElementById('presalesNoticeBackdrop')?.classList.add('hidden');
    document.getElementById('presalesNoticeModal')?.classList.add('hidden');
    updateScrollLocks();
  }

  let pendingUiAutoReload = false;

  function isAnyOverlayOpen() {
    return ['filterSheet', 'detailSheet', 'genericSheet', 'presalesNoticeModal'].some((id) => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
  }

  function startLiveVersionWatcher() {
    const cur = window.__AIBUFF_LIVE_VERSION__;
    if (!cur || !cur.ui) return;
    let lastCheckedAt = Date.now();
    let checking = false;

    const reloadDataScript = (nextDataVer) => new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = './demo_data.js?v=' + encodeURIComponent(nextDataVer) + '&_t=' + Date.now();
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });

    const checkUpdate = async (force = false) => {
      if (checking) return;
      const now = Date.now();
      if (!force && now - lastCheckedAt < 15000) return;
      checking = true;
      lastCheckedAt = now;
      try {
        const res = await fetch('./version.json?_t=' + now, { cache: 'no-store' });
        if (!res.ok) return;
        const next = await res.json();
        if (!next) return;
        if (next.ui && String(next.ui) !== String(cur.ui)) {
          if (!isAnyOverlayOpen()) {
            window.location.reload();
          } else {
            pendingUiAutoReload = true;
            showToast('发现新版本，关闭当前弹窗后将自动更新');
          }
          return;
        }
        if (next.data && String(next.data) !== String(cur.data)) {
          cur.data = String(next.data);
          const ok = await reloadDataScript(cur.data);
          if (ok) {
            await loadProducts();
            showToast('✓ 已自动同步最新报价与余量');
          }
        }
      } catch (_e) {
        // ignore transient network glitches
      } finally {
        checking = false;
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkUpdate(false);
      }
    });
    window.addEventListener('focus', () => checkUpdate(false));
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkUpdate(false);
      }
    }, 60000);
  }

  let payCountdownTimer = null;
  let payOrderPollTimer = null;
  function stopPaySheetTimers() {
    if (payCountdownTimer) {
      clearInterval(payCountdownTimer);
      payCountdownTimer = null;
    }
    if (payOrderPollTimer) {
      clearInterval(payOrderPollTimer);
      payOrderPollTimer = null;
    }
  }

  function closeAllSheets(keepBackdrop) {
    clearToast();
    stopPaySheetTimers();
    closePresalesModal();
    ['filterSheet', 'detailSheet', 'genericSheet'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
    if (!keepBackdrop) {
      document.getElementById('sheetBackdrop').classList.add('hidden');
    }
    updateScrollLocks();
    if (!keepBackdrop && pendingUiAutoReload) {
      pendingUiAutoReload = false;
      window.location.reload();
    }
  }

  /* ==================== 健康检查与鉴权 ==================== */
  async function fetchHealth() {
    try {
      const data = await apiFetch('/api/health', { method: 'GET' });
      state.health = {
        demoMode: Boolean(data.demoMode),
        publicBaseUrl: String(data.publicBaseUrl || '').trim(),
        payContact: String(data.payContact || '请在订单页联系站长微信核对收款后发号').trim(),
        alipayUrl: String(data.alipayUrl || '').trim(),
        wechatPayUrl: String(data.wechatPayUrl || '').trim()
      };
    } catch (_e) {
      state.health = {
        demoMode: false,
        publicBaseUrl: '',
        payContact: '请在订单页联系站长微信核对收款后发号',
        alipayUrl: '',
        wechatPayUrl: ''
      };
    }
  }

  async function fetchMe() {
    try {
      const data = await apiFetch('/api/auth/me', { method: 'GET' });
      state.user = data.user || null;
    } catch (_e) {
      state.user = null;
    }
    updateHeaderUserUI();
    renderProfileTab();
  }

  function updateHeaderUserUI() {
    const labelEl = document.getElementById('headerUserLabel');
    if (!labelEl) return;
    labelEl.textContent = '演示版';
  }

  function openAuthModal() {
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    titleEl.textContent = '演示模式说明';
    bodyEl.innerHTML = `
      <div class="panel-card" style="line-height:1.65;">
        <h3 style="margin:0 0 8px;">🔒 登录 / 注册功能在隔离预览中已禁用</h3>
        <p style="font-size:13px;color:var(--text-secondary);margin:0;">当前链接为纯静态<strong>隔离交互演示（示例数据）</strong>，不连接后端数据库，不提供登录、真实下单、付款或后台管理功能。</p>
      </div>
    `;
    openSheet('genericSheet');
  }

  function buildAuthFormHtml(mode, isModal) {
    const isReg = mode === 'register';
    return `
      <div class="auth-card" style="${isModal ? 'border:none;padding:0;box-shadow:none;' : ''}">
        <div class="auth-mode-tabs">
          <button type="button" class="amt-btn ${!isReg ? 'active' : ''}" data-auth-switch="login">账号登录</button>
          <button type="button" class="amt-btn ${isReg ? 'active' : ''}" data-auth-switch="register">注册新账号</button>
        </div>
        <form data-auth-form="login" class="${isReg ? 'hidden' : ''}">
          <div class="form-field">
            <label>用户名</label>
            <input type="text" class="form-input" name="username" placeholder="请输入用户名" required autocomplete="username" />
          </div>
          <div class="form-field">
            <label>密码</label>
            <input type="password" class="form-input" name="password" placeholder="请输入登录密码" required autocomplete="current-password" />
          </div>
          <button type="submit" class="btn-gold">立即登录</button>
        </form>
        <form data-auth-form="register" class="${!isReg ? 'hidden' : ''}">
          <div class="form-field">
            <label>用户名（登录凭证）</label>
            <input type="text" class="form-input" name="username" placeholder="2-32位字母/数字/中文" required autocomplete="username" />
          </div>
          <div class="form-field">
            <label>设置密码</label>
            <input type="password" class="form-input" name="password" placeholder="至少6位密码" required autocomplete="new-password" />
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label>昵称</label>
              <input type="text" class="form-input" name="nickname" placeholder="显示名称" />
            </div>
            <div class="form-field">
              <label>联系方式（微信/邮箱）</label>
              <input type="text" class="form-input" name="contact" placeholder="便于核款/售后联系" />
            </div>
          </div>
          <button type="submit" class="btn-gold">注册并自动登录</button>
        </form>
      </div>
    `;
  }

  function bindAuthFormHandlers(container, isModal) {
    container.querySelectorAll('[data-auth-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.authSwitch;
        container.querySelectorAll('[data-auth-switch]').forEach((b) => {
          b.classList.toggle('active', b.dataset.authSwitch === target);
        });
        container.querySelectorAll('[data-auth-form]').forEach((f) => {
          f.classList.toggle('hidden', f.dataset.authForm !== target);
          setInlineError(f, '');
        });
      });
    });

    const loginForm = container.querySelector('[data-auth-form="login"]');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        setInlineError(loginForm, '');
        const fd = new FormData(loginForm);
        const username = String(fd.get('username') || '').trim();
        const password = String(fd.get('password') || '');
        if (!username || !password) {
          setInlineError(loginForm, '请填写用户名和密码');
          return;
        }
        try {
          const data = await apiFetch('/api/auth/login', {
            method: 'POST',
            body: { username, password }
          });
          state.user = data.user;
          updateHeaderUserUI();
          showToast('登录成功');
          if (isModal) closeAllSheets();
          await refreshAuthedData();
          if (typeof state.pendingActionAfterAuth === 'function') {
            const cb = state.pendingActionAfterAuth;
            state.pendingActionAfterAuth = null;
            cb();
          }
        } catch (err) {
          setInlineError(loginForm, err.message);
        }
      });
    }

    const regForm = container.querySelector('[data-auth-form="register"]');
    if (regForm) {
      regForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        setInlineError(regForm, '');
        const fd = new FormData(regForm);
        const username = String(fd.get('username') || '').trim();
        const password = String(fd.get('password') || '');
        const nickname = String(fd.get('nickname') || '').trim() || username;
        const contact = String(fd.get('contact') || '').trim();
        if (username.length < 2 || password.length < 6) {
          setInlineError(regForm, '用户名不少于2位且密码不少于6位');
          return;
        }
        try {
          const data = await apiFetch('/api/auth/register', {
            method: 'POST',
            body: { username, password, nickname, contact }
          });
          state.user = data.user;
          updateHeaderUserUI();
          showToast('注册成功，已自动登录');
          if (isModal) closeAllSheets();
          await refreshAuthedData();
          if (typeof state.pendingActionAfterAuth === 'function') {
            const cb = state.pendingActionAfterAuth;
            state.pendingActionAfterAuth = null;
            cb();
          }
        } catch (err) {
          setInlineError(regForm, err.message);
        }
      });
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (_e) {
      // ignore
    }
    state.user = null;
    state.orders = [];
    state.mySubmissions = [];
    state.myClaims = [];
    updateHeaderUserUI();
    updateOrdersBadge();
    renderOrdersTab();
    renderProfileTab();
    await loadResources();
    showToast('已退出登录');
  }

  async function refreshAuthedData() {
    await Promise.all([
      loadOrders(),
      loadResources(),
      loadMyResources()
    ]);
    renderProfileTab();
  }

  /* ==================== TAB 1: 市场页 ==================== */
  function renderPlatformGrid() {
    const grid = document.getElementById('platformGrid');
    if (!grid) return;
    grid.innerHTML = ECOSYSTEMS.map((ec) => `
      <button type="button" class="pd-item ${state.filters.category === ec.id ? 'active' : ''}" data-ec-pick="${ec.id}">
        <span class="pd-color" style="background:${ec.color}"></span>
        <span>${escapeHtml(ec.name)}</span>
      </button>
    `).join('');

    grid.querySelectorAll('[data-ec-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.filters.feature === 'promo' || state.filters.quickPill === 'promo') {
          state.filters.feature = '';
          state.filters.quickPill = 'all';
        }
        selectCategory(btn.dataset.ecPick);
        document.getElementById('platformDropdown').classList.add('hidden');
        document.getElementById('platformSwitcherBtn').setAttribute('aria-expanded', 'false');
      });
    });
  }

  function selectCategory(cat) {
    state.filters.category = cat;
    const ec = ECOSYSTEMS.find((x) => x.id === cat) || ECOSYSTEMS[0];
    const nameEl = document.getElementById('currentPlatformName');
    if (nameEl) nameEl.textContent = ec.name;
    const dotEl = document.getElementById('currentPlatformDot');
    if (dotEl) dotEl.style.background = ec.color;
    renderPlatformGrid();
    loadProducts();
  }

  async function loadProducts() {
    const grid = document.getElementById('marketItemGrid');
    const countEl = document.getElementById('marketResultCount');
    const params = new URLSearchParams();
    if (state.filters.category !== 'all') params.set('category', state.filters.category);
    if (state.filters.delivery !== 'all') params.set('delivery', state.filters.delivery);
    if (state.filters.feature) params.set('feature', state.filters.feature);
    const rawQuery = state.filters.q.trim();
    const resolvedQuery = resolveSearchAlias(rawQuery);
    if (resolvedQuery) params.set('q', resolvedQuery);
    if (state.filters.sort === 'price') {
      params.set('sort', state.filters.priceDir === 'asc' ? 'price_asc' : 'price_desc');
    } else if (state.filters.sort !== 'default') {
      params.set('sort', state.filters.sort);
    }

    const isUnfiltered = state.filters.category === 'all' && state.filters.delivery === 'all' && !state.filters.feature && !rawQuery;
    try {
      const data = await apiFetch(`/api/products?${params.toString()}`, { method: 'GET' });
      const rawItems = Array.isArray(data.items) ? data.items : [];
      state.productStats = data.stats || null;
      let normalized = rawItems.map(normalizeProduct);
      if (isUnfiltered) {
        state.allProducts = normalized;
      } else if (rawQuery && normalized.length === 0 && state.allProducts.length > 0) {
        normalized = matchProductsByQuery(rawQuery, state.allProducts);
      }
      state.products = normalized;
      renderProductsGrid();
    } catch (err) {
      if (countEl) countEl.textContent = '加载失败';
      if (grid) {
        grid.innerHTML = `
          <div class="empty-state">
            <div class="es-icon">⚠️</div>
            <div>加载市场数据失败：${escapeHtml(err.message)}</div>
            <button type="button" class="btn-sm btn-sm-primary" style="margin-top:10px" id="retryProductsBtn">重新加载</button>
          </div>
        `;
        const retryBtn = document.getElementById('retryProductsBtn');
        if (retryBtn) retryBtn.addEventListener('click', loadProducts);
      }
    }
  }

  function getFilteredAndSortedProducts() {
    let list = [...state.products];
    if (state.filters.sort === 'price') {
      list.sort((a, b) => {
        if (a.price <= 0 && b.price > 0) return 1;
        if (b.price <= 0 && a.price > 0) return -1;
        return state.filters.priceDir === 'asc' ? a.price - b.price : b.price - a.price;
      });
    } else if (state.filters.sort === 'stock') {
      const rank = (s) => (s.cls === 'abundant' ? 3 : s.cls === 'manual' ? 2 : s.cls === 'low' ? 1 : 0);
      list.sort((a, b) => rank(b.stockInfo) - rank(a.stockInfo) || a.price - b.price);
    }
    return list;
  }

  function getCoverVisualMeta(p) {
    const slug = String(p.slug || '').toLowerCase();
    const cat = p.category;
    const usd = String(p.usdTier || '');
    const isBlank = Boolean(p.isBlankNoMember);

    let theme = 'cover-tools-vivid';
    let plaque = p.tierChipText || '标准';
    let img = 'tools-creative-prism.jpg';

    if (isBlank) {
      theme = 'cover-blank-slate';
      plaque = cat === 'openai' ? 'GPT 空号' : cat === 'gemini' ? '谷歌空号' : '基础空号';
      img = cat === 'openai' ? 'gpt-emerald.jpg' : cat === 'gemini' ? 'gemini-aurora.jpg' : 'grok-obsidian.jpg';
    } else if (cat === 'openai') {
      const isPro = /100|200|500/.test(usd) || slug.includes('pro-');
      const isEmerald = slug.includes('trial') || slug.includes('go-') || slug.includes('credits');
      theme = isPro ? 'cover-gpt-gold' : isEmerald ? 'cover-gpt-emerald' : 'cover-gpt-cosmic';
      img = isPro ? 'gpt-pro-gold.jpg' : isEmerald ? 'gpt-emerald.jpg' : 'gpt-plus-cosmic.jpg';
      plaque = isPro ? `PRO ${usd}` : slug.includes('go-') ? 'GO $8' : slug.includes('credits') ? 'CODEX 点数' : 'PLUS+';
    } else if (cat === 'gemini') {
      theme = 'cover-gemini-aurora';
      img = 'gemini-aurora.jpg';
      plaque = slug.includes('ultra-20x') ? 'ULTRA 20x' : slug.includes('ultra-5x') ? 'ULTRA 5x' : slug.includes('antigravity') ? 'PRO · 反重力' : 'GEMINI PRO';
    } else if (cat === 'claude') {
      theme = 'cover-claude-amber';
      img = 'claude-amber.jpg';
      plaque = slug.includes('max-20x') ? 'MAX 20x' : slug.includes('max-5x') ? 'MAX 5x' : slug.includes('kyc') ? '实名协助' : 'CLAUDE PRO';
    } else if (cat === 'grok') {
      theme = 'cover-grok-obsidian';
      img = 'grok-obsidian.jpg';
      plaque = slug.includes('ultra') ? 'GROK ULTRA' : slug.includes('super') ? 'SUPER GROK' : 'GROK PLUS';
    } else if (cat === 'coding') {
      theme = 'cover-coding-cyber';
      img = 'coding-ide-cyber.jpg';
      plaque = slug.includes('kiro') ? 'KIRO PRO' : slug.includes('cursor') ? 'CURSOR IDE' : 'COPILOT';
    } else {
      theme = 'cover-tools-vivid';
      img = 'tools-creative-prism.jpg';
      if (slug.includes('kling')) plaque = '可灵 AI';
      else if (slug.includes('dreamina')) plaque = '即梦 AI';
      else if (slug.includes('capcut')) plaque = 'CAPCUT PRO';
      else if (slug.includes('canva')) plaque = 'CANVA 年费';
      else if (slug.includes('heygen')) plaque = 'HEYGEN';
      else if (slug.includes('notion')) plaque = 'NOTION AI';
      else if (slug.includes('perplexity')) plaque = 'PERPLEXITY';
      else if (slug.includes('muse')) plaque = 'MUSE AI';
      else if (slug.includes('office')) plaque = 'OFFICE 365';
      else if (slug.includes('duolingo')) plaque = '多邻国';
      else if (slug.includes('verify')) plaque = '验证配套';
      else plaque = '按需定制';
    }

    return { theme, plaque, img };
  }

  function buildPresalesGuideHtml(item, selectedVariant, activeDelivery, activeWarrantyDesc, activeCodex, activeAg) {
    const cat = item.category;
    const deliveryType = selectedVariant ? selectedVariant.deliveryType : item.deliveryType;
    const warrantyDays = Number(selectedVariant ? selectedVariant.warrantyDays : item.warrantyDays || 0);
    const isInquiry = (selectedVariant ? selectedVariant.fulfillMode : item.fulfillMode) === 'inquiry';
    const isBlank = Boolean(item.isBlankNoMember);

    let formatText = '订单确认后人工交付账号信息（邮箱 ---- 密码 ---- 辅助验证信息），到手即可按指引登录。';
    let firstStep = '收到账号后请第一时间登录核验会员状态与有效期，建议全程录屏留证。';
    if (deliveryType === 'topup') {
      formatText = '本人号代充：下单填写你的目标账号邮箱或联系客服提供官方升级链接 → 核对后官方通道直充到账。';
      firstStep = '请确认原账号当前无生效订阅（如需先查资格/地区会由客服提前核验），到账后可在官方账单页查验。';
    } else if (deliveryType === 'service') {
      formatText = '配套协助服务：按订单指引配合提供验证码/扫码或协助完成验证流程，确认通过即完结。';
      firstStep = '请提前准备好设备与网络环境，按客服通知时间一次性配合完成，避免超时失效。';
    } else if (isInquiry) {
      formatText = '定制另询通道：先联系客服确认当日可售渠道、实时报价与质保条款，双方确认后再安排交易。';
      firstStep = '不直接线上自动扣款，确认有货与最终售价后再走正式下单流程。';
    } else if (cat === 'gemini') {
      formatText = '发货格式：谷歌邮箱 ---- 登录密码 ---- 辅助邮箱 ---- 二次验证密钥（可填入 2FA 工具获取 6 位动态码）。';
      firstStep = '登录时建议使用固定、干净的海外网络；如遇改密/安全项修改提示“需手机登录养号”，建议先稳定使用 3~5 天后再调整。';
    } else if (cat === 'openai') {
      formatText = '发货格式：OpenAI 邮箱 ---- 登录密码（部分规格附带独立邮箱收件地址或二次验证密钥）。';
      firstStep = warrantyDays >= 15
        ? '质保期内请直接登录使用，严禁修改密码、关闭安全验证或多人共享登录，以免触发官方风控。'
        : '短期/首登体验号建议到手立刻登录测试，随用随买请勿囤货。';
    }

    const includes = [];
    const excludes = [];
    const tips = [];

    if (isBlank) {
      includes.push('独立纯净基础账号，可用于自行注册、养号或打底使用。');
      excludes.push('纯空号不含任何付费会员订阅（不含 Plus / Pro / 反重力等权益），理解错请勿拍。');
      excludes.push('仅保首次登录正常，登录成功后后续改密、绑卡或风控封号不在保障范围内。');
    } else if (cat === 'openai') {
      includes.push(`对应官方 ${item.usdTier || '$20'} 档位权益，独享使用不与他人拼车。`);
      if (activeCodex.supported) {
        const cleanCodexDetail = String(activeCodex.detail || '').includes('写代码') ? activeCodex.detail : `支持 OpenAI 写代码插件（${activeCodex.detail}）`;
        includes.push(`${cleanCodexDetail}，日常对话与编程任务通用。`);
      } else {
        excludes.push('当前规格不含完整写代码插件权限（仅网页/轻量对话）；如需写代码请选带「可写代码」标的档位。');
      }
      excludes.push('严禁多人共享、高频并发刷接口或套用第三方代理转接，违规操作导致的封号不赔。');
    } else if (cat === 'gemini') {
      includes.push(`Google Gemini 对应 ${item.usdTier || '$20'} 档位网页与长文档对话权益。`);
      if (activeAg.supported) {
        includes.push(`支持反重力桌面编程工具（${activeAg.detail}）。`);
      } else {
        excludes.push('本规格仅含 Gemini 网页端功能，明确不包反重力(Antigravity)、不包谷歌云(GCP 300刀)、不包其他谷歌业务，理解错请勿下单。');
      }
      if (deliveryType === 'topup') {
        tips.push('若计划用于反重力编程，充值前务必先核对账号的 Google 协议归属地（非仅看当前代理地区）。');
      } else {
        tips.push('若登录后跳人机或手机验证，可绑定干净手机号或先固定设备登录养号 2~3 天，再调整安全设置。');
      }
    } else if (cat === 'claude') {
      includes.push(`Anthropic Claude ${item.usdTier || '$20'} 档位长文本写作与 Claude Code 编程能力。`);
      if (deliveryType === 'topup') {
        excludes.push('本人号代充须账号已完成实名认证且旧订阅已到期；未到期请勿拍。');
      }
      excludes.push('Claude 官方风控极严，仅保障订阅开通/周期有效，不包官方主动风控封号或二次身份核验。');
      tips.push('使用时请务必保持固定单一干净线路，避免频繁切换国家节点或多人共用。');
    } else if (cat === 'grok') {
      includes.push('独立 Grok 会员对话与实时热点检索能力。');
      excludes.push('不含独立开发者 API 额度；首登档位仅保首次登录正常。');
    } else if (cat === 'coding') {
      includes.push('对应 AI 编程 IDE 账号/配套权益，到手按说明登录编辑器即可使用。');
      excludes.push('请单机固定环境独享，切勿频繁换机或批量刷额触发官方限流。');
    } else {
      includes.push(`${item.title} 对应档位会员/积分权益，按当前规格明细交付。`);
      excludes.push('仅包含本品标明的功能权益，不含平台外其他衍生服务。');
    }

    if (tips.length === 0) {
      tips.push(firstStep);
    } else {
      tips.unshift(firstStep);
    }
    tips.push('报价随上游行情波动，大额/高阶档位建议下单前先与客服核实当日现货。');

    let redlineMain = '';
    if (isInquiry) {
      redlineMain = '本品为按需另询通道，一切价格、交付时效与保障边界以客服当次书面确认为准。';
    } else if (warrantyDays >= 15) {
      redlineMain = `本规格质保规则：${activeWarrantyDesc}。超期后或因违规共享、改密/改绑、高危代理导致的异常不在赔付范围，如不接受请勿下单。`;
    } else {
      redlineMain = `本规格属于短保/首登体验档：${activeWarrantyDesc}。首登核验通过后无后续质保与退换，建议随用随买勿囤货，如不接受请勿下单。`;
    }

    return `
      <div class="presales-guide-card">
        <div class="presales-body">
          <div class="presales-section">
            <div class="presales-sec-title">发货格式与交付方式</div>
            <div class="presales-format-box">${escapeHtml(formatText)}</div>
          </div>

          <div class="presales-section">
            <div class="presales-sec-title">本档包含</div>
            <ul class="presales-list is-include">
              ${includes.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>

          <div class="presales-section">
            <div class="presales-sec-title">明确不包</div>
            <ul class="presales-list is-exclude">
              ${excludes.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>

          <div class="presales-section">
            <div class="presales-sec-title">使用提醒</div>
            <ul class="presales-list is-tips">
              ${tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>

          <div class="presales-redline-box">
            ${escapeHtml(redlineMain)}
            <div class="presales-redline-sub">${escapeHtml(item.limitation || '下单即视为已完整阅读并认可上述交付格式、不包含项与质保边界。')}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderBrandSquircleIcon(p) {
    const slug = String(p.slug || '').toLowerCase();
    const cat = p.category;
    const usd = String(p.usdTier || '');
    const isBlank = Boolean(p.isBlankNoMember);
    const uid = String(p.slug || p.id || 'x').replace(/[^a-zA-Z0-9_-]/g, '');

    // 1. OpenAI / ChatGPT — 官方原版 24x24 六瓣交织绳结路径，1:1 对标参考图1（Pro高阶用黑金）
    if (cat === 'openai') {
      const isPro = /100|200|500/.test(usd) || slug.includes('pro-');
      const bgCls = isBlank ? 'sq-light sq-blank' : isPro ? 'sq-dark-gold' : 'sq-light';
      const fill = isPro ? '#F4C868' : '#111111';
      return `
        <div class="ed-squircle ${bgCls}" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="31" height="31" fill="${fill}">
            <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/>
          </svg>
        </div>`;
    }

    // 2. Google Gemini — 1:1 对标参考图2（浅灰白圆角方形 + 蓝紫渐变四角星，独立渐变ID防冲突）
    if (cat === 'gemini') {
      const isUltra = slug.includes('ultra');
      const bgCls = isBlank ? 'sq-light sq-blank' : isUltra ? 'sq-dark' : 'sq-light';
      const gid = `gemG-${uid}`;
      return `
        <div class="ed-squircle ${bgCls}" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="35" height="35" fill="none">
            <defs>
              <linearGradient id="${gid}" x1="4" y1="20" x2="20" y2="4" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#4285F4"/>
                <stop offset="50%" stop-color="#6C76F6"/>
                <stop offset="100%" stop-color="#A674DB"/>
              </linearGradient>
            </defs>
            <path d="M12 1.8C12.75 7.7 16.3 11.25 22.2 12C16.3 12.75 12.75 16.3 12 22.2C11.25 16.3 7.7 12.75 1.8 12C7.7 11.25 11.25 7.7 12 1.8Z" fill="url(#${gid})"/>
          </svg>
        </div>`;
    }

    // 3. Grok / X — 1:1 对标参考图3（浅灰白圆角方形 + 极简纯黑黑洞斜切环）
    if (cat === 'grok') {
      return `
        <div class="ed-squircle sq-light" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="37" height="37" fill="#111111">
            <path d="M40.8 18.8C35.2 14.5 26.8 14.9 21.5 20.1C16.3 25.3 15.8 33.4 19.6 39.2L12.2 51.4L24.2 41.9C21.2 37.4 21.5 31.1 25.4 27.1C28.8 23.6 34.1 23.1 38.0 25.6L40.8 18.8Z"/>
            <path d="M51.8 12.6L26.2 37.8L38.4 27.8C41.8 32.1 41.6 38.4 37.7 42.5C34.2 46.1 28.8 46.6 24.8 44.0L21.9 48.2C27.7 52.2 36.0 51.8 41.5 46.4C46.9 41.1 47.4 32.7 43.3 26.8L51.8 12.6Z"/>
          </svg>
        </div>`;
    }

    // 4. Anthropic Claude — 官方原版 24x24 十二芒星路径，1:1 对标参考图4（深炭灰圆角方形 + 浅灰白星芒）
    if (cat === 'claude') {
      return `
        <div class="ed-squircle sq-charcoal" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="31" height="31" fill="#EAEAEA">
            <path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"/>
          </svg>
        </div>`;
    }

    // 5. AI 编程 IDE（Cursor / Kiro / Copilot）
    if (cat === 'coding') {
      if (slug.includes('cursor')) {
        return `
          <div class="ed-squircle sq-dark" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="32" height="32" fill="none">
              <polygon points="32,8 54,20.5 54,43.5 32,56 10,43.5 10,20.5" fill="#2A2D36" stroke="#F8FAFC" stroke-width="2" stroke-linejoin="round"/>
              <polygon points="32,8 54,20.5 32,33 10,20.5" fill="#F8FAFC"/>
              <polygon points="32,33 54,20.5 54,43.5 32,56" fill="#94A3B8"/>
            </svg>
          </div>`;
      }
      if (slug.includes('kiro')) {
        return `
          <div class="ed-squircle sq-lavender" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="32" height="32" fill="none">
              <path d="M18 47V26a14 14 0 0 1 28 0v21l-6-4-8 5-8-5-6 4Z" fill="#7C3AED"/>
              <circle cx="27" cy="27" r="2.8" fill="#FFFFFF"/>
              <circle cx="37" cy="27" r="2.8" fill="#FFFFFF"/>
            </svg>
          </div>`;
      }
      return `
        <div class="ed-squircle sq-light" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="32" height="32" fill="none" stroke="#111111" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
            <rect x="12" y="20" width="40" height="24" rx="11"/>
            <line x1="25" y1="29" x2="25" y2="35"/>
            <line x1="39" y1="29" x2="39" y2="35"/>
          </svg>
        </div>`;
    }

    // 6. 效率与创意工具（逐一专属极简 Squircle 图标）
    if (slug.includes('canva')) {
      return `
        <div class="ed-squircle sq-canva" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="32" height="32" fill="none">
            <path d="M43 22A14.5 14.5 0 1 0 43 42" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
          </svg>
        </div>`;
    }
    if (slug.includes('capcut')) {
      return `
        <div class="ed-squircle sq-light" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="32" height="32" fill="none" stroke="#111111" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 18L44 38a4 4 0 0 1-2.4 7.2H20a4 4 0 0 1-4-4V36"/>
            <path d="M16 46L44 26a4 4 0 0 0-2.4-7.2H20a4 4 0 0 0-4 4V28"/>
          </svg>
        </div>`;
    }
    if (slug.includes('notion')) {
      return `
        <div class="ed-squircle sq-light" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="32" height="32" fill="none">
            <rect x="13" y="12" width="38" height="40" rx="6" fill="#FFFFFF" stroke="#111111" stroke-width="3.2"/>
            <path d="M23 42V22h4.2l10.2 13.8V22H41v20h-4L26.6 28V42H23Z" fill="#111111"/>
          </svg>
        </div>`;
    }
    if (slug.includes('perplexity')) {
      return `
        <div class="ed-squircle sq-teal" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="32" height="32" fill="none" stroke="#22D3EE" stroke-width="3" stroke-linejoin="round">
            <rect x="17" y="17" width="30" height="30" rx="4"/>
            <line x1="32" y1="11" x2="32" y2="53"/>
            <line x1="17" y1="32" x2="47" y2="32"/>
            <path d="M20 17l12 15 12-15"/>
          </svg>
        </div>`;
    }
    if (slug.includes('kling') || slug.includes('dreamina') || slug.includes('heygen')) {
      const bgCls = slug.includes('kling') ? 'sq-dark' : slug.includes('heygen') ? 'sq-lavender' : 'sq-light';
      const fill = slug.includes('kling') ? '#34D399' : slug.includes('heygen') ? '#6366F1' : '#111111';
      return `
        <div class="ed-squircle ${bgCls}" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="30" height="30" fill="none">
            <rect x="11" y="16" width="42" height="32" rx="8" stroke="${fill}" stroke-width="3.6"/>
            <polygon points="27,25 41,32 27,39" fill="${fill}"/>
          </svg>
        </div>`;
    }
    if (slug.includes('office')) {
      return `
        <div class="ed-squircle sq-warm" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="30" height="30" fill="none">
            <path d="M16 42V21l20-8 12 4v30l-12 4-20-6 20 2V20l-12 4v18l-8 0Z" fill="#EA580C"/>
          </svg>
        </div>`;
    }
    if (slug.includes('duolingo')) {
      return `
        <div class="ed-squircle sq-duo" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="32" height="32" fill="none">
            <circle cx="24" cy="31" r="8" fill="#FFFFFF"/>
            <circle cx="40" cy="31" r="8" fill="#FFFFFF"/>
            <circle cx="25" cy="31" r="3.8" fill="#1F2937"/>
            <circle cx="39" cy="31" r="3.8" fill="#1F2937"/>
            <polygon points="29,39 35,39 32,45" fill="#FBBF24"/>
          </svg>
        </div>`;
    }
    return `
      <div class="ed-squircle sq-light" aria-hidden="true">
        <svg viewBox="0 0 64 64" width="30" height="30" fill="none" stroke="#111111" stroke-width="3.4" stroke-linejoin="round">
          <rect x="14" y="14" width="14" height="14" rx="4"/>
          <rect x="36" y="14" width="14" height="14" rx="4"/>
          <rect x="14" y="36" width="14" height="14" rx="4"/>
          <rect x="36" y="36" width="14" height="14" rx="4" fill="#111111"/>
        </svg>
      </div>`;
  }

  function renderProductsGrid() {
    const grid = document.getElementById('marketItemGrid');
    const countEl = document.getElementById('marketResultCount');
    if (!grid) return;

    const list = getFilteredAndSortedProducts();
    updateFilterBadgeCount();

    if (countEl) {
      countEl.textContent = `${list.length}款`;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <div class="es-icon">🔍</div>
          <div>当前筛选条件下暂无匹配商品</div>
          <button type="button" class="btn-sm btn-sm-outline" style="margin-top:10px" id="clearFiltersInlineBtn">重置筛选条件</button>
        </div>
      `;
      const btn = document.getElementById('clearFiltersInlineBtn');
      if (btn) btn.addEventListener('click', resetAllFilters);
      return;
    }

    grid.innerHTML = list.map((p) => {
      const price = formatPriceParts(p.price);
      const isInquiry = p.fulfillMode === 'inquiry' || p.price <= 0;
      const shortSub = p.cardTags.map((t) => t.text).join(' · ') || p.plainDesc;
      return `
        <button type="button" class="buff-card ed-shop-card" data-product-id="${escapeHtml(p.id)}">
          <div class="ed-sc-top">
            <div class="stage-brand-tile ed-thumb-wrap ${p.isBlankNoMember ? 'is-blank' : ''}">
              ${renderBrandSquircleIcon(p)}
              <span class="stage-scene-badge sr-only-badge ${p.sceneMeta.cls}" aria-hidden="true"></span>
            </div>
            <div class="ed-sc-badges">
              <span class="ed-sc-warranty">${escapeHtml(p.warrantyBadge)}</span>
              <span class="ed-sc-delivery">${escapeHtml(p.stageTopLeft)}</span>
            </div>
          </div>
          <div class="ed-sc-mid">
            <div class="card-title ed-sc-title">${escapeHtml(p.title)}</div>
            <div class="ed-sc-sub">${escapeHtml(shortSub)}</div>
          </div>
          <div class="ed-sc-foot">
            ${isInquiry ? `
              <div class="ed-row-price is-inquiry">另询</div>
            ` : `
              <div class="ed-row-price">
                <span class="ed-price-yen">¥</span><span class="ed-price-num">${price.intPart}</span><span class="ed-price-dec">${price.decPart === '00' ? '' : `.${price.decPart}`}</span>
              </div>
            `}
            <span class="ed-sc-stock ${p.stockInfo.cls}">${escapeHtml(p.stockInfo.label)}</span>
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-product-id]').forEach((card) => {
      card.addEventListener('click', () => openProductDetail(card.dataset.productId));
    });
  }

  function updateFilterBadgeCount() {
    let n = 0;
    if (state.filters.category !== 'all') n += 1;
    if (state.filters.delivery !== 'all') n += 1;
    if (state.filters.feature) n += 1;
    const badge = document.getElementById('activeFilterCount');
    if (badge) {
      badge.textContent = String(n);
      badge.classList.toggle('hidden', n === 0);
    }

    const promoBtn = document.getElementById('promoQuickBtn');
    if (promoBtn) {
      const isPromoOn = state.filters.feature === 'promo' || state.filters.quickPill === 'promo';
      promoBtn.classList.toggle('active', isPromoOn);
      promoBtn.setAttribute('aria-pressed', isPromoOn ? 'true' : 'false');
    }
  }

  function resetAllFilters() {
    state.filters.category = 'all';
    state.filters.delivery = 'all';
    state.filters.feature = '';
    state.filters.quickPill = 'all';
    state.filters.q = '';
    state.filters.sort = 'default';
    const searchInput = document.getElementById('globalSearchInput');
    if (searchInput) searchInput.value = '';
    const clearBtn = document.getElementById('searchClearBtn');
    if (clearBtn) clearBtn.classList.add('hidden');
    selectCategory('all');
  }

  function openFilterDrawer() {
    state.draftFilters = { ...state.filters };
    const body = document.getElementById('filterSheetBody');
    body.innerHTML = `
      <div class="form-field">
        <label>AI 生态分类</label>
        <div class="sub-filter-strip" style="padding:0;flex-wrap:wrap">
          ${ECOSYSTEMS.map((ec) => `
            <button type="button" class="filter-pill ${state.draftFilters.category === ec.id ? 'active' : ''}" data-df-cat="${ec.id}">${escapeHtml(ec.name)}</button>
          `).join('')}
        </div>
      </div>
      <div class="form-field">
        <label>交付方式</label>
        <div class="sub-filter-strip" style="padding:0;flex-wrap:wrap">
          ${[
            { k: 'all', l: '全部交付' },
            { k: 'account', l: '现成成品号' },
            { k: 'topup', l: '本人号代充' },
            { k: 'service', l: '配套服务' }
          ].map((d) => `
            <button type="button" class="filter-pill ${state.draftFilters.delivery === d.k ? 'active' : ''}" data-df-del="${d.k}">${escapeHtml(d.l)}</button>
          `).join('')}
        </div>
      </div>
      <div class="form-field">
        <label>用途与质保边界</label>
        <div class="sub-filter-strip" style="padding:0;flex-wrap:wrap">
          ${[
            { k: '', l: '不限' },
            { k: 'promo', l: '🎁 福利活动价（无质保）' },
            { k: 'chat', l: '日常聊天' },
            { k: 'codex', l: '可写代码(Codex)' },
            { k: 'antigravity', l: '支持反重力' },
            { k: 'warranty30', l: '30天稳妥保' },
            { k: 'pro', l: '专业高配' }
          ].map((f) => `
            <button type="button" class="filter-pill ${state.draftFilters.feature === f.k ? 'active' : ''}" data-df-feat="${f.k}">${escapeHtml(f.l)}</button>
          `).join('')}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-df-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        state.draftFilters.category = b.dataset.dfCat;
        body.querySelectorAll('[data-df-cat]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    body.querySelectorAll('[data-df-del]').forEach((b) => {
      b.addEventListener('click', () => {
        state.draftFilters.delivery = b.dataset.dfDel;
        body.querySelectorAll('[data-df-del]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    body.querySelectorAll('[data-df-feat]').forEach((b) => {
      b.addEventListener('click', () => {
        state.draftFilters.feature = b.dataset.dfFeat;
        body.querySelectorAll('[data-df-feat]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    openSheet('filterSheet');
  }

  /* ==================== 真实全网行情走势折线图（基于实采历史统计） ==================== */
  function getRealMarketTrend(item, rangeKey) {
    const mt = state.marketTrends;
    if (!mt || !mt.plans || !mt.slugMap || !item || !item.slug) return null;
    const cfg = mt.slugMap[item.slug];
    if (!cfg || !cfg.planId) return null;
    const plan = mt.plans[cfg.planId];
    if (!plan) return null;

    const weekly = Array.isArray(plan.weekly) ? plan.weekly : [];
    const daily = Array.isArray(plan.daily) ? plan.daily : [];
    const supportsLongRange = weekly.length >= 2;
    let effectiveRange = rangeKey || '7d';
    if (!supportsLongRange && effectiveRange !== '7d') effectiveRange = '7d';
    if (effectiveRange === '7d' && daily.length < 2 && supportsLongRange) {
      effectiveRange = '30d';
    }

    let rawList = [];
    if (effectiveRange === '90d' && supportsLongRange) {
      rawList = weekly.slice();
    } else if (effectiveRange === '30d' && supportsLongRange) {
      rawList = weekly.slice(-5);
    } else {
      rawList = daily.slice();
    }

    const useMedian = cfg.metric === 'median';
    const points = rawList
      .map((pt) => {
        if (useMedian) {
          if (pt.median === null || pt.median === undefined || Number(pt.median) <= 0) return null;
          const val = Number(pt.median);
          return {
            label: String(pt.label || ''),
            fullLabel: String(pt.fullLabel || pt.label || ''),
            val,
            lowest: Number(pt.lowest || val),
            median: val,
            shops: pt.shops !== null && pt.shops !== undefined ? Number(pt.shops) : null,
          };
        }
        const val = Number(pt.lowest || 0);
        return {
          label: String(pt.label || ''),
          fullLabel: String(pt.fullLabel || pt.label || ''),
          val,
          lowest: val,
          median: pt.median !== null && pt.median !== undefined ? Number(pt.median) : null,
          shops: pt.shops !== null && pt.shops !== undefined ? Number(pt.shops) : null,
        };
      })
      .filter((pt) => pt && Number.isFinite(pt.val) && pt.val > 0);

    if (points.length < 2) return null;
    return {
      planName: plan.name || cfg.planId,
      metricLabel: useMedian ? '全网店铺中位价' : '全网在售最低价',
      effectiveRange,
      supportsLongRange,
      dateLabel: mt.dateLabel || '',
      todayLowest: Number(plan.todayLowest || points[points.length - 1].lowest || 0),
      todayMedian: Number(plan.todayMedian || points[points.length - 1].median || 0),
      shopsInStock: Number(plan.shopsInStock || 0),
      points,
    };
  }

  function renderPriceChartSVG(containerEl, trendData) {
    const points = trendData && Array.isArray(trendData.points) ? trendData.points : [];
    if (!containerEl || points.length < 2) return;
    const w = 340;
    const h = 136;
    const padL = 44;
    const padR = 16;
    const padT = 24;
    const padB = 22;

    const vals = points.map((p) => p.val);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const span = Math.max(maxVal - minVal, Math.max(minVal * 0.05, 1));
    const yMin = Math.max(0, minVal - span * 0.2);
    const yMax = maxVal + span * 0.22;
    const yRange = Math.max(yMax - yMin, 1);

    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const decimals = maxVal < 20 ? 1 : 0;

    const coords = points.map((pt, i) => {
      const x = padL + (i / (points.length - 1)) * plotW;
      const y = padT + (1 - (pt.val - yMin) / yRange) * plotH;
      return { x, y, val: pt.val, label: pt.label, fullLabel: pt.fullLabel, idx: i };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    let gridHtml = '';
    const gridLevels = 3;
    for (let i = 0; i <= gridLevels; i += 1) {
      const ratio = i / gridLevels;
      const y = padT + ratio * plotH;
      const labelVal = (yMax - ratio * yRange).toFixed(decimals);
      gridHtml += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="#EEF2F6" stroke-width="1" stroke-dasharray="${i === gridLevels ? '' : '3,3'}" />
        <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#64748B">¥${labelVal}</text>
      `;
    }

    const firstPt = coords[0];
    const midPt = coords[Math.floor((coords.length - 1) / 2)];
    const lastPt = coords[coords.length - 1];
    const xLabelHtml = `
      <text x="${padL}" y="${h - 5}" text-anchor="start" font-size="9.5" fill="#64748B">${escapeHtml(firstPt.label)}</text>
      ${coords.length >= 3 ? `<text x="${midPt.x.toFixed(1)}" y="${h - 5}" text-anchor="middle" font-size="9.5" fill="#64748B">${escapeHtml(midPt.label)}</text>` : ''}
      <text x="${w - padR}" y="${h - 5}" text-anchor="end" font-size="9.5" fill="#64748B">${escapeHtml(lastPt.label)}</text>
    `;

    const dotsHtml = coords.map((c, idx) => {
      const isLast = idx === coords.length - 1;
      return `
        <g class="chart-pt" data-pt-idx="${idx}" style="cursor:pointer;">
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="10" fill="transparent" />
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isLast ? 3.8 : 2.6}" fill="${isLast ? '#E6930E' : '#2F74FF'}" stroke="#FFFFFF" stroke-width="1.5" />
        </g>
      `;
    }).join('');

    const formatTipVal = (v) => `¥${Number(v).toFixed(v < 100 ? 2 : 0)}`;
    const renderTipMarkup = (c) => {
      const txt = `${c.label ? `${c.label} · ` : ''}${formatTipVal(c.val)}`;
      const boxW = Math.max(66, txt.length * 6.4 + 14);
      const rx = Math.max(padL, Math.min(c.x - boxW / 2, w - padR - boxW));
      const ry = Math.max(2, c.y - 22);
      return `
        <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${boxW.toFixed(1)}" height="17" rx="4" fill="#1B2331" />
        <text x="${(rx + boxW / 2).toFixed(1)}" y="${(ry + 11.5).toFixed(1)}" text-anchor="middle" font-size="9.2" font-weight="700" fill="#FCD34D">${escapeHtml(txt)}</text>
      `;
    };

    containerEl.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="buffAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2F74FF" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#2F74FF" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridHtml}
        <path d="${areaPath}" fill="url(#buffAreaGrad)" />
        <path d="${linePath}" fill="none" stroke="#2F74FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        ${dotsHtml}
        <g data-chart-tip="true">${renderTipMarkup(lastPt)}</g>
        ${xLabelHtml}
      </svg>
    `;

    const tipGroup = containerEl.querySelector('[data-chart-tip="true"]');
    containerEl.querySelectorAll('.chart-pt').forEach((ptEl) => {
      ptEl.addEventListener('click', () => {
        const idx = Number(ptEl.dataset.ptIdx);
        const c = coords[idx];
        if (c && tipGroup) tipGroup.innerHTML = renderTipMarkup(c);
      });
    });
  }

  /* ==================== 商品详情抽屉（三段式 + 多规格选择 + 价格走势图） ==================== */
  async function openProductDetail(productId, restoredDraft = null) {
    const titleEl = document.getElementById('detailSheetTitle');
    const bodyEl = document.getElementById('detailSheetBody');
    const footerEl = document.getElementById('detailSheetFooter');
    titleEl.textContent = '配置详情';
    bodyEl.innerHTML = '<div class="empty-state">正在读取最新规格与库存...</div>';
    footerEl.classList.add('hidden');
    footerEl.innerHTML = '';
    openSheet('detailSheet');

    let item = state.products.find((x) => String(x.id) === String(productId) || x.slug === String(productId));
    try {
      const data = await apiFetch(`/api/products/${encodeURIComponent(productId)}`, { method: 'GET' });
      if (data && data.item) {
        item = normalizeProduct(data.item);
      }
    } catch (_e) {
      // fallback
    }

    if (!item) {
      bodyEl.innerHTML = '<div class="empty-state">未找到该商品信息</div>';
      return;
    }

    titleEl.textContent = `${item.brandLabel} · ${item.plainBadge}`;
    let selectedVariant = item.minVariant || (item.variants.length > 0 ? item.variants[0] : null);
    let chartRange = '7d';
    let glossaryExpanded = false;
    let activeDetailTab = 'buy';
    if (restoredDraft && restoredDraft.variantId) {
      const matched = item.variants.find((v) => String(v.id) === String(restoredDraft.variantId));
      if (matched) selectedVariant = matched;
    }
    const defaultContact = (state.user && state.user.contact) || getSavedBuyerContact();
    const formState = {
      qty: restoredDraft ? Math.max(1, Number(restoredDraft.qty || 1)) : 1,
      contact: restoredDraft ? String(restoredDraft.contact || defaultContact) : defaultContact,
      targetAccount: restoredDraft ? String(restoredDraft.targetAccount || '') : '',
      warrantyAck: restoredDraft ? Boolean(restoredDraft.warrantyAck) : false
    };
    state.pendingOrderDraft = null;

    const renderDetailContent = () => {
      const activePrice = selectedVariant ? selectedVariant.price : item.price;
      const activeDelivery = selectedVariant ? selectedVariant.deliveryLabel : item.delivery;
      const activeMode = selectedVariant ? selectedVariant.fulfillMode : item.fulfillMode;
      const activeWarrantyDesc = selectedVariant ? selectedVariant.warrantyDesc : item.warrantySummary;
      const activeCodex = selectedVariant
        ? formatSupportBadge(selectedVariant.codexSupport, selectedVariant.codexLabel, 'Codex')
        : item.codexBadge;
      const activeAg = selectedVariant
        ? formatSupportBadge(selectedVariant.antigravitySupport, selectedVariant.antigravityLabel, '反重力')
        : item.agBadge;
      const showAgSpec = item.category === 'gemini' || (selectedVariant ? selectedVariant.antigravitySupport !== 'na' : item.showAntigravity);
      const activeStockCount = selectedVariant ? selectedVariant.stockCount : item.stockCount;
      const activeManualConfirm = selectedVariant ? selectedVariant.requiresManualConfirm : item.requiresManualConfirm;
      const activeRequiresTarget = selectedVariant ? selectedVariant.requiresTargetAccount : item.requiresTargetAccount;
      const activeStockInfo = normalizeStock(
        activeMode === 'auto' && activeStockCount === 0 ? '已售罄' : item.raw.stockStatus,
        activeStockCount,
        activeMode,
        activeManualConfirm
      );
      const isInquiry = activeMode === 'inquiry' || activePrice <= 0;
      const priceStr = formatPriceParts(activePrice).full;
      const minVariant = item.minVariant;
      const minVariantName = minVariant ? cleanVariantDisplayName(minVariant.name) : '';
      const activeVariantCleanName = selectedVariant ? cleanVariantDisplayName(selectedVariant.name) : item.title;

      const prevForm = document.getElementById('orderSubmitForm');
      if (prevForm) {
        formState.qty = Math.max(1, Number(prevForm.querySelector('input[name="qty"]')?.value || 1));
        formState.contact = String(prevForm.querySelector('input[name="contact"]')?.value || '');
        formState.targetAccount = String(prevForm.querySelector('input[name="targetAccount"]')?.value || '');
        const ackEl = prevForm.querySelector('input[name="warrantyAck"]');
        if (ackEl && selectedVariant && ackEl.dataset.variantId === String(selectedVariant.id)) {
          formState.warrantyAck = Boolean(ackEl.checked);
        }
      }

      const trendData = !isInquiry ? getRealMarketTrend(item, chartRange) : null;
      let chartSectionHtml = '';
      if (trendData && trendData.points.length >= 2) {
        const pts = trendData.points;
        const firstP = pts[0].val;
        const lastP = pts[pts.length - 1].val;
        const diffPct = firstP > 0 ? (((lastP - firstP) / firstP) * 100).toFixed(1) : '0.0';
        const diffNum = Number(diffPct);
        const isDown = diffNum <= 0;
        const fmt = (n) => Number(n || 0).toFixed(Number(n || 0) < 100 ? 2 : 0);
        const changeBadgeText = Math.abs(diffNum) < 0.05 ? '持平' : `${isDown ? '↓' : '↑'} ${Math.abs(diffNum)}%`;

        chartSectionHtml = `
          <div class="chart-section">
            <div class="chart-head">
              <div class="chart-title-group">
                <span class="chart-title">全网真实行情</span>
                <span class="chart-ref-tag">${escapeHtml(trendData.metricLabel)}</span>
                <span class="chart-change ${isDown ? 'down' : 'up'}">${changeBadgeText}</span>
              </div>
              <div class="chart-range-tabs">
                <button type="button" class="cr-btn ${trendData.effectiveRange === '7d' ? 'active' : ''}" data-chart-range="7d">7天</button>
                ${trendData.supportsLongRange ? `
                  <button type="button" class="cr-btn ${trendData.effectiveRange === '30d' ? 'active' : ''}" data-chart-range="30d">近4周</button>
                  <button type="button" class="cr-btn ${trendData.effectiveRange === '90d' ? 'active' : ''}" data-chart-range="90d">9周大盘</button>
                ` : ''}
              </div>
            </div>
            <div class="chart-svg-wrap" id="detailPriceChart"></div>
            <div class="chart-stats-bar">
              <span>全网最低 <strong>¥${fmt(trendData.todayLowest)}</strong></span>
              <span>店铺中位 <strong>${trendData.todayMedian > 0 ? `¥${fmt(trendData.todayMedian)}` : '-'}</strong></span>
              <span>在售店铺 <strong>${trendData.shopsInStock > 0 ? `${trendData.shopsInStock}家` : '-'}</strong></span>
            </div>
          </div>
        `;
      }

      const heroPriceNoteHtml = '';

      const buyCheckItems = [
        { ok: true, text: activeWarrantyDesc.includes('双保') ? `${item.warrantyBadge}·双保` : item.warrantyBadge },
        { ok: true, text: activeDelivery },
        activeCodex.supported
          ? { ok: true, text: '支持写代码插件' }
          : showAgSpec && activeAg.supported
          ? { ok: true, text: '支持反重力' }
          : { ok: true, text: activeMode === 'auto' ? '自动秒发' : activeMode === 'inquiry' ? '人工核价' : '人工交付' }
      ];

      const activeWarrantyDays = Number(selectedVariant ? selectedVariant.warrantyDays : item.warrantyDays || 0);
      const warrantyDurationText = isInquiry
        ? '以客服当次书面确认为准'
        : activeWarrantyDays >= 30
        ? `${activeWarrantyDays} 天完整周期`
        : activeWarrantyDays > 0
        ? `${activeWarrantyDays} 天保障期`
        : item.warrantyBadge.includes('h')
        ? `仅首登核验（${item.warrantyBadge}）`
        : '仅保首次登录成功';

      const aftersaleBoundaryText = isInquiry
        ? '先确认报价与质保条款再付款，不自动扣款'
        : activeWarrantyDesc.includes('双保')
        ? '期内会员失效或非违规封号均按规则处理；多人共享/改密/高危节点不赔'
        : activeWarrantyDesc.includes('仅保首登') || activeWarrantyDesc.includes('首次登录') || activeWarrantyDays === 0
        ? '仅保首次登录核验正常，后续掉订阅或风控封号不退不换'
        : '期内保订阅有效，官方主动风控封号及违规使用不在赔付范围';

      const featureBoundaryText = item.isBlankNoMember
        ? '纯空白基础号，不含任何付费会员订阅'
        : item.category === 'gemini'
        ? (activeAg.supported ? `支持反重力(${activeAg.detail})，不含谷歌云` : '仅含 Gemini 网页端，明确不包反重力与谷歌云')
        : activeCodex.supported
        ? `${String(activeCodex.detail || '').includes('写代码') ? activeCodex.detail : `支持写代码插件(${activeCodex.detail})`}，独享不拼车`
        : `${activeCodex.detail === '不适用' ? '以本品标明会员权益为准' : `写代码插件：${activeCodex.detail}`}`;

      titleEl.textContent = `${item.brandLabel} · ${item.plainBadge}`;

      bodyEl.innerHTML = `
        <!-- ==================== 第二界面：纯净选购与下单（零文字墙） ==================== -->
        <div class="detail-tab-pane" id="detailPaneBuy">
          <div class="detail-hero-box">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div style="display:flex;align-items:flex-start;gap:11px;min-width:0;flex:1;">
                <div class="detail-hero-icon-wrap">${renderBrandSquircleIcon(item)}</div>
                <div style="min-width:0;">
                  <div class="detail-hero-title">${escapeHtml(item.title)}</div>
                  <div class="detail-hero-sub">${escapeHtml(item.plainDesc)}</div>
                </div>
              </div>
              <div class="hero-price-col">
                <div class="hero-price-label">${isInquiry ? '报价方式' : '当前售价'}</div>
                <div class="detail-hero-price">${isInquiry ? '按需另询' : `¥${priceStr}`}</div>
              </div>
            </div>
            <div class="detail-badges-wrap">
              <span class="detail-badge">${escapeHtml(item.usdTier)}</span>
              <span class="detail-badge">${escapeHtml(activeDelivery)}</span>
              <span class="detail-badge">${escapeHtml(activeStockInfo.label)}</span>
              ${activeManualConfirm ? '<span class="detail-badge is-warn">拍前先问现货</span>' : ''}
            </div>
            ${heroPriceNoteHtml}
          </div>

          ${chartSectionHtml}

          <!-- 极简一行保障摘要（点击提交付款弹出独立「售前售后须知弹窗」） -->
          <div class="detail-notice-strip">
            <div class="dns-checks">
              ${buyCheckItems.map((c) => `<span class="dns-item"><span class="dns-tick">✓</span>${escapeHtml(c.text)}</span>`).join('')}
            </div>
          </div>

          <!-- 默认收起的 1 行名词对照（不占首屏） -->
          <div class="glossary-box detail-glossary-compact">
            <button type="button" class="glossary-toggle-btn" id="toggleGlossaryBtn" aria-expanded="${glossaryExpanded ? 'true' : 'false'}">
              <span>💡 分不清「成品号 / 代充 / 双保 / 首登」？</span>
              <span class="glossary-toggle-pill">${glossaryExpanded ? '收起对照 ▴' : '展开对照 ▾'}</span>
            </button>
            <div class="glossary-body ${glossaryExpanded ? '' : 'hidden'}" id="glossaryCompareBody">
              <div class="glossary-compare-grid">
                <div class="glossary-col">
                  <h6>交付方式对照</h6>
                  <div><strong>成品号</strong>：给你全新账号密码直接登录，独立隔离、不用交自己邮箱。</div>
                  <div style="margin-top:4px;"><strong>本人号代充</strong>：充到你平时在用的账号，保留聊天记录（通常需旧会员已到期）。</div>
                </div>
                <div class="glossary-col">
                  <h6>保障方式对照</h6>
                  <div><strong>双保</strong>：质保期内非违规操作导致的会员失效或封号，均按规则售后处理。</div>
                  <div style="margin-top:4px;"><strong>仅首登 / 仅保会员</strong>：仅保首次成功登录或仅保会员不掉，官方风控封号不保。</div>
                </div>
              </div>
              <div class="glossary-rule-note">
                ⚠️ 以上为通用名词解释，<strong>不代表本商品额外承诺</strong>；具体质保时长、权限与赔付边界以点击付款后的「售前须知」确认弹窗为准。
              </div>
            </div>
          </div>

          ${isInquiry ? `
            <div class="detail-block" style="background:#FFFBEB;border-color:#FDE68A;color:#92400E;">
              <h5>人工确认档位</h5>
              <div>当前档位暂无固定现货价，请通过「资源广场」提交需求或联系人工核实最新现货与报价。</div>
            </div>
          ` : ''}
        </div>
      `;

      const syncFormInputs = () => {
        const curForm = document.getElementById('orderSubmitForm');
        if (curForm) {
          formState.qty = Math.max(1, Number(curForm.querySelector('input[name="qty"]')?.value || 1));
          formState.contact = String(curForm.querySelector('input[name="contact"]')?.value || '');
          formState.targetAccount = String(curForm.querySelector('input[name="targetAccount"]')?.value || '');
        }
        const ackInput = document.getElementById('noticeWarrantyAck');
        if (ackInput && selectedVariant && ackInput.dataset.variantId === String(selectedVariant.id)) {
          formState.warrantyAck = Boolean(ackInput.checked);
        }
      };

      /* ==================== 第三界面：独立弹窗「售前售后须知与你的订单」 ==================== */
      const openNoticeModal = () => {
        syncFormInputs();
        const modalEl = document.getElementById('presalesNoticeModal');
        const backdropEl = document.getElementById('presalesNoticeBackdrop');
        const mBody = document.getElementById('presalesNoticeBody');
        const mFooter = document.getElementById('presalesNoticeFooter');
        const mClose = document.getElementById('closePresalesNoticeBtn');
        if (!modalEl || !backdropEl || !mBody || !mFooter) return;

        const initTotal = (activePrice * formState.qty).toFixed(2);
        const canPlaceOrder = !isInquiry && activeStockInfo.canOrder;
        let hasReachedBottom = Boolean(formState.warrantyAck);

        mBody.innerHTML = `
          <div class="detail-tab-pane" id="detailPaneNotice">
            <div class="notice-order-bar">
              <div class="nob-ico">${renderBrandSquircleIcon(item)}</div>
              <div class="nob-main">
                <div class="nob-title">${escapeHtml(item.title)}</div>
                <div class="nob-sub">${escapeHtml(activeVariantCleanName)} × <span id="noticeQtySpan">${formState.qty}</span></div>
                <div class="nob-fee-note" id="noticeFeeBreakdown">✓ 已含平台人工验真与质保兜底（0 额外手续费）</div>
              </div>
              <div class="nob-price" id="noticeTotalPrice">${isInquiry ? '另询' : `¥${initTotal}`}</div>
            </div>

            <!-- 统一浅色编辑风 4 格核心边界：质保时长 / 售后边界 / 交付方式 / 权限边界 -->
            <div class="notice-key-grid">
              <div class="nk-card is-warranty">
                <div class="nk-label"><span class="nk-dot"></span>质保时长</div>
                <div class="nk-val">${escapeHtml(warrantyDurationText)}</div>
              </div>
              <div class="nk-card is-boundary">
                <div class="nk-label"><span class="nk-dot"></span>售后边界</div>
                <div class="nk-val">${escapeHtml(aftersaleBoundaryText)}</div>
              </div>
              <div class="nk-card">
                <div class="nk-label"><span class="nk-dot"></span>交付方式</div>
                <div class="nk-val">${escapeHtml(activeDelivery)} · ${escapeHtml(activeStockInfo.label)}</div>
              </div>
              <div class="nk-card">
                <div class="nk-label"><span class="nk-dot"></span>权限边界</div>
                <div class="nk-val">${escapeHtml(featureBoundaryText)}</div>
              </div>
            </div>

            ${buildPresalesGuideHtml(item, selectedVariant, activeDelivery, activeWarrantyDesc, activeCodex, activeAg)}

            <div class="notice-faq-box">
              <div class="notice-faq-head">常见售后问题提前说清楚</div>
              <details class="notice-faq-item">
                <summary>付款后多久能拿到账号 / 充到账？</summary>
                <div class="notice-faq-ans">常规现货确认核款后即时处理（高峰期或人工排单档位以当日客服通知为准），订单页可随时追踪状态与复制凭证。</div>
              </details>
              <details class="notice-faq-item">
                <summary>质保期内出现掉订阅或异常怎么售后？</summary>
                <div class="notice-faq-ans">在本规格质保时长与保障范围内，保留录屏/截图凭证联系客服按规则补号或处理；违规多人共享、擅自改密改绑、高危节点或超出质保期不赔。</div>
              </details>
            </div>

            ${canPlaceOrder ? `
              <div class="detail-order-card" id="noticeOrderCard">
                <div class="doc-head">
                  <span class="doc-title">你的订单</span>
                  <span class="doc-spec-pill">${escapeHtml(activeVariantCleanName)}</span>
                </div>
                <form id="orderSubmitForm">
                  <div class="form-row-2">
                    <div class="form-field">
                      <label>购买数量</label>
                      <input type="number" class="form-input" name="qty" min="1" max="20" value="${formState.qty}" required />
                    </div>
                    <div class="form-field" style="margin-bottom:0;">
                      <label>联系微信 / 邮箱（必填）</label>
                      <input type="text" class="form-input" name="contact" value="${escapeHtml(formState.contact)}" placeholder="微信号或邮箱" required />
                    </div>
                  </div>
                </form>
              </div>

              <div class="nm-scroll-cue ${hasReachedBottom ? 'hidden' : ''}" id="noticeBottomCue">
                <span>↓ 继续滑到最底部，出现「我已阅读并同意」勾选框</span>
              </div>

              <div class="notice-ack-wrap nm-body-ack-wrap ${hasReachedBottom ? '' : 'hidden'}" id="noticeAckWrap">
                <label class="ack-box notice-ack-box">
                  <input type="checkbox" id="noticeWarrantyAck" name="warrantyAck" data-variant-id="${selectedVariant ? selectedVariant.id : 0}" ${formState.warrantyAck ? 'checked' : ''} />
                  <span>我已阅读并同意<strong>质保时长（${escapeHtml(warrantyDurationText)}）与以上售后边界</strong>（超期/违规使用不赔）。</span>
                </label>
              </div>
            ` : ''}
          </div>
        `;

        if (!canPlaceOrder) {
          mFooter.innerHTML = `<button type="button" class="btn-secondary" style="width:100%" id="backToBuyStepBtn">我知道了，返回详情</button>`;
        } else {
          mFooter.innerHTML = `
            <div class="nm-read-status ${formState.warrantyAck ? 'is-checked' : hasReachedBottom ? 'is-ready' : ''}" id="noticeReadStatusBar">
              ${formState.warrantyAck
                ? '✓ 已阅读并同意售前售后须知与售后边界'
                : hasReachedBottom
                ? '✓ 已滑到底部 · 请勾选「我已阅读并同意」后付款'
                : '↓ 请滑到最底部阅读售前售后须知并填写订单，滑到底后出现同意勾选'}
            </div>
            <div class="nm-footer-actions">
              <button type="button" class="btn-gold notice-footer-go ${hasReachedBottom ? '' : 'is-awaiting-read'}" id="confirmNoticePayBtn">确认并付款 ¥${initTotal} →</button>
            </div>
          `;
        }

        backdropEl.classList.remove('hidden');
        modalEl.classList.remove('hidden');
        bindNoticeModalScrollGuards();
        updateScrollLocks();
        mBody.scrollTop = 0;

        const readStatusEl = document.getElementById('noticeReadStatusBar');
        const bottomCueEl = document.getElementById('noticeBottomCue');
        const ackWrapEl = document.getElementById('noticeAckWrap');
        const noticeAckEl = document.getElementById('noticeWarrantyAck');
        const confirmPayBtnRef = document.getElementById('confirmNoticePayBtn');

        const refreshReadStatus = (errorMsg = '') => {
          if (confirmPayBtnRef) {
            confirmPayBtnRef.classList.toggle('is-awaiting-read', !hasReachedBottom);
          }
          if (!readStatusEl) return;
          readStatusEl.classList.remove('is-ready', 'is-checked', 'is-error', 'is-shake-error');
          if (errorMsg) {
            readStatusEl.textContent = errorMsg;
            readStatusEl.classList.add('is-error');
            void readStatusEl.offsetWidth;
            readStatusEl.classList.add('is-shake-error');
            return;
          }
          if (noticeAckEl && noticeAckEl.checked) {
            readStatusEl.textContent = '✓ 已阅读并同意售前售后须知与售后边界';
            readStatusEl.classList.add('is-checked');
          } else if (hasReachedBottom) {
            readStatusEl.textContent = '✓ 已滑到底部 · 请勾选「我已阅读并同意」后付款';
            readStatusEl.classList.add('is-ready');
          } else {
            readStatusEl.textContent = '↓ 请滑到最底部阅读售前售后须知并填写订单，滑到底后出现同意勾选';
          }
        };

        const revealAckAtBottom = () => {
          if (hasReachedBottom) return;
          hasReachedBottom = true;
          clearToast();
          if (bottomCueEl) bottomCueEl.classList.add('hidden');
          if (ackWrapEl) {
            ackWrapEl.classList.remove('hidden');
            requestAnimationFrame(() => {
              ackWrapEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
            });
          }
          refreshReadStatus();
        };

        const checkBottomReached = () => {
          if (!canPlaceOrder || hasReachedBottom) return;
          if (mBody.clientHeight < 80) return;
          const remaining = mBody.scrollHeight - mBody.scrollTop - mBody.clientHeight;
          if (remaining <= 40) {
            revealAckAtBottom();
          }
        };

        mBody.onscroll = checkBottomReached;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (canPlaceOrder && mBody.clientHeight > 100 && mBody.scrollHeight <= mBody.clientHeight + 8) {
              revealAckAtBottom();
            }
          });
        });

        const modalForm = document.getElementById('orderSubmitForm');
        const modalQtyInput = modalForm?.querySelector('input[name="qty"]');
        const updateModalTotals = (q) => {
          const safeQ = Math.max(1, Number(q || 1));
          formState.qty = safeQ;
          const nextTotal = (activePrice * safeQ).toFixed(2);
          const nQty = document.getElementById('noticeQtySpan');
          const nPrice = document.getElementById('noticeTotalPrice');
          const payBtn = document.getElementById('confirmNoticePayBtn');
          const dQty = document.getElementById('orderQtySpan');
          const dTotal = document.getElementById('orderTotalSpan');
          if (nQty) nQty.textContent = String(safeQ);
          if (nPrice) nPrice.textContent = `¥${nextTotal}`;
          if (payBtn) payBtn.textContent = `确认并付款 ¥${nextTotal} →`;
          if (dQty) dQty.textContent = String(safeQ);
          if (dTotal) dTotal.textContent = nextTotal;
        };
        if (modalQtyInput) {
          modalQtyInput.addEventListener('input', () => updateModalTotals(modalQtyInput.value));
        }
        const modalContactInput = modalForm?.querySelector('input[name="contact"]');
        if (modalContactInput) {
          modalContactInput.addEventListener('input', () => {
            formState.contact = modalContactInput.value;
            saveBuyerContact(modalContactInput.value);
          });
          modalContactInput.addEventListener('change', () => {
            saveBuyerContact(modalContactInput.value);
          });
        }

        const closeThisModal = () => {
          syncFormInputs();
          closePresalesModal();
        };

        backdropEl.onclick = closeThisModal;
        if (mClose) mClose.onclick = closeThisModal;
        const backBtn = document.getElementById('backToBuyStepBtn');
        if (backBtn) backBtn.onclick = closeThisModal;

        if (noticeAckEl) {
          noticeAckEl.addEventListener('change', () => {
            formState.warrantyAck = Boolean(noticeAckEl.checked);
            if (ackWrapEl) {
              ackWrapEl.classList.remove('is-shake-error');
              setInlineError(ackWrapEl, '');
            }
            refreshReadStatus();
          });
        }

        const handleConfirmNoticePay = async () => {
          syncFormInputs();
          const ackChecked = Boolean(document.getElementById('noticeWarrantyAck')?.checked);

          // 1) 未滑到最底部：标红色 + 弹出提醒弹窗
          if (!hasReachedBottom) {
            refreshReadStatus('⚠️ 请先滑到最底部完整阅读售前售后须知并填写订单，滑到底后勾选同意');
            showToast('请先滑到最底部阅读售前售后须知并勾选同意');
            showNoticeAlert(
              '请先阅读售前售后须知',
              '请先向下滑动至最底部，完整阅读质保时长、售后边界并填写订单，待底部出现「我已阅读并同意」后勾选确认再付款。',
              '我知道了，去继续阅读'
            );
            return;
          }

          // 2) 已滑到底但未勾选同意：标红色 + 弹出提醒弹窗
          if (!ackChecked) {
            if (ackWrapEl) {
              ackWrapEl.classList.remove('is-shake-error');
              void ackWrapEl.offsetWidth;
              ackWrapEl.classList.add('is-shake-error');
              setInlineError(ackWrapEl, '请先勾选同意以上质保时长与售后边界后再付款');
              ackWrapEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
            }
            refreshReadStatus('⚠️ 请先勾选底部「我已阅读并同意」后再继续付款');
            showToast('请先勾选同意售前售后须知与售后边界');
            showNoticeAlert(
              '请先勾选同意售前售后须知',
              '请勾选底部的「我已阅读并同意质保时长与售后边界」，确认无误后再提交付款。',
              '去勾选同意',
              () => {
                ackWrapEl?.scrollIntoView({ behavior: 'smooth', block: 'end' });
              }
            );
            return;
          }

          // 3) 校验「你的订单」必填项（与真实后端保持 100% 一致）
          if (modalForm) {
            setInlineError(modalForm, '');
          }
          if (!formState.contact.trim()) {
            if (modalForm) {
              setInlineError(modalForm, '请先在「你的订单」中填写联系微信或邮箱');
              modalForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
              modalForm.querySelector('input[name="contact"]')?.focus();
            }
            showToast('请先填写联系微信或邮箱');
            return;
          }

          const finalTotalNum = Number((activePrice * formState.qty).toFixed(2));
          try {
            const createdRes = await apiFetch('/api/orders', {
              method: 'POST',
              body: {
                productId: Number(item.id),
                variantId: selectedVariant ? Number(selectedVariant.id) : null,
                qty: formState.qty,
                contact: formState.contact.trim(),
                targetAccount: formState.targetAccount.trim(),
                warrantyAck: true
              }
            });
            const liveOrder = normalizeOrder(createdRes.order || createdRes);
            closePresalesModal();
            closeAllSheets();
            loadOrders().catch(() => {});
            openConfirmPaySheet(liveOrder, true);
            return;
          } catch (err) {
            if (err && err.isHttpError) {
              if (modalForm) setInlineError(modalForm, err.message);
              showToast(err.message);
              return;
            }
          }

          const rndCode = Math.random().toString(36).slice(2, 8).toUpperCase();
          const nowTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
          const previewOrder = {
            id: `preview-${rndCode}`,
            orderNo: `AB-${nowTag}-${rndCode}`,
            productTitle: item.title,
            variantName: activeVariantCleanName,
            qty: formState.qty,
            totalPrice: finalTotalNum,
            contact: formState.contact.trim(),
            targetAccount: formState.targetAccount.trim(),
            warrantyDesc: warrantyDurationText,
            statusRaw: 'pending_pay',
            statusLabel: '待付款',
            deliveryPayload: '',
            isOfflineFallback: true
          };
          closePresalesModal();
          openConfirmPaySheet(previewOrder, true);
        };

        const confirmPayBtn = document.getElementById('confirmNoticePayBtn');
        if (confirmPayBtn) {
          confirmPayBtn.addEventListener('click', handleConfirmNoticePay);
        }
        if (modalForm) {
          modalForm.addEventListener('submit', (e) => {
            e.preventDefault();
            handleConfirmNoticePay();
          });
        }
      };

      bodyEl.querySelectorAll('[data-detail-tab="notice"]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openNoticeModal();
        });
      });

      const glossaryBtn = document.getElementById('toggleGlossaryBtn');
      if (glossaryBtn) {
        glossaryBtn.addEventListener('click', () => {
          glossaryExpanded = !glossaryExpanded;
          const gBody = document.getElementById('glossaryCompareBody');
          if (gBody) gBody.classList.toggle('hidden', !glossaryExpanded);
          glossaryBtn.setAttribute('aria-expanded', glossaryExpanded ? 'true' : 'false');
          const pill = glossaryBtn.querySelector('.glossary-toggle-pill');
          if (pill) pill.textContent = glossaryExpanded ? '收起对照 ▴' : '展开对照 ▾';
        });
      }

      bodyEl.querySelectorAll('[data-pick-variant]').forEach((btn) => {
        btn.addEventListener('click', () => {
          syncFormInputs();
          const vid = Number(btn.dataset.pickVariant);
          if (!selectedVariant || selectedVariant.id !== vid) {
            selectedVariant = item.variants.find((v) => v.id === vid) || selectedVariant;
            // P1: 切换子规格时强制重置清空 warrantyAck，防沿用旧规格确认
            formState.warrantyAck = false;
            renderDetailContent();
          }
        });
      });

      if (trendData && trendData.points.length >= 2) {
        renderPriceChartSVG(document.getElementById('detailPriceChart'), trendData);
        bodyEl.querySelectorAll('[data-chart-range]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncFormInputs();
            const nextRange = btn.dataset.chartRange;
            if (nextRange && nextRange !== chartRange) {
              chartRange = nextRange;
              renderDetailContent();
            }
          });
        });
      }

      footerEl.classList.remove('hidden');
      const isHighTicket = !isInquiry && Number(activePrice) >= HIGH_TICKET_THRESHOLD;
      if (isInquiry) {
        footerEl.innerHTML = `<button type="button" class="btn-gold" style="width:100%" id="highTicketContactBtn">联系客服核价与排期 →</button>`;
      } else if (isHighTicket) {
        const unitStr = Number(activePrice).toFixed(2);
        footerEl.innerHTML = `
          <div style="flex:1;min-width:0;">
            <div style="font-size:11px;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">高阶档位 · 人工 1 对 1 对接</div>
            <div class="text-gold" style="font-size:17.5px;font-weight:900;">¥${unitStr}</div>
          </div>
          <button type="button" class="btn-gold" style="flex:1.05;" id="highTicketContactBtn">联系客服下单 →</button>
        `;
      } else if (!activeStockInfo.canOrder) {
        footerEl.innerHTML = `<button type="button" class="btn-secondary" style="width:100%" disabled>当前规格已售罄</button>`;
      } else {
        const initTotal = (activePrice * formState.qty).toFixed(2);
        const unitStr = Number(activePrice).toFixed(2);
        footerEl.innerHTML = `
          <div style="flex:1;min-width:0;">
            <div id="orderFooterUnitLine" style="font-size:11px;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escapeHtml(activeVariantCleanName)} · ¥${unitStr} × <span id="orderQtySpan">${formState.qty}</span>
            </div>
            <div class="text-gold" style="font-size:17.5px;font-weight:900;">合计应付 ¥<span id="orderTotalSpan">${initTotal}</span></div>
          </div>
          <button type="button" class="btn-gold" style="flex:1.05;" id="fixedSubmitOrderBtn">提交付款 →</button>
        `;
      }

      const htContactBtn = document.getElementById('highTicketContactBtn');
      if (htContactBtn) {
        htContactBtn.addEventListener('click', () => {
          closeAllSheets();
          openHighTicketServiceSheet(item, activePrice, activeDelivery, warrantyDurationText);
        });
      }

      const stepSubmitBtn = document.getElementById('fixedSubmitOrderBtn');
      if (stepSubmitBtn) {
        stepSubmitBtn.addEventListener('click', () => openNoticeModal());
      }
    };

    renderDetailContent();
  }

  const HIGH_TICKET_THRESHOLD = 500;
  const OFFICIAL_QQ_GROUP = '1140169004';
  const WECHAT_GROUP_QR_IMG = '';

  function openHighTicketServiceSheet(item, activePrice, activeDelivery, warrantyText) {
    stopPaySheetTimers();
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    const amountStr = Number(activePrice || 0).toFixed(2);
    const consultText = `你好，我要办理：${item.title}（¥${amountStr}，${activeDelivery}），请协助确认实时库存与开通流程。`;

    titleEl.textContent = '高价档位 · 专属客服对接';
    bodyEl.innerHTML = `
      <div class="ht-svc-card">
        <div class="ht-svc-head">
          <div class="ht-svc-title">${escapeHtml(item.title)}</div>
          <div class="ht-svc-price">¥${amountStr}</div>
        </div>
        <div style="font-size:12px;color:#475569;line-height:1.55;">
          <div>交付方式：<strong>${escapeHtml(activeDelivery)}</strong> · 质保边界：<strong>${escapeHtml(warrantyText)}</strong></div>
          <div style="margin-top:4px;color:#B45309;font-weight:700;">💡 满 ¥500 高阶档位统一走人工 1 对 1 核验排期，不直接线上扣款，确保账号与库存稳妥后再办理。</div>
        </div>
      </div>

      <div class="ht-svc-qr-box">
        ${WECHAT_GROUP_QR_IMG ? `
          <img src="${escapeHtml(WECHAT_GROUP_QR_IMG)}" alt="官方微信客服群二维码" />
          <div style="font-size:13px;font-weight:800;color:#111827;">长按 / 微信扫码进客服群对接</div>
          <div style="font-size:11.5px;color:#64748B;margin-top:3px;">进群发送下方商品信息，客服 1 对 1 核验开通</div>
        ` : `
          <div style="font-size:13.5px;font-weight:800;color:#111827;margin-bottom:4px;">💬 微信客服群二维码</div>
          <div style="font-size:12px;color:#64748B;line-height:1.55;">微信群二维码正在同步中，当前请直接加入下方<strong>官方 QQ 群</strong>极速对接办理</div>
        `}
      </div>

      <div class="ht-svc-qq-box">
        <div style="min-width:0;">
          <div style="font-size:11.5px;color:#1D4ED8;font-weight:800;">官方交流 / 大额对接 QQ 群</div>
          <div style="font-size:17px;font-weight:900;color:#0F172A;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;margin-top:2px;">${OFFICIAL_QQ_GROUP}</div>
        </div>
        <button type="button" class="btn-sm btn-sm-primary" id="htCopyQqGroupBtn">复制 QQ 群号</button>
      </div>

      <button type="button" class="btn-gold" id="htCopyConsultMsgBtn">一键复制本品咨询信息发群/客服</button>
    `;
    openSheet('genericSheet');

    document.getElementById('htCopyQqGroupBtn')?.addEventListener('click', () => {
      copyText(OFFICIAL_QQ_GROUP, `已复制官方 QQ 群号：${OFFICIAL_QQ_GROUP}`);
    });
    document.getElementById('htCopyConsultMsgBtn')?.addEventListener('click', () => {
      copyText(consultText, '已复制商品咨询信息，进群粘贴即可极速对接');
    });
  }

  function openQrPreview(imgSrc, captionText) {
    if (!imgSrc) return;
    let absUrl = imgSrc;
    try {
      absUrl = new URL(imgSrc, window.location.href).href;
    } catch (_e) {
      // keep raw
    }
    if (window.WeixinJSBridge && typeof window.WeixinJSBridge.invoke === 'function') {
      try {
        window.WeixinJSBridge.invoke('imagePreview', {
          current: absUrl,
          urls: [absUrl],
        });
        return;
      } catch (_e) {
        // fallback to custom clean lightbox
      }
    }
    const old = document.getElementById('qrLightboxOverlay');
    if (old) old.remove();
    const mask = document.createElement('div');
    mask.id = 'qrLightboxOverlay';
    mask.className = 'qr-lightbox-mask';
    mask.innerHTML = `
      <div class="qr-lightbox-card">
        <img src="${escapeHtml(absUrl)}" alt="长按识别二维码" />
        <div style="margin-top:10px;font-size:13px;font-weight:800;color:#0F172A;">${escapeHtml(captionText || '长按上方二维码识别付款')}</div>
        <div style="margin-top:4px;font-size:11.5px;color:#64748B;">微信内长按图片即可直接弹出「识别图中二维码」</div>
        <button type="button" class="btn-secondary" style="margin-top:12px;width:100%;" id="closeQrLightboxBtn">关闭返回</button>
      </div>
    `;
    document.body.appendChild(mask);
    mask.addEventListener('click', (ev) => {
      if (ev.target === mask) mask.remove();
    });
    document.getElementById('closeQrLightboxBtn')?.addEventListener('click', () => mask.remove());
  }

  function buildPayBrandSvg(channel) {
    if (channel === 'alipay') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M18.6 14.3c-1.8-.6-3.7-1.4-4.7-1.9.7-1.3 1.3-2.9 1.6-4.4H12V6.4h4.4V5.1H12V3h-1.8v2.1H5.8v1.3h4.4V8H6.5v1.3h6.9c-.3 1-.7 2-1.2 2.9-1.7-.7-3.4-1.1-4.8-1.1-2.2 0-3.7 1.2-3.7 3 0 1.9 1.6 3.1 3.9 3.1 2 0 3.7-.9 5-2.3 1.7.9 4.2 2 6.8 3.1l.9-1.8c-.5-.2-1.1-.4-1.7-.9Zm-11 .9c-1.4 0-2.2-.6-2.2-1.5 0-1 .9-1.6 2.3-1.6 1.1 0 2.3.4 3.6 1-1 1.4-2.3 2.1-3.7 2.1Z"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M9.5 4C5.4 4 2 6.8 2 10.2c0 2 1.1 3.7 2.9 4.9l-.7 2.3 2.6-1.3c.9.2 1.8.4 2.7.4.3 0 .6 0 .9-.1-.2-.6-.4-1.2-.4-1.9 0-3.1 2.9-5.6 6.5-5.6.3 0 .6 0 .9.1C16.7 6.1 13.4 4 9.5 4Zm-2.6 5.1c-.6 0-1-.4-1-1s.4-1 1-1 1 .4 1 1-.4 1-1 1Zm5.2 0c-.6 0-1-.4-1-1s.4-1 1-1 1 .4 1 1-.4 1-1 1Zm4.4 1c-3.1 0-5.5 2-5.5 4.5s2.5 4.5 5.5 4.5c.7 0 1.4-.1 2.1-.3l2 1-.5-1.8c1.2-.9 2-2.1 2-3.4-.1-2.5-2.6-4.5-5.6-4.5Zm-1.9 3.7c-.5 0-.8-.3-.8-.8s.3-.8.8-.8.8.3.8.8-.4.8-.8.8Zm3.8 0c-.5 0-.8-.3-.8-.8s.3-.8.8-.8.8.3.8.8-.3.8-.8.8Z"/></svg>';
  }

  function buildPlaceholderQrSvg(channel) {
    const accent = channel === 'alipay' ? '#1677FF' : '#07C160';
    return (
      `<svg viewBox="0 0 140 140" width="144" height="144" fill="none" aria-label="${channel === 'alipay' ? '支付宝' : '微信'}收款二维码">` +
        '<rect width="140" height="140" rx="8" fill="#FFFFFF"/>' +
        '<rect x="10" y="10" width="32" height="32" rx="4" stroke="#111827" stroke-width="5"/>' +
        '<rect x="19" y="19" width="14" height="14" rx="2" fill="#111827"/>' +
        '<rect x="98" y="10" width="32" height="32" rx="4" stroke="#111827" stroke-width="5"/>' +
        '<rect x="107" y="19" width="14" height="14" rx="2" fill="#111827"/>' +
        '<rect x="10" y="98" width="32" height="32" rx="4" stroke="#111827" stroke-width="5"/>' +
        '<rect x="19" y="107" width="14" height="14" rx="2" fill="#111827"/>' +
        '<path d="M54 12h8v8h-8zm16 0h8v16h-8zm16 8h6v12h-6zm-32 16h12v8H54zm24 8h10v8H78zM12 54h10v8H12zm18 0h12v10H30zm22 4h8v10h-8zm58-4h16v8h-16zm-12 14h10v10H98zm20 2h10v16h-10zM12 72h16v8H12zm24 4h10v10H36zm18 14h10v10H54zm22 4h12v8H76zm18 2h12v12H94zm20 12h14v12h-14zm-60 12h16v10H54zm24 2h10v8H78zm18 2h12v6H96z" fill="#1E293B"/>' +
        `<rect x="54" y="54" width="32" height="32" rx="8" fill="${accent}"/>` +
        `<text x="70" y="75" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="900" font-family="sans-serif">${channel === 'alipay' ? '支' : '微'}</text>` +
      '</svg>'
    );
  }

  function openConfirmPaySheet(order, isGuestOrder = false) {
    stopPaySheetTimers();
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    let payChannel = 'wechat';
    let userEditedPayNote = false;
    let customPayNote = '';
    let remainSec = 15 * 60;
    const isWeChatBrowser = /MicroMessenger/i.test(navigator.userAgent || '');

    titleEl.textContent = '收银台 · 选择支付方式';

    const makeDefaultNote = (ch) => {
      const name = ch === 'alipay' ? '支付宝' : '微信支付';
      return `${name}已付，请核款`;
    };

    const formatCountdown = (sec) => {
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return `${m}:${s}`;
    };

    const renderPayBody = () => {
      const channelName = payChannel === 'alipay' ? '支付宝' : '微信支付';
      const defaultNote = userEditedPayNote ? customPayNote : makeDefaultNote(payChannel);
      const amountStr = Number(order.totalPrice || 0).toFixed(2);
      const aliDirectUrl = (state.health.alipayUrl && !/\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(state.health.alipayUrl))
        ? state.health.alipayUrl
        : ALIPAY_DIRECT_URL;
      const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent || '');
      const aliPid = '2088032583195246';
      const aliBizData = JSON.stringify({
        s: 'money',
        u: aliPid,
        a: amountStr,
        m: order.orderNo,
      });
      const aliDynamicScheme = `alipays://platformapi/startapp?appId=20000123&actionType=scan&biz_data=${encodeURIComponent(aliBizData)}`;
      const aliDynamicQrImg = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(aliDynamicScheme)}`;
      const isDefaultStaticAlipayUrl = !state.health.alipayUrl || state.health.alipayUrl === ALIPAY_DIRECT_URL;
      const aliSchemeUrl = !isDefaultStaticAlipayUrl
        ? (aliDirectUrl.startsWith('alipays://')
          ? aliDirectUrl
          : `alipays://platformapi/startapp?saId=10000007&qrcode=${encodeURIComponent(aliDirectUrl)}`)
        : aliDynamicScheme;
      const aliDisplayQrImg = !isDefaultStaticAlipayUrl ? ALIPAY_QR_IMG_LOCAL : aliDynamicQrImg;
      const aliHref = isMobileDevice && !isWeChatBrowser ? aliSchemeUrl : (!isDefaultStaticAlipayUrl ? aliDirectUrl : aliDynamicScheme);

      const localFixedWxQr = FIXED_WECHAT_QR_LOCAL[amountStr] || '';
      const remoteFixedWxRel = (state.health.fixedWechatQrMap && state.health.fixedWechatQrMap[amountStr]) || '';
      const remoteFixedWxQr = remoteFixedWxRel
        ? (remoteFixedWxRel.startsWith('http') ? remoteFixedWxRel : `${LIVE_API_ORIGIN}${remoteFixedWxRel}`)
        : '';
      const wxDisplayQrImg = localFixedWxQr || remoteFixedWxQr || WECHAT_QR_IMG_LOCAL;
      const isFixedWxQr = Boolean(localFixedWxQr || remoteFixedWxQr);

      const wxPanelHtml = `
        <div class="pay1688-panel is-wx">
          <div class="pay1688-panel-head">
            <span style="display:inline-flex;align-items:center;gap:6px;">${buildPayBrandSvg('wechat')} 微信扫一扫付款</span>
            <span class="pay1688-live-pill"><span class="pay1688-live-dot"></span>${isFixedWxQr ? '定额免输 · 到账发卡' : '到账同步发卡'}</span>
          </div>
          <div class="pay1688-panel-body">
            <div class="pay1688-qr-frame">
              <img src="${escapeHtml(wxDisplayQrImg)}" onerror="this.onerror=null;this.src='${WECHAT_QR_IMG_LOCAL}';" alt="微信收款码" class="qr-zoom-img" data-qr-preview-src="${escapeHtml(wxDisplayQrImg)}" data-qr-preview-cap="${escapeHtml(isFixedWxQr ? `微信扫码付 ¥${amountStr}（已定额免手输）` : `微信扫码付 ¥${amountStr}`)}" />
              <div class="pay1688-qr-cap">${isFixedWxQr ? `已固定金额 ¥${amountStr}（免手输）· 一起吃青蛙（**舟）` : '长按保存图片 → 微信「扫一扫」选相册付款'}</div>
              <button type="button" class="qr-zoom-hint" data-qr-preview-src="${escapeHtml(wxDisplayQrImg)}" data-qr-preview-cap="${escapeHtml(isFixedWxQr ? `微信扫码付 ¥${amountStr}（已定额免手输）` : `微信扫码付 ¥${amountStr}`)}">🔍 点图放大 / 长按保存到相册</button>
            </div>
            <div class="pay1688-steps">
              <div><strong>①</strong> ${isFixedWxQr ? '长按上方二维码选<strong>「保存到相册」</strong>（或截屏）→ 打开微信「扫一扫」选相册，已固定金额 <strong>¥' + amountStr + '</strong>（免手输）' : '长按上方二维码选<strong>「保存到相册」</strong>（或截屏）→ 打开微信「扫一扫」选相册付款（金额 <strong>¥' + amountStr + '</strong>）'}</div>
              <div><strong>②</strong> 付款备注请填订单号 <strong>${escapeHtml(order.orderNo)}</strong></div>
              <div><strong>③</strong> 确认收到款项后，本页自动同步发放卡密</div>
            </div>
          </div>
        </div>
      `;

      const aliPanelHtml = `
        <div class="pay1688-panel is-ali">
          <div class="pay1688-panel-head">
            <span style="display:inline-flex;align-items:center;gap:6px;">${buildPayBrandSvg('alipay')} 支付宝快捷支付</span>
            <span class="pay1688-live-pill"><span class="pay1688-live-dot"></span>支持直接跳转</span>
          </div>
          <div class="pay1688-panel-body">
            <a href="${escapeHtml(aliHref)}" ${!isMobileDevice ? 'target="_blank" rel="noopener noreferrer"' : ''} class="pay1688-jump-btn is-ali" id="alipayDirectJumpBtn" style="text-decoration:none;">
              ${buildPayBrandSvg('alipay')} ${isMobileDevice ? `打开支付宝 App 直接付款 ¥${amountStr} ↗` : `电脑端请用手机支付宝扫下方收款码 ¥${amountStr}`}
            </a>
            <div class="pay1688-qr-frame" id="alipayQrFrameBox">
              <img src="${escapeHtml(aliDisplayQrImg)}" onerror="this.onerror=null;this.src='${ALIPAY_QR_IMG_LOCAL}';" alt="支付宝收款码" class="qr-zoom-img" data-qr-preview-src="${escapeHtml(aliDisplayQrImg)}" data-qr-preview-cap="${escapeHtml(`支付宝扫一扫付 ¥${amountStr}`)}" />
              <div class="pay1688-qr-cap">${isWeChatBrowser ? '微信内长按保存图片 → 打开支付宝扫一扫' : `已自动带入 ¥${amountStr} 与单号备注 · 支付宝扫一扫`}</div>
              <button type="button" class="qr-zoom-hint" data-qr-preview-src="${escapeHtml(aliDisplayQrImg)}" data-qr-preview-cap="${escapeHtml(`支付宝扫一扫付 ¥${amountStr}`)}">🔍 点图放大 / 长按保存</button>
            </div>
            <div class="pay1688-steps">
              <div><strong>①</strong> ${isWeChatBrowser ? '微信限制直跳支付宝：点右上角「···」→「在浏览器打开」即可一键拉起支付宝，或保存上方码去支付宝扫一扫' : isMobileDevice ? '点击上方蓝色按钮直接唤醒支付宝 App 付款，未弹出时可扫上方收款码' : '请直接打开手机支付宝「扫一扫」上方收款码完成付款'}</div>
              <div><strong>②</strong> 付款金额 <strong>¥${amountStr}</strong>，备注单号 <strong>${escapeHtml(order.orderNo)}</strong></div>
              <div><strong>③</strong> 确认收款后本页自动同步发放卡密</div>
            </div>
          </div>
        </div>
      `;

      bodyEl.innerHTML = `
        <div class="pay1688-amount-hero">
          <div class="pay1688-amt-label">实付金额（元）</div>
          <div class="pay1688-amt-num"><span class="yen">¥</span>${amountStr}</div>
          <div class="pay1688-order-sub">${escapeHtml(order.productTitle)}${order.variantName ? ` · ${escapeHtml(order.variantName)}` : ''} × ${order.qty}</div>
          <div class="pay1688-meta-row">
            <span>单号 <strong>${escapeHtml(order.orderNo)}</strong> <button type="button" class="btn-sm btn-sm-outline" style="min-height:22px;padding:1px 7px;font-size:10.5px;margin-left:4px;" id="copyOrderNoBtn">复制</button></span>
            <span class="pay1688-countdown">⏱ <span id="payCountdownVal">${formatCountdown(remainSec)}</span></span>
          </div>
        </div>

        <div class="pay1688-methods">
          <button type="button" class="pay1688-tab is-wx ${payChannel === 'wechat' ? 'active' : ''}" data-pay-channel="wechat">
            <span class="pay1688-tab-left">
              <span class="pay1688-brand-ico wx">${buildPayBrandSvg('wechat')}</span>
              <span style="min-width:0;">
                <div class="pay1688-tab-name">微信支付</div>
                <div class="pay1688-tab-sub">扫码 / 长按识别</div>
              </span>
            </span>
            <span class="pay1688-radio"></span>
          </button>
          <button type="button" class="pay1688-tab is-ali ${payChannel === 'alipay' ? 'active' : ''}" data-pay-channel="alipay">
            <span class="pay1688-tab-left">
              <span class="pay1688-brand-ico ali">${buildPayBrandSvg('alipay')}</span>
              <span style="min-width:0;">
                <div class="pay1688-tab-name">支付宝</div>
                <div class="pay1688-tab-sub">一键跳转 / 扫码</div>
              </span>
            </span>
            <span class="pay1688-radio"></span>
          </button>
        </div>

        ${payChannel === 'alipay' ? aliPanelHtml : wxPanelHtml}

        <div class="pay1688-safety-bar">
          <span class="pay1688-safety-dot" aria-hidden="true"></span>
          <span>收款核验保护：必须确认真实收到款项后才会发放卡密，未到账绝不放行。</span>
        </div>

        <form id="confirmPayForm">
          <div class="form-field" style="margin-bottom:10px;">
            <label>付款说明 / 转账尾号（核对收款用）</label>
            <input type="text" class="form-input" name="payNote" value="${escapeHtml(defaultNote)}" required />
          </div>
          <button type="submit" class="btn-gold">我已完成付款 · 同步核款发卡 →</button>
        </form>
      `;

      bodyEl.querySelectorAll('[data-pay-channel]').forEach((btn) => {
        btn.addEventListener('click', () => {
          payChannel = btn.dataset.payChannel;
          renderPayBody();
        });
      });

      bodyEl.querySelectorAll('[data-qr-preview-src]').forEach((el) => {
        el.addEventListener('click', () => {
          openQrPreview(el.dataset.qrPreviewSrc, el.dataset.qrPreviewCap);
        });
      });

      const copyNoBtn = document.getElementById('copyOrderNoBtn');
      if (copyNoBtn) {
        copyNoBtn.addEventListener('click', () => copyText(order.orderNo, '订单号已复制'));
      }

      const showWeChatAlipayGuide = () => {
        const old = document.getElementById('wxAliGuideOverlay');
        if (old) old.remove();
        const mask = document.createElement('div');
        mask.id = 'wxAliGuideOverlay';
        mask.className = 'wx-ali-guide-mask';
        mask.innerHTML = `
          <div class="wx-ali-guide-arrow">点右上角「···」→「在浏览器打开」即可直跳支付宝 ↗</div>
          <div class="wx-ali-guide-card">
            <h4>微信内限制直跳支付宝</h4>
            <p>
              <strong>方式一（推荐一键直跳）：</strong>点右上角 <strong>「···」</strong> → 选择 <strong>「在默认浏览器打开」</strong>，再点蓝色按钮即可直接拉起支付宝 App。<br/>
              <strong>方式二（微信内直接付）：</strong>关闭此提示，长按下方支付宝收款码保存图片，打开支付宝「扫一扫」选相册付款，或切换上面的「微信支付」直接长按识别。
            </p>
            <div class="wx-ali-guide-actions">
              <button type="button" class="btn-gold" id="wxAliCopyLinkBtn">复制支付宝付款链接（粘贴到浏览器打开）</button>
              <button type="button" class="btn-secondary" id="wxAliCloseGuideBtn">返回查看收款码</button>
            </div>
          </div>
        `;
        document.body.appendChild(mask);
        mask.addEventListener('click', (ev) => {
          if (ev.target === mask) mask.remove();
        });
        document.getElementById('wxAliCloseGuideBtn')?.addEventListener('click', () => {
          mask.remove();
          document.getElementById('alipayQrFrameBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        document.getElementById('wxAliCopyLinkBtn')?.addEventListener('click', () => {
          copyText(aliDirectUrl, '已复制支付宝付款链接，在手机浏览器粘贴打开即可拉起支付宝');
        });
      };

      const aliJumpBtn = document.getElementById('alipayDirectJumpBtn');
      if (aliJumpBtn) {
        aliJumpBtn.addEventListener('click', (e) => {
          if (isWeChatBrowser) {
            e.preventDefault();
            showWeChatAlipayGuide();
            return;
          }
          if (!isMobileDevice) {
            e.preventDefault();
            document.getElementById('alipayQrFrameBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            showToast('电脑端请直接用手机支付宝扫下方二维码付款');
            return;
          }
          // Mobile browser: let <a href="alipays://..."> trigger natively; fallback to https universal link if still visible
          const startedAt = Date.now();
          setTimeout(() => {
            if (!document.hidden && Date.now() - startedAt < 2400) {
              window.location.href = aliDirectUrl;
            }
          }, 1600);
        });
      }

      const form = document.getElementById('confirmPayForm');
      const noteInput = form.querySelector('input[name="payNote"]');
      if (noteInput) {
        noteInput.addEventListener('input', () => {
          const val = noteInput.value;
          const isAutoDefault = val === makeDefaultNote('wechat') || val === makeDefaultNote('alipay');
          userEditedPayNote = !isAutoDefault;
          customPayNote = val;
        });
      }
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        setInlineError(form, '');
        const payNote = String(new FormData(form).get('payNote') || '').trim();
        if (!order.isOfflineFallback && !String(order.id).startsWith('preview-')) {
          let data = null;
          try {
            data = await apiFetch(`/api/orders/${encodeURIComponent(order.id)}/confirm-pay`, {
              method: 'POST',
              body: { payNote, payChannel }
            });
          } catch (err) {
            if (err && err.isHttpError) {
              setInlineError(form, err.message);
              return;
            }
            data = null;
          }
          if (data) {
            const updated = normalizeOrder(data.order || data);
            Promise.all([loadOrders().catch(() => {}), loadProducts().catch(() => {})]);
            renderPayResultSheet(updated);
            return;
          }
        }
        stopPaySheetTimers();
        const titleEl2 = document.getElementById('genericSheetTitle');
        const bodyEl2 = document.getElementById('genericSheetBody');
        titleEl2.textContent = '等待确认收款';
        bodyEl2.innerHTML = `
          <div class="detail-block" style="background:#FFFBEB;border-color:#FDE68A;color:#18202C;">
            <h5>🕒 正在核对收款（未到账绝不发卡）</h5>
            <div>支付方式：<strong>${escapeHtml(channelName)}</strong> · 金额 <strong>¥${amountStr}</strong></div>
            <div>订单号：<strong>${escapeHtml(order.orderNo)}</strong></div>
            <div>商品：${escapeHtml(order.productTitle)}（${escapeHtml(order.variantName)} × ${order.qty}）</div>
          </div>
          <div class="pay1688-sync-box">
            <span style="display:inline-flex;align-items:center;gap:6px;"><span class="pay1688-live-dot" style="background:#2563EB;"></span>请复制下方订单信息发给客服加速核款发卡</span>
          </div>
          <button type="button" class="btn-gold" style="width:100%" id="copySelectedOrderSpecBtn">复制已选档位与单号发给客服</button>
        `;
        const cpBtn = document.getElementById('copySelectedOrderSpecBtn');
        if (cpBtn) {
          cpBtn.addEventListener('click', () => {
            const extraStr = order.contact ? `，联系：${order.contact}` : '';
            const targetStr = order.targetAccount ? `，目标/备注：${order.targetAccount}` : '';
            copyText(`单号 ${order.orderNo}：${order.productTitle} / ${order.variantName} × ${order.qty}（¥${amountStr}，${channelName}${extraStr}${targetStr}）`, '已复制订单信息，可直接发给客服');
          });
        }
      });
    };

    renderPayBody();
    openSheet('genericSheet');

    payCountdownTimer = setInterval(() => {
      if (remainSec > 0) remainSec -= 1;
      const el = document.getElementById('payCountdownVal');
      if (el) el.textContent = formatCountdown(remainSec);
    }, 1000);
  }

  function renderPayResultSheet(order) {
    stopPaySheetTimers();
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    const hasCred = Boolean(order.deliveryPayload);
    const isAwaiting = order.statusRaw === 'awaiting_verify';

    titleEl.textContent = hasCred
      ? '已收款 · 卡密已发放'
      : isAwaiting
      ? '等待确认收款'
      : '已核款 · 等待人工履约';

    bodyEl.innerHTML = `
      <div class="detail-block" style="background:${hasCred ? '#ECFDF5' : isAwaiting ? '#FFFBEB' : '#EFF6FF'};border-color:${hasCred ? '#A7F3D0' : isAwaiting ? '#FDE68A' : '#BFDBFE'};color:#18202C;">
        <h5>${hasCred ? '✅ 收款已确认 · 卡密已自动发放' : isAwaiting ? '🕒 正在核对收款（未到账绝不发卡）' : '⏳ 已核款，等待人工履约'}</h5>
        <div>当前状态：<strong>${escapeHtml(order.statusLabel)}</strong></div>
        <div>订单号：<strong>${escapeHtml(order.orderNo)}</strong> · 金额 <strong>¥${order.totalPrice.toFixed(2)}</strong></div>
      </div>
      ${!hasCred && (isAwaiting || order.statusRaw === 'paid_processing') ? `
        <div class="pay1688-sync-box">
          <span style="display:inline-flex;align-items:center;gap:6px;"><span class="pay1688-live-dot" style="background:#2563EB;"></span>无需联系客服 · 每 3 秒自动同步，确认收款后本页直接亮出卡密</span>
          <button type="button" class="btn-sm btn-sm-outline" id="manualRefreshPayStateBtn">立即刷新</button>
        </div>
      ` : ''}
      ${hasCred ? `
        <div class="cred-box">
          <div class="cred-head">
            <span>交付凭证 / 卡密</span>
            <button type="button" class="btn-sm btn-sm-primary" id="copyPayCredBtn">一键复制凭证</button>
          </div>
          <div class="cred-line">${escapeHtml(order.deliveryPayload)}</div>
        </div>
      ` : ''}
      <button type="button" class="btn-primary" style="width:100%" id="goOrdersTabAfterPayBtn">前往「订单」页查看进度</button>
    `;
    openSheet('genericSheet');

    const copyBtn = document.getElementById('copyPayCredBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => copyText(order.deliveryPayload, '凭证已复制'));
    }
    const goBtn = document.getElementById('goOrdersTabAfterPayBtn');
    if (goBtn) {
      goBtn.addEventListener('click', () => {
        closeAllSheets();
        switchTab('orders');
      });
    }

    const pollOnce = async () => {
      try {
        const data = await apiFetch(`/api/orders/${encodeURIComponent(order.id)}`, { method: 'GET' });
        const latest = normalizeOrder(data.order || data);
        if (latest.deliveryPayload || latest.statusRaw !== order.statusRaw) {
          await loadOrders();
          renderPayResultSheet(latest);
        }
      } catch (_e) {
        // ignore transient poll failure
      }
    };

    const manualBtn = document.getElementById('manualRefreshPayStateBtn');
    if (manualBtn) {
      manualBtn.addEventListener('click', () => {
        showToast('正在同步最新收款状态...');
        pollOnce();
      });
    }

    if (!hasCred && (isAwaiting || order.statusRaw === 'paid_processing')) {
      payOrderPollTimer = setInterval(pollOnce, 3000);
    }
  }

  /* ==================== TAB 2: 资源广场 ==================== */
  async function loadResources() {
    const params = new URLSearchParams();
    if (state.resourceCategory !== 'all') params.set('category', state.resourceCategory);
    if (state.filters.q.trim() && state.activeTab === 'resources') {
      params.set('q', state.filters.q.trim());
    }
    try {
      const data = await apiFetch(`/api/resources?${params.toString()}`, { method: 'GET' });
      const items = Array.isArray(data.items) ? data.items : [];
      state.resources = items.map(normalizeResource);
      renderResourceCategories();
      if (state.resourceMode === 'public') renderResourcesGrid();
    } catch (err) {
      if (state.resourceMode === 'public') {
        document.getElementById('resourceGrid').innerHTML = `
          <div class="empty-state">加载资源失败：${escapeHtml(err.message)}</div>
        `;
      }
    }
  }

  async function loadMyResources() {
    if (!state.user) {
      state.mySubmissions = [];
      state.myClaims = [];
      if (state.resourceMode === 'mine') renderResourcesGrid();
      return;
    }
    try {
      const data = await apiFetch('/api/resources/mine', { method: 'GET' });
      state.mySubmissions = (Array.isArray(data.submissions) ? data.submissions : []).map(normalizeResource);
      state.myClaims = (Array.isArray(data.claims) ? data.claims : []).map(normalizeResource);
      if (state.resourceMode === 'mine') renderResourcesGrid();
      renderProfileTab();
    } catch (_e) {
      // ignore
    }
  }

  function renderResourceCategories() {
    const box = document.getElementById('resourceCatPills');
    if (!box) return;
    const cats = new Set(['all']);
    state.resources.forEach((r) => {
      if (r.category) cats.add(r.category);
    });
    box.innerHTML = Array.from(cats).map((c) => `
      <button type="button" class="filter-pill ${state.resourceCategory === c ? 'active' : ''}" data-rcat="${escapeHtml(c)}">
        ${c === 'all' ? '全部分类' : escapeHtml(c)}
      </button>
    `).join('');

    box.querySelectorAll('[data-rcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.resourceCategory = btn.dataset.rcat;
        loadResources();
      });
    });
  }

  function renderResourcesGrid() {
    const grid = document.getElementById('resourceGrid');
    if (!grid) return;

    if (state.resourceMode === 'mine') {
      if (!state.user) {
        grid.innerHTML = `
          <div class="empty-state">
            <div class="es-icon">🔐</div>
            <div>登录后可查看你的投稿审核进度与已领取资源</div>
            <button type="button" class="btn-sm btn-sm-primary" style="margin-top:10px" id="resMineLoginBtn">立即登录 / 注册</button>
          </div>
        `;
        document.getElementById('resMineLoginBtn').addEventListener('click', () => openAuthModal('login'));
        return;
      }

      const subCards = state.mySubmissions.map((r) => {
        const stMap = {
          pending: { label: '待审核', cls: 'pending' },
          approved: { label: '已通过', cls: 'delivered' },
          rejected: { label: '已驳回', cls: 'aftersale' }
        };
        const st = stMap[r.status] || { label: r.status, cls: 'pending' };
        return `
          <div class="resource-card">
            <div class="rc-head">
              <span class="rc-cat">投稿 · ${escapeHtml(r.category)}</span>
              <span class="oc-status ${st.cls}">${escapeHtml(st.label)}</span>
            </div>
            <div class="rc-title">${escapeHtml(r.title)}</div>
            <div class="rc-summary">${escapeHtml(r.summary)}</div>
            ${r.status === 'rejected' && r.rejectReason ? `
              <div class="detail-block" style="margin:0;background:#FEF2F2;border-color:#FECACA;color:#B91C1C;">
                <strong>驳回原因：</strong>${escapeHtml(r.rejectReason)}
              </div>
            ` : ''}
            <div class="rc-foot">
              <span>提交：${formatTime(r.createdAt)}</span>
              <span>状态：${escapeHtml(st.label)}</span>
            </div>
          </div>
        `;
      }).join('');

      const claimCards = state.myClaims.map((r) => `
        <div class="resource-card">
          <div class="rc-head">
            <span class="rc-cat">已领取 · ${escapeHtml(r.category)}</span>
            <span class="rc-claimed-tag">已解锁正文</span>
          </div>
          <div class="rc-title">${escapeHtml(r.title)}</div>
          <div class="rc-summary">${escapeHtml(r.summary)}</div>
          <div class="rc-foot">
            <span>已领取 ${r.claimCount} 次</span>
            <button type="button" class="btn-sm btn-sm-primary" data-open-claimed="${escapeHtml(r.id)}">查看正文与提取码</button>
          </div>
        </div>
      `).join('');

      if (!subCards && !claimCards) {
        grid.innerHTML = '<div class="empty-state"><div class="es-icon">📭</div><div>你还没有投稿或领取记录</div></div>';
        return;
      }

      grid.innerHTML = subCards + claimCards;
      grid.querySelectorAll('[data-open-claimed]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = state.myClaims.find((x) => String(x.id) === String(btn.dataset.openClaimed));
          if (item) openResourceDetailModal(item);
        });
      });
      return;
    }

    let list = [...state.resources];
    if (state.filters.q.trim() && state.activeTab === 'resources') {
      const kw = state.filters.q.trim().toLowerCase();
      list = list.filter((r) => `${r.title} ${r.summary} ${r.category}`.toLowerCase().includes(kw));
    }

    if (list.length === 0) {
      grid.innerHTML = '<div class="empty-state"><div class="es-icon">📚</div><div>暂无匹配的公开资源</div></div>';
      return;
    }

    grid.innerHTML = list.map((r) => `
      <div class="resource-card">
        <div class="rc-head">
          <span class="rc-cat">${escapeHtml(r.category)}</span>
          ${(r.imageUrl || r.visualType) ? '<span class="rc-claimed-tag">图文排查</span>' : `<span class="text-muted" style="font-size:11.5px;">${escapeHtml(r.authorName)}</span>`}
        </div>
        <div class="rc-title">${escapeHtml(r.title)}</div>
        <div class="rc-summary">${escapeHtml(r.summary)}</div>
        <div class="rc-foot">
          <span>已查看 ${r.claimCount} 次</span>
          <button type="button" class="btn-sm btn-sm-primary" data-res-id="${escapeHtml(r.id)}">
            查看完整指南
          </button>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('[data-res-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const resItem = state.resources.find((x) => String(x.id) === String(btn.dataset.resId));
        if (resItem) openResourceDetailModal(resItem);
      });
    });
  }

  function buildGuideVisualHtml(item, assetPrefix) {
    const t = String(item.title || '');
    if (item.visualType === 'chatgpt-login-3steps' || t.includes('成品号登录 + 2FA')) {
      return `
        <div class="res-login-flow">
          <div class="rlf-step">
            <div class="rlf-head">
              <span class="rlf-badge">第 1 步</span>
              <span class="rlf-title">用底部「电子邮件地址」入口登录</span>
            </div>
            <div class="rlf-mock">
              <div class="rlf-mock-title">登录或注册</div>
              <div class="rlf-mock-pill">使用 Google / Apple / 电话号码继续（勿点）</div>
              <div class="rlf-mock-pill is-focus">电子邮件地址：输入发放的邮箱地址</div>
              <div class="rlf-mock-pill is-dark">继续</div>
            </div>
          </div>

          <div class="rlf-step">
            <div class="rlf-head">
              <span class="rlf-badge">第 2 步</span>
              <span class="rlf-title">遇「检查收件箱」直接点底部「使用密码继续」</span>
            </div>
            <div class="rlf-mock">
              <div class="rlf-mock-title">检查你的收件箱</div>
              <div class="rlf-mock-sub">无需等待邮箱验证码，直接点下方按钮</div>
              <div class="rlf-mock-pill is-focus">使用密码继续（点击这里输入发放密码）</div>
            </div>
          </div>

          <div class="rlf-step">
            <div class="rlf-head">
              <span class="rlf-badge">第 3 步</span>
              <span class="rlf-title">打开 2FA 取 6 位动态码填入完成登录</span>
            </div>
            <div class="rlf-mock">
              <div class="rlf-mock-title">查看你的身份验证器应用</div>
              <div class="rlf-mock-codebar">
                <div class="rlf-url">2fa.live/tok/填入你的2FA密钥</div>
                <div>返回每 30 秒刷新的 6 位数字：<span class="rlf-token">{"token":"123456"}</span></div>
              </div>
              <div class="rlf-mock-pill is-focus">把 6 位数字验证码填入输入框 → 点继续</div>
            </div>
          </div>

          <div class="rlf-warn">
            遇「设备数量已达上限」：按 <strong>Ctrl + Shift + N</strong> 开无痕模式登录（或清理缓存/换浏览器），严禁点击「取消订阅并提交退款申请」（点了不售后）。
          </div>
        </div>
      `;
    }
    const guideImgUrl = item.imageUrl || (t.includes('设备数量已达上限') ? `${assetPrefix}assets/guides/device-limit.png` : t.includes('2FA') ? `${assetPrefix}assets/guides/2fa-code-error.png` : '');
    if (!guideImgUrl) return '';
    return `
      <div class="res-guide-img-wrap">
        <img src="${escapeHtml(guideImgUrl)}" alt="${escapeHtml(item.title)}" class="res-guide-img" loading="lazy" />
      </div>
    `;
  }

  function openResourceDetailModal(resItem) {
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    titleEl.textContent = resItem.title;

    const renderBody = (item) => {
      const canReadFull = item.claimedByMe || item.content !== null;
      const guideImgHtml = buildGuideVisualHtml(item, './');
      bodyEl.innerHTML = `
        <div class="detail-block">
          <div style="margin-bottom:6px;">
            <span class="rc-cat">${escapeHtml(item.category)}</span>
            <span class="text-muted" style="font-size:11.5px;margin-left:6px;">来源：${escapeHtml(item.authorName)} · 已查看 ${item.claimCount} 次</span>
          </div>
          <div>${escapeHtml(item.summary)}</div>
        </div>
        ${guideImgHtml}
        ${canReadFull ? `
          <div class="detail-block" style="background:#FFFFFF;">
            <h5>完整指南</h5>
            <div style="white-space:pre-wrap;word-break:break-word;line-height:1.65;">${escapeHtml(item.content || '详见下方指引')}</div>
          </div>
          ${item.extractInfo ? `
            <div class="cred-box">
              <div class="cred-head">
                <span>速查口诀 / 专属指引</span>
                <button type="button" class="btn-sm btn-sm-primary" id="copyResourceExtractBtn">一键复制</button>
              </div>
              <div class="cred-line">${escapeHtml(item.extractInfo)}</div>
            </div>
          ` : ''}
        ` : `
          <div class="detail-block">
            <h5>完整内容</h5>
            <div>${escapeHtml(item.summary)}</div>
          </div>
        `}
      `;

      const copyBtn = document.getElementById('copyResourceExtractBtn');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => copyText(item.extractInfo || item.content, '已复制提取信息'));
      }

      const claimBtn = document.getElementById('claimResourceBtn');
      if (claimBtn) {
        claimBtn.addEventListener('click', async () => {
          showToast('演示预览模式：仅展示公开简介，已禁用真实领取');
          return;
          if (!state.user) {
            showToast('请先登录后领取资源');
            openAuthModal('login', () => openResourceDetailModal(item));
            return;
          }
          try {
            const data = await apiFetch(`/api/resources/${encodeURIComponent(item.id)}/claim`, { method: 'POST' });
            const claimed = normalizeResource(data.resource || item);
            claimed.claimedByMe = true;
            claimed.extractInfo = data.extract_info ?? claimed.extractInfo;
            showToast('领取成功，已解锁正文');
            await Promise.all([loadResources(), loadMyResources()]);
            renderBody(claimed);
          } catch (err) {
            showToast(err.message);
          }
        });
      }
    };

    renderBody(resItem);
    openSheet('genericSheet');
  }

  function openSubmitResourceModal() {
    if (!state.user) {
      showToast('请先登录后再投稿');
      openAuthModal('login', openSubmitResourceModal);
      return;
    }
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    titleEl.textContent = '我要投稿 / 提交资源需求';
    bodyEl.innerHTML = `
      <form id="submitResourceForm">
        <div class="form-field">
          <label>标题</label>
          <input type="text" class="form-input" name="title" placeholder="例如：Codex CLI 配置避坑指南 或 某工具需求" required />
        </div>
        <div class="form-field">
          <label>分类</label>
          <select class="form-select" name="category">
            <option value="配置教程">配置教程</option>
            <option value="避坑指南">避坑指南</option>
            <option value="账号工具">账号工具</option>
            <option value="需求征集">需求征集</option>
            <option value="其他">其他</option>
          </select>
        </div>
        <div class="form-field">
          <label>一句话摘要（公开展示）</label>
          <input type="text" class="form-input" name="summary" placeholder="简要说明内容价值或需求场景" required />
        </div>
        <div class="form-field">
          <label>详细正文（领取后展示）</label>
          <textarea class="form-textarea" name="content" placeholder="填写详细教程步骤、配置说明或资源需求" required></textarea>
        </div>
        <div class="form-field">
          <label>提取码 / 附加联系方式（领取后可见，选填）</label>
          <input type="text" class="form-input" name="extractInfo" placeholder="例如：提取步骤说明或联系备注" />
        </div>
        <button type="submit" class="btn-gold">提交审核（审核通过后公开展示）</button>
      </form>
    `;
    openSheet('genericSheet');

    const form = document.getElementById('submitResourceForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setInlineError(form, '');
      const fd = new FormData(form);
      try {
        await apiFetch('/api/resources/submit', {
          method: 'POST',
          body: {
            title: String(fd.get('title') || '').trim(),
            category: String(fd.get('category') || '').trim(),
            summary: String(fd.get('summary') || '').trim(),
            content: String(fd.get('content') || '').trim(),
            extractInfo: String(fd.get('extractInfo') || '').trim()
          }
        });
        closeAllSheets();
        showToast('投稿已提交，可在「我的投稿」查看审核结果');
        state.resourceMode = 'mine';
        document.querySelectorAll('.rm-tab').forEach((t) => t.classList.toggle('active', t.dataset.rmode === 'mine'));
        await loadMyResources();
        renderResourcesGrid();
      } catch (err) {
        setInlineError(form, err.message);
      }
    });
  }

  /* ==================== TAB 3: 订单页（支持游客免登查单） ==================== */
  async function loadOrders() {
    try {
      const data = await apiFetch('/api/orders', { method: 'GET' });
      const items = Array.isArray(data.items) ? data.items : [];
      state.orders = items.map(normalizeOrder);
      updateOrdersBadge();
      renderOrdersTab();
    } catch (err) {
      if (err.status === 401) {
        state.orders = [];
        updateOrdersBadge();
        renderOrdersTab();
        return;
      }
      document.getElementById('ordersContainer').innerHTML = `<div class="empty-state">加载订单失败：${escapeHtml(err.message)}</div>`;
    }
  }

  function openOrderLookupModal() {
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    titleEl.textContent = '联系方式查单';
    bodyEl.innerHTML = `
      <form id="orderLookupForm">
        <div class="detail-block">
          换设备或清理缓存后，输入下单时预留的<strong>联系微信/邮箱</strong>即可找回并同步到本机订单页。
        </div>
        <div class="form-field">
          <label>下单预留联系方式（必填）</label>
          <input type="text" class="form-input" name="contact" value="${escapeHtml(getSavedBuyerContact())}" placeholder="微信号或邮箱" required />
        </div>
        <button type="submit" class="btn-gold">立即查单并同步到本机</button>
      </form>
    `;
    openSheet('genericSheet');

    const form = document.getElementById('orderLookupForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setInlineError(form, '');
      const fd = new FormData(form);
      const contact = String(fd.get('contact') || '').trim();
      if (!contact) {
        setInlineError(form, '请输入下单预留的联系微信或邮箱');
        return;
      }
      saveBuyerContact(contact);
      try {
        await apiFetch('/api/orders/lookup', {
          method: 'POST',
          body: { contact }
        });
        closeAllSheets();
        showToast('查单成功，已同步到本机订单页');
        await loadOrders();
      } catch (err) {
        setInlineError(form, err.message);
      }
    });
  }

  function updateOrdersBadge() {
    const badge = document.getElementById('ordersTabBadge');
    if (!badge) return;
    const pendingCount = state.orders.filter((o) => o.statusBucket === 'pending' || o.statusBucket === 'processing').length;
    badge.textContent = String(pendingCount);
    badge.classList.toggle('hidden', pendingCount === 0);
  }

  function renderOrdersTab() {
    const container = document.getElementById('ordersContainer');
    if (!container) return;

    const guestHintHtml = !state.user ? `
      <div class="guest-sync-bar" style="grid-column:1 / -1;margin:0;">
        <span>游客免登订单已保存在本机 · 凭联系方式随时找回</span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn-sm btn-sm-outline" style="min-height:28px;padding:2px 9px;font-size:11.5px;" id="guestLookupInlineBtn">查单</button>
        </div>
      </div>
    ` : '';

    let list = [...state.orders];
    if (state.orderStatusTab !== 'all') {
      list = list.filter((o) => o.statusBucket === state.orderStatusTab);
    }

    if (list.length === 0) {
      container.innerHTML = `
        ${guestHintHtml}
        <div class="empty-state">
          <div class="es-icon">📦</div>
          <div>${!state.user ? '本机暂无游客订单，可直接免登下单或凭联系方式找回' : '该状态下暂无订单'}</div>
          <div style="display:flex;justify-content:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <button type="button" class="btn-sm btn-sm-primary" id="goMarketFromOrdersBtn">去市场选购</button>
            <button type="button" class="btn-sm btn-sm-outline" id="emptyLookupOrderBtn">凭联系方式查单</button>
          </div>
        </div>
      `;
      document.getElementById('goMarketFromOrdersBtn')?.addEventListener('click', () => switchTab('market'));
      document.getElementById('emptyLookupOrderBtn')?.addEventListener('click', openOrderLookupModal);
      document.getElementById('guestLookupInlineBtn')?.addEventListener('click', openOrderLookupModal);
      document.getElementById('guestLoginInlineBtn')?.addEventListener('click', () => openAuthModal('login'));
      return;
    }

    container.innerHTML = guestHintHtml + list.map((o) => {
      const revealed = state.revealedOrderIds.has(String(o.id));
      const maskedText = o.deliveryPayload ? '••••••••••••••••••••••••••••（点击显示明文）' : '';
      const canPay = o.statusRaw === 'pending_pay';
      const canCancel = o.statusRaw === 'pending_pay';
      const isAwaitingVerify = o.statusRaw === 'awaiting_verify';
      const isDelivered = o.statusRaw === 'delivered';
      const canAftersale = ['paid_processing', 'delivered', 'resolved'].includes(o.statusRaw);
      const evExpanded = state.expandedOrderEvents.has(String(o.id));
      const visibleEvents = evExpanded ? o.events : o.events.slice(-4);

      return `
        <div class="order-card">
          <div class="oc-head">
            <span>${escapeHtml(o.orderNo)} · ${formatTime(o.createdAt)}${o.isDemo ? ' · 演示单' : ''}</span>
            <span class="oc-status ${o.statusCls}">${escapeHtml(o.statusLabel)}</span>
          </div>
          <div class="oc-main">
            <div>
              <div class="oc-title">${escapeHtml(o.productTitle)}${o.variantName ? ` · ${escapeHtml(o.variantName)}` : ''}</div>
              <div class="oc-spec">
                ${o.usdTier ? `${escapeHtml(o.usdTier)} · ` : ''}${o.deliveryType ? `${escapeHtml(o.deliveryType)} · ` : ''}数量 ${o.qty}
                ${o.warrantyDesc ? `<br/>质保：${escapeHtml(o.warrantyDesc)}` : ''}
                ${o.targetAccount ? `<br/>目标账号：${escapeHtml(o.targetAccount)}` : ''}
                ${o.contact ? `<br/>联系方式：${escapeHtml(o.contact)}` : ''}
                ${o.payNote ? `<br/>付款备注：${escapeHtml(o.payNote)}` : ''}
              </div>
            </div>
            <div class="oc-price">¥${o.totalPrice.toFixed(2)}</div>
          </div>
          ${isAwaitingVerify ? `
            <div class="detail-block" style="margin-bottom:9px;background:#FFFBEB;border-color:#FDE68A;color:#92400E;">
              <strong>🕒 等待管理员核款（预计 5~15 分钟）</strong><br/>
              收款核对：${escapeHtml(state.health.payContact)}<br/>
              <span style="font-size:11.5px;">提示：待付款订单可自助取消；已提交付款说明如需撤单或退款请联系站长处理。</span>
            </div>
          ` : ''}
          ${o.deliveryPayload ? `
            <div class="cred-box">
              <div class="cred-head">
                <span>交付凭证 / 卡密</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn-sm btn-sm-outline" data-toggle-cred="${escapeHtml(o.id)}">${revealed ? '隐藏' : '显示明文'}</button>
                  <button type="button" class="btn-sm btn-sm-primary" data-copy-cred="${escapeHtml(o.id)}">一键复制</button>
                </div>
              </div>
              <div class="cred-line">${escapeHtml(revealed ? o.deliveryPayload : maskedText)}</div>
              ${isDelivered ? `
                <div class="cred-guide-steps">
                  <div><strong>领号 3 步指引：</strong></div>
                  <div>① 复制上方账号密码 → ② 打开对应官网登录 → ③ 质保期内勿改密码，异常点下方售后</div>
                </div>
              ` : ''}
            </div>
          ` : ''}
          ${o.aftersaleNote ? `
            <div class="detail-block" style="margin-bottom:9px;background:#FEF2F2;border-color:#FECACA;color:#991B1B;">
              <strong>售后说明：</strong>${escapeHtml(o.aftersaleNote)}
            </div>
          ` : ''}
          ${o.events.length > 0 ? `
            <div class="oc-events">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
                <span style="font-weight:700;color:#18202C;">状态与售后记录 (${o.events.length})</span>
                ${o.events.length > 4 ? `<button type="button" class="btn-sm btn-sm-outline" style="min-height:24px;padding:2px 8px;font-size:11px;" data-toggle-events="${escapeHtml(o.id)}">${evExpanded ? '收起记录' : `展开全部 (${o.events.length})`}</button>` : ''}
              </div>
              ${visibleEvents.map((ev) => `
                <div class="oc-event-item">• ${formatTime(ev.createdAt)} · ${escapeHtml(ev.note || ev.toStatus)}</div>
              `).join('')}
            </div>
          ` : ''}
          <div class="oc-actions">
            ${isAwaitingVerify ? `<button type="button" class="btn-sm btn-sm-outline" data-contact-verify="${escapeHtml(o.orderNo)}">联系客服核款</button>` : ''}
            ${canCancel ? `<button type="button" class="btn-sm btn-sm-outline" data-cancel-order="${escapeHtml(o.id)}">取消订单</button>` : ''}
            ${canPay ? `<button type="button" class="btn-sm btn-sm-gold" data-pay-order="${escapeHtml(o.id)}">${state.health.demoMode ? '演示核款' : '提交付款说明'}</button>` : ''}
            ${canAftersale ? `<button type="button" class="btn-sm btn-sm-danger" data-aftersale-order="${escapeHtml(o.id)}">申请质保售后</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-toggle-events]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = String(btn.dataset.toggleEvents);
        if (state.expandedOrderEvents.has(id)) state.expandedOrderEvents.delete(id);
        else state.expandedOrderEvents.add(id);
        renderOrdersTab();
      });
    });

    document.getElementById('guestLookupInlineBtn')?.addEventListener('click', openOrderLookupModal);
    document.getElementById('guestLoginInlineBtn')?.addEventListener('click', () => openAuthModal('login'));

    container.querySelectorAll('[data-contact-verify]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('genericSheetTitle').textContent = '联系站长核款';
        document.getElementById('genericSheetBody').innerHTML = `
          <div class="detail-block">
            <h5>订单号：${escapeHtml(btn.dataset.contactVerify)}</h5>
            <div>${escapeHtml(state.health.payContact)}</div>
          </div>
          <button type="button" class="btn-gold" id="copyOrderVerifyContactBtn">复制联系与订单号</button>
        `;
        openSheet('genericSheet');
        document.getElementById('copyOrderVerifyContactBtn').addEventListener('click', () => {
          copyText(`${btn.dataset.contactVerify} | ${state.health.payContact}`, '已复制订单号与核款指引');
        });
      });
    });

    container.querySelectorAll('[data-toggle-cred]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = String(btn.dataset.toggleCred);
        if (state.revealedOrderIds.has(id)) state.revealedOrderIds.delete(id);
        else state.revealedOrderIds.add(id);
        renderOrdersTab();
      });
    });

    container.querySelectorAll('[data-copy-cred]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = state.orders.find((x) => String(x.id) === String(btn.dataset.copyCred));
        if (order) copyText(order.deliveryPayload, '凭证已复制');
      });
    });

    container.querySelectorAll('[data-pay-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = state.orders.find((x) => String(x.id) === String(btn.dataset.payOrder));
        if (order) openConfirmPaySheet(order);
      });
    });

    container.querySelectorAll('[data-cancel-order]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const oid = btn.dataset.cancelOrder;
        if (!window.confirm('确认取消该待付款订单？')) return;
        try {
          await apiFetch(`/api/orders/${encodeURIComponent(oid)}/cancel`, {
            method: 'POST',
            body: { reason: '买家主动取消订单' }
          });
          showToast('订单已取消');
          await loadOrders();
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    container.querySelectorAll('[data-aftersale-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = state.orders.find((x) => String(x.id) === String(btn.dataset.aftersaleOrder));
        if (order) openAftersaleModal(order);
      });
    });
  }

  function openAftersaleModal(order) {
    const titleEl = document.getElementById('genericSheetTitle');
    const bodyEl = document.getElementById('genericSheetBody');
    titleEl.textContent = `申请质保售后 · ${order.orderNo}`;
    bodyEl.innerHTML = `
      <form id="aftersaleForm">
        <div class="detail-block">
          <strong>订单商品：</strong>${escapeHtml(order.productTitle)}<br/>
          请简述遇到的问题（如掉订阅、首登异常等），提交后商家会在后台核验质保边界并处理。
        </div>
        <div class="form-field">
          <label>问题描述（必填）</label>
          <textarea class="form-textarea" name="note" placeholder="例如：登录后提示订阅失效，请协助核查质保补发" required></textarea>
        </div>
        <button type="submit" class="btn-gold">提交质保售后申请</button>
      </form>
    `;
    openSheet('genericSheet');

    const form = document.getElementById('aftersaleForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setInlineError(form, '');
      const note = String(new FormData(form).get('note') || '').trim();
      if (!note) return;
      try {
        await apiFetch(`/api/orders/${encodeURIComponent(order.id)}/aftersale`, {
          method: 'POST',
          body: { note }
        });
        closeAllSheets();
        showToast('售后申请已提交');
        await loadOrders();
      } catch (err) {
        setInlineError(form, err.message);
      }
    });
  }

  /* ==================== TAB 4: 我的 ==================== */
  function handleWeChatShare() {
    copyText(window.location.href, '已复制隔离演示链接');
  }

  function renderProfileTab() {
    const container = document.getElementById('profileContainer');
    if (!container) return;

    const wechatCardHtml = `
      <div class="notice-card-wechat">
        <h4>📱 微信分享与访问提醒</h4>
        <p>微信分享请使用部署后的公网 HTTPS 网址链接，不要直接发 .html 文件（本地文件附件在微信内无法连接后端接口与账号登录态）。</p>
        <button type="button" class="btn-sm btn-sm-outline" id="copyShareUrlBtn">复制微信分享网址</button>
      </div>
    `;

    if (!state.user) {
      container.innerHTML = `
        <div class="panel-card">
          <h3 style="margin:0 0 8px;">🛡️ 隔离交互演示模式</h3>
          <p style="font-size:13px;color:var(--text-secondary);line-height:1.65;margin:0 0 10px;">
            本页面专为交互评审与手机端预览构建，<strong>全部使用示例数据</strong>，已彻底隔离本地数据库、历史测试订单、账号凭据与商家后台入口。
          </p>
          <div style="font-size:12.5px;line-height:1.7;color:var(--text-primary);background:var(--bg-page);padding:10px 12px;border-radius:10px;">
            <div><strong>✅ 可体验交互：</strong>市场筛选、价格排序、GPT/Gemini/Claude 品牌卡、3 秒测档助手、规格切换与价格联动、公开指南简介预览。</div>
            <div style="margin-top:4px;"><strong>🚫 已禁用功能：</strong>真实下单、付款转账、账号登录/注册、资源投稿、查单及后台管理入口。</div>
          </div>
        </div>
        ${wechatCardHtml}
      `;
    } else {
      const initials = (state.user.nickname || state.user.username || 'AB').slice(0, 2).toUpperCase();
      const isAdmin = state.user.role === 'admin';
      const subHtml = state.mySubmissions.slice(0, 3).map((s) => `
        <div class="mini-list-item">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
            <strong style="font-size:13px;">${escapeHtml(s.title)}</strong>
            <span class="oc-status ${s.status === 'approved' ? 'delivered' : s.status === 'rejected' ? 'aftersale' : 'pending'}">
              ${s.status === 'approved' ? '已通过' : s.status === 'rejected' ? '已驳回' : '待审核'}
            </span>
          </div>
          ${s.status === 'rejected' && s.rejectReason ? `<div class="text-danger" style="font-size:11.5px;margin-top:3px;">驳回原因：${escapeHtml(s.rejectReason)}</div>` : ''}
        </div>
      `).join('');

      const claimHtml = state.myClaims.slice(0, 3).map((c) => `
        <div class="mini-list-item" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span style="font-size:13px;">${escapeHtml(c.title)}</span>
          <button type="button" class="btn-sm btn-sm-outline" data-profile-claim="${escapeHtml(c.id)}">查看</button>
        </div>
      `).join('');

      container.innerHTML = `
        <div class="profile-hero-card">
          <div class="phc-top">
            <div class="profile-avatar">${escapeHtml(initials)}</div>
            <div class="phc-info">
              <div class="phc-name">
                <span>${escapeHtml(state.user.nickname || state.user.username)}</span>
                <span class="role-chip">${isAdmin ? '管理员' : '注册会员'}</span>
              </div>
              <div class="phc-meta">账号：@${escapeHtml(state.user.username)} ${state.user.contact ? `· 联系：${escapeHtml(state.user.contact)}` : ''}</div>
            </div>
            <button type="button" class="btn-sm btn-sm-outline" style="color:#FFFFFF;background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.24);" id="logoutBtn">退出</button>
          </div>
          <div class="phc-stats">
            <button type="button" class="phc-stat-item" id="profileStatOrders">
              <strong>${state.orders.length}</strong>
              <span>我的订单</span>
            </button>
            <button type="button" class="phc-stat-item" id="profileStatClaims">
              <strong>${state.myClaims.length}</strong>
              <span>已领资源</span>
            </button>
            <button type="button" class="phc-stat-item" id="profileStatSubs">
              <strong>${state.mySubmissions.length}</strong>
              <span>我的投稿</span>
            </button>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-card-title">
            <span>我的投稿与领取记录</span>
            <button type="button" class="btn-sm btn-sm-outline" id="gotoMyResourcesBtn">查看全部</button>
          </div>
          ${subHtml || claimHtml
            ? `${subHtml}${claimHtml}`
            : '<div class="text-muted" style="font-size:12.5px;">暂无投稿或领取记录，可前往「资源广场」探索或投稿。</div>'
          }
        </div>

        ${wechatCardHtml}
        
      `;

      document.getElementById('logoutBtn').addEventListener('click', handleLogout);
      document.getElementById('profileStatOrders').addEventListener('click', () => switchTab('orders'));
      const goMine = () => {
        state.resourceMode = 'mine';
        document.querySelectorAll('.rm-tab').forEach((t) => t.classList.toggle('active', t.dataset.rmode === 'mine'));
        switchTab('resources');
      };
      document.getElementById('profileStatClaims').addEventListener('click', goMine);
      document.getElementById('profileStatSubs').addEventListener('click', goMine);
      document.getElementById('gotoMyResourcesBtn').addEventListener('click', goMine);

      container.querySelectorAll('[data-profile-claim]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = state.myClaims.find((x) => String(x.id) === String(btn.dataset.profileClaim));
          if (item) openResourceDetailModal(item);
        });
      });
    }

    const shareBtn = document.getElementById('copyShareUrlBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', handleWeChatShare);
    }
  }

  /* ==================== Tab 切换与全局事件绑定 ==================== */
  function switchTab(tabName) {
    clearToast();
    state.activeTab = tabName;
    document.querySelectorAll('.tab-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${tabName}`);
    });
    document.querySelectorAll('#mainTabbar .tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    window.scrollTo({ top: 0, behavior: 'auto' });

    if (tabName === 'resources') {
      loadResources();
      if (state.user) loadMyResources();
      else renderResourcesGrid();
    } else if (tabName === 'orders') {
      loadOrders();
    } else if (tabName === 'profile') {
      if (state.user) loadMyResources();
      renderProfileTab();
    }
  }

  /* ==================== 搜索智能联想（类似 Google 搜索下拉 + 实体直达） ==================== */
  const SEARCH_SUGGEST_TERMS = [
    { label: 'ChatGPT Plus', query: 'ChatGPT Plus', aliases: ['gpt', 'chatgpt', 'openai', 'plus', 'oai', '普拉斯', '双保', '写代码'] },
    { label: 'ChatGPT Pro $100 / $200 / $500', query: 'ChatGPT Pro', aliases: ['gpt', 'pro', '100', '200', '500', '顶配', '高配', 'openai'] },
    { label: 'Google Gemini Pro', query: 'Gemini', aliases: ['gem', 'gemini', 'gom', 'gomini', 'gimini', 'go', 'google', '谷歌', '米耐', '双子'] },
    { label: 'Gemini 反重力 / Ultra', query: '反重力', aliases: ['反重力', 'antigravity', 'ag', 'ultra', 'gem', 'gom', 'gomini', '谷歌'] },
    { label: 'Claude Pro / Max', query: 'Claude', aliases: ['cla', 'claude', 'cloud', '克劳德', 'anthropic', 'max', '写代码'] },
    { label: 'Grok / Super Grok', query: 'Grok', aliases: ['grok', 'grk', 'xai', '马斯克', '推特', 'super', 'go'] },
    { label: '写代码主力（Codex / Cursor / Kiro）', query: '编程', aliases: ['写代码', '代码', '编程', 'codex', 'cursor', 'kiro', 'copilot', 'ide'] },
    { label: '本人号代充（保留聊天记录）', query: '本人号', aliases: ['代充', '本人号', '充自己', '自己号', '月充', '保留记录', '购买'] },
    { label: '30天双保成品号', query: '30天', aliases: ['30天', '成品', '现成', '双保', '稳保', '购买'] },
    { label: '视频 / 剪辑 / 设计（可灵 / 即梦 / CapCut / Canva）', query: '可灵', aliases: ['视频', '剪辑', '设计', '可灵', 'kling', '即梦', 'dreamina', '剪映', 'capcut', 'canva', 'heygen'] },
    { label: 'Notion / Perplexity / Office 365', query: 'Notion', aliases: ['notion', 'perplexity', 'office', '多邻国', 'duolingo', '办公', '笔记'] },
    { label: '纯空号 / 接码验证配套', query: '空号', aliases: ['空号', '白号', '纯净', '验证', '接码', 'sms'] }
  ];

  const SEARCH_HOT_CHIPS = [
    { label: 'ChatGPT Plus', query: 'ChatGPT Plus' },
    { label: 'Gemini', query: 'Gemini' },
    { label: 'Claude', query: 'Claude' },
    { label: 'Grok', query: 'Grok' },
    { label: '反重力', query: '反重力' },
    { label: '本人号代充', query: '本人号' },
    { label: 'Cursor', query: 'Cursor' },
    { label: '30天双保', query: '30天' }
  ];

  const SEARCH_ALIAS_RULES = [
    { keys: ['gom', 'gomini', 'gimini', '米耐', '双子', '谷歌', 'google', 'gem'], expand: ['gemini', 'google', '反重力'] },
    { keys: ['gpt', 'chatgpt', 'openai', 'oai', '普拉斯'], expand: ['chatgpt', 'openai', 'plus', 'pro', 'codex'] },
    { keys: ['cloud', '克劳德', 'cla', 'anthro'], expand: ['claude', 'anthropic'] },
    { keys: ['马斯克', '推特', 'xai', 'grk'], expand: ['grok'] },
    { keys: ['写代码', '编程', '代码', 'ide'], expand: ['codex', 'cursor', 'kiro', 'copilot', '编程', '反重力'] },
    { keys: ['自己号', '充自己', '代充'], expand: ['本人号', '代充', '月充'] },
    { keys: ['剪映'], expand: ['capcut'] },
    { keys: ['白号', '空号'], expand: ['空号', '纯净'] },
    { keys: ['视频', '画图', '设计'], expand: ['可灵', '即梦', 'capcut', 'canva', 'heygen', 'muse'] }
  ];

  function cleanSearchToken(raw) {
    return String(raw || '').toLowerCase().replace(/['"`\s-]+/g, '').trim();
  }

  function resolveSearchAlias(raw) {
    const t = cleanSearchToken(raw);
    if (!t) return '';
    if (/^(gom|gomini|gimini|米耐|双子|谷歌)$/.test(t)) return 'Gemini';
    if (/^(cloud|克劳德)$/.test(t)) return 'Claude';
    if (/^(马斯克|推特|xai)$/.test(t)) return 'Grok';
    if (/^(剪映)$/.test(t)) return 'CapCut';
    if (/^(充自己|自己号)$/.test(t)) return '本人号';
    if (/^(白号)$/.test(t)) return '空号';
    return raw.trim();
  }

  function matchProductsByQuery(rawQ, pool) {
    const list = Array.isArray(pool) && pool.length > 0 ? pool : state.products;
    const rawLower = String(rawQ || '').trim().toLowerCase();
    const token = cleanSearchToken(rawQ);
    if (!token) return list;

    const expanded = new Set([rawLower, token]);
    SEARCH_ALIAS_RULES.forEach((rule) => {
      if (rule.keys.some((k) => k.includes(token) || token.includes(k))) {
        rule.expand.forEach((ex) => expanded.add(ex));
      }
    });

    const scored = [];
    list.forEach((p) => {
      const hay = [
        p.title,
        p.plainDesc,
        p.subtitle,
        p.brandLabel,
        p.category,
        p.usdTier,
        p.delivery,
        p.warrantySummary,
        p.slug,
        ...(p.sceneTags || [])
      ].join(' ').toLowerCase();
      const hayCompact = hay.replace(/[\s-]+/g, '');

      let score = 0;
      if (p.title.toLowerCase().includes(rawLower)) score += 100;
      else if (hay.includes(rawLower) || hayCompact.includes(token)) score += 65;
      else {
        for (const ex of expanded) {
          if (ex && (hay.includes(ex) || hayCompact.includes(ex))) {
            score += 40;
            break;
          }
        }
      }
      if (score > 0) scored.push({ p, score });
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.map((x) => x.p);
  }

  function highlightMatchText(text, rawQ) {
    const safe = escapeHtml(text);
    const q = String(rawQ || '').trim();
    if (!q || q.length < 1) return safe;
    const escapedRe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return safe.replace(new RegExp(`(${escapedRe})`, 'ig'), '<mark class="ess-mark">$1</mark>');
    } catch (_e) {
      return safe;
    }
  }

  function setupSearchAutocomplete() {
    const searchInput = document.getElementById('globalSearchInput');
    const clearBtn = document.getElementById('searchClearBtn');
    const dropdown = document.getElementById('searchSuggestDropdown');
    const searchWrap = searchInput ? searchInput.closest('.ed-search-wrap') : null;
    if (!searchInput || !clearBtn || !dropdown) return;

    let activeIdx = -1;

    const closeSuggest = () => {
      dropdown.classList.add('hidden');
      activeIdx = -1;
    };

    const applySearchTerm = (qVal) => {
      const next = String(qVal || '').trim();
      searchInput.value = next;
      state.filters.q = next;
      clearBtn.classList.toggle('hidden', !next);
      closeSuggest();
      if (state.activeTab === 'resources') renderResourcesGrid();
      else loadProducts();
    };

    const renderSuggest = (rawVal) => {
      const q = String(rawVal || '').trim();
      const token = cleanSearchToken(q);
      const pool = state.allProducts.length > 0 ? state.allProducts : state.products;
      activeIdx = -1;

      if (!token) {
        const hotItems = pool.slice(0, 4);
        dropdown.innerHTML = `
          <div class="ess-section">
            <div class="ess-sec-label">热门搜索</div>
            <div class="ess-hot-chips">
              ${SEARCH_HOT_CHIPS.map((c) => `
                <button type="button" class="ess-chip" data-ess-query="${escapeHtml(c.query)}">${escapeHtml(c.label)}</button>
              `).join('')}
            </div>
          </div>
          ${hotItems.length > 0 ? `
            <div class="ess-divider"></div>
            <div class="ess-section">
              <div class="ess-sec-label">热门档位直达</div>
              ${hotItems.map((p) => {
                const isInq = p.fulfillMode === 'inquiry' || p.price <= 0;
                const priceTxt = isInq ? '另询' : `¥${Number(p.price).toFixed(p.price % 1 === 0 ? 0 : 2)}${p.hasMultiPrices ? '起' : ''}`;
                return `
                  <button type="button" class="ess-entity-row" role="option" data-ess-product="${escapeHtml(p.id)}">
                    <div class="ess-entity-ico">${renderBrandSquircleIcon(p)}</div>
                    <div class="ess-entity-main">
                      <span class="ess-entity-name">${escapeHtml(p.title)}</span>
                      <span class="ess-entity-desc">${escapeHtml(p.stageTopLeft)} · ${escapeHtml(p.plainDesc)}</span>
                    </div>
                    <span class="ess-entity-price">${priceTxt}</span>
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}
        `;
      } else {
        const matchedProducts = matchProductsByQuery(q, pool);
        const matchedTerms = SEARCH_SUGGEST_TERMS.filter((t) => {
          const hay = `${t.label} ${t.query} ${t.aliases.join(' ')}`.toLowerCase();
          return hay.includes(token) || t.aliases.some((a) => a.startsWith(token) || token.includes(a));
        }).slice(0, 5);

        const extraTerms = [];
        if (matchedTerms.length < 4 && matchedProducts.length > 0) {
          matchedProducts.slice(0, 4 - matchedTerms.length).forEach((p) => {
            const shortT = p.title.split('（')[0].trim();
            if (!matchedTerms.some((x) => x.query === shortT) && !extraTerms.some((x) => x.query === shortT)) {
              extraTerms.push({ label: shortT, query: shortT });
            }
          });
        }
        const termRows = [...matchedTerms, ...extraTerms].slice(0, 5);
        const entityRows = matchedProducts.slice(0, 5);

        if (termRows.length === 0 && entityRows.length === 0) {
          dropdown.innerHTML = `
            <div class="ess-empty">
              未找到与「<strong>${escapeHtml(q)}</strong>」匹配的档位，试试搜
              <button type="button" class="ess-inline-try" data-ess-query="ChatGPT">ChatGPT</button>、
              <button type="button" class="ess-inline-try" data-ess-query="Gemini">Gemini</button> 或
              <button type="button" class="ess-inline-try" data-ess-query="Claude">Claude</button>
            </div>
          `;
        } else {
          dropdown.innerHTML = `
            ${termRows.length > 0 ? `
              <div class="ess-list">
                ${termRows.map((t) => {
                  const cnt = matchProductsByQuery(t.query, pool).length;
                  return `
                    <button type="button" class="ess-term-row" role="option" data-ess-query="${escapeHtml(t.query)}">
                      <svg class="ess-term-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="7.5"/><line x1="20" y1="20" x2="16.4" y2="16.4"/>
                      </svg>
                      <span class="ess-term-text">${highlightMatchText(t.label, q)}</span>
                      ${cnt > 0 ? `<span class="ess-term-cnt">${cnt}款</span>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
            ` : ''}
            ${entityRows.length > 0 ? `
              ${termRows.length > 0 ? '<div class="ess-divider"></div>' : ''}
              <div class="ess-list ess-entity-list">
                ${entityRows.map((p) => {
                  const isInq = p.fulfillMode === 'inquiry' || p.price <= 0;
                  const priceTxt = isInq ? '另询' : `¥${Number(p.price).toFixed(p.price % 1 === 0 ? 0 : 2)}${p.hasMultiPrices ? '起' : ''}`;
                  return `
                    <button type="button" class="ess-entity-row" role="option" data-ess-product="${escapeHtml(p.id)}">
                      <div class="ess-entity-ico">${renderBrandSquircleIcon(p)}</div>
                      <div class="ess-entity-main">
                        <span class="ess-entity-name">${highlightMatchText(p.title, q)}</span>
                        <span class="ess-entity-desc">${escapeHtml(p.warrantyBadge)} · ${escapeHtml(p.plainDesc)}</span>
                      </div>
                      <span class="ess-entity-price">${priceTxt}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            ` : ''}
          `;
        }
      }

      dropdown.classList.remove('hidden');

      dropdown.querySelectorAll('[data-ess-query]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          applySearchTerm(btn.dataset.essQuery);
        });
      });
      dropdown.querySelectorAll('[data-ess-product]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          closeSuggest();
          openProductDetail(btn.dataset.essProduct);
        });
      });
    };

    searchInput.addEventListener('focus', () => {
      renderSuggest(searchInput.value);
    });

    searchInput.addEventListener('input', () => {
      state.filters.q = searchInput.value;
      clearBtn.classList.toggle('hidden', !searchInput.value);
      renderSuggest(searchInput.value);
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => {
        if (state.activeTab === 'resources') renderResourcesGrid();
        else loadProducts();
      }, 200);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (dropdown.classList.contains('hidden')) {
        if (e.key === 'Enter') {
          e.preventDefault();
          applySearchTerm(searchInput.value);
        }
        return;
      }
      const options = Array.from(dropdown.querySelectorAll('[role="option"]'));
      if (e.key === 'ArrowDown' && options.length > 0) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % options.length;
        options.forEach((el, i) => el.classList.toggle('is-kbd-active', i === activeIdx));
      } else if (e.key === 'ArrowUp' && options.length > 0) {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + options.length) % options.length;
        options.forEach((el, i) => el.classList.toggle('is-kbd-active', i === activeIdx));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (activeIdx >= 0 && options[activeIdx]) {
          options[activeIdx].click();
        } else {
          applySearchTerm(searchInput.value);
        }
      } else if (e.key === 'Escape') {
        closeSuggest();
      }
    });

    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      state.filters.q = '';
      clearBtn.classList.add('hidden');
      renderSuggest('');
      searchInput.focus();
      if (state.activeTab === 'resources') renderResourcesGrid();
      else loadProducts();
    });

    document.addEventListener('click', (e) => {
      if (!dropdown.classList.contains('hidden') && searchWrap && !searchWrap.contains(e.target)) {
        closeSuggest();
      }
    });
  }

  function bindGlobalEvents() {
    document.querySelectorAll('#mainTabbar .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    const headerUserBtn = document.getElementById('headerUserBtn');
    if (headerUserBtn) headerUserBtn.addEventListener('click', () => switchTab('profile'));

    const edCatStrip = document.getElementById('edCatStrip');
    if (edCatStrip) {
      edCatStrip.querySelectorAll('.ed-cat-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          const targetCat = tab.dataset.edCat || 'all';
          state.filters.delivery = 'all';
          state.filters.feature = '';
          selectCategory(targetCat);
        });
      });
    } else {
      const swBtn = document.getElementById('platformSwitcherBtn');
      const dd = document.getElementById('platformDropdown');
      if (swBtn && dd) {
        swBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = dd.classList.contains('hidden');
          dd.classList.toggle('hidden', !willOpen);
          swBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
        document.addEventListener('click', (e) => {
          if (!dd.classList.contains('hidden') && !dd.contains(e.target) && !swBtn.contains(e.target)) {
            dd.classList.add('hidden');
            swBtn.setAttribute('aria-expanded', 'false');
          }
        });
      }
    }

    document.querySelectorAll('[data-poster-slug]').forEach((card) => {
      card.addEventListener('click', () => {
        const slug = card.dataset.posterSlug;
        if (slug) openProductDetail(slug);
      });
    });

    setupSearchAutocomplete();

    // 全平台旁「福利活动价」单按钮开关（点一次看福利活动价，再点一次恢复全部）
    const promoQuickBtn = document.getElementById('promoQuickBtn');
    if (promoQuickBtn) {
      promoQuickBtn.addEventListener('click', () => {
        const isActive = state.filters.feature === 'promo' || state.filters.quickPill === 'promo';
        if (isActive) {
          state.filters.quickPill = 'all';
          state.filters.feature = '';
          state.filters.delivery = 'all';
          selectCategory('all');
        } else {
          state.filters.quickPill = 'promo';
          state.filters.category = 'all';
          state.filters.delivery = 'all';
          state.filters.feature = 'promo';
          selectCategory('all');
        }
      });
    }

    document.querySelectorAll('#marketFilterBar .sf-item[data-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sort = btn.dataset.sort;
        if (sort === 'price') {
          if (state.filters.sort === 'price') {
            state.filters.priceDir = state.filters.priceDir === 'asc' ? 'desc' : 'asc';
          } else {
            state.filters.sort = 'price';
            state.filters.priceDir = 'asc';
          }
          document.getElementById('priceSortArrows').textContent = state.filters.priceDir === 'asc' ? '↑' : '↓';
        } else {
          state.filters.sort = sort;
          document.getElementById('priceSortArrows').textContent = '↕';
        }
        document.querySelectorAll('#marketFilterBar .sf-item[data-sort]').forEach((x) => {
          x.classList.toggle('active', x.dataset.sort === state.filters.sort);
        });
        loadProducts();
      });
    });

    document.getElementById('openFilterBtn').addEventListener('click', openFilterDrawer);
    document.getElementById('resetFiltersBtn').addEventListener('click', () => {
      closeAllSheets();
      resetAllFilters();
    });
    document.getElementById('applyFiltersBtn').addEventListener('click', () => {
      if (state.draftFilters) {
        state.filters.category = state.draftFilters.category;
        state.filters.delivery = state.draftFilters.delivery;
        state.filters.feature = state.draftFilters.feature;
        state.filters.quickPill = 'all';
      }
      closeAllSheets();
      selectCategory(state.filters.category);
    });

    const openBeginnerPicker = () => {
      if (window.AIBuffFunWidgets && typeof window.AIBuffFunWidgets.openPicker === 'function') {
        window.AIBuffFunWidgets.openPicker();
      } else {
        showToast('选档助手加载中，请稍候再试');
      }
    };
    const marketTickerBtn = document.getElementById('marketTickerBtn');
    if (marketTickerBtn) marketTickerBtn.addEventListener('click', openBeginnerPicker);
    const openPickerBtn = document.getElementById('openPickerBtn');
    if (openPickerBtn) openPickerBtn.addEventListener('click', openBeginnerPicker);

    document.querySelectorAll('.rm-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.resourceMode = btn.dataset.rmode;
        document.querySelectorAll('.rm-tab').forEach((x) => x.classList.toggle('active', x === btn));
        if (state.resourceMode === 'mine' && state.user) loadMyResources();
        renderResourcesGrid();
      });
    });
    document.getElementById('openSubmitResourceBtn').addEventListener('click', () => showToast('演示预览模式：已禁用投稿功能'));

    document.querySelectorAll('#orderStatusTabs .ot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orderStatusTab = btn.dataset.ostatus;
        document.querySelectorAll('#orderStatusTabs .ot-btn').forEach((x) => x.classList.toggle('active', x === btn));
        renderOrdersTab();
      });
    });
    document.getElementById('refreshOrdersBtn').addEventListener('click', loadOrders);
    document.getElementById('openLookupOrderBtn').addEventListener('click', openOrderLookupModal);

    document.getElementById('sheetBackdrop').addEventListener('click', () => closeAllSheets());
    document.querySelectorAll('[data-close-sheet="true"]').forEach((btn) => {
      btn.addEventListener('click', () => closeAllSheets());
    });
  }

  /* ==================== 小白选型挂载与初始化 ==================== */
  function mountBeginnerWidgets() {
    const mountEl = document.getElementById('marketBeginnerMount');
    if (!mountEl || !window.AIBuffFunWidgets) return;

    window.AIBuffFunWidgets.mount(mountEl, {
      mode: 'embedded',
      defaultEmbedTab: 'none',
      data: (window.__AIBUFF_DEMO_DATA__ && window.__AIBUFF_DEMO_DATA__.tierData) || null,
      dataUrl: './addons/tier_guide_data.json',
      apiUrl: '',
      apiProducts: state.products.map((p) => p.raw || p),
      onSelectProduct(matchedLiveProduct, tierItem) {
        if (matchedLiveProduct && matchedLiveProduct.id != null) {
          openProductDetail(matchedLiveProduct.id);
          return;
        }
        const targetCat = tierItem?.category || 'all';
        selectCategory(targetCat);
        const searchInput = document.getElementById('globalSearchInput');
        if (searchInput && tierItem?.name) {
          searchInput.value = tierItem.name.replace(/⭐/g, '').trim();
          state.filters.q = searchInput.value;
          loadProducts();
        }
      }
    });
  }

  function guardOfficialOrigin() {
    const ALLOWED_HOSTS = new Set([
      '1658511956-alt.github.io',
      'node.tailcf6b7c.ts.net',
      'localhost',
      '127.0.0.1'
    ]);
    const host = String(window.location.hostname || '').toLowerCase();
    if (ALLOWED_HOSTS.has(host)) return;
    if (document.getElementById('officialOriginWarnBanner')) return;
    const OFFICIAL_URL = 'https://1658511956-alt.github.io/ai-buff-preview/';
    const banner = document.createElement('div');
    banner.id = 'officialOriginWarnBanner';
    banner.setAttribute('role', 'alert');
    banner.style.cssText = [
      'position:sticky',
      'top:0',
      'z-index:2147483647',
      'background:#B91C1C',
      'color:#FFFFFF',
      'padding:10px 14px',
      'font-size:13px',
      'line-height:1.5',
      'font-weight:700',
      'text-align:center',
      'box-shadow:0 4px 14px rgba(0,0,0,0.22)'
    ].join(';');
    banner.innerHTML =
      '⚠️ 安全提醒：当前页面不是官方域名（' + escapeHtml(host || '本地副本') + '），请勿扫码付款或填写账号。 ' +
      '<a href="' + OFFICIAL_URL + '" style="color:#FEF08A;text-decoration:underline;margin-left:6px;white-space:nowrap;">前往唯一官方站点 →</a>';
    document.body.insertBefore(banner, document.body.firstChild);
  }

  async function loadMarketTrends() {
    try {
      const mt = await apiFetch('/api/market-trends', { method: 'GET' });
      if (mt && mt.plans) state.marketTrends = mt;
    } catch (_e) {
      // ignore non-fatal trend fetch failures
    }
  }

  async function init() {
    guardOfficialOrigin();
    bindNoZoomGuards();
    renderPlatformGrid();
    bindGlobalEvents();
    document.getElementById('officialQqGroupBar')?.addEventListener('click', () => {
      copyText(OFFICIAL_QQ_GROUP, `已复制官方 QQ 群号：${OFFICIAL_QQ_GROUP}`);
    });
    startLiveVersionWatcher();
    const demoTrends = window.__AIBUFF_DEMO_DATA__ && window.__AIBUFF_DEMO_DATA__.marketTrends;
    if (demoTrends && demoTrends.plans) {
      state.marketTrends = demoTrends;
    }
    await Promise.all([fetchHealth(), fetchMe()]);
    await Promise.all([
      loadMarketTrends(),
      loadProducts(),
      loadResources(),
      loadOrders(),
      state.user ? loadMyResources() : Promise.resolve()
    ]);
    mountBeginnerWidgets();

    const params = new URLSearchParams(window.location.search);
    const directProduct = params.get('product');
    if (directProduct) {
      openProductDetail(directProduct);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
