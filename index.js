const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(cors());
app.use(bodyParser.json());

// Add this line at the very top of index_3.js, right after const app = express();
app.use(cors({
    origin: '*', // Allows any origin to talk to your server
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
}));

const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'weljo_store',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Use 'pool' directly as your 'db'
const db = pool;

// --- HELPER: GET LOCAL TIMESTAMP ---
const getLocalTimestamp = () => {
    const now = new Date();
    return now.getFullYear() + '-' + 
           String(now.getMonth() + 1).padStart(2, '0') + '-' + 
           String(now.getDate()).padStart(2, '0') + ' ' + 
           String(now.getHours()).padStart(2, '0') + ':' + 
           String(now.getMinutes()).padStart(2, '0') + ':' + 
           String(now.getSeconds()).padStart(2, '0');
};

// --- 1. PRODUCT ROUTES ---

app.get('/api/products', (req, res) => {
    db.query("SELECT * FROM products", (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

app.post('/api/add-product', (req, res) => {
    const { barcode, name, category, orig_price, price_capital, stock, expiry, img, fav } = req.body;
    const sql = `INSERT INTO products 
                (barcode_number, prod_name, prod_category, orig_price, price_capital, stock_Qty, expiry_Date, img_Url, Favorite) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    db.query(sql, [barcode, name, category, orig_price, price_capital, stock, expiry, img, fav], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Product added successfully! 🍦", id: result.insertId });
    });
});

app.put('/api/update-product/:id', (req, res) => {
    const prodId = req.params.id;
    const { barcode, name, category, orig_price, price_capital, stock, expiry, img, fav } = req.body;
    const sqlUpdate = `UPDATE products SET barcode_number=?, prod_name=?, prod_category=?, orig_price=?, price_capital=?, stock_Qty=?, expiry_Date=?, img_Url=?, Favorite=? WHERE prod_id=?`;
    
    // Ensure 'barcode' is the very first variable matching the first question mark query index positional order
    db.query(sqlUpdate, [barcode, name, category, orig_price, price_capital, stock, expiry, img, fav, prodId], (upErr) => {
        if (upErr) return res.status(500).send(upErr);
        res.json({ message: "Update Successful! ✅" });
    });
});

app.delete('/api/delete-product/:id', (req, res) => {
    db.query("DELETE FROM products WHERE prod_id = ?", [req.params.id], (err) => {
        if (err) return res.status(500).send(err);
        res.json({ message: "Deleted!" });
    });
});

// --- 2. SALES & HISTORY ROUTES ---

app.get('/api/sales', (req, res) => {
    db.query("SELECT * FROM sales_table ORDER BY sale_id DESC", (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

app.post('/api/save-sale', (req, res) => {
    const { total_amount, total_profit, items_json } = req.body;
    const sale_date = getLocalTimestamp();
    const sql = `INSERT INTO sales_table (sale_date, total_amount, total_profit, items_json) VALUES (?, ?, ?, ?)`;
    db.query(sql, [sale_date, total_amount, total_profit, items_json], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Sale recorded! 💰", id: result.insertId });
    });
});

app.post('/api/add-price-log', (req, res) => {
    const { prod_id, prod_name, old_price, new_price } = req.body;
    const change_date = getLocalTimestamp(); // Dynamically generates execution timestamp
    
    const sql = `INSERT INTO price_history (prod_id, old_price, new_price, change_date) VALUES (?, ?, ?, ?)`;
    
    db.query(sql, [prod_id, old_price, new_price, change_date], (err, result) => {
        if (err) {
            console.error("Failed to write to price_history table:", err);
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: "Price log documented successfully!", log_id: result.insertId });
    });
});

app.get('/api/price-logs', (req, res) => {
    const sql = `SELECT ph.*, p.prod_name FROM price_history ph JOIN products p ON ph.prod_id = p.prod_id ORDER BY ph.change_date DESC`;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
        
    });
    db.query(`SHOW COLUMNS FROM utang_customers LIKE 'folder_status'`, (err, results) => {
    if (results && results.length === 0) {
        db.query(`ALTER TABLE utang_customers ADD COLUMN folder_status VARCHAR(20) DEFAULT 'ACTIVE'`);
    }});
    
});app.post('/api/create-folder', (req, res) => {
    const { fullname, contact, address } = req.body;
    const sql = "INSERT INTO utang_customers (fullname, contact_number, address, folder_status) VALUES (?, ?, ?, 'ACTIVE')";
    db.query(sql, [fullname, contact, address], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ status: "success", id: result.insertId });
    });
});
// Fetch only active folders carrying active debt weight
app.get('/api/get-customers', (req, res) => {
    db.query("SELECT * FROM utang_customers WHERE folder_status = 'ACTIVE' ORDER BY fullname ASC", (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results);
    });
});

// Fetch hidden folders that have successfully been settled out
app.get('/api/get-archived-customers', (req, res) => {
    db.query("SELECT * FROM utang_customers WHERE folder_status = 'ARCHIVED' ORDER BY fullname ASC", (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results);
    });
});

// Explicit endpoint to toggle status back to active if restoration is requested
app.put('/api/restore-customer-folder/:id', (req, res) => {
    const customerId = req.params.id;
    db.query("UPDATE utang_customers SET folder_status = 'ACTIVE' WHERE customer_id = ?", [customerId], (err) => {
        if (err) return res.status(500).json(err);
        res.json({ message: "Folder restored successfully!" });
    });
});

app.get('/api/utang-list-by-name', (req, res) => {
    const name = req.query.name;
    // Selects both raw purchases (Unpaid) and partial payments to compute active tracking balance
    db.query("SELECT * FROM utang_table WHERE customer_name = ? ORDER BY date_borrowed DESC, utang_id DESC", [name], (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

app.post('/api/save-utang', (req, res) => {
    const { customer_name, items_list, amount, profit } = req.body;
    const date_borrowed = getLocalTimestamp().split(' ')[0]; 
    const sql = `INSERT INTO utang_table (customer_name, items_list, amount, profit, date_borrowed, status) VALUES (?, ?, ?, ?, ?, 'Unpaid')`;
    db.query(sql, [customer_name, items_list, amount, profit, date_borrowed], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Note saved to Ledger! 📝" });
    });
});

// --- ACCOUNT BALANCING PAYMENT ENGINE ---
app.post('/api/post-ledger-payment', (req, res) => {
    const { customer_name, payment_amount } = req.body;
    const nowTimestamp = getLocalTimestamp();
    const dateOnly = nowTimestamp.split(' ')[0];

    let cashRemaining = parseFloat(payment_amount);
    if (isNaN(cashRemaining) || cashRemaining <= 0) return res.status(400).json({ error: "Invalid payment value" });

    // 1. Fetch all ledger records for this customer sorted from oldest to newest
    db.query("SELECT * FROM utang_table WHERE customer_name = ? ORDER BY date_borrowed ASC, utang_id ASC", [customer_name], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });

        let profitRealizedThisPayment = 0;

        // Separate past records into dynamic pools
        let debts = rows.filter(r => !r.items_list.includes("Debt Payment"));
        let pastPayments = rows.filter(r => r.items_list.includes("Debt Payment"));

        // Calculate how much cash has already been paid historically down the line
        let totalPastPaymentsAmount = pastPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);

        // Burn through old debts using past payment history to find where we currently stand
        debts.forEach(debt => {
            let debtAmount = parseFloat(debt.amount);
            if (totalPastPaymentsAmount >= debtAmount) {
                totalPastPaymentsAmount -= debtAmount;
                debt.remainingUnpaid = 0;
            } else {
                debt.remainingUnpaid = debtAmount - totalPastPaymentsAmount;
                totalPastPaymentsAmount = 0;
            }
        });

        // --- ARRAY TO BUNDLE THE ACTUAL PRODUCTS BEING PAID OFF ---
        let paidItemsArray = [];

        // 2. Apply the NEW payment cash to the oldest remaining unpaid items
        for (let debt of debts) {
            if (cashRemaining <= 0) break;
            if (debt.remainingUnpaid <= 0) continue;

            let totalDebtPrice = parseFloat(debt.amount);
            let totalDebtProfit = parseFloat(debt.profit) || 0;
            let itemProfitMargin = totalDebtPrice > 0 ? (totalDebtProfit / totalDebtPrice) : 0;

            // TRACKING CONTEXT: Did this specific payment handle or clear the debt item?
            let amountCoveredThisTime = 0;

            if (cashRemaining >= debt.remainingUnpaid) {
                // This specific item group is now FULLY paid off!
                amountCoveredThisTime = debt.remainingUnpaid;
                profitRealizedThisPayment += (debt.remainingUnpaid * itemProfitMargin);
                cashRemaining -= debt.remainingUnpaid;
            } else {
                // This item group is PARTIALLY paid off
                amountCoveredThisTime = cashRemaining;
                profitRealizedThisPayment += (cashRemaining * itemProfitMargin);
                cashRemaining = 0;
            }

            // --- EXTRACT REAL ITEM NAMES AND APPEND ISCOLLECTION FLAG ---
            if (amountCoveredThisTime > 0) {
                try {
                    const parsedItems = JSON.parse(debt.items_list);
                    
                    // Proportional scale factor for counting partial quantities
                    const executionRatio = amountCoveredThisTime / totalDebtPrice;

                    parsedItems.forEach(item => {
                        let processedQty = Math.round(item.qty * executionRatio);
                        if (processedQty === 0 && executionRatio > 0) processedQty = 1; // Fallback guarantee

                        paidItemsArray.push({
                            name: item.name,
                            qty: processedQty,
                            price: item.price,
                            cost: item.cost,
                            isCollection: true // 💡 Hidden explicit identifier tag
                        });
                    });
                } catch (e) {
                    // Fallback structural compatibility filter for legacy plain-text rows
                    paidItemsArray.push({ name: debt.items_list, qty: 1, isCollection: true });
                }
            }
        }

        // Fallback safety filter to keep database entries secure if no items were mapped
        if (paidItemsArray.length === 0) {
            paidItemsArray.push({ name: "Debt Payment", qty: 1, isCollection: true });
        }

        const finalItemsJson = JSON.stringify(paidItemsArray);
        const paymentItemsJson = JSON.stringify([{ name: `Debt Payment`, qty: 1 }]);

        // 3. Save the payment entry into the ledger history
        const insertPaymentSql = `INSERT INTO utang_table (customer_name, items_list, amount, profit, date_borrowed, status) VALUES (?, ?, ?, ?, ?, 'Paid')`;
        
        db.query(insertPaymentSql, [customer_name, paymentItemsJson, parseFloat(payment_amount), profitRealizedThisPayment.toFixed(2), dateOnly], (insErr) => {
            if (insErr) return res.status(500).json({ error: insErr.message });

            // 4. Record the cash AND the true itemized list into today's sales statistics!
            const salesSql = `INSERT INTO sales_table (sale_date, total_amount, total_profit, items_json) VALUES (?, ?, ?, ?)`;
            db.query(salesSql, [nowTimestamp, parseFloat(payment_amount), profitRealizedThisPayment.toFixed(2), finalItemsJson], (salesErr) => {
                if (salesErr) return res.status(500).json({ error: salesErr.message });

                // 5. Update folder archive status if full settlement is completed
                db.query("SELECT * FROM utang_table WHERE customer_name = ?", [customer_name], (calcErr, freshRows) => {
                    let netBalance = 0;
                    freshRows.forEach(r => {
                        if (r.items_list.includes("Debt Payment")) netBalance -= parseFloat(r.amount);
                        else netBalance += parseFloat(r.amount);
                    });

                    if (netBalance <= 0) {
                        db.query("UPDATE utang_customers SET folder_status = 'ARCHIVED' WHERE fullname = ?", [customer_name], () => {
                            res.json({ message: "Fully settled!", balance: 0, profitRealized: profitRealizedThisPayment });
                        });
                    } else {
                        res.json({ message: "Payment tracked successfully.", balance: netBalance, profitRealized: profitRealizedThisPayment });
                    }
                });
            });
        });
    });
});
// --- 4. AUTHENTICATION & AUDIT LOGS ---

app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    const sql = "SELECT * FROM users WHERE email = ? AND password = ?";
    
    db.query(sql, [email, password], (err, results) => {
        if (err) return res.status(500).json({ status: "error", message: "Database error" });
        
        if (results.length > 0) {
            const user = results[0];
            
            // 1. Check if the user is banned
            if (user.account_state && user.account_state.toUpperCase() === 'BANNED') {
                return res.json({ status: "fail", message: "Account is banned." });
            }

            // 🟢 THIS WAS MISSING: You must send the response here!
            res.json({
                status: "success",
                role: user.role,
                email: user.email
            });

        } else {
            // 4. User not found or incorrect password
            res.json({ status: "fail", message: "Invalid Email or Password" });
        }
    });
});

// --- CRITICAL: ONLY ONE START LINE AT THE VERY END ---
app.listen(3000, () => console.log('Server running on http://localhost:3000 🚀'));

// --- ARCHIVE PRODUCT ---
app.put('/api/archive-product/:id', (req, res) => {
    const sql = "UPDATE products SET is_archived = 1 WHERE prod_id = ?";
    db.query(sql, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Product archived successfully! 📦" });
    });
});

// --- RESTORE PRODUCT ---
app.put('/api/restore-product/:id', (req, res) => {
    const sql = "UPDATE products SET is_archived = 0 WHERE prod_id = ?";
    db.query(sql, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Product restored to inventory! ✅" });
    });
});




// Add to index.js
app.get('/api/users', (req, res) => {
    db.query("SELECT * FROM users", (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// 1. UPDATE THIS ROUTE (Remove 'status')
app.post('/api/add-user', (req, res) => {
    const { email, fname, mi, lname, contact, address, password, role } = req.body;
    
    // There are 9 columns listed, so you need 8 '?' placeholders plus the hardcoded 'NORMAL'
    const sql = `INSERT INTO users 
                (email, first_name, middle_initial, last_name, contact_number, address, password, role, account_state) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NORMAL')`; // Added the 8th '?' here
    
    db.query(sql, [email, fname, mi, lname, contact, address, password, role], (err, result) => {
        if (err) {
            console.error("Database Error:", err); // Check your terminal for this error message
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: "User created successfully! ✅" });
    });
});

app.put('/api/update-user-status/:id', (req, res) => {
    const { status } = req.body; 
    // If you renamed the column to 'account_state', use that here!
    db.query("UPDATE users SET account_state = ? WHERE id = ?", [status, req.params.id], (err) => {
        if (err) {
            console.error("Database Update Error:", err); // Look at your terminal for this error
            return res.status(500).send(err);
        }
        res.json({ message: "Status updated!" });
    });
});

app.put('/api/update-user/:id', (req, res) => {
    const { fname, mi, lname, contact, address, email, role } = req.body;
    const sql = `UPDATE users 
                 SET first_name=?, middle_initial=?, last_name=?, contact_number=?, address=?, email=?, role=? 
                 WHERE id=?`;
    
    db.query(sql, [fname, mi, lname, contact, address, email, role, req.params.id], (err) => {
        if (err) return res.status(500).send(err);
        res.json({ message: "User updated successfully!" });
    });
});


