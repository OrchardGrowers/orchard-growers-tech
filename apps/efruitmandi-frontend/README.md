# eFruitMandi Frontend

This React 18 and Vite app provides the eFruitMandi marketplace UI. Its route tree is in [src/App.js](src/App.js); API requests use the shared Axios client in [src/services/api.js](src/services/api.js).

## Main journeys and access

| Area | Behavior in source |
| --- | --- |
| Public discovery | Home, auctions, lot details, search, fruit discovery, grower/buyer directories and profiles, mandi rates, and editorial pages are routed in the app. Public listings and profiles come from backend APIs; guides and blog articles are frontend content. |
| Growers | Registration/login is available through OTP/auth APIs. Growers can maintain profiles, submit KYC, and create lots. Product creation is authenticated and passes grower listing authorization; KYC eligibility is checked for deal actions. |
| Buyers | Buyers can browse public lots and submit or manage offers through protected buyer APIs. Accepting an offer is a grower action. |
| Drivers and delivery | Delivery screens are behind a frontend token check. Delivery actions and tracking use role/ownership-protected backend routes. The separate order tracking summary endpoint is described in the Orchard README because it is also used by that app. |

Public APIs include product/auction reads, search, public profile discovery, and rates. Profile, KYC, listing, offer, order, and delivery operations use authenticated endpoints where defined by the backend. The server models user profile roles as grower, buyer, and driver; visibility is not inferred just from a frontend route.

Product and auction visibility is decided by the backend's shared public-lot access and lifecycle services. Deleted lots are excluded; historical lot records may remain public. Auction end, cancellation, expiry, and completed-order rules are applied separately. See [product routes](../backend/routes/productRoutes.js), [public lot access](../backend/services/publicLotAccessService.js), and [deal lifecycle](../backend/services/dealLifecycleService.js).

## Content and SEO

Editorial pages such as the Apple grower guide are defined in frontend data and rendered by the blog/SEO page components. The current source tree routes the Apple marketplace hub at /fruit-growers/apple and the Avocado fruit hub at /fruits/avocado; /blog/fruit-growers/apple remains a distinct article route. The hub uses public product, fruit-discovery, and mandi-rate APIs, with content rendered only when data is available.

Route metadata is handled by the SEO component and page props. Vercel config routes selected SEO paths through api/public-page.js, serves prerendered pages where configured, redirects the legacy avocado fruit-lots path, and rewrites /sitemap.xml to the backend. The backend sitemap is assembled from configured public routes and eligible public data. See [SEO component](src/components/SEO.jsx), [Vercel config](vercel.json), [public-page handler](api/public-page.js), [prerender script](scripts/prerender-seo.cjs), and [backend sitemap route](../backend/routes/sitemapRoutes.js).

The postbuild prerender step fetches the backend sitemap and public data. The SEO validation script also makes HTTP requests to the configured site endpoints. Domain strings in source/config do not prove that a particular build or domain is live.

## Local scripts and API configuration

Scripts from this app's package manifest:

- npm run dev or npm start: run Vite in development mode.
- npm run build: build with Vite, then run the postbuild prerender step.
- npm run preview: serve the built app with Vite preview.
- npm run test:fruit-search: run the fruit-search ranking script.
- npm run test:seo: run the local SEO indexing tests.
- npm run validate:seo: request hosted site, robots, sitemap, and route URLs; this is not an offline check.
- npm test is a placeholder that reports no tests are configured for the general frontend test command.

The API client reads VITE_API_BASE_URL, REACT_APP_API_BASE_URL, VITE_API_URL, or REACT_APP_API_URL. File and socket URL names include VITE_FILE_BASE_URL, REACT_APP_FILE_BASE_URL, VITE_SOCKET_URL, and REACT_APP_SOCKET_URL. Set values in the deployment environment; this README intentionally contains no values.

Vercel configuration is present in the repository, but deployment status, current response headers/statuses, API availability, production data, and enabled third-party integrations are unverified.
