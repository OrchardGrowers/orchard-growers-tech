import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import Admin from "../models/Admin.js";
import ErpSupportTicket from "../models/ErpSupportTicket.js";
import { isAdminRole } from "../middleware/authMiddleware.js";

const CHAT_TICKET_PATTERN = /^EFM-CHAT-[A-F0-9]{16}$/;
const ACCESS_TOKEN_PATTERN = /^[A-F0-9]{64}$/i;
const TICKET_STATUSES = new Set([
  "OPEN", "IN_PROGRESS", "WAITING_ON_USER", "RESOLVED", "CLOSED", "CANCELLED",
]);
const LIVE_SUPPORT_ROLES = ["SUPER_ADMIN", "ADMIN", "SUPPORT_EXECUTIVE"];
const LIVE_PRESENCE_TTL_MS = 60 * 1000;

const liveSupportAdminQuery = (now = Date.now()) => ({
  status: "ACTIVE",
  role: { $in: LIVE_SUPPORT_ROLES },
  supportChatIsLive: true,
  supportChatLastSeenAt: { $gte: new Date(now - LIVE_PRESENCE_TTL_MS) },
});

const hashAccessToken = (token) => createHash("sha256").update(token).digest("hex");

const cleanMessage = (value) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";

const formatMessages = (messages = []) => messages
  .filter((message) => !message.isInternal)
  .map((message) => {
    const isSupport = Boolean(message.authorAdmin);
    const author = isSupport && typeof message.authorAdmin === "object"
      ? String(message.authorAdmin.name || "").trim()
      : "";
    const authorType = message.author || (isSupport ? "SUPPORT" : "USER");
    return {
      author: isSupport ? "SUPPORT" : authorType,
      authorName: isSupport ? author || "eFruitMandi Support" : authorType === "ASSISTANT" ? "eFruitMandi Assistant" : "You",
      message: message.message,
      createdAt: message.createdAt,
    };
  });

const findChatTicket = (ticketNumber) => {
  const normalized = String(ticketNumber || "").trim().toUpperCase();
  return CHAT_TICKET_PATTERN.test(normalized)
    ? ErpSupportTicket.findOne({ ticketNumber: normalized, platform: "efruitmandi" })
    : null;
};

const hasValidChatCapability = (ticket, token) => {
  if (!ACCESS_TOKEN_PATTERN.test(String(token || ""))) return false;
  if (!ACCESS_TOKEN_PATTERN.test(String(ticket.chatAccessTokenHash || ""))) return false;
  const tokenHash = Buffer.from(hashAccessToken(token), "hex");
  const storedHash = Buffer.from(ticket.chatAccessTokenHash, "hex");
  return tokenHash.length === storedHash.length && timingSafeEqual(tokenHash, storedHash);
};

const getUserChatCapability = (req) => {
  const authorization = String(req.get("authorization") || "");
  return authorization.startsWith("SupportChat ") ? authorization.slice("SupportChat ".length).trim() : "";
};

const loadUserChatTicket = async (req, res) => {
  const query = findChatTicket(req.params.ticketNumber);
  if (!query) {
    res.status(404).json({ msg: "Support conversation not found." });
    return null;
  }

  const ticket = await query
    .select("+chatAccessTokenHash +chatAccessTokenExpiresAt")
    .populate("assignedTo", "name profileImage supportChatIsLive supportChatLastSeenAt")
    .populate("messages.authorAdmin", "name");
  const token = getUserChatCapability(req);
  const expiry = ticket?.chatAccessTokenExpiresAt?.getTime?.() || 0;
  if (!ticket || !hasValidChatCapability(ticket, token) || expiry <= Date.now()) {
    res.status(404).json({ msg: "Support conversation not found." });
    return null;
  }
  return ticket;
};

const loadAdminChatTicket = async (req, res) => {
  const query = findChatTicket(req.params.ticketNumber);
  const ticket = query
    ? await query
      .populate("assignedTo", "name profileImage supportChatIsLive supportChatLastSeenAt")
      .populate("messages.authorAdmin", "name")
    : null;
  if (!ticket) {
    res.status(404).json({ msg: "Support conversation not found." });
    return null;
  }
  return ticket;
};

