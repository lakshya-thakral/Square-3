// ChitCanteen - Core Logic (SPA Engine with Firebase & Local Storage Mock Fallback)

// --- FIREBASE CONFIGURATION ---
// Replace these with your actual Firebase project settings
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

let db = null;
let auth = null;
let isMockMode = true;

// App State
let currentUser = null;
let cart = [];
let products = [];
let activeOrder = null;
let activeOrderListener = null;

// DOM Elements
const views = {
  loading: document.getElementById('loading-screen'),
  auth: document.getElementById('auth-view'),
  student: document.getElementById('student-view'),
  cartSidebar: document.getElementById('cart-sidebar'),
  tracking: document.getElementById('tracking-view'),
  admin: document.getElementById('admin-view'),
  productModal: document.getElementById('product-modal')
};

// Initial setup on window load
window.addEventListener('DOMContentLoaded', async () => {
  await initFirebase();
  setupEventListeners();
  loadInitialData();
  checkAuthSession();
});

// Initialize Firebase with Mock Fallback
async function initFirebase() {
  const isDefaultConfig = firebaseConfig.apiKey.includes("YOUR_");
  
  if (isDefaultConfig) {
    console.warn("ChitCanteen: Firebase credentials are placeholder values. Operating in LocalStorage MOCK MODE.");
    isMockMode = true;
    views.loading.style.opacity = '0';
    setTimeout(() => views.loading.style.display = 'none', 500);
    return;
  }

  try {
    // Wait for SDK scripts to load
    let checks = 0;
    while (!window.firebase && checks < 20) {
      await new Promise(r => setTimeout(r, 100));
      checks++;
    }

    if (window.firebase) {
      firebase.initializeApp(firebaseConfig);
      db = firebase.firestore();
      auth = firebase.auth();
      isMockMode = false;
      console.log("ChitCanteen: Firebase successfully initialized.");
    } else {
      throw new Error("Firebase SDKs failed to load.");
    }
  } catch (error) {
    console.error("Firebase init failed, switching to Mock Mode:", error);
    isMockMode = true;
  } finally {
    views.loading.style.opacity = '0';
    setTimeout(() => views.loading.style.display = 'none', 500);
  }
}

// Setup Event Handlers
function setupEventListeners() {
  // Navigation / Routing
  document.getElementById('logout-btn').addEventListener('click', logout);
  document.getElementById('admin-logout-btn').addEventListener('click', logout);
  
  document.getElementById('admin-toggle-btn').addEventListener('click', () => switchView('admin'));
  document.getElementById('student-toggle-btn').addEventListener('click', () => switchView('student'));

  // Auth Submit
  document.getElementById('auth-form').addEventListener('submit', handleAuthSubmit);

  // Category Tabs
  document.querySelectorAll('.category-tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.category-tab').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');
      renderProducts(e.target.getAttribute('data-category'));
    });
  });

  // Admin Tab Toggles
  document.querySelectorAll('.admin-tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');
      
      document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
      document.getElementById(e.target.getAttribute('data-target')).classList.add('active');
    });
  });

  // Cart Handlers
  document.getElementById('cart-toggle-btn').addEventListener('click', toggleCartSidebar);
  document.getElementById('cart-close-btn').addEventListener('click', toggleCartSidebar);
  document.getElementById('place-order-btn').addEventListener('click', placeOrder);

  // Tracking Handlers
  document.getElementById('track-order-fab').addEventListener('click', () => switchView('tracking'));
  document.getElementById('back-to-menu-btn').addEventListener('click', () => switchView('student'));

  // Admin Product Modal Handlers
  document.getElementById('open-add-product-btn').addEventListener('click', () => openProductModal());
  document.getElementById('close-modal-btn').addEventListener('click', closeProductModal);
  document.getElementById('product-form').addEventListener('submit', handleProductSubmit);
}

