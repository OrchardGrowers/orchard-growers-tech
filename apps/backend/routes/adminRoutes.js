import express from "express";
import multer from "multer";
import Admin from "../models/Admin.js";
import DealSettings from "../models/DealSettings.js";
import FruitCategory, { normalizeCommodityName } from "../models/FruitCategory.js";
import Quotation from "../models/Quotation.js";
import { COMMISSION_VERSION } from "../config/commission.js";
import {
  createAdmin,
  activateAdmin,
  approveAdmin,
  createProductByAdmin,
  deleteAdmin,
  deleteProductByAdmin,
  deleteUserByAdmin,
  featureUserProfileByAdmin,
  getAdminAnalytics,
  listAdmins,
  listProductsByAdmin,
  listEfruitMandiLotsReadOnly,
  listUsers,
  listVerificationRequests,
  listKycRequests,
  previewAdminDocument,
  getKycRequestByAdmin,
  listOrders,
  loginAdmin,
  requestAdminPasswordReset,
  changeAdminClass,
  rejectAdmin,
  resetAdminPassword,
  resetManagedAdminPassword,
  reviewKycRequest,
  reviewVerificationRequest,
  sendAdminOtp,
  setUserStatusByAdmin,
  signupAdmin,
  suspendAdmin,
  terminateAdmin,
  updateAdmin,
  updateOwnAdminProfile,
  updateOrderLogistics,
  updateKycStatusByAdmin,
  updateKycRequestByAdmin,
  updateProductByAdmin,
  updateUserByAdmin,
  updateVerificationRequestByAdmin,
  uploadProductImagesByAdmin,
  verifyAdminOtp,
} from "../controllers/adminController.js";
import protect, { authorize } from "../middleware/authMiddleware.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import {
  createShipmentFromEfruitMandiOrder,
  getEfruitMandiOrderForAdmin,
  listEfruitMandiOrdersForAdmin,
} from "../controllers/logisticsController.js";
import {
  DEFAULT_DRIVER_CHARGE_SLABS,
  mergeDealSettings,
} from "../services/dealCalculationService.js";
import { syncCommodityMaster } from "../services/mandiRateService.js";
import adminBusinessMailRoutes from "./adminBusinessMailRoutes.js";
import adminCareerApplicationsRoutes from "./adminCareerApplicationsRoutes.js";
import {
  getAdminErpDashboard,
  listAdminErpAuditEvents,
  listAdminChatbotSupportInbox,
  listAdminErpCommissions,
  listAdminErpDocuments,
  listAdminErpLedgerEntries,
  listAdminErpNotificationLogs,
  listAdminErpPayments,
  listAdminErpRefunds,
  listAdminErpSettlements,
  listAdminErpSupportTickets,
} from "../controllers/adminErpController.js";
import { getUserVerificationFeedbackByAdmin } from "../controllers/notificationController.js";
import {
  addAdminChatbotReply,
  getAdminChatSupportPresence,
  getAdminChatbotConversation,
  updateAdminChatbotTicketStatus,
  updateAdminChatSupportPresence,
} from "../controllers/chatbotSupportController.js";

const router = express.Router();
const wrapAsync = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
const ADMIN_CLASS_BY_ROLE = {
  SUPER_ADMIN: "CLASS_I",
  ADMIN: "CLASS_I",
  UNIT_MANAGER: "CLASS_II",
  INVENTORY_MANAGER: "CLASS_II",
  SALES_EXECUTIVE: "CLASS_III",
  PURCHASE_MANAGER: "CLASS_II",
  FINANCE_MANAGER: "CLASS_II",
  VERIFICATION_OFFICER: "CLASS_II",
  SUPPORT_EXECUTIVE: "CLASS_III",
  VIEWER: "CLASS_III",
  EMPLOYEE: "CLASS_III",
};
const ADMIN_CLASS_BY_EMAIL = new Map([
  ...["pawann@orchardgrowers.in", "founder@orchardgrowers.in", "adminho@orchardgrowers.in", "komal@orchardgrowers.in"].map((email) => [email, "CLASS_I"]),
  ...["testadminclassii@orchardgrowers.in", "hr.ho@orchardgrowers.in", "invest@orchardgrowers.in", "careers@orchardgrowers.in", "grievance@orchardgrowers.in"].map((email) => [email, "CLASS_II"]),
  ...["testadminclassiii@orchardgrowers.in", "sales.ffccbb@orchardgrowers.in"].map((email) => [email, "CLASS_III"]),
]);
const getAdminClass = (admin) => admin?.adminClass || ADMIN_CLASS_BY_EMAIL.get(String(admin?.email || "").trim().toLowerCase()) || ADMIN_CLASS_BY_ROLE[admin?.role] || "";
const getAdminAccountType = (admin) => {
  if (admin?.role === "EMPLOYEE") return "EMPLOYEE";
  const storedType = String(admin?.accountType || "").trim().toUpperCase();
  if (storedType === "ADMIN" || storedType === "EMPLOYEE") return storedType;
  const email = String(admin?.email || "").trim().toLowerCase();
  return ["ADMIN", "SUPER_ADMIN"].includes(admin?.role) || ADMIN_CLASS_BY_EMAIL.has(email) ? "ADMIN" : "EMPLOYEE";
};
const adminOtpLimiter = createRateLimiter({
  keyPrefix: "admin-otp",
  windowMs: 10 * 60 * 1000,
  lockMs: 15 * 60 * 1000,
  max: 3,
  message: "Too many OTP requests. Please try again later.",
});
const adminOtpVerifyLimiter = createRateLimiter({
  keyPrefix: "admin-otp-verify",
  windowMs: 15 * 60 * 1000,
  lockMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many OTP requests. Please try again later.",
});

