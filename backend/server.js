import express from 'express';
import cors from 'cors';
import session from 'express-session';
import Keycloak from 'keycloak-connect';
import pkg from 'pg';
import amqp from 'amqplib';
import bodyParser from 'body-parser';
import { checkClientAccess } from "./middlewares/checkClientAccess.js";





const {Pool} = pkg
const app = express();
const port = 5000;

app.use(cors({
    origin: ["http://localhost:3000", 'http://frontend:3000'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(bodyParser.json());
app.use(express.json());

const memoryStore = new session.MemoryStore();
app.use(session({
    secret: "pos-secret",
    resave: false,
    saveUninitialized: true,
    store: memoryStore
}));

const keycloak = new Keycloak({ store: memoryStore }, {
    realm: "pos-realm",
    bearerOnly: true,
    authServerUrl: process.env.KEYCLOAK_URL || "http://keycloak:8080",
    sslRequired: "external",
    resource: process.env.KEYCLOAK_CLIENT_ID || "pos-backend",
    confidentialPort: 0,
});


app.use(keycloak.middleware());

const pool = new Pool({
    host: process.env.DB_HOST || "postgres",
    database: process.env.DB_NAME || "pos_system",
    user: process.env.DB_USER || "pos_user",
    password: process.env.DB_PASS || "pos_password",
    port: process.env.DB_PORT || 5432,
});

let rabbitChannel = null;

async function connectToRabbitMQ() {
    try{
        const connection = await amqp.connect(process.env.RABBITMQ_URL || "amqp://guest:guest@rabbitmq:5672");
        rabbitChannel = await connection.createChannel();

        await rabbitChannel.assertExchange('notifications', 'direct', {durable: true});
        await rabbitChannel.assertQueue('order_notification', {durable: true});
        await rabbitChannel.assertQueue('inventory_alerts', {durable: true});

        await rabbitChannel.bindQueue('order_notification', 'notifications', 'order');
        await rabbitChannel.bindQueue('inventory_alerts', 'notifications', 'inventory');
        
        console.log("connecté à RabbitMQ");
        
    }catch(error){
        console.error("Erreur de connexion à RabbitMQ", error);
    }
}

app.get("/api/health", (req, res) => {
    res.status(200).json({status: "OK", message: "Pos Backend is running"});
});

app.get('/api/products', keycloak.protect(), checkClientAccess, async (req, res) => {
    try{
        const result = await pool.query(`
            SELECT p.*, c.category_name 
            FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            WHERE p.stock_quantity > 0
            ORDER BY p.name;
        `);
        res.status(200).json(result.rows);
    }catch(error){
        console.error("Erreur lors de la récupération des produits", error);
        res.status(500).json({error: "Erreur lors de la récupération des produits"});
    }
});

app.post('/api/orders', keycloak.protect(), async (req, res) => {
    const client = await pool.connect();

    try{
        await client.query('BEGIN');
        
        const {items, total_amount, payment_method} = req.body;
        const user_id = req.kauth.grant.access_token.content.sub;

        const orderResult = await client.query(`
            INSERT INTO orders (user_id, total_amount, payment_method)
            VALUES ($1, $2, $3, 'completed')
            RETURNING *,
            [user_id, total_amount, payment_method]
        `);


        const order = orderResult.rows[0];

        for (const item of items){

            await client.query(
                `INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)`,
                [order.id, item.product_id, item.quantity, item.unit_price]
            );

            await client.query(
                `UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2`,
                [item.quantity, item.product_id]
            );
        }

        await client.query('COMMIT');

        if(rabbitChannel){
            const notification = {
                type: "NEW_ORDER",
                order_id: order.id,
                total_amount: order.total_amount,
                user_id: user_id,
                timestamp: new Date().toDateString(),
                items: items
            };

            rabbitChannel.publish('notifications', 'order', 
                Buffer.from(JSON.stringify(notification))
            );
        }

        res.status(201).json({success: true, message: "Order created successfully", order});
        
    }catch(error){
        await client.query('ROLLBACK');
        console.error("Erreur lors de la création de l'ordre", error);
        res.status(500).json({error: "Erreur lors de la création de l'ordre"});
    }finally{
        client.release();
    }
});

app.get('/api/products', keycloak.protect(), checkClientAccess, async (req, res) => {
    try{
        const result = await pool.query(`
            SELECT o.*, u.username FROM orders o LEFT JOIN users u ON o.user_id = u.id
            ORDER BY o.created_at DESC
            LIMIT 50;
        `);
        res.status(200).json(result.rows);
    }catch(error){
        console.error("Erreur lors de la récupération des commandes", error);
        res.status(500).json({error: "Erreur lors de la récupération des commandes"});
    }
});

app.get('/api/notifications', keycloak.protect(), async (req, res) => {
    res.json({success: true, message: "Notifications récupérées avec succès"})
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({error: "Something went wrong"})
});

app.listen(port, async () => {
    await connectToRabbitMQ();
    console.log(`Server is running on port ${port}`);
});
