const state = {
  token: localStorage.getItem("cartly-token"),
  user: null,
  products: [],
  cart: JSON.parse(localStorage.getItem("cartly-cart") || "[]"),
  orders: [],
  search: "",
  category: "All"
};

const productGrid = document.querySelector("#productGrid");
const categoryFilter = document.querySelector("#categoryFilter");
const searchInput = document.querySelector("#searchInput");
const cartItems = document.querySelector("#cartItems");
const checkoutMessage = document.querySelector("#checkoutMessage");
const ordersList = document.querySelector("#ordersList");
const loginDialog = document.querySelector("#loginDialog");
const loginForm = document.querySelector("#loginForm");
const productForm = document.querySelector("#productForm");
const productMessage = document.querySelector("#productMessage");

function fillLogin(role) {
  const credentials =
    role === "admin"
      ? { email: "admin@store.com", password: "admin123" }
      : { email: "user@store.com", password: "user123" };
  loginForm.email.value = credentials.email;
  loginForm.password.value = credentials.password;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}

function money(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function showMessage(element, text, type = "error") {
  element.textContent = text;
  element.className = `message ${type}`;
  if (text) setTimeout(() => (element.textContent = ""), 3200);
}

function saveCart() {
  localStorage.setItem("cartly-cart", JSON.stringify(state.cart));
}

async function loadProducts() {
  const params = new URLSearchParams({ search: state.search, category: state.category });
  state.products = await api(`/api/products?${params}`);
  renderCategories();
  renderProducts();
  renderStats();
}

function renderCategories() {
  const categories = ["All", ...new Set(state.products.map((product) => product.category))];
  categoryFilter.innerHTML = categories
    .map((category) => `<option ${category === state.category ? "selected" : ""}>${category}</option>`)
    .join("");
}

function renderStats() {
  const stock = state.products.reduce((sum, product) => sum + Number(product.stock), 0);
  const categories = new Set(state.products.map((product) => product.category)).size;
  const stats = [
    ["Products", state.products.length],
    ["Categories", categories],
    ["Stock Units", stock],
    ["Cart Items", state.cart.reduce((sum, item) => sum + item.quantity, 0)]
  ];
  document.querySelector("#statsGrid").innerHTML = stats
    .map(([label, value]) => `<article><span>${label}</span><strong>${value}</strong></article>`)
    .join("");
}

function renderProducts() {
  if (!state.products.length) {
    productGrid.innerHTML = `<div class="empty">No products found.</div>`;
    return;
  }

  productGrid.innerHTML = state.products
    .map(
      (product) => `
      <article class="product-card">
        <img src="${product.image}" alt="${escapeHtml(product.name)}">
        <div class="product-body">
          <div class="product-top">
            <span>${escapeHtml(product.category)}</span>
            <strong>${money(product.price)}</strong>
          </div>
          <h3>${escapeHtml(product.name)}</h3>
          <p>${escapeHtml(product.description)}</p>
          <div class="product-footer">
            <small>${product.stock} in stock</small>
            <button type="button" onclick="addToCart('${product.id}')">Add to Cart</button>
          </div>
          ${
            state.user?.role === "admin"
              ? `<div class="admin-actions">
                  <button type="button" onclick="editProduct('${product.id}')">Edit</button>
                  <button type="button" onclick="deleteProduct('${product.id}')">Delete</button>
                </div>`
              : ""
          }
        </div>
      </article>
    `
    )
    .join("");
}

function renderCart() {
  const totalItems = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  const total = state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  document.querySelector("#cartCount").textContent = `${totalItems} items`;
  document.querySelector("#cartTotal").textContent = money(total);

  if (!state.cart.length) {
    cartItems.innerHTML = `<div class="empty">Your cart is empty.</div>`;
  } else {
    cartItems.innerHTML = state.cart
      .map(
        (item) => `
        <div class="cart-item">
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <span>${money(item.price)} × ${item.quantity}</span>
          </div>
          <div class="quantity-controls">
            <button type="button" onclick="changeQty('${item.productId}', -1)">−</button>
            <button type="button" onclick="changeQty('${item.productId}', 1)">+</button>
          </div>
        </div>
      `
      )
      .join("");
  }
  saveCart();
  renderStats();
}

window.addToCart = function addToCart(productId) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return;
  const existing = state.cart.find((item) => item.productId === productId);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({
      productId,
      name: product.name,
      price: product.price,
      quantity: 1
    });
  }
  renderCart();
};

window.changeQty = function changeQty(productId, delta) {
  const item = state.cart.find((entry) => entry.productId === productId);
  if (!item) return;
  item.quantity += delta;
  state.cart = state.cart.filter((entry) => entry.quantity > 0);
  renderCart();
};

async function checkout(event) {
  event.preventDefault();
  if (!state.user) {
    fillLogin("customer");
    loginDialog.showModal();
    return;
  }
  if (!state.cart.length) {
    showMessage(checkoutMessage, "Add products before checkout.");
    return;
  }

  const formData = new FormData(event.target);
  try {
    await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        address: formData.get("address"),
        items: state.cart
      })
    });
    state.cart = [];
    event.target.reset();
    renderCart();
    await loadOrders();
    showMessage(checkoutMessage, "Order placed successfully.", "success");
  } catch (error) {
    showMessage(checkoutMessage, error.message);
  }
}