export const ensureActiveAdmin = async (req, res, next) => {
  const admin = await Admin.findById(req.user.id).select("_id name email status role adminClass accountType canManageClassIII ogmpPermissions");

  const validClasses = new Set(["CLASS_I", "CLASS_II", "CLASS_III"]);
  const adminClass = getAdminClass(admin);

  if (!admin || admin.status !== "ACTIVE" || !ADMIN_ACCESS_ROLES.includes(admin.role) || !validClasses.has(adminClass)) {
    return res.status(403).json({ msg: "Admin account is not active" });
  }

  req.admin = admin;
  next();
};
const ADMIN_ACCESS_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "UNIT_MANAGER",
  "INVENTORY_MANAGER",
  "SALES_EXECUTIVE",
  "PURCHASE_MANAGER",
  "FINANCE_MANAGER",
  "VERIFICATION_OFFICER",
  "SUPPORT_EXECUTIVE",
  "VIEWER",
  "EMPLOYEE",
];
const ANALYTICS_ROLES = ADMIN_ACCESS_ROLES;
const USER_READ_ROLES = ADMIN_ACCESS_ROLES;
const USER_WRITE_ROLES = ["SUPER_ADMIN", "ADMIN", "VERIFICATION_OFFICER", "SUPPORT_EXECUTIVE", "EMPLOYEE"];
const PRODUCT_READ_ROLES = ADMIN_ACCESS_ROLES;
const PRODUCT_WRITE_ROLES = ["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "EMPLOYEE"];
const ORDER_READ_ROLES = ADMIN_ACCESS_ROLES;
const SETTINGS_WRITE_ROLES = ["SUPER_ADMIN", "ADMIN", "FINANCE_MANAGER"];
const VERIFICATION_READ_ROLES = ADMIN_ACCESS_ROLES;
const VERIFICATION_WRITE_ROLES = ["SUPER_ADMIN", "ADMIN", "VERIFICATION_OFFICER", "EMPLOYEE"];
const ERP_READ_ROLES = ADMIN_ACCESS_ROLES;
const SUPPORT_CHAT_ROLES = ["SUPER_ADMIN", "ADMIN", "SUPPORT_EXECUTIVE"];
const OGMP_API_PERMISSION_RULES = [
  { methods: ["GET"], path: /^\/analytics$/, any: ["menu:orchard:dashboard", "menu:efruitmandi:dashboard"] },
  { methods: ["GET"], path: /^\/products$/, any: ["menu:orchard:inventory", "menu:orchard:master:add-product", "menu:orchard:master:add-raw-material", "menu:orchard:inventory:current-stock", "menu:orchard:billing:new-invoice", "menu:orchard:inventory:purchase-entry"] },
  { methods: ["GET"], path: /^\/efruitmandi\/produce-lots$/, any: ["menu:efruitmandi:produce-lots"] },
  { methods: ["POST"], path: /^\/product-images$/, any: ["menu:orchard:master:add-product", "menu:orchard:master:add-raw-material"] },
  { methods: ["POST"], path: /^\/products$/, any: ["menu:orchard:master:add-product", "menu:orchard:master:add-raw-material"] },
  { methods: ["PATCH"], path: /^\/products\/[^/]+$/, any: ["menu:orchard:master:add-product", "menu:orchard:master:add-raw-material", "menu:orchard:inventory:current-stock"] },
  { methods: ["DELETE"], path: /^\/products\/[^/]+$/, any: ["menu:orchard:inventory"] },
  { methods: ["GET"], path: /^\/admins$/, any: ["menu:usermanagement:human-resources"] },
  { methods: ["POST"], path: /^\/admins$/, any: ["menu:usermanagement:human-resources:assign-admin-employee"] },
  { methods: ["PATCH", "DELETE"], path: /^\/admins\//, any: ["menu:usermanagement:human-resources"] },
  { methods: ["GET"], path: /^\/users(?:\/|$)/, any: ["menu:usermanagement:customers", "menu:usermanagement:sellers-growers-farmers", "menu:usermanagement:buyers", "menu:usermanagement:suspended-users", "menu:efruitmandi:users"] },
  { methods: ["PATCH", "POST", "DELETE"], path: /^\/users\//, any: ["menu:usermanagement:customers", "menu:usermanagement:sellers-growers-farmers", "menu:usermanagement:buyers", "menu:usermanagement:suspended-users", "menu:efruitmandi:users"] },
  { methods: ["GET"], path: /^\/verification-requests$/, any: ["menu:efruitmandi:og-verified"] },
  { methods: ["PATCH", "POST"], path: /^\/verification-requests\//, any: ["menu:efruitmandi:og-verified"] },
  { methods: ["GET"], path: /^\/(?:kyc|kyc-requests)(?:\/|$)/, any: ["menu:efruitmandi:kyc-verification"] },
  { methods: ["PATCH", "POST"], path: /^\/kyc/, any: ["menu:efruitmandi:kyc-verification"] },
  { methods: ["GET"], path: /^\/files\/preview$/, any: ["menu:efruitmandi:kyc-verification", "menu:efruitmandi:og-verified"] },
  { methods: ["GET"], path: /^\/orders$/, any: ["menu:orchard:logistics-control", "menu:efruitmandi:deals", "menu:efruitmandi:invoices-chalan", "menu:efruitmandi:transactions", "menu:efruitmandi:analytics"] },
  { methods: ["PATCH"], path: /^\/orders\//, any: ["menu:orchard:logistics-control"] },
  { methods: ["GET"], path: /^\/quotes$/, any: ["menu:efruitmandi:offers", "menu:efruitmandi:deals"] },
  { methods: ["GET"], path: /^\/deal-settings$/, any: ["menu:efruitmandi:settings"] },
  { methods: ["PATCH"], path: /^\/deal-settings$/, any: ["menu:efruitmandi:settings"] },
  { methods: ["GET"], path: /^\/mandi-commodities$/, any: ["menu:efruitmandi:settings:mandi-commodities"] },
  { methods: ["POST"], path: /^\/mandi-commodities(?:\/sync)?$/, any: ["menu:efruitmandi:settings:mandi-commodities"] },
  { methods: ["PATCH"], path: /^\/mandi-commodities\//, any: ["menu:efruitmandi:settings:mandi-commodities"] },
  { methods: ["GET"], path: /^\/efruitmandi\/orders(?:\/|$)/, any: ["menu:efruitmandi:deals", "menu:efruitmandi:invoices-chalan", "menu:orchard:logistics-control:efruitmandi"] },
  { methods: ["POST"], path: /^\/efruitmandi\/orders\//, any: ["menu:orchard:logistics-control:efruitmandi"] },
  { methods: ["GET"], path: /^\/erp\/dashboard$/, any: ["menu:efruitmandi:dashboard"] },
  { methods: ["GET"], path: /^\/erp\/(?:payments|settlements|commission-ledger|accounting\/ledger)$/, any: ["menu:efruitmandi:transactions", "menu:efruitmandi:analytics"] },
  { methods: ["GET"], path: /^\/erp\/documents$/, any: ["menu:efruitmandi:invoices-chalan"] },
  { methods: ["GET"], path: /^\/erp\/audit\/events$/, any: ["menu:system:system-settings"] },
  { methods: ["GET"], path: /^\/erp\/notifications$/, any: ["menu:notifications:notifications"] },
  { methods: ["GET"], path: /^\/erp\/support\//, any: ["menu:efruitmandi:support-disputes"] },
  { methods: ["POST", "PATCH"], path: /^\/erp\/support\//, any: ["menu:efruitmandi:support-disputes"] },
  { methods: ["GET"], path: /^\/erp\/refunds$/, any: ["menu:efruitmandi:support-disputes"] },
  { methods: ["GET"], path: /^\/business-mail\/(?:status|sender-profiles)$/, any: ["menu:businessmail:business-mail:new-message", "menu:businessmail:business-mail:compose", "menu:businessmail:business-mail:identity-settings", "menu:businessmail:business-mail:efruitmandi", "menu:businessmail:business-mail:orchard-growers"] },
  { methods: ["POST"], path: /^\/business-mail\/(?:preview|send)$/, any: ["menu:businessmail:business-mail:new-message", "menu:businessmail:business-mail:compose"] },
  { methods: ["GET"], path: /^\/business-mail\/logs(?:\/[^/]+)?$/, any: ["menu:businessmail:business-mail:activity", "menu:businessmail:business-mail:sent", "menu:businessmail:business-mail:failed"] },
  { methods: ["GET", "POST", "PATCH", "DELETE"], path: /^\/career-applications(?:\/|$)/, any: ["menu:businessmail:career-applications"] },
];
const hasAssignedOgmpPermission = (permissions, requiredPermission) => {
  const granted = new Set(Array.isArray(permissions) ? permissions : []);
  let candidate = requiredPermission;
  while (candidate) {
    if (granted.has(candidate)) return true;
    const parentSeparator = candidate.lastIndexOf(":");
    if (parentSeparator < 0) break;
    candidate = candidate.slice(0, parentSeparator);
  }
  return false;
};
const getConfiguredOgmpPermissionRule = (req) => {
  const basePath = String(req.baseUrl || "").replace(/^.*\/admin/i, "");
  const routePaths = [req.path, `${basePath}${req.path}`].filter(Boolean);
  return OGMP_API_PERMISSION_RULES.find((entry) =>
    entry.methods.includes(req.method) && routePaths.some((routePath) => entry.path.test(routePath))
  );
};
const hasConfiguredOgmpMenuAccess = (req) => {
  const admin = req.admin;
  if (getAdminAccountType(admin) !== "EMPLOYEE" || !Array.isArray(admin?.ogmpPermissions)) return false;
  const rule = getConfiguredOgmpPermissionRule(req);
  return Boolean(rule && rule.any.some((permission) => hasAssignedOgmpPermission(admin.ogmpPermissions, permission)));
};
const requireConfiguredOgmpMenuPermission = (req, res, next) => {
  const admin = req.admin;
  if (getAdminAccountType(admin) !== "EMPLOYEE" || !Array.isArray(admin?.ogmpPermissions)) return next();
  const basePath = String(req.baseUrl || "").replace(/^.*\/admin/i, "");
  const routePaths = [req.path, `${basePath}${req.path}`].filter(Boolean);
  if (routePaths.includes("/profile")) return next();
  if (hasConfiguredOgmpMenuAccess(req)) return next();
  return res.status(403).json({ msg: "This OGMP menu has not been assigned to your account" });
};
const requireRoles = (...roles) => {
  const roleGuard = authorize(...roles);
  return (req, res, next) => {
    const isClassAdmin = getAdminAccountType(req.admin) === "ADMIN" &&
      ["CLASS_I", "CLASS_II", "CLASS_III"].includes(getAdminClass(req.admin));
    if (isClassAdmin) return next();
    if (hasConfiguredOgmpMenuAccess(req)) return next();
    return roleGuard(req, res, next);
  };
};
const requireClassIAdmin = (req, res, next) => {
  if (getAdminClass(req.admin) !== "CLASS_I" || getAdminAccountType(req.admin) !== "ADMIN") {
    return res.status(403).json({ msg: "Only Class I Admins can delete records" });
  }
  return next();
};
const ADMIN_PRODUCT_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const adminOnly = [
  protect,
  authorize(...ADMIN_ACCESS_ROLES),
  wrapAsync(ensureActiveAdmin),
  requireConfiguredOgmpMenuPermission,
];
const adminProductImageUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (ADMIN_PRODUCT_IMAGE_MIME_TYPES.has(file.mimetype)) return cb(null, true);
    const error = new Error("Only JPG, PNG, or WebP product image uploads are allowed");
    error.statusCode = 400;
    return cb(error);
  },
  limits: {
    files: 10,
    fileSize: 8 * 1024 * 1024,
  },
});
const adminProfileImageUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (ADMIN_PRODUCT_IMAGE_MIME_TYPES.has(file.mimetype)) return cb(null, true);
    const error = new Error("Only JPG, PNG, or WebP profile images are allowed");
    error.statusCode = 400;
    return cb(error);
  },
  limits: { files: 1, fileSize: 5 * 1024 * 1024 },
});

const cleanText = (value = "") => String(value || "").replace(/\s+/g, " ").trim();
const cleanAliases = (value) => {
  if (Array.isArray(value)) return value.map(cleanText).filter(Boolean);
  return String(value || "")
    .split(",")
    .map(cleanText)
    .filter(Boolean);
};

const normalizeMandiCategory = (value, isFruit) => {
  const category = cleanText(value).toLowerCase();
  if (category === "fruit" || isFruit === true) return "fruit";
  if (category === "non-fruit" || category === "non_fruit" || isFruit === false) return "non-fruit";
  return "uncategorized";
};

router.post("/login", wrapAsync(loginAdmin));
router.post("/signup", wrapAsync(signupAdmin));
router.post("/send-otp", adminOtpLimiter, wrapAsync(sendAdminOtp));
router.post("/verify-otp", adminOtpVerifyLimiter, wrapAsync(verifyAdminOtp));
router.post("/forgot-password", wrapAsync(requestAdminPasswordReset));
router.post("/reset-password", wrapAsync(resetAdminPassword));

router.patch("/profile", ...adminOnly, adminProfileImageUpload.single("profileImage"), wrapAsync(updateOwnAdminProfile));
router.use("/business-mail", ...adminOnly, adminBusinessMailRoutes);
router.use("/career-applications", ...adminOnly, adminCareerApplicationsRoutes);

router.get("/analytics", ...adminOnly, requireRoles(...ANALYTICS_ROLES), wrapAsync(getAdminAnalytics));
router.get("/erp/dashboard", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(getAdminErpDashboard));
router.get("/erp/payments", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpPayments));
router.get("/erp/settlements", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpSettlements));
router.get("/erp/commission-ledger", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpCommissions));
router.get("/erp/documents", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpDocuments));
router.get("/erp/accounting/ledger", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpLedgerEntries));
router.get("/erp/audit/events", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpAuditEvents));
router.get("/erp/notifications", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpNotificationLogs));
router.get("/erp/support/tickets", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpSupportTickets));
router.get("/erp/support/presence", ...adminOnly, requireRoles(...SUPPORT_CHAT_ROLES), wrapAsync(getAdminChatSupportPresence));
router.patch("/erp/support/presence", ...adminOnly, requireRoles(...SUPPORT_CHAT_ROLES), wrapAsync(updateAdminChatSupportPresence));
router.get("/erp/support/chatbot-inbox", ...adminOnly, requireRoles(...SUPPORT_CHAT_ROLES), wrapAsync(listAdminChatbotSupportInbox));
router.get("/erp/support/tickets/:ticketNumber/conversation", ...adminOnly, requireRoles(...SUPPORT_CHAT_ROLES), wrapAsync(getAdminChatbotConversation));
router.post("/erp/support/tickets/:ticketNumber/messages", ...adminOnly, requireRoles(...SUPPORT_CHAT_ROLES), wrapAsync(addAdminChatbotReply));
router.patch("/erp/support/tickets/:ticketNumber/status", ...adminOnly, requireRoles(...SUPPORT_CHAT_ROLES), wrapAsync(updateAdminChatbotTicketStatus));
router.get("/erp/refunds", ...adminOnly, requireRoles(...ERP_READ_ROLES), wrapAsync(listAdminErpRefunds));

