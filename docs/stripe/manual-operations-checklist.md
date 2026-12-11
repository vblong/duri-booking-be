# Stripe – Checklist vận hành thủ công

Cập nhật: 2026-12-11

Tài liệu này liệt kê các việc **phải làm tay** cho từng tình huống thanh toán/subscription.
Code webhook: `src/modules/payments/payment.routes.ts`.

---

## 0. Bối cảnh cần nhớ

- Webhook endpoint là theo **Stripe account**, không theo product/payment link.
- App chỉ xử lý event có `metadata.user_id`. Event khác trả `200 { ignored: true }` và **không ghi DB**.
- Payment link tạo tay **không có metadata** → app bỏ qua → **phải set subscription tay**.
- Không có auto-expiry theo `currentPeriodEnd`. Status chỉ đổi khi có webhook hoặc khi set tay.
- Status hợp lệ trong app: `trialing`, `active`, `past_due`, `cancelled` (không có `inactive`).
- `subscription_plan.code` **phải bằng Stripe price id** (`price_...`), nếu không webhook sẽ lỗi `"Error getting plan"`.
- User cần role `manager` (hoặc admin) mới tạo/quản lý studio được.

### Sự kiện → app tự làm gì

| Sự kiện | App tự xử lý | Việc thủ công |
|---|---|---|
| Khách tự mua qua app (có `user_id`) | Tạo/cập nhật `subscription_user`, lưu invoice | Kiểm tra kết quả, xử lý nếu event lỗi |
| Khách trả qua payment link tay | Bỏ qua (`ignored`) | Set subscription ACTIVE, sau đó CANCELLED khi dừng |
| Khách bấm huỷ trong app | Gọi `cancel_at_period_end`, set `cancelled` (sớm) | Quyết định giữ access đến hết kỳ hay không |
| Thanh toán thất bại | Chỉ log (TODO) | Theo dõi, liên hệ khách, set `past_due`/`cancelled` |
| Hết hạn tự nhiên | Không làm gì | Rà soát định kỳ, set `cancelled` |
| Refund / chargeback | Không xử lý | Set `cancelled`, ghi chú |

---

## 1. One-time setup (làm một lần)

- [ ] Webhook endpoint trỏ đúng `https://<domain>/api/stripe/webhook`.
- [ ] Webhook secret trong `.env` (`STRIPE_WEBHOOK_SECRET`) khớp endpoint (sandbox và production là 2 secret khác nhau).
- [ ] Endpoint đã bật các event cần thiết: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
- [ ] Kiểm tra **API version của webhook endpoint** trong Dashboard (Developers → Webhooks → endpoint). Payload thực tế do version này quyết định, không phải `apiVersion` trong code.
- [ ] Mọi `subscription_plan.code` khớp price id: `SELECT id, code, name FROM subscription_plan;`
- [ ] Link admin tạo dùng trial do admin chọn (0–180 ngày, mặc định 30); checkout khách tự mua **không** có trial.
- [ ] Đã test bằng `stripe listen --forward-to localhost:3000/api/stripe/webhook` + `stripe trigger ...`.
- [ ] Đã test một payment link tay: log có `Stripe event ... ignored: no user_id metadata`, app không crash, không sinh invoice rác.

---

## 2. Khi tạo plan / price mới trên Stripe

- [ ] Tạo Product + Price trên Stripe (sandbox và live riêng).
- [ ] Tạo/cập nhật row `subscription_plan` với `code = <price_id>`, đúng `price`, `currency`, `interval`, `features`.
- [ ] Test checkout end-to-end ở sandbox.
- [ ] Nếu đổi giá của plan đang bán: tạo Price mới, cập nhật `code`, và lên kế hoạch migrate subscription cũ trên Stripe (không sửa price cũ tại chỗ).

---

## 3. Khi khách tự mua qua app (Stripe Checkout)

**Webhook tự chạy:** `checkout.session.completed`, `customer.subscription.created/updated`, `invoice.paid`.

- [ ] Mở Stripe Dashboard → Payments/Subscriptions, xác nhận thanh toán thành công.
- [ ] Kiểm tra row `subscription_user`:
  - [ ] `status` là `active`/`trialing` (không kẹt `cancelled`).
  - [ ] `provider = stripe`.
  - [ ] `providerCustomerId`, `providerSubId` đã có.
  - [ ] `currentPeriodEnd` đúng hạn kỳ.
  - [ ] `planId` đúng plan.
- [ ] Kiểm tra invoice: `SELECT * FROM subscription_user_invoice WHERE userId = '<user-id>' ORDER BY createdAt DESC;`
- [ ] Nếu status kẹt `cancelled`:
  - [ ] Xem log backend: `Some thing here?`, `Error getting plan`, HTTP 500.
  - [ ] Kiểm tra `subscription_plan.code` có bằng price id chưa.
  - [ ] Vào Dashboard → Webhooks → event bị lỗi → **Resend**.
  - [ ] Nếu vẫn lỗi, set tay về `active` theo mục 4 và ghi lại incident.
