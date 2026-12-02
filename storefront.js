/**
 * DEEPSENSE - CLIENT STOREFRONT APPLICATION
 * Store ID: 207573
 * SellAuth API Integration & Interactive UI Engine
 */

(function () {
  'use strict';

  // Application State
  const state = {
    products: [],
    selectedCategory: 'ALL',
    searchQuery: '',
    cart: JSON.parse(localStorage.getItem('deepsense_cart') || '[]'),
    appliedCoupon: null,
    discountRate: 0,
    servicesStatus: []
  };

  // Shared server-backed catalog. Only the owner can write to it.
  // Visitors read the same data from /api/store, so changes show for everyone.
  const sharedState = {
    products: null,
    payments: null,
    keys: {},
    recentPurchases: [],
    adventRewards: [],
    grants: [],
    updatedAt: null
  };

  // Kept in memory only - never persisted in localStorage or sessionStorage.
  let ownerPassword = '';

  const DISCORD_URL = 'https://discord.gg/deepsense';

  // Only store credit (added by the owner) skips the Discord ticket. Card
  // payments now buy Eneba gift cards and confirm in Discord. Keep in sync
  // with the server-side check in lib/store.js.
  const INSTANT_GATEWAY_IDS = new Set(['BALANCE', 'CUSTOMER_BALANCE', 'STORE_BALANCE']);
  const INSTANT_GATEWAY_WORDS = ['balance', 'store credit'];
  const ENEBA_CARD_URL = 'https://www.eneba.com/apple-apple-gift-card-1-usd-key-united-states';

  function isCardGateway(gateway) {
    if (!gateway) return false;
    const id = String(gateway.id || '').toUpperCase().trim();
    if (id === 'STRIPE' || id === 'CARD' || id === 'CREDIT_CARD' || id === 'DEBIT_CARD') return true;
    const name = String(gateway.name || '').toLowerCase();
    return name.includes('card via eneba') || name.includes('credit / debit card');
  }

  function requiresDiscordGateway(gateway) {
    if (!gateway) return false;
    const id = String(gateway.id || '').toUpperCase().trim();
    if (INSTANT_GATEWAY_IDS.has(id)) return false;
    const name = String(gateway.name || '').toLowerCase();
    return !INSTANT_GATEWAY_WORDS.some(word => name.includes(word));
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Catalog holds exclusively SellAuth shop products
  const DEFAULT_CATALOG = [
  {
    "id": 101,
    "name": "Deepsense Fortnite Private",
    "category": "Fortnite",
    "image": "assets/fortnite.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": true,
    "featured": true,
    "description": "Undetected Kernel-level Fortnite build engineered with memory-isolated ring-0 hypervisor. Features vector aimbot, visibility check, prediction, full 3D Box ESP, skeleton lines, loot tier filtering, streamproof overlays for OBS/Discord, and built-in spoofer.",
    "features": [
      "Vector & Memory Aimbot with FOV Circle",
      "Dynamic Smoothness & Humanized Recoil",
      "Streamproof 3D Box ESP & Player Bones",
      "Loot & Chest Tier Filter (Mythic, Legendary)",
      "Built-in Hardware ID Protection"
    ],
    "variants": [
      {
        "id": "fn_day",
        "name": "1 Day License",
        "price": 7.99
      },
      {
        "id": "fn_week",
        "name": "7 Days License",
        "price": 24.99,
        "popular": true
      },
      {
        "id": "fn_month",
        "name": "30 Days License",
        "price": 54.99
      },
      {
        "id": "fn_life",
        "name": "Lifetime Access",
        "price": 149.99
      }
    ]
  },
  {
    "id": 102,
    "name": "Deepsense CS2 Kernel",
    "category": "CS2",
    "image": "assets/cs2.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": true,
    "featured": true,
    "description": "Ultra-low latency Counter-Strike 2 kernel private build with VAC & Valve Anti-Cheat kernel hypervisor bypass. Instant target acquisition, RCS recoil compensation system, radar hack, bone snap lines, and sound ESP.",
    "features": [
      "Kernel-Level Memory Read (Ring-0)",
      "Silent Aim & Weapon Recoil Control (RCS)",
      "Streamproof Glow & 2D/3D Bounding Boxes",
      "Web-Based Radar & Bomb Timer Telemetry",
      "FaceIT & Premier Match Safe Mode"
    ],
    "variants": [
      {
        "id": "cs2_day",
        "name": "1 Day License",
        "price": 6.99
      },
      {
        "id": "cs2_week",
        "name": "7 Days License",
        "price": 19.99,
        "popular": true
      },
      {
        "id": "cs2_month",
        "name": "30 Days License",
        "price": 44.99
      },
      {
        "id": "cs2_life",
        "name": "Lifetime Access",
        "price": 129.99
      }
    ]
  },
  {
    "id": 103,
    "name": "Deepsense Rust DMA & Hypervisor",
    "category": "Rust",
    "image": "assets/rust.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": true,
    "featured": true,
    "description": "The golden standard for Rust survival dominance. Supports standalone kernel execution as well as 2-PC DMA hardware setups. Full radar, player sleep check, raid alert esp, ore/stash esp, and silent melee.",
    "features": [
      "Direct Memory Access (DMA) & 1-PC Kernel Mode",
      "Silent Aim, Prediction & Auto-Hit Sweetspot",
      "Comprehensive Ore, Stash, Toolcupboard ESP",
      "Raid Alert Notification & Explosive Tracker",
      "Instant Bullet Speed & Fast Bow/Crossbow"
    ],
    "variants": [
      {
        "id": "rust_day",
        "name": "1 Day License",
        "price": 9.99
      },
      {
        "id": "rust_week",
        "name": "7 Days License",
        "price": 29.99,
        "popular": true
      },
      {
        "id": "rust_month",
        "name": "30 Days License",
        "price": 69.99
      },
      {
        "id": "rust_life",
        "name": "Lifetime Access",
        "price": 189.99
      }
    ]
  },
  {
    "id": 104,
    "name": "Deepsense Valorant Color & Arduino",
    "category": "Valorant",
    "image": "assets/valorant.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": false,
    "featured": true,
    "description": "External optical recognition & hardware Arduino Leonardo/Host shield integration bypassing Vanguard without memory touching. Pixel-perfect triggerbot, recoil compensation, and streamproof overlay.",
    "features": [
      "Zero Memory Hooking / Hardware USB Emulation",
      "Microsecond Triggerbot with Magnet Aim",
      "Customizable Recoil Smoothing Curves",
      "Flickbot & Headshot Target Locking",
      "Safe for Radiant/Immortal Ranked Play"
    ],
    "variants": [
      {
        "id": "val_day",
        "name": "1 Day License",
        "price": 8.99
      },
      {
        "id": "val_week",
        "name": "7 Days License",
        "price": 26.99,
        "popular": true
      },
      {
        "id": "val_month",
        "name": "30 Days License",
        "price": 59.99
      },
      {
        "id": "val_life",
        "name": "Lifetime Access",
        "price": 159.99
      }
    ]
  },
  {
    "id": 105,
    "name": "Deepsense Apex Legends Predator",
    "category": "Apex Legends",
    "image": "assets/apex.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": false,
    "featured": true,
    "description": "Predator-tier private software for Apex Legends. Includes automated movement tech (Superglide, Tap-strafe, Bunnyhop), full glow ESP, weapon recoil elimination, and projectile velocity lead prediction.",
    "features": [
      "Automated 100% Consistent Superglide & Tap-Strafe",
      "Item & Deathbox Rarity Glow ESP",
      "Bone Aimbot with Dynamic FOV Scaling",
      "Third-Party Awareness Radar Warning",
      "Controller & Keyboard/Mouse Support"
    ],
    "variants": [
      {
        "id": "apex_day",
        "name": "1 Day License",
        "price": 7.99
      },
      {
        "id": "apex_week",
        "name": "7 Days License",
        "price": 22.99,
        "popular": true
      },
      {
        "id": "apex_month",
        "name": "30 Days License",
        "price": 49.99
      },
      {
        "id": "apex_life",
        "name": "Lifetime Access",
        "price": 139.99
      }
    ]
  },
  {
    "id": 106,
    "name": "Deepsense Warzone & MW3 Private",
    "category": "Call of Duty",
    "image": "assets/warzone.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": false,
    "featured": true,
    "description": "Undetected Ricochet kernel bypass for Warzone & Modern Warfare 3. Memory-safe bone aimbot, skeleton ESP, armor plate indicator, and loot distance visualizer.",
    "features": [
      "Custom Kernel Driver Overcoming Ricochet",
      "Silent Aim & FOV Circle Indicator",
      "Player Skeleton, Direction Line & Health Bar",
      "Streamproof OBS / Discord Capture Protection",
      "Built-in Hardware ID Cleaner"
    ],
    "variants": [
      {
        "id": "cod_day",
        "name": "1 Day License",
        "price": 7.99
      },
      {
        "id": "cod_week",
        "name": "7 Days License",
        "price": 24.99,
        "popular": true
      },
      {
        "id": "cod_month",
        "name": "30 Days License",
        "price": 54.99
      },
      {
        "id": "cod_life",
        "name": "Lifetime Access",
        "price": 149.99
      }
    ]
  },
  {
    "id": 107,
    "name": "Deepsense HWID Spoofer (Perm + Temp)",
    "category": "Spoofers",
    "image": "assets/spoofer.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": true,
    "featured": true,
    "description": "Industry-leading hardware identifier spoofing suite. Rewrites motherboard UUID, SMBIOS serials, NIC MAC addresses, disk drive serials, and GPU IDs without requiring Windows reinstall or BIOS flashing.",
    "features": [
      "One-Click Permanent & Temporary Modes",
      "Spoofs Disk Serials, Motherboard, NIC, ARP, SMBIOS",
      "Cleans EAC, BattlEye, Vanguard & Ricochet Traces",
      "Zero Windows Reinstall or USB Formatting Needed",
      "Automatic Registry & Shadow Log Purge"
    ],
    "variants": [
      {
        "id": "spoofer_day",
        "name": "1 Day Trial",
        "price": 5.99
      },
      {
        "id": "spoofer_week",
        "name": "7 Days Pass",
        "price": 17.99,
        "popular": true
      },
      {
        "id": "spoofer_month",
        "name": "30 Days Pass",
        "price": 39.99
      },
      {
        "id": "spoofer_life",
        "name": "Lifetime License",
        "price": 89.99
      }
    ]
  },
  {
    "id": 108,
    "name": "Deepsense DMA Custom 1:1 Firmware",
    "category": "Rust",
    "image": "assets/dma.svg",
    "status": "Undetected",
    "status_color": "#10b981",
    "bestseller": false,
    "featured": false,
    "description": "Custom engineered 1:1 hardware donor PCIe configuration space firmware for CaptainDMA, Lambda, Enigma, and LeetDMA cards (35T / 75T chipsets). 100% invisible to all commercial anti-cheat scans.",
    "features": [
      "Unique 1:1 Real Hardware Device Tree Cloned",
      "Compatible with 35T & 75T Artix-7 FPGA Boards",
      "Custom Subsystem IDs, Power Management & DSN",
      "Zero Shared Signatures Across Customers",
      "Instant Delivery with Flashing Utility Included"
    ],
    "variants": [
      {
        "id": "dma_firmware",
        "name": "1:1 Custom Device Firmware",
        "price": 79.99,
        "popular": true
      },
      {
        "id": "dma_bundle",
        "name": "Firmware + Flash Utility + Config",
        "price": 99.99
      }
    ]
  }
];

  // DOM Elements
  const elements = {
    tabs: document.querySelectorAll('.nav-tab, .mobile-nav-tab'),
    panes: document.querySelectorAll('.tab-pane'),
    triggers: document.querySelectorAll('.nav-trigger'),
    scrollIndicator: document.getElementById('scrollDownIndicator'),
    bestSellersAnchor: document.getElementById('bestSellersAnchor'),
    featuredGrid: document.getElementById('featuredProductGrid'),
    fullGrid: document.getElementById('fullProductGrid'),
    spotlightSection: document.getElementById('spotlightSection'),
    spotlightViewport: document.getElementById('spotlightViewport'),
    spotlightSlide: document.getElementById('spotlightSlide'),
    spotlightDots: document.getElementById('spotlightDots'),
    spotlightPrev: document.getElementById('spotlightPrev'),
    spotlightNext: document.getElementById('spotlightNext'),
    spotlightShuffleBtn: document.getElementById('spotlightShuffleBtn'),
    adventModal: document.getElementById('adventModal'),
    adventStatus: document.getElementById('adventStatus'),
    adventGrid: document.getElementById('adventGrid'),
    adventClose: document.getElementById('adventClose'),
    adventDismiss: document.getElementById('adventDismiss'),
    adventTrigger: document.getElementById('adventTrigger'),
    adventFabBadge: document.getElementById('adventFabBadge'),
    categoryFilters: document.getElementById('categoryFilters'),
    searchInput: document.getElementById('productSearchInput'),
    cartTrigger: document.getElementById('cartTrigger'),
    cartDrawer: document.getElementById('cartDrawer'),
    cartOverlay: document.getElementById('cartOverlay'),
    cartCloseBtn: document.getElementById('cartCloseBtn'),
    cartBadge: document.getElementById('cartBadge'),
    cartItemsList: document.getElementById('cartItemsList'),
    cartSubtotal: document.getElementById('cartSubtotal'),
    cartDiscount: document.getElementById('cartDiscount'),
    discountLine: document.getElementById('discountLine'),
    cartTotal: document.getElementById('cartTotal'),
    couponInput: document.getElementById('couponInput'),
    applyCouponBtn: document.getElementById('applyCouponBtn'),
    couponMessage: document.getElementById('couponMessage'),
    cartCheckoutBtn: document.getElementById('cartCheckoutBtn'),
    customerPanelTrigger: document.getElementById('customerPanelTrigger'),
    mobileCustomerPanelTrigger: document.getElementById('mobileCustomerPanelTrigger'),
    footerCustomerPanelTrigger: document.getElementById('footerCustomerPanelTrigger'),
    customerModal: document.getElementById('customerModal'),
    customerModalClose: document.getElementById('customerModalClose'),
    resellerForm: document.getElementById('resellerForm'),
    resellSuccessMessage: document.getElementById('resellSuccessMessage'),
    resellAppId: document.getElementById('resellAppId'),
    resellSubmitBtn: document.getElementById('resellSubmitBtn'),
    mobileMenuToggle: document.getElementById('mobileMenuToggle'),
    mobileDrawer: document.getElementById('mobileDrawer'),
    statusProductsGrid: document.getElementById('statusProductsGrid'),
    statusServicesGrid: document.getElementById('statusServicesGrid'),
    statusTimestamp: document.getElementById('statusTimestamp'),
    statusActiveCount: document.getElementById('statusActiveCount'),
    refreshStatusBtn: document.getElementById('refreshStatusBtn'),
    productModal: document.getElementById('productModal'),
    productModalClose: document.getElementById('productModalClose'),
    modalProductCategory: document.getElementById('modalProductCategory'),
    modalProductTitle: document.getElementById('modalProductTitle'),
    modalProductBody: document.getElementById('modalProductBody'),
    checkoutModal: document.getElementById('checkoutModal'),
    checkoutModalClose: document.getElementById('checkoutModalClose'),
    checkoutModalBody: document.getElementById('checkoutModalBody')
  };

  // Track selected variant per product card: productId -> variantId
  const selectedVariants = {};

  // Customer account session (token only - never a password in browser storage)
  const CUSTOMER_TOKEN_KEY = 'deepsense_customer_token';
  let customerSession = null;

  // Initialize
  function init() {
    setupOwnerEngine();
    setupNavigation();
    initSmoothScroll();
    setupCart();
    setupModals();
    setupResellerForm();
    setupSpotlight();
    setupAdventCalendar();
    setupStatusControls();
    setup3DTilt();
    loadProducts();
    updateCartUI();
    loadPublicStore();
    startRecentPurchases();
    startJustBoughtRotation();
    restoreCustomerSession();

    // Keep open tabs in sync with changes made from the Owner Console.
    setInterval(loadPublicStore, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) loadPublicStore();
    });
  }

  // 1. Navigation & 3D Tab Switching
  const TAB_ORDER = ['home', 'products', 'status', 'reviews', 'guides', 'resell', 'faq'];
  let activeTabId = 'home';
  let tabTransitionTimer = null;

  function switchTab(targetId) {
    if (!targetId) return;
    const nextPane = document.getElementById(`pane-${targetId}`);
    if (!nextPane) return;

    const prevPane = document.getElementById(`pane-${activeTabId}`);
    const prevIdx = TAB_ORDER.indexOf(activeTabId);
    const nextIdx = TAB_ORDER.indexOf(targetId);
    const isForward = prevIdx === -1 || nextIdx === -1 || nextIdx >= prevIdx;

    if (tabTransitionTimer) {
      clearTimeout(tabTransitionTimer);
      tabTransitionTimer = null;
    }

    elements.panes.forEach(pane => {
      pane.classList.remove('active', 'tab-enter-next', 'tab-enter-prev', 'tab-leave-next', 'tab-leave-prev');
    });

    if (prevPane && prevPane !== nextPane) {
      prevPane.classList.add(isForward ? 'tab-leave-next' : 'tab-leave-prev');
      nextPane.classList.add('active', isForward ? 'tab-enter-next' : 'tab-enter-prev');
      tabTransitionTimer = window.setTimeout(() => {
        prevPane.classList.remove('tab-leave-next', 'tab-leave-prev');
        nextPane.classList.remove('tab-enter-next', 'tab-enter-prev');
      }, 460);
    } else {
      nextPane.classList.add('active');
    }

    activeTabId = targetId;

    elements.tabs.forEach(tab => {
      if (tab.dataset.target === targetId) {
        tab.classList.add('active');
      } else {
        tab.classList.remove('active');
      }
    });

    if (targetId === 'status') {
      renderStatusSection();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (elements.mobileDrawer && elements.mobileDrawer.classList.contains('open')) {
      elements.mobileDrawer.classList.remove('open');
    }
  }

  function setupNavigation() {
    elements.tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.target;
        if (target) switchTab(target);
      });
    });

    elements.triggers.forEach(trigger => {
      trigger.addEventListener('click', (e) => {
        e.preventDefault();
        const target = trigger.dataset.target;
        if (target) switchTab(target);
      });
    });

    // Mobile menu toggle
    if (elements.mobileMenuToggle) {
      elements.mobileMenuToggle.addEventListener('click', () => {
        elements.mobileDrawer.classList.toggle('open');
      });
    }

    // Animated Mouse Scroll down indicator
    if (elements.scrollIndicator && elements.bestSellersAnchor) {
      elements.scrollIndicator.addEventListener('click', () => {
        elements.bestSellersAnchor.scrollIntoView({ behavior: 'smooth' });
      });
    }

    // Category filter clicks
    if (elements.categoryFilters) {
      elements.categoryFilters.addEventListener('click', (e) => {
        const chip = e.target.closest('.filter-chip');
        if (!chip) return;
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        state.selectedCategory = chip.dataset.category;
        renderCatalog();
      });
    }

    // Search input
    if (elements.searchInput) {
      elements.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.toLowerCase().trim();
        renderCatalog();
      });
    }
  }

  // ========================================================
  // RANDOM PRODUCT SPOTLIGHT (top-of-page carousel)
  // ========================================================
  const spotlight = {
    order: [],
    index: 0,
    timer: null
  };

  function shuffleArray(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function syncSpotlightOrder() {
    const ids = state.products.map(p => String(p.id));
    spotlight.order = spotlight.order.filter(id => ids.includes(id));
    const missing = ids.filter(id => !spotlight.order.includes(id));
    spotlight.order.push(...shuffleArray(missing));
    if (spotlight.order.length === 0 && ids.length > 0) {
      spotlight.order = shuffleArray(ids);
    }
    if (spotlight.index >= spotlight.order.length) spotlight.index = 0;
  }

  function spotlightProduct() {
    syncSpotlightOrder();
    if (spotlight.order.length === 0) return null;
    const id = spotlight.order[spotlight.index];
    return state.products.find(p => String(p.id) === id) || state.products[0] || null;
  }

  function spotlightCardHTML(prod) {
    const img = getProductImage(prod);
    const minPrice = (prod.variants && prod.variants.length > 0)
      ? Math.min(...prod.variants.map(v => typeof v.price === 'number' ? v.price : parseFloat(v.price || 0)))
      : parseFloat(prod.price || 8.60);
    const desc = prod.desc || prod.description || 'Private build with streamproof visuals and owner-verified key delivery.';
    const features = (prod.features || []).slice(0, 3);
    const statusText = prod.status_text || prod.status || 'Undetected';
    const statusColor = prod.status_color || '#10b981';

    return `
      <div class="spotlight-media">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(prod.name)}" onerror="this.onerror=null; this.src='assets/fortnite.svg';">
        <span class="spotlight-badge" style="color:${escapeHtml(statusColor)}; border-color:${escapeHtml(statusColor)}70;">
          <span style="width:6px;height:6px;border-radius:50%;background:${escapeHtml(statusColor)};box-shadow:0 0 6px ${escapeHtml(statusColor)};"></span>
          ${escapeHtml(statusText)}
        </span>
      </div>
      <div class="spotlight-info">
        <div class="spotlight-meta">
          <span class="spotlight-cat">${escapeHtml(prod.category || 'Software')}</span>
          <span class="spotlight-status"><i></i> In stock &amp; ready</span>
        </div>
        <h3 class="spotlight-title">${escapeHtml(prod.name)}</h3>
        <p class="spotlight-desc">${escapeHtml(desc)}</p>
        <div class="spotlight-features">
          ${features.map(f => `<span class="spotlight-feature">${escapeHtml(f)}</span>`).join('') || '<span class="spotlight-feature">Instant key delivery</span>'}
        </div>
      </div>
      <div class="spotlight-buy">
        <span class="spotlight-starting">Starting at</span>
        <strong class="spotlight-price"><span>$</span>${minPrice.toFixed(2)}</strong>
        <button class="btn btn-primary btn-sm" type="button" data-spotlight-buy="${escapeHtml(prod.id)}">Buy Now</button>
        <button class="btn btn-outline btn-sm" type="button" data-spotlight-view="${escapeHtml(prod.id)}">Details</button>
      </div>
    `;
  }

  function renderSpotlight() {
    if (!elements.spotlightSection || !elements.spotlightSlide) return;

    syncSpotlightOrder();
    const ids = spotlight.order;
    if (ids.length === 0) {
      elements.spotlightSection.style.display = 'none';
      return;
    }
    elements.spotlightSection.style.display = '';

    const total = ids.length;

    elements.spotlightSlide.innerHTML = ids.map((id, i) => {
      const prod = state.products.find(p => String(p.id) === String(id));
      if (!prod) return '';

      let offset = i - spotlight.index;
      if (offset > total / 2) offset -= total;
      if (offset < -total / 2) offset += total;

      const distance = Math.min(Math.abs(offset), 3);
      const isActive = offset === 0;
      const isHidden = Math.abs(offset) > 2;

      return `
        <div class="spotlight-item ${isActive ? 'is-active' : ''} ${isHidden ? 'is-hidden' : ''}" style="--offset:${offset}; --distance:${distance}; z-index:${20 - Math.abs(offset)};">
          <div class="spotlight-card" data-spotlight-id="${escapeHtml(id)}">
            ${spotlightCardHTML(prod)}
          </div>
        </div>
      `;
    }).join('');

    elements.spotlightSlide.querySelectorAll('.spotlight-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-spotlight-buy], [data-spotlight-view]');
        const id = btn ? (btn.dataset.spotlightBuy || btn.dataset.spotlightView) : card.dataset.spotlightId;
        const target = state.products.find(p => String(p.id) === String(id));
        if (target) openProductModal(target.id);
      });
    });

    if (elements.spotlightDots) {
      elements.spotlightDots.innerHTML = spotlight.order.map((id, idx) => `
        <button class="spotlight-dot ${idx === spotlight.index ? 'active' : ''}" type="button" data-spotlight-index="${idx}" aria-label="Show product ${idx + 1}"></button>
      `).join('');
      elements.spotlightDots.querySelectorAll('.spotlight-dot').forEach(dot => {
        dot.addEventListener('click', () => {
          const nextIdx = parseInt(dot.dataset.spotlightIndex, 10) || 0;
          if (nextIdx === spotlight.index) return;
          spotlight.index = nextIdx;
          renderSpotlight();
          restartSpotlightTimer();
        });
      });
    }
  }

  function moveSpotlight(direction) {
    if (spotlight.order.length === 0) return;
    const total = spotlight.order.length;
    spotlight.index = (spotlight.index + direction + total) % total;
    renderSpotlight();
    restartSpotlightTimer();
  }

  function shuffleSpotlight() {
    if (spotlight.order.length < 2) return;
    const currentId = spotlight.order[spotlight.index];
    const pool = spotlight.order.filter(id => id !== currentId);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    spotlight.index = spotlight.order.indexOf(pick);
    renderSpotlight();
    restartSpotlightTimer();
  }

  function restartSpotlightTimer() {
    if (spotlight.timer) clearInterval(spotlight.timer);
    spotlight.timer = setInterval(() => {
      if (spotlight.order.length < 2) return;
      spotlight.index = (spotlight.index + 1) % spotlight.order.length;
      renderSpotlight();
    }, 6500);
  }

  function setupSpotlight() {
    if (elements.spotlightPrev) {
      elements.spotlightPrev.addEventListener('click', () => moveSpotlight(-1));
    }
    if (elements.spotlightNext) {
      elements.spotlightNext.addEventListener('click', () => moveSpotlight(1));
    }
    if (elements.spotlightShuffleBtn) {
      elements.spotlightShuffleBtn.addEventListener('click', shuffleSpotlight);
    }
    if (elements.spotlightSection) {
      elements.spotlightSection.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') moveSpotlight(-1);
        else if (e.key === 'ArrowRight') moveSpotlight(1);
      });
    }
    restartSpotlightTimer();
  }

  // ========================================================
  // SMOOTH SCROLL (lerp-based wheel scrolling)
  // ========================================================
  function initSmoothScroll() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;

    let target = window.scrollY;
    let current = window.scrollY;
    let animating = false;

    function clamp(v) {
      return Math.max(0, Math.min(v, document.documentElement.scrollHeight - window.innerHeight));
    }

    window.addEventListener('scroll', () => {
      if (!animating) {
        current = target = window.scrollY;
      }
    }, { passive: true });

    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      target = clamp(target + e.deltaY);
      if (!animating) {
        animating = true;
        tick();
      }
    }, { passive: false });

    function tick() {
      const diff = target - current;
      if (Math.abs(diff) < 0.5) {
        current = target;
        window.scrollTo(0, current);
        animating = false;
        return;
      }
      current += diff * 0.12;
      window.scrollTo(0, current);
      requestAnimationFrame(tick);
    }
  }

  // ========================================================
  // 24-DAY ADVENT CALENDAR (login required, daily streak)
  // ========================================================
  const adventState = {
    status: null,
    loading: false,
    claiming: false,
    error: ''
  };

  // Public promo codes. Keep in sync with PUBLIC_COUPONS in lib/store.js.
  // Owner grants (GRANT-XXXXXX) are private and validated by the server.
  const BASE_COUPONS = {
    deepsense10: 0.10,
    deepsense5: 0.05,
    ud2025: 0.15,
    polofn16: 0.05,
    claude5: 0.05,
    claude10: 0.10
  };

  function resolvePromoCode(rawCode) {
    const code = String(rawCode || '').trim().toLowerCase();
    if (!code) return null;

    if (BASE_COUPONS[code] != null) {
      return { code: code.toUpperCase(), rate: BASE_COUPONS[code] };
    }

    // Owner-issued grants carry their percentage on the server only.
    if (/^grant-[a-z0-9]{6}$/.test(code)) {
      return { code: code.toUpperCase(), rate: 0, server: true };
    }

    const match = /^advent(\d{1,2})$/.exec(code);
    if (!match) return null;

    if (!customerSession || !customerSession.token) {
      return { error: 'Log in to your account to use an Advent Calendar reward.' };
    }

    const day = Number(match[1]);
    const status = adventState.status;
    const reward = status && Array.isArray(status.rewards)
      ? status.rewards.find(item => item.day === day && item.status === 'claimed' && item.type === 'discount')
      : null;

    if (!reward) {
      return { error: 'Claim that Advent door first. The code only works on the account that unlocked it.' };
    }

    return { code: `ADVENT${day}`, rate: reward.percent / 100 };
  }

  function applyPromo(code, rate, sourceLabel) {
    state.appliedCoupon = code;
    state.discountRate = rate;

    if (elements.couponInput) elements.couponInput.value = code;
    if (elements.couponMessage) {
      elements.couponMessage.textContent = `${sourceLabel || 'Promo code'} applied: ${code} — ${Math.round(rate * 100)}% off!`;
      elements.couponMessage.className = 'coupon-msg success';
    }

    updateCartUI();
  }

  function adventStatusHTML() {
    if (!customerSession || !customerSession.token) {
      return `
        <div class="advent-guest">
          <span class="advent-guest-icon">&#128274;</span>
          <div>
            <strong>Log in to start your streak</strong>
            <p>Rewards are tied to your Deepsense account so nobody can claim a door for you.</p>
          </div>
          <button class="btn btn-primary btn-sm" type="button" data-advent-login>Log In / Sign Up</button>
        </div>
      `;
    }

    if (adventState.error) {
      return `
        <div class="advent-banner is-warning">
          <span>&#9888;&#65039;</span>
          <div><strong>Could not load your calendar.</strong><p>${escapeHtml(adventState.error)}</p></div>
        </div>
      `;
    }

    if (!adventState.status) {
      return '<div class="advent-loading">Loading your Advent Calendar&hellip;</div>';
    }

    const status = adventState.status;

    if (status.completed) {
      const code = status.activeReward && status.activeReward.code;
      return `
        <div class="advent-banner is-complete">
          <span>&#127873;</span>
          <div>
            <strong>Calendar complete!</strong>
            <p>You unlocked the free external. Open a Discord ticket with your redemption code and the owner will set you up.</p>
          </div>
        </div>
        ${code ? `<div class="advent-code-row"><span>Redemption code</span><strong>${escapeHtml(code)}</strong></div>` : ''}
      `;
    }

    const next = status.nextReward;
    const nextLabel = next ? (next.type === 'external' ? 'FREE EXTERNAL' : `${next.percent}% OFF`) : '—';

    return `
      <div class="advent-topline">
        <div class="advent-streak">
          <span class="advent-flame">&#128293;</span>
          <strong>${status.streak}</strong>
          <span>day${status.streak === 1 ? '' : 's'} in a row</span>
        </div>
        <div class="advent-next">
          ${status.claimedToday ? 'Claimed today' : (status.missed ? 'Restart reward' : 'Today&rsquo;s reward')}:
          <strong>${nextLabel}</strong>
        </div>
      </div>
      ${status.missed ? `
        <div class="advent-banner is-warning">
          <span>&#9203;</span>
          <div><strong>You missed a day.</strong><p>Your streak reset. Claim Day 1 today to start again.</p></div>
        </div>
      ` : ''}
      ${status.claimedToday ? `
        <div class="advent-banner is-claimed">
          <span>&#9989;</span>
          <div><strong>Door ${status.streak} claimed.</strong><p>Come back tomorrow for Door ${Math.min(status.streak + 1, 24)}.</p></div>
        </div>
      ` : ''}
      <div class="advent-actions">
        <button class="btn btn-primary advent-claim-btn" type="button" data-advent-claim ${(!status.canClaim || adventState.claiming) ? 'disabled' : ''}>
          ${adventState.claiming ? 'Claiming&hellip;' : (status.claimedToday ? 'Come back tomorrow' : (status.missed ? 'Restart at Day 1' : `Claim Day ${status.nextDay}`))}
        </button>
        ${status.activeReward && status.activeReward.type === 'discount'
          ? `<span class="advent-active-note">Active: <strong>${status.activeReward.percent}% OFF</strong> (${escapeHtml(status.activeReward.code)})</span>`
          : ''}
      </div>
    `;
  }

  function adventDoorHTML(reward, doorState) {
    const isExternal = reward.type === 'external';
    const label = isExternal ? 'FREE EXTERNAL' : (reward.percent ? `${reward.percent}% OFF` : '');
    const icon = doorState === 'claimed' ? '&#10003;' : (doorState === 'today' ? (isExternal ? '&#127873;' : '&#127876;') : '&#128274;');
    return `
      <button class="advent-door is-${doorState}${isExternal ? ' is-grand' : ''}" type="button"
        ${doorState === 'today' ? 'data-advent-claim' : 'disabled'}
        aria-label="Day ${reward.day}: ${escapeHtml(label || 'Locked')}">
        <span class="advent-door-day">${reward.day}</span>
        <span class="advent-door-icon">${icon}</span>
        <span class="advent-door-label">${escapeHtml(label)}</span>
      </button>
    `;
  }

  function adventGridHTML() {
    if (!customerSession || !customerSession.token || !adventState.status) {
      // Guests see the full reward ladder, but every door stays locked until
      // they log in. The ladder comes from the public store payload.
      const preview = Array.isArray(sharedState.adventRewards) && sharedState.adventRewards.length
        ? sharedState.adventRewards
        : Array.from({ length: 24 }, (_, index) => ({
            day: index + 1,
            type: index === 23 ? 'external' : 'discount',
            percent: 0,
            label: ''
          }));
      return preview.map(reward => adventDoorHTML(reward, 'locked')).join('');
    }
    return adventState.status.rewards.map(reward => adventDoorHTML(reward, reward.status)).join('');
  }

  function renderAdventCalendar() {
    if (!elements.adventModal) return;
    if (elements.adventStatus) elements.adventStatus.innerHTML = adventStatusHTML();
    if (elements.adventGrid) elements.adventGrid.innerHTML = adventGridHTML();
    refreshAdventBadge();
  }

  function refreshAdventBadge() {
    const badge = elements.adventFabBadge;
    if (!badge) return;

    if (!customerSession || !customerSession.token) {
      badge.hidden = false;
      badge.textContent = '!';
      badge.classList.add('is-guest');
      return;
    }

    badge.classList.remove('is-guest');
    const status = adventState.status;
    if (status && status.canClaim) {
      badge.hidden = false;
      badge.textContent = '1';
    } else {
      badge.hidden = true;
    }
  }

  function openAdventCalendar() {
    if (!elements.adventModal) return;
    elements.adventModal.classList.add('open');
    renderAdventCalendar();
    if (customerSession && customerSession.token) loadAdventStatus();
  }

  function closeAdventCalendar() {
    if (!elements.adventModal) return;
    elements.adventModal.classList.remove('open');
  }

  async function loadAdventStatus() {
    if (!customerSession || !customerSession.token) {
      adventState.status = null;
      adventState.error = '';
      renderAdventCalendar();
      return;
    }

    adventState.loading = true;
    adventState.error = '';
    try {
      const data = await customerApi('adventStatus', { token: customerSession.token });
      adventState.status = data.status || null;
      syncAdventDiscount();
    } catch (error) {
      if (error.status === 401) {
        clearCustomerSession();
        adventState.status = null;
      }
      adventState.error = error.message || 'Try again in a moment.';
    } finally {
      adventState.loading = false;
      renderAdventCalendar();
    }
  }

  // Keeps the cart discount in step with the account's latest claimed door.
  // A better manual coupon is never downgraded; a reset streak clears an
  // Advent code that is no longer valid.
  function syncAdventDiscount() {
    // Never downgrade an owner-issued grant to an Advent reward.
    if (state.appliedCoupon && /^GRANT-/i.test(state.appliedCoupon)) return;

    const active = adventState.status && adventState.status.activeReward;
    if (active && active.type === 'discount') {
      const rate = active.percent / 100;
      if ((state.discountRate || 0) < rate) {
        applyPromo(active.code, rate, 'Advent reward');
      }
      return;
    }

    if (state.appliedCoupon && /^ADVENT\d+$/i.test(state.appliedCoupon)) {
      state.appliedCoupon = null;
      state.discountRate = 0;
      if (elements.couponInput) elements.couponInput.value = '';
      if (elements.couponMessage) {
        elements.couponMessage.textContent = '';
        elements.couponMessage.className = 'coupon-msg';
      }
      updateCartUI();
    }
  }

  async function claimAdvent() {
    if (!customerSession || !customerSession.token) {
      closeAdventCalendar();
      if (elements.customerPanelTrigger) elements.customerPanelTrigger.click();
      return;
    }
    if (adventState.claiming) return;

    const status = adventState.status;
    if (!status || !status.canClaim) return;

    adventState.claiming = true;
    adventState.error = '';
    renderAdventCalendar();

    try {
      const data = await customerApi('adventClaim', { token: customerSession.token });
      adventState.status = data.status || null;

      const reward = data.reward;
      if (data.reset && typeof showToast === 'function') {
        showToast('You missed a day, so your streak restarted at Day 1.', '&#9203;');
      }

      if (reward && reward.type === 'discount') {
        applyPromo(reward.code, reward.percent / 100, 'Advent reward');
        if (typeof showToast === 'function') {
          showToast(`Door ${reward.day} opened: ${reward.percent}% off applied to your cart!`, '&#127876;');
        }
      } else if (reward && reward.type === 'external') {
        if (typeof showToast === 'function') {
          showToast('FREE EXTERNAL unlocked! Open a Discord ticket with your redemption code.', '&#127873;');
        }
      }
    } catch (error) {
      adventState.error = error.message || 'Could not claim today\'s door.';
      if (typeof showToast === 'function') showToast(adventState.error, '&#9888;&#65039;');
    } finally {
      adventState.claiming = false;
      renderAdventCalendar();
    }
  }

  function setupAdventCalendar() {
    if (elements.adventTrigger) elements.adventTrigger.addEventListener('click', openAdventCalendar);
    if (elements.adventClose) elements.adventClose.addEventListener('click', closeAdventCalendar);
    if (elements.adventDismiss) elements.adventDismiss.addEventListener('click', closeAdventCalendar);

    if (elements.adventModal) {
      elements.adventModal.addEventListener('click', (e) => {
        if (e.target === elements.adventModal) {
          closeAdventCalendar();
          return;
        }
        if (e.target.closest('[data-advent-login]')) {
          closeAdventCalendar();
          if (elements.customerPanelTrigger) elements.customerPanelTrigger.click();
          return;
        }
        if (e.target.closest('[data-advent-claim]')) claimAdvent();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAdventCalendar();
    });

    refreshAdventBadge();
  }

    // 2. Instant catalog renderer. Data comes from the shared store when available.
  function loadProducts() {
    const sharedProducts = getStoredCustomProducts();
    state.products = Array.isArray(sharedProducts)
      ? clone(sharedProducts)
      : JSON.parse(JSON.stringify(DEFAULT_CATALOG));

    // Normalize all products: resolve category names and image URLs
    state.products = state.products.map(p => {
      let catName = 'Game Software';
      if (p.category) {
        if (typeof p.category === 'object' && p.category.name) catName = p.category.name;
        else if (typeof p.category === 'string') catName = p.category;
      }

      let imgUrl = p.image || 'assets/fortnite.svg';
      return {
        ...p,
        category: catName,
        image: imgUrl,
        description: p.description || p.desc || '',
        desc: p.description || p.desc || ''
      };
    });

    // Set default selected variant for each product
    state.products.forEach(p => {
      if (p.variants && p.variants.length > 0) {
        const pop = p.variants.find(v => v.popular) || p.variants[0];
        selectedVariants[p.id] = pop.id;
      }
    });

    renderCategoryFilters();
    renderFeatured();
    renderCatalog();
    renderSpotlight();
    renderStatusSection();
  }

  // Render Dynamic Category Filters from SellAuth Products
  function renderCategoryFilters() {
    if (!elements.categoryFilters) return;
    const cats = ['ALL', ...new Set(state.products.map(p => p.category).filter(Boolean))];
    elements.categoryFilters.innerHTML = cats.map(cat => `
      <button class="filter-chip ${state.selectedCategory === cat ? 'active' : ''}" data-category="${cat}">
        ${cat === 'ALL' ? 'All Titles' : cat}
      </button>
    `).join('');
  }

  // Helper to get image for product
  function getProductImage(p) {
    if (p.images && p.images.length > 0 && p.images[0].url) return p.images[0].url;
    if (p.image) return p.image;
    const lowerName = (p.name || '').toLowerCase();
    if (lowerName.includes('rust')) return 'assets/rust.svg';
    if (lowerName.includes('fortnite')) return 'assets/fortnite.svg';
    if (lowerName.includes('valorant')) return 'assets/valorant.svg';
    if (lowerName.includes('apex')) return 'assets/apex.svg';
    if (lowerName.includes('cod') || lowerName.includes('warzone')) return 'assets/warzone.svg';
    if (lowerName.includes('spoofer')) return 'assets/spoofer.svg';
    return 'assets/fortnite.svg';
  }

  // Render Product Card HTML - Matches Uploaded Reference Exactly
  function createProductCardHTML(p) {
    const minPrice = (p.variants && p.variants.length > 0)
      ? Math.min(...p.variants.map(v => typeof v.price === 'number' ? v.price : parseFloat(v.price || 0)))
      : (parseFloat(p.price || 8.60));
    
    const img = getProductImage(p);
    const statusText = p.status_text || p.status || 'Undetected';
    const statusColor = p.status_color || '#10b981';

    return `
      <div class="product-card" data-product-id="${p.id}">
        <!-- 3D Box Banner Container with Radial Glow and Undetected Badge -->
        <div class="product-banner-wrapper" data-product-id="${p.id}">
          <img src="${img}" alt="${p.name}" class="product-banner-img" onerror="this.onerror=null; this.src='assets/fortnite.svg';">
          <div class="product-undetected-badge" style="border-color: ${statusColor}70; color: ${statusColor}; background: rgba(0, 0, 0, 0.78);">
            <span class="undetected-dot" style="background: ${statusColor}; box-shadow: 0 0 6px ${statusColor};"></span>
            <span>${statusText}</span>
          </div>
        </div>

        <!-- Product Title & Category Tag -->
        <div class="product-meta-row">
          <h3 class="product-title-text" data-product-id="${p.id}">${p.name}</h3>
          <span class="product-category-chip">${p.category}</span>
        </div>

        <!-- Bottom Action Row: Buy Now button on left, Starting at price on right -->
        <div class="product-card-bottom-row">
          <button class="buy-now-btn" data-product-id="${p.id}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            <span>Buy Now</span>
          </button>

          <div class="product-price-stack">
            <span class="starting-at-label">Starting at</span>
            <div class="price-value-highlight">
              <span class="price-currency-sign">$</span>${minPrice.toFixed(2)}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // Render Featured Best Sellers
  function renderFeatured() {
    if (!elements.featuredGrid) return;
    const featuredList = state.products.filter(p => p.bestseller || p.featured);
    const listToRender = (featuredList.length > 0) ? featuredList : state.products;
    if (listToRender.length === 0) {
      elements.featuredGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1; text-align: center; padding: 36px 20px;">
          <p style="color: var(--text-secondary); font-size: 14px;">No products currently active in shop.</p>
        </div>
      `;
      return;
    }
    elements.featuredGrid.innerHTML = listToRender.map(createProductCardHTML).join('');
    bindProductCardEvents(elements.featuredGrid);
  }

  // Render Full Catalog with Filtering
  function renderCatalog() {
    if (!elements.fullGrid) return;

    let filtered = state.products;

    if (state.selectedCategory !== 'ALL') {
      filtered = filtered.filter(p => p.category.toLowerCase() === state.selectedCategory.toLowerCase());
    }

    if (state.searchQuery) {
      filtered = filtered.filter(p => 
        p.name.toLowerCase().includes(state.searchQuery) ||
        (p.desc || p.description || '').toLowerCase().includes(state.searchQuery) ||
        p.category.toLowerCase().includes(state.searchQuery) ||
        (p.features && p.features.some(f => f.toLowerCase().includes(state.searchQuery)))
      );
    }

    if (filtered.length === 0) {
      elements.fullGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <p>No software builds matching "${state.searchQuery || state.selectedCategory}".</p>
          <button class="btn btn-secondary btn-sm" id="resetCatalogFilters">Reset Filters</button>
        </div>
      `;
      const resetBtn = document.getElementById('resetCatalogFilters');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          state.selectedCategory = 'ALL';
          state.searchQuery = '';
          if (elements.searchInput) elements.searchInput.value = '';
          document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
          const allChip = document.querySelector('.filter-chip[data-category="ALL"]');
          if (allChip) allChip.classList.add('active');
          renderCatalog();
        });
      }
      return;
    }

    elements.fullGrid.innerHTML = filtered.map(createProductCardHTML).join('');
    bindProductCardEvents(elements.fullGrid);
  }

  // Bind Clicks to Open Purchase Modal
  function bindProductCardEvents(container) {
    container.querySelectorAll('.buy-now-btn, .product-banner-wrapper, .product-title-text').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const card = btn.closest('.product-card');
        const prodId = parseInt(card.dataset.productId, 10);
        openProductModal(prodId);
      });
    });
  }

  // 3. Product Details & Purchase View (visuals.gg layout)
  function openProductModal(prodId) {
    const prod = state.products.find(p => p.id === prodId);
    if (!prod) return;

    const img = getProductImage(prod);
    const statusText = prod.status_text || prod.status || 'Undetected';
    const statusColor = prod.status_color || '#10b981';

    const currentVarId = selectedVariants[prodId] || (prod.variants && prod.variants[0] ? prod.variants[0].id : 'default');
    let currentVar = (prod.variants && prod.variants.length > 0)
      ? (prod.variants.find(v => v.id === currentVarId) || prod.variants[0])
      : { id: 'default', name: 'Standard Access', price: parseFloat(prod.price || 6.00) };

    const variantsList = (prod.variants && prod.variants.length > 0)
      ? prod.variants
      : [{ id: 'default', name: 'Standard Access', price: parseFloat(prod.price || 6.00) }];

    const variantsHTML = variantsList.map(v => {
      const isSelected = v.id === currentVar.id;
      const priceNum = typeof v.price === 'number' ? v.price : parseFloat(v.price || 0);
      return `
        <div class="v-variant-card ${isSelected ? 'selected' : ''}" data-variant-id="${v.id}">
          <span class="v-variant-name">${v.name}</span>
          <span class="v-variant-price-tag">$${priceNum.toFixed(2)}</span>
        </div>
      `;
    }).join('');

    elements.modalProductBody.innerHTML = `
      <!-- Breadcrumb -->
      <div class="v-breadcrumb">
        <span class="v-crumb-link" id="vBreadcrumbHome">Home</span>
        <span class="v-crumb-separator">/</span>
        <span class="v-crumb-link" id="vBreadcrumbProducts">Products</span>
        <span class="v-crumb-separator">/</span>
        <span class="v-crumb-current">${prod.name}</span>
      </div>

      <!-- Two-Column Product Hero -->
      <div class="v-product-hero">
        <!-- Left Column: Media Box & Showcase Toggle -->
        <div class="v-media-column">
          <div class="v-media-box" id="vMediaBox">
            <div class="v-media-image-view" id="vMediaImageView">
              <img src="${img}" alt="${prod.name}" class="v-box-render" onerror="this.onerror=null; this.src='assets/fortnite.svg';">
              <div class="v-radial-glow"></div>
            </div>
            <div class="v-media-video-view hidden" id="vMediaVideoView">
              <video id="vVideoFrame" class="v-video-frame" controls playsinline preload="none" poster="">
                <source src="showcase.mp4" type="video/mp4">
              </video>
            </div>
          </div>
          <button class="v-showcase-btn" id="vShowcaseToggle" type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
            <span id="vShowcaseBtnLabel">Show Showcase</span>
          </button>
        </div>

        <!-- Right Column: Details, Variants & Actions -->
        <div class="v-details-column">
          <div class="v-title-header">
            <div class="v-title-row">
              <h1 class="v-product-title">${prod.name}</h1>
              <div class="v-status-badge" style="border-color: ${statusColor}70; color: ${statusColor}; background: ${statusColor}18;">
                <span class="undetected-dot" style="background: ${statusColor}; box-shadow: 0 0 8px ${statusColor};"></span>
                <span>${statusText}</span>
              </div>
            </div>
            <span class="v-category-tag">${prod.category || 'Software'} &bull; Windows 10 & 11 All Builds</span>
          </div>

          <!-- Variants Stack -->
          <div class="v-variants-wrapper">
            <div class="v-section-label">Variants:</div>
            <div class="v-variants-stack">
              ${variantsHTML}
            </div>
          </div>

          <!-- Actions Row -->
          <div class="v-actions-row">
            <button class="v-buy-now-btn" id="vModalBuyNow" type="button">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>
              <span>Buy Now</span>
            </button>
            <button class="v-add-cart-btn" id="vModalAddToCart" type="button">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
              <span>Add To Cart</span>
            </button>
          </div>

          <!-- Specs Badges -->
          <div class="v-specs-badges">
            <div class="v-spec-item">
              <span class="v-spec-icon">⚡</span>
              <span>Owner-Verified Key & Loader Delivery</span>
            </div>
            <div class="v-spec-item">
              <span class="v-spec-icon">🛡️</span>
              <span>Ring-0 Kernel Hypervisor Integrity</span>
            </div>
            <div class="v-spec-item">
              <span class="v-spec-icon">💬</span>
              <span>24/7 Discord Ticket & Customer Support</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Section: Requirements -->
      <div class="v-section-block">
        <div class="v-watermark-header">
          <span class="v-watermark-text">REQUIREMENTS</span>
          <h2 class="v-section-title">System Requirements & Compatibility</h2>
        </div>

        <div class="v-requirements-grid">
          <div class="v-req-card">
            <span class="v-req-label">OPERATING SYSTEM</span>
            <span class="v-req-val">Windows 10 & 11 (All Versions)</span>
          </div>
          <div class="v-req-card">
            <span class="v-req-label">PROCESSORS</span>
            <span class="v-req-val">Intel & AMD Processors</span>
          </div>
          <div class="v-req-card">
            <span class="v-req-label">ANTI-CHEAT STATUS</span>
            <span class="v-req-val" style="color: ${statusColor};">${statusText} (Ring-0)</span>
          </div>
          <div class="v-req-card">
            <span class="v-req-label">DISPLAY MODE</span>
            <span class="v-req-val">Borderless & Windowed</span>
          </div>
          <div class="v-req-card">
            <span class="v-req-label">HWID SPOOFER</span>
            <span class="v-req-val">Built-in Kernel Virtualization</span>
          </div>
          <div class="v-req-card">
            <span class="v-req-label">PLATFORM / LAUNCHER</span>
            <span class="v-req-val">Steam, Epic, Battlenet & Riot</span>
          </div>
        </div>
      </div>

      <!-- Section: Official Build Description & Features (from SellAuth) -->
      <div class="v-section-block">
        <div class="v-watermark-header">
          <span class="v-watermark-text">SPECS</span>
          <h2 class="v-section-title">Product Description & Included Features</h2>
        </div>

        <div class="v-sellauth-desc-card">
          <div class="v-desc-badge-row">
            <span class="v-live-sync-pill"><span class="pulse-dot"></span> Live SellAuth Specification</span>
            <span class="v-desc-sku">Build #${prod.id} &bull; ${prod.category || 'Software'}</span>
          </div>
          <div class="v-sellauth-html-content">
            ${(prod.description || prod.desc) ? (prod.description || prod.desc) : '<div class="empty-desc">No additional documentation provided for this build in SellAuth.</div>'}
          </div>
        </div>
      </div>
    `;

    // 1. Variant card click handlers
    elements.modalProductBody.querySelectorAll('.v-variant-card').forEach(card => {
      card.addEventListener('click', () => {
        const vId = card.dataset.variantId;
        selectedVariants[prodId] = vId;
        currentVar = variantsList.find(v => String(v.id) === String(vId)) || currentVar;

        elements.modalProductBody.querySelectorAll('.v-variant-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
      });
    });

    // 2. Showcase Toggle Button
    const showcaseToggle = document.getElementById('vShowcaseToggle');
    const mediaImgView = document.getElementById('vMediaImageView');
    const mediaVidView = document.getElementById('vMediaVideoView');
    const showcaseLabel = document.getElementById('vShowcaseBtnLabel');
    const videoFrame = document.getElementById('vVideoFrame');
    let showingVideo = false;

    if (showcaseToggle) {
      showcaseToggle.addEventListener('click', () => {
        showingVideo = !showingVideo;
        if (showingVideo) {
          mediaImgView.classList.add('hidden');
          mediaVidView.classList.remove('hidden');
          showcaseLabel.textContent = 'Show Product';
          if (videoFrame) {
            videoFrame.play().catch(() => {});
          }
        } else {
          mediaVidView.classList.add('hidden');
          mediaImgView.classList.remove('hidden');
          showcaseLabel.textContent = 'Show Showcase';
          if (videoFrame) videoFrame.pause();
        }
      });
    }

    // 3. Breadcrumb navigation
    const bHome = document.getElementById('vBreadcrumbHome');
    const bProducts = document.getElementById('vBreadcrumbProducts');
    if (bHome) {
      bHome.addEventListener('click', () => {
        elements.productModal.classList.remove('open');
        const homeTab = document.querySelector('.nav-tab[data-target="home"]');
        if (homeTab) homeTab.click();
      });
    }
    if (bProducts) {
      bProducts.addEventListener('click', () => {
        elements.productModal.classList.remove('open');
        const prodTab = document.querySelector('.nav-tab[data-target="products"]');
        if (prodTab) prodTab.click();
      });
    }

    // 4. Action Buttons
    const buyBtn = document.getElementById('vModalBuyNow');
    if (buyBtn) {
      buyBtn.addEventListener('click', () => {
        elements.productModal.classList.remove('open');
        openCustomCheckout([{
          productId: prod.id,
          productName: prod.name,
          category: prod.category,
          variantId: currentVar.id,
          variantName: currentVar.name,
          price: currentVar.price,
          quantity: 1,
          image: img
        }]);
      });
    }

    const addBtn = document.getElementById('vModalAddToCart');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        addToCart(prod, currentVar);
        elements.productModal.classList.remove('open');
        openCartDrawer();
      });
    }

    elements.productModal.classList.add('open');
  }

  // 4. Shopping Cart Management
  function setupCart() {
    function openCart() {
      elements.cartOverlay.classList.add('open');
    }
    function closeCart() {
      elements.cartOverlay.classList.remove('open');
    }

    window.openCartDrawer = openCart;

    elements.cartTrigger.addEventListener('click', openCart);
    elements.cartCloseBtn.addEventListener('click', closeCart);
    elements.cartOverlay.addEventListener('click', (e) => {
      if (e.target === elements.cartOverlay) closeCart();
    });

    // Apply Coupon Code (public promos, account-locked Advent rewards, and
    // owner-issued grants that are verified against the signed-in email).
    if (elements.applyCouponBtn) {
      elements.applyCouponBtn.addEventListener('click', async () => {
        const rawCode = (elements.couponInput.value || '').trim();
        if (!rawCode) return;

        const resolved = resolvePromoCode(rawCode);
        if (!resolved) {
          elements.couponMessage.textContent = `Promo code "${rawCode.toUpperCase()}" is invalid or expired.`;
          elements.couponMessage.className = 'coupon-msg error';
        } else if (resolved.error) {
          elements.couponMessage.textContent = resolved.error;
          elements.couponMessage.className = 'coupon-msg error';
        } else if (resolved.server) {
          const email = (customerSession && customerSession.email) || '';
          if (!email) {
            elements.couponMessage.textContent = 'Log in to your account, or apply this owner code at checkout where you enter your delivery email.';
            elements.couponMessage.className = 'coupon-msg error';
            return;
          }
          try {
            const quote = await orderApi('previewCoupon', { coupon: resolved.code, email });
            applyPromo(quote.coupon, quote.rate, 'Owner grant');
            if (typeof showToast === 'function') showToast(`Owner grant applied: ${Math.round(quote.rate * 100)}% off!`);
          } catch (error) {
            elements.couponMessage.textContent = error.message || 'This owner grant could not be verified.';
            elements.couponMessage.className = 'coupon-msg error';
          }
        } else {
          applyPromo(resolved.code, resolved.rate, 'Promo code');
          if (typeof showToast === 'function') showToast(`Promo code applied: ${Math.round(resolved.rate * 100)}% off!`);
        }
        updateCartUI();
      });
    }

    // Checkout Button
    if (elements.cartCheckoutBtn) {
      elements.cartCheckoutBtn.addEventListener('click', () => {
        if (state.cart.length === 0) return;
        closeCart();
        openCustomCheckout(state.cart);
      });
    }
  }

  function addToCart(product, variant) {
    const existingIndex = state.cart.findIndex(
      item => item.productId === product.id && item.variantId === variant.id
    );

    if (existingIndex > -1) {
      state.cart[existingIndex].quantity += 1;
    } else {
      if (typeof showToast === 'function') showToast(`Added ${item.productName} to cart!`);
      state.cart.push({
        productId: product.id,
        productName: product.name,
        category: product.category,
        variantId: variant.id,
        variantName: variant.name,
        price: variant.price,
        quantity: 1
      });
    }

    saveCart();
    updateCartUI();
  }

  function saveCart() {
    localStorage.setItem('deepsense_cart', JSON.stringify(state.cart));
  }

  function updateCartUI() {
    const totalCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
    elements.cartBadge.textContent = totalCount;

    if (state.cart.length === 0) {
      elements.cartItemsList.innerHTML = `
        <div class="empty-cart-state">
          <p>Your shopping cart is currently empty.</p>
          <button class="btn btn-secondary btn-sm nav-trigger" data-target="products">Browse Products</button>
        </div>
      `;
      elements.cartSubtotal.textContent = '$0.00';
      elements.cartTotal.textContent = '$0.00';
      elements.discountLine.classList.add('hidden');
      return;
    }

    let subtotal = 0;
    elements.cartItemsList.innerHTML = state.cart.map((item, idx) => {
      const itemSubtotal = item.price * item.quantity;
      subtotal += itemSubtotal;

      return `
        <div class="cart-item-row">
          <div class="cart-item-header">
            <div>
              <h4 class="cart-item-title">${item.productName}</h4>
              <span class="cart-item-variant">${item.variantName}</span>
            </div>
            <button class="cart-item-remove" data-cart-index="${idx}" title="Remove item">&times;</button>
          </div>
          <div class="cart-item-footer">
            <div class="qty-control">
              <button class="qty-btn" data-action="dec" data-cart-index="${idx}">-</button>
              <span class="qty-number">${item.quantity}</span>
              <button class="qty-btn" data-action="inc" data-cart-index="${idx}">+</button>
            </div>
            <span class="cart-item-price">$${itemSubtotal.toFixed(2)}</span>
          </div>
        </div>
      `;
    }).join('');

    // Bind quantity and remove buttons
    elements.cartItemsList.querySelectorAll('.cart-item-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.cartIndex, 10);
        state.cart.splice(idx, 1);
        saveCart();
        updateCartUI();
      });
    });

    elements.cartItemsList.querySelectorAll('.qty-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.cartIndex, 10);
        const action = btn.dataset.action;
        if (action === 'inc') {
          state.cart[idx].quantity += 1;
        } else if (action === 'dec') {
          state.cart[idx].quantity -= 1;
          if (state.cart[idx].quantity <= 0) {
            state.cart.splice(idx, 1);
          }
        }
        saveCart();
        updateCartUI();
      });
    });

    // Summary math
    const discountAmount = subtotal * state.discountRate;
    const finalTotal = Math.max(0, subtotal - discountAmount);

    elements.cartSubtotal.textContent = `$${subtotal.toFixed(2)}`;
    if (state.discountRate > 0) {
      elements.discountLine.classList.remove('hidden');
      elements.cartDiscount.textContent = `-$${discountAmount.toFixed(2)}`;
    } else {
      elements.discountLine.classList.add('hidden');
    }
    elements.cartTotal.textContent = `$${finalTotal.toFixed(2)}`;
  }

  // ========================================================
  // BESPOKE CUSTOM CHECKOUT ENGINE (SellAuth API Integration)
  // ========================================================
  function openCustomCheckout(items) {
    if (!items || !Array.isArray(items) || items.length === 0) {
      if (state.cart.length > 0) {
        items = state.cart;
      } else {
        alert('Please select a product variant to proceed with checkout.');
        return;
      }
    }

    let checkoutItems = items.map(item => ({
      productId: item.productId,
      productName: item.productName || item.name || 'Game Software',
      category: item.category || 'Software',
      variantId: item.variantId,
      variantName: item.variantName || 'Access Key',
      price: typeof item.price === 'number' ? item.price : parseFloat(item.price || 0),
      quantity: item.quantity || 1,
      image: item.image || 'assets/fortnite.svg'
    }));

    let currentDiscountRate = state.discountRate || 0;
    let appliedCouponCode = state.appliedCoupon || '';
    let selectedPaymentGateway = 'CASHAPP';
    let checkoutRendered = false;

    // Applying a coupon re-renders the checkout. Keep the details the customer
    // already typed so a grant code does not wipe their email or password.
    const checkoutDraft = {
      email: (customerSession && customerSession.email) || '',
      password: '',
      discord: '',
      joined: false
    };

    function renderCheckoutView() {
      resetOrderChecker();

      if (checkoutRendered) {
        const liveEmail = document.getElementById('coEmail');
        if (liveEmail) checkoutDraft.email = liveEmail.value;
        const livePassword = document.getElementById('coPassword');
        if (livePassword) checkoutDraft.password = livePassword.value;
        const liveDiscord = document.getElementById('coDiscord');
        if (liveDiscord) checkoutDraft.discord = liveDiscord.value;
        const liveJoined = document.getElementById('coJoinedDiscord');
        if (liveJoined) checkoutDraft.joined = liveJoined.checked;
      }
      checkoutRendered = true;

      const enabledGateways = getStoredPayments().filter(gateway => gateway && gateway.enabled);
      if (!enabledGateways.some(gateway => gateway.id === selectedPaymentGateway)) {
        selectedPaymentGateway = enabledGateways.length > 0 ? enabledGateways[0].id : '';
      }
      const selectedGateway = enabledGateways.find(gateway => gateway.id === selectedPaymentGateway) || null;
      const needDiscord = requiresDiscordGateway(selectedGateway);

      const subtotal = checkoutItems.reduce((acc, it) => acc + (it.price * it.quantity), 0);
      const discount = subtotal * currentDiscountRate;
      const total = Math.max(0, subtotal - discount);

      const itemsHTML = checkoutItems.map(item => `
        <div class="checkout-item-row">
          <img src="${item.image}" alt="${item.productName}" class="checkout-item-thumb" onerror="this.onerror=null; this.src='assets/fortnite.svg';">
          <div class="checkout-item-meta">
            <div class="checkout-item-name">${item.productName}</div>
            <span class="checkout-item-variant-pill">${item.variantName} &bull; Qty ${item.quantity}</span>
          </div>
          <div class="checkout-item-price-tag">$${(item.price * item.quantity).toFixed(2)}</div>
        </div>
      `).join('');

      elements.checkoutModalBody.innerHTML = `
        <div class="checkout-bento-grid">
          <!-- Left Column: Order Summary -->
          <div class="checkout-summary-pane">
            <div class="checkout-items-card">
              <div style="font-size: 12px; font-weight: 700; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">
                Order Summary (${checkoutItems.length} item${checkoutItems.length > 1 ? 's' : ''})
              </div>
              ${itemsHTML}
            </div>

            <!-- Coupon Code Input -->
            <div class="checkout-coupon-row">
              <input type="text" class="checkout-coupon-input" id="checkoutCouponInput" placeholder="Promo code..." value="${appliedCouponCode}">
              <button class="checkout-coupon-btn" id="checkoutApplyCouponBtn" type="button">Apply</button>
            </div>
            <div id="checkoutCouponFeedback" style="font-size: 11px; margin-top: -12px; min-height: 14px;"></div>

            <!-- Price Breakdown Table -->
            <div class="checkout-breakdown-card">
              <div class="checkout-calc-line">
                <span>Subtotal</span>
                <span id="coSubtotal">$${subtotal.toFixed(2)} USD</span>
              </div>
              ${discount > 0 ? `
                <div class="checkout-calc-line" style="color: #10b981;">
                  <span>Promo Discount (${(currentDiscountRate * 100).toFixed(0)}%)</span>
                  <span>-$${discount.toFixed(2)} USD</span>
                </div>
              ` : ''}
              <div class="checkout-calc-line">
                <span>Instant License Provisioning</span>
                <span style="color: #10b981; font-weight: 700;">FREE ($0.00)</span>
              </div>
              <div class="checkout-calc-line total">
                <span>Total Amount Due</span>
                <span class="checkout-total-val" id="coTotal">$${total.toFixed(2)} USD</span>
              </div>
            </div>

            <!-- Available store credit (shown for Customer Balance) -->
            <div class="checkout-balance-card" id="checkoutBalanceCard" style="display: none;">
              <div class="checkout-balance-head">
                <span>Customer Balance</span>
                <button type="button" class="checkout-balance-refresh" id="checkoutBalanceRefresh">Refresh</button>
              </div>
              <div class="checkout-balance-body" id="checkoutBalanceBody"></div>
            </div>

            <!-- Trust Perks -->
            <div class="checkout-perks-row">
              <div class="checkout-perk-item">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                <span>Keys released only after an owner verifies your payment</span>
              </div>
              <div class="checkout-perk-item">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                <span>Ring-0 signature randomized on every injection</span>
              </div>
              <div class="checkout-perk-item">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                <span>Official Discord ticket support at discord.gg/deepsense</span>
              </div>
            </div>
          </div>

          <!-- Right Column: Delivery Email & Payment Selector -->
          <div class="checkout-details-pane">
            <form id="customCheckoutForm" style="display: flex; flex-direction: column; gap: 18px;">
              <div class="checkout-field">
                <label class="checkout-label" for="coEmail">
                  <span>Delivery Email Address</span>
                  <span class="req">* Required</span>
                </label>
                <input type="email" id="coEmail" class="checkout-input" placeholder="e.g. your-email@gmail.com" required autocomplete="email" value="${escapeHtml(checkoutDraft.email)}">
                <span class="checkout-hint">Your private license key, loader download link, and setup guide will be dispatched here.</span>
              </div>

              <div class="checkout-field">
                <label class="checkout-label" for="coPassword">
                  <span>Customer Panel Password</span>
                  <span class="req">* New customers</span>
                </label>
                <input type="password" id="coPassword" class="checkout-input" placeholder="At least 8 characters" minlength="8" maxlength="128" autocomplete="new-password" value="${escapeHtml(checkoutDraft.password)}">
                <span class="checkout-hint" id="coPasswordHint">Choose a password to log in and see your orders and keys. Already registered? Your existing password stays the same.</span>
              </div>

              <div class="checkout-field">
                <label class="checkout-label" for="coDiscord">
                  <span>Discord Tag / Handle</span>
                  <span class="req" id="coDiscordReq" style="${needDiscord ? '' : 'display: none;'}">* Required</span>
                </label>
                <input type="text" id="coDiscord" class="checkout-input" placeholder="e.g. username#0000 or @handle" ${needDiscord ? 'required' : ''} value="${escapeHtml(checkoutDraft.discord)}">
                <span class="checkout-hint" id="coDiscordHint">${needDiscord
                  ? 'Required for this payment method. Join the Discord first - staff verifies your payment there.'
                  : 'Optional. Used for customer VIP role assignment in discord.gg/deepsense.'}</span>
              </div>

              <div class="checkout-discord-gate" id="coDiscordGate" style="${needDiscord ? '' : 'display: none;'}">
                <div class="checkout-discord-gate-title">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 9v4"></path><path d="M12 17h.01"></path><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path></svg>
                  <span>Discord membership required</span>
                </div>
                <p id="coDiscordExplanation">
                  ${isCardGateway(selectedGateway)
                    ? `Buy enough <strong>$1 Apple Gift Card keys</strong> on Eneba to cover your order total, then open a ticket in <strong>discord.gg/deepsense</strong> with your Order ID and the gift card codes. An owner verifies before releasing keys.`
                    : `<strong>${escapeHtml(selectedGateway ? selectedGateway.name : 'This gateway')}</strong> payments are
                       verified manually. Join <strong>discord.gg/deepsense</strong>, open a ticket with your
                       Order ID and payment proof, and an owner will release your license there.`}
                </p>
                <a href="${ENEBA_CARD_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" id="coEnebaBtn" style="${isCardGateway(selectedGateway) ? '' : 'display: none;'}">Buy Gift Card on Eneba &rarr;</a>
                <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-discord btn-sm">Join Discord &rarr;</a>
                <label class="checkout-discord-confirm">
                  <input type="checkbox" id="coJoinedDiscord" ${checkoutDraft.joined ? 'checked' : ''}>
                  <span>I have joined discord.gg/deepsense and will open a ticket to verify my payment.</span>
                </label>
              </div>

              <!-- Payment Method Grid (Dynamic Owner Gateways) -->
              <div class="checkout-field">
                <label class="checkout-label">
                  <span>Select Payment Gateway</span>
                  <span style="color: #10b981; font-size: 10px; font-weight: 700;">0% Fee</span>
                </label>
                <div class="checkout-methods-grid">
                  ${enabledGateways.length === 0
                    ? '<div class="checkout-no-gateways">No payment gateways are enabled. Contact support on Discord.</div>'
                    : enabledGateways.map(gateway => {
                        const discordNeeded = requiresDiscordGateway(gateway);
                        return `
                          <div class="payment-card ${selectedPaymentGateway === gateway.id ? 'active' : ''}" data-gateway="${escapeHtml(gateway.id)}">
                            <div class="payment-card-top">
                              <span class="payment-card-name">${escapeHtml(gateway.name)}</span>
                              <span class="payment-card-indicator"></span>
                            </div>
                            <span class="payment-card-sub">${escapeHtml(gateway.sub || '')}</span>
                            <span class="payment-card-tag ${discordNeeded ? 'discord' : 'instant'}">${discordNeeded ? 'Discord required' : 'No Discord needed'}</span>
                          </div>
                        `;
                      }).join('')}
                </div>
              </div>

              <!-- Agreement -->
              <div style="display: flex; align-items: flex-start; gap: 8px; font-size: 12px; color: #a1a1aa; line-height: 1.4;">
                <input type="checkbox" id="coTerms" checked required style="margin-top: 2px; accent-color: var(--color-orange);">
                <label for="coTerms" style="cursor: pointer;">
                  I understand my license key is held securely and released only after an owner verifies my payment, and that keys are non-refundable once activated.
                </label>
              </div>

              <div class="checkout-form-error" id="coFormError" style="display: none;"></div>

              <!-- CTA Submit -->
              <button type="submit" class="checkout-cta-btn" id="coSubmitBtn" ${enabledGateways.length === 0 ? 'disabled' : ''}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                <span>Complete Order &bull; Pay $${total.toFixed(2)} USD</span>
              </button>
              <p class="checkout-verification-note">&#128274; Verification queue: no license key is ever dispatched automatically at checkout.</p>
            </form>
          </div>
        </div>
      `;

      let checkoutBalance = null;
      let balanceEmailTimer = null;

      function checkoutTotalNow() {
        const subtotal = checkoutItems.reduce((acc, it) => acc + it.price * it.quantity, 0);
        return Math.max(0, subtotal - subtotal * currentDiscountRate);
      }

      function usesCustomerBalance() {
        const id = String(selectedPaymentGateway || '').toUpperCase();
        return id === 'BALANCE' || id === 'CUSTOMER_BALANCE' || id === 'STORE_BALANCE';
      }

      function paintCheckoutBalance() {
        const body = document.getElementById('checkoutBalanceBody');
        if (!body || !checkoutBalance) return;
        const totalNow = checkoutTotalNow();
        const enough = checkoutBalance.balance + 0.001 >= totalNow;
        body.innerHTML = `
          <div class="checkout-balance-row">
            <span>Available balance</span>
            <strong>$${checkoutBalance.balance.toFixed(2)} USD</strong>
          </div>
          <div class="checkout-balance-row">
            <span>Order total</span>
            <strong>$${totalNow.toFixed(2)} USD</strong>
          </div>
          <div class="checkout-balance-row ${enough ? 'enough' : 'short'}">
            <span>${enough ? 'Balance after order' : 'Additional credit needed'}</span>
            <strong>$${Math.abs(checkoutBalance.balance - totalNow).toFixed(2)} USD</strong>
          </div>
          ${enough ? '' : '<p class="checkout-balance-note">Only the owner can add credit. Contact support to top up your balance before ordering.</p>'}
        `;
      }

      async function refreshCheckoutBalance() {
        const card = document.getElementById('checkoutBalanceCard');
        const body = document.getElementById('checkoutBalanceBody');
        checkoutBalance = null;
        if (!card || !body) return null;

        if (!usesCustomerBalance()) {
          card.style.display = 'none';
          return null;
        }
        card.style.display = 'block';

        const emailInput = document.getElementById('coEmail');
        const email = ((emailInput && emailInput.value) || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          body.innerHTML = '<p class="checkout-balance-note">Enter your delivery email above to see your available balance.</p>';
          return null;
        }

        body.innerHTML = '<p class="checkout-balance-note">Checking your balance...</p>';
        try {
          const data = await balanceApi('lookup', { email });
          if (!document.getElementById('checkoutBalanceCard')) return null;
          checkoutBalance = { email: data.email || email.toLowerCase(), balance: Number(data.balance) || 0 };
          paintCheckoutBalance();
          return checkoutBalance;
        } catch (error) {
          body.innerHTML = `<p class="checkout-balance-note" style="color: #ef4444;">${escapeHtml(error.message || 'Could not load your balance.')}</p>`;
          return null;
        }
      }

      const checkoutEmailInput = document.getElementById('coEmail');
      if (checkoutEmailInput) {
        checkoutEmailInput.addEventListener('input', () => {
          if (!usesCustomerBalance()) return;
          if (balanceEmailTimer) clearTimeout(balanceEmailTimer);
          balanceEmailTimer = setTimeout(() => refreshCheckoutBalance(), 500);
        });
      }
      const balanceRefreshBtn = document.getElementById('checkoutBalanceRefresh');
      if (balanceRefreshBtn) balanceRefreshBtn.addEventListener('click', () => refreshCheckoutBalance());
      refreshCheckoutBalance();

      function syncDiscordGate() {
        const gateway = enabledGateways.find(g => g.id === selectedPaymentGateway) || null;
        const discordNeeded = requiresDiscordGateway(gateway);
        const gate = document.getElementById('coDiscordGate');
        const req = document.getElementById('coDiscordReq');
        const hint = document.getElementById('coDiscordHint');
        const discordInput = document.getElementById('coDiscord');
        const joinedInput = document.getElementById('coJoinedDiscord');
        const explanation = document.getElementById('coDiscordExplanation');
        const enebaBtn = document.getElementById('coEnebaBtn');

        if (explanation) {
          explanation.innerHTML = isCardGateway(gateway)
            ? 'Buy enough <strong>$1 Apple Gift Card keys</strong> on Eneba to cover your order total, then open a ticket in <strong>discord.gg/deepsense</strong> with your Order ID and the gift card codes. An owner verifies before releasing keys.'
            : `<strong>${escapeHtml(gateway ? gateway.name : 'This gateway')}</strong> payments are verified manually. Join <strong>discord.gg/deepsense</strong>, open a ticket with your Order ID and payment proof, and an owner will release your license there.`;
        }
        if (enebaBtn) enebaBtn.style.display = isCardGateway(gateway) ? '' : 'none';

        if (gate) gate.style.display = discordNeeded ? '' : 'none';
        if (req) req.style.display = discordNeeded ? '' : 'none';
        if (discordInput) {
          discordInput.required = discordNeeded;
          if (!discordNeeded) discordInput.value = '';
        }
        if (joinedInput && !discordNeeded) joinedInput.checked = false;
        if (hint) {
          hint.textContent = discordNeeded
            ? 'Required for this payment method. Join the Discord first - staff verifies your payment there.'
            : 'Optional. Used for customer VIP role assignment in discord.gg/deepsense.';
        }
      }

      // Gateway selection
      elements.checkoutModalBody.querySelectorAll('.payment-card').forEach(card => {
        card.addEventListener('click', () => {
          selectedPaymentGateway = card.dataset.gateway;
          elements.checkoutModalBody.querySelectorAll('.payment-card').forEach(c => c.classList.remove('active'));
          card.classList.add('active');
          syncDiscordGate();
          refreshCheckoutBalance();
        });
      });

      // Coupon application
      const couponInput = document.getElementById('checkoutCouponInput');
      const couponBtn = document.getElementById('checkoutApplyCouponBtn');
      const couponFeedback = document.getElementById('checkoutCouponFeedback');

      if (couponBtn && couponInput) {
        couponBtn.addEventListener('click', async () => {
          const rawCode = couponInput.value.trim();
          if (!rawCode) return;

          const resolved = resolvePromoCode(rawCode);

          // Owner-issued grants are private, so the rate comes from the server
          // after it checks the code against the entered delivery email.
          if (resolved && resolved.server) {
            const emailInput = document.getElementById('coEmail');
            const email = ((emailInput && emailInput.value) || '').trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              couponFeedback.style.color = '#ef4444';
              couponFeedback.textContent = 'Enter your delivery email above first so we can verify this code.';
              return;
            }
            couponBtn.disabled = true;
            try {
              const quote = await orderApi('previewCoupon', { coupon: resolved.code, email });
              appliedCouponCode = quote.coupon;
              currentDiscountRate = quote.rate;
              state.appliedCoupon = appliedCouponCode;
              state.discountRate = currentDiscountRate;
              renderCheckoutView();
              const freshFeedback = document.getElementById('checkoutCouponFeedback');
              if (freshFeedback) {
                freshFeedback.style.color = '#10b981';
                freshFeedback.textContent = `Owner grant "${appliedCouponCode}" applied (${Math.round(currentDiscountRate * 100)}% off)!`;
              }
              if (typeof showToast === 'function') showToast(`Owner grant applied: ${Math.round(currentDiscountRate * 100)}% off!`);
            } catch (error) {
              couponBtn.disabled = false;
              couponFeedback.style.color = '#ef4444';
              couponFeedback.textContent = error.message || 'This owner grant could not be verified.';
            }
            return;
          }

          if (!resolved) {
            couponFeedback.style.color = '#ef4444';
            couponFeedback.textContent = 'Invalid or expired promotional code.';
          } else if (resolved.error) {
            couponFeedback.style.color = '#ef4444';
            couponFeedback.textContent = resolved.error;
          } else {
            appliedCouponCode = resolved.code;
            currentDiscountRate = resolved.rate;
            state.appliedCoupon = appliedCouponCode;
            state.discountRate = currentDiscountRate;
            renderCheckoutView();
            const freshFeedback = document.getElementById('checkoutCouponFeedback');
            if (freshFeedback) {
              freshFeedback.style.color = '#10b981';
              freshFeedback.textContent = `Promo code "${appliedCouponCode}" applied (${Math.round(currentDiscountRate * 100)}% off)!`;
            }
            if (typeof showToast === 'function') showToast(`Promo code applied: ${Math.round(currentDiscountRate * 100)}% off!`);
          }
        });
      }

      // Handle Checkout Form Submission
      const form = document.getElementById('customCheckoutForm');
      if (form) {
        form.addEventListener('submit', async (e) => {
          e.preventDefault();

          const emailInput = document.getElementById('coEmail');
          const passwordInput = document.getElementById('coPassword');
          const discordInput = document.getElementById('coDiscord');
          const joinedInput = document.getElementById('coJoinedDiscord');
          const termsInput = document.getElementById('coTerms');
          const submitBtn = document.getElementById('coSubmitBtn');
          const errorBox = document.getElementById('coFormError');

          const email = ((emailInput && emailInput.value) || '').trim();
          const password = ((passwordInput && passwordInput.value) || '');
          const discord = ((discordInput && discordInput.value) || '').trim();
          const gateway = enabledGateways.find(g => g.id === selectedPaymentGateway) || null;
          const discordNeeded = requiresDiscordGateway(gateway);

          function showFormError(message, focusTarget) {
            if (errorBox) {
              errorBox.textContent = message;
              errorBox.style.display = 'block';
            }
            if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
          }

          if (errorBox) {
            errorBox.textContent = '';
            errorBox.style.display = 'none';
          }

          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showFormError('Enter a valid delivery email address.', emailInput);
            return;
          }
          if (password && (password.length < 8 || password.length > 128)) {
            showFormError('Your Customer Panel password must be at least 8 characters.', passwordInput);
            return;
          }
          if (!gateway) {
            showFormError('Select a payment gateway to continue.');
            return;
          }
          if (discordNeeded && !discord) {
            showFormError('Enter your Discord handle - it is required for this payment method.', discordInput);
            return;
          }
          if (discordNeeded && !(joinedInput && joinedInput.checked)) {
            showFormError('Confirm that you joined the Discord before continuing.', joinedInput);
            return;
          }
          if (termsInput && !termsInput.checked) {
            showFormError('Accept the purchase terms to continue.', termsInput);
            return;
          }

          const subtotalNow = checkoutItems.reduce((acc, it) => acc + it.price * it.quantity, 0);
          const totalNow = Math.max(0, subtotalNow - subtotalNow * currentDiscountRate);

          if (usesCustomerBalance()) {
            const fresh = await refreshCheckoutBalance();
            if (!fresh) {
              showFormError('Could not verify your Customer Balance. Please refresh and try again.');
              return;
            }
            if (fresh.balance + 0.001 < totalNow) {
              showFormError(
                `Your balance is $${fresh.balance.toFixed(2)} but this order totals $${totalNow.toFixed(2)}. Only the owner can add credit - contact support to top up.`
              );
              return;
            }
          }

          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = `
              <svg class="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle><path d="M12 2a10 10 0 0 1 10 10"></path></svg>
              <span>Creating your order...</span>
            `;
          }

          try {
            const created = await orderApi('create', {
              email,
              password,
              discord,
              joinedDiscord: discordNeeded ? !!(joinedInput && joinedInput.checked) : false,
              gatewayId: gateway.id,
              gatewayName: gateway.name,
              coupon: appliedCouponCode,
              discountRate: currentDiscountRate,
              items: checkoutItems.map(item => ({
                productId: item.productId,
                variantId: item.variantId,
                productName: item.productName,
                variantName: item.variantName,
                quantity: item.quantity,
                price: item.price
              }))
            });

            state.cart = [];
            saveCart();
            updateCartUI();

            renderOrderVerification(created.order, gateway, {
              email,
              discord,
              total: (created.order && Number(created.order.total)) || totalNow
            });
          } catch (error) {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.innerHTML = `
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                <span>Complete Order &bull; Pay $${totalNow.toFixed(2)} USD</span>
              `;
            }
            showFormError(error.message || 'Could not create your order. Please try again.');
          }
        });
      }
    }

    renderCheckoutView();
    elements.checkoutModal.classList.add('open');
  }

  // ---------------------------------------------------------------------------
  // PURCHASE VERIFICATION CHECKER
  // Orders start as Pending. No key is dispatched by the browser: an owner
  // verifies the payment in the Owner Console, which is the only place keys
  // are removed from stock and attached to the order.
  // ---------------------------------------------------------------------------
  let activeOrderId = '';
  let activeOrderEmail = '';
  let activeOrderStatus = '';
  let activeOrderAddress = '';
  let orderPollTimer = null;

  function stopOrderPolling() {
    if (orderPollTimer) {
      clearInterval(orderPollTimer);
      orderPollTimer = null;
    }
  }

  function resetOrderChecker() {
    stopOrderPolling();
    activeOrderId = '';
    activeOrderEmail = '';
    activeOrderStatus = '';
    activeOrderAddress = '';
  }

  function orderStatusMeta(status) {
    if (status === 'fulfilled') return { label: 'Verified & Dispatched', color: '#10b981' };
    if (status === 'rejected') return { label: 'Rejected', color: '#ef4444' };
    return { label: 'Pending Verification', color: '#f59e0b' };
  }

  function renderOrderKeys(keys) {
    if (!Array.isArray(keys) || keys.length === 0) return '';
    return `
      <div class="order-keys-card">
        <div class="order-keys-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span>Verified keys released by the owner</span>
        </div>
        ${keys.map(item => `
          <div class="order-key-row">
            <span>${escapeHtml(item.productName)} (${escapeHtml(item.variantName)})</span>
            <code>${escapeHtml(item.key)}</code>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderCustomerOrderResult(container, order) {
    if (!container || !order) return;
    const meta = orderStatusMeta(order.status);
    const items = Array.isArray(order.items) ? order.items : [];
    const keysHTML = order.status === 'fulfilled'
      ? renderOrderKeys(order.delivery && order.delivery.keys)
      : '<div class="order-mini-row"><span>License keys are held until an owner verifies payment.</span></div>';

    container.innerHTML = `
      <div class="customer-order-result">
        <div class="customer-order-title">
          <strong>Order ${escapeHtml(order.id)}</strong>
          <span class="order-status-pill" style="color: ${meta.color}; border-color: ${meta.color}66; background: ${meta.color}18;">${meta.label}</span>
        </div>
        <div class="order-mini-row"><span>Payment method</span><strong>${escapeHtml(order.gatewayName || 'Gateway')}</strong></div>
        <div class="order-mini-row"><span>Discord verification</span><strong>${order.requiresDiscord ? 'Required' : 'Not required'}</strong></div>
        <div class="order-mini-row"><span>Total</span><strong>$${(Number(order.total) || 0).toFixed(2)} USD</strong></div>
        <div class="order-mini-row"><span>Items</span><strong>${items.map(item => `${escapeHtml(item.quantity)}x ${escapeHtml(item.productName)} (${escapeHtml(item.variantName)})`).join(', ')}</strong></div>
        ${order.status === 'pending' && isCardGateway({ id: order.gatewayId, name: order.gatewayName }) ? `
          <div class="order-pay-note discord">
            <strong>Buy on Eneba, then confirm in a ticket</strong>
            <span>Purchase $${(Number(order.total) || 0).toFixed(2)} worth of $1 Apple Gift Card keys on Eneba, then open a ticket with Order ID <code>${escapeHtml(order.id)}</code> and the codes.</span>
            <a href="${ENEBA_CARD_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open Eneba Gift Card Page &rarr;</a>
          </div>
        ` : ''}
        ${order.rejectionReason ? `<div class="order-reject-note"><span>${escapeHtml(order.rejectionReason)}</span></div>` : ''}
        ${keysHTML}
      </div>
    `;
  }

  function activateCustomerTab(which) {
    const showKeys = which !== 'lookup';
    const keysPane = document.getElementById('customerPaneKeys');
    const lookupPane = document.getElementById('customerPaneLookup');
    if (keysPane) keysPane.style.display = showKeys ? '' : 'none';
    if (lookupPane) lookupPane.style.display = showKeys ? 'none' : '';

    for (const [id, active] of [['customerTabKeys', showKeys], ['customerTabLookup', !showKeys]]) {
      const button = document.getElementById(id);
      if (!button) continue;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    }
  }

  // logged-in Customer Panel: account view + "My Keys" orders
  function renderCustomerAccount() {
    const section = document.getElementById('customerLoginSection');
    const view = document.getElementById('customerAccountView');
    if (!section || !view) return;

    if (!customerSession || !customerSession.token) {
      section.style.display = '';
      view.style.display = 'none';
      return;
    }

    section.style.display = 'none';
    view.style.display = '';
    const emailEl = document.getElementById('customerAccountEmail');
    if (emailEl) emailEl.textContent = customerSession.email;

    const balanceBox = document.getElementById('customerAccountBalance');
    if (balanceBox) {
      balanceBox.innerHTML = '<div class="customer-balance-top"><span>Checking balance...</span></div>';
      balanceApi('lookup', { email: customerSession.email })
        .then(data => {
          if (!customerSession || !document.getElementById('customerAccountBalance')) return;
          const box = document.getElementById('customerAccountBalance');
          box.innerHTML = `
            <div class="customer-balance-top">
              <span>Available Customer Balance</span>
              <strong>$${(Number(data.balance) || 0).toFixed(2)} USD</strong>
            </div>
            <div class="customer-balance-foot">Credit is added by the owner only and is used when you pay with Customer Balance.</div>
          `;
        })
        .catch(() => {
          const box = document.getElementById('customerAccountBalance');
          if (box) box.innerHTML = '<div class="customer-balance-note">Balance is temporarily unavailable.</div>';
        });
    }

    const ordersBox = document.getElementById('customerAccountOrders');
    if (ordersBox) {
      const orders = Array.isArray(customerSession.orders) ? customerSession.orders : [];
      ordersBox.innerHTML = orders.length === 0
        ? '<div class="empty-state"><p>No orders yet — your free account is active. Claim today\'s Advent reward or browse the store. Keys appear here after an owner approves a payment.</p></div>'
        : orders.map(order => `
            <div class="customer-account-order">
              <div class="customer-account-order-head">
                <strong>Order ${escapeHtml(order.id)}</strong>
                <span class="order-status-pill" style="color: ${orderStatusMeta(order.status).color}; border-color: ${orderStatusMeta(order.status).color}66; background: ${orderStatusMeta(order.status).color}18;">${escapeHtml(order.statusLabel || orderStatusMeta(order.status).label)}</span>
              </div>
              ${renderCustomerOrderResultHTML(order)}
            </div>
          `).join('');
    }
  }

  // Same order card as the public lookup, without replacing the page container.
  function renderCustomerOrderResultHTML(order) {
    const meta = orderStatusMeta(order.status);
    const items = Array.isArray(order.items) ? order.items : [];
    const keysHTML = order.status === 'fulfilled'
      ? renderOrderKeys(order.delivery && order.delivery.keys)
      : '<div class="order-mini-row"><span>License keys are held until an owner verifies payment.</span></div>';
    return `
      <div class="order-mini-row"><span>Payment method</span><strong>${escapeHtml(order.gatewayName || 'Gateway')}</strong></div>
      <div class="order-mini-row"><span>Total</span><strong>$${(Number(order.total) || 0).toFixed(2)} USD</strong></div>
      <div class="order-mini-row"><span>Items</span><strong>${items.map(item => `${escapeHtml(item.quantity)}x ${escapeHtml(item.productName)} (${escapeHtml(item.variantName)})`).join(', ')}</strong></div>
      ${order.rejectionReason ? `<div class="order-reject-note"><span>${escapeHtml(order.rejectionReason)}</span></div>` : ''}
      ${keysHTML}
      <span class="customer-account-status" style="display: none;">${meta.label}</span>
    `;
  }

  function renderOrderVerification(order, gateway, ctx) {
    if (!order || !order.id) return;
    stopOrderPolling();

    activeOrderId = order.id;
    activeOrderEmail = (ctx && ctx.email) || order.email || '';
    activeOrderStatus = order.status || 'pending';
    activeOrderAddress = (gateway && gateway.address) || '';

    const meta = orderStatusMeta(activeOrderStatus);
    const needsDiscord = !!order.requiresDiscord;
    const total = Number(order.total) || ((ctx && ctx.total) || 0);
    const gatewayName = order.gatewayName || (gateway && gateway.name) || 'Payment Gateway';
    const items = Array.isArray(order.items) ? order.items : [];

    const itemsHTML = items.map(item => `
      <div class="order-mini-row">
        <span>${escapeHtml(item.quantity)}x ${escapeHtml(item.productName)} &bull; ${escapeHtml(item.variantName)}</span>
        <strong>$${(Number(item.price) * Number(item.quantity)).toFixed(2)}</strong>
      </div>
    `).join('');

    let paymentHTML = '';
    if (activeOrderStatus === 'rejected') {
      paymentHTML = `
        <div class="order-reject-note">
          <strong>Order not approved.</strong>
          <span>${escapeHtml(order.rejectionReason || 'Payment could not be verified.')}</span>
          <span>Open a ticket in <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer">discord.gg/deepsense</a> if you think this is a mistake.</span>
        </div>
      `;
    } else if (activeOrderStatus === 'fulfilled') {
      paymentHTML = `
        <div class="order-pay-note fulfilled">
          <strong>Payment verified.</strong>
          <span>The owner approved this order and your license keys are ready below.</span>
        </div>
      `;
    } else if (needsDiscord && isCardGateway({ id: order.gatewayId, name: gatewayName })) {
      paymentHTML = `
        <div class="order-pay-note discord">
          <strong>Next step: buy on Eneba, then open a ticket</strong>
          <span>Buy <strong>$${total.toFixed(2)} USD</strong> worth of <strong>$1 Apple Gift Card keys</strong> on Eneba (buy ${Math.max(1, Math.ceil(total))} key${Math.ceil(total) === 1 ? '' : 's'} to cover the total).</span>
          <div class="order-address-row">
            <a href="${ENEBA_CARD_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open Eneba Gift Card Page &rarr;</a>
          </div>
          <span>Then join <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer">discord.gg/deepsense</a>, open a ticket with Order ID <code>${escapeHtml(order.id)}</code> and your gift card codes, and an owner will verify before releasing keys.</span>
          <span>Discord handle on this order: <strong>${escapeHtml(order.discord || 'Not provided')}</strong></span>
        </div>
      `;
    } else if (needsDiscord) {
      paymentHTML = `
        <div class="order-pay-note discord">
          <strong>Next step: verify in Discord</strong>
          <span>Join <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer">discord.gg/deepsense</a>, open a ticket with Order ID <code>${escapeHtml(order.id)}</code> and your payment proof, and an owner will approve it there.</span>
          <span>Discord handle on this order: <strong>${escapeHtml(order.discord || 'Not provided')}</strong></span>
        </div>
      `;
    } else {
      paymentHTML = `
        <div class="order-pay-note">
          <strong>Complete your ${escapeHtml(gatewayName)} payment.</strong>
          <span>An owner checks the settlement and releases the key manually - nothing is sent automatically.</span>
          ${activeOrderAddress ? `
            <div class="order-address-row">
              <code>${escapeHtml(activeOrderAddress)}</code>
              <button type="button" class="btn btn-secondary btn-sm" id="orderCopyAddressBtn">Copy</button>
            </div>
          ` : ''}
        </div>
      `;
    }

    const keysHTML = activeOrderStatus === 'fulfilled'
      ? renderOrderKeys(order.delivery && order.delivery.keys)
      : '';

    elements.checkoutModalBody.innerHTML = `
      <div class="order-verification-view" id="orderVerificationView">
        <div class="order-verification-head">
          <div class="invoice-halo-icon ${activeOrderStatus === 'fulfilled' ? 'verified' : ''}">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
          </div>
          <h3>Order ${escapeHtml(order.id)}</h3>
          <span class="order-status-pill" style="color: ${meta.color}; border-color: ${meta.color}66; background: ${meta.color}18;">${meta.label}</span>
          <p>Delivery email: <strong>${escapeHtml(activeOrderEmail)}</strong></p>
        </div>

        <div class="order-verification-card">
          <div class="order-card-row"><span>Payment method</span><strong>${escapeHtml(gatewayName)}</strong></div>
          <div class="order-card-row"><span>Total due</span><strong class="order-total">$${total.toFixed(2)} USD</strong></div>
          <div class="order-card-row"><span>Discord verification</span><strong>${needsDiscord ? 'Required' : 'Not required'}</strong></div>
          <div class="order-items-box">${itemsHTML}</div>
        </div>

        ${paymentHTML}
        ${keysHTML}

        <div class="order-status-feedback" id="orderStatusFeedback">
          ${activeOrderStatus === 'pending' ? 'No license key has been released yet. Your key stays in stock until an owner verifies this payment.' : ''}
        </div>

        <div class="order-verification-actions">
          <button type="button" class="btn btn-primary w-full btn-lg" id="checkOrderStatusBtn">Check Verification Status</button>
          ${needsDiscord && isCardGateway({ id: order.gatewayId, name: gatewayName }) ? `<a href="${ENEBA_CARD_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary w-full">Buy Gift Cards on Eneba</a>` : ''}
          ${needsDiscord ? `<a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-discord w-full">Open Discord Ticket</a>` : ''}
          <button type="button" class="btn btn-secondary w-full" id="orderBackToStoreBtn">Back to Store</button>
        </div>
        <p class="order-verify-footnote">Check this order any time by logging in to the Customer Panel, or with its Order ID and checkout email.</p>
      </div>
    `;

    const statusBtn = document.getElementById('checkOrderStatusBtn');
    if (statusBtn) statusBtn.addEventListener('click', () => refreshOrderStatus(true));

    const backBtn = document.getElementById('orderBackToStoreBtn');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        resetOrderChecker();
        elements.checkoutModal.classList.remove('open');
      });
    }

    const copyBtn = document.getElementById('orderCopyAddressBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(activeOrderAddress);
          copyBtn.textContent = 'Copied!';
          showToast('Destination address copied to clipboard.');
          setTimeout(() => {
            if (copyBtn.isConnected) copyBtn.textContent = 'Copy';
          }, 2000);
        } catch (error) {
          showToast('Copy failed. Select the address manually.', '⚠️');
        }
      });
    }

    if (activeOrderStatus === 'pending') {
      orderPollTimer = setInterval(() => refreshOrderStatus(false), 15000);
    }
  }

  async function refreshOrderStatus(manual) {
    if (!activeOrderId || !activeOrderEmail) return;
    if (!document.getElementById('orderVerificationView')) {
      stopOrderPolling();
      return;
    }

    const feedback = document.getElementById('orderStatusFeedback');
    const button = document.getElementById('checkOrderStatusBtn');

    if (manual) {
      if (button) {
        button.disabled = true;
        button.textContent = 'Checking status...';
      }
      if (feedback) {
        feedback.style.color = 'var(--text-muted)';
        feedback.textContent = 'Checking with the verification server...';
      }
    }

    try {
      const data = await orderApi('lookup', { id: activeOrderId, email: activeOrderEmail });
      const fresh = data.order;
      if (!fresh) return;

      const changed = fresh.status !== activeOrderStatus;
      if (changed) {
        renderOrderVerification(fresh, { address: activeOrderAddress }, {
          email: activeOrderEmail,
          total: fresh.total
        });
        if (manual) {
          const nextFeedback = document.getElementById('orderStatusFeedback');
          if (nextFeedback) {
            nextFeedback.style.color = fresh.status === 'fulfilled' ? '#10b981' : '#f59e0b';
            nextFeedback.textContent = fresh.status === 'fulfilled'
              ? 'Payment verified. Your license keys are now available above.'
              : 'Order status updated.';
          }
        }
        if (fresh.status !== 'pending') stopOrderPolling();
      } else if (manual && feedback) {
        feedback.style.color = '#f59e0b';
        feedback.textContent = 'Still pending verification. Your license key has not been released yet.';
      }
    } catch (error) {
      if (manual) {
        if (feedback) {
          feedback.style.color = '#ef4444';
          feedback.textContent = error.message || 'Could not check status right now.';
        }
      }
    } finally {
      if (manual && button && button.isConnected) {
        button.disabled = false;
        button.textContent = 'Check Verification Status';
      }
    }
  }

  // 5. Customer Panel & License Order Checker
  function setupModals() {
    function openCustomerModal() {
      elements.customerModal.classList.add('open');
      activateCustomerTab('keys');
      renderCustomerAccount();
      const focusId = (!customerSession || !customerSession.token)
        ? 'customerLoginEmail'
        : 'customerRefreshOrdersBtn';
      const focusTarget = document.getElementById(focusId);
      if (focusTarget) focusTarget.focus();
    }
    function closeCustomerModal() {
      elements.customerModal.classList.remove('open');
    }

    if (elements.customerPanelTrigger) elements.customerPanelTrigger.addEventListener('click', openCustomerModal);
    if (elements.mobileCustomerPanelTrigger) elements.mobileCustomerPanelTrigger.addEventListener('click', openCustomerModal);
    if (elements.footerCustomerPanelTrigger) elements.footerCustomerPanelTrigger.addEventListener('click', openCustomerModal);

    if (elements.customerModalClose) elements.customerModalClose.addEventListener('click', closeCustomerModal);

    for (const button of document.querySelectorAll('[data-customer-tab]')) {
      button.addEventListener('click', () => activateCustomerTab(button.dataset.customerTab));
    }
    if (elements.productModalClose) elements.productModalClose.addEventListener('click', () => {
      elements.productModal.classList.remove('open');
    });
    if (elements.checkoutModalClose) elements.checkoutModalClose.addEventListener('click', () => {
      resetOrderChecker();
      elements.checkoutModal.classList.remove('open');
    });

    elements.customerModal.addEventListener('click', (e) => {
      if (e.target === elements.customerModal) closeCustomerModal();
    });
    elements.productModal.addEventListener('click', (e) => {
      if (e.target === elements.productModal) elements.productModal.classList.remove('open');
    });
    if (elements.checkoutModal) {
      elements.checkoutModal.addEventListener('click', (e) => {
        if (e.target === elements.checkoutModal) {
          resetOrderChecker();
          elements.checkoutModal.classList.remove('open');
        }
      });
    }

    // Customer account login (password chosen at checkout)
    function accountFeedback(id, message, isError = false) {
      const node = document.getElementById(id);
      if (!node) return;
      node.textContent = message;
      node.style.color = isError ? 'var(--color-red)' : '#10b981';
      node.style.display = message ? 'block' : 'none';
    }

    const loginForm = document.getElementById('customerLoginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = ((document.getElementById('customerLoginEmail') || {}).value || '').trim();
        const password = ((document.getElementById('customerLoginPassword') || {}).value || '');
        const button = document.getElementById('customerLoginBtn');
        accountFeedback('customerLoginFeedback', '');
        if (!email || !password) {
          accountFeedback('customerLoginFeedback', 'Enter your email and password.', true);
          return;
        }
        if (button) {
          button.disabled = true;
          button.textContent = 'Logging in...';
        }
        try {
          const data = await customerApi('login', { email, password });
          saveCustomerSession(data);
          activateCustomerTab('keys');
          loginForm.reset();
          showToast('Welcome back. Your orders and keys are ready.', '🔐');
        } catch (error) {
          accountFeedback('customerLoginFeedback', error.message || 'Could not log in.', true);
        } finally {
          if (button) {
            button.disabled = false;
            button.textContent = 'Log In';
          }
        }
      });
    }

    const signupToggle = document.getElementById('customerSignupToggle');
    const signupForm = document.getElementById('customerSignupForm');
    const claimToggle = document.getElementById('customerClaimToggle');
    const claimForm = document.getElementById('customerClaimForm');

    const SIGNUP_TOGGLE_LABEL = 'New here? Create a free account →';
    const SIGNUP_OPEN_LABEL = 'Already have an account? Log in above';
    const CLAIM_TOGGLE_LABEL = 'Bought before passwords? Set one up →';
    const CLAIM_OPEN_LABEL = 'Already have a password? Log in above';

    function toggleCustomerForm(form, visible) {
      if (form) form.style.display = visible ? '' : 'none';
    }

    // Free signup - no purchase required. Creates a normal customer account
    // that can claim Advent rewards and redeem owner grants right away.
    if (signupToggle && signupForm) {
      signupToggle.addEventListener('click', () => {
        const opening = signupForm.style.display === 'none';
        toggleCustomerForm(signupForm, opening);
        toggleCustomerForm(claimForm, false);
        if (claimToggle) claimToggle.textContent = CLAIM_TOGGLE_LABEL;
        signupToggle.textContent = opening ? SIGNUP_OPEN_LABEL : SIGNUP_TOGGLE_LABEL;
        if (opening) {
          const emailInput = document.getElementById('customerSignupEmail');
          if (emailInput) emailInput.focus();
        }
      });

      signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = ((document.getElementById('customerSignupEmail') || {}).value || '').trim();
        const password = ((document.getElementById('customerSignupPassword') || {}).value || '');
        const confirm = ((document.getElementById('customerSignupConfirm') || {}).value || '');
        const button = document.getElementById('customerSignupBtn');
        accountFeedback('customerSignupFeedback', '');

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          accountFeedback('customerSignupFeedback', 'Enter a valid email address.', true);
          return;
        }
        if (password.length < 8) {
          accountFeedback('customerSignupFeedback', 'Choose a password with at least 8 characters.', true);
          return;
        }
        if (password !== confirm) {
          accountFeedback('customerSignupFeedback', 'Those passwords do not match.', true);
          return;
        }

        if (button) {
          button.disabled = true;
          button.textContent = 'Creating...';
        }
        try {
          const data = await customerApi('register', { email, password });
          saveCustomerSession(data);
          activateCustomerTab('keys');
          signupForm.reset();
          toggleCustomerForm(signupForm, false);
          signupToggle.textContent = SIGNUP_TOGGLE_LABEL;
          showToast('Free account created. Welcome to Deepsense!', '🎉');
        } catch (error) {
          accountFeedback('customerSignupFeedback', error.message || 'Could not create your account.', true);
        } finally {
          if (button) {
            button.disabled = false;
            button.textContent = 'Create Free Account';
          }
        }
      });
    }

    if (claimToggle && claimForm) {
      claimToggle.addEventListener('click', () => {
        const opening = claimForm.style.display === 'none';
        toggleCustomerForm(claimForm, opening);
        toggleCustomerForm(signupForm, false);
        if (signupToggle) signupToggle.textContent = SIGNUP_TOGGLE_LABEL;
        claimToggle.textContent = opening ? CLAIM_OPEN_LABEL : CLAIM_TOGGLE_LABEL;
      });
      claimForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = ((document.getElementById('customerClaimEmail') || {}).value || '').trim();
        const id = ((document.getElementById('customerClaimOrderId') || {}).value || '').trim().toUpperCase();
        const password = ((document.getElementById('customerClaimPassword') || {}).value || '');
        const button = document.getElementById('customerClaimBtn');
        accountFeedback('customerClaimFeedback', '');
        if (!email || !id || password.length < 8) {
          accountFeedback('customerClaimFeedback', 'Enter your email, a previous Order ID, and a password of at least 8 characters.', true);
          return;
        }
        if (button) {
          button.disabled = true;
          button.textContent = 'Creating...';
        }
        try {
          const data = await customerApi('claim', { email, id, password });
          saveCustomerSession(data);
          activateCustomerTab('keys');
          claimForm.reset();
          showToast('Password created. You are logged in.', '🔐');
        } catch (error) {
          accountFeedback('customerClaimFeedback', error.message || 'Could not create your password.', true);
        } finally {
          if (button) {
            button.disabled = false;
            button.textContent = 'Create Password';
          }
        }
      });
    }

    const logoutBtn = document.getElementById('customerLogoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => clearCustomerSession());

    const refreshAccountOrdersBtn = document.getElementById('customerRefreshOrdersBtn');
    if (refreshAccountOrdersBtn) {
      refreshAccountOrdersBtn.addEventListener('click', async () => {
        if (!customerSession || !customerSession.token) return;
        refreshAccountOrdersBtn.disabled = true;
        try {
          const data = await customerApi('session', { token: customerSession.token });
          saveCustomerSession(data);
        } catch (error) {
          if (error.status === 401) clearCustomerSession();
          else showToast(error.message || 'Could not refresh orders.', '⚠️');
        } finally {
          refreshAccountOrdersBtn.disabled = false;
        }
      });
    }

    const changePasswordForm = document.getElementById('customerChangePasswordForm');
    if (changePasswordForm) {
      changePasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const currentPassword = ((document.getElementById('customerCurrentPassword') || {}).value || '');
        const newPassword = ((document.getElementById('customerNewPassword') || {}).value || '');
        accountFeedback('customerPasswordFeedback', '');
        if (!customerSession || !customerSession.token) return;
        if (newPassword.length < 8) {
          accountFeedback('customerPasswordFeedback', 'New password must be at least 8 characters.', true);
          return;
        }
        try {
          const data = await customerApi('changePassword', {
            token: customerSession.token,
            currentPassword,
            newPassword
          });
          saveCustomerSession({ ...customerSession, token: data.token });
          changePasswordForm.reset();
          accountFeedback('customerPasswordFeedback', 'Password updated.');
        } catch (error) {
          accountFeedback('customerPasswordFeedback', error.message || 'Could not update password.', true);
        }
      });
    }

    // Customer balance lookup (view only - only the owner can add credit)
    const balanceLookupForm = document.getElementById('balanceLookupForm');
    if (balanceLookupForm) {
      balanceLookupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = ((document.getElementById('balanceLookupEmail') || {}).value || '').trim();
        const results = document.getElementById('balanceLookupResults');
        const button = document.getElementById('balanceLookupBtn');
        if (!email) return;

        if (button) {
          button.disabled = true;
          button.textContent = 'Checking...';
        }
        if (results) results.innerHTML = '<div class="empty-state"><p>Checking balance...</p></div>';

        try {
          const data = await balanceApi('lookup', { email });
          if (results) {
            results.innerHTML = `
              <div class="customer-balance-card">
                <div class="customer-balance-top">
                  <span>Available Customer Balance</span>
                  <strong>$${(Number(data.balance) || 0).toFixed(2)} USD</strong>
                </div>
                <div class="customer-balance-sub">${escapeHtml(data.email || email)}</div>
                <div class="customer-balance-foot">Credit is added by the owner only. It is applied when you pay with Customer Balance.</div>
              </div>
            `;
          }
        } catch (error) {
          if (results) {
            results.innerHTML = `
              <div class="empty-state">
                <p style="color: var(--color-red);">${escapeHtml(error.message || 'Could not check this balance.')}</p>
              </div>
            `;
          }
        } finally {
          if (button) {
            button.disabled = false;
            button.textContent = 'Check Balance';
          }
        }
      });
    }

    // License order checker (works after the checkout modal is closed)
    const orderLookupForm = document.getElementById('orderLookupForm');
    if (orderLookupForm) {
      orderLookupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = ((document.getElementById('orderLookupId') || {}).value || '').trim();
        const email = ((document.getElementById('orderLookupEmail') || {}).value || '').trim();
        const results = document.getElementById('orderLookupResults');
        const button = document.getElementById('orderLookupBtn');
        if (!id || !email) return;

        if (button) {
          button.disabled = true;
          button.textContent = 'Checking...';
        }
        if (results) {
          results.innerHTML = '<div class="empty-state"><p>Checking verification status...</p></div>';
        }

        try {
          const data = await orderApi('lookup', { id, email });
          renderCustomerOrderResult(results, data.order);
        } catch (error) {
          if (results) {
            results.innerHTML = `
              <div class="empty-state">
                <p style="color: var(--color-red);">${escapeHtml(error.message || 'Could not check this order.')}</p>
              </div>
            `;
          }
        } finally {
          if (button) {
            button.disabled = false;
            button.textContent = 'Check Status';
          }
        }
      });
    }
  }

  // 6. Reseller Application Form
  function setupResellerForm() {
    if (!elements.resellerForm) return;

    elements.resellerForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const payload = {
        discord: document.getElementById('resellDiscord').value.trim(),
        storeUrl: document.getElementById('resellStoreUrl').value.trim(),
        volume: document.getElementById('resellVolume').value,
        titles: document.getElementById('resellTitles').value.trim(),
        notes: document.getElementById('resellNotes').value.trim()
      };

      elements.resellSubmitBtn.disabled = true;
      elements.resellSubmitBtn.textContent = 'Registering Profile...';

      let data = null;
      try {
        const res = await fetch('/api/reseller/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) data = await res.json();
      } catch (e) {}

      // Direct Discord Webhook fallback
      if (!data || !data.success) {
        try {
          const appId = 'RES-' + Math.random().toString(36).substring(2, 8).toUpperCase();
          const discordRes = await fetch('https://discord.com/api/webhooks/1571572812400038170/r3s_xg4dzCpicQqfiBUHIyp93srknslnhCgIVmjCTMW1cuBMkp2jwhfxyrlATHpzSVwx', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: 'Deepsense Reseller Bot',
              avatar_url: 'https://api.sellauth.com/storage/images/1271087.webp',
              embeds: [{
                title: '🚀 New Wholesale Reseller Application',
                color: 0xff6b00,
                description: 'A new reseller partnership application was submitted via the storefront.',
                fields: [
                  { name: 'Application ID', value: `\`${appId}\``, inline: true },
                  { name: 'Discord Username', value: payload.discord ? `\`${payload.discord}\`` : 'Not provided', inline: true },
                  { name: 'Storefront / Channel URL', value: payload.storeUrl || 'None', inline: false },
                  { name: 'Expected Monthly Volume', value: payload.volume || 'Not specified', inline: true },
                  { name: 'Target Software Titles', value: payload.titles || 'All Software', inline: true },
                  { name: 'Notes & Experience', value: payload.notes || 'None provided', inline: false }
                ],
                footer: { text: 'Deepsense · Automated Reseller System' },
                timestamp: new Date().toISOString()
              }]
            })
          });
          if (discordRes.ok || discordRes.status === 204) {
            data = {
              success: true,
              applicationId: appId
            };
          }
        } catch (err) {}
      }

      elements.resellSubmitBtn.disabled = false;
      elements.resellSubmitBtn.textContent = 'Submit Reseller Application';

      if (data && data.success) {
        elements.resellAppId.textContent = data.applicationId;
        elements.resellSuccessMessage.classList.remove('hidden');
        elements.resellerForm.reset();
      } else {
        alert('Application registered. Please join discord.gg/deepsense to finalize your partnership.');
      }
    });
  }

  // Live Status Telemetry & Interactive 3D Tilt Engine
  function renderStatusSection() {
    if (elements.statusTimestamp) {
      elements.statusTimestamp.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }
    if (elements.statusActiveCount) {
      elements.statusActiveCount.textContent = `${state.products.length} Builds`;
    }
    if (!elements.statusProductsGrid) return;

    const allKeys = getStoredKeys();
    const barsHTML = Array.from({ length: 30 }, (_, idx) => (
      `<span class="sp-bar ${idx === 29 ? 'active-status' : ''}" title="Day ${idx + 1}: Operational"></span>`
    )).join('');

    elements.statusProductsGrid.innerHTML = state.products.map(p => {
      const img = getProductImage(p);
      const statusText = p.status_text || p.status || 'Undetected';
      const statusColor = p.status_color || '#10b981';
      let stockCount = 0;
      (p.variants || []).forEach(v => {
        const list = allKeys[`${p.id}_${v.id}`];
        if (Array.isArray(list)) stockCount += list.length;
      });
      const stockLabel = stockCount > 0 ? `${stockCount} Keys Ready` : 'Owner-Verified Queue';

      return `
        <article class="status-product-card">
          <div class="sp-card-body">
            <div class="sp-card-main">
              <div class="sp-thumb-box">
                <img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" class="sp-product-img" onerror="this.onerror=null; this.src='assets/fortnite.svg';">
              </div>
              <div class="sp-details">
                <div class="sp-title-line">
                  <h3 class="sp-title">${escapeHtml(p.name)}</h3>
                  <span class="sp-id-badge">#${escapeHtml(p.id)}</span>
                </div>
                <div class="sp-sub-line">
                  <span class="sp-cat-tag">${escapeHtml(p.category || 'Software')}</span>
                  <span class="sp-stock-tag"><span class="sp-stock-indicator"></span>${escapeHtml(stockLabel)}</span>
                  <span class="sp-sync-badge">RING-0 SYNC</span>
                </div>
              </div>
            </div>
            <div class="sp-badge-box">
              <span class="sp-status-pill" style="color:${escapeHtml(statusColor)}; border:1px solid ${escapeHtml(statusColor)}55; background:${escapeHtml(statusColor)}14;">
                <span class="sp-status-dot" style="background:${escapeHtml(statusColor)}; box-shadow:0 0 8px ${escapeHtml(statusColor)};"></span>
                ${escapeHtml(statusText)}
              </span>
              <span class="sp-last-checked">Checked just now</span>
            </div>
          </div>
          <div class="sp-telemetry-tray">
            <div class="sp-tray-header">
              <span class="sp-tray-title">90-Day Integrity Window</span>
              <span class="sp-uptime-metric">99.98% Undetected</span>
            </div>
            <div class="sp-bars-row">${barsHTML}</div>
            <div class="sp-tray-legend">
              <span>90 days ago</span>
              <span class="sp-legend-line"></span>
              <span>Today</span>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function setupStatusControls() {
    if (!elements.refreshStatusBtn) return;
    elements.refreshStatusBtn.addEventListener('click', async () => {
      elements.refreshStatusBtn.disabled = true;
      await loadPublicStore();
      renderStatusSection();
      elements.refreshStatusBtn.disabled = false;
      showToast('Status telemetry refreshed.');
    });
  }

  function setup3DTilt() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;

    const TILT_SELECTOR = '.product-card, .pillar-card, .status-product-card, .review-card, .guide-card, .resell-box, .spotlight-card';
    let activeCard = null;
    let rafId = 0;
    let lastEvent = null;

    function updateCardTilt() {
      rafId = 0;
      if (!activeCard || !lastEvent) return;
      const rect = activeCard.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (lastEvent.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (lastEvent.clientY - rect.top) / rect.height));
      const rx = ((0.5 - py) * 9).toFixed(2);
      const ry = ((px - 0.5) * 11).toFixed(2);
      activeCard.style.setProperty('--rx', `${rx}deg`);
      activeCard.style.setProperty('--ry', `${ry}deg`);
      activeCard.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
      activeCard.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
      activeCard.classList.add('tilt-3d-active');
    }

    document.addEventListener('mousemove', (e) => {
      const card = e.target.closest(TILT_SELECTOR);
      if (activeCard && activeCard !== card) {
        activeCard.classList.remove('tilt-3d-active');
        activeCard.style.removeProperty('--rx');
        activeCard.style.removeProperty('--ry');
      }
      activeCard = card || null;
      if (!activeCard) return;
      lastEvent = e;
      if (!rafId) rafId = window.requestAnimationFrame(updateCardTilt);
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      if (activeCard) {
        activeCard.classList.remove('tilt-3d-active');
        activeCard = null;
      }
    });

    // Interactive 3D Hero Hypervisor Rig
    const heroStage = document.getElementById('hero3dStage');
    const heroRig = document.getElementById('hero3dRig');
    if (heroStage && heroRig) {
      heroStage.addEventListener('mousemove', (e) => {
        const rect = heroStage.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        heroRig.style.transform = `rotateX(${(-py * 24).toFixed(1)}deg) rotateY(${(px * 28).toFixed(1)}deg)`;
      });
      heroStage.addEventListener('mouseleave', () => {
        heroRig.style.transform = '';
      });
    }
  }

  // Start application on DOM Ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Toast Notification Engine
  function showToast(message, icon = '&#10003;') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span style="color: #ff1f38; font-weight: 800;">${icon}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'toastOut 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';
      setTimeout(() => toast.remove(), 300);
    }, 3200);
  }
  window.showToast = showToast;


  // ==========================================================================
  // DEEPSENSE OWNER ENGINE (rezinestudio@gmail.com)
  // Products Governance, Key Inventory Provisioning, Payment Gateway Routing
  // ==========================================================================
  const OWNER_EMAIL = 'rezinestudio@gmail.com';

  const DEFAULT_PAYMENT_METHODS = [
    { id: 'CASHAPP', name: 'Cash App', sub: '$cashtag & QR Direct', enabled: true, address: '$DeepsenseUD', fieldLabel: '$Cashtag' },
    { id: 'CRYPTO_BTC', name: 'Bitcoin (BTC)', sub: 'Native SegWit Network', enabled: true, address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', fieldLabel: 'BTC Wallet Address' },
    { id: 'CRYPTO_LTC', name: 'Litecoin (LTC)', sub: 'Instant & Low Fee (<$0.01)', enabled: true, address: 'ltc1q32v46p322s8k6m70z9h7y6z4g4s3f5k4v2w1e', fieldLabel: 'LTC Wallet Address' },
    { id: 'CRYPTO_USDT', name: 'Tether (USDT TRC20)', sub: 'TRON Network USDT', enabled: true, address: 'TYDzsYUEpvnYmQk4zGP9sWWcTEd36dAtWv', fieldLabel: 'USDT Address (TRC20)' },
    { id: 'STRIPE', name: 'Card via Eneba', sub: 'Buy $1 Apple Gift Card keys on Eneba', enabled: true, address: ENEBA_CARD_URL, fieldLabel: 'Payment Platform URL' },
    { id: 'BALANCE', name: 'Customer Balance', sub: 'Store credit / wallet balance', enabled: true, address: 'Deepsense Customer Balance', fieldLabel: 'Balance Account' },
    { id: 'PAYPAL', name: 'PayPal', sub: 'Friends & Family Direct', enabled: true, address: 'payments@deepsense.gg', fieldLabel: 'PayPal Email / Me' }
  ];

  const PRODUCT_IMAGE_PRESETS = [
    { label: 'Fortnite', src: 'assets/fortnite.svg' },
    { label: 'CS2', src: 'assets/cs2.svg' },
    { label: 'Rust', src: 'assets/rust.svg' },
    { label: 'Valorant', src: 'assets/valorant.svg' },
    { label: 'Apex', src: 'assets/apex.svg' },
    { label: 'Warzone', src: 'assets/warzone.svg' },
    { label: 'Spoofer', src: 'assets/spoofer.svg' },
    { label: 'DMA', src: 'assets/dma.svg' }
  ];

  let isOwnerSessionActive = false;
  function isOwnerAuthenticated() {
    return isOwnerSessionActive;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function buildDefaultKeys(products) {
    const keys = {};
    products.forEach(p => {
      (p.variants || []).forEach(v => {
        const prefix = `DS-${String(p.name).replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase()}`;
        keys[`${p.id}_${v.id}`] = [
          `${prefix}-${Math.floor(1000 + Math.random() * 9000)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-KEY1`,
          `${prefix}-${Math.floor(1000 + Math.random() * 9000)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-KEY2`,
          `${prefix}-${Math.floor(1000 + Math.random() * 9000)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-KEY3`
        ];
      });
    });
    return keys;
  }

  function getStoredPayments() {
    const methods = clone(sharedState.payments || DEFAULT_PAYMENT_METHODS);
    if (!Array.isArray(methods)) return clone(DEFAULT_PAYMENT_METHODS);
    // Card payments route through Eneba + a Discord ticket now.
    methods.forEach(gateway => {
      if (isCardGateway(gateway)) {
        const fresh = DEFAULT_PAYMENT_METHODS.find(g => isCardGateway(g));
        if (fresh) Object.assign(gateway, clone(fresh), { enabled: gateway.enabled !== false });
      }
    });
    // Customer Balance must exist for the Discord exemption to be usable,
    // even on stores initialized before this gateway was added.
    if (!methods.some(gateway => gateway && String(gateway.id).toUpperCase() === 'BALANCE')) {
      const balance = DEFAULT_PAYMENT_METHODS.find(gateway => gateway.id === 'BALANCE');
      if (balance) methods.push(clone(balance));
    }
    return methods;
  }

  function saveStoredPayments(methods) {
    sharedState.payments = clone(methods);
    return persistSharedState();
  }

  function getStoredKeys() {
    return sharedState.keys;
  }

  function saveStoredKeys(keysObj) {
    sharedState.keys = clone(keysObj);
    return persistSharedState();
  }

  function getStoredCustomProducts() {
    return sharedState.products;
  }

  function saveStoredProducts(prods) {
    sharedState.products = clone(prods);
    return persistSharedState();
  }

  async function ownerApi(action, extra = {}) {
    const headers = {
      'Content-Type': 'application/json'
    };
    if (action !== 'login' && ownerPassword) {
      headers['x-owner-password'] = ownerPassword;
    }

    let response;
    try {
      response = await fetch('/api/owner', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, ...extra })
      });
    } catch (networkError) {
      console.error('Shared store request failed:', networkError);
      const error = new Error('Shared store is unreachable. Check your connection and the site deployment.');
      error.status = 0;
      throw error;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const fallback = response.status === 404
        ? 'Shared store API is not deployed (HTTP 404).'
        : `Shared store request failed (HTTP ${response.status}).`;
      const error = new Error(data.error || fallback);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function orderApi(action, extra = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (ownerPassword) headers['x-owner-password'] = ownerPassword;

    let response;
    try {
      response = await fetch('/api/order', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, ...extra })
      });
    } catch (networkError) {
      console.error('Order request failed:', networkError);
      const error = new Error('Order service is unreachable. Check your connection and try again.');
      error.status = 0;
      throw error;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const fallback = response.status === 404
        ? 'Order verification is not deployed yet (HTTP 404).'
        : `Order request failed (HTTP ${response.status}).`;
      const error = new Error(data.error || fallback);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  // Customer account sessions live only for this browser tab. Only a signed
  // token is kept in sessionStorage - never a password or password hash.
  function saveCustomerSession(data) {
    const incoming = data && typeof data === 'object' ? data : {};
    // The session endpoint confirms an existing token but does not re-issue it.
    // Keep the current token so a page refresh does not log the customer out.
    const token = incoming.token || (customerSession && customerSession.token) || '';
    customerSession = {
      email: incoming.email || '',
      token,
      orders: Array.isArray(incoming.orders) ? incoming.orders : []
    };
    try {
      if (customerSession.token) sessionStorage.setItem(CUSTOMER_TOKEN_KEY, customerSession.token);
      else sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
    } catch {}
    renderCustomerAccount();
    // Pull the account's Advent progress as soon as the customer signs in.
    loadAdventStatus();
  }

  function clearCustomerSession() {
    customerSession = null;
    adventState.status = null;
    adventState.error = '';
    try { sessionStorage.removeItem(CUSTOMER_TOKEN_KEY); } catch {}
    renderCustomerAccount();
    renderAdventCalendar();
  }

  async function customerApi(action, extra = {}) {
    let response;
    try {
      response = await fetch('/api/customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra })
      });
    } catch (networkError) {
      console.error('Customer account request failed:', networkError);
      throw new Error('Account service is unreachable. Check your connection and try again.');
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const fallback = response.status === 404
        ? 'Account service is not deployed yet (HTTP 404).'
        : `Account request failed (HTTP ${response.status}).`;
      const error = new Error(data.error || fallback);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function restoreCustomerSession() {
    let token;
    try { token = sessionStorage.getItem(CUSTOMER_TOKEN_KEY); } catch {}
    if (!token) return;
    try {
      const data = await customerApi('session', { token });
      // The endpoint confirms the token but does not send it back, so carry it
      // forward explicitly; otherwise a refresh would log the customer out.
      saveCustomerSession({ ...data, token });
      activateCustomerTab('keys');
    } catch {
      clearCustomerSession();
    }
  }

  async function balanceApi(action, extra = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (ownerPassword) headers['x-owner-password'] = ownerPassword;

    let response;
    try {
      response = await fetch('/api/balance', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, ...extra })
      });
    } catch (networkError) {
      console.error('Balance request failed:', networkError);
      const error = new Error('Balance service is unreachable. Check your connection and try again.');
      error.status = 0;
      throw error;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const fallback = response.status === 404
        ? 'Balance service is not deployed yet (HTTP 404).'
        : `Balance request failed (HTTP ${response.status}).`;
      const error = new Error(data.error || fallback);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function applyOwnerPayload(data) {
    sharedState.products = clone(data.products || []);
    sharedState.payments = clone(data.payments || []);
    sharedState.keys = clone(data.keys || {});
    sharedState.grants = clone(data.grants || []);
    sharedState.updatedAt = data.updatedAt || null;
    state.products = clone(sharedState.products);
    loadProducts();
    if (isOwnerAuthenticated()) renderOwnerDashboard();
  }

  async function persistSharedState() {
    if (!ownerPassword) {
      showToast('Owner session expired. Please log in again.', '⚠️');
      return false;
    }

    try {
      const data = await ownerApi('save', {
        products: sharedState.products || state.products,
        payments: sharedState.payments || DEFAULT_PAYMENT_METHODS,
        keys: sharedState.keys
      });
      applyOwnerPayload(data);
      return true;
    } catch (error) {
      console.error('Shared store save failed:', error);
      showToast(error.message || 'Changes could not be saved. Try again.', '⚠️');
      return false;
    }
  }

  async function loadPublicStore() {
    if (isOwnerAuthenticated()) return;
    try {
      const response = await fetch('/api/store', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      sharedState.products = Array.isArray(data.products) ? data.products : null;
      sharedState.payments = Array.isArray(data.payments) ? data.payments : null;
      sharedState.keys = {};
      sharedState.recentPurchases = Array.isArray(data.recentPurchases) ? data.recentPurchases : [];
      sharedState.adventRewards = Array.isArray(data.adventRewards) ? data.adventRewards : [];
      sharedState.updatedAt = data.updatedAt || null;
      loadProducts();
      renderJustBought();
    } catch (error) {
      console.warn('Using local catalog; shared store unavailable:', error);
    }
  }

  // Recent verified purchases are built from real fulfilled orders on the
  // server. Nothing here is invented, including the timestamps.
  function relativeTime(iso) {
    const timestamp = Date.parse(iso);
    if (!Number.isFinite(timestamp)) return '';
    const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
    return new Date(timestamp).toLocaleDateString();
  }

  function justBoughtFallback(name) {
    const patterns = [
      [/fortnite/i, 'assets/fortnite.svg'],
      [/cs2|counter.?strike/i, 'assets/cs2.svg'],
      [/rust/i, 'assets/rust.svg'],
      [/valorant/i, 'assets/valorant.svg'],
      [/apex/i, 'assets/apex.svg'],
      [/warzone/i, 'assets/warzone.svg'],
      [/spoofer/i, 'assets/spoofer.svg'],
      [/dma/i, 'assets/dma.svg']
    ];
    const match = patterns.find(([pattern]) => pattern.test(String(name || '')));
    return match ? match[1] : 'assets/logo.png';
  }

  function justBoughtImage(item) {
    const products = Array.isArray(sharedState.products) ? sharedState.products : [];
    const product = products.find(p => p && String(p.id) === String(item.productId));
    return String(product?.image || item.image || justBoughtFallback(item.productName));
  }

  function renderJustBought() {
    const track = document.getElementById('justBoughtTrack');
    if (!track) return;
    const purchases = Array.isArray(sharedState.recentPurchases) ? sharedState.recentPurchases : [];
    if (purchases.length === 0) {
      track.innerHTML = '<div class="just-bought-empty">No purchases have been verified yet.</div>';
      return;
    }

    track.innerHTML = purchases.slice(0, 8).map(item => {
      const when = relativeTime(item.purchasedAt);
      const full = Number.isFinite(Date.parse(item.purchasedAt))
        ? new Date(item.purchasedAt).toLocaleString()
        : '';
      const fallback = justBoughtFallback(item.productName);
      return `
        <article class="just-bought-card" title="${escapeHtml(full)}">
          <img src="${escapeHtml(justBoughtImage(item))}" alt="" loading="lazy" data-fallback="${escapeHtml(fallback)}" onerror="if (!this.dataset.fallbackApplied) { this.dataset.fallbackApplied='1'; this.onerror=null; this.src=this.dataset.fallback; }">
          <div class="just-bought-meta">
            <strong>${escapeHtml(item.productName || 'License')}</strong>
            <span>${escapeHtml(item.variantName || 'License')}</span>
          </div>
          <div class="just-bought-time">
            <span class="just-bought-dot"></span>
            <time datetime="${escapeHtml(item.purchasedAt || '')}">${escapeHtml(when)}</time>
          </div>
        </article>
      `;
    }).join('');
    highlightJustBoughtCard(justBoughtActiveIndex, false);
  }

  async function refreshRecentPurchases() {
    try {
      const response = await fetch('/api/store', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      if (Array.isArray(data.products)) sharedState.products = data.products;
      sharedState.recentPurchases = Array.isArray(data.recentPurchases) ? data.recentPurchases : [];
      renderJustBought();
    } catch (error) {
      // Keep the last known list on screen if the feed is temporarily offline.
    }
  }

  function startRecentPurchases() {
    refreshRecentPurchases();
    setInterval(refreshRecentPurchases, 60000);
    setInterval(renderJustBought, 30000);
  }

  // Auto-switch the "Recently Bought" ticker through each verified order with 3D focus.
  let justBoughtActiveIndex = 0;
  let justBoughtPaused = false;

  function highlightJustBoughtCard(idx, animate = true) {
    const track = document.getElementById('justBoughtTrack');
    if (!track) return;
    const cards = Array.from(track.querySelectorAll('.just-bought-card'));
    if (cards.length === 0) return;

    const safeIdx = ((idx % cards.length) + cards.length) % cards.length;
    justBoughtActiveIndex = safeIdx;

    cards.forEach((card, i) => {
      card.classList.toggle('is-active-3d', i === safeIdx);
      card.classList.remove('is-switching-3d');
    });

    const activeCard = cards[safeIdx];
    if (animate && activeCard) {
      void activeCard.offsetWidth;
      activeCard.classList.add('is-switching-3d');
    }

    if (activeCard) {
      const trackRect = track.getBoundingClientRect();
      const cardRect = activeCard.getBoundingClientRect();
      const targetLeft = Math.max(0, cardRect.left - trackRect.left + track.scrollLeft - 12);
      track.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }

  function startJustBoughtRotation() {
    const track = document.getElementById('justBoughtTrack');
    if (track) {
      track.addEventListener('mouseenter', () => { justBoughtPaused = true; });
      track.addEventListener('mouseleave', () => { justBoughtPaused = false; });
    }

    window.setInterval(() => {
      if (justBoughtPaused) return;
      const el = document.getElementById('justBoughtTrack');
      if (!el) return;
      const cards = el.querySelectorAll('.just-bought-card');
      if (cards.length < 2) return;
      highlightJustBoughtCard(justBoughtActiveIndex + 1, true);
    }, 3600);
  }

  // Owner Elements
  const ownerElements = {
    triggerBtn: document.getElementById('ownerPanelTrigger'),
    mobileTriggerBtn: document.getElementById('mobileOwnerPanelTrigger'),
    footerTriggerBtn: document.getElementById('footerOwnerPanelTrigger'),
    triggerText: document.getElementById('ownerTriggerText'),
    loginModal: document.getElementById('ownerLoginModal'),
    loginModalClose: document.getElementById('ownerLoginModalClose'),
    loginForm: document.getElementById('ownerLoginForm'),
    loginEmail: document.getElementById('ownerLoginEmail'),
    loginPassword: document.getElementById('ownerLoginPassword'),
    loginSubmitBtn: document.getElementById('ownerLoginSubmitBtn'),
    loginError: document.getElementById('ownerLoginError'),
    togglePwdVisibility: document.getElementById('togglePasswordVisibility'),
    panelModal: document.getElementById('ownerPanelModal'),
    panelModalClose: document.getElementById('ownerPanelModalClose'),
    logoutBtn: document.getElementById('ownerLogoutBtn'),
    tabBtns: document.querySelectorAll('.owner-tab-btn'),
    tabPanes: document.querySelectorAll('.owner-tab-pane'),
    statProducts: document.getElementById('ownerStatProductsCount'),
    statKeys: document.getElementById('ownerStatKeysCount'),
    statGateways: document.getElementById('ownerStatGatewaysCount'),
    toggleAddProductBtn: document.getElementById('toggleAddProductFormBtn'),
    addProductBox: document.getElementById('addProductFormWrapper'),
    cancelAddProductBtn: document.getElementById('cancelAddProductBtn'),
    addProductForm: document.getElementById('ownerAddProductForm'),
    newProdImage: document.getElementById('newProdImage'),
    newProdImagePreview: document.getElementById('newProdImagePreview'),
    newProdImageHint: document.getElementById('newProdImageHint'),
    chooseNewProdImageBtn: document.getElementById('chooseNewProdImageBtn'),
    imagePickerModal: document.getElementById('ownerImagePickerModal'),
    imagePickerClose: document.getElementById('ownerImagePickerClose'),
    imagePickerPreview: document.getElementById('imagePickerPreview'),
    imagePickerSourceLabel: document.getElementById('imagePickerSourceLabel'),
    imagePickerPresets: document.getElementById('imagePickerPresets'),
    imagePickerFileInput: document.getElementById('imagePickerFileInput'),
    imagePickerCustomUrl: document.getElementById('imagePickerCustomUrl'),
    applyImageUrlBtn: document.getElementById('applyImageUrlBtn'),
    imagePickerError: document.getElementById('imagePickerError'),
    imagePickerCancelBtn: document.getElementById('imagePickerCancelBtn'),
    imagePickerSaveBtn: document.getElementById('imagePickerSaveBtn'),
    productsList: document.getElementById('ownerProductsList'),
    stockProductSelect: document.getElementById('stockProductSelect'),
    stockVariantSelect: document.getElementById('stockVariantSelect'),
    stockTextarea: document.getElementById('stockKeysTextarea'),
    stockInputCount: document.getElementById('stockKeysInputCount'),
    addKeysForm: document.getElementById('ownerAddKeysForm'),
    stockLedgerList: document.getElementById('ownerStockLedgerList'),
    refreshStockBtn: document.getElementById('ownerRefreshStockBtn'),
    gatewaysContainer: document.getElementById('ownerGatewaysContainer'),
    paymentsForm: document.getElementById('ownerPaymentsForm'),
    resetPaymentsBtn: document.getElementById('resetPaymentsDefaultBtn'),
    changePwdForm: document.getElementById('ownerChangePasswordForm'),
    changePwdFeedback: document.getElementById('changePwdFeedback'),
    resetStoreBtn: document.getElementById('ownerResetStoreBtn'),
    ordersBadge: document.getElementById('ownerOrdersBadge'),
    ordersList: document.getElementById('ownerOrdersList'),
    ordersFilter: document.getElementById('ownerOrdersFilter'),
    refreshOrdersBtn: document.getElementById('ownerRefreshOrdersBtn'),
    balanceTotal: document.getElementById('ownerBalanceTotal'),
    balanceForm: document.getElementById('ownerBalanceForm'),
    balanceEmail: document.getElementById('balanceCustomerEmail'),
    balanceAmount: document.getElementById('balanceAmount'),
    balanceNote: document.getElementById('balanceNote'),
    balanceFeedback: document.getElementById('balanceFormFeedback'),
    balancesList: document.getElementById('ownerBalancesList'),
    balanceLedgerList: document.getElementById('ownerBalanceLedgerList'),
    refreshBalancesBtn: document.getElementById('ownerRefreshBalancesBtn'),
    grantForm: document.getElementById('ownerGrantForm'),
    grantEmail: document.getElementById('grantEmail'),
    grantPercent: document.getElementById('grantPercent'),
    grantExpiry: document.getElementById('grantExpiry'),
    grantNote: document.getElementById('grantNote'),
    grantFeedback: document.getElementById('grantFormFeedback'),
    grantCreatedBox: document.getElementById('grantCreatedBox'),
    grantsList: document.getElementById('ownerGrantsList'),
    refreshGrantsBtn: document.getElementById('ownerRefreshGrantsBtn')
  };

  function updateOwnerButtonState() {
    const isAuth = isOwnerAuthenticated();
    if (ownerElements.triggerBtn) {
      if (isAuth) {
        ownerElements.triggerBtn.classList.add('authenticated');
        if (ownerElements.triggerText) ownerElements.triggerText.textContent = 'Owner Active ⚡';
      } else {
        ownerElements.triggerBtn.classList.remove('authenticated');
        if (ownerElements.triggerText) ownerElements.triggerText.textContent = 'Owner Panel';
      }
    }
  }

  // Expose the owner portal opener globally and bind F5 hotkey.
  // Inline handlers in index.html call this global function, so keep it
  // pointed at the single implementation defined below.
  window.openOwnerPortal = function() {
    openOwnerPortal();
  };

  // F5 Key Shortcut to open Owner Panel
  window.addEventListener('keydown', function(e) {
    if (e.key === 'F5' || e.code === 'F5' || e.keyCode === 116) {
      e.preventDefault();
      window.openOwnerPortal();
    }
  });


  function openOwnerPortal() {
    if (isOwnerAuthenticated()) {
      openOwnerDashboard();
      return;
    }

    const loginModal = document.getElementById('ownerLoginModal');
    const loginError = document.getElementById('ownerLoginError');
    const loginEmail = document.getElementById('ownerLoginEmail');
    const loginPassword = document.getElementById('ownerLoginPassword');

    if (loginError) {
      loginError.style.display = 'none';
      loginError.textContent = '';
    }
    if (loginEmail) loginEmail.value = OWNER_EMAIL;
    if (loginPassword) loginPassword.value = '';
    if (loginModal) {
      loginModal.classList.add('open');
      setTimeout(() => loginPassword && loginPassword.focus(), 150);
    }
  }

  function closeOwnerLogin() {
    const loginModal = document.getElementById('ownerLoginModal');
    if (loginModal) loginModal.classList.remove('open');
  }

  function openOwnerDashboard() {
    closeOwnerLogin();
    const panelModal = document.getElementById('ownerPanelModal');
    if (panelModal) {
      panelModal.classList.add('open');
      renderOwnerDashboard();
    }
  }

  function closeOwnerDashboard() {
    isOwnerSessionActive = false;
    const panelModal = document.getElementById('ownerPanelModal');
    if (panelModal) panelModal.classList.remove('open');
  }

  function setupOwnerEngine() {
    updateOwnerButtonState();

    // Triggers
    if (ownerElements.triggerBtn) ownerElements.triggerBtn.addEventListener('click', openOwnerPortal);
    if (ownerElements.mobileTriggerBtn) ownerElements.mobileTriggerBtn.addEventListener('click', () => {
      if (elements.mobileDrawer) elements.mobileDrawer.classList.remove('open');
      openOwnerPortal();
    });
    if (ownerElements.footerTriggerBtn) ownerElements.footerTriggerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openOwnerPortal();
    });

    // Delegate modal controls so handlers survive any DOM re-render.
    document.addEventListener('click', (e) => {
      if (e.target.closest('#ownerLoginModalClose')) closeOwnerLogin();
      if (e.target.closest('#ownerPanelModalClose')) closeOwnerDashboard();

      const copyGrantBtn = e.target.closest('[data-copy-grant]');
      if (copyGrantBtn) copyGrantCode(copyGrantBtn.dataset.copyGrant);

      const revokeGrantBtn = e.target.closest('[data-revoke-grant]');
      if (revokeGrantBtn) revokeOwnerGrant(revokeGrantBtn.dataset.revokeGrant);

      const toggle = e.target.closest('#togglePasswordVisibility');
      if (toggle) {
        const pwd = document.getElementById('ownerLoginPassword');
        if (pwd) {
          const show = pwd.type === 'password';
          pwd.type = show ? 'text' : 'password';
          toggle.textContent = show ? 'Hide Password' : 'Show Password';
        }
      }

      const toggleAdd = e.target.closest('#toggleAddProductFormBtn');
      if (toggleAdd) {
        const box = document.getElementById('addProductFormWrapper');
        if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
      }
      if (e.target.closest('#cancelAddProductBtn')) {
        const box = document.getElementById('addProductFormWrapper');
        if (box) box.style.display = 'none';
      }
    });

    // Login Form Submit — delegated so it works even if the modal DOM is re-rendered.
    document.addEventListener('submit', async (e) => {
      if (!e.target || e.target.id !== 'ownerLoginForm') return;
      e.preventDefault();

      const emailInput = document.getElementById('ownerLoginEmail');
      const pwdInput = document.getElementById('ownerLoginPassword');
      const email = ((emailInput && emailInput.value) || '').trim().toLowerCase();
      const pwd = ((pwdInput && pwdInput.value) || '').trim();

      if (email !== OWNER_EMAIL.toLowerCase()) {
        showLoginError(`Access denied. ${email} is not the registered owner account.`);
        return;
      }

      const submitBtn = document.getElementById('ownerLoginSubmitBtn');
      const originalHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Verifying…';
      }

      try {
        const data = await ownerApi('login', {
          email,
          password: pwd,
          defaults: {
            products: state.products,
            payments: getStoredPayments(),
            keys: buildDefaultKeys(state.products)
          }
        });

        ownerPassword = pwd;
        applyOwnerPayload(data);
        isOwnerSessionActive = true;
        updateOwnerButtonState();
        if (pwdInput) pwdInput.value = '';
        hideLoginError();
        showToast('Authenticated as Owner (rezinestudio@gmail.com)', '⚡');
        openOwnerDashboard();
      } catch (error) {
        showLoginError(error.message || 'Unable to verify owner credentials right now.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalHtml;
        }
      }
    });

    // All Owner Console forms use delegated handlers. This keeps them working
    // even if a later setup step throws before its direct listeners are bound.
    const ownerFormHandlers = {
      ownerAddProductForm: handleOwnerAddProduct,
      ownerAddKeysForm: handleOwnerAddKeys,
      ownerPaymentsForm: handleOwnerSavePayments,
      ownerBalanceForm: handleOwnerBalanceSubmit,
      ownerGrantForm: handleOwnerGrantSubmit,
      ownerChangePasswordForm: handleOwnerChangePassword
    };
    document.addEventListener('submit', (e) => {
      const handler = e.target && ownerFormHandlers[e.target.id];
      if (typeof handler === 'function') handler(e);
    });

    // Logout
    if (ownerElements.logoutBtn) {
      ownerElements.logoutBtn.addEventListener('click', () => {
        isOwnerSessionActive = false;
        ownerPassword = '';
        sharedState.keys = {};
        updateOwnerButtonState();
        closeOwnerDashboard();
        loadPublicStore();
        showToast('Logged out of owner console.');
      });
    }

    // Tab Switching inside Owner Panel
    ownerElements.tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        ownerElements.tabBtns.forEach(b => b.classList.toggle('active', b === btn));
        ownerElements.tabPanes.forEach(pane => {
          pane.classList.toggle('active', pane.id === `ownerPane-${tab}`);
        });
        if (tab === 'stock') populateStockSelectors();
        if (tab === 'payments') renderOwnerPayments();
        if (tab === 'products') renderOwnerProducts();
        if (tab === 'orders') renderOwnerOrders();
        if (tab === 'balances') renderOwnerBalances();
        if (tab === 'grants') renderOwnerGrants();
      });
    });

    // Product thumbnail picker (add form + existing products)
    if (ownerElements.chooseNewProdImageBtn) {
      ownerElements.chooseNewProdImageBtn.addEventListener('click', () => {
        openImagePicker({
          mode: 'new',
          current: ownerElements.newProdImage ? ownerElements.newProdImage.value : PRODUCT_IMAGE_PRESETS[0].src
        });
      });
    }
    if (ownerElements.imagePickerClose) ownerElements.imagePickerClose.addEventListener('click', closeImagePicker);
    if (ownerElements.imagePickerCancelBtn) ownerElements.imagePickerCancelBtn.addEventListener('click', closeImagePicker);
    if (ownerElements.imagePickerSaveBtn) ownerElements.imagePickerSaveBtn.addEventListener('click', saveImagePickerSelection);
    if (ownerElements.applyImageUrlBtn) ownerElements.applyImageUrlBtn.addEventListener('click', applyImagePickerUrl);
    if (ownerElements.imagePickerFileInput) {
      ownerElements.imagePickerFileInput.addEventListener('change', handleImagePickerUpload);
    }

    // Key Count input helper
    if (ownerElements.stockTextarea) {
      ownerElements.stockTextarea.addEventListener('input', () => {
        const lines = ownerElements.stockTextarea.value.split('\n').map(l => l.trim()).filter(Boolean);
        ownerElements.stockInputCount.textContent = `${lines.length} key${lines.length === 1 ? '' : 's'} detected`;
      });
    }

    if (ownerElements.refreshStockBtn) {
      ownerElements.refreshStockBtn.addEventListener('click', renderStockLedger);
    }

    if (ownerElements.resetPaymentsBtn) {
      ownerElements.resetPaymentsBtn.addEventListener('click', async () => {
        if (confirm('Restore default payment gateway addresses?')) {
          if (!(await saveStoredPayments(DEFAULT_PAYMENT_METHODS))) return;
          renderOwnerPayments();
          showToast('Payment gateways restored to defaults.');
        }
      });
    }

    // Order verification queue
    if (ownerElements.refreshOrdersBtn) {
      ownerElements.refreshOrdersBtn.addEventListener('click', () => renderOwnerOrders());
    }
    if (ownerElements.refreshBalancesBtn) {
      ownerElements.refreshBalancesBtn.addEventListener('click', () => renderOwnerBalances());
    }
    if (ownerElements.refreshGrantsBtn) {
      ownerElements.refreshGrantsBtn.addEventListener('click', () => refreshOwnerGrants());
    }
    if (ownerElements.ordersFilter) {
      ownerElements.ordersFilter.addEventListener('click', (e) => {
        const chip = e.target.closest('.order-filter-chip');
        if (!chip) return;
        ownerOrdersFilter = chip.dataset.status || 'pending';
        ownerElements.ordersFilter.querySelectorAll('.order-filter-chip').forEach(c => {
          c.classList.toggle('active', c === chip);
        });
        renderOwnerOrders();
      });
    }

    // Store Reset
    if (ownerElements.resetStoreBtn) {
      ownerElements.resetStoreBtn.addEventListener('click', handleOwnerResetStore);
    }

    // Change stock variant on product change
    if (ownerElements.stockProductSelect) {
      ownerElements.stockProductSelect.addEventListener('change', updateStockVariantDropdown);
    }
  }

  // ---------------------------------------------------------------------------
  // Product Thumbnail Image Picker
  // ---------------------------------------------------------------------------
  let imagePickerState = { mode: 'new', productId: null, selected: PRODUCT_IMAGE_PRESETS[0].src };

  function setImagePickerSelection(src) {
    if (!src) return;
    imagePickerState.selected = src;
    if (ownerElements.imagePickerPreview) ownerElements.imagePickerPreview.src = src;
    if (ownerElements.imagePickerSourceLabel) {
      ownerElements.imagePickerSourceLabel.textContent = src.startsWith('data:') ? 'Uploaded image (saved to this browser)' : src;
    }
    if (ownerElements.imagePickerError) ownerElements.imagePickerError.style.display = 'none';
    if (ownerElements.imagePickerPresets) {
      ownerElements.imagePickerPresets.querySelectorAll('.image-picker-item').forEach(item => {
        item.classList.toggle('active', item.dataset.src === src);
      });
    }
  }

  function openImagePicker(opts) {
    imagePickerState = {
      mode: opts.mode || 'new',
      productId: opts.productId || null,
      selected: opts.current || PRODUCT_IMAGE_PRESETS[0].src
    };
    if (ownerElements.imagePickerCustomUrl) ownerElements.imagePickerCustomUrl.value = '';
    if (ownerElements.imagePickerFileInput) ownerElements.imagePickerFileInput.value = '';
    if (ownerElements.imagePickerError) ownerElements.imagePickerError.style.display = 'none';

    if (ownerElements.imagePickerPresets) {
      ownerElements.imagePickerPresets.innerHTML = PRODUCT_IMAGE_PRESETS.map(p => `
        <button type="button" class="image-picker-item" data-src="${p.src}" title="${p.label}">
          <img src="${p.src}" alt="${p.label}">
          <span>${p.label}</span>
        </button>
      `).join('');
      ownerElements.imagePickerPresets.querySelectorAll('.image-picker-item').forEach(item => {
        item.addEventListener('click', () => setImagePickerSelection(item.dataset.src));
      });
    }

    setImagePickerSelection(imagePickerState.selected);
    if (ownerElements.imagePickerModal) ownerElements.imagePickerModal.classList.add('open');
  }

  function closeImagePicker() {
    if (ownerElements.imagePickerModal) ownerElements.imagePickerModal.classList.remove('open');
  }

  function applyImagePickerUrl() {
    const url = (ownerElements.imagePickerCustomUrl && ownerElements.imagePickerCustomUrl.value || '').trim();
    if (!url) {
      if (ownerElements.imagePickerError) {
        ownerElements.imagePickerError.textContent = 'Enter an image URL first.';
        ownerElements.imagePickerError.style.display = 'block';
      }
      return;
    }
    setImagePickerSelection(url);
  }

  function handleImagePickerUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      if (ownerElements.imagePickerError) {
        ownerElements.imagePickerError.textContent = 'Please choose an image file.';
        ownerElements.imagePickerError.style.display = 'block';
      }
      return;
    }

    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => setImagePickerSelection(String(reader.result));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        setImagePickerSelection(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => {
        if (ownerElements.imagePickerError) {
          ownerElements.imagePickerError.textContent = 'That image could not be read.';
          ownerElements.imagePickerError.style.display = 'block';
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function saveImagePickerSelection() {
    const src = imagePickerState.selected;
    if (imagePickerState.mode === 'existing' && imagePickerState.productId != null) {
      const prod = state.products.find(p => p.id === imagePickerState.productId);
      if (prod) {
        prod.image = src;
        if (prod.images && prod.images.length) prod.images[0].url = src;
        await saveStoredProducts(state.products);
        renderFeatured();
        renderCatalog();
        renderOwnerProducts();
        showToast(`Thumbnail updated for "${prod.name}".`, '🖼️');
      }
    } else {
      if (ownerElements.newProdImage) ownerElements.newProdImage.value = src;
      if (ownerElements.newProdImagePreview) ownerElements.newProdImagePreview.src = src;
      if (ownerElements.newProdImageHint) {
        ownerElements.newProdImageHint.textContent = src.startsWith('data:') ? 'Uploaded image (saved to this browser)' : src;
      }
      showToast('Product thumbnail selected.', '🖼️');
    }
    closeImagePicker();
  }

  function showLoginError(msg) {
    const el = document.getElementById('ownerLoginError');
    if (el) {
      el.textContent = msg;
      el.style.display = 'block';
    }
  }

  function hideLoginError() {
    const el = document.getElementById('ownerLoginError');
    if (el) {
      el.textContent = '';
      el.style.display = 'none';
    }
  }

  // Render Owner Dashboard
  function renderOwnerDashboard() {
    renderOwnerStats();
    renderOwnerProducts();
    populateStockSelectors();
    renderStockLedger();
    renderOwnerPayments();
    renderOwnerOrders();
    renderOwnerBalances();
    renderOwnerGrants();
  }

  function renderOwnerStats() {
    if (ownerElements.statProducts) {
      ownerElements.statProducts.textContent = state.products.length;
    }
    const allKeys = getStoredKeys();
    let totalKeys = 0;
    Object.values(allKeys).forEach(kList => {
      if (Array.isArray(kList)) totalKeys += kList.length;
    });
    if (ownerElements.statKeys) {
      ownerElements.statKeys.textContent = totalKeys;
    }
    const payments = getStoredPayments();
    const activeCount = payments.filter(p => p.enabled).length;
    if (ownerElements.statGateways) {
      ownerElements.statGateways.textContent = `${activeCount} Active`;
    }
  }

  // 1. Products Management
  function renderOwnerProducts() {
    if (!ownerElements.productsList) return;
    if (state.products.length === 0) {
      ownerElements.productsList.innerHTML = `
        <div style="padding: 30px; text-align: center; color: var(--text-muted);">
          No products currently listed in store. Click "Add New Product" above to create one.
        </div>
      `;
      return;
    }

    const allKeys = getStoredKeys();

    ownerElements.productsList.innerHTML = state.products.map(p => {
      const minPrice = (p.variants && p.variants.length > 0)
        ? Math.min(...p.variants.map(v => typeof v.price === 'number' ? v.price : parseFloat(v.price || 0)))
        : (parseFloat(p.price || 7.99));
      
      const img = getProductImage(p);
      const statusColor = p.status_color || '#10b981';
      const statusText = p.status || 'Undetected';

      // Count keys for this product
      let prodKeysCount = 0;
      (p.variants || []).forEach(v => {
        const k = `${p.id}_${v.id}`;
        if (allKeys[k]) prodKeysCount += allKeys[k].length;
      });

      return `
        <div class="owner-product-row" data-product-id="${p.id}">
          <div class="owner-prod-left">
            <img src="${img}" alt="${p.name}" class="owner-prod-thumb" onerror="this.onerror=null; this.src='assets/fortnite.svg';">
            <div class="owner-prod-meta">
              <span class="owner-prod-title">${p.name}</span>
              <span class="owner-prod-category">
                <span>Category: <strong style="color: #ffffff;">${p.category}</strong></span>
                <span>&bull;</span>
                <span>Starting at <strong style="color: #ff3850;">$${minPrice.toFixed(2)}</strong></span>
                <span>&bull;</span>
                <span>Keys in Stock: <strong style="color: ${prodKeysCount > 0 ? '#10b981' : '#ef4444'};">${prodKeysCount}</strong></span>
              </span>
            </div>
          </div>
          <div class="owner-prod-right">
            <span class="owner-prod-status-pill" style="border: 1px solid ${statusColor}60; color: ${statusColor}; background: ${statusColor}15;">
              <span class="undetected-dot" style="background: ${statusColor}; width: 6px; height: 6px; box-shadow: 0 0 6px ${statusColor};"></span>
              ${statusText}
            </span>
            <button type="button" class="owner-prod-image-btn btn-change-prod-image" data-product-id="${p.id}" title="Change this product's thumbnail">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
              <span>Image</span>
            </button>
            <button class="btn-delete-prod" data-product-id="${p.id}" title="Remove this product from catalog">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              <span>Delete</span>
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Bind thumbnail change events
    ownerElements.productsList.querySelectorAll('.btn-change-prod-image').forEach(btn => {
      btn.addEventListener('click', () => {
        const prodId = parseInt(btn.dataset.productId, 10);
        const prod = state.products.find(p => p.id === prodId);
        if (!prod) return;
        openImagePicker({ mode: 'existing', productId: prodId, current: getProductImage(prod) });
      });
    });

    // Bind delete events
    ownerElements.productsList.querySelectorAll('.btn-delete-prod').forEach(btn => {
      btn.addEventListener('click', async () => {
        const prodId = parseInt(btn.dataset.productId, 10);
        const prod = state.products.find(p => p.id === prodId);
        if (!prod) return;
        if (confirm(`Are you sure you want to permanently delete "${prod.name}" from the store catalog?`)) {
          state.products = state.products.filter(p => p.id !== prodId);
          await saveStoredProducts(state.products);
          renderCategoryFilters();
          renderFeatured();
          renderCatalog();
          renderOwnerDashboard();
          showToast(`Deleted "${prod.name}" from store.`);
        }
      });
    });
  }

  async function handleOwnerAddProduct(e) {
    e.preventDefault();
    const name = document.getElementById('newProdName').value.trim();
    const category = document.getElementById('newProdCategory').value.trim();
    const imgUrl = (ownerElements.newProdImage && ownerElements.newProdImage.value.trim()) || PRODUCT_IMAGE_PRESETS[0].src;
    const status = document.getElementById('newProdStatus').value;
    const desc = document.getElementById('newProdDesc').value.trim();
    const isFeatured = document.getElementById('newProdFeatured').checked;

    const pDay = parseFloat(document.getElementById('vPriceDay').value) || 7.99;
    const pWeek = parseFloat(document.getElementById('vPriceWeek').value) || 24.99;
    const pMonth = parseFloat(document.getElementById('vPriceMonth').value) || 54.99;
    const pLife = parseFloat(document.getElementById('vPriceLife').value) || 149.99;

    const newId = Date.now();

    const newProduct = {
      id: newId,
      name: name,
      category: category,
      image: imgUrl,
      status: status,
      status_text: status,
      status_color: status === 'Undetected' ? '#10b981' : (status === 'Testing' ? '#f59e0b' : '#ef4444'),
      bestseller: isFeatured,
      featured: isFeatured,
      description: desc,
      desc: desc,
      features: [
        'Kernel Ring-0 Hypervisor Isolated Execution',
        'Streamproof Overlays for OBS & Discord Capture',
        'Built-in Hardware ID Protection & Clean Dispatch',
        'Verified Key Delivery & Setup Instructions Included'
      ],
      variants: [
        { id: `var_${newId}_day`, name: '1 Day License', price: pDay },
        { id: `var_${newId}_week`, name: '7 Days License', price: pWeek, popular: true },
        { id: `var_${newId}_month`, name: '30 Days License', price: pMonth },
        { id: `var_${newId}_life`, name: 'Lifetime Access', price: pLife }
      ]
    };

    state.products.unshift(newProduct);
    sharedState.products = clone(state.products);

    // Seed empty keys list for the new product
    const allKeys = getStoredKeys();
    newProduct.variants.forEach(v => {
      allKeys[`${newProduct.id}_${v.id}`] = [];
    });
    sharedState.keys = clone(allKeys);

    if (!(await persistSharedState())) return;

    ownerElements.addProductForm.reset();
    ownerElements.addProductBox.style.display = 'none';
    if (ownerElements.newProdImage) ownerElements.newProdImage.value = PRODUCT_IMAGE_PRESETS[0].src;
    if (ownerElements.newProdImagePreview) ownerElements.newProdImagePreview.src = PRODUCT_IMAGE_PRESETS[0].src;
    if (ownerElements.newProdImageHint) ownerElements.newProdImageHint.textContent = PRODUCT_IMAGE_PRESETS[0].src;

    renderCategoryFilters();
    renderFeatured();
    renderCatalog();
    renderOwnerDashboard();
    showToast(`Published "${name}" to store catalog!`, '🔥');
  }

  // 1b. Purchase verification queue (owner only)
  let ownerOrdersData = [];
  let ownerOrdersFilter = 'pending';

  async function renderOwnerOrders() {
    if (!ownerElements.ordersList) return;
    ownerElements.ordersList.innerHTML = '<div class="owner-loading">Loading orders...</div>';

    try {
      const data = await orderApi('list', {});
      ownerOrdersData = Array.isArray(data.orders) ? data.orders : [];
    } catch (error) {
      ownerElements.ordersList.innerHTML = `
        <div class="owner-alert error" style="display: block;">
          ${escapeHtml(error.message || 'Could not load orders.')}
        </div>
      `;
      return;
    }

    const pendingCount = ownerOrdersData.filter(order => order && order.status === 'pending').length;
    if (ownerElements.ordersBadge) ownerElements.ordersBadge.textContent = pendingCount;

    const visible = ownerOrdersFilter === 'all'
      ? ownerOrdersData
      : ownerOrdersData.filter(order => order && order.status === ownerOrdersFilter);

    if (visible.length === 0) {
      ownerElements.ordersList.innerHTML = `
        <div class="empty-state" style="text-align: center; padding: 28px;">
          <p>No ${escapeHtml(ownerOrdersFilter)} orders found.</p>
          <span class="input-hint">New purchases appear here as Pending until you verify them.</span>
        </div>
      `;
      return;
    }

    ownerElements.ordersList.innerHTML = visible.map(order => {
      const meta = orderStatusMeta(order.status);
      const created = order.createdAt ? new Date(order.createdAt).toLocaleString() : '-';
      const items = Array.isArray(order.items) ? order.items : [];
      const itemsHTML = items.map(item => `
        <span class="owner-order-item">${escapeHtml(item.quantity)}x ${escapeHtml(item.productName)} (${escapeHtml(item.variantName)})</span>
      `).join('');
      const keys = order.delivery && Array.isArray(order.delivery.keys) ? order.delivery.keys : [];
      const keysHTML = keys.length > 0 ? `
        <div class="owner-order-keys">
          <strong>Dispatched keys:</strong>
          ${keys.map(key => `<code>${escapeHtml(key.key)}</code>`).join('')}
        </div>
      ` : '';

      return `
        <div class="owner-order-card" data-order-id="${escapeHtml(order.id)}">
          <div class="owner-order-head">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <strong>${escapeHtml(order.id)}</strong>
              <span class="order-status-pill" style="color: ${meta.color}; border-color: ${meta.color}66; background: ${meta.color}18;">${meta.label}</span>
            </div>
            <span>${escapeHtml(created)}</span>
          </div>
          <div class="owner-order-grid">
            <div><span>Email</span><strong>${escapeHtml(order.email || '-')}</strong></div>
            <div><span>Discord</span><strong>${escapeHtml(order.discord || 'Not provided')}</strong></div>
            <div><span>Gateway</span><strong>${escapeHtml(order.gatewayName || 'Gateway')}</strong></div>
            <div><span>Total</span><strong>$${(Number(order.total) || 0).toFixed(2)} USD</strong></div>
          </div>
          <div class="owner-order-items">${itemsHTML}</div>
          <div class="owner-order-flag ${order.requiresDiscord ? '' : 'instant'}">
            ${isCardGateway({ id: order.gatewayId, name: order.gatewayName })
              ? 'Card via Eneba - confirm the $1 Apple Gift Card codes in the Discord ticket before approving.'
              : (order.requiresDiscord
                ? 'Discord required - confirm membership and payment proof in discord.gg/deepsense before approving.'
                : 'Customer Balance order - credit is charged automatically when you approve.')}
          </div>
          ${order.rejectionReason ? `<div class="owner-order-reason">Rejected: ${escapeHtml(order.rejectionReason)}</div>` : ''}
          ${keysHTML}
          ${order.status === 'pending' ? `
            <div class="owner-order-actions">
              <button type="button" class="btn btn-primary btn-sm" data-order-action="fulfill">Approve &amp; Dispatch Keys</button>
              <button type="button" class="btn btn-secondary btn-sm" data-order-action="reject">Reject</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    ownerElements.ordersList.querySelectorAll('[data-order-action]').forEach(button => {
      button.addEventListener('click', async () => {
        const card = button.closest('.owner-order-card');
        const id = card && card.dataset.orderId;
        const action = button.dataset.orderAction;
        if (!id || (action !== 'fulfill' && action !== 'reject')) return;

        if (action === 'reject' && !confirm(`Reject order ${id}? The customer will see this decision.`)) return;

        button.disabled = true;
        try {
          await orderApi(action, {
            id,
            reason: action === 'reject' ? 'Payment could not be verified in Discord.' : undefined
          });
          showToast(
            action === 'fulfill' ? `Order ${id} approved. Keys dispatched.` : `Order ${id} rejected.`,
            action === 'fulfill' ? '✅' : '⚠️'
          );
          renderStockLedger();
          renderOwnerStats();
          renderOwnerProducts();
          await renderOwnerOrders();
          // Rejected orders release their grant, so refresh the list/status.
          await refreshOwnerGrants();
          if (action === 'fulfill') refreshRecentPurchases();
        } catch (error) {
          showToast(error.message || 'Could not update this order.', '⚠️');
          button.disabled = false;
        }
      });
    });
  }

  // 1c. Customer balances (owner can credit/set; customers can only view)
  async function renderOwnerBalances() {
    if (!ownerElements.balancesList) return;
    ownerElements.balancesList.innerHTML = '<div class="owner-loading">Loading balances...</div>';
    if (ownerElements.balanceLedgerList) ownerElements.balanceLedgerList.innerHTML = '<div class="owner-loading">Loading activity...</div>';

    let data;
    try {
      data = await balanceApi('list', {});
    } catch (error) {
      const message = escapeHtml(error.message || 'Could not load balances.');
      if (ownerElements.balancesList) ownerElements.balancesList.innerHTML = `<div class="owner-alert error" style="display: block;">${message}</div>`;
      if (ownerElements.balanceLedgerList) ownerElements.balanceLedgerList.innerHTML = '';
      return;
    }

    const balances = Array.isArray(data.balances) ? data.balances : [];
    if (ownerElements.balanceTotal) {
      ownerElements.balanceTotal.innerHTML = `
        <span>Total outstanding store credit</span>
        <strong>$${(Number(data.total) || 0).toFixed(2)} USD</strong>
        <span>${balances.length} customer${balances.length === 1 ? '' : 's'}</span>
      `;
    }

    ownerElements.balancesList.innerHTML = balances.length === 0
      ? '<div class="owner-balance-empty">No customer balances yet. Add credit above to create one.</div>'
      : balances.map(entry => `
          <div class="owner-balance-row">
            <span>${escapeHtml(entry.email)}</span>
            <strong>$${(Number(entry.balance) || 0).toFixed(2)}</strong>
          </div>
        `).join('');

    const ledger = Array.isArray(data.ledger) ? data.ledger.slice(-30).reverse() : [];
    if (ownerElements.balanceLedgerList) {
      ownerElements.balanceLedgerList.innerHTML = ledger.length === 0
        ? '<div class="owner-balance-empty">No balance activity yet.</div>'
        : ledger.map(entry => {
            const charge = entry.type === 'charge';
            const sign = charge ? '-' : '+';
            const label = charge ? 'Order charge' : (entry.type === 'set' ? 'Set by owner' : 'Added by owner');
            return `
              <div class="owner-balance-row ledger">
                <span>
                  <strong>${escapeHtml(entry.email)}</strong>
                  <small>${label}${entry.note ? ` &bull; ${escapeHtml(entry.note)}` : ''}${entry.orderId ? ` &bull; ${escapeHtml(entry.orderId)}` : ''}</small>
                  <small>${entry.createdAt ? escapeHtml(new Date(entry.createdAt).toLocaleString()) : ''}</small>
                </span>
                <span class="${charge ? 'negative' : 'positive'}">
                  ${sign}$${(money(entry.amount)).toFixed(2)}
                  <small>Balance: $${(money(entry.balanceAfter)).toFixed(2)}</small>
                </span>
              </div>
            `;
          }).join('');
    }
  }

  function money(cents) {
    return (Math.round(Number(cents) || 0) / 100);
  }

  async function handleOwnerBalanceSubmit(e) {
    e.preventDefault();
    const feedback = ownerElements.balanceFeedback;
    if (!feedback) return;
    feedback.style.display = 'none';

    const email = ((ownerElements.balanceEmail && ownerElements.balanceEmail.value) || '').trim();
    const amount = ((ownerElements.balanceAmount && ownerElements.balanceAmount.value) || '').trim();
    const note = ((ownerElements.balanceNote && ownerElements.balanceNote.value) || '').trim();
    const mode = (e.submitter && e.submitter.dataset && e.submitter.dataset.balanceMode) || 'credit';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      feedback.className = 'owner-alert error';
      feedback.textContent = 'Enter a valid customer email address.';
      feedback.style.display = 'block';
      return;
    }
    if (!Number.isFinite(Number(amount)) || (mode === 'credit' && Number(amount) <= 0)) {
      feedback.className = 'owner-alert error';
      feedback.textContent = mode === 'credit' ? 'Enter an amount greater than zero.' : 'Enter a valid amount (0 clears the balance).';
      feedback.style.display = 'block';
      return;
    }

    const buttons = ownerElements.balanceForm.querySelectorAll('button[type="submit"]');
    buttons.forEach(btn => { btn.disabled = true; });

    try {
      const result = await balanceApi(mode, { email, amount: Number(amount), note });
      feedback.className = 'owner-alert success';
      feedback.textContent = `${mode === 'set' ? 'Balance updated.' : 'Added credit.'} Current balance: $${(Number(result.balance) || 0).toFixed(2)} for ${result.email}.`;
      feedback.style.display = 'block';
      if (ownerElements.balanceAmount) ownerElements.balanceAmount.value = '';
      await renderOwnerBalances();
      showToast(`Customer balance updated for ${result.email}.`, '💳');
    } catch (error) {
      feedback.className = 'owner-alert error';
      feedback.textContent = error.message || 'Could not update this balance.';
      feedback.style.display = 'block';
    } finally {
      buttons.forEach(btn => { btn.disabled = false; });
    }
  }

  // 1b. Owner Grants (single-use discount codes bound to one email)
  function grantStatus(grant) {
    if (grant.revokedAt) return 'revoked';
    if (grant.usedAt) return 'used';
    if (grant.expiresAt && Date.parse(grant.expiresAt) < Date.now()) return 'expired';
    return 'active';
  }

  function formatGrantDate(value) {
    const stamp = Date.parse(value);
    return Number.isFinite(stamp) ? new Date(stamp).toLocaleDateString() : '';
  }

  function renderOwnerGrants() {
    if (!ownerElements.grantsList) return;
    const grants = Array.isArray(sharedState.grants) ? sharedState.grants : [];
    if (grants.length === 0) {
      ownerElements.grantsList.innerHTML = '<div class="owner-balance-empty">No owner grants yet. Create one above to hand a customer a discount.</div>';
      return;
    }

    const sorted = [...grants].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );

    ownerElements.grantsList.innerHTML = sorted.map(grant => {
      const status = grantStatus(grant);
      const meta = [`${grant.percent}% off`, grant.note]
        .filter(Boolean)
        .map(value => escapeHtml(value))
        .join(' &bull; ');
      const dates = [
        grant.createdAt ? `Created ${formatGrantDate(grant.createdAt)}` : '',
        grant.expiresAt ? `Expires ${formatGrantDate(grant.expiresAt)}` : 'No expiry',
        grant.usedAt ? `Used ${formatGrantDate(grant.usedAt)}` : ''
      ].filter(Boolean).map(value => escapeHtml(value)).join(' &bull; ');

      return `
        <div class="owner-grant-row">
          <div class="owner-grant-info">
            <strong class="owner-grant-code">${escapeHtml(grant.code)}</strong>
            <small>${escapeHtml(grant.email)} &bull; ${meta}</small>
            <small>${dates}</small>
          </div>
          <div class="owner-grant-actions">
            <span class="owner-grant-status ${status}">${status}</span>
            <button type="button" class="btn btn-secondary btn-sm" data-copy-grant="${escapeHtml(grant.code)}">Copy</button>
            ${status === 'active' ? `<button type="button" class="btn btn-secondary btn-sm" data-revoke-grant="${escapeHtml(grant.code)}">Revoke</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  async function handleOwnerGrantSubmit(e) {
    e.preventDefault();
    const feedback = ownerElements.grantFeedback;
    if (!feedback) return;
    feedback.style.display = 'none';

    const email = ((ownerElements.grantEmail && ownerElements.grantEmail.value) || '').trim();
    const percent = Math.round(Number(ownerElements.grantPercent && ownerElements.grantPercent.value));
    const days = Number(ownerElements.grantExpiry && ownerElements.grantExpiry.value);
    const note = ((ownerElements.grantNote && ownerElements.grantNote.value) || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      feedback.className = 'owner-alert error';
      feedback.textContent = 'Enter a valid customer email address.';
      feedback.style.display = 'block';
      return;
    }
    if (!Number.isFinite(percent) || percent < 1 || percent > 100) {
      feedback.className = 'owner-alert error';
      feedback.textContent = 'The discount must be between 1% and 100%.';
      feedback.style.display = 'block';
      return;
    }

    const submit = ownerElements.grantForm
      ? ownerElements.grantForm.querySelector('button[type="submit"]')
      : null;
    if (submit) submit.disabled = true;

    try {
      const data = await ownerApi('grant', {
        email,
        percent,
        expiresInDays: Number.isFinite(days) ? days : 0,
        note
      });
      applyOwnerPayload(data);
      renderOwnerGrants();

      const grant = data.grant || null;
      if (grant && ownerElements.grantCreatedBox) {
        ownerElements.grantCreatedBox.style.display = 'block';
        ownerElements.grantCreatedBox.innerHTML = `
          <div class="owner-grant-created-title">Grant created for <strong>${escapeHtml(grant.email)}</strong> &mdash; <strong>${grant.percent}% off</strong>${grant.expiresAt ? ` &bull; expires ${escapeHtml(formatGrantDate(grant.expiresAt))}` : ' &bull; no expiry'}</div>
          <div class="owner-grant-created-row">
            <span class="owner-grant-code">${escapeHtml(grant.code)}</span>
            <button type="button" class="btn btn-primary btn-sm" data-copy-grant="${escapeHtml(grant.code)}">Copy code</button>
          </div>
          <p class="owner-grant-created-note">Send this code to the customer. It only works on <strong>${escapeHtml(grant.email)}</strong> and can be used once.</p>
        `;
      }

      feedback.className = 'owner-alert success';
      feedback.textContent = `Grant ${grant ? grant.code : ''} created for ${email}.`;
      feedback.style.display = 'block';
      if (ownerElements.grantNote) ownerElements.grantNote.value = '';
      if (typeof showToast === 'function') showToast(`Grant code created for ${email}.`, '🎟️');
    } catch (error) {
      feedback.className = 'owner-alert error';
      feedback.textContent = error.message || 'Could not create this grant.';
      feedback.style.display = 'block';
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  async function copyGrantCode(code) {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      if (typeof showToast === 'function') showToast(`Copied ${code} to clipboard.`, '📋');
    } catch {
      const area = document.createElement('textarea');
      area.value = code;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        if (typeof showToast === 'function') showToast(`Copied ${code} to clipboard.`, '📋');
      } catch {
        if (typeof showToast === 'function') showToast(`Copy failed. Code: ${code}`, '⚠️');
      }
      document.body.removeChild(area);
    }
  }

  async function revokeOwnerGrant(code) {
    if (!code) return;
    if (!confirm(`Revoke grant ${code}? The customer will no longer be able to use it.`)) return;
    try {
      const data = await ownerApi('revokeGrant', { code });
      applyOwnerPayload(data);
      renderOwnerGrants();
      if (typeof showToast === 'function') showToast(`Grant ${code} revoked.`, '🚫');
    } catch (error) {
      if (typeof showToast === 'function') showToast(error.message || 'Could not revoke that grant.', '⚠️');
    }
  }

  async function refreshOwnerGrants() {
    if (ownerElements.grantsList) {
      ownerElements.grantsList.innerHTML = '<div class="owner-loading">Loading grants...</div>';
    }
    try {
      const data = await ownerApi('get');
      applyOwnerPayload(data);
      renderOwnerGrants();
    } catch (error) {
      if (ownerElements.grantsList) {
        ownerElements.grantsList.innerHTML = `<div class="owner-alert error" style="display: block;">${escapeHtml(error.message || 'Could not load grants.')}</div>`;
      }
    }
  }

  // 2. Stock & Keys Provisioning
  function populateStockSelectors() {
    if (!ownerElements.stockProductSelect) return;
    ownerElements.stockProductSelect.innerHTML = state.products.map(p => `
      <option value="${p.id}">${p.name} (${p.category})</option>
    `).join('');
    updateStockVariantDropdown();
  }

  function updateStockVariantDropdown() {
    if (!ownerElements.stockProductSelect || !ownerElements.stockVariantSelect) return;
    const prodId = parseInt(ownerElements.stockProductSelect.value, 10);
    const prod = state.products.find(p => p.id === prodId);
    if (!prod || !prod.variants) {
      ownerElements.stockVariantSelect.innerHTML = '<option value="default">Standard License</option>';
      return;
    }
    ownerElements.stockVariantSelect.innerHTML = prod.variants.map(v => `
      <option value="${v.id}">${v.name} ($${v.price})</option>
    `).join('');
  }

  async function handleOwnerAddKeys(e) {
    e.preventDefault();
    const prodId = parseInt(ownerElements.stockProductSelect.value, 10);
    const varId = ownerElements.stockVariantSelect.value;
    const rawText = ownerElements.stockTextarea.value;
    const keys = rawText.split('\n').map(k => k.trim()).filter(Boolean);

    if (keys.length === 0) {
      alert('Please enter at least one license key to deposit.');
      return;
    }

    const prod = state.products.find(p => p.id === prodId);
    const varObj = (prod && prod.variants) ? prod.variants.find(v => v.id === varId) : null;
    const varName = varObj ? varObj.name : 'License';

    const allKeys = getStoredKeys();
    const keySlot = `${prodId}_${varId}`;
    if (!allKeys[keySlot]) allKeys[keySlot] = [];
    allKeys[keySlot].push(...keys);
    if (!(await saveStoredKeys(allKeys))) return;

    ownerElements.stockTextarea.value = '';
    ownerElements.stockInputCount.textContent = '0 keys detected';

    renderStockLedger();
    renderOwnerStats();
    renderOwnerProducts();
    showToast(`Deposited ${keys.length} keys into ${prod ? prod.name : 'product'} (${varName})!`, '🔑');
  }

  function renderStockLedger() {
    if (!ownerElements.stockLedgerList) return;
    const allKeys = getStoredKeys();

    const itemsHTML = state.products.map(p => {
      const variants = p.variants || [{ id: 'default', name: 'Standard Access' }];
      const variantsLedger = variants.map(v => {
        const slot = `${p.id}_${v.id}`;
        const keyList = allKeys[slot] || [];
        const count = keyList.length;
        return `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 0; font-size: 12px; border-bottom: 1px solid rgba(255, 255, 255, 0.04);">
            <span style="color: #a1a1aa;">${v.name}:</span>
            <span style="font-weight: 700; color: ${count > 0 ? '#10b981' : '#ef4444'};">
              ${count} available
            </span>
          </div>
        `;
      }).join('');

      return `
        <div class="owner-stock-item">
          <div style="flex: 1;">
            <div class="owner-stock-item-title">${p.name}</div>
            <div class="owner-stock-item-sub" style="margin-top: 6px;">
              ${variantsLedger}
            </div>
          </div>
        </div>
      `;
    }).join('');

    ownerElements.stockLedgerList.innerHTML = itemsHTML || '<div style="color: #a1a1aa; padding: 15px;">No products found.</div>';
  }

  // 3. Payment Methods Routing
  function renderOwnerPayments() {
    if (!ownerElements.gatewaysContainer) return;
    const payments = getStoredPayments();

    ownerElements.gatewaysContainer.innerHTML = payments.map((gw, idx) => `
      <div class="owner-gateway-card">
        <div class="owner-gw-header">
          <span class="owner-gw-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff1f38" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
            <span>${gw.name}</span>
          </span>
          <label class="switch-toggle" title="Toggle gateway on/off">
            <input type="checkbox" class="gw-enable-toggle" data-idx="${idx}" ${gw.enabled ? 'checked' : ''}>
            <span class="slider-round"></span>
          </label>
        </div>
        <div style="font-size: 11px; color: var(--text-muted);">${gw.sub}</div>
        <div style="display: flex; flex-direction: column; gap: 4px;">
          <label style="font-size: 11px; font-weight: 700; color: #a1a1aa;">${gw.fieldLabel}:</label>
          <input type="text" class="owner-gw-input gw-addr-input" data-idx="${idx}" value="${gw.address}" placeholder="Enter ${gw.name} destination address/id">
        </div>
      </div>
    `).join('');
  }

  async function handleOwnerSavePayments(e) {
    e.preventDefault();
    const payments = getStoredPayments();
    const toggles = ownerElements.gatewaysContainer.querySelectorAll('.gw-enable-toggle');
    const inputs = ownerElements.gatewaysContainer.querySelectorAll('.gw-addr-input');

    toggles.forEach(toggle => {
      const idx = parseInt(toggle.dataset.idx, 10);
      if (payments[idx]) payments[idx].enabled = toggle.checked;
    });

    inputs.forEach(input => {
      const idx = parseInt(input.dataset.idx, 10);
      if (payments[idx]) payments[idx].address = input.value.trim();
    });

    if (!(await saveStoredPayments(payments))) return;
    renderOwnerStats();
    showToast('Payment gateway routing saved successfully!', '💳');
  }

  // 4. Security & Reset
  async function handleOwnerChangePassword(e) {
    e.preventDefault();
    const curr = document.getElementById('currOwnerPwd').value.trim();
    const newPwd = document.getElementById('newOwnerPwd').value.trim();
    const confirmPwd = document.getElementById('confirmOwnerPwd').value.trim();
    const feedback = ownerElements.changePwdFeedback;

    if (curr !== ownerPassword) {
      feedback.className = 'owner-alert error';
      feedback.textContent = 'Current master password does not match.';
      feedback.style.display = 'block';
      return;
    }

    if (newPwd.length < 6) {
      feedback.className = 'owner-alert error';
      feedback.textContent = 'New password must be at least 6 characters long.';
      feedback.style.display = 'block';
      return;
    }

    if (newPwd !== confirmPwd) {
      feedback.className = 'owner-alert error';
      feedback.textContent = 'New passwords do not match.';
      feedback.style.display = 'block';
      return;
    }

    try {
      const data = await ownerApi('changePassword', { newPassword: newPwd });
      ownerPassword = newPwd;
      applyOwnerPayload(data);
      ownerElements.changePwdForm.reset();
      feedback.className = 'owner-alert success';
      feedback.textContent = 'Master password updated successfully!';
      feedback.style.display = 'block';
      showToast('Master password updated!', '🔒');
    } catch (error) {
      feedback.className = 'owner-alert error';
      feedback.textContent = error.message || 'Could not update the master password.';
      feedback.style.display = 'block';
    }
  }

  async function handleOwnerResetStore() {
    if (confirm('CRITICAL ACTION: Reset store catalog to factory defaults? All custom products and keys will be re-initialized.')) {
      state.products = JSON.parse(JSON.stringify(DEFAULT_CATALOG));
      sharedState.products = clone(state.products);
      sharedState.keys = buildDefaultKeys(state.products);
      sharedState.payments = clone(DEFAULT_PAYMENT_METHODS);

      if (!(await persistSharedState())) return;

      renderCategoryFilters();
      renderFeatured();
      renderCatalog();
      renderOwnerDashboard();
      showToast('Store reset to verified defaults.', '🔄');
    }
  }

})();