const conversationPayload = (ticket) => ({
  success: true,
  ticketNumber: ticket.ticketNumber,
  subject: ticket.subject,
  status: ticket.status,
  priority: ticket.priority,
  humanSupportRequested: ticket.humanSupportRequested !== false,
  updatedAt: ticket.updatedAt,
  assignedAgent: ticket.assignedTo ? {
    id: String(ticket.assignedTo._id || ticket.assignedTo),
    name: String(ticket.assignedTo.name || "eFruitMandi Support").trim(),
    profileImage: String(ticket.assignedTo.profileImage || "").trim(),
    isLive: Boolean(
      ticket.assignedTo.supportChatIsLive &&
      ticket.assignedTo.supportChatLastSeenAt &&
      ticket.assignedTo.supportChatLastSeenAt.getTime() >= Date.now() - LIVE_PRESENCE_TTL_MS
    ),
  } : null,
  messages: formatMessages(ticket.messages),
});

export const createChatbotSupportTicket = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  if (req.user && isAdminRole(req.user.role)) return res.status(403).json({ msg: "Use a customer account to start a public chat." });
  const rawQuestion = req.body?.question;
  const contactName = cleanMessage(req.body?.name);
  const contactEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const contactPhone = typeof req.body?.phone === "string"
    ? req.body.phone.replace(/[\s().-]/g, "").trim()
    : "";
  if (typeof rawQuestion !== "string") {
    return res.status(400).json({ msg: "A support question is required." });
  }

  const question = rawQuestion.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (question.length < 5 || question.length > 1000) {
    return res.status(400).json({ msg: "Enter a problem statement of 5 to 1000 characters." });
  }
  if (contactName.length < 2 || contactName.length > 100) {
    return res.status(400).json({ msg: "Enter a name of 2 to 100 characters." });
  }
  if (contactEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return res.status(400).json({ msg: "Enter a valid email address." });
  }
  if (!/^\+?\d{8,15}$/.test(contactPhone)) {
    return res.status(400).json({ msg: "Enter a phone number with 8 to 15 digits." });
  }

  try {
    let assignedTo;
    if (req.body?.agentId) {
      const agentId = String(req.body.agentId).trim();
      if (!/^[a-f\d]{24}$/i.test(agentId)) {
        return res.status(400).json({ msg: "Choose an available support representative." });
      }
      const liveAgent = await Admin.findOne({ _id: agentId, ...liveSupportAdminQuery() }).select("_id");
      if (!liveAgent) {
        return res.status(409).json({ msg: "That representative is no longer live. Refresh the queue and choose another." });
      }
      assignedTo = liveAgent._id;
    }

    const accessToken = randomBytes(32).toString("hex").toUpperCase();
    const ticket = await ErpSupportTicket.create({
      platform: "efruitmandi",
      ticketNumber: `EFM-CHAT-${randomBytes(8).toString("hex").toUpperCase()}`,
      type: "TICKET",
      subject: `eFruitMandi support chat: ${question.slice(0, 160)}`,
      status: "OPEN",
      priority: "LOW",
      humanSupportRequested: true,
      ...(req.user?.id && !isAdminRole(req.user.role) ? { openedBy: req.user.id } : {}),
      contactName,
      contactEmail,
      contactPhone,
      ...(assignedTo ? { assignedTo } : {}),
      chatAccessTokenHash: hashAccessToken(accessToken),
      chatAccessTokenExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      messages: [{ author: "USER", authorUser: req.user?.id && !isAdminRole(req.user.role) ? req.user.id : undefined, message: question, isInternal: false }],
    });
    return res.status(201).json({ success: true, ticketNumber: ticket.ticketNumber, accessToken, accountLinked: Boolean(req.user?.id && !isAdminRole(req.user.role)) });
  } catch {
    return res.status(500).json({ msg: "Unable to submit the support question." });
  }
};

export const listLiveChatSupportAgents = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const agents = await Admin.find(liveSupportAdminQuery())
    .select("_id name profileImage supportChatLiveSinceAt supportChatLastSeenAt")
    .sort({ supportChatLiveSinceAt: 1, _id: 1 })
    .limit(20)
    .lean();

  return res.json({
    success: true,
    agents: agents.map((agent, index) => ({
      id: String(agent._id),
      name: String(agent.name || "eFruitMandi Support").trim(),
      profileImage: String(agent.profileImage || "").trim(),
      position: index + 1,
      liveSinceAt: agent.supportChatLiveSinceAt,
    })),
  });
};

