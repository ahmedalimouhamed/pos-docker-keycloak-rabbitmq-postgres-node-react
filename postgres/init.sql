-- Vérifie si la base keycloak existe avant de la créer
SELECT 'CREATE DATABASE keycloak' 
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'keycloak')\gexec

-- Création de l'utilisateur keycloak_user s'il n'existe pas
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_user WHERE usename = 'keycloak_user') THEN
        CREATE USER keycloak_user WITH PASSWORD 'keycloak_password';
        GRANT ALL PRIVILEGES ON DATABASE keycloak TO keycloak_user;
    END IF;
END
$$;

-- Création de la base pos_system si elle n'existe pas
SELECT 'CREATE DATABASE pos_system' 
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'pos_system')\gexec

-- Connexion à pos_system
\c pos_system;

-- Table categories
CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT
);

-- Table products
CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    stock_quantity INTEGER DEFAULT 0 NOT NULL,
    category_id INTEGER REFERENCES categories(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table users
CREATE TABLE IF NOT EXISTS users(
    id VARCHAR(255) PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL,
    role VARCHAR(50) DEFAULT 'cashier'
);

-- Table orders
CREATE TABLE IF NOT EXISTS orders(
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(id),
    total_amount DECIMAL(10, 2) NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table order_items
CREATE TABLE IF NOT EXISTS order_items(
    id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES orders(id),
    product_id INTEGER REFERENCES products(id),
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL
);

-- Insertion des catégories (uniquement si la table est vide)
INSERT INTO categories (name, description)
SELECT * FROM (VALUES 
    ('Electronique', 'Appareils électroniques'),
    ('Bureau', 'Fournitures de bureau'),
    ('Alimentation', 'Produits alimentaires')
) AS tmp
WHERE NOT EXISTS (SELECT 1 FROM categories);

-- Insertion des produits (uniquement si la table est vide)
INSERT INTO products (name, description, price, stock_quantity, category_id)
SELECT * FROM (VALUES 
    ('Ordinateur Portable', 'PC portable haut de gamme', 1200.00, 10, 1),
    ('Table de bureau', 'Table de bureau', 50.00, 20, 2),
    ('Pain', 'Pain de qualité', 2.50, 50, 3),
    ('Cahier A4', 'Cahier A4 100 pages', 1.50, 100, 2),
    ('Stylo Bic', 'Penne stylo Bic', 2.00, 100, 2),
    ('Chaise', 'Chaise de bureau', 10.00, 100, 2),
    ('Café', 'paquet de café', 10.00, 100, 3)
) AS tmp
WHERE NOT EXISTS (SELECT 1 FROM products);

-- Insertion des utilisateurs (uniquement si la table est vide)
INSERT INTO users (id, username, email, role)
SELECT * FROM (VALUES 
    ('user1', 'cashier1', 'cashier1@example.com', 'cashier'),
    ('user2', 'manager1', 'manager1@example.com', 'manager'),
    ('user3', 'manager2', 'manager2@example.com', 'manager')
) AS tmp
WHERE NOT EXISTS (SELECT 1 FROM users);