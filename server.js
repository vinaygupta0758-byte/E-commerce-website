const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ecommerce_store";

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

mongoose.set("bufferCommands", false);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["admin", "user"], default: "user" }
  },
  { timestamps: true }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0 },
    image: { type: String, required: true, trim: true },
    featured: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const orderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    items: [
      {
        productId: String,
        name: String,
        price: Number,
        quantity: Number
      }
    ],
    total: { type: Number, required: true },
    status: {
      type: String,
      enum: ["Placed", "Packed", "Shipped", "Delivered"],
      default: "Placed"
    }
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
const Product = mongoose.model("Product", productSchema);
const Order = mongoose.model("Order", orderSchema);

const sessions = new Map();

const starterUsers = [
  { name: "Store Admin", email: "admin@store.com", password: "admin123", role: "admin" },
  { name: "Demo User", email: "user@store.com", password: "user123", role: "user" }
];

const starterProducts = [
  {
    name: "Wireless Headphones",
    category: "Audio",
    description: "Comfortable Bluetooth headphones with long battery life and clear sound.",
    price: 2499,
    stock: 18,
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
    featured: true
  },
  {
    name: "Smart Watch",
    category: "Wearables",
    description: "Fitness tracking, notifications, and all-day health monitoring in one device.",
    price: 3999,
    stock: 12,
    image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
    featured: true
  },
  {
    name: "Desk Lamp",
    category: "Home",
    description: "Minimal LED desk lamp with three brightness levels for study and work.",
    price: 899,
    stock: 31,
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80",
    featured: false
  },
  {
    name: "Travel Backpack",
    category: "Bags",
    description: "Durable everyday backpack with laptop space and water-resistant fabric.",
    price: 1599,
    stock: 22,
    image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
    featured: false
  }
];

let memoryUsers = starterUsers.map((user, index) => ({
  ...user,
  _id: `demo_user_${index + 1}`
}));
let memoryProducts = starterProducts.map((product, index) => ({
  ...product,
  _id: `demo_product_${index + 1}`,
  createdAt: new Date().toISOString()
}));
let memoryOrders = [];

function dbReady() {
  return mongoose.connection.readyState === 1;
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function normalizeProduct(product) {
  const item = product.toObject ? product.toObject() : product;
  return { ...item, id: String(item._id) };
}

function normalizeOrder(order) {
  const item = order.toObject ? order.toObject() : order;
  return { ...item, id: String(item._id) };
}

async function currentUser(req) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  const userId = token ? sessions.get(token) : null;
  if (!userId) return null;

  if (dbReady()) {
    return User.findById(userId);
  }

  return memoryUsers.find((user) => String(user._id) === String(userId));
}

async function requireAuth(req, res, next) {
  const user = await currentUser(req);
  if (!user) {
    return res.status(401).json({ message: "Please login to continue." });
  }
  req.user = user;
  next();
}

async function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Admin access is required." });
  }
  next();
}

async function seedDatabase() {
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    await User.insertMany(starterUsers);
  }

  const productCount = await Product.countDocuments();
  if (productCount === 0) {
    await Product.insertMany(starterProducts);
  }
}

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    database: dbReady() ? "MongoDB connected" : "demo memory mode"
  });
});

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const user = dbReady()
    ? await User.findOne({ email, password })
    : memoryUsers.find((item) => item.email === email && item.password === password);

  if (!user) {
    return res.status(401).json({ message: "Invalid email or password." });
  }

  const token = crypto.randomUUID();
  sessions.set(token, String(user._id));
  res.json({ token, user: publicUser(user) });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.get("/api/products", async (req, res) => {
  const search = String(req.query.search || "").toLowerCase();
  const category = String(req.query.category || "All");
  const products = dbReady()
    ? await Product.find().sort({ featured: -1, createdAt: -1 })
    : memoryProducts;

  const filtered = products
    .map(normalizeProduct)
    .filter((product) => {
      const searchMatch =
        product.name.toLowerCase().includes(search) ||
        product.description.toLowerCase().includes(search);
      const categoryMatch = category === "All" || product.category === category;
      return searchMatch && categoryMatch;
    });

  res.json(filtered);
});

