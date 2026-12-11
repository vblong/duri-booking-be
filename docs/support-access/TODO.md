# Support Access — Deferred / TODO

Các hạng mục dưới đây **chưa làm** trong phiên bản đầu (theo quyết định ngày 08/12/2026).
Bản đầu chỉ tập trung vào: cấp/thu hồi quyền support, studio role full permission, hết hạn tự động.

## 3.10 Audit & thông báo

- [ ] **Thông báo cho chủ salon** khi có support access được cấp:
  - email "Duri Support đã được cấp quyền truy cập salon đến `{{expiresAt}}`"
  - email khi quyền bị thu hồi / hết hạn
  - dùng `MailSenderService` sẵn có, template đa ngôn ngữ (en/de/vi)
- [ ] **Event bus**: phát `SupportAccess.Granted`, `SupportAccess.Revoked`, `SupportAccess.Expired`
  để các module khác (notification preferences, analytics) có thể lắng nghe.
- [ ] **Audit log / lịch sử truy cập**:
  - hiện tại `studio_support_access` bị **hard delete** khi revoke/hết hạn nên không còn dấu vết.
  - nếu cần lịch sử, thêm bảng `studio_support_access_history` (hoặc chuyển sang soft delete)
    ghi: `studioId`, `userId`, `grantedBy`, `revokedBy`, `reason`, `expiresAt`, `revokedAt`.
- [ ] **Log truy cập dữ liệu khách hàng** trong thời gian support (phục vụ GDPR / điều tra sự cố):
  actorId + studioId + endpoint + resourceId.
- [ ] **Cảnh báo nội bộ** khi support access được cấp cho salon thuộc danh sách nhạy cảm,
  hoặc khi một moderator giữ quyền quá lâu / cấp nhiều salon cùng lúc.
- [ ] **Notification in-app** cho moderator biết thời gian support còn lại
  (hiện chỉ có endpoint `GET /studio/:studioId/my-support-access`).

## Khác

- [ ] Read-only support mode (env `SUPPORT_ACCESS_READONLY`) nếu sau này muốn giới hạn
      các quyền `.manage/.delete/.export`.
- [ ] Dọn dẹp `studio_role` "Duri Support" khi salon không còn grant active
      (bản đầu giữ lại để tái sử dụng, role bị ẩn khỏi UI và chặn chỉnh sửa).
- [ ] Trang admin UI: danh sách grant, countdown, nút gia hạn / thu hồi.
