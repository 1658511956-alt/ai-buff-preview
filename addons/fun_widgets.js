/* ==========================================================================
   AI·BUFF 趣味交互前端组件脚本 (fun_widgets.js)
   零外部依赖 · 原生 JS · 手机 390px & 桌面双端适配
   支持模式：mode: 'full'（独立演示页） | 'embedded'（主站 #marketBeginnerMount 紧凑嵌入）
   全局暴露 API：window.AIBuffFunWidgets = { mount, getData, openPicker, openCompare }
   对外展示组件：纯公开价格与功能边界展示
   ========================================================================== */

(function (global) {
  'use strict';

  var LEVEL_META_FALLBACK = {
    1: { level: 1, code: 'L1', label: '尝鲜入门', cup: '小杯', tagline: '花小钱先体验', color: '#0D9488' },
    2: { level: 2, code: 'L2', label: '日常主力', cup: '中杯', tagline: '大多数人选这档', color: '#2563EB' },
    3: { level: 3, code: 'L3', label: '高配进阶', cup: '大杯', tagline: '高频干活 / 写代码', color: '#7C3AED' },
    4: { level: 4, code: 'L4', label: '重度顶配', cup: '超大杯', tagline: '额度拉满 / 专业重度', color: '#E11D48' }
  };

  var FLIP_ICONS = {
    delivery: '🔑',
    warranty: '🛡️',
    coding: '💻'
  };

  var QUIZ_USES = [
    { id: 'chat', icon: '💬', label: '日常聊天/写文案', sub: '问答、润色、总结资料' },
    { id: 'coding', icon: '💻', label: '写代码/跑项目', sub: '需要 Codex / 反重力 / 强编程' },
    { id: 'heavy', icon: '🚀', label: '重度工作/额度拉满', sub: '每天高强度跑任务不限量' },
    { id: 'media', icon: '🎬', label: '剪辑/做图/视频', sub: '设计出图、剪辑、视频生成' }
  ];

  var QUIZ_PREFS = [
    { id: 'budget', icon: '🪙', label: '越便宜越好', sub: '先低成本试水体验' },
    { id: 'stable', icon: '🛡️', label: '省心稳用', sub: '保 15~30 天少折腾' },
    { id: 'own_account', icon: '🔐', label: '充自己号', sub: '保留聊天记录更安心' }
  ];

  var QUIZ_REASONS = {
    'chat:budget': '日常聊天先试水，选低门槛档每天不到两块钱。',
    'chat:stable': '日常高频问答直接选稳保中杯，期内掉订省心补。',
    'chat:own_account': '想留历史对话记录，优先冲自己号更踏实。',
    'coding:budget': '写代码先试水，认准带编程支持的高性价比入门档。',
    'coding:stable': '写代码最怕半路断档，直接冲稳保+编程双达标档。',
    'coding:own_account': '主力开发又要留项目上下文，充自己号或长稳档最合适。',
    'heavy:budget': '重度需求又要控预算，选同价位额度最顶的高配档。',
    'heavy:stable': '重度干活直接上大杯/超大杯稳保，额度充裕不卡手。',
    'heavy:own_account': '专业重度且留记录，高配直充档一步到位。',
    'media:budget': '做图剪辑低成本入手，直接解锁常用专业会员。',
    'media:stable': '创作工具挑长周期稳用档，省去反复换号麻烦。',
    'media:own_account': '素材资产要沉淀在自己号里，选直充/个人档最稳。'
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isOwnAccountItem(item) {
    if (!item) return false;
    if (typeof item.isOwnAccount === 'boolean') return item.isOwnAccount;
    var d = String(item.delivery || '');
    if (d.indexOf('自己号') !== -1 || d.indexOf('本人号') !== -1 || d.indexOf('代充') !== -1 || d.indexOf('直充') !== -1) {
      return true;
    }
    return Boolean(item.quizTags && Array.isArray(item.quizTags.pref) && item.quizTags.pref.indexOf('own_account') !== -1);
  }

  function isStableItem(item) {
    if (!item) return false;
    if (item.warrantyLevel === 'stable') return true;
    if (item.warrantyLevel === 'first') return false;
    var w = String(item.warranty || '');
    return /15天|29天|30天|90天|1年|年|季|双保|月保|稳/.test(w) && w.indexOf('仅保首登') === -1 && w.indexOf('仅首登') === -1;
  }

  function getDailyCost(item) {
    var days = Number(item.periodDays) > 0 ? Number(item.periodDays) : 30;
    return Number(item.price || 0) / days;
  }

  function formatPriceNum(price) {
    var n = Number(price || 0);
    if (!isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
  }

  function isYearlyItem(item) {
    return Number(item && item.periodDays) >= 365;
  }

  function formatPriceSuffix(item) {
    return isYearlyItem(item) ? '/年' : '';
  }

  function formatPriceWithUnit(item) {
    return '¥' + formatPriceNum(item.price) + formatPriceSuffix(item);
  }

  function formatDailyText(item) {
    if (item && !item._priceSynced && item.dailyCostText) return item.dailyCostText;
    var d = getDailyCost(item);
    return '约 ¥' + (d < 1 ? d.toFixed(2) : d.toFixed(1)) + '/天';
  }

  function humanizeBoundary(text) {
    var s = String(text || '');
    if (s.indexOf('双重验证(2FA)') === -1) {
      s = s.replace(/2FA/g, '双重验证(2FA)');
    }
    if (s.indexOf('代理转接(反代)') === -1) {
      s = s.replace(/反代/g, '代理转接(反代)');
    }
    if (s.indexOf('编程工具(CLI/IDE)') === -1) {
      s = s.replace(/Codex CLI\/IDE/g, 'Codex 编程工具(CLI/IDE)');
    }
    return s;
  }

  function compactBoundaryForPK(text) {
    var s = humanizeBoundary(text || '无额外限制').trim();
    if (s.length <= 28) return s;
    var parts = s.split(/[；。]/).map(function (p) { return p.trim(); }).filter(Boolean);
    var picked = parts[0] || s;
    for (var i = 0; i < parts.length; i++) {
      if (/不保|禁|仅保|须|限|按天退|归属地/.test(parts[i])) {
        picked = parts[i];
        break;
      }
    }
    if (picked.length <= 28) return picked;
    return picked.slice(0, 27) + '…';
  }

  function getPeriodUnit(item) {
    var days = Number(item.periodDays) || 30;
    if (days >= 300) return '年';
    if (days >= 80) return '季';
    return '月';
  }

  function getFunAnalogy(dailyCost, fallbackText) {
    if (fallbackText) return fallbackText;
    if (dailyCost <= 1) return '比一瓶矿泉水还便宜';
    if (dailyCost <= 3.5) return '比一瓶冰红茶还便宜';
    if (dailyCost <= 9) return '每天不到半杯瑞幸钱';
    if (dailyCost <= 20) return '每天一杯奶茶换效率翻倍';
    return '专业级满血生产力装备';
  }

  function shortenWarranty(warranty) {
    var w = String(warranty || '以页面说明为准');
    if (w.length <= 9) return w;
    if (w.indexOf('仅保首登') !== -1 || w.indexOf('仅首登') !== -1) return '仅保首登';
    if (w.indexOf('仅保到账') !== -1) return '仅保到账';
    if (w.indexOf('30天双保') !== -1) return '保30天双保';
    if (w.indexOf('15天双保') !== -1) return '保15天双保';
    if (w.indexOf('30天') !== -1 && w.indexOf('不保封') !== -1) return '保30天(不保封)';
    if (w.indexOf('30天') !== -1) return '保30天';
    if (w.indexOf('29天') !== -1) return '保29天';
    if (w.indexOf('15天') !== -1) return '保15天';
    if (w.indexOf('48小时') !== -1) return '保48h核验';
    if (w.indexOf('1年') !== -1 || w.indexOf('年') !== -1) return '保1年订阅';
    return w.slice(0, 9) + '…';
  }

  function copyToClipboard(text, onDone) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        onDone(true);
      }).catch(function () {
        fallbackCopy(text, onDone);
      });
    } else {
      fallbackCopy(text, onDone);
    }
  }

  function fallbackCopy(text, onDone) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      onDone(Boolean(ok));
    } catch (e) {
      onDone(false);
    }
  }

  function normalizeData(raw) {
    var data = raw && typeof raw === 'object' ? raw : {};
    var brands = Array.isArray(data.brands) ? data.brands : [];
    var tierLevels = Array.isArray(data.tierLevels) && data.tierLevels.length
      ? data.tierLevels
      : [1, 2, 3, 4].map(function (lv) { return LEVEL_META_FALLBACK[lv]; });
    var flipCards = Array.isArray(data.flipCards) ? data.flipCards : [];
    var items = Array.isArray(data.items) ? data.items : [];
    return {
      updatedAt: data.updatedAt || '',
      brands: brands,
      tierLevels: tierLevels,
      flipCards: flipCards,
      items: items
    };
  }

  function isTruthyCodingFlag(val) {
    if (val === true || val === 1) return true;
    if (typeof val === 'string') {
      return /^(full|partial|supported|yes|true|1)$/i.test(val.trim());
    }
    return false;
  }

  function formatStockStatus(p) {
    if (!p) return '';
    var raw = p.stockStatus != null ? p.stockStatus : p.stock_status;
    if (!raw) return '';
    var s = String(raw).trim();
    if (/^(in_stock|available|ok)$/i.test(s)) return '现货';
    if (/^(low_stock|low|limited)$/i.test(s)) return '少量';
    if (/^(out_of_stock|sold_out|empty)$/i.test(s)) return '暂缺';
    return s;
  }

  function normalizeUsdTier(val) {
    var m = String(val || '').match(/\$\s*(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : null;
  }

  function extractToolKeyword(name) {
    var s = String(name || '').toLowerCase();
    if (/canva/.test(s)) return 'canva';
    if (/capcut|剪映/.test(s)) return 'capcut';
    if (/kling|可灵/.test(s)) return 'kling';
    return '';
  }

  /* 将主站 /api/products 实时商品与档位数据做精准映射（兼容 camelCase 与 snake_case，严格防错配） */
  function matchLiveProduct(tierItem, apiProducts) {
    if (!Array.isArray(apiProducts) || !apiProducts.length || !tierItem) return null;
    var cat = tierItem.category || (tierItem.brand === 'google' ? 'gemini' : (tierItem.brand === 'anthropic' ? 'claude' : tierItem.brand));
    var candidates = apiProducts.filter(function (p) {
      return p && String(p.category || '').toLowerCase() === String(cat || '').toLowerCase();
    });
    if (!candidates.length) return null;

    if (tierItem.apiSlug) {
      var slugHit = candidates.filter(function (p) { return p.slug === tierItem.apiSlug; })[0];
      if (slugHit) return slugHit;
    }

    var tierUsd = normalizeUsdTier(tierItem.usd_tier || tierItem.officialTier);
    var tierTool = extractToolKeyword(tierItem.name);
    var tierWar = String(tierItem.warranty || '');
    var tierFirst = tierItem.warrantyLevel === 'first' || /首登|到账|48/.test(tierWar);
    var tier15 = /15天/.test(tierWar);
    var tier30 = /29天|30天/.test(tierWar);

    var best = null;
    var bestScore = -999;
    candidates.forEach(function (p) {
      var s = 0;
      var pName = String(p.name || '');
      var pUsd = normalizeUsdTier(p.usdTier != null ? p.usdTier : p.usd_tier);
      var pCodex = p.codexSupport != null ? p.codexSupport : p.codex_support;
      var pAnti = p.antigravitySupport != null ? p.antigravitySupport : p.antigravity_support;
      var pSupportsCoding = isTruthyCodingFlag(pCodex) || isTruthyCodingFlag(pAnti);
      var pDelivery = String(p.deliveryType || p.delivery_type || '') + ' ' + String(p.deliveryLabel || p.delivery_label || '') + ' ' + pName;
      var pWar = String(p.warrantyText || p.warranty_text || '') + ' ' + pName;

      // 效率工具必须同名产品匹配，绝不跨产品错配
      if (tierTool) {
        var pTool = extractToolKeyword(pName);
        if (pTool && pTool !== tierTool) return;
        if (pTool === tierTool) s += 45;
      }

      // 美元官档必须一致（如 $20 绝不错配 $100/$200/$500）
      if (tierUsd !== null && pUsd !== null) {
        if (Math.abs(tierUsd - pUsd) > 2) return;
        s += 35;
      }

      if (tierItem.codingSupport && pSupportsCoding) s += 18;
      else if (!tierItem.codingSupport && !pSupportsCoding) s += 12;
      else s -= 12;

      var pOwn = /代充|自己|本人|直充|topup|recharge|own/i.test(pDelivery);
      if (isOwnAccountItem(tierItem) === pOwn) s += 16;
      else s -= 12;

      var pFirst = /首登|到账|48/.test(pWar);
      if (tierFirst === pFirst) s += 12;
      if (tier15 && /15天/.test(pWar)) s += 14;
      if (tier30 && /29天|30天/.test(pWar)) s += 14;

      var priceGap = Math.abs(Number(p.price || 0) - Number(tierItem.price || 0));
      var basePrice = Math.max(40, Number(tierItem.price || 40));
      if (priceGap <= basePrice * 0.45) {
        s += Math.round(20 * (1 - priceGap / (basePrice * 0.5)));
      } else {
        s -= 25;
      }

      if (s > bestScore) {
        bestScore = s;
        best = p;
      }
    });
    return bestScore >= 40 ? best : null;
  }

  /* ==================== 单例控制器 ==================== */
  var state = {
    container: null,
    options: {},
    mode: 'full', // 'full' | 'embedded'
    embedTab: 'none', // 'none' | 'quiz' | 'ladder' | 'thermo' | 'flip'
    data: null,
    apiProducts: [],
    brand: 'all',
    onlyStable: false,
    onlyCoding: false,
    onlyOwn: false,
    compareIds: [],
    flipped: {},
    thermoItemId: '',
    hoursPerDay: 2,
    quizStep: 1,
    quizUse: '',
    quizPref: '',
    quizShift: 0,
    activeModal: null, // 'detail' | 'picker' | 'compare' | null
    detailItemId: ''
  };

  var els = {
    root: null,
    dock: null,
    modalBackdrop: null,
    toast: null
  };

  var toastTimer = null;

  function showToast(msg) {
    if (!els.toast) {
      els.toast = document.createElement('div');
      els.toast.className = 'abf-toast';
      els.toast.setAttribute('role', 'status');
      document.body.appendChild(els.toast);
    }
    els.toast.textContent = msg;
    els.toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (els.toast) els.toast.classList.remove('is-show');
    }, 2200);
  }

  function getBrandMap() {
    var map = {};
    (state.data ? state.data.brands : []).forEach(function (b) {
      map[b.id] = b;
    });
    return map;
  }

  function getLevelMap() {
    var map = {};
    (state.data ? state.data.tierLevels : []).forEach(function (lv) {
      map[lv.level] = lv;
    });
    return map;
  }

  /* 基于实时主站商品自动统一价格与日均成本，彻底消除跨页价差 */
  function getEffectiveItem(item) {
    if (!item) return null;
    var live = matchLiveProduct(item, state.apiProducts);
    if (!live) return item;
    var livePrice = Number(live.price);
    var hasLivePrice = isFinite(livePrice) && livePrice > 0;
    var merged = Object.assign({}, item, {
      _liveMatch: live
    });
    if (hasLivePrice && livePrice !== Number(item.price)) {
      merged.price = livePrice;
      merged._priceSynced = true;
      var d = getDailyCost(merged);
      merged.dailyCostText = '约 ¥' + (d < 1 ? d.toFixed(2) : d.toFixed(1)) + '/天';
    }
    return merged;
  }

  function getAllEffectiveItems() {
    if (!state.data) return [];
    return state.data.items.map(getEffectiveItem);
  }

  function findItem(id) {
    if (!state.data) return null;
    for (var i = 0; i < state.data.items.length; i++) {
      if (state.data.items[i].id === id) return getEffectiveItem(state.data.items[i]);
    }
    return null;
  }

  function getFilteredItems() {
    return getAllEffectiveItems().filter(function (item) {
      if (state.brand !== 'all' && item.brand !== state.brand && item.category !== state.brand) return false;
      if (state.onlyStable && !isStableItem(item)) return false;
      if (state.onlyCoding && !item.codingSupport) return false;
      if (state.onlyOwn && !isOwnAccountItem(item)) return false;
      return true;
    });
  }

  /* 计算同品牌相邻上下档对比（优先展示 diffNote + 精确相邻差价） */
  function getAdjacentDiff(item) {
    var peers = getAllEffectiveItems()
      .filter(function (it) { return it.brand === item.brand; })
      .slice()
      .sort(function (a, b) {
        if (a.tierLevel !== b.tierLevel) return a.tierLevel - b.tierLevel;
        return Number(a.price) - Number(b.price);
      });
    var idx = -1;
    for (var i = 0; i < peers.length; i++) {
      if (peers[i].id === item.id) { idx = i; break; }
    }
    var lower = idx > 0 ? peers[idx - 1] : null;
    var upper = idx >= 0 && idx < peers.length - 1 ? peers[idx + 1] : null;

    function describeAdvantage(better, base) {
      var pts = [];
      if (better.codingSupport && !base.codingSupport) pts.push('多了写代码支持');
      if (isStableItem(better) && !isStableItem(base)) pts.push('升级稳定质保');
      if (isOwnAccountItem(better) && !isOwnAccountItem(base)) pts.push('可充自己号留记录');
      if (better.tierLevel > base.tierLevel) pts.push('升至 L' + better.tierLevel + ' 额度更高');
      if (!pts.length) pts.push(better.oneLiner || '规格与质保更高');
      return pts.slice(0, 2).join(' + ');
    }

    var lines = [];
    if (item.diffNote) {
      lines.push({
        dir: 'down',
        tag: '核心差别',
        text: item.diffNote
      });
    }
    if (lower) {
      var diffUp = Math.max(0, Number(item.price) - Number(lower.price));
      lines.push({
        dir: 'down',
        tag: '比低一档',
        text: '比「' + lower.name + ' ' + formatPriceWithUnit(lower) + '」贵 ¥' + formatPriceNum(diffUp) + '（' + describeAdvantage(item, lower) + '）。'
      });
    }
    if (upper) {
      var diffSave = Math.max(0, Number(upper.price) - Number(item.price));
      lines.push({
        dir: 'up',
        tag: '比高一档',
        text: '比「' + upper.name + ' ' + formatPriceWithUnit(upper) + '」省 ¥' + formatPriceNum(diffSave) + '；若需要「' + describeAdvantage(upper, item) + '」再加档。'
      });
    }
    if (!lines.length) {
      lines.push({
        dir: 'up',
        tag: '档位说明',
        text: item.oneLiner || '当前品牌精选档位。'
      });
    }
    return lines;
  }

  /* 3 秒选型器打分推荐（严格校验用途/规格/交付方式，主推 GPT 与 Gemini，Claude 次选） */
  function normalizeQuizUse(useId) {
    return useId === 'creative' ? 'media' : useId;
  }

  function isQuizItemEligible(item, normUse, prefId, targetLevel) {
    if (!item) return false;
    if (prefId === 'own_account' && !isOwnAccountItem(item)) return false;
    if (prefId === 'stable' && !isStableItem(item)) return false;

    if (normUse === 'media') {
      if (item.brand !== 'tools') return false;
    } else {
      if (item.brand === 'tools') return false;
      if (normUse === 'coding' && !item.codingSupport) return false;
      if (targetLevel == null) {
        if (normUse === 'heavy' && item.tierLevel < 3) return false;
        if (normUse === 'chat' && item.tierLevel > 2) return false;
      }
    }

    if (targetLevel != null && item.tierLevel !== targetLevel) return false;
    return true;
  }

  function scoreQuizItem(item, normUse, prefId) {
    var score = 0;
    var tags = item.quizTags || {};
    var uses = Array.isArray(tags.use) ? tags.use : [];
    var prefs = Array.isArray(tags.pref) ? tags.pref : [];

    if (uses.indexOf(normUse) !== -1) score += 55;
    if (prefs.indexOf(prefId) !== -1) score += 38;

    if (normUse === 'coding') {
      score += item.codingSupport ? 30 : -50;
    } else if (normUse === 'media') {
      score += item.brand === 'tools' ? 40 : -20;
    } else if (normUse === 'heavy') {
      if (item.tierLevel === 3) score += 26;
      else if (item.tierLevel === 4) score += 16;
      else score -= 18;
    } else if (normUse === 'chat') {
      if (item.tierLevel === 2) score += 22;
      else if (item.tierLevel === 1) score += 10;
      else score -= 12;
    }

    if (prefId === 'budget') {
      if (item.tierLevel === 1) score += 26;
      else if (item.tierLevel === 2) score += 10;
      else if (item.tierLevel === 3) score -= 4;
      else score -= 16;
      score += Math.max(-18, 28 - Math.round(Number(item.price || 0) / 4));
    } else if (prefId === 'stable') {
      score += isStableItem(item) ? 26 : -28;
      if (/30天|29天|1年/.test(String(item.warranty || ''))) score += 12;
      else if (/15天/.test(String(item.warranty || ''))) score += 4;
      if (normUse === 'coding' && item.tierLevel === 2) score += 16;
    } else if (prefId === 'own_account') {
      score += isOwnAccountItem(item) ? 30 : -22;
      if (normUse !== 'heavy' && item.tierLevel === 2) score += 12;
    }

    if (item.recommend) score += (prefId === 'budget' ? 3 : 10);
    return score;
  }

  function sortScoredQuizEntries(entries) {
    return entries.slice().sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return Number(a.item.price) - Number(b.item.price);
    });
  }

  function buildQuizBrandNotice(normUse, prefId, targetLevel, gptPick, geminiPick, claudePick) {
    if (normUse === 'media') return '';
    if (!gptPick && !geminiPick && !claudePick) {
      return '当前条件组合暂无同时满足交付方式与质保边界的商品，请调整偏好或重选。';
    }

    if (!geminiPick) {
      if (normUse === 'coding' && prefId === 'stable' && targetLevel && targetLevel <= 2) {
        return '提示：Gemini 在 L' + targetLevel + ' 价位暂无同时满足「支持反重力 + 15~30天稳保」的商品（$20 带反重力成品仅保1~2h首登，本人号月充不含反重力担保）；点「看看高一档」可查看 Ultra 5x。';
      }
      if (normUse === 'coding' && prefId === 'own_account' && targetLevel && targetLevel <= 2) {
        return '提示：Gemini $20 本人号月充不含反重力担保，带反重力为现成成品号（非充自己号）；点「看看高一档」可查看充自己号+高配反重力的 Ultra 5x。';
      }
      if (prefId === 'stable' && targetLevel === 1) {
        return '提示：L1 入门档中 Gemini 网页成品仅保首登（非15~30天稳保），故本档仅列实际稳保的 GPT 选项。';
      }
      return '提示：当前档位条件暂缺完全匹配的 Gemini 商品（不跨交付方式或虚标质保硬推），以上仅展示实际达标品牌。';
    }

    if (normUse === 'coding' && prefId === 'stable' && gptPick && geminiPick.tierLevel > gptPick.tierLevel) {
      return '说明：Gemini 在 $20 档暂无「支持反重力 + 15~30天稳保」双达标商品（带反重力成品仅保1~2h首登，本人号月充不含反重力担保），故 Gemini 推荐真实双达标的 L' + geminiPick.tierLevel + ' ' + geminiPick.name + '；$20 主力优先看 GPT，次选 Claude Pro（须已过实名）。';
    }
    if (normUse === 'coding' && prefId === 'own_account' && gptPick && geminiPick.tierLevel > gptPick.tierLevel) {
      return '说明：Gemini $20 本人号月充不含反重力担保，带反重力 $20 成品不支持充自己号；充自己号+反重力需看 L' + geminiPick.tierLevel + ' ' + geminiPick.name + '，日常价位优先选 GPT，次选 Claude Pro。';
    }
    if (prefId === 'budget' && !claudePick) {
      return '说明：低预算试水优先主推 GPT 与 Gemini；Claude 起步为 ¥160+，暂不作为入门预算首选。';
    }
    if (!gptPick) {
      return '说明：当前档位条件暂缺完全匹配的 GPT 规格，以上仅展示实际达标的可用选项。';
    }
    return '';
  }

  function selectQuizPicks(eligibleItems, normUse, prefId, targetLevel) {
    var scored = sortScoredQuizEntries(eligibleItems.map(function (item) {
      return { item: item, score: scoreQuizItem(item, normUse, prefId) };
    }));

    if (normUse === 'media') {
      return {
        picks: scored.slice(0, 2).map(function (x, idx) {
          return Object.assign({}, x.item, {
            _pickRole: idx === 0 ? 'primary' : 'secondary',
            _pickBrandBadge: idx === 0 ? '主推' : '备选'
          });
        }),
        notice: ''
      };
    }

    function topForBrand(brand) {
      for (var i = 0; i < scored.length; i++) {
        if (scored[i].item.brand === brand) return scored[i].item;
      }
      return null;
    }

    var gptPick = topForBrand('openai');
    var geminiPick = topForBrand('google');
    var claudeCandidate = topForBrand('anthropic');
    var claudePrefs = (claudeCandidate && claudeCandidate.quizTags && Array.isArray(claudeCandidate.quizTags.pref))
      ? claudeCandidate.quizTags.pref : [];
    var allowClaude = Boolean(claudeCandidate) && (prefId !== 'budget' || claudePrefs.indexOf('budget') !== -1 || (!gptPick && !geminiPick));
    var claudePick = allowClaude ? claudeCandidate : null;

    var picks = [];
    if (gptPick) {
      picks.push(Object.assign({}, gptPick, {
        _pickRole: 'primary',
        _pickBrandBadge: '主推 · GPT'
      }));
    }
    if (geminiPick) {
      picks.push(Object.assign({}, geminiPick, {
        _pickRole: 'primary',
        _pickBrandBadge: '主推 · Gemini'
      }));
    }
    if (claudePick) {
      picks.push(Object.assign({}, claudePick, {
        _pickRole: 'secondary',
        _pickBrandBadge: '次选 · Claude'
      }));
    }

    return {
      picks: picks,
      notice: buildQuizBrandNotice(normUse, prefId, targetLevel, gptPick, geminiPick, claudePick)
    };
  }

  function computeQuizMatches(useId, prefId, shift) {
    var all = getAllEffectiveItems();
    if (!all.length) return { picks: [], reason: '', notice: '', canLower: false, canHigher: false, currentLevel: 2 };

    var normUse = normalizeQuizUse(useId);
    var baseEligible = all.filter(function (it) {
      return isQuizItemEligible(it, normUse, prefId, null);
    });
    var baseSelected = selectQuizPicks(baseEligible, normUse, prefId, null);
    var baseLevel = baseSelected.picks[0] ? baseSelected.picks[0].tierLevel : (normUse === 'heavy' ? 3 : 2);
    var targetLevel = Math.max(1, Math.min(4, baseLevel + (shift || 0)));

    var finalSelected = baseSelected;
    if (shift && targetLevel !== baseLevel) {
      var shiftedEligible = all.filter(function (it) {
        return isQuizItemEligible(it, normUse, prefId, targetLevel);
      });
      if (shiftedEligible.length) {
        finalSelected = selectQuizPicks(shiftedEligible, normUse, prefId, targetLevel);
      }
    }

    var reasonKey = normUse + ':' + prefId;
    var baseReason = QUIZ_REASONS[reasonKey] || '按你的用法、规格与交付方式，以下档位最贴合。';
    if (shift > 0) baseReason = '已为你切到高一档（L' + targetLevel + '）：预算多一点，体验与额度再上一个台阶。';
    if (shift < 0) baseReason = '已为你切到低一档（L' + targetLevel + '）：预算更友好，先轻装上手。';

    var hasLower = [1, 2, 3, 4].some(function (lv) {
      return lv < targetLevel && all.some(function (it) {
        return isQuizItemEligible(it, normUse, prefId, lv);
      });
    });
    var hasHigher = [1, 2, 3, 4].some(function (lv) {
      return lv > targetLevel && all.some(function (it) {
        return isQuizItemEligible(it, normUse, prefId, lv);
      });
    });

    return {
      picks: finalSelected.picks,
      reason: baseReason,
      notice: finalSelected.notice || '',
      canLower: hasLower,
      canHigher: hasHigher,
      currentLevel: targetLevel
    };
  }

  /* 生成脱敏档位介绍文案（若价格已同步主站实时价则自动用最新价） */
  function buildCustomerQuote(item) {
    if (!item._priceSynced && item.quoteSnippet) return humanizeBoundary(item.quoteSnippet);
    return [
      '【' + item.name + '】' + formatPriceWithUnit(item) + '（' + item.officialTier + ' · ' + formatDailyText(item) + '）',
      '• 定位：' + item.oneLiner,
      '• 交付：' + item.delivery + ' ｜ 质保：' + item.warranty,
      '• 编程：' + item.codingTag,
      '• 边界说明：' + humanizeBoundary(item.boundary || '具体质保范围以订单确认为准。')
    ].join('\n');
  }

  /* 生成趣味回本战绩分享文案（严格脱敏） */
  function buildThermoShareText(item, hours) {
    var daily = getDailyCost(item);
    var hourly = daily / Math.max(0.5, hours);
    var officialCny = Number(item.officialCny || 0);
    var unit = getPeriodUnit(item);
    var compareLine = '';
    if (officialCny > 0 && item.price < officialCny) {
      var save = officialCny - item.price;
      compareLine = '比官网参考每' + unit + '省约 ¥' + save + '，';
    } else {
      compareLine = '免海外卡免折腾直用，';
    }
    return [
      '🎯 我的 AI 效率账单｜' + item.name,
      '• 每天只花 ' + formatDailyText(item) + '（' + getFunAnalogy(daily, item.funCompare) + '）',
      '• 按每天用 ' + hours + ' 小时算，每小时 AI 成本仅 ¥' + hourly.toFixed(2) + '！',
      '• ' + compareLine + item.delivery + ' · ' + item.warranty
    ].join('\n');
  }

  function buildCompareCopyText(items) {
    var lines = ['⚖️ AI 档位对比清单（共 ' + items.length + ' 档）'];
    items.forEach(function (it, i) {
      lines.push(
        (i + 1) + '. ' + it.name + '｜' + formatPriceWithUnit(it) + '（' + formatDailyText(it) + '）｜' +
        it.delivery + '｜' + it.warranty + '｜' + it.codingTag
      );
    });
    return lines.join('\n');
  }

  function invokeHostSelect(tierItem) {
    var cb = state.options && (state.options.onSelectProduct || state.options.onSelect);
    if (typeof cb === 'function') {
      var live = tierItem._liveMatch || matchLiveProduct(tierItem, state.apiProducts);
      cb(live || tierItem, tierItem);
      return true;
    }
    return false;
  }

  function handleBuyNow(item) {
    if (!item) return;
    closeModal();
    if (invokeHostSelect(item)) {
      return;
    }
    var live = item._liveMatch || matchLiveProduct(item, state.apiProducts);
    var targetId = live && live.id ? live.id : item.id;
    var isHttp = global.location && /^https?:$/i.test(global.location.protocol || '');
    if (isHttp) {
      var buyUrl = (state.options && state.options.buyUrl)
        ? state.options.buyUrl.replace('{id}', encodeURIComponent(targetId))
        : ('/?product=' + encodeURIComponent(targetId));
      global.location.href = buyUrl;
    } else {
      showToast('已选中「' + String(item.name || '').replace(/\s*⭐\s*$/, '') + '」，可点「复制介绍」发给客服下单');
    }
  }

  /* ==================== 渲染模板 ==================== */
  function renderHero() {
    if (state.options && state.options.showHeader === false) return '';
    var updated = state.data && state.data.updatedAt ? ' · 行情基准 ' + state.data.updatedAt : '';
    return (
      '<header class="abf-hero">' +
        '<div class="abf-hero-inner">' +
          '<div class="abf-hero-brand">' +
            '<div class="abf-hero-title-row">' +
              '<span class="abf-logo-pill">AI·BUFF 档位指南</span>' +
              '<h1 class="abf-hero-title">3秒看懂每个价位买哪档</h1>' +
            '</div>' +
            '<div class="abf-hero-sub">小杯到超大杯一眼分清 · 价格 / 交付 / 质保 / 编程边界全透明' + esc(updated) + '</div>' +
          '</div>' +
          '<div class="abf-hero-actions">' +
            '<button type="button" class="abf-hero-btn abf-hero-btn-gold" data-abf-action="open-picker">🎯 3秒测档</button>' +
            '<button type="button" class="abf-hero-btn abf-hero-btn-ghost" data-abf-action="open-compare">⚔️ 档位PK' +
              (state.compareIds.length ? ' (' + state.compareIds.length + ')' : '') +
            '</button>' +
          '</div>' +
        '</div>' +
      '</header>'
    );
  }

  function renderQuizInner(isModal) {
    var step = state.quizStep;
    var dots =
      '<div class="abf-quiz-steps">' +
        '<span class="abf-step-dot ' + (step === 1 ? 'active' : 'done') + '"></span>' +
        '<span class="abf-step-dot ' + (step === 2 ? 'active' : (step === 3 ? 'done' : '')) + '"></span>' +
        '<span>' + (step < 3 ? ('第 ' + step + '/2 步') : '匹配完成') + '</span>' +
      '</div>';

    var body = '';
    if (step === 1) {
      body =
        '<div class="abf-quiz-q"><span>① 你主要拿 AI 来干嘛？</span></div>' +
        '<div class="abf-quiz-grid-2">' +
          QUIZ_USES.map(function (u) {
            return (
              '<button type="button" class="abf-quiz-opt" data-abf-action="quiz-use" data-id="' + u.id + '">' +
                '<span class="abf-quiz-opt-main"><span>' + u.icon + '</span><span>' + esc(u.label) + '</span></span>' +
                '<span class="abf-quiz-opt-sub">' + esc(u.sub) + '</span>' +
              '</button>'
            );
          }).join('') +
        '</div>';
    } else if (step === 2) {
      var chosenUse = QUIZ_USES.filter(function (u) { return u.id === state.quizUse; })[0];
      body =
        '<div class="abf-quiz-q">' +
          '<span>② 你更看重什么？（已选：' + esc(chosenUse ? chosenUse.label : '') + '）</span>' +
          '<button type="button" class="abf-quiz-back" data-abf-action="quiz-back">← 重选</button>' +
        '</div>' +
        '<div class="abf-quiz-grid-3">' +
          QUIZ_PREFS.map(function (p) {
            return (
              '<button type="button" class="abf-quiz-opt" data-abf-action="quiz-pref" data-id="' + p.id + '">' +
                '<span class="abf-quiz-opt-main"><span>' + p.icon + '</span><span>' + esc(p.label) + '</span></span>' +
                '<span class="abf-quiz-opt-sub">' + esc(p.sub) + '</span>' +
              '</button>'
            );
          }).join('') +
        '</div>';
    } else {
      var res = computeQuizMatches(state.quizUse, state.quizPref, state.quizShift);
      var levelMap = getLevelMap();
      var picksHtml = res.picks.length
        ? res.picks.map(function (it, idx) {
            var lv = levelMap[it.tierLevel] || LEVEL_META_FALLBACK[it.tierLevel] || LEVEL_META_FALLBACK[2];
            var inPk = state.compareIds.indexOf(it.id) !== -1;
            var roleClass = it._pickRole === 'secondary' ? 'is-secondary' : (idx === 0 || it._pickRole === 'primary' ? 'is-primary' : '');
            var roleTagHtml = it._pickRole === 'secondary'
              ? '<span class="abf-secondary-tag">' + esc(it._pickBrandBadge || '次选') + '</span>'
              : (it._pickBrandBadge
                ? '<span class="abf-star-tag ' + (it.brand === 'google' ? 'is-gemini' : '') + '">' + esc(it._pickBrandBadge) + '</span>'
                : (idx === 0 ? '<span class="abf-star-tag">首选</span>' : ''));
            return (
              '<div class="abf-quiz-pick-card ' + roleClass + '">' +
                '<div class="abf-quiz-pick-head">' +
                  '<div class="abf-quiz-pick-title">' +
                    '<span class="abf-tier-chip" style="background:' + esc(lv.color) + '">' + esc(lv.code) + ' ' + esc(lv.cup) + '</span>' +
                    '<span class="abf-quiz-pick-name">' + esc(it.name) + '</span>' +
                    roleTagHtml +
                  '</div>' +
                  '<span class="abf-quiz-pick-price abf-tabular">' + esc(formatPriceWithUnit(it)) + '</span>' +
                '</div>' +
                '<div class="abf-quiz-pick-line">' + esc(it.oneLiner) + ' · ' + esc(formatDailyText(it)) + '</div>' +
                '<div class="abf-quiz-pick-foot">' +
                  '<div class="abf-tags-3">' +
                    '<span class="abf-tag abf-tag-delivery ' + (isOwnAccountItem(it) ? 'is-own' : '') + '">' + esc(it.delivery) + '</span>' +
                    '<span class="abf-tag ' + (isStableItem(it) ? 'abf-tag-warranty-stable' : 'abf-tag-warranty-entry') + '">' + esc(shortenWarranty(it.warranty)) + '</span>' +
                    '<span class="abf-tag ' + (it.codingSupport ? 'abf-tag-coding-yes' : 'abf-tag-coding-no') + '">' + esc(it.codingTag) + '</span>' +
                  '</div>' +
                  '<div style="display:flex;gap:5px;">' +
                    '<button type="button" class="abf-mini-btn abf-mini-btn-primary" data-abf-action="open-detail" data-id="' + esc(it.id) + '">看细节</button>' +
                    '<button type="button" class="abf-mini-btn ' + (inPk ? 'abf-mini-btn-gold' : '') + '" data-abf-action="toggle-compare" data-id="' + esc(it.id) + '">' + (inPk ? '✓ 已加PK' : '+ PK') + '</button>' +
                  '</div>' +
                '</div>' +
              '</div>'
            );
          }).join('')
        : '<div class="abf-empty"><div class="abf-empty-title">当前条件暂无匹配档位</div><div style="font-size:12px;">请点下方「重新测一次」调整需求或交付方式</div></div>';
      body =
        '<div class="abf-quiz-result">' +
          '<div class="abf-quiz-reason">' +
            '<span class="abf-quiz-reason-tag">选档结论</span>' +
            '<span>' + esc(res.reason) + '</span>' +
          '</div>' +
          (res.notice ? '<div class="abf-quiz-notice">' + esc(res.notice) + '</div>' : '') +
          '<div class="abf-quiz-picks">' +
            picksHtml +
          '</div>' +
          '<div class="abf-quiz-shift-bar">' +
            '<div class="abf-quiz-shift-group">' +
              '<button type="button" class="abf-mini-btn" data-abf-action="quiz-shift" data-delta="-1" ' + (!res.canLower ? 'disabled' : '') + '>⬇ 看看低一档</button>' +
              '<button type="button" class="abf-mini-btn" data-abf-action="quiz-shift" data-delta="1" ' + (!res.canHigher ? 'disabled' : '') + '>⬆ 看看高一档</button>' +
            '</div>' +
            '<button type="button" class="abf-mini-btn" data-abf-action="quiz-reset">↻ 重新测一次</button>' +
          '</div>' +
        '</div>';
    }

    if (isModal) {
      return (
        '<div class="abf-quiz-top">' +
          '<span class="abf-quiz-badge">🎯 2步极速选档</span>' +
          dots +
        '</div>' +
        body
      );
    }

    return (
      '<section class="abf-quiz-card" aria-label="3秒测测我该买哪档">' +
        '<div class="abf-quiz-top">' +
          '<div class="abf-sec-title-wrap">' +
            '<span class="abf-quiz-badge">🎯 3秒测档</span>' +
            '<h2 class="abf-sec-title">测测我该买哪档</h2>' +
          '</div>' +
          dots +
        '</div>' +
        body +
      '</section>'
    );
  }

  function renderLadderSection() {
    var allItems = state.data ? state.data.items : [];
    var brands = state.data ? state.data.brands : [];
    var brandMap = getBrandMap();
    var levelMap = getLevelMap();
    var filtered = getFilteredItems();

    var brandCounts = { all: allItems.length };
    allItems.forEach(function (it) {
      brandCounts[it.brand] = (brandCounts[it.brand] || 0) + 1;
    });

    var brandPills =
      '<button type="button" class="abf-brand-pill ' + (state.brand === 'all' ? 'active' : '') + '" data-abf-action="set-brand" data-brand="all">' +
        '<span>全部</span><span class="abf-brand-count abf-tabular">' + brandCounts.all + '</span>' +
      '</button>' +
      brands.map(function (b) {
        return (
          '<button type="button" class="abf-brand-pill ' + (state.brand === b.id ? 'active' : '') + '" data-abf-action="set-brand" data-brand="' + esc(b.id) + '">' +
            '<span class="abf-brand-dot" style="background:' + esc(b.color || '#2F74FF') + '"></span>' +
            '<span>' + esc(b.name) + '</span>' +
            '<span class="abf-brand-count abf-tabular">' + (brandCounts[b.id] || 0) + '</span>' +
          '</button>'
        );
      }).join('');

    var hasActiveFilter = state.brand !== 'all' || state.onlyStable || state.onlyCoding || state.onlyOwn;

    var filterBar =
      '<div class="abf-filter-panel">' +
        '<div class="abf-brand-rail">' + brandPills + '</div>' +
        '<div class="abf-toggle-row">' +
          '<div class="abf-toggles">' +
            '<button type="button" class="abf-toggle-chip ' + (state.onlyStable ? 'active' : '') + '" data-abf-action="toggle-filter" data-key="onlyStable">🛡️ 只看稳保(15-30天)</button>' +
            '<button type="button" class="abf-toggle-chip ' + (state.onlyCoding ? 'active' : '') + '" data-abf-action="toggle-filter" data-key="onlyCoding">💻 只看可写代码</button>' +
            '<button type="button" class="abf-toggle-chip ' + (state.onlyOwn ? 'active' : '') + '" data-abf-action="toggle-filter" data-key="onlyOwn">🔐 只看充自己号</button>' +
          '</div>' +
          '<div class="abf-result-meta abf-tabular">' +
            '<span>共 ' + filtered.length + ' 档</span>' +
            (hasActiveFilter ? '<button type="button" class="abf-reset-link" data-abf-action="reset-filters">重置</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>';

    var groupsHtml = '';
    if (!filtered.length) {
      groupsHtml =
        '<div class="abf-empty">' +
          '<div class="abf-empty-title">当前筛选条件暂无匹配档位</div>' +
          '<div style="font-size:12px;margin-bottom:10px;">试着取消一两个开关，就能看到更多高性价比档位</div>' +
          '<button type="button" class="abf-mini-btn abf-mini-btn-primary" data-abf-action="reset-filters">重置全部筛选</button>' +
        '</div>';
    } else {
      var levels = (state.data && state.data.tierLevels && state.data.tierLevels.length)
        ? state.data.tierLevels
        : [1, 2, 3, 4].map(function (n) { return LEVEL_META_FALLBACK[n]; });

      groupsHtml = '<div class="abf-ladder-groups">' + levels.map(function (lv) {
        var list = filtered
          .filter(function (it) { return Number(it.tierLevel) === Number(lv.level); })
          .sort(function (a, b) {
            // L1 尝鲜入门优先按低价升序（月付低门槛 ¥40/¥56/¥59 排在前，避免 ¥118/年 误导）
            if (Number(lv.level) === 1) {
              var aYear = isYearlyItem(a) ? 1 : 0;
              var bYear = isYearlyItem(b) ? 1 : 0;
              if (aYear !== bYear) return aYear - bYear;
              return Number(a.price) - Number(b.price);
            }
            if (Boolean(b.recommend) !== Boolean(a.recommend)) return b.recommend ? 1 : -1;
            return Number(a.price) - Number(b.price);
          });
        if (!list.length) return '';

        var cardsHtml = list.map(function (item) {
          var brand = brandMap[item.brand] || { name: '', color: '#64748B' };
          var lvMeta = levelMap[item.tierLevel] || lv;
          var inCompare = state.compareIds.indexOf(item.id) !== -1;
          var ownCls = isOwnAccountItem(item) ? 'is-own' : '';
          var warCls = isStableItem(item) ? 'abf-tag-warranty-stable' : 'abf-tag-warranty-entry';
          var codCls = item.codingSupport ? 'abf-tag-coding-yes' : 'abf-tag-coding-no';
          var cleanName = String(item.name || '').replace(/\s*⭐\s*$/, '');
          var live = item._liveMatch || matchLiveProduct(item, state.apiProducts);
          var stockLabel = formatStockStatus(live);
          var stockTag = stockLabel ? '<span class="abf-official-pill">' + esc(stockLabel) + '</span>' : '';
          var unitSuffix = formatPriceSuffix(item);

          return (
            '<article class="abf-card ' + (inCompare ? 'is-compared' : '') + '" data-abf-action="open-detail" data-id="' + esc(item.id) + '" role="button" tabindex="0">' +
              '<div class="abf-card-strip" style="background:' + esc(lvMeta.color) + '"></div>' +
              '<div class="abf-card-body">' +
                '<div class="abf-card-top">' +
                  '<div class="abf-card-id-col">' +
                    '<div class="abf-card-title-line">' +
                      '<span class="abf-tier-chip" style="background:' + esc(lvMeta.color) + '">' + esc(lvMeta.code) + '</span>' +
                      '<span class="abf-card-name">' + esc(cleanName) + '</span>' +
                      (item.recommend ? '<span class="abf-star-tag">⭐ 热门</span>' : '') +
                    '</div>' +
                    '<div class="abf-official-line">' +
                      '<span class="abf-brand-label" style="color:' + esc(brand.color) + '">' + esc(brand.name) + '</span>' +
                      '<span class="abf-official-pill">' + esc(item.officialTier) + '</span>' +
                      stockTag +
                    '</div>' +
                  '</div>' +
                  '<div class="abf-card-price-col abf-tabular">' +
                    '<div class="abf-price-main"><span class="abf-price-yen">¥</span>' + esc(formatPriceNum(item.price)) + (unitSuffix ? '<span class="abf-price-unit">' + esc(unitSuffix) + '</span>' : '') + '</div>' +
                    '<div class="abf-price-daily">' + esc(formatDailyText(item)) + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="abf-card-oneliner">' + esc(item.oneLiner) + '</div>' +
                '<div class="abf-card-footer">' +
                  '<div class="abf-tags-3">' +
                    '<span class="abf-tag abf-tag-delivery ' + ownCls + '">' + esc(item.delivery) + '</span>' +
                    '<span class="abf-tag ' + warCls + '">' + esc(shortenWarranty(item.warranty)) + '</span>' +
                    '<span class="abf-tag ' + codCls + '">' + esc(item.codingTag) + '</span>' +
                  '</div>' +
                  '<button type="button" class="abf-pk-chip ' + (inCompare ? 'active' : '') + '" data-abf-action="toggle-compare" data-id="' + esc(item.id) + '" aria-label="加入对比">' +
                    (inCompare ? '✓ PK' : '+ PK') +
                  '</button>' +
                '</div>' +
              '</div>' +
            '</article>'
          );
        }).join('');

        return (
          '<div class="abf-tier-group" data-level="' + lv.level + '">' +
            '<div class="abf-group-head">' +
              '<div class="abf-group-left">' +
                '<span class="abf-level-pill" style="background:' + esc(lv.color) + '">' + esc(lv.code) + ' ' + esc(lv.label) + '</span>' +
                '<span class="abf-group-cup">' + esc(lv.cup) + '</span>' +
                (Number(lv.level) === 2 ? '<span class="abf-group-rec">最推荐</span>' : '') +
                '<span class="abf-group-tagline">' + esc(lv.tagline) + '</span>' +
              '</div>' +
              '<span class="abf-group-count abf-tabular">' + list.length + ' 款</span>' +
            '</div>' +
            '<div class="abf-card-grid">' + cardsHtml + '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }

    return (
      '<section class="abf-section abf-section-plain" aria-label="价格档位天梯">' +
        '<div class="abf-sec-head abf-sec-head-plain">' +
          '<div class="abf-sec-title-wrap">' +
            '<span class="abf-sec-dot"></span>' +
            '<h2 class="abf-sec-title">一眼看懂 · 价格档位天梯</h2>' +
          '</div>' +
          '<span class="abf-sec-hint">点卡片看上下档差价</span>' +
        '</div>' +
        filterBar +
        '<div style="height:10px"></div>' +
        groupsHtml +
      '</section>'
    );
  }

  function renderThermoSection() {
    var items = getAllEffectiveItems();
    if (!items.length) return '';
    var item = findItem(state.thermoItemId) || items.filter(function (i) { return i.recommend; })[0] || items[0];
    state.thermoItemId = item.id;

    var daily = getDailyCost(item);
    var hours = state.hoursPerDay;
    var hourly = daily / Math.max(0.5, hours);
    var officialCny = Number(item.officialCny || 0);
    var unit = getPeriodUnit(item);
    var hasSavings = officialCny > 0 && Number(item.price) < officialCny;
    var saveYuan = hasSavings ? Math.round(officialCny - Number(item.price)) : 0;
    var savePct = hasSavings ? Math.round((saveYuan / officialCny) * 100) : 0;

    var heatPct = hasSavings
      ? Math.max(22, Math.min(96, savePct + 12))
      : Math.max(35, Math.min(88, Math.round(92 - Math.min(60, hourly * 14))));

    var hourlyRank = hourly <= 0.5
      ? '🏆 打工回本王'
      : (hourly <= 1.5 ? '🔥 超值效率档' : (hourly <= 4 ? '⚡ 高效生产力' : '💎 专业满血档'));

    var optionsHtml = items.map(function (it) {
      return '<option value="' + esc(it.id) + '" ' + (it.id === item.id ? 'selected' : '') + '>' +
        esc(it.name) + '（¥' + esc(formatPriceNum(it.price)) + '/' + getPeriodUnit(it) + '）</option>';
    }).join('');

    var compareBox = hasSavings
      ? (
        '<div class="abf-thermo-label">对比官方参考（¥' + esc(officialCny) + '/' + unit + '）</div>' +
        '<div class="abf-thermo-val is-green abf-tabular">省 ¥' + saveYuan + ' <span style="font-size:12px;">(-' + savePct + '%)</span></div>' +
        '<div class="abf-thermo-fun">每' + unit + '立省 ' + savePct + '% 预算</div>'
      )
      : (
        '<div class="abf-thermo-label">对比官方参考（' + (officialCny > 0 ? '¥' + esc(officialCny) + '/' + unit : esc(item.officialTier)) + '）</div>' +
        '<div class="abf-thermo-val is-blue">免海外卡 · 免折腾直用</div>' +
        '<div class="abf-thermo-fun">省去外币卡与风控折腾成本</div>'
      );

    return (
      '<section class="abf-thermo-wrap" id="abf-thermo-section" aria-label="AI回本省钱温度计">' +
        '<div class="abf-thermo-head">' +
          '<div class="abf-thermo-title"><span>🌡️</span><span>AI 回本 / 省钱温度计</span></div>' +
          '<select class="abf-thermo-select" data-abf-action="thermo-select" aria-label="选择要测算的档位">' +
            optionsHtml +
          '</select>' +
        '</div>' +
        '<div class="abf-thermo-metrics">' +
          '<div class="abf-thermo-box">' +
            '<div class="abf-thermo-label">折合每日成本</div>' +
            '<div class="abf-thermo-val abf-tabular">¥' + (daily < 1 ? daily.toFixed(2) : daily.toFixed(1)) + '<span style="font-size:12px;font-weight:600;color:#CBD5E1;">/天</span></div>' +
            '<div class="abf-thermo-fun">' + esc(getFunAnalogy(daily, item.funCompare)) + '</div>' +
          '</div>' +
          '<div class="abf-thermo-box">' + compareBox + '</div>' +
        '</div>' +
        '<div class="abf-gauge-block">' +
          '<div class="abf-gauge-top">' +
            '<span>' + (hasSavings ? '省钱热度指数' : '省心直用指数') + ' · ' + esc(hourlyRank) + '</span>' +
            '<span class="abf-gauge-pct abf-tabular">' + heatPct + '°C</span>' +
          '</div>' +
          '<div class="abf-gauge-track">' +
            '<div class="abf-gauge-fill" style="width:' + heatPct + '%"></div>' +
          '</div>' +
        '</div>' +
        '<div class="abf-slider-row">' +
          '<div class="abf-slider-head">' +
            '<span>我每天大概用 AI：<strong class="abf-slider-highlight abf-tabular">' + hours + ' 小时</strong></span>' +
            '<span style="font-size:11.5px;color:#9FB0C8;">拖动滑块实时算账</span>' +
          '</div>' +
          '<input type="range" class="abf-range" min="0.5" max="8" step="0.5" value="' + hours + '" data-abf-action="thermo-hours" aria-label="每天使用AI小时数" />' +
        '</div>' +
        '<div class="abf-thermo-foot">' +
          '<div class="abf-hourly-pill abf-tabular">⏱️ 每小时 AI 成本仅 <strong>¥' + hourly.toFixed(2) + '</strong></div>' +
          '<button type="button" class="abf-share-btn" data-abf-action="copy-thermo">📋 复制趣味战绩文案</button>' +
        '</div>' +
      '</section>'
    );
  }

  function renderFlipSection() {
    var cards = (state.data && state.data.flipCards && state.data.flipCards.length)
      ? state.data.flipCards
      : [
          { id: 'delivery', front: '现成号 vs 充自己号', badge: '交付区别', back: '现成号=给你新号直接登，便宜；充自己号=留聊天记录，更稳。' },
          { id: 'warranty', front: '仅首登 vs 保30天', badge: '质保区别', back: '仅首登=只包登上去，便宜试水；保15/30天=期内掉订包补，省心。' },
          { id: 'coding', front: '纯聊天 vs 可写代码', badge: '功能区别', back: '日常问答选普通档就行；要用 Codex / 反重力写代码，认准绿色编程标。' }
        ];

    return (
      '<section class="abf-section abf-section-plain" aria-label="买前不踩坑3张翻牌卡">' +
        '<div class="abf-sec-head abf-sec-head-plain">' +
          '<div class="abf-sec-title-wrap">' +
            '<span class="abf-sec-dot" style="background:var(--abf-blue)"></span>' +
            '<h2 class="abf-sec-title">买前不踩坑 · 3 张秒懂翻牌卡</h2>' +
          '</div>' +
          '<span class="abf-sec-hint">点卡片 3D 翻面看大白话</span>' +
        '</div>' +
        '<div class="abf-flip-grid">' +
          cards.slice(0, 3).map(function (c) {
            var flipped = Boolean(state.flipped[c.id]);
            var icon = FLIP_ICONS[c.id] || '💡';
            return (
              '<button type="button" class="abf-flip-card ' + (flipped ? 'is-flipped' : '') + '" data-abf-action="flip-card" data-id="' + esc(c.id) + '" aria-pressed="' + (flipped ? 'true' : 'false') + '">' +
                '<div class="abf-flip-inner">' +
                  '<div class="abf-flip-face abf-flip-front">' +
                    '<span class="abf-flip-badge">' + esc(c.badge || '行话速懂') + '</span>' +
                    '<div class="abf-flip-icon">' + icon + '</div>' +
                    '<div class="abf-flip-title">' + esc(c.front) + '</div>' +
                    '<div class="abf-flip-cue">点我翻面 ↻</div>' +
                  '</div>' +
                  '<div class="abf-flip-face abf-flip-back">' +
                    '<div class="abf-flip-back-top"><span>' + esc(c.badge || '秒懂结论') + '</span><span>✓</span></div>' +
                    '<div class="abf-flip-back-text">' + esc(c.back) + '</div>' +
                    '<div class="abf-flip-back-cue">点击翻回 ↺</div>' +
                  '</div>' +
                '</div>' +
              '</button>'
            );
          }).join('') +
        '</div>' +
      '</section>'
    );
  }

  /* 紧凑嵌入模式（主站 #marketBeginnerMount）：不挤占首屏，点开即玩 */
  function renderEmbeddedShell() {
    var tab = state.embedTab;
    var tabDefs = [
      { id: 'quiz', label: '🎯 3秒测档' },
      { id: 'ladder', label: '📶 档位天梯' },
      { id: 'flip', label: '🃏 3张避坑卡' },
      { id: 'thermo', label: '🌡️ 回本算账' }
    ];

    var panelHtml = '';
    if (tab === 'quiz') panelHtml = renderQuizInner(false);
    else if (tab === 'ladder') panelHtml = renderLadderSection();
    else if (tab === 'flip') panelHtml = renderFlipSection();
    else if (tab === 'thermo') panelHtml = renderThermoSection();

    return (
      '<div class="abf-embed-shell">' +
        '<div class="abf-embed-bar">' +
          '<div class="abf-embed-lead">' +
            '<span class="abf-embed-badge">小白3秒懂</span>' +
            '<span class="abf-embed-title">不知道买哪档？点一下秒匹配</span>' +
          '</div>' +
          (tab !== 'none'
            ? '<button type="button" class="abf-embed-toggle" data-abf-action="embed-tab" data-tab="none">收起 ▲</button>'
            : '<button type="button" class="abf-embed-toggle" data-abf-action="open-compare">⚔️ PK' + (state.compareIds.length ? '(' + state.compareIds.length + ')' : '') + '</button>') +
        '</div>' +
        '<div class="abf-embed-tabs">' +
          tabDefs.map(function (t) {
            return '<button type="button" class="abf-embed-tab ' + (tab === t.id ? 'active' : '') + '" data-abf-action="embed-tab" data-tab="' + t.id + '">' + t.label + '</button>';
          }).join('') +
          '<button type="button" class="abf-embed-tab" data-abf-action="open-compare">⚔️ 档位PK' + (state.compareIds.length ? ' (' + state.compareIds.length + ')' : '') + '</button>' +
        '</div>' +
        (panelHtml ? '<div class="abf-embed-body">' + panelHtml + '</div>' : '') +
      '</div>'
    );
  }

  function renderCompareDock() {
    if (!els.dock) {
      els.dock = document.createElement('div');
      els.dock.className = 'abf-compare-dock';
      els.dock.addEventListener('click', handleEvent);
      document.body.appendChild(els.dock);
    }

    var selected = state.compareIds.map(findItem).filter(Boolean);
    if (!selected.length) {
      els.dock.classList.remove('is-visible');
      els.dock.innerHTML = '';
      return;
    }

    els.dock.classList.add('is-visible');
    els.dock.innerHTML =
      '<div class="abf-dock-chips">' +
        selected.map(function (it) {
          return (
            '<span class="abf-dock-chip">' +
              '<span>' + esc(String(it.name || '').replace(/\s*⭐\s*$/, '')) + ' ' + esc(formatPriceWithUnit(it)) + '</span>' +
              '<button type="button" class="abf-dock-chip-rm" data-abf-action="toggle-compare" data-id="' + esc(it.id) + '" aria-label="移除">×</button>' +
            '</span>'
          );
        }).join('') +
      '</div>' +
      '<div class="abf-dock-actions">' +
        '<button type="button" class="abf-dock-clear" data-abf-action="clear-compare">清空</button>' +
        '<button type="button" class="abf-dock-go" data-abf-action="open-compare">⚔️ 一键 PK (' + selected.length + '/3)</button>' +
      '</div>';
  }

  function ensureModalBackdrop() {
    if (!els.modalBackdrop) {
      els.modalBackdrop = document.createElement('div');
      els.modalBackdrop.className = 'abf-modal-backdrop';
      els.modalBackdrop.addEventListener('click', function (e) {
        if (e.target === els.modalBackdrop) {
          closeModal();
          return;
        }
        handleEvent(e);
      });
      document.body.appendChild(els.modalBackdrop);
    }
    return els.modalBackdrop;
  }

  function renderModal() {
    var backdrop = ensureModalBackdrop();
    if (!state.activeModal) {
      backdrop.classList.remove('is-open');
      backdrop.innerHTML = '';
      return;
    }

    var title = '';
    var bodyHtml = '';

    if (state.activeModal === 'detail') {
      var item = findItem(state.detailItemId);
      if (!item) {
        closeModal();
        return;
      }
      var levelMap = getLevelMap();
      var lv = levelMap[item.tierLevel] || LEVEL_META_FALLBACK[item.tierLevel] || LEVEL_META_FALLBACK[2];
      var diffs = getAdjacentDiff(item);
      var inPk = state.compareIds.indexOf(item.id) !== -1;

      title = '档位速查 · 差价与边界';
      bodyHtml =
        '<div class="abf-detail-hero">' +
          '<div style="min-width:0;">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
              '<span class="abf-tier-chip" style="background:' + esc(lv.color) + '">' + esc(lv.code) + ' ' + esc(lv.label) + '（' + esc(lv.cup) + '）</span>' +
              '<span style="font-size:11px;color:#CBD5E1;">' + esc(item.officialTier) + '</span>' +
            '</div>' +
            '<div class="abf-detail-name">' + esc(item.name) + '</div>' +
            '<div class="abf-detail-one">' + esc(item.oneLiner) + '</div>' +
          '</div>' +
          '<div class="abf-detail-price abf-tabular">' +
            '<div class="abf-detail-price-num">' + esc(formatPriceWithUnit(item)) + '</div>' +
            '<div class="abf-detail-price-sub">' + esc(formatDailyText(item)) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="abf-tags-3">' +
          '<span class="abf-tag abf-tag-delivery ' + (isOwnAccountItem(item) ? 'is-own' : '') + '">交付：' + esc(item.delivery) + '</span>' +
          '<span class="abf-tag ' + (isStableItem(item) ? 'abf-tag-warranty-stable' : 'abf-tag-warranty-entry') + '">质保：' + esc(item.warranty) + '</span>' +
          '<span class="abf-tag ' + (item.codingSupport ? 'abf-tag-coding-yes' : 'abf-tag-coding-no') + '">' + esc(item.codingTag) + '</span>' +
        '</div>' +
        '<div class="abf-diff-box">' +
          '<div class="abf-box-label">🔍 这档跟上一档 / 下一档差在哪？</div>' +
          diffs.map(function (d) {
            return (
              '<div class="abf-diff-item">' +
                '<span class="abf-diff-arrow ' + (d.dir === 'down' ? 'is-down' : 'is-up') + '">' + esc(d.tag) + '</span>' +
                '<span>' + esc(d.text) + '</span>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
        '<div class="abf-redline-box">' +
          '<div class="abf-redline-title">⚠️ 质保与使用红线（买前看清）</div>' +
          '<div class="abf-redline-text">' + esc(humanizeBoundary(item.boundary || (item.warranty + '；' + item.codingTag))) + '</div>' +
        '</div>' +
        '<div class="abf-detail-actions">' +
          '<button type="button" class="abf-btn-lg abf-btn-gold abf-btn-full" data-abf-action="buy-now" data-id="' + esc(item.id) + '">🛒 立即买这档</button>' +
          '<button type="button" class="abf-btn-lg abf-btn-navy" data-abf-action="toggle-compare" data-id="' + esc(item.id) + '">' + (inPk ? '✓ 已在对比 (' + state.compareIds.length + '/3)' : '⚖️ 加入对比 (' + state.compareIds.length + '/3)') + '</button>' +
          '<button type="button" class="abf-btn-lg abf-btn-outline" data-abf-action="jump-thermo" data-id="' + esc(item.id) + '">🌡️ 算回本温度计</button>' +
        '</div>' +
        '<div style="display:flex;justify-content:flex-end;">' +
          '<button type="button" class="abf-mini-btn" data-abf-action="copy-quote" data-id="' + esc(item.id) + '">📋 复制介绍</button>' +
        '</div>';
    } else if (state.activeModal === 'picker') {
      title = '3 秒测测我该买哪档';
      bodyHtml = renderQuizInner(true);
    } else if (state.activeModal === 'compare') {
      var list = state.compareIds.map(findItem).filter(Boolean);
      var levelMap2 = getLevelMap();
      var minPrice = list.length ? Math.min.apply(null, list.map(function (i) { return Number(i.price); })) : 0;

      title = '多档位横排 PK（' + list.length + '/3）';
      if (list.length < 2) {
        bodyHtml =
          '<div class="abf-empty">' +
            '<div class="abf-empty-title">再选 1 档就能同屏 PK</div>' +
            '<div style="font-size:12px;margin-bottom:10px;">在天梯卡片右下角点「+ PK」，最多可同时对比 3 个档位</div>' +
            '<button type="button" class="abf-mini-btn abf-mini-btn-primary" data-abf-action="autofill-compare">一键填入热门 3 档对比</button>' +
          '</div>';
      } else {
        bodyHtml =
          '<div class="abf-pk-table-wrap">' +
            '<table class="abf-pk-table">' +
              '<thead><tr>' +
                '<th class="abf-pk-label-col">对比项</th>' +
                list.map(function (it) {
                  var lv = levelMap2[it.tierLevel] || LEVEL_META_FALLBACK[it.tierLevel] || LEVEL_META_FALLBACK[2];
                  return (
                    '<th class="abf-pk-th">' +
                      '<span class="abf-tier-chip" style="background:' + esc(lv.color) + '">' + esc(lv.code) + ' ' + esc(lv.cup) + '</span>' +
                      '<div class="abf-pk-th-name">' + esc(String(it.name || '').replace(/\s*⭐\s*$/, '')) + '</div>' +
                      '<button type="button" class="abf-pk-th-rm" data-abf-action="toggle-compare" data-id="' + esc(it.id) + '" aria-label="移出对比">×</button>' +
                    '</th>'
                  );
                }).join('') +
              '</tr></thead>' +
              '<tbody>' +
                '<tr><td class="abf-pk-label-col">售价</td>' +
                  list.map(function (it) {
                    var isLowest = Number(it.price) === minPrice;
                    return '<td class="abf-tabular"><div class="abf-pk-price">' + esc(formatPriceWithUnit(it)) + '</div>' +
                      (isLowest ? '<span class="abf-pk-best">价格最低</span>' : '') + '</td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">每天成本</td>' +
                  list.map(function (it) {
                    return '<td class="abf-tabular">' + esc(formatDailyText(it)) + '<div style="font-size:10.5px;color:#64748B;margin-top:2px;">' + esc(it.officialTier) + '</div></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">交付方式</td>' +
                  list.map(function (it) {
                    return '<td><span class="abf-tag abf-tag-delivery ' + (isOwnAccountItem(it) ? 'is-own' : '') + '">' + esc(it.delivery) + '</span></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">质保边界</td>' +
                  list.map(function (it) {
                    return '<td><span class="abf-tag ' + (isStableItem(it) ? 'abf-tag-warranty-stable' : 'abf-tag-warranty-entry') + '">' + esc(it.warranty) + '</span></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">编程支持</td>' +
                  list.map(function (it) {
                    return '<td><span class="abf-tag ' + (it.codingSupport ? 'abf-tag-coding-yes' : 'abf-tag-coding-no') + '">' + (it.codingSupport ? '✅ ' : '— ') + esc(it.codingTag) + '</span></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">一句话定位</td>' +
                  list.map(function (it) {
                    return '<td style="font-weight:600;color:#1E293B;">' + esc(it.oneLiner) + '</td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">边界差异</td>' +
                  list.map(function (it) {
                    return '<td class="abf-pk-boundary">' + esc(compactBoundaryForPK(it.boundary || '无额外限制')) + '</td>';
                  }).join('') +
                '</tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="abf-detail-actions">' +
            '<button type="button" class="abf-btn-lg abf-btn-gold" data-abf-action="copy-compare">📋 复制对比清单</button>' +
            '<button type="button" class="abf-btn-lg abf-btn-outline" data-abf-action="clear-compare">清空重选</button>' +
          '</div>';
      }
    }

    backdrop.classList.add('is-open');
    backdrop.innerHTML =
      '<div class="abf-modal-sheet" role="dialog" aria-modal="true">' +
        '<div class="abf-modal-handle"></div>' +
        '<div class="abf-modal-head">' +
          '<h3 class="abf-modal-title">' + esc(title) + '</h3>' +
          '<button type="button" class="abf-modal-close" data-abf-action="close-modal" aria-label="关闭">×</button>' +
        '</div>' +
        '<div class="abf-modal-body">' + bodyHtml + '</div>' +
      '</div>';
  }

  function renderAll() {
    if (!els.root || !state.data) return;
    if (state.mode === 'embedded') {
      els.root.classList.add('is-embedded');
      els.root.innerHTML = renderEmbeddedShell();
    } else {
      els.root.classList.remove('is-embedded');
      els.root.innerHTML =
        renderHero() +
        '<div class="abf-container">' +
          renderQuizInner(false) +
          renderLadderSection() +
          renderThermoSection() +
          renderFlipSection() +
        '</div>';
    }

    renderCompareDock();
    if (state.activeModal) {
      renderModal();
    }
  }

  /* ==================== 交互事件统一代理 ==================== */
  function closeModal() {
    state.activeModal = null;
    if (els.modalBackdrop) {
      els.modalBackdrop.classList.remove('is-open');
      els.modalBackdrop.innerHTML = '';
    }
  }

  function toggleCompare(id) {
    var idx = state.compareIds.indexOf(id);
    if (idx !== -1) {
      state.compareIds.splice(idx, 1);
      showToast('已移出 PK 对比栏');
    } else {
      if (state.compareIds.length >= 3) {
        showToast('最多同时对比 3 个档位，请先移除 1 个');
        return;
      }
      state.compareIds.push(id);
      showToast('已加入 PK 对比（' + state.compareIds.length + '/3）');
    }
    renderAll();
  }

  function autofillCompare() {
    if (!state.data || !state.data.items.length) return;
    var items = state.data.items;
    var picks = [];
    [1, 2, 3].forEach(function (lv) {
      var found = items.filter(function (i) { return i.tierLevel === lv && i.recommend; })[0]
        || items.filter(function (i) { return i.tierLevel === lv; })[0];
      if (found && picks.indexOf(found.id) === -1) picks.push(found.id);
    });
    for (var i = 0; i < items.length && picks.length < 3; i++) {
      if (picks.indexOf(items[i].id) === -1) picks.push(items[i].id);
    }
    state.compareIds = picks.slice(0, 3);
  }

  function handleEvent(e) {
    var target = e.target.closest('[data-abf-action]');
    if (!target) return;

    var action = target.getAttribute('data-abf-action');
    var id = target.getAttribute('data-id') || '';

    if (action === 'toggle-compare') {
      e.stopPropagation();
      toggleCompare(id);
      return;
    }

    switch (action) {
      case 'embed-tab': {
        var nextTab = target.getAttribute('data-tab') || 'none';
        state.embedTab = (state.embedTab === nextTab) ? 'none' : nextTab;
        renderAll();
        break;
      }

      case 'set-brand':
        state.brand = target.getAttribute('data-brand') || 'all';
        renderAll();
        break;

      case 'toggle-filter': {
        var key = target.getAttribute('data-key');
        if (key === 'onlyStable' || key === 'onlyCoding' || key === 'onlyOwn') {
          state[key] = !state[key];
          renderAll();
        }
        break;
      }

      case 'reset-filters':
        state.brand = 'all';
        state.onlyStable = false;
        state.onlyCoding = false;
        state.onlyOwn = false;
        renderAll();
        break;

      case 'open-detail': {
        var detailItem = findItem(id);
        if (detailItem && state.options && state.options.directSelect && invokeHostSelect(detailItem)) {
          return;
        }
        state.detailItemId = id;
        state.activeModal = 'detail';
        renderModal();
        break;
      }

      case 'buy-now':
      case 'host-select': {
        handleBuyNow(findItem(id));
        break;
      }

      case 'close-modal':
        closeModal();
        break;

      case 'open-picker':
        state.activeModal = 'picker';
        renderModal();
        break;

      case 'open-compare':
        if (state.compareIds.length < 2) {
          autofillCompare();
          renderAll();
        }
        state.activeModal = 'compare';
        renderModal();
        break;

      case 'autofill-compare':
        autofillCompare();
        renderAll();
        renderModal();
        break;

      case 'clear-compare':
        state.compareIds = [];
        if (state.activeModal === 'compare') closeModal();
        renderAll();
        showToast('已清空对比栏');
        break;

      case 'quiz-use':
        state.quizUse = id;
        state.quizStep = 2;
        state.quizShift = 0;
        renderAll();
        break;

      case 'quiz-pref':
        state.quizPref = id;
        state.quizStep = 3;
        state.quizShift = 0;
        renderAll();
        break;

      case 'quiz-back':
        state.quizStep = 1;
        state.quizShift = 0;
        renderAll();
        break;

      case 'quiz-shift': {
        var delta = Number(target.getAttribute('data-delta') || 0);
        state.quizShift += delta;
        renderAll();
        break;
      }

      case 'quiz-reset':
        state.quizStep = 1;
        state.quizUse = '';
        state.quizPref = '';
        state.quizShift = 0;
        renderAll();
        break;

      case 'flip-card':
        state.flipped[id] = !state.flipped[id];
        renderAll();
        break;

      case 'copy-quote': {
        var quoteItem = findItem(id);
        if (!quoteItem) return;
        copyToClipboard(buildCustomerQuote(quoteItem), function (ok) {
          showToast(ok ? '✅ 已复制档位介绍，可发给朋友或客服' : '复制失败，请手动复制');
        });
        break;
      }

      case 'copy-thermo': {
        var thermoItem = findItem(state.thermoItemId);
        if (!thermoItem) return;
        copyToClipboard(buildThermoShareText(thermoItem, state.hoursPerDay), function (ok) {
          showToast(ok ? '🎉 已复制趣味战绩文案，快去发朋友圈/群里晒吧' : '复制失败，请手动复制');
        });
        break;
      }

      case 'copy-compare': {
        var cmpItems = state.compareIds.map(findItem).filter(Boolean);
        if (!cmpItems.length) return;
        copyToClipboard(buildCompareCopyText(cmpItems), function (ok) {
          showToast(ok ? '✅ 已复制对比清单，可直接发客户/朋友' : '复制失败，请手动复制');
        });
        break;
      }

      case 'jump-thermo': {
        state.thermoItemId = id;
        closeModal();
        if (state.mode === 'embedded') {
          state.embedTab = 'thermo';
        }
        renderAll();
        var sec = els.root ? els.root.querySelector('#abf-thermo-section') : null;
        if (sec && typeof sec.scrollIntoView === 'function') {
          sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        showToast('已载入回本温度计');
        break;
      }
    }
  }

  function handleInputChange(e) {
    var target = e.target;
    if (!target || !target.getAttribute) return;
    var action = target.getAttribute('data-abf-action');
    if (action === 'thermo-select') {
      state.thermoItemId = target.value;
      renderAll();
    } else if (action === 'thermo-hours') {
      state.hoursPerDay = Number(target.value) || 2;
      var thermoSec = els.root ? els.root.querySelector('#abf-thermo-section') : null;
      if (thermoSec) {
        var item = findItem(state.thermoItemId);
        if (item) {
          var daily = getDailyCost(item);
          var hourly = daily / Math.max(0.5, state.hoursPerDay);
          var strong = thermoSec.querySelector('.abf-slider-highlight');
          var pill = thermoSec.querySelector('.abf-hourly-pill');
          if (strong) strong.textContent = state.hoursPerDay + ' 小时';
          if (pill) pill.innerHTML = '⏱️ 每小时 AI 成本仅 <strong>¥' + hourly.toFixed(2) + '</strong>';
        }
      }
    }
  }

  function handleKeydown(e) {
    if (e.key === 'Escape' && state.activeModal) {
      closeModal();
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('abf-card')) {
      e.preventDefault();
      var cardId = e.target.getAttribute('data-id');
      if (cardId) {
        state.detailItemId = cardId;
        state.activeModal = 'detail';
        renderModal();
      }
    }
  }

  /* ==================== 数据加载（兼容 HTTP 与 file:// 零报错） ==================== */
  function loadData(options) {
    if (options && options.data) {
      return Promise.resolve(normalizeData(options.data));
    }

    var inlineFallback = global.__AIBUFF_TIER_DATA__ ? normalizeData(global.__AIBUFF_TIER_DATA__) : null;
    var isFileProtocol = global.location && global.location.protocol === 'file:';

    if (isFileProtocol && inlineFallback) {
      return Promise.resolve(inlineFallback);
    }

    var url = (options && options.dataUrl) || './tier_guide_data.json';
    if (typeof fetch === 'function') {
      return fetch(url, { cache: 'no-cache' })
        .then(function (resp) {
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          return resp.json();
        })
        .then(function (json) {
          return normalizeData(json);
        })
        .catch(function () {
          return inlineFallback || normalizeData({});
        });
    }

    return Promise.resolve(inlineFallback || normalizeData({}));
  }

  function loadApiProducts(options) {
    if (options && Array.isArray(options.apiProducts)) {
      return Promise.resolve(options.apiProducts);
    }
    var isFileProtocol = global.location && global.location.protocol === 'file:';
    if (options && options.apiUrl && !isFileProtocol && typeof fetch === 'function') {
      return fetch(options.apiUrl, { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { return j && Array.isArray(j.items) ? j.items : []; })
        .catch(function () { return []; });
    }
    return Promise.resolve([]);
  }

  /* ==================== 公开全局 API ==================== */
  var AIBuffFunWidgets = {
    mount: function (container, options) {
      var host = typeof container === 'string' ? document.querySelector(container) : container;
      if (!host) {
        return Promise.reject(new Error('AIBuffFunWidgets.mount: container not found'));
      }
      state.container = host;
      state.options = options || {};
      state.mode = state.options.mode === 'embedded' ? 'embedded' : 'full';
      state.embedTab = state.options.defaultEmbedTab || 'none';
      if (state.options.defaultBrand) {
        state.brand = state.options.defaultBrand;
      }

      if (!els.root) {
        els.root = document.createElement('div');
        els.root.className = 'abf-root';
        els.root.addEventListener('click', handleEvent);
        els.root.addEventListener('input', handleInputChange);
        els.root.addEventListener('change', handleInputChange);
        document.addEventListener('keydown', handleKeydown);
      }

      host.innerHTML = '';
      host.appendChild(els.root);

      return Promise.all([loadData(state.options), loadApiProducts(state.options)]).then(function (pair) {
        var data = pair[0];
        var apiItems = pair[1];
        state.data = data;
        state.apiProducts = apiItems;
        if (!state.thermoItemId && data.items.length) {
          var rec = data.items.filter(function (i) { return i.recommend; })[0];
          state.thermoItemId = rec ? rec.id : data.items[0].id;
        }
        renderAll();
        return AIBuffFunWidgets;
      });
    },

    getData: function () {
      return state.data ? JSON.parse(JSON.stringify(state.data)) : null;
    },

    openPicker: function () {
      state.activeModal = 'picker';
      renderModal();
    },

    openCompare: function (ids) {
      if (Array.isArray(ids) && ids.length) {
        state.compareIds = ids.slice(0, 3);
        renderAll();
      } else if (state.compareIds.length < 2) {
        autofillCompare();
        renderAll();
      }
      state.activeModal = 'compare';
      renderModal();
    }
  };

  global.AIBuffFunWidgets = AIBuffFunWidgets;
})(window);