- [ ] Nếu user chưa có role manager: gán role để họ dùng được app.

---

## 4. Khi khách trả qua payment link thủ công (dịch vụ thêm)

Áp dụng cho: quản lý website, social media, hoặc dịch vụ ngoài plan. Stripe **không** có metadata user → app bỏ qua event.

### Trước khi gửi link

- [ ] Chốt nội dung dịch vụ, giá, chu kỳ (one-time hay recurring).
- [ ] Tạo payment link trên Stripe (đúng product/price, đúng mode).
- [ ] Ghi lại: link, `customer` id (nếu có), `subscription` id (nếu recurring), ngày bắt đầu/kết thúc dự kiến.
- [ ] Gửi link cho khách.

### Khi khách đã thanh toán

- [ ] Xác nhận trên Stripe: Payment/Subscription ở trạng thái thành công, đúng số tiền.
- [ ] Kiểm tra user chưa có row trùng: `SELECT * FROM subscription_user WHERE userId = '<user-id>';`
- [ ] Tạo subscription trong app (dùng API admin hoặc SQL), điền đủ:
  - [ ] `userId`
  - [ ] `planId` – plan tương ứng dịch vụ (tạo plan riêng nếu cần; nhớ `code` = price id nếu muốn webhook sau này hiểu).
  - [ ] `status = active`
  - [ ] `provider = stripe` (nếu có subscription trên Stripe) hoặc `manual` (nếu one-time/không theo dõi trên Stripe).
  - [ ] `providerCustomerId` – `cus_...` hoặc `MANUAL`.
  - [ ] `providerSubId` – `sub_...` hoặc `MANUAL` (cột NOT NULL, không được để trống).
  - [ ] `currentPeriodEnd` – hạn thực tế khách đã trả.
  - [ ] `pendingPlanId` – id của plan `free`.
- [ ] Đảm bảo user có role manager/admin nếu họ cần quản lý studio.
- [ ] Lưu ghi chú nội bộ: dịch vụ gì, bắt đầu/kết thúc, giá, kênh liên hệ.

### Khi khách dừng dịch vụ

- [ ] **Huỷ subscription trên Stripe** nếu là recurring (Dashboard → Subscriptions → Cancel). Nếu không huỷ, khách vẫn bị charge.
- [ ] Set app `status = cancelled` cho đúng row.
- [ ] Xác nhận không còn invoice/kỳ tiếp theo trên Stripe.
- [ ] Ghi lại ngày dừng và lý do.

> ⚠️ Nếu chỉ set `cancelled` trong app mà không huỷ trên Stripe, khách vẫn bị trừ tiền hàng kỳ.

### Mẫu gọi API admin

```http
POST /subscription-user
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "userId": "<user-id>",
  "planId": 2,
  "status": "active",
  "provider": "stripe",
  "providerCustomerId": "cus_xxx",
  "providerSubId": "sub_xxx",
  "currentPeriodEnd": "2027-01-12T00:00:00.000Z",
  "pendingPlanId": 1
}
```

Khi cập nhật: `PUT /subscription-user/:subId` **ghi đè toàn bộ** các field trên → phải gửi đầy đủ body, không gửi thiếu.

---

## 5. Khi khách huỷ subscription

**App hiện tại:** gọi `stripe.subscriptions.update(subId, { cancel_at_period_end: true })`; webhook `customer.subscription.updated` sẽ set app `cancelled` **ngay** (sớm hơn ngày hết hạn thực tế).

- [ ] Xác nhận trên Stripe: `cancel_at_period_end = true`, ngày kết thúc (`current_period_end`).
- [ ] Chọn chính sách:
  - [ ] (a) Chấp nhận cắt access ngay (đúng code hiện tại), hoặc
  - [ ] (b) Giữ access đến hết kỳ → set lại `status = active` + `currentPeriodEnd` tay, và ghi chú ngày cần hạ.
- [ ] Đến ngày kết thúc: kiểm tra Stripe đã chuyển `canceled`; xác nhận app `cancelled`.
- [ ] Kiểm tra invoice cuối cùng đã thu (nếu có).
- [ ] Nếu khách muốn tiếp tục: tạo checkout mới (không tái kích hoạt sub cũ).

---

## 6. Khi thanh toán thất bại (`invoice.payment_failed`)

**App hiện tại:** chỉ log, không đổi status.

- [ ] Theo dõi email/Dashboard: Payments → Failed, hoặc Subscriptions có `past_due`.
- [ ] Liên hệ khách, nhắc cập nhật phương thức thanh toán.
- [ ] Quyết định chính sách grace (ví dụ 3–7 ngày) và ghi lại.
- [ ] Trong thời gian grace: có thể giữ `active` hoặc set `past_due` (tùy mức độ chặn mong muốn).
- [ ] Nếu Stripe chuyển `unpaid`/`canceled`: set app `cancelled`.
- [ ] Nếu khách cập nhật thẻ và Stripe thu thành công: xác nhận app về `active` (webhook update có thể đã làm).
- [ ] Ghi lại lịch sử liên hệ.

---

