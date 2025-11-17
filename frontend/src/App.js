import { useState, useEffect } from "react";
import Keycloak from 'keycloak-js';
import axios from 'axios';

const keycloak = new Keycloak({
    url: "http://localhost:8081",
    realm: "pos-realm",
    clientId: "pos-frontend"
});

function App() {

  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    keycloak.init({onLoad: 'login-required', checkLoginIframe: false})
      .then((auth) => {
        setAuthenticated(auth);
        if(auth){
          setUser(keycloak.tokenParsed);
          axios.defaults.headers.common['Authorization'] = `Bearer ${keycloak.token}`;
          loadProducts();
          loadOrders();
        }
      })
      .catch((error) => {
        console.error("Erreur lors de l'initialisation de Keycloak", error);
      });
  }, []);

  const loadProducts = async() => {
    try{
      const response = await axios.get("/api/products");
      setProducts(response.data);
    }catch(error){
      console.error("Erreur lors de la récupération des produits", error);
    }
  };

  const loadOrders = async() => {
    try{
      const response = await axios.get("/api/orders");
      setOrders(response.data);
    }catch(error){
      console.error('Error loading orders: ', error)
    }
  }

  const addToCart = (product) => {
    const existingItem = cart.find(item => item.id === product.id);
    if(existingItem){
      setCart(cart.map(item => 
        item.id === product.id 
          ? {...item, quantity: item.quantity + 1} 
          : item
      ));
    }else{
      setCart([...cart, {...product, quantity: 1}]);
    }
  };

  const removeFromCart = (productId) => {
    setCart(cart.filter(item => item.id !== productId));
  };

  const checkout = async() => {
    try{
      const orderData = {
        items: cart.map(item => ({
          product_id: item.id,
          quantity: item.quantity,
          unit_price: item.unit_price
        })),
        total_amount: cart.reduce((total, item) => total + (item.unit_price * item.quantity), 0),
        payment_method: "cash"
      };

      await axios.post("/api/orders", orderData);
      alert("Commande effectuée avec succès!");
      setCart([]);
      loadOrders();
      loadProducts();
    }catch(error){
      console.error("Erreur lors du checkout", error);
    }
  };

  const logout = () => {
    keycloak.logout();
    setAuthenticated(false);
    setUser(null);
    setCart([]);
    setOrders([]);
    loadProducts();
    loadOrders();
  };

  if(!authenticated){
    return <div>Loading...</div>
  }

  return (
    <div className="App">
      <header className="App-header">
        <h1>POS System</h1>
        <div className="user-info">
          <p>Bienvenue {user.username}</p>
          <button onClick={logout}>Se deconnecter</button>
        </div>
      </header>

      <div className="container">
        <div className="products-section">
          <h2>Produits</h2>
          <div className="products-grid">
            {products.map(product => (
              <div key={product.id} className="product-card">
                <h3>{product.name}</h3>
                <p>Prix: {product.price}</p>
                <p>Stock: {product.stock_quantity}</p>
                <button 
                  onClick={() => addToCart(product)}
                  disabled={product.stock_quantity === 0}
                >
                  Ajouter au panier
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="cart-section">
          <h2>Panier</h2>
          {cart.length === 0 ? (
            <p>Panier vide</p>
          ) : (
            <>
              <div className="cart-items">
                {cart.map(item => (
                  <div key={item.id} className="cart-item">
                    <p>{item.name} x {item.quantity}</p>
                    <p>${(item.price * item.quantity).toFixed(2)}</p>
                    <button onClick={() => removeFromCart(item.id)}>x</button>
                  </div>
                ))}
              </div>
              <div className="cart-total">
                <strong>Total: ${cart.reduce((total, item) => total + (item.price * item.quantity), 0).toFixed(2)}</strong>
              </div>
              <button onClick={checkout}>Finaliser la commande</button>
            </>
          )}
        </div>

        <div className="orders-section">
          <h2>Dernières commandes</h2>
          <div className="orders-list">
            {orders.map(order => (
              <div key={order.id} className="order-item">
                <p>Commande #{order.id} - ${order.total_amount}</p>
                <small>{new Date(order.created_at).toLocaleDateString()}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );  
}

export default App;
