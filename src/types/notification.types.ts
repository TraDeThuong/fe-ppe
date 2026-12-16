import type { PaginationMeta } from "./rbac.types";

/**
 * Contract Trung tâm Thông báo & Cảnh báo an toàn (Notification Service).
 * Nguồn đối chiếu Backend:
 * - Prisma Schema: smart-ppe-notification-service/prisma/schema.prisma
 * - DTOs & Validation: smart-ppe-notification-service/src/modules/notification/notification.dto.ts & notification.validation.ts
 * - Routes: smart-ppe-notification-service/src/modules/notification/notification.route.ts
 * - Constants: smart-ppe-notification-service/src/common/constants/notification.constant.ts
 */

// ============================================================================
// 1. HẰNG SỐ & ENUMS (CONSTANTS & TYPES)
// ============================================================================

export const NOTIFICATION_SEVERITY = {
  LOW: "LOW",
  NORMAL: "NORMAL",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;

export type NotificationSeverity =
  (typeof NOTIFICATION_SEVERITY)[keyof typeof NOTIFICATION_SEVERITY];

export const NOTIFICATION_CHANNEL = {
  IN_APP: "IN_APP",
  WEB: "WEB",
  EMAIL: "EMAIL",
  ZALO_BOT: "ZALO_BOT",
  WEBHOOK: "WEBHOOK",
} as const;

export type NotificationChannel =
  (typeof NOTIFICATION_CHANNEL)[keyof typeof NOTIFICATION_CHANNEL];

export const NOTIFICATION_STATUS = {
  PENDING: "PENDING",
  SENT: "SENT",
  FAILED: "FAILED",
  READ: "READ",
} as const;

export type NotificationStatus =
  (typeof NOTIFICATION_STATUS)[keyof typeof NOTIFICATION_STATUS];

export const NOTIFICATION_TYPE = {
  SYSTEM: "SYSTEM",
  ALERT: "ALERT",
  INFO: "INFO",
  SUCCESS: "SUCCESS",
  WARNING: "WARNING",
  PPE_VIOLATION: "PPE_VIOLATION",
} as const;

export type NotificationType =
  (typeof NOTIFICATION_TYPE)[keyof typeof NOTIFICATION_TYPE];

export const NOTIFICATION_TEMPLATE_CODE = {
  PPE_VIOLATION_ALERT: "PPE_VIOLATION_ALERT",
  INCIDENT_ASSIGNED: "INCIDENT_ASSIGNED",
  INCIDENT_RESOLVED: "INCIDENT_RESOLVED",
  VERIFY_EMAIL: "VERIFY_EMAIL",
  RESET_PASSWORD: "RESET_PASSWORD",
  NEW_DEVICE_ALERT: "NEW_DEVICE_ALERT",
  WELCOME: "WELCOME",
  PASSWORD_CHANGED: "PASSWORD_CHANGED",
  ROLE_ASSIGNED: "ROLE_ASSIGNED",
  ACTIVITY_SUMMARY_DIGEST: "ACTIVITY_SUMMARY_DIGEST",
  CUSTOM: "CUSTOM",
} as const;

export type NotificationTemplateCode =
  (typeof NOTIFICATION_TEMPLATE_CODE)[keyof typeof NOTIFICATION_TEMPLATE_CODE];

// ============================================================================
// 2. DTOs HỘP THƯ THÔNG BÁO (NOTIFICATION INBOX)
// ============================================================================

export interface NotificationItemDto {
  id: string;
  userId: string;
  incidentId: string | null;
  templateId: string | null;
  channel: NotificationChannel;
  title: string;
  content: string;
  severity: NotificationSeverity;
  status: NotificationStatus;
  sentAt: string | Date | null;
  readAt: string | Date | null;
  archivedAt?: string | Date | null;
  createdAt: string | Date;
  isRead?: boolean;
  type?: string;
  actionUrl?: string | null;
  evidenceUrl?: string | null;
  /** Danh sách đầy đủ các kênh đã phát cho cùng một thông báo sau khi gộp bản ghi đa kênh */
  deliveredChannels?: NotificationChannel[];
  /** Danh sách ID các bản ghi cùng sở hữu đã được gộp (để đồng bộ đánh dấu đã đọc / xóa) */
  mergedIds?: string[];
  /** Danh sách ID chưa đọc trong nhóm đã gộp */
  unreadIds?: string[];
  metadata?: {
    cameraCode?: string;
    cameraId?: string;
    siteName?: string;
    siteId?: string;
    zoneName?: string;
    violationType?: string;
    [key: string]: unknown;
  };
}

export interface ListNotificationsQuery {
  page?: number;
  limit?: number;
  isRead?: boolean;
  status?: string;
  severity?: NotificationSeverity;
  channel?: NotificationChannel;
  incidentId?: string;
  type?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  archived?: boolean;
}

export interface NotificationListResponse {
  data: NotificationItemDto[];
  meta: PaginationMeta;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

// ============================================================================
// 3. DTOs CẤU HÌNH KÊNH & CHỐNG ALERT FATIGUE (PREFERENCES)
// ============================================================================

export interface NotificationPreferenceDto {
  id: string;
  userId: string;
  channel: NotificationChannel;
  enabled: boolean;
  severityThreshold: NotificationSeverity;
  createdAt: string | Date;
  updatedAt: string | Date;
}

/**
 * Kênh người dùng tự cấu hình được trong /notifications
 * (khớp SUPPORTED_PREFERENCE_CHANNELS của BE: IN_APP, EMAIL, ZALO_BOT).
 * WEBHOOK là cấu hình cấp hệ thống (Outbound Webhooks tại /integrations),
 * notification-service không lưu URL đích theo từng người dùng.
 * Bật ZALO_BOT yêu cầu đã liên kết Zalo Bot (BE trả 400 VALIDATION_ERROR nếu chưa).
 */
export type PersonalNotificationPreferenceChannel = Extract<
  NotificationChannel,
  "IN_APP" | "EMAIL" | "ZALO_BOT"
>;

export interface UpdateNotificationPreferencePayload {
  channel: PersonalNotificationPreferenceChannel;
  enabled: boolean;
  severityThreshold?: NotificationSeverity;
}

// ============================================================================
// 4. DTOs MẪU THÔNG BÁO (NOTIFICATION TEMPLATES)
// ============================================================================

export interface NotificationTemplateItemDto {
  id: string;
  code: string;
  name: string;
  channel: NotificationChannel;
  subjectTemplate: string | null;
  contentTemplate: string;
  status: "ACTIVE" | "INACTIVE";
  description?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface TemplateQueryParams {
  page?: number;
  limit?: number;
  channel?: string;
  status?: string;
  search?: string;
}

export interface TemplateListResponse {
  data: NotificationTemplateItemDto[];
  meta: PaginationMeta;
}

export interface CreateNotificationTemplatePayload {
  code: string;
  name: string;
  channel: NotificationChannel;
  subjectTemplate?: string | null;
  contentTemplate: string;
  status?: "ACTIVE" | "INACTIVE";
  description?: string;
}

export interface UpdateNotificationTemplatePayload {
  name?: string;
  channel?: NotificationChannel;
  subjectTemplate?: string | null;
  contentTemplate?: string;
  status?: "ACTIVE" | "INACTIVE";
  description?: string;
}

export interface PreviewTemplatePayload {
  variables: Record<string, unknown>;
}

export interface PreviewTemplateResponse {
  code: string;
  subject: string | null;
  title: string | null;
  content: string;
  html?: string;
}

export interface TestSendTemplatePayload {
  toEmail?: string;
  variables: Record<string, unknown>;
  channels?: NotificationChannel[];
}

// ============================================================================
// 5. DTOs NHẬT KÝ HÀNG ĐỢI EMAIL (EMAIL QUEUE & LOGS)
// ============================================================================

export interface EmailLogItemDto {
  id: string;
  userId: string | null;
  toEmail: string;
  subject: string;
  templateKey: string;
  templateData: unknown;
  status: "PENDING" | "PROCESSING" | "SENT" | "FAILED";
  attempts: number;
  lastError: string | null;
  sentAt: string | Date | null;
  createdAt: string | Date;
  updatedAt?: string | Date;
}

export interface EmailLogsQueryParams {
  page?: number;
  limit?: number;
  status?: string;
  toEmail?: string;
  fromDate?: string;
  toDate?: string;
  archived?: boolean;
}

export interface EmailLogsListResponse {
  data: EmailLogItemDto[];
  meta: PaginationMeta;
}

// ============================================================================
// 6. DTOs PHÁT THÔNG BÁO HỆ THỐNG & CHỈ ĐỊNH (BROADCAST & SEND)
// ============================================================================

export interface BroadcastNotificationPayload {
  title: string;
  content: string;
  severity?: NotificationSeverity;
  type?: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

export interface SendNotificationPayload {
  userIds: string[];
  channels: NotificationChannel[];
  title: string;
  content: string;
  severity?: NotificationSeverity;
  type?: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
  templateKey?: string;
  templateData?: Record<string, unknown>;
  recipientEmails?: Record<string, string> | string[];
}

export interface DispatchIncidentNotificationPayload {
  incidentId: string;
  siteId?: string;
  cameraId?: string;
  cameraCode?: string;
  siteName?: string;
  violationType: string;
  severity: NotificationSeverity;
  description?: string;
  evidenceUrl?: string;
  detectedAt?: string;
  recipientUserIds?: string[];
  channels?: NotificationChannel[];
  recipientEmails?: Record<string, string> | string[];
}

export interface DispatchIncidentNotificationResult {
  incidentId: string;
  dispatchedCount: number;
  channels: NotificationChannel[];
  notifications: Array<{ id: string; userId: string; channel: NotificationChannel; status: string }>;
}

// ============================================================================
// 7. DTOs KÊNH ZALO BOT PLATFORM (ZALO_BOT)
// Nguồn: smart-ppe-notification-service/src/modules/zalo-bot/zalo-bot.dto.ts
// ============================================================================

export type ZaloBotMode = "disabled" | "polling" | "webhook";

export type ZaloChatType = "PRIVATE" | "GROUP";

export interface ZaloBotBindingDto {
  id: string;
  userId: string;
  /** chatId đã che bớt, ví dụ "1234****7890" */
  chatIdMasked: string;
  chatType: ZaloChatType | string;
  displayName: string | null;
  linkedAt: string;
  updatedAt: string;
}

export interface ZaloBotStatusDto {
  botConfigured: boolean;
  botMode: ZaloBotMode;
  botAccountName: string | null;
  botUrl?: string | null;
  canJoinGroups: boolean;
  linked: boolean;
  binding: ZaloBotBindingDto | null;
}

export interface ZaloLinkTokenDto {
  /** Mã dùng 1 lần dạng PPE-XXXXXXXXXXXX (12 ký tự hex), hết hạn sau 10 phút */
  code: string;
  /** Lệnh gửi cho Bot trên Zalo: "/link PPE-XXXXXXXXXXXX" */
  command: string;
  expiresAt: string;
  expiresInSeconds: number;
  botAccountName: string | null;
  botUrl?: string | null;
  botConfigured: boolean;
}

export interface SendZaloTestPayload {
  /** Tối đa 500 ký tự; bỏ trống để BE dùng nội dung mặc định */
  message?: string;
}

export interface ZaloTestResultDto {
  messageId: string;
}

export interface ZaloUnlinkResultDto {
  unlinked: boolean;
}

/** Payload SSE notification:zalo_linked */
export interface ZaloLinkedEventPayload {
  binding: ZaloBotBindingDto;
  linkedAt: string;
}

/** Payload SSE notification:zalo_unlinked */
export interface ZaloUnlinkedEventPayload {
  unlinkedAt: string;
}

export interface ZaloAdminBotInfoDto {
  mode: ZaloBotMode;
  bot: {
    id: string;
    account_name: string;
    account_type?: string;
    can_join_groups?: boolean;
  } | null;
  webhook: {
    url?: string;
    updated_at?: number;
  };
}

export interface ZaloAdminWebhookResultDto {
  url: string;
  updated_at: number;
  verification?: {
    ok: boolean;
    url?: string;
    outcome?: string;
    hint?: string;
  };
}
