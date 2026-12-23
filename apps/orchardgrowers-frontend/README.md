# Orchard Growers Frontend

This React 18 and Vite app combines a public product storefront with orchard services and information pages. Its route tree and major account/checkout components are in [src/App.tsx](src/App.tsx).

## Storefront and account behavior

- The home, products, service, education, support, partner, and about pages are routed in the frontend. Their text content is primarily frontend-defined.
- The public catalog calls the shared products API with platform=orchardgrowers. The client filters out raw materials, grower/eFruitMandi-created records, grade lots, and in-auction products. Product reads are therefore shared with the backend but scoped for the Orchard storefront.
- Product cards can add items to the browser-local cart stored under orchardCart. Cart state is not a server cart.
- Login and registration use the shared auth API with the orchardgrowers platform tag. Profile, orders, addresses, saved items, settings, and help pages display a login-required state when the frontend finds no signed-in user.
- Checkout is not blocked by a frontend login guard, and the backend checkout route uses optional authentication. The backend rechecks active products and available quantities, creates an Order, and decrements stock. The UI offers Cashfree and cash-on-delivery paths; provider and courier operation depends on backend configuration and is not verified here.
- Invoice retrieval calls an authenticated order API. The tracking page calls the order tracking summary endpoint, which currently has no authentication middleware in the backend route and returns invoice/tracking/status fields by order ID. Treat any live exposure as unverified.

Catalog loading shows a loading state and then “No products available yet” for both an empty result and a caught API failure; the current page therefore does not distinguish those cases. The API origin falls back to a source-defined default, but that does not confirm the host is available or deployed.

## Main routes and APIs

| Frontend route | API/data flow |
| --- | --- |
| / and /products | GET /api/products?platform=orchardgrowers → product controller → Product records |
| /login | Shared OTP/register/login endpoints → auth controller → User |
| /cart and /checkout | Browser-local cart → POST /api/orders/checkout → order route → Product and Order |
| /account/orders and /invoice/:id | Protected order listing/invoice APIs → order route → Order |
| /tracking/:id | GET /api/orders/:id/tracking → order route → Order tracking fields |
| /ourservices/* and information routes | Frontend-defined service and static information components |

The frontend Axios client reads VITE_API_BASE_URL or VITE_API_URL and appends /api when needed. File URL names include VITE_FILE_BASE_URL and VITE_FILE_URL. A source fallback API origin exists, but configured values and production availability are not established by this repository.

## Local scripts

Commands from this app's package manifest:

- npm run dev: start Vite development server.
- npm run build: run TypeScript compilation and Vite build.
- npm start or npm run preview: serve the built app with Vite preview.
- npm run lint: lint TypeScript/TSX source.
- npm test: run the Vitest command.

The repository includes a Vercel SPA rewrite, but actual hosting, payment enablement, catalog contents, and live API behavior are unverified.
