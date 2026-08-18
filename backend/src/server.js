const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/auth.routes');
const productsRoutes = require('./routes/products.routes');
const movementsRoutes = require('./routes/movements.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const warehousesRoutes = require('./routes/warehouses.routes');
const suppliersRoutes = require('./routes/suppliers.routes');
const stockRoutes = require('./routes/stock.routes');
const alertsRoutes = require('./routes/alerts.routes');
const purchaseOrdersRoutes = require('./routes/purchase-orders.routes');
const salesOrdersRoutes = require('./routes/sales-orders.routes');
const notificationsRoutes = require('./routes/notifications.routes');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/movements', movementsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/warehouses', warehousesRoutes);
app.use('/api/suppliers', suppliersRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/purchase-orders', purchaseOrdersRoutes);
app.use('/api/sales-orders', salesOrdersRoutes);
app.use('/api/notifications', notificationsRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Inventory API running on port ${PORT}`));