app.post("/api/products", requireAuth, requireAdmin, async (req, res) => {
  const product = {
    name: String(req.body.name || "").trim(),
    category: String(req.body.category || "").trim(),
    description: String(req.body.description || "").trim(),
    price: Number(req.body.price),
    stock: Number(req.body.stock),
    image: String(req.body.image || "").trim(),
    featured: Boolean(req.body.featured)
  };

  if (!product.name || !product.category || !product.description || !product.image) {
    return res.status(400).json({ message: "Please fill all product fields." });
  }

  if (dbReady()) {
    const created = await Product.create(product);
    return res.status(201).json(normalizeProduct(created));
  }

  const created = { ...product, _id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  memoryProducts.unshift(created);
  res.status(201).json(normalizeProduct(created));
});

app.put("/api/products/:id", requireAuth, requireAdmin, async (req, res) => {
  if (dbReady()) {
    const updated = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: "Product not found." });
    return res.json(normalizeProduct(updated));
  }

  const product = memoryProducts.find((item) => String(item._id) === req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found." });
  Object.assign(product, req.body);
  res.json(normalizeProduct(product));
});

app.delete("/api/products/:id", requireAuth, requireAdmin, async (req, res) => {
  if (dbReady()) {
    await Product.findByIdAndDelete(req.params.id);
  } else {
    memoryProducts = memoryProducts.filter((item) => String(item._id) !== req.params.id);
  }
  res.json({ message: "Product removed successfully." });
});

app.post("/api/orders", requireAuth, async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  const address = String(req.body.address || "").trim();

  if (!items.length || !address) {
    return res.status(400).json({ message: "Cart items and delivery address are required." });
  }

  const sourceProducts = dbReady()
    ? await Product.find({ _id: { $in: items.map((item) => item.productId) } })
    : memoryProducts.filter((product) =>
        items.some((item) => String(item.productId) === String(product._id))
      );

  const orderItems = items.map((item) => {
    const product = sourceProducts.find(
      (source) => String(source._id) === String(item.productId)
    );
    return {
      productId: String(item.productId),
      name: product?.name || item.name,
      price: Number(product?.price || item.price),
      quantity: Number(item.quantity || 1)
    };
  });

  const total = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const order = {
    userId: req.user._id,
    customerName: req.user.name,
    customerEmail: req.user.email,
    address,
    items: orderItems,
    total,
    status: "Placed"
  };

  if (dbReady()) {
    const created = await Order.create(order);
    return res.status(201).json(normalizeOrder(created));
  }

  const created = { ...order, _id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  memoryOrders.unshift(created);
  res.status(201).json(normalizeOrder(created));
});

app.get("/api/orders", requireAuth, async (req, res) => {
  const orders = dbReady()
    ? await Order.find(req.user.role === "admin" ? {} : { userId: req.user._id }).sort({
        createdAt: -1
      })
    : memoryOrders.filter(
        (order) => req.user.role === "admin" || String(order.userId) === String(req.user._id)
      );

  res.json(orders.map(normalizeOrder));
});

app.put("/api/orders/:id/status", requireAuth, requireAdmin, async (req, res) => {
  const status = req.body.status;
  if (!["Placed", "Packed", "Shipped", "Delivered"].includes(status)) {
    return res.status(400).json({ message: "Choose a valid order status." });
  }

  if (dbReady()) {
    const order = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!order) return res.status(404).json({ message: "Order not found." });
    return res.json(normalizeOrder(order));
  }

  const order = memoryOrders.find((item) => String(item._id) === req.params.id);
  if (!order) return res.status(404).json({ message: "Order not found." });
  order.status = status;
  res.json(normalizeOrder(order));
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

async function startServer() {
  app.listen(PORT, () => {
    console.log(`E-Commerce Web Application running at http://localhost:${PORT}`);
  });

  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
    await seedDatabase();
    console.log("MongoDB connected and seeded");
  } catch (error) {
    console.warn("MongoDB connection failed. Running with demo memory data.");
    console.warn(error.message);
  }
}

startServer();
