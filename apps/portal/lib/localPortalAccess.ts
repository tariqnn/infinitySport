import { getFirestore } from './firebase-admin';

export type LocalPortalStaffContext = {
  uid: string;
  companyId: string;
  firestore: ReturnType<typeof getFirestore>;
};

export type LocalPortalStaffContextResult =
  | LocalPortalStaffContext
  | { error: string; status: 500 };

/**
 * Local-only preview identity. This is disabled in production regardless of
 * environment variables; it is intended for the private emulator workflow.
 */
export function getLocalPortalStaffContext():
  | LocalPortalStaffContextResult
  | null {
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.PORTAL_LOCAL_SINGLE_USER_NO_AUTH !== '1'
  ) {
    return null;
  }

  const companyId = String(
    process.env.PORTAL_LOCAL_SINGLE_USER_COMPANY_ID ||
    process.env.PORTAL_COMPANY_ID ||
    '',
  ).trim();
  if (!companyId) {
    return {
      error: 'Set PORTAL_LOCAL_SINGLE_USER_COMPANY_ID for local preview.',
      status: 500,
    };
  }

  return {
    uid: 'local-single-user',
    companyId,
    firestore: getFirestore(),
  };
}
