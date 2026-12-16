import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'react-toastify';
import { schoolRegistrationAPI } from '../../utils/api';
import Card from '../Card1';

const PaintingFeedbackResponsesPanel = ({ onFeedbackDeleted }) => {
  const [loading, setLoading] = useState(true);
  const [responses, setResponses] = useState([]);
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const fetchResponses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await schoolRegistrationAPI.listPaintingFeedbackResponses();
      setResponses(res.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load feedback responses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchResponses();
  }, [fetchResponses]);

  const filteredResponses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return responses;
    return responses.filter(
      (r) =>
        r.school_name?.toLowerCase().includes(q) ||
        r.school_email?.toLowerCase().includes(q) ||
        r.city?.toLowerCase().includes(q) ||
        r.testimonial?.toLowerCase().includes(q)
    );
  }, [responses, search]);

  const stats = useMemo(() => {
    const total = responses.length;
    const positiveExp = responses.filter((r) =>
      ['Excellent', 'Good'].includes(r.overall_experience)
    ).length;
    const participateYes = responses.filter((r) => r.participate_again === 'Yes').length;
    return { total, positiveExp, participateYes };
  }, [responses]);

  const handleDelete = async (item) => {
    const confirmed = window.confirm(
      `Delete feedback for "${item.school_name}"?\n\nThis will reset their Rules Agreed status to "No" so they can reopen their feedback link and submit again.`
    );
    if (!confirmed) return;

    setDeletingId(item.id);
    try {
      const res = await schoolRegistrationAPI.deletePaintingFeedbackResponse(item.id);
      toast.success(res.data.message || 'Feedback deleted. School can resubmit using their link.');
      setResponses((prev) => prev.filter((r) => r.id !== item.id));
      if (onFeedbackDeleted) onFeedbackDeleted();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete feedback');
    } finally {
      setDeletingId(null);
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 border-l-4 border-l-green-600">
          <p className="text-xs text-gray-500 font-semibold uppercase">Total Feedbacks Received</p>
          <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
        </Card>
        <Card className="p-4 border-l-4 border-l-blue-500">
          <p className="text-xs text-gray-500 font-semibold uppercase">Excellent / Good Experience</p>
          <p className="text-2xl font-bold text-blue-700">{stats.positiveExp}</p>
        </Card>
        <Card className="p-4 border-l-4 border-l-emerald-500">
          <p className="text-xs text-gray-500 font-semibold uppercase">Would Participate Again (Yes)</p>
          <p className="text-2xl font-bold text-emerald-700">{stats.participateYes}</p>
        </Card>
      </div>

      {/* Main Responses Card */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Painting Competition Feedbacks ({filteredResponses.length})
            </h2>
            <p className="text-sm text-gray-600">
              Deleting a feedback resets the school&apos;s Rules Agreed status so they can reopen their link and fill it again.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Search school, email, city, testimonial..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-xl text-sm w-64"
            />
            <button
              type="button"
              onClick={fetchResponses}
              className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-semibold text-gray-700"
            >
              ↻ Refresh
            </button>
          </div>
        </div>

        {filteredResponses.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            {responses.length === 0
              ? 'No painting feedback responses submitted yet.'
              : 'No responses match your search.'}
          </div>
        ) : (
          <div className="overflow-x-auto border rounded-xl">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-gray-100 text-gray-700">
                <tr>
                  <th className="p-3 border-b">School</th>
                  <th className="p-3 border-b">Overall Exp.</th>
                  <th className="p-3 border-b">Rules Clarity</th>
                  <th className="p-3 border-b">Support</th>
                  <th className="p-3 border-b">Again?</th>
                  <th className="p-3 border-b">Testimonial</th>
                  <th className="p-3 border-b">Submitted</th>
                  <th className="p-3 border-b text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredResponses.map((r) => (
                  <tr key={r.id} className="border-b hover:bg-gray-50 align-top">
                    <td className="p-3">
                      <div className="font-semibold text-gray-900">{r.school_name}</div>
                      <div className="text-xs text-gray-500">
                        {[r.city, r.state].filter(Boolean).join(', ')}
                      </div>
                      <div className="text-xs font-mono text-gray-500 mt-0.5">
                        {r.school_email}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                        {r.overall_experience}
                      </span>
                    </td>
                    <td className="p-3 text-xs font-medium text-gray-800">{r.rules_clarity}</td>
                    <td className="p-3 text-xs font-medium text-gray-800">{r.foundation_support}</td>
                    <td className="p-3 text-xs font-semibold text-gray-800">{r.participate_again}</td>
                    <td className="p-3 max-w-sm text-xs text-gray-700 whitespace-pre-line">
                      {r.testimonial}
                    </td>
                    <td className="p-3 text-xs text-gray-500 whitespace-nowrap">
                      {r.submitted_at ? new Date(r.submitted_at).toLocaleString() : '-'}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        disabled={deletingId === r.id}
                        onClick={() => handleDelete(r)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition disabled:opacity-50"
                      >
                        {deletingId === r.id ? 'Deleting...' : '🗑️ Delete'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default PaintingFeedbackResponsesPanel;