router.get("/admins", ...adminOnly, wrapAsync(listAdmins));
router.post("/admins", ...adminOnly, wrapAsync(createAdmin));
router.patch("/admins/:id", ...adminOnly, wrapAsync(updateAdmin));
router.patch("/admins/:id/status", ...adminOnly, wrapAsync(terminateAdmin));
router.patch("/admins/:id/approve", ...adminOnly, wrapAsync(approveAdmin));
router.patch("/admins/:id/reject", ...adminOnly, wrapAsync(rejectAdmin));
router.patch("/admins/:id/suspend", ...adminOnly, wrapAsync(suspendAdmin));
router.patch("/admins/:id/activate", ...adminOnly, wrapAsync(activateAdmin));
router.patch("/admins/:id/class", ...adminOnly, wrapAsync(changeAdminClass));
router.patch("/admins/:id/reset-password", ...adminOnly, wrapAsync(resetManagedAdminPassword));
router.delete("/admins/:id", ...adminOnly, requireClassIAdmin, wrapAsync(deleteAdmin));

router.get("/users", ...adminOnly, requireRoles(...USER_READ_ROLES), wrapAsync(listUsers));
router.patch("/users/:id", ...adminOnly, requireRoles(...USER_WRITE_ROLES), wrapAsync(updateUserByAdmin));
router.post("/users/:id/feature-profile", ...adminOnly, requireRoles(...USER_WRITE_ROLES), wrapAsync(featureUserProfileByAdmin));
router.patch("/users/:id/status", ...adminOnly, requireRoles(...USER_WRITE_ROLES), wrapAsync(setUserStatusByAdmin));
router.get("/users/:id/verification-feedback", ...adminOnly, requireRoles(...VERIFICATION_READ_ROLES), wrapAsync(getUserVerificationFeedbackByAdmin));
router.delete("/users/:id", ...adminOnly, requireClassIAdmin, wrapAsync(deleteUserByAdmin));

