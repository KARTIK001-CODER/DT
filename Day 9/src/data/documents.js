export function createInitialDocuments() {
  return [
    {
      id: "doc-101",
      title: "Q4 Security & Access Control Policy",
      currentVersion: 3,
      status: "pending_approval",
      versions: [
        {
          version: 1,
          author: "alice@docflow.internal",
          summary: "Initial draft of Q4 access policy",
          createdAt: "2026-11-28T09:00:00Z",
          approval: { status: "superseded", by: null, at: null }
        },
        {
          version: 2,
          author: "alice@docflow.internal",
          summary: "Added MFA grace period and contractor rules",
          createdAt: "2026-11-30T14:20:00Z",
          approval: { status: "rejected", by: "carol@docflow.internal", at: "2026-12-01T10:15:00Z", note: "Clarify token TTL" }
        },
        {
          version: 3,
          author: "alice@docflow.internal",
          summary: "Set bearer token TTL to 15m and added audit logging",
          createdAt: "2026-12-02T11:30:00Z",
          approval: { status: "pending", by: null, at: null }
        }
      ]
    },
    {
      id: "doc-102",
      title: "Vendor SLA Addendum v2",
      currentVersion: 2,
      status: "approved",
      versions: [
        {
          version: 1,
          author: "bob@docflow.internal",
          summary: "Initial SLA uptime targets (99.9%)",
          createdAt: "2026-11-20T08:00:00Z",
          approval: { status: "superseded", by: null, at: null }
        },
        {
          version: 2,
          author: "bob@docflow.internal",
          summary: "Updated incident response SLA to 30 minutes",
          createdAt: "2026-11-25T16:45:00Z",
          approval: { status: "approved", by: "carol@docflow.internal", at: "2026-11-26T09:10:00Z", note: "Approved by Legal & Ops" }
        }
      ]
    }
  ];
}

export const ROLE_PERMISSIONS = {
  viewer: { canRead: true, canCreateVersion: false, canApprove: false },
  editor: { canRead: true, canCreateVersion: true, canApprove: false },
  approver: { canRead: true, canCreateVersion: false, canApprove: true },
  admin: { canRead: true, canCreateVersion: true, canApprove: true }
};
