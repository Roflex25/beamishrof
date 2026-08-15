const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = 8000;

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
// IMAGE UPLOAD
// ===============================

const uploadDir = path.join(__dirname, "public", "uploads");

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, {
        recursive: true
    });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },

    filename: function (req, file, cb) {
        const uniqueName =
            Date.now() +
            "-" +
            Math.round(Math.random() * 1E9) +
            path.extname(file.originalname);

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: function (req, file, cb) {

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/jpg"
        ];

        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, JPEG, PNG and WEBP images are allowed"));
        }
    }
});
// ===============================
// PRODUCT MODEL
// ===============================

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        price: {
            type: Number,
            required: true,
            min: 0
        },

        image: {
            type: String,
            required: true
        },

        stock: {
            type: Number,
            default: 0,
            min: 0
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

const Product = mongoose.model("Product", productSchema);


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

const Admin = mongoose.model("Admin", adminSchema);


// ===============================
// ORDER MODEL
// ===============================

const orderSchema = new mongoose.Schema(
    {
        orderNumber: {
            type: String,
            unique: true,
            required: true
        },

        customerName: {
            type: String,
            required: true,
            trim: true
        },

        phone: {
            type: String,
            required: true,
            trim: true
        },

        address: {
            type: String,
            required: true,
            trim: true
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
            required: true,
            min: 0
        },

        status: {
            type: String,
            enum: [
                "Pending",
                "Confirmed",
                "Processing",
                "Delivered",
                "Cancelled"
            ],
            default: "Pending"
        }
    },
    {
        timestamps: true
    }
);

const Order = mongoose.model("Order", orderSchema);


// ===============================
// AUTHENTICATION
// ===============================

function authenticateAdmin(req, res, next) {

    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({
            error: "Authentication required"
        });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({
            error: "Authentication required"
        });
    }

    try {

        const decoded = jwt.verify(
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
// CREATE ADMIN
// ===============================

app.post("/admin/create", async (req, res) => {

    try {

        const {
            username,
            password
        } = req.body;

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

        console.error(error);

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

        const {
            username,
            password
        } = req.body;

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
            token,
            username: admin.username
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: error.message
        });

    }

});


// ===============================
// GET PRODUCTS
// ===============================

app.get("/products", async (req, res) => {

    try {

        const products =
            await Product.find()
                .sort({ createdAt: -1 });

        res.json(products);

    } catch (error) {

        res.status(500).json({
            error: error.message
        });

    }

});


// ===============================
// ADD PRODUCT
// ADMIN ONLY
// ===============================

app.post(
  "/products",
  authenticateAdmin,
  upload.single("image"),
  async (req, res) => {

    try {

      const {
        name,
        price,
        stock,
        category
      } = req.body;

      if (!name || price === undefined) {
        return res.status(400).json({
          error: "Product name and price are required"
        });
      }

      if (!req.file) {
        return res.status(400).json({
          error: "Please upload a product image"
        });
      }

      const product = new Product({
        name,
        price: Number(price),
        stock: Number(stock || 0),
        category: category || "Phones",

        image:
          "/uploads/" + req.file.filename
      });

      const savedProduct =
        await product.save();

      res.status(201).json(savedProduct);

    } catch (error) {

      console.error(error);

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
                        new: true,
                        runValidators: true
                    }
                );

            if (!updatedProduct) {
                return res.status(404).json({
                    error: "Product not found"
                });
            }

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
// DELETE PRODUCT
// ADMIN ONLY
// ===============================

app.delete(
    "/products/:id",
    authenticateAdmin,
    async (req, res) => {

        try {

            const deletedProduct =
                await Product.findByIdAndDelete(
                    req.params.id
                );

            if (!deletedProduct) {
                return res.status(404).json({
                    error: "Product not found"
                });
            }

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
// GENERATE ORDER NUMBER
// ===============================

async function generateOrderNumber() {

    const today =
        new Date();

    const year =
        today.getFullYear();

    const month =
        String(today.getMonth() + 1)
            .padStart(2, "0");

    const day =
        String(today.getDate())
            .padStart(2, "0");

    const prefix =
        `ORD-${year}${month}${day}`;

    const count =
        await Order.countDocuments({
            orderNumber: {
                $regex: `^${prefix}`
            }
        });

    const sequence =
        String(count + 1)
            .padStart(3, "0");

    return `${prefix}-${sequence}`;
}


// ===============================
// CREATE ORDER
// ===============================

app.post("/orders", async (req, res) => {

    try {

        const {
            customerName,
            phone,
            address,
            items
        } = req.body;

        // ---------------------------
        // BASIC VALIDATION
        // ---------------------------

        if (
            !customerName ||
            !phone ||
            !address ||
            !Array.isArray(items) ||
            items.length === 0
        ) {

            return res.status(400).json({
                error:
                    "Please provide customer name, phone, address and items"
            });

        }

        // ---------------------------
        // VERIFY PRODUCTS + STOCK
        // ---------------------------

        const verifiedItems = [];
        let total = 0;

        for (const item of items) {

            if (
                !item.productId ||
                !item.quantity ||
                Number(item.quantity) < 1
            ) {

                return res.status(400).json({
                    error: "Invalid order item"
                });

            }

            const product =
                await Product.findById(
                    item.productId
                );

            if (!product) {

                return res.status(404).json({
                    error:
                        `Product not found: ${item.productId}`
                });

            }

            const requestedQuantity =
                Number(item.quantity);

            // ---------------------------
            // CHECK STOCK
            // ---------------------------

            if (
                product.stock <
                requestedQuantity
            ) {

                return res.status(400).json({
                    error:
                        `${product.name} only has ${product.stock} item(s) in stock`
                });

            }

            // ---------------------------
            // CALCULATE TOTAL
            // ---------------------------

            const itemTotal =
                product.price *
                requestedQuantity;

            total += itemTotal;

            verifiedItems.push({

                productId:
                    product._id.toString(),

                name:
                    product.name,

                price:
                    product.price,

                quantity:
                    requestedQuantity

            });

        }

        // ---------------------------
        // GENERATE ORDER NUMBER
        // ---------------------------

        const orderNumber =
            await generateOrderNumber();

        // ---------------------------
        // REDUCE STOCK
        // ---------------------------

        for (const item of verifiedItems) {

            const updatedProduct =
                await Product.findOneAndUpdate(
                    {
                        _id: item.productId,
                        stock: {
                            $gte: item.quantity
                        }
                    },
                    {
                        $inc: {
                            stock: -item.quantity
                        }
                    },
                    {
                        new: true
                    }
                );

            if (!updatedProduct) {

                return res.status(400).json({
                    error:
                        `${item.name} is no longer available in the requested quantity`
                });

            }

        }

        // ---------------------------
        // CREATE ORDER
        // ---------------------------

        const order =
            new Order({

                orderNumber,

                customerName,

                phone,

                address,

                items:
                    verifiedItems,

                total,

                status:
                    "Pending"

            });

        // ---------------------------
        // SAVE ORDER
        // ---------------------------

        const savedOrder =
            await order.save();

        // ---------------------------
        // RESPONSE
        // ---------------------------

        res.status(201).json(
            savedOrder
        );

    } catch (error) {

        console.error(
            "Order creation error:",
            error
        );

        res.status(500).json({
            error:
                "Unable to place order"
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

            const orders =
                await Order.find()
                    .sort({
                        createdAt: -1
                    });

            res.json(
                orders
            );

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

            const {
                status
            } = req.body;

            const allowedStatuses = [
                "Pending",
                "Confirmed",
                "Processing",
                "Delivered",
                "Cancelled"
            ];

            if (
                !allowedStatuses.includes(
                    status
                )
            ) {

                return res.status(400).json({
                    error:
                        "Invalid order status"
                });

            }

            const order =
                await Order.findByIdAndUpdate(
                    req.params.id,
                    {
                        status
                    },
                    {
                        new: true
                    }
                );

            if (!order) {

                return res.status(404).json({
                    error:
                        "Order not found"
                });

            }

            res.json(
                order
            );

        } catch (error) {

            res.status(500).json({
                error:
                    error.message
            });

        }

    }
);


// ===============================
// SALES STATISTICS
// ADMIN ONLY
// ===============================

app.get(
    "/admin/stats",
    authenticateAdmin,
    async (req, res) => {

        try {

            const products =
                await Product.find();

            const orders =
                await Order.find();

            const totalProducts =
                products.length;

            const totalStock =
                products.reduce(
                    (sum, product) =>
                        sum +
                        Number(
                            product.stock || 0
                        ),
                    0
                );

            const totalOrders =
                orders.length;

            const completedOrders =
                orders.filter(
                    order =>
                        order.status ===
                        "Delivered"
                );

            const totalSales =
                completedOrders.reduce(
                    (sum, order) =>
                        sum +
                        Number(
                            order.total || 0
                        ),
                    0
                );

            const pendingOrders =
                orders.filter(
                    order =>
                        order.status ===
                        "Pending"
                ).length;

            res.json({

                totalProducts,
                totalStock,
                totalOrders,
                pendingOrders,
                completedOrders:
                    completedOrders.length,

                totalSales

            });

        } catch (error) {

            res.status(500).json({
                error:
                    error.message
            });

        }

    }
);


// ===============================
// SERVER
// ===============================

app.listen(
    PORT,
    () => {

        console.log(
            `Server running at http://localhost:${PORT}`
        );

    }
);