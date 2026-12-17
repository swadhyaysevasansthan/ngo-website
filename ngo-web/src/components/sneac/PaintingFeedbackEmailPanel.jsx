import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'react-toastify';
import { schoolRegistrationAPI } from '../../utils/api';
import Card from '../Card1';
import Button from '../Button1';

const PaintingFeedbackEmailPanel = ({ onEmailsSent, onEmailUpdated }) => {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalPaintingSchools: 0,
    agreedCount: 0,
    pendingCount: 0,
    pendingNotEmailedCount: 0,
    pendingAlreadyEmailedCount: 0,
  });
  const [eligibleSchools, setEligibleSchools] = useState([]);
  const [responses, setResponses] = useState([]);
  const [showResponses, setShowResponses] = useState(false);

  // Batch selection controls
  const [emailedFilter, setEmailedFilter] = useState('not_emailed'); // 'not_emailed' | 'all_pending'
  const [search, setSearch] = useState('');
  const [batchCount, setBatchCount] = useState(50);
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Review / Typo-check step ('select' | 'review' | 'result')
  const [step, setStep] = useState('select');
  // Per-school email inclusion & "keep anyway" overrides during review
  const [emailPrefs, setEmailPrefs] = useState({}); // { [requestId]: { includeEmail1: bool, includeEmail2: bool, acknowledged1: bool, acknowledged2: bool } }
  const [editingSchoolId, setEditingSchoolId] = useState(null);
  const [editForm, setEditForm] = useState({ schoolEmail: '', schoolEmail2: '' });
  const [savingEmailId, setSavingEmailId] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendReport, setSendReport] = useState(null);
  const [showEmailPreview, setShowEmailPreview] = useState(false);

  const fetchEligible = useCallback(async () => {
    setLoading(true);
    try {
      const [eligRes, respRes] = await Promise.all([
        schoolRegistrationAPI.getEligiblePaintingFeedbackSchools(),
        schoolRegistrationAPI.listPaintingFeedbackResponses(),
      ]);
      const data = eligRes.data.data || [];
      setStats(eligRes.data.stats || {});
      setEligibleSchools(data);
      setResponses(respRes.data.data || []);

      // Default select first `batchCount` matching current filter
      const unemailed = data.filter((s) => !s.email_sent_at);
      const defaultPool = unemailed.length > 0 ? unemailed : data;
      const initialCount = Math.min(50, defaultPool.length);
      setBatchCount(initialCount);
      setSelectedIds(new Set(defaultPool.slice(0, initialCount).map((s) => s.request_id)));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load painting feedback data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEligible();
  }, [fetchEligible]);

  const filteredSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return eligibleSchools.filter((s) => {
      if (emailedFilter === 'not_emailed' && s.email_sent_at) return false;
      if (emailedFilter === 'emailed' && !s.email_sent_at) return false;
      if (!q) return true;
      return (
        s.school_name?.toLowerCase().includes(q) ||
        s.school_email?.toLowerCase().includes(q) ||
        s.school_email_2?.toLowerCase().includes(q) ||
        s.city?.toLowerCase().includes(q) ||
        s.mobile_number?.toLowerCase().includes(q) ||
        s.principal_phone?.toLowerCase().includes(q)
      );
    });
  }, [eligibleSchools, emailedFilter, search]);

  const applyBatchCount = (count) => {
    const safeCount = Math.max(0, Math.min(Number(count) || 0, filteredSchools.length));
    setBatchCount(safeCount);
    setSelectedIds(new Set(filteredSchools.slice(0, safeCount).map((s) => s.request_id)));
  };

  const toggleSchoolSelection = (requestId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(requestId)) next.delete(requestId);
      else next.add(requestId);
      return next;
    });
  };

  const selectedSchools = useMemo(
    () => eligibleSchools.filter((s) => selectedIds.has(s.request_id)),
    [eligibleSchools, selectedIds]
  );

  const handleProceedToReview = () => {
    if (selectedSchools.length === 0) {
      toast.error('Please select at least one school.');
      return;
    }

    // Initialize emailPrefs for selected schools
    const prefs = {};
    for (const s of selectedSchools) {
      prefs[s.request_id] = {
        includeEmail1: Boolean(s.school_email),
        includeEmail2: Boolean(s.school_email_2),
        acknowledged1: false,
        acknowledged2: false,
      };
    }
    setEmailPrefs(prefs);
    setSendReport(null);
    setStep('review');
  };

  const flaggedInBatch = useMemo(() => {
    return selectedSchools.filter((s) => {
      const pref = emailPrefs[s.request_id] || {
        includeEmail1: true,
        includeEmail2: true,
        acknowledged1: false,
        acknowledged2: false,
      };
      const flag1 = s.email1Check?.flagged && pref.includeEmail1 && !pref.acknowledged1;
      const flag2 = s.email2Check?.flagged && pref.includeEmail2 && !pref.acknowledged2;
      return flag1 || flag2;
    });
  }, [selectedSchools, emailPrefs]);

  const totalRecipientEmailsInBatch = useMemo(() => {
    let count = 0;
    for (const s of selectedSchools) {
      const pref = emailPrefs[s.request_id] || {
        includeEmail1: Boolean(s.school_email),
        includeEmail2: Boolean(s.school_email_2),
      };
      const emails = new Set();
      if (pref.includeEmail1 && s.school_email && s.email1Check?.valid !== false) {
        emails.add(s.school_email.trim().toLowerCase());
      }
      if (pref.includeEmail2 && s.school_email_2 && s.email2Check?.valid !== false) {
        emails.add(s.school_email_2.trim().toLowerCase());
      }
      count += emails.size;
    }
    return count;
  }, [selectedSchools, emailPrefs]);

  const updatePref = (requestId, patch) => {
    setEmailPrefs((prev) => ({
      ...prev,
      [requestId]: { ...(prev[requestId] || {}), ...patch },
    }));
  };

  const applySuggestedFix = async (school, which, suggestion) => {
    const payload = {
      schoolEmail: which === 1 ? suggestion : school.school_email,
      schoolEmail2: which === 2 ? suggestion : (school.school_email_2 || ''),
    };
    setSavingEmailId(school.request_id);
    try {
      const res = await schoolRegistrationAPI.fixPaintingFeedbackSchoolEmail(
        school.request_id,
        payload
      );
      const updated = res.data.data;
      setEligibleSchools((prev) =>
        prev.map((item) =>
          item.request_id === school.request_id
            ? {
                ...item,
                school_email: updated.school_email,
                school_email_2: updated.school_email_2,
                email1Check: updated.email1Check,
                email2Check: updated.email2Check,
                hasFlaggedEmail: updated.hasFlaggedEmail,
              }
            : item
        )
      );
      toast.success(`Updated email for ${school.school_name}`);
      if (onEmailUpdated) onEmailUpdated();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update email');
    } finally {
      setSavingEmailId(null);
    }
  };

  const startManualEdit = (school) => {
    setEditingSchoolId(school.request_id);
    setEditForm({
      schoolEmail: school.school_email || '',
      schoolEmail2: school.school_email_2 || '',
    });
  };

  const saveManualEdit = async (school) => {
    if (!editForm.schoolEmail.trim()) {
      toast.error('Primary school email cannot be empty.');
      return;
    }
    setSavingEmailId(school.request_id);
    try {
      const res = await schoolRegistrationAPI.fixPaintingFeedbackSchoolEmail(
        school.request_id,
        {
          schoolEmail: editForm.schoolEmail.trim(),
          schoolEmail2: editForm.schoolEmail2.trim(),
        }
      );
      const updated = res.data.data;
      setEligibleSchools((prev) =>
        prev.map((item) =>
          item.request_id === school.request_id
            ? {
                ...item,
                school_email: updated.school_email,
                school_email_2: updated.school_email_2,
                email1Check: updated.email1Check,
                email2Check: updated.email2Check,
                hasFlaggedEmail: updated.hasFlaggedEmail,
              }
            : item
        )
      );
      setEditingSchoolId(null);
      toast.success(`Saved updated email(s) for ${school.school_name}`);
      if (onEmailUpdated) onEmailUpdated();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save email(s)');
    } finally {
      setSavingEmailId(null);
    }
  };

  const handleConfirmSend = async () => {
    if (flaggedInBatch.length > 0) {
      const proceed = window.confirm(
        `${flaggedInBatch.length} school(s) still have unreviewed flagged email typos. Do you still want to proceed? (Invalid syntax emails will be skipped automatically.)`
      );
      if (!proceed) return;
    } else {
      const proceed = window.confirm(
        `Send Feedback & Rules Approval email to ${selectedSchools.length} school(s) (${totalRecipientEmailsInBatch} email address(es))?`
      );
      if (!proceed) return;
    }

    setSending(true);
    try {
      const payload = selectedSchools.map((s) => {
        const pref = emailPrefs[s.request_id] || {};
        return {
          requestId: s.request_id,
          includeEmail1: pref.includeEmail1 !== false,
          includeEmail2: pref.includeEmail2 !== false,
        };
      });

      const res = await schoolRegistrationAPI.sendPaintingFeedbackEmails(payload);
      setSendReport(res.data);
      setStep('result');
      toast.success(res.data.message || 'Emails sent!');
      await fetchEligible();
      if (onEmailsSent) onEmailsSent();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send emails');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-4 border-l-4 border-l-blue-500">
          <p className="text-xs text-gray-500 font-semibold uppercase">Painting Schools</p>
          <p className="text-2xl font-bold text-gray-900">{stats.totalPaintingSchools}</p>
        </Card>
        <Card className="p-4 border-l-4 border-l-green-500">
          <p className="text-xs text-gray-500 font-semibold uppercase">Rules Agreed</p>
          <p className="text-2xl font-bold text-green-700">{stats.agreedCount}</p>
        </Card>
        <Card className="p-4 border-l-4 border-l-amber-500">
          <p className="text-xs text-gray-500 font-semibold uppercase">Pending Rules</p>
          <p className="text-2xl font-bold text-amber-700">{stats.pendingCount}</p>
        </Card>
        <Card className="p-4 border-l-4 border-l-purple-500">
          <p className="text-xs text-gray-500 font-semibold uppercase">Not Yet Emailed</p>
          <p className="text-2xl font-bold text-purple-700">{stats.pendingNotEmailedCount}</p>
        </Card>
        <Card className="p-4 border-l-4 border-l-gray-400">
          <p className="text-xs text-gray-500 font-semibold uppercase">Already Emailed</p>
          <p className="text-2xl font-bold text-gray-700">{stats.pendingAlreadyEmailedCount}</p>
        </Card>
      </div>

      {/* Info Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-900 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <span className="font-semibold">Painting Registrations Only:</span> Emails are sent strictly to the two school email IDs collected in the Access Request Form (never teacher emails). Typo detection runs before you give the final go-ahead.
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowEmailPreview((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-white border border-blue-300 text-blue-800 font-medium hover:bg-blue-100 text-xs"
          >
            {showEmailPreview ? 'Hide Email Preview' : '👁️ Preview Email'}
          </button>
          <button
            type="button"
            onClick={() => setShowResponses((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-white border border-green-300 text-green-800 font-medium hover:bg-green-50 text-xs"
          >
            {showResponses ? 'Hide Responses' : `📝 Responses (${responses.length})`}
          </button>
        </div>
      </div>

      {/* Collapsible Email Preview */}
      {showEmailPreview && (
        <Card className="p-5 bg-gray-50 border border-gray-200">
          <p className="text-xs font-bold uppercase text-gray-500 mb-1">Email Template Preview</p>
          <p className="text-sm font-semibold text-gray-900 mb-3">
            Subject: Feedback Form – SNEPC 2026–27
          </p>
          <div className="bg-white p-4 rounded-xl border text-sm text-gray-700 whitespace-pre-line leading-relaxed">
{`Dear Principal / Teacher Coordinator,

Greetings from Swadhyay Seva Foundation!

Thank you for your school's participation in the Swadhyay National Environment Painting Competition (SNEPC) 2026–27. We truly appreciate the effort of your students and teachers.

To complete the process, we request you to fill out a short feedback form (takes only 2 minutes).

Fill the form here: [UNIQUE SCHOOL LINK]

As soon as we receive your response, we will send the E-Certificates for all participating students to your registered email address.

Thank you for your support!

Dr. Manish Goel
Founder President
Swadhyay Seva Foundation
📞 +91 9599224323
🌐 www.swadhyayseva.org`}
          </div>
        </Card>
      )}

      {/* Collapsible Submitted Responses */}
      {showResponses && (
        <Card className="p-5 border border-green-200">
          <h3 className="text-lg font-bold text-gray-900 mb-3">
            Submitted Feedback &amp; Rules Approvals ({responses.length})
          </h3>
          {responses.length === 0 ? (
            <p className="text-sm text-gray-500">No schools have submitted the feedback form yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-gray-100 text-gray-700 sticky top-0">
                  <tr>
                    <th className="p-2.5 border-b">School</th>
                    <th className="p-2.5 border-b">Experience</th>
                    <th className="p-2.5 border-b">Rules Clarity</th>
                    <th className="p-2.5 border-b">Support</th>
                    <th className="p-2.5 border-b">Again?</th>
                    <th className="p-2.5 border-b">Testimonial</th>
                    <th className="p-2.5 border-b">Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {responses.map((r) => (
                    <tr key={r.id} className="border-b hover:bg-gray-50">
                      <td className="p-2.5 font-medium">
                        <div>{r.school_name}</div>
                        <div className="text-xs text-gray-500">{r.city}</div>
                      </td>
                      <td className="p-2.5">{r.overall_experience}</td>
                      <td className="p-2.5">{r.rules_clarity}</td>
                      <td className="p-2.5">{r.foundation_support}</td>
                      <td className="p-2.5">{r.participate_again}</td>
                      <td className="p-2.5 max-w-xs text-xs text-gray-700">{r.testimonial}</td>
                      <td className="p-2.5 text-xs text-gray-500">
                        {r.submitted_at ? new Date(r.submitted_at).toLocaleDateString() : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* STEP 1: SELECT BATCH */}
      {step === 'select' && (
        <Card className="p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b pb-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                1. Select Batch of Schools
              </h2>
              <p className="text-sm text-gray-600">
                Choose how many schools to email in this batch (recommended 50–60/day).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEmailedFilter('not_emailed')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  emailedFilter === 'not_emailed'
                    ? 'bg-primary text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Not Yet Emailed ({stats.pendingNotEmailedCount})
              </button>
              <button
                type="button"
                onClick={() => setEmailedFilter('emailed')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  emailedFilter === 'emailed'
                    ? 'bg-primary text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Emailed ({stats.pendingAlreadyEmailedCount})
              </button>
              <button
                type="button"
                onClick={() => setEmailedFilter('all_pending')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  emailedFilter === 'all_pending'
                    ? 'bg-primary text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                All Pending ({stats.pendingCount})
              </button>
            </div>
          </div>

          {filteredSchools.length === 0 ? (
            <div className="text-center py-10 text-gray-500">
              {stats.pendingCount === 0
                ? '🎉 All painting schools have agreed to the rules!'
                : 'No schools match the current filter. Switch to "All Pending" to send follow-up reminders.'}
            </div>
          ) : (
            <>
              {/* Batch Size Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4 bg-gray-50 p-4 rounded-xl border">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-gray-700 mr-1">
                    Select count:
                  </span>
                  {[25, 50, 60, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={filteredSchools.length === 0}
                      onClick={() => applyBatchCount(preset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        batchCount === Math.min(preset, filteredSchools.length) &&
                        selectedIds.size === Math.min(preset, filteredSchools.length)
                          ? 'bg-green-700 text-white border-green-700'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  <div className="flex items-center gap-1.5 ml-2">
                    <input
                      type="number"
                      min={1}
                      max={filteredSchools.length}
                      value={batchCount}
                      onChange={(e) => applyBatchCount(e.target.value)}
                      className="w-20 px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm font-semibold text-center"
                    />
                    <span className="text-xs text-gray-500">
                      / {filteredSchools.length} available
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    placeholder="Search school, email, city..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm w-56"
                  />
                  <Button
                    variant="primary"
                    onClick={handleProceedToReview}
                    disabled={selectedIds.size === 0}
                  >
                    Check Emails for Typos ({selectedIds.size}) →
                  </Button>
                </div>
              </div>

              {/* Schools Table */}
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto border rounded-xl">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-gray-100 text-gray-700 sticky top-0 z-10">
                    <tr>
                      <th className="p-3 border-b w-10">
                        <input
                          type="checkbox"
                          checked={
                            filteredSchools.length > 0 &&
                            filteredSchools.every((s) => selectedIds.has(s.request_id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(new Set(filteredSchools.map((s) => s.request_id)));
                            } else {
                              setSelectedIds(new Set());
                            }
                          }}
                        />
                      </th>
                      <th className="p-3 border-b">School Name</th>
                      <th className="p-3 border-b">Main Email 1</th>
                      <th className="p-3 border-b">Main Email 2</th>
                      {emailedFilter === 'emailed' && (
                        <th className="p-3 border-b">Phone Numbers</th>
                      )}
                      <th className="p-3 border-b">Email Status</th>
                      <th className="p-3 border-b">Typo Check</th>
                      <th className="p-3 border-b text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSchools.map((s) => {
                      const isSelected = selectedIds.has(s.request_id);
                      const isEditing = editingSchoolId === s.request_id;
                      return (
                        <React.Fragment key={s.request_id}>
                          <tr
                            onClick={() => toggleSchoolSelection(s.request_id)}
                            className={`border-b cursor-pointer transition ${
                              isSelected ? 'bg-green-50/70' : 'hover:bg-gray-50'
                            }`}
                          >
                            <td className="p-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSchoolSelection(s.request_id)}
                              />
                            </td>
                            <td className="p-3 font-medium text-gray-900">
                              <div>{s.school_name}</div>
                              <div className="text-xs text-gray-500">
                                {[s.city, s.state].filter(Boolean).join(', ')}
                              </div>
                            </td>
                            <td className="p-3 text-xs font-mono">
                              <span className={s.email1Check?.flagged ? 'text-red-600 font-bold' : 'text-gray-800'}>
                                {s.school_email || '-'}
                              </span>
                              {s.email1Check?.flagged && s.email1Check?.suggestion && (
                                <div className="text-[11px] text-amber-700 mt-0.5">
                                  → {s.email1Check.suggestion}
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-xs font-mono">
                              <span className={s.email2Check?.flagged ? 'text-red-600 font-bold' : 'text-gray-600'}>
                                {s.school_email_2 || '-'}
                              </span>
                              {s.email2Check?.flagged && s.email2Check?.suggestion && (
                                <div className="text-[11px] text-amber-700 mt-0.5">
                                  → {s.email2Check.suggestion}
                                </div>
                              )}
                            </td>
                            {emailedFilter === 'emailed' && (
                              <td className="p-3 text-xs text-gray-800 whitespace-nowrap">
                                {s.mobile_number && (
                                  <div>
                                    <span className="text-gray-500">Mob:</span>{' '}
                                    <span className="font-mono font-medium">{s.mobile_number}</span>
                                  </div>
                                )}
                                {s.principal_phone && s.principal_phone !== s.mobile_number && (
                                  <div>
                                    <span className="text-gray-500">Principal:</span>{' '}
                                    <span className="font-mono font-medium">{s.principal_phone}</span>
                                  </div>
                                )}
                                {s.landline_number && (
                                  <div>
                                    <span className="text-gray-500">Landline:</span>{' '}
                                    <span className="font-mono font-medium">{s.landline_number}</span>
                                  </div>
                                )}
                                {!s.mobile_number && !s.principal_phone && !s.landline_number && (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                            )}
                            <td className="p-3 text-xs">
                              {s.email_sent_at ? (
                                <span className="px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">
                                  Sent ({s.email_sent_count}x)
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-medium">
                                  Not Sent
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-xs">
                              {s.hasFlaggedEmail ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                                  ⚠️ Possible Typo
                                </span>
                              ) : (
                                <span className="text-green-700 font-medium">✓ OK</span>
                              )}
                            </td>
                            <td className="p-3 text-xs text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex justify-end gap-1.5">
                                {s.email1Check?.flagged && s.email1Check?.suggestion && (
                                  <button
                                    type="button"
                                    disabled={savingEmailId === s.request_id}
                                    onClick={() => applySuggestedFix(s, 1, s.email1Check.suggestion)}
                                    className="px-2 py-1 rounded bg-green-600 hover:bg-green-700 text-white font-semibold"
                                    title={`Fix Email 1 to ${s.email1Check.suggestion}`}
                                  >
                                    Fix 1
                                  </button>
                                )}
                                {s.email2Check?.flagged && s.email2Check?.suggestion && (
                                  <button
                                    type="button"
                                    disabled={savingEmailId === s.request_id}
                                    onClick={() => applySuggestedFix(s, 2, s.email2Check.suggestion)}
                                    className="px-2 py-1 rounded bg-green-600 hover:bg-green-700 text-white font-semibold"
                                    title={`Fix Email 2 to ${s.email2Check.suggestion}`}
                                  >
                                    Fix 2
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditing ? setEditingSchoolId(null) : startManualEdit(s)
                                  }
                                  className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold"
                                >
                                  {isEditing ? 'Close' : '✏️ Edit'}
                                </button>
                              </div>
                            </td>
                          </tr>
                          {isEditing && (
                            <tr className="bg-amber-50/60 border-b">
                              <td colSpan={emailedFilter === 'emailed' ? 8 : 7} className="p-3">
                                <div className="grid md:grid-cols-2 gap-3 bg-white p-3 rounded-lg border border-amber-200">
                                  <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                                      School Email 1
                                    </label>
                                    <input
                                      type="email"
                                      value={editForm.schoolEmail}
                                      onChange={(e) =>
                                        setEditForm((p) => ({ ...p, schoolEmail: e.target.value }))
                                      }
                                      className="w-full px-3 py-1.5 border rounded-lg text-sm"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                                      School Email 2 (optional)
                                    </label>
                                    <input
                                      type="email"
                                      value={editForm.schoolEmail2}
                                      onChange={(e) =>
                                        setEditForm((p) => ({ ...p, schoolEmail2: e.target.value }))
                                      }
                                      className="w-full px-3 py-1.5 border rounded-lg text-sm"
                                    />
                                  </div>
                                  <div className="md:col-span-2 flex gap-2 justify-end">
                                    <button
                                      type="button"
                                      onClick={() => setEditingSchoolId(null)}
                                      className="px-3 py-1 text-xs rounded-lg bg-gray-200 text-gray-700"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingEmailId === s.request_id}
                                      onClick={() => saveManualEdit(s)}
                                      className="px-3 py-1 text-xs font-semibold rounded-lg bg-primary text-white"
                                    >
                                      {savingEmailId === s.request_id ? 'Saving...' : 'Save to DB'}
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}

      {/* STEP 2: TYPO REVIEW & GO-AHEAD */}
      {step === 'review' && (
        <Card className="p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                2. Email Typo Check &amp; Final Go-Ahead
              </h2>
              <p className="text-sm text-gray-600">
                Selected <strong>{selectedSchools.length}</strong> school(s) •{' '}
                <strong>{totalRecipientEmailsInBatch}</strong> recipient email(s) ready
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => setStep('select')} disabled={sending}>
                ← Back to Selection
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmSend}
                disabled={sending || totalRecipientEmailsInBatch === 0}
              >
                {sending
                  ? 'Sending Emails...'
                  : `Confirm & Send (${selectedSchools.length} Schools)`}
              </Button>
            </div>
          </div>

          {/* Flagged Emails Section */}
          {flaggedInBatch.length > 0 ? (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl">⚠️</span>
                <div>
                  <h3 className="text-base font-bold text-amber-900">
                    {flaggedInBatch.length} School(s) Flagged for Possible Email Typos
                  </h3>
                  <p className="text-sm text-amber-800">
                    Review and fix these typos below (saves directly to the database), skip a bad email, or mark as "Keep Anyway" before sending.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {flaggedInBatch.map((s) => {
                  const pref = emailPrefs[s.request_id] || {};
                  const isEditing = editingSchoolId === s.request_id;

                  return (
                    <div
                      key={s.request_id}
                      className="bg-white border border-amber-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-gray-900">{s.school_name}</span>
                          <span className="text-xs text-gray-500 ml-2">
                            {[s.city, s.state].filter(Boolean).join(', ')}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => startManualEdit(s)}
                              className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800"
                            >
                              ✏️ Edit Emails
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedIds((prev) => {
                                const next = new Set(prev);
                                next.delete(s.request_id);
                                return next;
                              });
                            }}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-red-50 hover:bg-red-100 text-red-700"
                          >
                            Exclude School
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="grid md:grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg">
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                              School Email 1
                            </label>
                            <input
                              type="email"
                              value={editForm.schoolEmail}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, schoolEmail: e.target.value }))
                              }
                              className="w-full px-3 py-1.5 border rounded-lg text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                              School Email 2 (optional)
                            </label>
                            <input
                              type="email"
                              value={editForm.schoolEmail2}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, schoolEmail2: e.target.value }))
                              }
                              className="w-full px-3 py-1.5 border rounded-lg text-sm"
                            />
                          </div>
                          <div className="md:col-span-2 flex gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setEditingSchoolId(null)}
                              className="px-3 py-1 text-xs rounded-lg bg-gray-200 text-gray-700"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingEmailId === s.request_id}
                              onClick={() => saveManualEdit(s)}
                              className="px-3 py-1 text-xs font-semibold rounded-lg bg-primary text-white"
                            >
                              {savingEmailId === s.request_id ? 'Saving...' : 'Save to DB'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2 text-sm">
                          {[
                            { idx: 1, email: s.school_email, check: s.email1Check, includeKey: 'includeEmail1', ackKey: 'acknowledged1' },
                            { idx: 2, email: s.school_email_2, check: s.email2Check, includeKey: 'includeEmail2', ackKey: 'acknowledged2' },
                          ]
                            .filter((item) => item.email && item.check?.flagged && pref[item.includeKey] && !pref[item.ackKey])
                            .map((item) => (
                              <div
                                key={item.idx}
                                className="flex flex-col md:flex-row md:items-center justify-between gap-2 bg-red-50/60 border border-red-200 rounded-lg p-2.5"
                              >
                                <div>
                                  <span className="text-xs font-semibold text-gray-500 mr-2">
                                    Email {item.idx}:
                                  </span>
                                  <span className="font-mono text-red-700 font-semibold">
                                    {item.email}
                                  </span>
                                  <p className="text-xs text-red-600 mt-0.5">{item.check.reason}</p>
                                </div>
                                <div className="flex flex-wrap gap-2 shrink-0">
                                  {item.check.suggestion && (
                                    <button
                                      type="button"
                                      disabled={savingEmailId === s.request_id}
                                      onClick={() => applySuggestedFix(s, item.idx, item.check.suggestion)}
                                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-green-600 hover:bg-green-700 text-white"
                                    >
                                      Fix to {item.check.suggestion}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => updatePref(s.request_id, { [item.includeKey]: false })}
                                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-700"
                                  >
                                    Skip Email {item.idx}
                                  </button>
                                  {item.check.valid && (
                                    <button
                                      type="button"
                                      onClick={() => updatePref(s.request_id, { [item.ackKey]: true })}
                                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900"
                                    >
                                      Keep Anyway
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-900 font-medium">
              ✅ All {selectedSchools.length} selected school(s) passed the email typo check with no unresolved flags! Ready to send.
            </div>
          )}

          {/* Full Batch Summary */}
          <div className="overflow-x-auto max-h-80 overflow-y-auto border rounded-xl">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-gray-100 text-gray-700 sticky top-0">
                <tr>
                  <th className="p-2.5 border-b">#</th>
                  <th className="p-2.5 border-b">School Name</th>
                  <th className="p-2.5 border-b">Recipients (Main Emails)</th>
                  <th className="p-2.5 border-b text-right">Edit</th>
                </tr>
              </thead>
              <tbody>
                {selectedSchools.map((s, idx) => {
                  const pref = emailPrefs[s.request_id] || {};
                  const recips = [];
                  if (pref.includeEmail1 && s.school_email) recips.push(s.school_email);
                  if (pref.includeEmail2 && s.school_email_2) recips.push(s.school_email_2);
                  const isEditingSummary = editingSchoolId === s.request_id;
                  return (
                    <React.Fragment key={s.request_id}>
                      <tr className="border-b">
                        <td className="p-2.5 text-gray-500">{idx + 1}</td>
                        <td className="p-2.5 font-medium">{s.school_name}</td>
                        <td className="p-2.5 font-mono text-xs text-gray-700">
                          {recips.length > 0 ? recips.join(', ') : <span className="text-red-500">Skipped (no valid email)</span>}
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              isEditingSummary ? setEditingSchoolId(null) : startManualEdit(s)
                            }
                            className="px-2 py-1 text-xs rounded bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold"
                          >
                            {isEditingSummary ? 'Close' : '✏️ Edit'}
                          </button>
                        </td>
                      </tr>
                      {isEditingSummary && (
                        <tr className="bg-gray-50 border-b">
                          <td colSpan={4} className="p-3">
                            <div className="grid md:grid-cols-2 gap-3 bg-white p-3 rounded-lg border">
                              <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">
                                  School Email 1
                                </label>
                                <input
                                  type="email"
                                  value={editForm.schoolEmail}
                                  onChange={(e) =>
                                    setEditForm((p) => ({ ...p, schoolEmail: e.target.value }))
                                  }
                                  className="w-full px-3 py-1.5 border rounded-lg text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">
                                  School Email 2 (optional)
                                </label>
                                <input
                                  type="email"
                                  value={editForm.schoolEmail2}
                                  onChange={(e) =>
                                    setEditForm((p) => ({ ...p, schoolEmail2: e.target.value }))
                                  }
                                  className="w-full px-3 py-1.5 border rounded-lg text-sm"
                                />
                              </div>
                              <div className="md:col-span-2 flex gap-2 justify-end">
                                <button
                                  type="button"
                                  onClick={() => setEditingSchoolId(null)}
                                  className="px-3 py-1 text-xs rounded-lg bg-gray-200 text-gray-700"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={savingEmailId === s.request_id}
                                  onClick={() => saveManualEdit(s)}
                                  className="px-3 py-1 text-xs font-semibold rounded-lg bg-primary text-white"
                                >
                                  {savingEmailId === s.request_id ? 'Saving...' : 'Save to DB'}
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* STEP 3: SEND REPORT */}
      {step === 'result' && sendReport && (
        <Card className="p-6 space-y-4 border-t-4 border-t-green-600">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Batch Send Complete</h2>
              <p className="text-sm text-gray-600">{sendReport.message}</p>
            </div>
            <Button variant="primary" onClick={() => setStep('select')}>
              Prepare Next Batch
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-center">
              <div className="text-2xl font-bold text-green-700">{sendReport.sentCount}</div>
              <div className="text-xs font-semibold text-green-800">Sent</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-center">
              <div className="text-2xl font-bold text-amber-700">{sendReport.skippedCount}</div>
              <div className="text-xs font-semibold text-amber-800">Skipped</div>
            </div>
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-center">
              <div className="text-2xl font-bold text-red-700">{sendReport.failedCount}</div>
              <div className="text-xs font-semibold text-red-800">Failed</div>
            </div>
          </div>

          {sendReport.results?.some((r) => r.status !== 'sent') && (
            <div className="overflow-x-auto max-h-60 overflow-y-auto border rounded-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="p-2 border-b">School</th>
                    <th className="p-2 border-b">Status</th>
                    <th className="p-2 border-b">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {sendReport.results
                    .filter((r) => r.status !== 'sent')
                    .map((r) => (
                      <tr key={r.requestId} className="border-b">
                        <td className="p-2 font-medium">{r.schoolName}</td>
                        <td className="p-2 uppercase font-semibold">{r.status}</td>
                        <td className="p-2 text-red-600">{r.error || r.reason}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

export default PaintingFeedbackEmailPanel;
