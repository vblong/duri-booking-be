// always copy the same list to frontend
export const StudioPermission = {
  // studio
  STUDIO_READ: "studio.read",
  STUDIO_MANAGE: "studio.manage",

  // booking
  BOOKING_READ: "booking.read",
  BOOKING_READ_OTHER: "booking.read.other",
  BOOKING_CREATE: "booking.create",
  BOOKING_CREATE_OTHER: "booking.create.other",
  BOOKING_TIME_MANAGE: "booking.time.manage",
  BOOKING_NOTE_MANAGE: "booking.note.manage",
  BOOKING_EMPLOYEE_MANAGE: "booking.employee.manage",
  BOOKING_UPDATEDAT_READ: "booking.updatedat.read", // By commenting this permission, no one can see the last updated time of the booking. Safer in terms of tax office issues
  BOOKING_CANCELLATION_MANAGE: "booking.cancellation.manage", // Allows a role to cancel/delete a booking. Not granted to the default employee role
  BOOKING_WAITLIST_READ: "booking.waitlist.read",
  BOOKING_WAITLIST_MANAGE: "booking.waitlist.manage",

  // service
  SERVICE_READ: "service.read",
  SERVICE_MANAGE: "service.manage",

  // Employee
  EMPLOYEE_CREATE: "employee.create",
  EMPLOYEE_DELETE: "employee.delete",
  EMPLOYEE_INFO_READ: "employee.info.read",
  EMPLOYEE_INFO_MANAGE: "employee.info.manage",
  EMPLOYEE_PICTURE_READ: "employee.picture.read",
  EMPLOYEE_PICTURE_MANAGE: "employee.picture.manage",
  EMPLOYEE_SHIFT_READ: "employee.shift.read",
  EMPLOYEE_SHIFT_MANAGE: "employee.shift.manage",
  EMPLOYEE_SERVICE_READ: "employee.service.read",
  EMPLOYEE_SERVICE_MANAGE: "employee.service.manage",
  EMPLOYEE_NOTIFICATION_READ: "employee.notification.read",
  EMPLOYEE_NOTIFICATION_MANAGE: "employee.notification.manage",
  EMPLOYEE_ROLE_READ: "employee.role.read", // Read other employee's role
  EMPLOYEE_ROLE_MANAGE: "employee.role.manage", // Manage other employee's role
  EMPLOYEE_ROLE_PERMISSION_READ: "employee.role.permission.read", // Read a studio's role details
  EMPLOYEE_ROLE_PERMISSION_MANAGE: "employee.role.permission.manage", // Manage a studio's role details

  // Customer
  CUSTOMER_BASIC_READ: "customer.basic.read",
  CUSTOMER_BASIC_MANAGE: "customer.basic.manage",
  CUSTOMER_CONTACT_READ: "customer.contact.read",
  CUSTOMER_CONTACT_MANAGE: "customer.contact.manage",
  CUSTOMER_HISTORY_READ: "customer.history.read",
  CUSTOMER_HISTORY_MANAGE: "customer.history.manage",
  CUSTOMER_DELETE: "customer.delete",

  // Customer tag
  CUSTOMER_TAG_READ: "customerTag.read",
  CUSTOMER_TAG_MANAGE: "customerTag.manage",

  // Analytics
  ANALYTICS_READ: "analytics.read",
  ANALYTICS_EXPORT: "analytics.export",

  // resource
  RESOURCE_READ: "resource.read",
  RESOURCE_MANAGE: "resource.manage",
} as const;

export type StudioPermissionKey =
  (typeof StudioPermission)[keyof typeof StudioPermission];

export function defaultEmployeeRolePermissions() {
  return [
    StudioPermission.BOOKING_READ,
    StudioPermission.BOOKING_CREATE_OTHER,
    StudioPermission.BOOKING_NOTE_MANAGE,
    
    StudioPermission.EMPLOYEE_INFO_READ,
    StudioPermission.EMPLOYEE_ROLE_READ,
    
    StudioPermission.CUSTOMER_BASIC_READ,
    StudioPermission.CUSTOMER_TAG_READ,
  ];
}

/**
 * Temporary support accounts (global role "moderator") get the full permission
 * set. The scope is always limited to the studio they were granted access to.
 */
export function supportRolePermissions(): StudioPermissionKey[] {
  return Object.values(StudioPermission);
}
