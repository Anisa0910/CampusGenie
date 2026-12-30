import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  ApiClientError,
  approveAdminRequest,
  fetchAdminAccounts,
  fetchAdminRequests,
  rejectAdminRequest,
} from '../../services/apiClient';
import type { AdminAccountRecord, AdminRequestRecord } from '../../types/chat';
import { SectionCard } from '../ui/SectionCard';

export function AdminAccessManager({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [requests, setRequests] = useState<AdminRequestRecord[]>([]);
  const [accounts, setAccounts] = useState<AdminAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectReasonById, setRejectReasonById] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [reqRes, accRes] = await Promise.all([
        fetchAdminRequests(),
        fetchAdminAccounts(),
      ]);
      setRequests(reqRes.requests);
      setAccounts(accRes.accounts);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load administrator requests and accounts.',
      );
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleApprove = async (id: string) => {
    setBusyId(id);
    setError(null);
    setFeedback(null);
    try {
      const res = await approveAdminRequest(id);
      setFeedback(`Approved administrator account for ${res.account.fullName} (${res.account.email}).`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to approve request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    setBusyId(id);
    setError(null);
    setFeedback(null);
    try {
      const reason = rejectReasonById[id]?.trim() || undefined;
      const res = await rejectAdminRequest(id, reason);
      setFeedback(`Rejected administrator request for ${res.request.fullName}.`);
      setRejectReasonById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reject request.');
    } finally {
      setBusyId(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <SectionCard>
        <div className="flex items-start gap-3 text-sm text-[#A1AABD]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
          <div>
            <h3 className="font-display font-semibold text-[#F8FAFC]">Super Admin Access Required</h3>
            <p className="mt-1 text-xs leading-relaxed">
              Only an authorized Super Admin can review, approve, or reject administrator account requests.
            </p>
          </div>
        </div>
      </SectionCard>
    );
  }

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const reviewedRequests = requests.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
            Admin Requests &amp; Approved Accounts
          </h2>
          <p className="text-xs text-[#A1AABD]">
            Approve or reject incoming administrator access requests. Approved accounts can access the Admin Dashboard.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#151E33] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:bg-[#1B2640] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-900/50 bg-red-950/40 p-3.5 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {feedback ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-900/50 bg-emerald-950/40 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {/* Pending Requests */}
      <SectionCard>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-[#F8FAFC]">
            <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Pending Requests ({pendingRequests.length})</span>
          </h3>
        </div>

        {loading && pendingRequests.length === 0 ? (
          <div className="flex items-center gap-2 py-6 text-xs text-[#A1AABD]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading requests...</span>
          </div>
        ) : pendingRequests.length === 0 ? (
          <p className="py-4 text-xs text-[#A1AABD]">No pending administrator requests at this time.</p>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-white/[0.08] bg-[#10172A] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">{req.fullName}</p>
                    <p className="text-xs text-[#A1AABD]">
                      {req.email} · {req.department}
                    </p>
                  </div>
                  <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                    Pending Review
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#CBD5E1]">{req.reason}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Optional rejection reason..."
                    value={rejectReasonById[req.id] ?? ''}
                    onChange={(e) =>
                      setRejectReasonById((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    className="min-w-[200px] flex-1 rounded-lg border border-white/[0.08] bg-[#090D1A] px-3 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#8B5CF6] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => void handleApprove(req.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {busyId === req.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => void handleReject(req.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600/80 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Approved Admin Accounts */}
      <SectionCard>
        <h3 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-[#F8FAFC]">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>Approved Administrator Accounts ({accounts.length})</span>
        </h3>
        {accounts.length === 0 ? (
          <p className="py-2 text-xs text-[#A1AABD]">
            No additional approved administrator accounts yet. Only the primary Super Admin is active.
          </p>
        ) : (
          <div className="space-y-2.5">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#10172A] p-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#F8FAFC]">{acc.fullName}</p>
                  <p className="text-[11px] text-[#A1AABD]">
                    {acc.email} · {acc.department}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-[#A78BFA]">
                    {acc.isSuperAdmin ? 'Super Admin' : 'Admin'}
                  </span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                      acc.status === 'active'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-red-500/15 text-red-300'
                    }`}
                  >
                    {acc.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Review History */}
      {reviewedRequests.length > 0 ? (
        <SectionCard>
          <h3 className="mb-4 font-display text-base font-semibold text-[#F8FAFC]">
            Reviewed Requests ({reviewedRequests.length})
          </h3>
          <div className="space-y-2">
            {reviewedRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#10172A] p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#F8FAFC]">
                    {req.fullName}{' '}
                    <span className="font-normal text-[#A1AABD]">({req.email})</span>
                  </p>
                  {req.rejectionReason ? (
                    <p className="mt-0.5 text-[11px] text-red-300">Reason: {req.rejectionReason}</p>
                  ) : null}
                </div>
                <span
                  className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold capitalize ${
                    req.status === 'approved'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-red-500/15 text-red-300'
                  }`}
                >
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