export const getAdminChatSupportPresence = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const admin = await Admin.findById(req.user.id)
    .select("status role supportChatIsLive supportChatLiveSinceAt supportChatLastSeenAt")
    .lean();
  if (!admin || admin.status !== "ACTIVE" || !LIVE_SUPPORT_ROLES.includes(admin.role)) {
    return res.status(403).json({ msg: "Live support is not available for this admin account." });
  }
  const isLive = Boolean(
    admin.supportChatIsLive &&
    admin.supportChatLastSeenAt &&
    admin.supportChatLastSeenAt.getTime() >= Date.now() - LIVE_PRESENCE_TTL_MS
  );
  return res.json({
    success: true,
    presence: {
      isLive,
      liveSinceAt: isLive ? admin.supportChatLiveSinceAt : null,
      lastSeenAt: isLive ? admin.supportChatLastSeenAt : null,
    },
  });
};

export const updateAdminChatSupportPresence = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  if (typeof req.body?.isLive !== "boolean") {
    return res.status(400).json({ msg: "Set live availability to true or false." });
  }
  const admin = await Admin.findById(req.user.id)
    .select("status role supportChatIsLive supportChatLiveSinceAt supportChatLastSeenAt");
  if (!admin || admin.status !== "ACTIVE" || !LIVE_SUPPORT_ROLES.includes(admin.role)) {
    return res.status(403).json({ msg: "Live support is not available for this admin account." });
  }

  const now = new Date();
  if (req.body.isLive) {
    const presenceFresh = admin.supportChatLastSeenAt?.getTime?.() >= now.getTime() - LIVE_PRESENCE_TTL_MS;
    if (!admin.supportChatIsLive || !presenceFresh) admin.supportChatLiveSinceAt = now;
    admin.supportChatIsLive = true;
    admin.supportChatLastSeenAt = now;
  } else {
    admin.supportChatIsLive = false;
    admin.supportChatLiveSinceAt = null;
    admin.supportChatLastSeenAt = null;
  }
  await admin.save();

  return res.json({
    success: true,
    presence: {
      isLive: admin.supportChatIsLive,
      liveSinceAt: admin.supportChatLiveSinceAt,
      lastSeenAt: admin.supportChatLastSeenAt,
    },
  });
};

export const getUserChatbotConversation = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadUserChatTicket(req, res);
  if (!ticket) return;
  return res.json(conversationPayload(ticket));
};

export const addUserChatbotMessage = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadUserChatTicket(req, res);
  if (!ticket) return;
  const message = cleanMessage(req.body?.message);
  if (!message || message.length > 1000) {
    return res.status(400).json({ msg: "Enter a message of 1 to 1000 characters." });
  }
  if (["CLOSED", "CANCELLED"].includes(ticket.status)) {
    return res.status(409).json({ msg: "This support conversation is closed and cannot be reopened." });
  }

  const updated = await ErpSupportTicket.findOneAndUpdate(
    { _id: ticket._id, platform: "efruitmandi", status: ticket.status },
    {
      $push: { messages: { author: "USER", message, isInternal: false } },
      $set: { status: "OPEN", resolvedAt: null, closedAt: null },
    },
    { new: true, runValidators: true }
  )
    .populate("assignedTo", "name profileImage supportChatIsLive supportChatLastSeenAt")
    .populate("messages.authorAdmin", "name");
  if (!updated) return res.status(409).json({ msg: "The conversation changed. Refresh and try again." });
  return res.status(201).json(conversationPayload(updated));
};

export const getAdminChatbotConversation = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadAdminChatTicket(req, res);
  if (!ticket) return;
  return res.json(conversationPayload(ticket));
};

export const addAdminChatbotReply = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadAdminChatTicket(req, res);
  if (!ticket) return;
  if (ticket.humanSupportRequested === false) return res.status(409).json({ msg: "The visitor has not requested human support." });
  const message = cleanMessage(req.body?.message);
  if (!message || message.length > 2000) {
    return res.status(400).json({ msg: "Enter a reply of 1 to 2000 characters." });
  }
  if (["RESOLVED", "CLOSED", "CANCELLED"].includes(ticket.status)) {
    return res.status(409).json({ msg: "Reopen the ticket before replying." });
  }

  ticket.messages.push({
    authorAdmin: req.admin?._id || req.user?.id,
    author: "SUPPORT",
    message,
    isInternal: false,
  });
  await ticket.save();
  return res.status(201).json(conversationPayload(ticket));
};

