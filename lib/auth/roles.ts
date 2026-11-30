export type MembershipRole = "owner" | "manager" | "accountant";

export const ROLE_PERMISSIONS = {
  farms: ["owner", "manager"] as MembershipRole[],
  labour: ["owner", "manager"] as MembershipRole[],
  attendance: ["owner", "manager"] as MembershipRole[],
  fertiliser: ["owner", "manager"] as MembershipRole[],
  accounts: ["owner", "accountant"] as MembershipRole[],
  payroll: ["owner", "accountant"] as MembershipRole[],
  privateDocs: ["owner"] as MembershipRole[],
  users: ["owner"] as MembershipRole[],
  settings: ["owner", "manager", "accountant"] as MembershipRole[],
  dashboard: ["owner", "manager", "accountant"] as MembershipRole[],
} as const;

export type Permission = keyof typeof ROLE_PERMISSIONS;

export function can(role: MembershipRole, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[permission] as readonly MembershipRole[]).includes(
    role
  );
}