router.get("/products", ...adminOnly, requireRoles(...PRODUCT_READ_ROLES), wrapAsync(listProductsByAdmin));
router.get("/efruitmandi/produce-lots", ...adminOnly, requireRoles(...PRODUCT_READ_ROLES), wrapAsync(listEfruitMandiLotsReadOnly));
router.post("/product-images", ...adminOnly, requireRoles(...PRODUCT_WRITE_ROLES), adminProductImageUpload.array("images", 10), wrapAsync(uploadProductImagesByAdmin));
router.post("/products", ...adminOnly, requireRoles(...PRODUCT_WRITE_ROLES), adminProductImageUpload.array("images", 10), wrapAsync(createProductByAdmin));
router.patch("/products/:id", ...adminOnly, requireRoles(...PRODUCT_WRITE_ROLES), wrapAsync(updateProductByAdmin));
router.delete("/products/:id", ...adminOnly, requireClassIAdmin, wrapAsync(deleteProductByAdmin));

router.get("/verification-requests", ...adminOnly, requireRoles(...VERIFICATION_READ_ROLES), wrapAsync(listVerificationRequests));
router.patch("/verification-requests/:id", ...adminOnly, requireRoles(...VERIFICATION_WRITE_ROLES), wrapAsync(updateVerificationRequestByAdmin));
router.post("/verification-requests/:id/review", ...adminOnly, requireRoles(...VERIFICATION_WRITE_ROLES), wrapAsync(reviewVerificationRequest));
router.get("/kyc-requests", ...adminOnly, requireRoles(...VERIFICATION_READ_ROLES), wrapAsync(listKycRequests));
router.get("/files/preview", ...adminOnly, requireRoles(...VERIFICATION_READ_ROLES), wrapAsync(previewAdminDocument));
router.patch("/kyc-requests/:userId", ...adminOnly, requireRoles(...VERIFICATION_WRITE_ROLES), wrapAsync(updateKycRequestByAdmin));
router.post("/kyc-requests/:userId/review", ...adminOnly, requireRoles(...VERIFICATION_WRITE_ROLES), wrapAsync(reviewKycRequest));
router.get("/kyc", ...adminOnly, requireRoles(...VERIFICATION_READ_ROLES), wrapAsync(listKycRequests));
router.get("/kyc/:id", ...adminOnly, requireRoles(...VERIFICATION_READ_ROLES), wrapAsync(getKycRequestByAdmin));
router.patch("/kyc/:id/status", ...adminOnly, requireRoles(...VERIFICATION_WRITE_ROLES), wrapAsync(updateKycStatusByAdmin));
router.get("/orders", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(listOrders));
router.patch("/orders/:id/logistics", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(updateOrderLogistics));
router.get("/quotes", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(async (req, res) => {
  const quotes = await Quotation.find()
    .populate("lot", "title fruitName quantity status acceptedQuoteId acceptedBuyerId finalPrice finalDealValue")
    .populate("buyer", "name businessName buyerContactPerson phone")
    .populate("grower", "name orchardName businessName phone")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  res.json({
    success: true,
    quotes: quotes.map((quote) => ({
      _id: quote._id,
      lotId: quote.lot?._id || quote.lot,
      buyerId: quote.buyer?._id || quote.buyer,
      growerId: quote.grower?._id || quote.grower,
      lotTitle: quote.lotTitle || quote.lot?.title || quote.lot?.fruitName || "Fruit Lot",
      fruitType: quote.fruitType || quote.lot?.fruitName || "",
      lotQuantity: quote.lotQuantity || quote.lot?.quantity || 0,
      buyerName: quote.buyerName || quote.buyer?.businessName || quote.buyer?.buyerContactPerson || quote.buyer?.name || "Buyer",
      buyerPhone: quote.buyerPhone || quote.buyer?.phone || "",
      growerName: quote.growerName || quote.grower?.orchardName || quote.grower?.businessName || quote.grower?.name || "Grower",
      quotedPrice: quote.quotedPrice || quote.grades?.[0]?.price || 0,
      quotedTotalValue: quote.quotedTotalValue || quote.dealAmount || 0,
      baseDealAmount: quote.baseDealAmount || quote.dealAmount || 0,
      buyerPayable: quote.buyerPayable || quote.dealAmount || 0,
      buyerPayableThroughPlatform: quote.buyerPayableThroughPlatform || quote.buyerPayable || quote.dealAmount || 0,
      sellerReceivable: quote.sellerReceivable || quote.growerReceivable || 0,
      growerReceivable: quote.growerReceivable || quote.sellerReceivable || 0,
      commissionAmount: quote.commissionAmount || 0,
      platformServiceFee: quote.platformServiceFee || quote.commissionAmount || 0,
      platformRevenue: quote.platformServiceFee || quote.commissionAmount || 0,
      commissionPercent: quote.commissionPercent || 0,
      labourAmount: quote.labourAmount || 0,
      labourChargePerUnit: quote.labourChargePerUnit || 0,
      logisticsAmount: quote.logisticsAmount || quote.driverCharge || 0,
      totalCharges: quote.totalCharges || 0,
      totalUnits: quote.totalUnits || 0,
      chargePerUnit: quote.chargePerUnit || 0,
      logisticsChargePerUnit: quote.logisticsChargePerUnit || 0,
      grades: quote.grades || [],
      status: String(quote.status || "pending").toLowerCase().replace("submitted", "pending").replace("expired", "closed"),
      settlementStatus: String(quote.status || "pending").toLowerCase().replace("submitted", "pending").replace("expired", "closed"),
      acceptedAt: quote.acceptedAt,
      rejectedAt: quote.rejectedAt,
      createdAt: quote.createdAt,
      updatedAt: quote.updatedAt,
      lotStatus: quote.lot?.status,
    })),
  });
}));

