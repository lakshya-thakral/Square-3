// ChitCanteen - Admin Panel Dashboard Logic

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
let products = [];

// DOM Elements
const views = {
  loading: document.getElementById('loading-screen'),
  auth: document.getElementById('auth-view'),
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
    console.warn("ChitCanteen Admin: Firebase credentials are placeholder values. Operating in LocalStorage MOCK MODE.");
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
      console.log("ChitCanteen Admin: Firebase successfully initialized.");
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
  document.getElementById('admin-logout-btn').addEventListener('click', logout);
  document.getElementById('admin-auth-form').addEventListener('submit', handleAdminAuthSubmit);

  // Admin Tab Toggles
  document.querySelectorAll('.admin-tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');
      
      document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
      document.getElementById(e.target.getAttribute('data-target')).classList.add('active');
    });
  });

  // Admin Product Modal Handlers
  document.getElementById('open-add-product-btn').addEventListener('click', () => openProductModal());
  document.getElementById('close-modal-btn').addEventListener('click', closeProductModal);
  document.getElementById('product-form').addEventListener('submit', handleProductSubmit);
}

// --- SESSION MANAGEMENT & REDIRECTS ---
function checkAuthSession() {
  const cachedUser = localStorage.getItem('cc_user');
  if (cachedUser) {
    currentUser = JSON.parse(cachedUser);
    
    // Redirect non-admins to customer portal
    if (currentUser.role !== 'admin') {
      window.location.replace('index.html');
      return;
    }

    switchView('admin');
  } else {
    switchView('auth');
  }
}

async function handleAdminAuthSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('admin-email').value.trim();
  const password = document.getElementById('admin-password').value.trim();

  const isAdmin = email.toLowerCase().startsWith('admin@') || email.toLowerCase() === 'admin@chitcanteen.com';
  
  if (!isAdmin) {
    alert("Access Denied: Only admin credentials can access the Admin Portal.");
    return;
  }

  const userData = {
    userId: isMockMode ? 'mock_admin_' + Date.now() : '',
    name: 'Administrator',
    email: email,
    rollNumber: 'ADMIN',
    role: 'admin'
  };

  showLoader(true);

  if (isMockMode) {
    localStorage.setItem('cc_user', JSON.stringify(userData));
    currentUser = userData;
    loginSuccess();
  } else {
    try {
      let userCredential = await auth.signInWithEmailAndPassword(email, password);
      userData.userId = userCredential.user.uid;
      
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
  switchView('admin');
}

function logout() {
  localStorage.removeItem('cc_user');
  currentUser = null;
  if (!isMockMode) {
    auth.signOut();
  }
  switchView('auth');
}

// --- DATA INITIALIZATION ---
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
    renderAdminProducts();
    renderAdminOrders();
  } else {
    db.collection('products').onSnapshot(snapshot => {
      products = snapshot.docs.map(doc => ({ productId: doc.id, ...doc.data() }));
      renderAdminProducts();
    });

    db.collection('orders').onSnapshot(() => {
      renderAdminOrders();
    });
  }
}

// --- MENU MANAGEMENT ---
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

// --- ORDER MANAGEMENT ---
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
      
      const activeId = localStorage.getItem('cc_active_order_id');
      if (activeId === orderId) {
        if (newStatus === 'Delivered') {
          localStorage.removeItem('cc_active_order_id');
        }
      }
    }
  } else {
    await db.collection('orders').doc(orderId).update({ status: newStatus });
    renderAdminOrders();
  }
};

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

  if (targetViewId === 'admin') {
    renderAdminProducts();
    renderAdminOrders();
  }
}

function showLoader(show) {
  views.loading.style.display = show ? 'flex' : 'none';
  views.loading.style.opacity = show ? '1' : '0';
}
