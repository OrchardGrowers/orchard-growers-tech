import Admin from "../models/Admin.js";

const normalizeEmail = (email = "") => String(email || "").trim().toLowerCase();
const normalizeEmployeeId = (employeeId = "") => String(employeeId || "").trim().toUpperCase();
const maskEmail = (email = "") => {
  const [name = "", domain = ""] = normalizeEmail(email).split("@");
  return `${name.slice(0, 2)}***@${domain}`;
};

const mapRole = (role = "") => {
  const v = String(role || "").trim().toLowerCase();
  if (!v) return "SUPER_ADMIN";
  if (v.includes("super")) return "SUPER_ADMIN";
  if (v.includes("verification")) return "VERIFICATION_OFFICER";
  if (v.includes("viewer")) return "VIEWER";
  if (v.includes("admin")) return "ADMIN";
  return String(role || "").toUpperCase().replace(/[^A-Z0-9_]/g, "_");
};
const mapAdminClass = (value = "") => {
  const normalized = String(value || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (["CLASS_I", "CLASS1", "CLASS_1", "I"].includes(normalized)) return "CLASS_I";
  if (["CLASS_II", "CLASS2", "CLASS_2", "II"].includes(normalized)) return "CLASS_II";
  if (["CLASS_III", "CLASS3", "CLASS_3", "III"].includes(normalized)) return "CLASS_III";
  return "CLASS_I";
};

const mapStatus = (status = "") => {
  const v = String(status || "").trim().toLowerCase();
  if (v === "terminated") return "TERMINATED";
  return "ACTIVE";
};

const defaultNameFromEmail = (email = "") => {
  const name = normalizeEmail(email).split("@")[0] || "admin";
  return name.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

export const seedAdminFromEnv = async () => {
  try {
    // Future: support comma-separated ADMIN_SEED_EMAILS for multiple initial admins.
    const rawEmail = process.env.ADMIN_SEED_EMAIL;
    if (!rawEmail) {
      console.log("[admin-seed] No ADMIN_SEED_EMAIL configured; skipping admin seed.");
      return null;
    }

    const email = normalizeEmail(rawEmail);
    const employeeId = normalizeEmployeeId(process.env.ADMIN_SEED_EMPLOYEE_ID);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      console.warn(`[admin-seed] ADMIN_SEED_EMAIL is not a valid email: ${rawEmail}`);
      return null;
    }
    if (!/^[A-Z0-9][A-Z0-9./_-]{2,63}$/.test(employeeId)) {
      console.warn("[admin-seed] A valid ADMIN_SEED_EMPLOYEE_ID is required; skipping admin seed.");
      return null;
    }

    const role = mapRole(process.env.ADMIN_SEED_ROLE || "SUPER_ADMIN");
    const adminClass = mapAdminClass(process.env.ADMIN_SEED_CLASS || "CLASS_I");
    const status = mapStatus(process.env.ADMIN_SEED_STATUS || "ACTIVE");

    const existing = await Admin.findOne({ email }).select("_id email employeeId designation role status password hasPassword adminClass");
    if (existing) {
      if (existing.employeeId && normalizeEmployeeId(existing.employeeId) !== employeeId) {
        console.warn("[admin-seed] Existing admin Employee ID differs from ADMIN_SEED_EMPLOYEE_ID; leaving the record unchanged.", {
          email: maskEmail(email),
        });
        return null;
      }
      if (!existing.employeeId) {
        existing.employeeId = employeeId;
        await existing.save();
        console.log("[admin-seed] Linked the configured Employee ID to the existing admin.", {
          email: maskEmail(email),
        });
      }
      console.log("[admin-seed] Admin already exists; skipping creation.", {
        email: maskEmail(email),
        role: existing.role,
        adminClass: existing.adminClass || "",
        status: existing.status,
        hasPassword: Boolean(existing.hasPassword || existing.password),
      });
      return existing;
    }

    const admin = await Admin.create({
      name: defaultNameFromEmail(email),
      email,
      employeeId,
      designation: String(process.env.ADMIN_SEED_DESIGNATION || "").trim(),
      role,
      adminClass,
      status,
      hasPassword: false,
      mustSetPassword: true,
      firstLoginCompleted: false,
    });

    console.log("[admin-seed] Created initial admin from env.", {
      email: maskEmail(email),
      role: admin.role,
      adminClass: admin.adminClass || "",
      status: admin.status,
      id: admin._id?.toString?.() || "",
    });

    return admin;
  } catch (err) {
    console.error("[admin-seed] Failed to seed admin:", err?.message || err);
    return null;
  }
};

export default seedAdminFromEnv;
