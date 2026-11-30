# Nazrova: eyewear store

Customer website + admin dashboard + API, with 3D frames, original 3D characters and an AI try-on.
Everything is free to run: Node.js, React and SQLite (built into Node). No outside accounts are needed.

## Folders

```
nazrova/
├── backend/            API server + database (Node.js, Express, SQLite)
│   ├── src/server.js       starts the API (port 4000)
│   ├── src/db.js           database tables + helpers
│   ├── src/seed.js         starter products, admin login, coupons, demo orders
│   ├── src/routes/
│   │   ├── store.js        public API: products, cart prices, orders, tracking, eye tests
│   │   ├── account.js      customer sign-up / login, my orders, wishlist
│   │   └── admin.js        admin API: dashboard, products, stock, orders, customers, coupons, settings
│   ├── src/lib/            login tokens, products, orders, payments, config
│   └── data/               the database file (nazrova.db) lives here
│
├── frontend/           customer website (React + Vite, port 5180)
│   └── src/
│       ├── pages/          Home, Shop, Product, TryOn, Cart, Checkout, Order, Track, Account, EyeTest
│       ├── components/     Header, Footer, ProductCard, CrewScene (3D characters), icons
│       ├── tryon/          AI face tracking (MediaPipe) and frame fitting
│       ├── context/        cart, login, wishlist state
│       └── styles/app.css  the Nazrova design (colours, fonts, layout)
│
├── admin/              admin dashboard (React + Vite, port 5181, served at /admin)
│   └── src/
│       ├── pages/          Dashboard, Orders, OrderDetail, Products, ProductEdit, Inventory (stock),
│       │                   Customers, Appointments (eye tests), Coupons, Settings
│       ├── components/     Layout (sidebar), Charts, small UI pieces
│       └── styles/admin.css
│
├── shared/             code used by more than one part
│   └── src/
│       ├── catalog.js      categories, lens packages, order statuses, face-shape guide
│       ├── lensShapes.js   lens outlines (round, cat-eye, aviator, hexagon, …)
│       ├── frame2d.js      2D frame drawing (product cards, try-on)
│       ├── crew.js         the Nazrova Crew characters (data)
│       ├── three/          3D glasses builder + 3D characters (three.js)
│       └── react/          FrameThumb + GlassesViewer (3D viewer) React components
│
└── scripts/            dev.mjs (starts everything), copy-wasm.mjs
```

## Run it

```bash
npm install      # once
npm run dev      # starts backend + website + admin together
```

- Website: http://localhost:5180
- Admin:   http://localhost:5181/admin
- API:     http://localhost:4000/api/health

**Admin login:** on the first start, an admin account is created and its email and password are written to
the `.env` file in this folder. Log in, then change the password in **Admin → Settings**.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Run everything for development |
| `npm run seed` | **Wipe the database** and load the 24 starter products + demo orders again |
| `npm run seed -- --no-demo` | Wipe and load products only (no demo orders/customers), good before going live |
| `npm run build` | Build the website and admin for production |
| `npm start` | Production: the API also serves the website at `/` and the admin at `/admin` |

## What the admin can do

- **Dashboard:** revenue today/this month, 30-day revenue chart, orders by status, best sellers, low stock, latest orders
- **Orders:** search/filter, step through Pending → Confirmed → Lens fitting → Shipped → Delivered, cancel (stock goes back
  automatically), add notes, see prescriptions, WhatsApp/call the customer, change payment status
- **Products:** add/edit/hide frames, colours with SKU + stock, prices and sale prices, and a live **3D designer**
  (shape, material, rim, tint, lens size, bridge, rim thickness)
- **Product photos:** main photo for the shop list, extra angle photos, and front + side photos (shot on a plain
  white background). The background is removed in the browser, and the front + side cut-outs become a photo-real
  3D frame (spin, zoom, fold) and are used in the AI try-on. Files are stored in `backend/data/uploads/`; back this folder up with the database.
- **Stock:** low-stock and sold-out filters, add/remove/set stock with a reason, full stock history per SKU,
  alert levels, CSV export for Excel
- **Customers, eye-test bookings, coupons, store settings, team members** (admin or staff role)

## Online payments

Cash on Delivery works now. JazzCash, Easypaisa and card show as "Coming soon" until you put your merchant keys
in `.env` (see `.env.example`). The gateway code in `backend/src/lib/payments.js` is a starting point: **test it in
each provider's sandbox before taking real payments**, and add the payment-confirmation callback for your provider.

## Deploying (free / cheap options)

The app is one Node.js server after `npm run build`. Any host that runs Node and keeps files on disk works,
such as a small VPS, Railway or Render with a persistent disk. Hosts without a persistent disk will lose the SQLite
database on restart. Set `NODE_ENV=production`, `PUBLIC_URL` and your admin email/password. The camera try-on needs **https**.

## Brand

- Name: **Nazrova** (from *nazar*, sight). Before launch, check the .pk/.com domain and register the trademark with IPO Pakistan.
- Colours: plum `#3A1D4A`, ink `#1E1028`, violet `#6B3FA0`, saffron `#F5A623`, lilac `#E9DFF7`, ivory `#FBF8F3`
- Fonts: Fraunces (headings) + Plus Jakarta Sans (text)
- The Nazrova Crew (Zara, Rayan, Amna, Dada Ji, Mini) are original characters built in code, in `shared/src/three/characters.js`.