async function login(event) {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(loginForm));
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem("cartly-token", state.token);
    loginDialog.close();
    updateAccount();
    await Promise.all([loadProducts(), loadOrders()]);
  } catch (error) {
    showMessage(document.querySelector("#loginMessage"), error.message);
  }
}

function updateAccount() {
  document.querySelector("#accountLabel").textContent = state.user
    ? `${state.user.name} (${state.user.role})`
    : "Guest";
  document.querySelector("#loginOpenButton").classList.toggle("hidden", Boolean(state.user));
  document.querySelector("#logoutButton").classList.toggle("hidden", !state.user);
  document.querySelector("#adminNav").classList.toggle("hidden", state.user?.role !== "admin");
  document.querySelector("#adminPanel").classList.toggle("hidden", state.user?.role !== "admin");
}

async function loadOrders() {
  if (!state.user) {
    ordersList.innerHTML = `<div class="empty">Login to view order tracking.</div>`;
    return;
  }
  state.orders = await api("/api/orders");
  if (!state.orders.length) {
    ordersList.innerHTML = `<div class="empty">No orders yet.</div>`;
    return;
  }

  ordersList.innerHTML = state.orders
    .map(
      (order) => `
      <article class="order-card">
        <div>
          <h3>Order ${order.id.slice(-6)}</h3>
          <p>${order.items.map((item) => `${item.name} × ${item.quantity}`).join(", ")}</p>
        </div>
        <strong>${money(order.total)}</strong>
        ${
          state.user.role === "admin"
            ? `<select onchange="updateOrderStatus('${order.id}', this.value)">
                ${["Placed", "Packed", "Shipped", "Delivered"]
                  .map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`)
                  .join("")}
              </select>`
            : `<span class="status">${order.status}</span>`
        }
      </article>
    `
    )
    .join("");
}

window.updateOrderStatus = async function updateOrderStatus(orderId, status) {
  await api(`/api/orders/${orderId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
  await loadOrders();
};

async function saveProduct(event) {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(productForm));
  payload.price = Number(payload.price);
  payload.stock = Number(payload.stock);
  payload.featured = productForm.featured.checked;
  const isEditing = Boolean(payload.id);
  const url = isEditing ? `/api/products/${payload.id}` : "/api/products";
  const method = isEditing ? "PUT" : "POST";
  delete payload.id;

  try {
    await api(url, { method, body: JSON.stringify(payload) });
    resetProductForm();
    await loadProducts();
    showMessage(productMessage, "Product saved successfully.", "success");
  } catch (error) {
    showMessage(productMessage, error.message);
  }
}

window.editProduct = function editProduct(productId) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return;
  productForm.id.value = product.id;
  productForm.name.value = product.name;
  productForm.category.value = product.category;
  productForm.price.value = product.price;
  productForm.stock.value = product.stock;
  productForm.image.value = product.image;
  productForm.description.value = product.description;
  productForm.featured.checked = product.featured;
  document.querySelector("#saveProductButton").textContent = "Update Product";
  document.querySelector("#cancelProductButton").classList.remove("hidden");
  document.querySelector("#adminPanel").scrollIntoView({ behavior: "smooth" });
};

window.deleteProduct = async function deleteProduct(productId) {
  if (!confirm("Delete this product?")) return;
  await api(`/api/products/${productId}`, { method: "DELETE" });
  await loadProducts();
};

function resetProductForm() {
  productForm.reset();
  productForm.id.value = "";
  document.querySelector("#saveProductButton").textContent = "Save Product";
  document.querySelector("#cancelProductButton").classList.add("hidden");
}

function logout() {
  state.token = null;
  state.user = null;
  localStorage.removeItem("cartly-token");
  updateAccount();
  loadOrders();
  renderProducts();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

document.querySelector("#loginOpenButton").addEventListener("click", () => {
  fillLogin("customer");
  loginDialog.showModal();
});
document.querySelector("#quickCustomerButton").addEventListener("click", () => {
  fillLogin("customer");
  loginDialog.showModal();
});
document.querySelector("#quickAdminButton").addEventListener("click", () => {
  fillLogin("admin");
  loginDialog.showModal();
});
document.querySelector("#customerDemoButton").addEventListener("click", () => fillLogin("customer"));
document.querySelector("#adminDemoButton").addEventListener("click", () => fillLogin("admin"));
document.querySelector("#loginCloseButton").addEventListener("click", () => loginDialog.close());
document.querySelector("#logoutButton").addEventListener("click", logout);
document.querySelector("#checkoutForm").addEventListener("submit", checkout);
document.querySelector("#refreshOrdersButton").addEventListener("click", loadOrders);
loginForm.addEventListener("submit", login);
productForm.addEventListener("submit", saveProduct);
document.querySelector("#cancelProductButton").addEventListener("click", resetProductForm);
searchInput.addEventListener("input", async (event) => {
  state.search = event.target.value;
  await loadProducts();
});
categoryFilter.addEventListener("change", async (event) => {
  state.category = event.target.value;
  await loadProducts();
});

(async function init() {
  if (state.token) {
    try {
      const data = await api("/api/auth/me");
      state.user = data.user;
    } catch (error) {
      localStorage.removeItem("cartly-token");
      state.token = null;
    }
  }
  updateAccount();
  await loadProducts();
  await loadOrders();
  renderCart();
})();