## 7. Khi subscription hết hạn tự nhiên

**App hiện tại:** không có cron, không tự set `cancelled`.

- [ ] Rà soát định kỳ (tuần/tháng):
  ```sql
  SELECT * FROM subscription_user
  WHERE status IN ('active','trialing')
    AND currentPeriodEnd < NOW();
  ```
- [ ] Đối chiếu từng row với Stripe (sub còn sống hay đã `canceled`).
- [ ] Nếu đã hết hạn: set `status = cancelled`.
- [ ] Nếu khách muốn tiếp tục: gửi checkout/payment link mới.
- [ ] Trước khi hết hạn 3–7 ngày: chủ động liên hệ gia hạn.
- [ ] (Nên làm) Bổ sung cron tự expire để bỏ bước này.

---

## 8. Khi refund / chargeback

- [ ] Thực hiện refund trên Stripe.
- [ ] Nếu chấm dứt dịch vụ: huỷ subscription (nếu recurring) và set app `cancelled`.
- [ ] Kiểm tra invoice tương ứng trong `subscription_user_invoice`.
- [ ] Ghi chú lý do, số tiền, ngày.
- [ ] Với chargeback: theo dõi dispute trên Stripe, cung cấp bằng chứng nếu cần.

---

## 9. Kiểm tra định kỳ (tuần/tháng)

- [ ] **Reconcile Stripe ↔ app**:
  - [ ] Sub `active` trên Stripe nhưng app thiếu row → tạo tay.
  - [ ] App `active` nhưng Stripe đã `canceled` → set `cancelled`.
  - [ ] Sub quá `currentPeriodEnd` → xử lý theo mục 7.
- [ ] **Webhook health**: Dashboard → Webhooks → endpoint → xem failed deliveries, response 4xx/5xx; nếu endpoint bị disable thì bật lại và resend.
- [ ] **Log backend**: tìm các dòng
  - `Stripe event ... ignored: no user_id metadata` (bình thường với payment link tay)
  - `Error getting plan`
  - `Some thing here?`
  - response 500 từ webhook
- [ ] **Đối chiếu doanh thu**: tổng invoice Stripe vs `subscription_user_invoice`.
- [ ] **Backup** bảng `subscription_user`, `subscription_user_invoice`, `subscription_plan`.

---

## 10. Runbook: khách báo đã trả nhưng app chưa active

- [ ] Xác minh giao dịch trên Stripe (đúng account sandbox/live, đúng customer).
- [ ] Xác định event tương ứng trong Dashboard → Webhooks → tìm theo customer/subscription.
- [ ] Xem response code:
  - [ ] `200` → app đã nhận; kiểm tra DB (`subscription_user`).
  - [ ] `4xx/5xx` → xem log, sửa nguyên nhân, **Resend**.
- [ ] Kiểm tra `subscription_plan.code` có khớp price id.
- [ ] Nếu event không thể xử lý: set subscription tay theo mục 4.
- [ ] Ghi lại incident + cách khắc phục.

---

## Phụ lục A – Câu lệnh SQL hữu ích

```sql
-- Plan và price id
SELECT id, code, name, price, interval FROM subscription_plan;

-- Subscription của một user
SELECT * FROM subscription_user WHERE userId = '<user-id>';

-- Tìm theo Stripe id
SELECT * FROM subscription_user WHERE providerSubId = 'sub_xxx';
SELECT * FROM subscription_user WHERE providerCustomerId = 'cus_xxx';

-- Sub đã quá hạn nhưng vẫn active
SELECT * FROM subscription_user
WHERE status IN ('active','trialing') AND currentPeriodEnd < NOW();

-- Invoice gần nhất của user
SELECT * FROM subscription_user_invoice
WHERE userId = '<user-id>' ORDER BY createdAt DESC;

-- Tìm plan free
SELECT id, code, name FROM subscription_plan WHERE code = 'free';
```

## Phụ lục B – Mapping status Stripe → app

| Stripe status | App status |
|---|---|
| `active` | `active` |
| `trialing` | `trialing` |
| `past_due` | `past_due` |
| `unpaid`, `incomplete`, `incomplete_expired`, `paused`, `canceled` | `cancelled` (fallback) |

Lưu ý: Stripe dùng `canceled` (1 chữ L), app dùng `cancelled` (2 chữ L). Code tự fallback nên không crash, nhưng cần biết khi đối chiếu.

## Phụ lục C – Lưu ý đã biết (chưa sửa)

- [ ] Không auto-expiry theo `currentPeriodEnd` (mục 7).
- [ ] `cancel_at_period_end` bị set `cancelled` sớm (mục 5).
- [ ] `invoice.paid` lưu `lines[0].amount` thay vì `amount_paid`; không idempotent nên event gửi lại có thể tạo trùng.
- [ ] `invoice.payment_failed` chưa xử lý (mục 6).
- [ ] Luồng plan `free` dùng `where: { price: "free" }` trên cột integer → nhiều khả năng không tìm thấy plan. Nếu dùng luồng này, sửa thành `code: "free"` trước.
