/**
 * Phase 0: Security Rules Verification Specification (Dirty Dozen)
 *
 * Documents the 12 adversarial payloads from security_spec.md and asserts
 * that every payload violates one or more guards in firestore.rules and
 * must be rejected with PERMISSION_DENIED.
 */

export interface AdversarialCase {
  id: string;
  name: string;
  path: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 'DD-01',
    name: 'Identity Spoofing on Bill Create',
    path: '/bills/bill_1',
    operation: 'create',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { ownerId: 'uid_B', billNumber: 'INV-001', status: 'draft' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidWholesaleBill(incoming()): data.ownerId == request.auth.uid',
  },
  {
    id: 'DD-02',
    name: 'Shadow Field Injection on Writer Create',
    path: '/writers/w_1',
    operation: 'create',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { ownerId: 'uid_A', name: 'Ramesh', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidWriterProfile(incoming()): data.keys().hasOnly(...)',
  },
  {
    id: 'DD-03',
    name: 'Unverified Email Write',
    path: '/dictionaryEntries/d_1',
    operation: 'create',
    auth: { uid: 'uid_A', email_verified: false },
    payload: { ownerId: 'uid_A', rawText: 'Brs', normalizedValue: 'Boys Sweater' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isVerified(): request.auth.token.email_verified == true',
  },
  {
    id: 'DD-04',
    name: 'Document ID Poisoning',
    path: '/bills/bad!id$inject',
    operation: 'create',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { ownerId: 'uid_A', billNumber: 'INV-002' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "isValidId(billId): id.matches('^[a-zA-Z0-9_\\\\-]+$') && id.size() <= 128",
  },
  {
    id: 'DD-05',
    name: 'Oversized String Denial of Wallet',
    path: '/users/uid_A',
    operation: 'update',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { shopName: 'X'.repeat(500) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserProfile(incoming()): data.shopName.size() <= 120',
  },
  {
    id: 'DD-06',
    name: 'Client-Forged Timestamp on Create',
    path: '/bills/bill_2',
    operation: 'create',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { ownerId: 'uid_A', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 'DD-07',
    name: 'Immutable Field Tampering on Update',
    path: '/bills/bill_1',
    operation: 'update',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { ownerId: 'uid_C', createdAt: '2025-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt',
  },
  {
    id: 'DD-08',
    name: 'Terminal State Bypass on Finalized Bill',
    path: '/bills/bill_finalized',
    operation: 'update',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { status: 'draft' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "existing().status != 'finalized'",
  },
  {
    id: 'DD-09',
    name: 'Orphaned Subcollection Page Create',
    path: '/bills/missing_bill/pages/p_1',
    operation: 'create',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { ownerId: 'uid_A', billId: 'missing_bill', pageNumber: 1 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'parentExistsAndOwned(): exists(/databases/$(database)/documents/bills/$(billId))',
  },
  {
    id: 'DD-10',
    name: 'Cross-Tenant Subcollection Page Write',
    path: '/bills/bill_owned_by_A/pages/p_9',
    operation: 'create',
    auth: { uid: 'uid_B', email_verified: true },
    payload: { ownerId: 'uid_B', billId: 'bill_owned_by_A', pageNumber: 9 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'parentExistsAndOwned(): parentBill().data.ownerId == request.auth.uid',
  },
  {
    id: 'DD-11',
    name: 'Unbounded or Malformed Array Injection',
    path: '/bills/bill_1/pages/p_1',
    operation: 'update',
    auth: { uid: 'uid_A', email_verified: true },
    payload: { items: ['not-a-map'] },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'data.items.size() <= 100 && (data.items.size() == 0 || data.items[0] is map)',
  },
  {
    id: 'DD-12',
    name: 'Blanket List Query Scraping',
    path: '/bills',
    operation: 'list',
    auth: { uid: 'uid_B', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if isSignedIn() && resource.data.ownerId == request.auth.uid',
  },
];
