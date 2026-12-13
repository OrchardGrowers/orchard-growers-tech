# Admin Panel

This React 18 and Vite app is a unified internal operations UI for Orchard Growers and eFruitMandi. The route/tab map, authentication state, role permissions, and panel rendering are currently concentrated in [src/App.tsx](src/App.tsx).

## Authentication and role access

The app has OTP-assisted admin sign-in and password flows. The frontend stores an admin token and applies a role-based tab map; the backend independently requires authentication, an active admin account, and authorized roles for data operations. Frontend tab hiding is not the backend permission boundary.

The code defines SUPER_ADMIN, ADMIN, UNIT_MANAGER, INVENTORY_MANAGER, SALES_EXECUTIVE, PURCHASE_MANAGER, FINANCE_MANAGER, VERIFICATION_OFFICER, SUPPORT_EXECUTIVE, VIEWER, and EMPLOYEE roles. Backend route policies further distinguish read, write, verification, settings, and admin-management permissions. Admin login/signup/OTP/reset endpoints are public authentication actions; operational endpoints use admin middleware.

The controller reads MASTER_ADMIN_EMAIL and MASTER_ADMIN_PASSWORD for a master-login path. The backend admin seed service reads ADMIN_SEED_EMAIL, ADMIN_SEED_ROLE, ADMIN_SEED_CLASS, and ADMIN_SEED_STATUS. These are names only; no values belong in this README. The panel API client reads VITE_API_BASE_URL or VITE_API_URL. The frontend reports an unconfigured API URL when neither resolves to a usable API base.

## Operational modules and implementation status

Server-backed routes and panels include user/profile management, KYC and OG verification, product management, eFruit lots, quotations, orders, mandi commodities/rates, ERP records, logistics, Business Mail, career applications, Orchard AI lead routes, and OG Agent tools. Backend admin routes enforce permissions; see [admin routes](../backend/routes/adminRoutes.js), [logistics routes](../backend/routes/logisticsRoutes.js), and [OG Agent routes](../backend/routes/ogAgentRoutes.js).

The panel is mixed-status rather than a single complete ERP:

- Several views combine a ModulePlanPanel with a working data panel, including lots, quotes, and mandi commodities.
- Some tabs render plan panels without a corresponding operational view in the current tab switch, including staff users, customers, eFruit settings, system settings, and download app.
- Orchard units are stored in browser localStorage under orchard_units. The panel's Orchard invoice flow stores invoice records under orchard_invoices and describes them as saved locally. These records are browser-local, not shared backend records.
- Business Mail, careers, logistics, KYC, and other server-backed screens still depend on API configuration, role permissions, and external integration setup. Their production availability is not implied by the UI.

The panel includes Vercel SPA rewrite configuration. A hosting domain, deployed revision, external mail/payment provider availability, and live admin permissions cannot be confirmed from this repository.

## Local scripts

Commands from this app's package manifest:

- npm run dev: start Vite development server.
- npm run build: run TypeScript compilation and Vite build.
- npm start or npm run preview: serve the built panel with Vite preview.
- npm run lint: lint TypeScript/TSX source.
- npm test: run the Vitest command.

## OGMP personnel classes and permissions

OGMP stores personnel category separately from the operational role or department. The category controls assignment authority; an employee's role controls the modules used for their work.

### Admin classes

- **Class I Admins:** Founders. They can manage OGMP accounts across all classes, assign Admins and Employees in any class, approve or reject new accounts, and permanently delete other active profiles. An operator cannot delete their own account.
- **Class II Admins:** Co-founders, investors, and Board of Directors. They can assign Class III Admins and Employees in any employee class. They cannot assign or manage Class I or Class II Admin accounts, and cannot permanently delete profiles.
- **Class III Admins:** Senior employees and policy makers. They can assign Class III Admins and Employees in any employee class, and manage employee accounts. They cannot manage Class III Admin peers or permanently delete profiles.

Only Class I Admins approve or reject new accounts. Higher classes may restore access for lower classes: Class II may restore Class III Admins and Employees; Class III may restore Employees. Class I may restore any class. Suspension and termination remain reversible status changes; permanent profile deletion is restricted to Class I Admins.

### Employee classes

- **Class I Employees:** Employees responsible for a particular unit or branch.
- **Class II Employees:** Permanent staff working under Class I Employees.
- **Class III Employees:** Temporary or daily-wage staff working under Class I or Class II Employees.

Employees cannot assign Admin or Employee accounts. Their operational role determines their available work modules. Unit or branch-specific data access, including scoping a unit head to that branch's Inventory and Billing records, is planned for a later phase.

### Module access boundary

The panel can display the full OGMP navigation to Admin classes, while a small number of separately protected integrations retain their own API authorization rules. The OG Agent developer area remains governed by its dedicated permissions.