export const updateAdminChatbotTicketStatus = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadAdminChatTicket(req, res);
  if (!ticket) return;
  const status = String(req.body?.status || "").trim().toUpperCase();
  if (!TICKET_STATUSES.has(status)) {
    return res.status(400).json({ msg: "Choose a valid support-ticket status." });
  }

  if (ticket.status === "CLOSED") {
    if (status === "CLOSED") return res.json(conversationPayload(ticket));
    return res.status(409).json({ msg: "Closed support chats cannot be reopened." });
  }

  const now = new Date();
  const updated = await ErpSupportTicket.findOneAndUpdate(
    { _id: ticket._id, platform: "efruitmandi", status: { $ne: "CLOSED" } },
    {
      $set: {
        status,
        resolvedAt: status === "RESOLVED" ? now : null,
        closedAt: ["CLOSED", "CANCELLED"].includes(status) ? now : null,
      },
    },
    { new: true, runValidators: true }
  )
    .populate("assignedTo", "name profileImage supportChatIsLive supportChatLastSeenAt")
    .populate("messages.authorAdmin", "name");
  if (!updated) return res.status(409).json({ msg: "This support chat is closed and cannot be reopened." });
  return res.json(conversationPayload(updated));
};

const loadOwnedChatTicket = async (req, res) => {
  if (!req.user?.id || isAdminRole(req.user.role)) {
    res.status(403).json({ msg: "Sign in with a customer account to view chat history." });
    return null;
  }
  const ticketNumber = String(req.params.ticketNumber || "").trim().toUpperCase();
  const ticket = CHAT_TICKET_PATTERN.test(ticketNumber)
    ? await ErpSupportTicket.findOne({ ticketNumber, platform: "efruitmandi", openedBy: req.user.id })
      .populate("assignedTo", "name profileImage supportChatIsLive supportChatLastSeenAt")
      .populate("messages.authorAdmin", "name")
    : null;
  if (!ticket) {
    res.status(404).json({ msg: "Chat history not found." });
    return null;
  }
  return ticket;
};

const appendUserMessage = async (ticket, message, authorUser) => {
  if (["CLOSED", "CANCELLED"].includes(ticket.status)) return false;
  ticket.messages.push({ author: "USER", ...(authorUser ? { authorUser } : {}), message, isInternal: false });
  if (ticket.status === "RESOLVED") {
    ticket.status = "OPEN";
    ticket.resolvedAt = null;
    ticket.closedAt = null;
  }
  await ticket.save();
  return true;
};

const getMessageInput = (req, res, maxLength = 1000) => {
  const message = cleanMessage(req.body?.message);
  if (!message || message.length > maxLength) {
    res.status(400).json({ msg: `Enter a message of 1 to ${maxLength} characters.` });
    return "";
  }
  return message;
};

export const createChatbotAssistantSession = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  if (req.user && isAdminRole(req.user.role)) return res.status(403).json({ msg: "Use a customer account to start a public chat." });
  const question = cleanMessage(req.body?.question);
  if (!question || question.length > 1000) return res.status(400).json({ msg: "Enter a question of 1 to 1000 characters." });
  try {
    const accessToken = randomBytes(32).toString("hex").toUpperCase();
    const ticket = await ErpSupportTicket.create({
      platform: "efruitmandi",
      ticketNumber: `EFM-CHAT-${randomBytes(8).toString("hex").toUpperCase()}`,
      type: "TICKET",
      subject: `eFruitMandi assistant chat: ${question.slice(0, 160)}`,
      status: "OPEN",
      priority: "LOW",
      humanSupportRequested: false,
      ...(req.user?.id ? { openedBy: req.user.id } : {}),
      chatAccessTokenHash: hashAccessToken(accessToken),
      chatAccessTokenExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      messages: [{ author: "USER", ...(req.user?.id ? { authorUser: req.user.id } : {}), message: question, isInternal: false }],
    });
    return res.status(201).json({ success: true, ticketNumber: ticket.ticketNumber, accessToken, accountLinked: Boolean(req.user?.id), status: ticket.status });
  } catch {
    return res.status(500).json({ msg: "Unable to save the chat history." });
  }
};

export const listMyChatbotSupportHistory = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  if (!req.user?.id || isAdminRole(req.user.role)) return res.status(403).json({ msg: "Sign in with a customer account to view chat history." });
  const tickets = await ErpSupportTicket.find({ platform: "efruitmandi", openedBy: req.user.id, ticketNumber: CHAT_TICKET_PATTERN })
    .select("ticketNumber subject status priority createdAt updatedAt humanSupportRequested assignedTo messages")
    .select({ messages: { $slice: -1 } })
    .populate("assignedTo", "name profileImage")
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean();
  return res.json({ success: true, tickets: tickets.map((ticket) => {
    const lastMessage = (ticket.messages || []).find((message) => !message.isInternal);
    return {
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      status: ticket.status,
      priority: ticket.priority,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      humanSupportRequested: ticket.humanSupportRequested !== false,
      assignedAgent: ticket.assignedTo ? { name: ticket.assignedTo.name || "eFruitMandi Support", profileImage: ticket.assignedTo.profileImage || "" } : null,
      lastMessage: lastMessage?.message || "No messages",
    };
  }) });
};