router.get("/deal-settings", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(async (req, res) => {
  const settings = await DealSettings.findOne({ key: "default" }).lean();
  res.json({
    key: "default",
    ...mergeDealSettings(settings || {}),
    updatedAt: settings?.updatedAt,
  });
}));

router.patch("/deal-settings", ...adminOnly, requireRoles(...SETTINGS_WRITE_ROLES), wrapAsync(async (req, res) => {
  const currentSettings = mergeDealSettings((await DealSettings.findOne({ key: "default" }).lean()) || {});
  const commissionPercent =
    req.body.commissionPercent === undefined
      ? currentSettings.commissionPercent
      : Number(req.body.commissionPercent);
  const driverChargeSlabs = Array.isArray(req.body.driverChargeSlabs)
    ? req.body.driverChargeSlabs
    : currentSettings.driverChargeSlabs || DEFAULT_DRIVER_CHARGE_SLABS;
  const labourAmount =
    req.body.labourAmount === undefined
      ? currentSettings.labourAmount
      : Number(req.body.labourAmount);
  if (!Number.isFinite(commissionPercent) || commissionPercent < 0) {
    return res.status(400).json({ msg: "Commission percent must be greater than or equal to 0" });
  }
  if (!Number.isFinite(labourAmount) || labourAmount < 0) {
    return res.status(400).json({ msg: "Labour amount must be greater than or equal to 0" });
  }

  const settings = await DealSettings.findOneAndUpdate(
    { key: "default" },
    {
      commissionPercent,
      growerCommissionPercent: commissionPercent,
      buyerCommissionPercent: Number(
        req.body.buyerCommissionPercent ?? currentSettings.buyerCommissionPercent ?? commissionPercent
      ),
      growerCommissionEnabled:
        req.body.growerCommissionEnabled ?? currentSettings.growerCommissionEnabled ?? false,
      buyerCommissionEnabled:
        req.body.buyerCommissionEnabled ?? currentSettings.buyerCommissionEnabled ?? true,
      commissionVersion: COMMISSION_VERSION,
      labourAmount,
      driverChargeSlabs,
      updatedBy: req.user.id,
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();

  res.json({
    success: true,
    key: "default",
    ...mergeDealSettings(settings),
    updatedAt: settings?.updatedAt,
  });
}));

router.get("/mandi-commodities", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(async (req, res) => {
  const q = cleanText(req.query.q);
  const category = cleanText(req.query.category).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 1000, 5000);
  const filter = {};

  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [
      { commodity: regex },
      { displayName: regex },
      { aliases: regex },
      { category: regex },
    ];
  }

  if (category && ["fruit", "non-fruit", "uncategorized"].includes(category)) {
    filter.category = category;
  }

  if (req.query.isFruit !== undefined) {
    filter.isFruit = String(req.query.isFruit).toLowerCase() === "true";
  }

  const commodities = await FruitCategory.find(filter)
    .sort({ isFruit: -1, displayName: 1, commodity: 1 })
    .limit(limit)
    .lean();

  res.json({
    success: true,
    count: commodities.length,
    commodities,
  });
}));

