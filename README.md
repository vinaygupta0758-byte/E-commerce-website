# Online Shopping Website

An internship project for an online shopping website with product browsing, customer checkout, order tracking, admin product controls, backend APIs, and MongoDB integration.

## Features

- Product catalog with search and category filters
- Add to cart, quantity updates, and checkout
- User login with role-based access for Admin and User
- Admin product creation, stock updates, and order status management
- Backend APIs for products, users, cart checkout, and orders
- MongoDB integration using Mongoose
- Demo fallback data when MongoDB is not running
- Responsive design for desktop and mobile screens

## Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@store.com | admin123 |
| User | user@store.com | user123 |

## Run Locally

```bash
npm install
npm start
```

Open `http://localhost:5000` in your browser.

MongoDB is recommended for the full database experience. If MongoDB is not running, the app still works with demo data so you can present the project.

## API Summary

- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/products`
- `POST /api/products`
- `PUT /api/products/:id`
- `DELETE /api/products/:id`
- `POST /api/orders`
- `GET /api/orders`
- `PUT /api/orders/:id/status`

## Project Structure

```text
new project3/
  server.js
  package.json
  README.md
  public/
    index.html
    styles.css
    script.js
```
