export const Constants = {
  EURO_SYMBOL: "€",
  // TODO(security): this is milliseconds, but jsonwebtoken reads a number as SECONDS, so access tokens live ~19 years (7000 days). Used as expiresIn in auth_routes.ts. Fix: pass ACCESS_TOKEN_TTL / 1000 there. Only new tokens get the short life; existing ones stay valid until JWT_SECRET is rotated or the legacy secret is disabled.
  ACCESS_TOKEN_TTL: 604_800_000, // 7 days
  // ACCESS_TOKEN_TTL: 15, // 15 secs for testing
  REFRESH_TOKEN_TTL: 2_592_000_000, // 30 days
  STUDIO_MEMBER_TOKEN_TTL: 604_800_000, // 7 days,
  EXPIRED_INVITATION_RETENTION_DAYS: 30, // unaccepted invitations are deleted this many days after expiry
  ROLE_MANAGER_LEVEL: 25,
  ROLE_CUSTOMER_LEVEL: 10,
  ROLE_OBSERVER_LEVEL: 1,
  ROLE_ADMIN_LEVEL: 9999,
  CUSTOMER: {
    VIP_REQUIRED_VISITS: 3,
    CHURN_RISK_LAST_VISIT_LARGER_THAN: 60,
    LOYAL_LAST_VISIT_WITHIN_DAYS: 30,
  },
  PASSWORD_LENGTH: 6,
};