export const getMyChatbotSupportConversation = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadOwnedChatTicket(req, res);
  if (ticket) return res.json(conversationPayload(ticket));
};

export const addMyChatbotSupportMessage = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadOwnedChatTicket(req, res);
  if (!ticket) return;
  const message = getMessageInput(req, res);
  if (!message) return;
  if (!await appendUserMessage(ticket, message, req.user.id)) return res.status(409).json({ msg: "This support conversation is closed and cannot be reopened." });
  return res.status(201).json(conversationPayload(ticket));
};

const appendAssistantReply = async (ticket, req, res) => {
  const message = getMessageInput(req, res, 5000);
  if (!message) return;
  if (ticket.humanSupportRequested !== false || ["CLOSED", "CANCELLED"].includes(ticket.status)) {
    return res.status(409).json({ msg: "This assistant conversation is unavailable." });
  }
  ticket.messages.push({ author: "ASSISTANT", message, isInternal: false });
  await ticket.save();
  return res.status(201).json(conversationPayload(ticket));
};

export const addMyChatbotAssistantMessage = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadOwnedChatTicket(req, res);
  if (ticket) return appendAssistantReply(ticket, req, res);
};

export const addUserChatbotAssistantMessage = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadUserChatTicket(req, res);
  if (ticket) return appendAssistantReply(ticket, req, res);
};

const applyHumanHandoff = async (ticket, req, res) => {
  const contactName = cleanMessage(req.body?.name);
  const contactEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const contactPhone = typeof req.body?.phone === "string" ? req.body.phone.replace(/[\s().-]/g, "").trim() : "";
  const problem = cleanMessage(req.body?.problem);
  if (contactName.length < 2 || contactName.length > 100) return res.status(400).json({ msg: "Enter a name of 2 to 100 characters." });
  if (contactEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return res.status(400).json({ msg: "Enter a valid email address." });
  if (!/^\+?\d{8,15}$/.test(contactPhone)) return res.status(400).json({ msg: "Enter a phone number with 8 to 15 digits." });
  if (problem.length < 5 || problem.length > 1000) return res.status(400).json({ msg: "Describe your problem in 5 to 1000 characters." });
  if (["CLOSED", "CANCELLED"].includes(ticket.status)) return res.status(409).json({ msg: "This support conversation is closed and cannot be reopened." });
  let assignedTo;
  if (req.body?.agentId) {
    const agentId = String(req.body.agentId).trim();
    if (!/^[a-f\d]{24}$/i.test(agentId)) return res.status(400).json({ msg: "Choose an available support representative." });
    const liveAgent = await Admin.findOne({ _id: agentId, ...liveSupportAdminQuery() }).select("_id");
    if (!liveAgent) return res.status(409).json({ msg: "That representative is no longer live. Refresh the queue and choose another." });
    assignedTo = liveAgent._id;
  }
  ticket.humanSupportRequested = true;
  ticket.contactName = contactName;
  ticket.contactEmail = contactEmail;
  ticket.contactPhone = contactPhone;
  if (assignedTo) ticket.assignedTo = assignedTo;
  if (ticket.status === "RESOLVED") {
    ticket.status = "OPEN";
    ticket.resolvedAt = null;
    ticket.closedAt = null;
  }
  ticket.subject = `eFruitMandi support chat: ${problem.slice(0, 160)}`;
  const last = [...ticket.messages].reverse().find((entry) => !entry.isInternal);
  if (last?.message !== problem) ticket.messages.push({ author: "USER", ...(req.user?.id ? { authorUser: req.user.id } : {}), message: problem, isInternal: false });
  await ticket.save();
  await ticket.populate("assignedTo", "name profileImage supportChatIsLive supportChatLastSeenAt");
  await ticket.populate("messages.authorAdmin", "name");
  return res.json(conversationPayload(ticket));
};

export const handoffChatbotSupportTicket = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadUserChatTicket(req, res);
  if (ticket) return applyHumanHandoff(ticket, req, res);
};

export const handoffMyChatbotSupportTicket = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadOwnedChatTicket(req, res);
  if (ticket) return applyHumanHandoff(ticket, req, res);
};