router.post("/mandi-commodities/sync", ...adminOnly, requireRoles(...SETTINGS_WRITE_ROLES), wrapAsync(async (req, res) => {
  const summary = await syncCommodityMaster({
    limit: req.body?.limit || req.query.limit,
    offset: req.body?.offset || req.query.offset,
    maxPages: req.body?.maxPages || req.query.maxPages,
  });

  res.json({
    success: true,
    ...summary,
  });
}));

router.post("/mandi-commodities", ...adminOnly, requireRoles(...SETTINGS_WRITE_ROLES), wrapAsync(async (req, res) => {
  const commodity = cleanText(req.body.commodity);
  if (!commodity) {
    return res.status(400).json({ msg: "Commodity name is required" });
  }

  const category = normalizeMandiCategory(req.body.category, req.body.isFruit);
  const isFruit = category === "fruit";
  const now = new Date();

  const commodityCategory = await FruitCategory.findOneAndUpdate(
    { normalizedCommodity: normalizeCommodityName(commodity) },
    {
      $set: {
        commodity,
        normalizedCommodity: normalizeCommodityName(commodity),
        displayName: cleanText(req.body.displayName) || commodity,
        aliases: cleanAliases(req.body.aliases),
        category,
        isFruit,
        adminNotes: cleanText(req.body.adminNotes),
        mappedBy: req.user.id,
        mappedAt: now,
      },
      $setOnInsert: {
        source: "admin",
        firstSeenAt: now,
        lastSeenAt: now,
        seenCount: 0,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();

  res.json({
    success: true,
    commodity: commodityCategory,
  });
}));

router.patch("/mandi-commodities/:id", ...adminOnly, requireRoles(...SETTINGS_WRITE_ROLES), wrapAsync(async (req, res) => {
  const update = {
    mappedBy: req.user.id,
    mappedAt: new Date(),
  };

  if (req.body.commodity !== undefined) {
    update.commodity = cleanText(req.body.commodity);
    update.normalizedCommodity = normalizeCommodityName(update.commodity);
  }

  if (req.body.displayName !== undefined) update.displayName = cleanText(req.body.displayName);
  if (req.body.aliases !== undefined) update.aliases = cleanAliases(req.body.aliases);
  if (req.body.adminNotes !== undefined) update.adminNotes = cleanText(req.body.adminNotes);
  if (req.body.category !== undefined || req.body.isFruit !== undefined) {
    update.category = normalizeMandiCategory(req.body.category, req.body.isFruit);
    update.isFruit = update.category === "fruit";
  }

  const commodityCategory = await FruitCategory.findByIdAndUpdate(
    req.params.id,
    { $set: update },
    { new: true, runValidators: true }
  ).lean();

  if (!commodityCategory) {
    return res.status(404).json({ msg: "Mandi commodity not found" });
  }

  res.json({
    success: true,
    commodity: commodityCategory,
  });
}));

router.get("/efruitmandi/orders", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(listEfruitMandiOrdersForAdmin));
router.get("/efruitmandi/orders/:orderId", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(getEfruitMandiOrderForAdmin));
router.post("/efruitmandi/orders/:orderId/create-shipment", ...adminOnly, requireRoles(...ORDER_READ_ROLES), wrapAsync(createShipmentFromEfruitMandiOrder));

export default router;
