import express from "express";
import {
  getPublicProfiles,
  getPublicProfileById,
  getPublicProfileBySlug,
  getPublicProfileLocations,
  getPublicFruitDiscovery,
  setUserRole,
  createRoleProfile,
  getMyRoles,
  getProfile,
  switchMyRole,
  updateProfile,
  updateProfileMedia,
  updateKyc,
  rateGrowerForLot,
} from "../controllers/userController.js";
import protect from "../middleware/authMiddleware.js";
import profileMediaUpload from "../middleware/profileMediaUpload.js";
import kycUpload from "../middleware/kycUpload.js";
import {
  getMyNotifications,
  getMyVerificationFeedback,
  markAllMyNotificationsRead,
  markMyNotificationRead,
} from "../controllers/notificationController.js";
import {
  addUserChatbotMessage,
  createChatbotSupportTicket,
  createChatbotAssistantSession,
  getUserChatbotConversation,
  listMyChatbotSupportHistory,
  getMyChatbotSupportConversation,
  addMyChatbotSupportMessage,
  addMyChatbotAssistantMessage,
  addUserChatbotAssistantMessage,
  handoffChatbotSupportTicket,
  handoffMyChatbotSupportTicket,
  listLiveChatSupportAgents,
} from "../controllers/chatbotSupportController.js";
import { createRateLimiter } from "../middleware/rateLimit.js";

const router = express.Router();
const wrapAsync = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
const chatbotSupportLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  lockMs: 15 * 60 * 1000,
  max: 3,
  keyPrefix: "efruitmandi-chatbot-support",
  message: "Too many support submissions. Please try again later.",
});
const chatbotConversationReadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  lockMs: 5 * 60 * 1000,
  max: 100,
  keyPrefix: "efruitmandi-chatbot-conversation-read",
  message: "Too many conversation refreshes. Please try again later.",
});
const chatbotConversationMessageLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  lockMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: "efruitmandi-chatbot-conversation-message",
  message: "Too many conversation messages. Please try again later.",
});
const chatbotAssistantSessionLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  lockMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: "efruitmandi-chatbot-assistant-session",
  message: "Too many new chats. Please try again later.",
});
const chatbotAssistantMessageLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  lockMs: 15 * 60 * 1000,
  max: 100,
  keyPrefix: "efruitmandi-chatbot-assistant-message",
  message: "Too many assistant messages. Please try again later.",
});
const optionalStrictUserAuth = (req, res, next) =>
  req.headers.authorization ? protect(req, res, next) : next();

router.get("/public-profiles", getPublicProfiles);
router.get("/public-profile-locations", getPublicProfileLocations);
router.get("/public-fruit-discovery", getPublicFruitDiscovery);
router.get("/public-profiles/by-slug/:businessType/:slug", getPublicProfileBySlug);
router.get("/public-profiles/:businessType/:userId", getPublicProfileById);
router.get("/chatbot-support/agents", wrapAsync(listLiveChatSupportAgents));
router.post("/chatbot-support/session", optionalStrictUserAuth, chatbotAssistantSessionLimiter, wrapAsync(createChatbotAssistantSession));
router.get("/chatbot-support/history", protect, chatbotConversationReadLimiter, wrapAsync(listMyChatbotSupportHistory));
router.get("/chatbot-support/history/:ticketNumber/conversation", protect, chatbotConversationReadLimiter, wrapAsync(getMyChatbotSupportConversation));
router.post("/chatbot-support/history/:ticketNumber/messages", protect, chatbotConversationMessageLimiter, wrapAsync(addMyChatbotSupportMessage));
router.post("/chatbot-support/history/:ticketNumber/assistant-message", protect, chatbotAssistantMessageLimiter, wrapAsync(addMyChatbotAssistantMessage));
router.post("/chatbot-support/history/:ticketNumber/handoff", protect, chatbotSupportLimiter, wrapAsync(handoffMyChatbotSupportTicket));
router.post("/chatbot-support", optionalStrictUserAuth, chatbotSupportLimiter, wrapAsync(createChatbotSupportTicket));
router.post("/chatbot-support/:ticketNumber/assistant-message", chatbotAssistantMessageLimiter, wrapAsync(addUserChatbotAssistantMessage));
router.post("/chatbot-support/:ticketNumber/handoff", chatbotSupportLimiter, wrapAsync(handoffChatbotSupportTicket));
router.get(
  "/chatbot-support/:ticketNumber/conversation",
  chatbotConversationReadLimiter,
  wrapAsync(getUserChatbotConversation)
);
router.post(
  "/chatbot-support/:ticketNumber/messages",
  chatbotConversationMessageLimiter,
  wrapAsync(addUserChatbotMessage)
);

// ================= SET ROLE =================
// 🔐 Protected (requires login)
router.post("/set-role", protect, setUserRole);
router.get("/roles", protect, getMyRoles);
router.post("/switch-role", protect, switchMyRole);
router.post("/create-role-profile", protect, createRoleProfile);

// ================= GET PROFILE =================
// 🔐 Get logged-in user profile
router.get("/profile", protect, getProfile);
router.patch("/profile", protect, updateProfile);
router.get("/notifications", protect, wrapAsync(getMyNotifications));
router.patch("/notifications/read-all", protect, wrapAsync(markAllMyNotificationsRead));
router.patch("/notifications/:id/read", protect, wrapAsync(markMyNotificationRead));
router.get("/verification-feedback", protect, wrapAsync(getMyVerificationFeedback));
router.patch(
  "/profile/media",
  protect,
  profileMediaUpload.fields([
    { name: "avatar", maxCount: 1 },
    { name: "banner", maxCount: 1 },
    { name: "companyLogo", maxCount: 1 },
    { name: "avatarUrl", maxCount: 1 },
    { name: "bannerUrl", maxCount: 1 },
    { name: "companyLogoUrl", maxCount: 1 },
  ]),
  updateProfileMedia
);
router.patch(
  "/kyc",
  protect,
  kycUpload.fields([
    { name: "udyanCardFile", maxCount: 1 },
    { name: "passbookFile", maxCount: 1 },
    { name: "aadhaarCardFile", maxCount: 1 },
    { name: "idProofImage", maxCount: 1 },
    { name: "panImage", maxCount: 1 },
    { name: "gstCertificate", maxCount: 1 },
    { name: "drivingLicenseImage", maxCount: 1 },
  ]),
  updateKyc
);
router.post("/grower-rating/:lotId", protect, rateGrowerForLot);

export default router;
