const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
const PORT = 3000;

// ===============================
// SETTINGS
// ===============================

const JWT_SECRET = "phone_shop_secret_change_this_later";

// ===============================
// MIDDLEWARE
// ===============================

app.use(cors());
app.use(express.json());
app.use(express.static("public"));


// ===============================
// MONGODB CONNECTION
// ===============================

mongoose
  .connect("mongodb://127.0.0.1:27017/sales")
  .then(() => {
    console.log("MongoDB connected successfully!");
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error);
  });


// ===============================
// PRODUCT MODEL
// ===============================

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true
    },

    price: {
      type: Number,
      required: true
    },

    image: {
      type: String,
      required: true
    },

    stock: {
      type: Number,
      default: 0
    },

    category: {
      type: String,
      default: "Phones"
    }
  },
  {
    timestamps: true
  }
);

const Product = mongoose.model(
  "Product",
  productSchema
);


// ===============================
// ADMIN MODEL
// ===============================

const adminSchema = new mongoose.Schema({
  username: {
    type: String,
    unique: true,
    required: true
  },

  password: {
    type: String,
    required: true
  }
});

const Admin = mongoose.model(
  "Admin",
  adminSchema
);


// ===============================
// CREATE ADMIN ACCOUNT
// ===============================

app.post("/admin/create", async (req, res) => {

  try {

    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        error: "Username and password are required"
      });
    }

    const existingAdmin =
      await Admin.findOne({ username });

    if (existingAdmin) {
      return res.status(400).json({
        error: "Admin already exists"
      });
    }

    const hashedPassword =
      await bcrypt.hash(password, 10);

    const admin = new Admin({
      username,
      password: hashedPassword
    });

    await admin.save();

    res.status(201).json({
      message: "Admin account created successfully"
    });

  } catch (error) {

    res.status(500).json({
      error: error.message
    });

  }

});


// ===============================
// ADMIN LOGIN
// ===============================

app.post("/admin/login", async (req, res) => {

  try {

    const { username, password } = req.body;

    const admin =
      await Admin.findOne({ username });

    if (!admin) {
      return res.status(401).json({
        error: "Invalid username or password"
      });
    }

    const passwordMatch =
      await bcrypt.compare(
        password,
        admin.password
      );

    if (!passwordMatch) {
      return res.status(401).json({
        error: "Invalid username or password"
      });
    }

    const token =
      jwt.sign(
        {
          id: admin._id,
          username: admin.username
        },
        JWT_SECRET,
        {
          expiresIn: "2h"
        }
      );

    res.json({
      message: "Login successful",
      token
    });

  } catch (error) {

    res.status(500).json({
      error: error.message
    });

  }

});


// ===============================
// AUTHENTICATION MIDDLEWARE
// ===============================

function authenticateAdmin(req, res, next) {

  const authHeader =
    req.headers.authorization;

  if (!authHeader) {

    return res.status(401).json({
      error: "Authentication required"
    });

  }

  const token =
    authHeader.split(" ")[1];

  try {

    const decoded =
      jwt.verify(
        token,
        JWT_SECRET
      );

    req.admin = decoded;

    next();

  } catch (error) {

    return res.status(401).json({
      error: "Invalid or expired token"
    });

  }

}


// ===============================
// GET PRODUCTS
// ===============================

app.get("/products", async (req, res) => {

  try {

    const products =
      await Product.find();

    res.json(products);

  } catch (error) {

    res.status(500).json({
      error: error.message
    });

  }

});

// ===============================
// ORDER MODEL
// ===============================

const orderSchema = new mongoose.Schema(
  {
    customerName: {
      type: String,
      required: true
    },

    phone: {
      type: String,
      required: true
    },

    address: {
      type: String,
      required: true
    },

    items: [
      {
        productId: String,
        name: String,
        price: Number,
        quantity: Number
      }
    ],

    total: {
      type: Number,
      required: true
    },

    status: {
      type: String,
      default: "Pending"
    }
  },
  {
    timestamps: true
  }
);

const Order = mongoose.model("Order", orderSchema);


// ===============================
// ADD PRODUCT
// ADMIN ONLY
// ===============================

app.post(
  "/products",
  authenticateAdmin,
  async (req, res) => {

    try {

      const product =
        new Product({
          name: req.body.name,
          price: req.body.price,
          image: req.body.image,
          stock: req.body.stock || 0,
          category:
            req.body.category || "Phones"
        });

      const savedProduct =
        await product.save();

      res.status(201).json(
        savedProduct
      );

    } catch (error) {

      res.status(500).json({
        error: error.message
      });

    }

  }
);


// ===============================
// DELETE PRODUCT
// ADMIN ONLY
// ===============================

app.delete(
  "/products/:id",
  authenticateAdmin,
  async (req, res) => {

    try {

      await Product.findByIdAndDelete(
        req.params.id
      );

      res.json({
        message: "Product deleted successfully"
      });

    } catch (error) {

      res.status(500).json({
        error: error.message
      });

    }

  }
);


// ===============================
// UPDATE PRODUCT
// ADMIN ONLY
// ===============================

app.put(
  "/products/:id",
  authenticateAdmin,
  async (req, res) => {

    try {

      const updatedProduct =
        await Product.findByIdAndUpdate(
          req.params.id,
          req.body,
          {
            new: true
          }
        );

      res.json(
        updatedProduct
      );

    } catch (error) {

      res.status(500).json({
        error: error.message
      });

    }

  }
);

// ===============================
// CREATE ORDER
// ===============================

app.post("/orders", async (req, res) => {

  try {

    const {
      customerName,
      phone,
      address,
      items,
      total
    } = req.body;

    if (
      !customerName ||
      !phone ||
      !address ||
      !items ||
      items.length === 0
    ) {
      return res.status(400).json({
        error: "Please provide all order information"
      });
    }

    const order = new Order({
      customerName,
      phone,
      address,
      items,
      total
    });

    const savedOrder = await order.save();

    res.status(201).json(savedOrder);

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: error.message
    });

  }

});

// ===============================
// GET ALL ORDERS
// ADMIN ONLY
// ===============================

app.get(
  "/orders",
  authenticateAdmin,
  async (req, res) => {
    try {
      const orders = await Order.find()
        .sort({ createdAt: -1 });

      res.json(orders);

    } catch (error) {
      res.status(500).json({
        error: error.message
      });
    }
  }
);


// ===============================
// UPDATE ORDER STATUS
// ADMIN ONLY
// ===============================

app.put(
  "/orders/:id/status",
  authenticateAdmin,
  async (req, res) => {
    try {

      const { status } = req.body;

      const allowedStatuses = [
        "Pending",
        "Confirmed",
        "Processing",
        "Delivered",
        "Cancelled"
      ];

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          error: "Invalid order status"
        });
      }

      const order =
        await Order.findByIdAndUpdate(
          req.params.id,
          { status },
          { new: true }
        );

      if (!order) {
        return res.status(404).json({
          error: "Order not found"
        });
      }

      res.json(order);

    } catch (error) {

      res.status(500).json({
        error: error.message
      });

    }
  }
);
// ===============================
// START SERVER
// ===============================

app.listen(PORT, () => {

  console.log(
    `Server running at http://localhost:${PORT}`
  );

});