// --- SESSION MANAGEMENT ---
function checkAuthSession() {
  const cachedUser = localStorage.getItem('cc_user');
  if (cachedUser) {
    currentUser = JSON.parse(cachedUser);
    document.getElementById('user-display').innerText = currentUser.name;
    document.getElementById('admin-toggle-btn').style.display = currentUser.role === 'admin' ? 'inline-flex' : 'none';
    
    if (currentUser.role === 'admin') {
      switchView('admin');
    } else {
      switchView('student');
      checkActiveOrders();
    }
  } else {
    switchView('auth');
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('auth-name').value.trim();
  const email = document.getElementById('auth-email').value.trim();
  const roll = document.getElementById('auth-roll').value.trim();

  // Determine role. If email matches config or contains 'admin', make admin
  const role = (email.toLowerCase().startsWith('admin@') || email.toLowerCase() === 'admin@chitcanteen.com') ? 'admin' : 'student';

  const userData = {
    userId: isMockMode ? 'mock_' + Date.now() : '',
    name: name,
    email: email,
    rollNumber: roll,
    role: role
  };

  showLoader(true);

  if (isMockMode) {
    // In mock mode, save directly to local storage
    localStorage.setItem('cc_user', JSON.stringify(userData));
    currentUser = userData;
    loginSuccess();
  } else {
    // Firebase Auth integration
    // We use the Roll Number as the default password for simplicity
    try {
      let userCredential;
      try {
        userCredential = await auth.signInWithEmailAndPassword(email, roll);
      } catch (authError) {
        if (authError.code === 'auth/user-not-found') {
          // Sign Up
          userCredential = await auth.createUserWithEmailAndPassword(email, roll);
        } else {
          throw authError;
        }
      }
      
      userData.userId = userCredential.user.uid;
      // Save user profiles in Firestore
      await db.collection('users').doc(userData.userId).set(userData);
      
      localStorage.setItem('cc_user', JSON.stringify(userData));
      currentUser = userData;
      loginSuccess();
    } catch (err) {
      alert("Authentication Error: " + err.message);
    } finally {
      showLoader(false);
    }
  }
}

function loginSuccess() {
  showLoader(false);
  document.getElementById('user-display').innerText = currentUser.name;
  document.getElementById('admin-toggle-btn').style.display = currentUser.role === 'admin' ? 'inline-flex' : 'none';
  
  if (currentUser.role === 'admin') {
    switchView('admin');
  } else {
    switchView('student');
    checkActiveOrders();
  }
}

function logout() {
  localStorage.removeItem('cc_user');
  currentUser = null;
  cart = [];
  activeOrder = null;
  updateCartUI();
  if (activeOrderListener) activeOrderListener();
  
  if (!isMockMode) {
    auth.signOut();
  }
  
  switchView('auth');
}

// --- DATA ACCESS & MOCK SEEDS ---
function loadInitialData() {
  if (isMockMode) {
    // Seed products mock database if empty
    let localProducts = localStorage.getItem('cc_products');
    if (!localProducts) {
      const defaultProducts = [
        { productId: 'p1', name: 'Maggi', price: 50, imageUrl: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=400', category: 'Snacks', available: true },
        { productId: 'p2', name: 'Cold Coffee', price: 60, imageUrl: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=400', category: 'Beverages', available: true },
        { productId: 'p3', name: 'Grilled Sandwich', price: 80, imageUrl: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=400', category: 'Snacks', available: true },
        { productId: 'p4', name: 'Veg Burger', price: 70, imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400', category: 'Meals', available: false }
      ];
      localStorage.setItem('cc_products', JSON.stringify(defaultProducts));
      products = defaultProducts;
    } else {
      products = JSON.parse(localProducts);
    }
    renderProducts('All');
    renderAdminProducts();
    renderAdminOrders();
  } else {
    // Fetch live data from Firestore
    db.collection('products').onSnapshot(snapshot => {
      products = snapshot.docs.map(doc => ({ productId: doc.id, ...doc.data() }));
      renderProducts('All');
      renderAdminProducts();
    });

    db.collection('orders').onSnapshot(() => {
      renderAdminOrders();
    });
  }
}

// --- PRODUCT GRID UI ---
function renderProducts(category) {
  const container = document.getElementById('products-grid');
  container.innerHTML = '';

  const filtered = category === 'All' ? products : products.filter(p => p.category === category);

  if (filtered.length === 0) {
    container.innerHTML = '<p class="text-secondary" style="grid-column: 1/-1; text-align: center;">No food items available.</p>';
    return;
  }

  filtered.forEach(p => {
    const card = document.createElement('div');
    card.className = 'product-card';
    
    let imgHTML = p.imageUrl ? `<img src="${p.imageUrl}" alt="${p.name}">` : `<div class="card-img-placeholder"><i class="fa-solid fa-burger"></i></div>`;
    let overlayHTML = !p.available ? `<div class="unavailable-overlay">Sold Out</div>` : '';
    
    card.innerHTML = `
      <div class="card-img-wrapper">
        ${imgHTML}
        ${overlayHTML}
      </div>
      <div class="card-content">
        <h4 class="card-title">${p.name}</h4>
        <span class="card-category">${p.category}</span>
        <div class="card-footer">
          <span class="card-price">₹${p.price}</span>
          <button class="add-to-cart-btn" onclick="addToCart('${p.productId}')" ${!p.available ? 'disabled' : ''}>
            <i class="fa-solid fa-plus"></i>
          </button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

// --- CART STATE ENGINE ---
window.addToCart = function(productId) {
  const product = products.find(p => p.productId === productId);
  if (!product || !product.available) return;

  const existing = cart.find(item => item.product.productId === productId);
  if (existing) {
    existing.quantity++;
  } else {
    cart.push({ product, quantity: 1 });
  }
  updateCartUI();
  
  // Visual Micro-animation on badge
  const badge = document.getElementById('cart-badge');
  badge.classList.add('scale-up');
  setTimeout(() => badge.classList.remove('scale-up'), 200);
};

function updateCartUI() {
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  document.getElementById('cart-badge').innerText = count;

  const container = document.getElementById('cart-items-container');
  container.innerHTML = '';

  if (cart.length === 0) {
    container.innerHTML = '<p class="text-secondary" style="text-align: center; margin-top: 40px;">Your cart is empty.</p>';
    document.getElementById('cart-subtotal').innerText = '₹0';
    return;
  }

  let subtotal = 0;
  cart.forEach(item => {
    subtotal += item.product.price * item.quantity;
    const itemEl = document.createElement('div');
    itemEl.className = 'cart-item';
    itemEl.innerHTML = `
      <div class="cart-item-info">
        <h4>${item.product.name}</h4>
        <span>₹${item.product.price} × ${item.quantity}</span>
      </div>
      <div class="cart-item-controls">
        <button onclick="changeQty('${item.product.productId}', -1)"><i class="fa-solid fa-minus"></i></button>
        <button onclick="changeQty('${item.product.productId}', 1)"><i class="fa-solid fa-plus"></i></button>
      </div>
    `;
    container.appendChild(itemEl);
  });

  document.getElementById('cart-subtotal').innerText = `₹${subtotal}`;
}

window.changeQty = function(productId, delta) {
  const item = cart.find(item => item.product.productId === productId);
  if (!item) return;

  item.quantity += delta;
  if (item.quantity <= 0) {
    cart = cart.filter(item => item.product.productId !== productId);
  }
  updateCartUI();
};

function toggleCartSidebar() {
  views.cartSidebar.classList.toggle('open');
}

// --- ORDER PLACEMENT & REALTIME TRACKING ---
async function placeOrder() {
  if (cart.length === 0) return;
  if (!currentUser) return alert("Please log in to place an order.");

  const totalAmount = cart.reduce((total, item) => total + (item.product.price * item.quantity), 0);
  const token = Math.floor(100 + Math.random() * 900); // 3 digit token
  
  const newOrder = {
    orderId: 'ord_' + Date.now(),
    userId: currentUser.userId,
    userName: currentUser.name,
    rollNumber: currentUser.rollNumber,
    items: cart.map(item => ({
      name: item.product.name,
      price: item.product.price,
      quantity: item.quantity
    })),
    totalAmount: totalAmount,
    token: token,
    status: 'Pending',
    createdAt: new Date().toISOString()
  };

  showLoader(true);

  if (isMockMode) {
    let mockOrders = JSON.parse(localStorage.getItem('cc_orders') || '[]');
    mockOrders.push(newOrder);
    localStorage.setItem('cc_orders', JSON.stringify(mockOrders));
    
    // Set active order session
    localStorage.setItem('cc_active_order_id', newOrder.orderId);
    activeOrder = newOrder;
    
    showLoader(false);
    cart = [];
    updateCartUI();
    toggleCartSidebar();
    startTracking(newOrder.orderId);
  } else {
    try {
      await db.collection('orders').doc(newOrder.orderId).set(newOrder);
      localStorage.setItem('cc_active_order_id', newOrder.orderId);
      activeOrder = newOrder;
      
      cart = [];
      updateCartUI();
      toggleCartSidebar();
      startTracking(newOrder.orderId);
    } catch (err) {
      alert("Error placing order: " + err.message);
    } finally {
      showLoader(false);
    }
  }
}

function checkActiveOrders() {
  const activeId = localStorage.getItem('cc_active_order_id');
  if (activeId) {
    startTracking(activeId);
  }
}

function startTracking(orderId) {
  document.getElementById('track-order-fab').style.display = 'flex';
  switchView('tracking');

  if (isMockMode) {
    // Simulating updates for local storage mock
    const updateMockStatus = () => {
      let orders = JSON.parse(localStorage.getItem('cc_orders') || '[]');
      const ord = orders.find(o => o.orderId === orderId);
      if (ord) {
        updateTrackingUI(ord);
        
        // Auto-simulation for demonstration in mock mode:
        // Transition status every 15 seconds
        if (ord.status === 'Pending') {
          setTimeout(() => setMockOrderStatus(orderId, 'Preparing'), 8000);
        } else if (ord.status === 'Preparing') {
          setTimeout(() => setMockOrderStatus(orderId, 'Ready'), 8000);
        }
      }
    };
    updateMockStatus();
    // Poll updates in mock mode
    const pollId = setInterval(() => {
      if (views.tracking.classList.contains('active')) {
        updateMockStatus();
      } else {
        clearInterval(pollId);
      }
    }, 2000);
  } else {
    // Realtime Firestore Listener
    if (activeOrderListener) activeOrderListener();
    activeOrderListener = db.collection('orders').doc(orderId).onSnapshot(doc => {
      if (doc.exists) {
        const orderData = doc.data();
        updateTrackingUI(orderData);
        if (orderData.status === 'Delivered') {
          localStorage.removeItem('cc_active_order_id');
          document.getElementById('track-order-fab').style.display = 'none';
        }
      }
    });
  }
}

function setMockOrderStatus(orderId, status) {
  let orders = JSON.parse(localStorage.getItem('cc_orders') || '[]');
  const idx = orders.findIndex(o => o.orderId === orderId);
  if (idx !== -1) {
    orders[idx].status = status;
    localStorage.setItem('cc_orders', JSON.stringify(orders));
    if (status === 'Delivered') {
      localStorage.removeItem('cc_active_order_id');
      document.getElementById('track-order-fab').style.display = 'none';
    }
  }
}

function updateTrackingUI(order) {
  document.getElementById('tracking-token').innerText = order.token;
  document.getElementById('tracking-order-id').innerText = order.orderId;
  document.getElementById('tracking-items-count').innerText = order.items.reduce((acc, i) => acc + i.quantity, 0);
  document.getElementById('tracking-total-amount').innerText = `₹${order.totalAmount}`;

  // Reset Stepper
  const steps = ['Pending', 'Preparing', 'Ready', 'Delivered'];
  steps.forEach(step => {
    const el = document.getElementById(`step-${step}`);
    el.classList.remove('active', 'completed');
  });

  const currentIdx = steps.indexOf(order.status);
  steps.forEach((step, idx) => {
    const el = document.getElementById(`step-${step}`);
    if (idx === currentIdx) {
      el.classList.add('active');
    } else if (idx < currentIdx) {
      el.classList.add('completed');
    }
  });
}

// --- ADMIN CONTROL PANEL ---

// 1. Menu Management
function renderAdminProducts() {
  const container = document.getElementById('admin-products-list');
  container.innerHTML = '';

  products.forEach(p => {
    const card = document.createElement('div');
    card.className = 'product-card';
    let imgHTML = p.imageUrl ? `<img src="${p.imageUrl}" alt="${p.name}">` : `<div class="card-img-placeholder"><i class="fa-solid fa-burger"></i></div>`;
    
    card.innerHTML = `
      <div class="card-img-wrapper">
        ${imgHTML}
      </div>
      <div class="card-content">
        <h4 class="card-title">${p.name}</h4>
        <span class="card-category">${p.category} - ₹${p.price}</span>
        <div style="margin-top: 10px; display: flex; gap: 8px;">
          <button class="btn btn-secondary" style="flex:1; padding: 6px; font-size:12px;" onclick="toggleProductAvailability('${p.productId}')">
            ${p.available ? 'Set Sold Out' : 'Set Available'}
          </button>
          <button class="btn btn-danger" style="padding: 6px 10px;" onclick="deleteProduct('${p.productId}')">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

window.toggleProductAvailability = async function(productId) {
  const product = products.find(p => p.productId === productId);
  if (!product) return;

  const newAvailable = !product.available;

  if (isMockMode) {
    product.available = newAvailable;
    localStorage.setItem('cc_products', JSON.stringify(products));
    renderProducts('All');
    renderAdminProducts();
  } else {
    await db.collection('products').doc(productId).update({ available: newAvailable });
  }
};

window.deleteProduct = async function(productId) {
  if (!confirm("Are you sure you want to delete this product?")) return;

  if (isMockMode) {
    products = products.filter(p => p.productId !== productId);
    localStorage.setItem('cc_products', JSON.stringify(products));
    renderProducts('All');
    renderAdminProducts();
  } else {
    await db.collection('products').doc(productId).delete();
  }
};

function openProductModal() {
  views.productModal.classList.add('open');
}

function closeProductModal() {
  views.productModal.classList.remove('open');
  document.getElementById('product-form').reset();
}

async function handleProductSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('product-name').value.trim();
  const price = parseFloat(document.getElementById('product-price').value);
  const category = document.getElementById('product-category').value;
  const image = document.getElementById('product-image').value.trim();
  const available = document.getElementById('product-available').checked;

  const newProduct = {
    productId: 'prod_' + Date.now(),
    name: name,
    price: price,
    category: category,
    imageUrl: image || '',
    available: available
  };

  showLoader(true);

  if (isMockMode) {
    products.push(newProduct);
    localStorage.setItem('cc_products', JSON.stringify(products));
    renderProducts('All');
    renderAdminProducts();
    showLoader(false);
    closeProductModal();
  } else {
    try {
      await db.collection('products').doc(newProduct.productId).set(newProduct);
      closeProductModal();
    } catch (err) {
      alert("Error adding product: " + err.message);
    } finally {
      showLoader(false);
    }
  }
}

// 2. Order Management
async function renderAdminOrders() {
  const container = document.getElementById('admin-orders-list');
  container.innerHTML = '';

  let orders = [];
  if (isMockMode) {
    orders = JSON.parse(localStorage.getItem('cc_orders') || '[]');
  } else {
    const snap = await db.collection('orders').orderBy('createdAt', 'desc').get();
    orders = snap.docs.map(doc => doc.data());
  }

  // Sort orders: show newer first
  orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (orders.length === 0) {
    container.innerHTML = '<p class="text-secondary" style="text-align: center;">No active orders.</p>';
    return;
  }

  orders.forEach(o => {
    const card = document.createElement('div');
    card.className = 'order-card-admin';
    
    const itemsList = o.items.map(item => `${item.name} x${item.quantity}`).join(', ');

    card.innerHTML = `
      <div class="order-card-header">
        <span class="admin-order-id">Token: <strong>#${o.token}</strong></span>
        <span class="admin-order-status-badge status-${o.status}">${o.status}</span>
      </div>
      <div class="order-card-items">
        <p><strong>Customer:</strong> ${o.userName} (${o.rollNumber})</p>
        <p><strong>Items:</strong> ${itemsList}</p>
        <p><strong>Total:</strong> ₹${o.totalAmount}</p>
      </div>
      <div class="order-card-actions">
        <select onchange="updateOrderStatus('${o.orderId}', this.value)">
          <option value="Pending" ${o.status === 'Pending' ? 'selected' : ''}>Pending</option>
          <option value="Preparing" ${o.status === 'Preparing' ? 'selected' : ''}>Preparing</option>
          <option value="Ready" ${o.status === 'Ready' ? 'selected' : ''}>Ready</option>
          <option value="Delivered" ${o.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
        </select>
      </div>
    `;
    container.appendChild(card);
  });
}

window.updateOrderStatus = async function(orderId, newStatus) {
  if (isMockMode) {
    let mockOrders = JSON.parse(localStorage.getItem('cc_orders') || '[]');
    const idx = mockOrders.findIndex(o => o.orderId === orderId);
    if (idx !== -1) {
      mockOrders[idx].status = newStatus;
      localStorage.setItem('cc_orders', JSON.stringify(mockOrders));
      renderAdminOrders();
      // If it's the student's active order, trigger a UI update on tracking
      const activeId = localStorage.getItem('cc_active_order_id');
      if (activeId === orderId) {
        if (newStatus === 'Delivered') {
          localStorage.removeItem('cc_active_order_id');
          document.getElementById('track-order-fab').style.display = 'none';
        }
      }
    }
  } else {
    await db.collection('orders').doc(orderId).update({ status: newStatus });
    renderAdminOrders();
  }
};

// --- NAVIGATION & ROUTER CORE ---
function switchView(targetViewId) {
  // Hide all views
  Object.values(views).forEach(view => {
    if (view && view.classList.contains('view')) {
      view.classList.remove('active');
    }
  });

  // Show target
  const target = views[targetViewId];
  if (target) {
    target.classList.add('active');
  }

  // View Specific Triggers
  if (targetViewId === 'student') {
    renderProducts('All');
    checkActiveOrders();
  } else if (targetViewId === 'admin') {
    renderAdminProducts();
    renderAdminOrders();
  }
}

// Global UI Loaders
function showLoader(show) {
  views.loading.style.display = show ? 'flex' : 'none';
  views.loading.style.opacity = show ? '1' : '0';
}
