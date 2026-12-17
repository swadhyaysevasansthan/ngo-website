import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'react-toastify';
import { schoolRegistrationAPI } from '../../utils/api';
import Card from '../Card1';

const FEEDBACK_QUESTIONS = [
  {
    key: 'overall_experience',
    label: '1. How would you rate your overall experience with the Painting Competition so far?',
    options: ['Excellent', 'Good', 'Average', 'Needs Improvement'],
  },
  {
    key: 'rules_clarity',
    label: '2. How clear were the rules, guidelines and communication from the Foundation?',
    options: ['Very clear', 'Clear', 'Somewhat unclear', 'Unclear'],
  },
  {
    key: 'foundation_support',
    label: '3. How would you rate the support from the Foundation team?',
    options: ['Excellent', 'Good', 'Average', 'Poor'],
  },
  {
    key: 'participate_again',
    label: '4. Would your school like to participate in similar events again?',
    options: ['Yes', 'Maybe', 'No'],
  },
];

const PaintingFeedbackResponsesPanel = ({ onFeedbackDeleted }) => {
  const [loading, setLoading] = useState(true);
  const [responses, setResponses] = useState([]);
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [selectedFeedback, setSelectedFeedback] = useState(null);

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
      if (selectedFeedback?.id === item.id) {
        setSelectedFeedback(null);
      }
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
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedFeedback(r)}
                          className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition"
                        >
                          👁️ View
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === r.id}
                          onClick={() => handleDelete(r)}
                          className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition disabled:opacity-50"
                        >
                          {deletingId === r.id ? 'Deleting...' : '🗑️ Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Visual Feedback Details Modal */}
      {selectedFeedback && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          onClick={() => setSelectedFeedback(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1">
                  SNEPC 2026–27 • Feedback &amp; Rules Response
                </p>
                <h3 className="text-xl font-bold text-gray-900">
                  {selectedFeedback.school_name}
                </h3>
                <div className="text-xs text-gray-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {(selectedFeedback.city || selectedFeedback.state) && (
                    <span>
                      📍 {[selectedFeedback.city, selectedFeedback.state].filter(Boolean).join(', ')}
                    </span>
                  )}
                  <span>
                    ✉️ {selectedFeedback.school_email}
                    {selectedFeedback.school_email_2 ? `, ${selectedFeedback.school_email_2}` : ''}
                  </span>
                  {selectedFeedback.submitted_at && (
                    <span>
                      🕒 {new Date(selectedFeedback.submitted_at).toLocaleString()}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeedback(null)}
                className="text-gray-400 hover:text-gray-700 text-2xl leading-none px-2"
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            {/* Multiple-Choice Questions */}
            <div className="space-y-4">
              {FEEDBACK_QUESTIONS.map((q) => {
                const answer = selectedFeedback[q.key];
                return (
                  <div key={q.key} className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                    <p className="text-sm font-semibold text-gray-900 mb-3">{q.label}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => {
                        const isSelected = answer === opt;
                        return (
                          <div
                            key={opt}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-sm ${
                              isSelected
                                ? 'bg-green-50 border-green-500 text-green-900 font-semibold shadow-sm'
                                : 'bg-white border-gray-200 text-gray-500'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] border ${
                                isSelected
                                  ? 'bg-green-600 border-green-600 text-white'
                                  : 'border-gray-300'
                              }`}
                            >
                              {isSelected ? '✓' : ''}
                            </span>
                            <span>{opt}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Question 5: Testimonial */}
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                <p className="text-sm font-semibold text-gray-900 mb-2">
                  5. Kindly share a testimonial about your school&apos;s experience with the Painting Competition.
                </p>
                <div className="bg-white border border-gray-200 rounded-lg p-3 text-sm text-gray-800 whitespace-pre-line leading-relaxed">
                  {selectedFeedback.testimonial || '-'}
                </div>
              </div>

              {/* Rules & Regulations Agreement Tick */}
              <div
                className={`p-4 rounded-xl border ${
                  selectedFeedback.rules_agreed
                    ? 'bg-emerald-50 border-emerald-300'
                    : 'bg-red-50 border-red-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-lg">📜</span>
                  <span className="text-sm font-bold text-gray-900">
                    Rules &amp; Regulations Agreement
                  </span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span
                    className={`w-5 h-5 rounded flex items-center justify-center text-xs font-bold ${
                      selectedFeedback.rules_agreed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-200 text-red-800'
                    }`}
                  >
                    {selectedFeedback.rules_agreed ? '✓' : '✕'}
                  </span>
                  <span className="font-medium text-gray-800">
                    I confirm that I have read and agree to the Painting Competition Rules &amp; Regulations.
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-3 border-t">
              <button
                type="button"
                disabled={deletingId === selectedFeedback.id}
                onClick={() => handleDelete(selectedFeedback)}
                className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-sm font-semibold transition disabled:opacity-50"
              >
                {deletingId === selectedFeedback.id ? 'Deleting...' : '🗑️ Delete & Reset Link'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedFeedback(null)}
                className="px-5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaintingFeedbackResponsesPanel;
