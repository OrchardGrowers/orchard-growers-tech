import express from "express";
import {
  createOrchardAiLead,
  collectOrchardAiLeads,
  deleteOrchardAiLead,
  extractOrchardAiLeadUrl,
  getOrchardAiLead,
  listOrchardAiLeads,
  orchardAiLeadErrorHandler,
  updateOrchardAiLead,
} from "../controllers/orchardAiLeadController.js";
import protect, { authorize } from "../middleware/authMiddleware.js";
import Admin from "../models/Admin.js";

const router = express.Router();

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
const getAdminAccountType = (admin) => {
  if (admin?.role === "EMPLOYEE") return "EMPLOYEE";
  const storedType = String(admin?.accountType || "").trim().toUpperCase();
  if (storedType === "ADMIN" || storedType === "EMPLOYEE") return storedType;
  const email = String(admin?.email || "").trim().toLowerCase();
  return ["ADMIN", "SUPER_ADMIN"].includes(admin?.role) || ADMIN_CLASS_BY_EMAIL.has(email) ? "ADMIN" : "EMPLOYEE";
};
const requireClassIAdmin = (req, res, next) => {
  const adminClass = req.admin?.adminClass || ADMIN_CLASS_BY_EMAIL.get(String(req.admin?.email || "").trim().toLowerCase()) || ADMIN_CLASS_BY_ROLE[req.admin?.role] || "";
  if (adminClass !== "CLASS_I" || getAdminAccountType(req.admin) !== "ADMIN") {
    return res.status(403).json({ message: "Only Class I Admins can delete records", msg: "Only Class I Admins can delete records" });
  }
  return next();
};

const ensureActiveAdmin = async (req, res, next) => {
  const admin = await Admin.findById(req.user.id).select("_id status role adminClass accountType email");

  if (!admin || admin.status !== "ACTIVE" || !ADMIN_ACCESS_ROLES.includes(admin.role)) {
    return res.status(403).json({
      message: "Admin account is not active",
      msg: "Admin account is not active",
    });
  }

  req.admin = admin;
  return next();
};

router.use(
  protect,
  authorize(...ADMIN_ACCESS_ROLES),
  wrapAsync(ensureActiveAdmin)
);

router.get("/", wrapAsync(listOrchardAiLeads));
router.post("/", wrapAsync(createOrchardAiLead));
router.post("/collect", wrapAsync(collectOrchardAiLeads));
router.post("/extract-url", wrapAsync(extractOrchardAiLeadUrl));
router.get("/:id", wrapAsync(getOrchardAiLead));
router.patch("/:id", wrapAsync(updateOrchardAiLead));
router.delete("/:id", requireClassIAdmin, wrapAsync(deleteOrchardAiLead));

router.use(orchardAiLeadErrorHandler);

export default router;

