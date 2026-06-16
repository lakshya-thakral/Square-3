// ChitCanteen - Customer Logic & Real-time Order Engine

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
  tracking: document.getElementById('tracking-view')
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
  document.getElementById('logout-btn').addEventListener('click', logout);
  document.getElementById('auth-form').addEventListener('submit', handleAuthSubmit);

  // Category Tabs
  document.querySelectorAll('.category-tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.category-tab').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');
      renderProducts(e.target.getAttribute('data-category'));
    });
  });

  // Cart Handlers
  document.getElementById('cart-toggle-btn').addEventListener('click', toggleCartSidebar);
  document.getElementById('cart-close-btn').addEventListener('click', toggleCartSidebar);
  document.getElementById('place-order-btn').addEventListener('click', placeOrder);

  // Tracking Handlers
  document.getElementById('track-order-fab').addEventListener('click', () => switchView('tracking'));
  document.getElementById('back-to-menu-btn').addEventListener('click', () => switchView('student'));
}

// --- SESSION MANAGEMENT & REDIRECTS ---
function checkAuthSession() {
  const cachedUser = localStorage.getItem('cc_user');
  if (cachedUser) {
    currentUser = JSON.parse(cachedUser);
    
    // Deny access if admin tries to access student portal
    if (currentUser.role === 'admin') {
      alert("Admin accounts cannot access the Customer Portal. Please use the Admin Portal.");
      logout();
      return;
    }

    document.getElementById('user-display').innerText = currentUser.name;
    switchView('student');
    checkActiveOrders();
  } else {
    switchView('auth');
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('auth-name').value.trim();
  const email = document.getElementById('auth-email').value.trim();
  const roll = document.getElementById('auth-roll').value.trim();

  // If credentials resemble admin, route them to admin page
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
    localStorage.setItem('cc_user', JSON.stringify(userData));
    currentUser = userData;
    loginSuccess();
  } else {
    try {
      let userCredential;
      try {
        userCredential = await auth.signInWithEmailAndPassword(email, roll);
      } catch (authError) {
        if (authError.code === 'auth/user-not-found') {
          userCredential = await auth.createUserWithEmailAndPassword(email, roll);
        } else {
          throw authError;
        }
      }
      
      userData.userId = userCredential.user.uid;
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
  
  if (currentUser.role === 'admin') {
    alert("Admin accounts cannot access the Customer Portal. Please use the Admin Portal.");
    logout();
  } else {
    document.getElementById('user-display').innerText = currentUser.name;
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

// --- DATA ACCESS & PRODUCTS ---
function loadInitialData() {
  if (isMockMode) {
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
  } else {
    db.collection('products').onSnapshot(snapshot => {
      products = snapshot.docs.map(doc => ({ productId: doc.id, ...doc.data() }));
      renderProducts('All');
    });
  }
}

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

// --- CART STATE ---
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

// --- ORDER PLACEMENT & TRACKING ---
async function placeOrder() {
  if (cart.length === 0) return;
  if (!currentUser) return alert("Please log in to place an order.");

  const totalAmount = cart.reduce((total, item) => total + (item.product.price * item.quantity), 0);
  const token = Math.floor(100 + Math.random() * 900);
  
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
    const updateMockStatus = () => {
      let orders = JSON.parse(localStorage.getItem('cc_orders') || '[]');
      const ord = orders.find(o => o.orderId === orderId);
      if (ord) {
        updateTrackingUI(ord);
        if (ord.status === 'Pending') {
          setTimeout(() => setMockOrderStatus(orderId, 'Preparing'), 8000);
        } else if (ord.status === 'Preparing') {
          setTimeout(() => setMockOrderStatus(orderId, 'Ready'), 8000);
        }
      }
    };
    updateMockStatus();
    const pollId = setInterval(() => {
      if (views.tracking.classList.contains('active')) {
        updateMockStatus();
      } else {
        clearInterval(pollId);
      }
    }, 2000);
  } else {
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

// --- ROUTER ENGINE ---
function switchView(targetViewId) {
  Object.values(views).forEach(view => {
    if (view && view.classList.contains('view')) {
      view.classList.remove('active');
    }
  });

  const target = views[targetViewId];
  if (target) {
    target.classList.add('active');
  }

  if (targetViewId === 'student') {
    renderProducts('All');
    checkActiveOrders();
  }
}

function showLoader(show) {
  views.loading.style.display = show ? 'flex' : 'none';
  views.loading.style.opacity = show ? '1' : '0';
}
