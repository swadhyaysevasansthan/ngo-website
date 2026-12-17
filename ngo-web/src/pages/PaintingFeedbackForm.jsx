import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { schoolRegistrationAPI } from '../utils/api';
import Card from '../components/Card1';
import Button from '../components/Button1';
import CompetitionRulesModal from '../components/CompetitionRulesModal';
import { competitionRules } from '../data/competitionRules';

const MIN_TESTIMONIAL_WORDS = 30;
const countWords = (text) => (text || '').trim().split(/\s+/).filter(Boolean).length;

const QUESTIONS = [
  {
    key: 'overallExperience',
    label: 'How would you rate your overall experience with the Painting Competition so far?',
    options: ['Excellent', 'Good', 'Average', 'Needs Improvement'],
  },
  {
    key: 'rulesClarity',
    label: 'How clear were the rules, guidelines and communication from the Foundation?',
    options: ['Very clear', 'Clear', 'Somewhat unclear', 'Unclear'],
  },
  {
    key: 'foundationSupport',
    label: 'How would you rate the support from the Foundation team?',
    options: ['Excellent', 'Good', 'Average', 'Poor'],
  },
  {
    key: 'participateAgain',
    label: 'Would your school like to participate in similar events again?',
    options: ['Yes', 'Maybe', 'No'],
  },
];

const PaintingFeedbackForm = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [tokenError, setTokenError] = useState(null);
  const [schoolInfo, setSchoolInfo] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);

  const [formData, setFormData] = useState({
    overallExperience: '',
    rulesClarity: '',
    foundationSupport: '',
    participateAgain: '',
    testimonial: '',
    rulesAgreed: false,
  });

  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!token) {
      setTokenError('Missing feedback link token. Please open the link sent to your school email.');
      setLoading(false);
      return;
    }

    schoolRegistrationAPI
      .getPaintingFeedbackForm(token)
      .then((res) => {
        const data = res.data.data;
        setSchoolInfo(data);
        if (data.alreadySubmitted) {
          setSubmitted(true);
        }
      })
      .catch((err) => {
        setTokenError(
          err.response?.data?.message || 'Invalid or unrecognized feedback link.'
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, [token]);

  const validate = () => {
    const nextErrors = {};
    if (!formData.overallExperience) nextErrors.overallExperience = 'Please select an option.';
    if (!formData.rulesClarity) nextErrors.rulesClarity = 'Please select an option.';
    if (!formData.foundationSupport) nextErrors.foundationSupport = 'Please select an option.';
    if (!formData.participateAgain) nextErrors.participateAgain = 'Please select an option.';
    const testimonialWords = countWords(formData.testimonial);
    if (testimonialWords === 0) {
      nextErrors.testimonial = 'Please share a testimonial about your school\'s experience.';
    } else if (testimonialWords < MIN_TESTIMONIAL_WORDS) {
      nextErrors.testimonial = `Please write at least ${MIN_TESTIMONIAL_WORDS} words (currently ${testimonialWords} word${testimonialWords === 1 ? '' : 's'}).`;
    }
    if (!formData.rulesAgreed) {
      nextErrors.rulesAgreed = 'Please confirm that you have read and agree to the Rules & Regulations.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) {
      toast.error('Please complete all required fields and agree to the rules.');
      return;
    }

    setSubmitting(true);
    try {
      await schoolRegistrationAPI.submitPaintingFeedbackForm({
        token,
        ...formData,
      });
      setSubmitted(true);
      toast.success('Thank you! Your approval and feedback have been recorded.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center py-20 px-4">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600 font-medium">Loading feedback form...</p>
        </div>
      </div>
    );
  }

  if (tokenError) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center py-16 px-4 bg-gray-50">
        <Card className="max-w-lg w-full text-center p-8">
          <div className="text-4xl mb-3">⚠️</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Link Unavailable</h1>
          <p className="text-gray-600 mb-6">{tokenError}</p>
          <Link to="/">
            <Button variant="primary">Go to Homepage</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center py-16 px-4 bg-gradient-to-br from-green-50 to-emerald-50">
        <Card className="max-w-xl w-full text-center p-8 md:p-10 shadow-lg border border-green-200">
          <div className="w-16 h-16 bg-green-100 text-green-700 rounded-full flex items-center justify-center text-3xl mx-auto mb-4">
            ✓
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-3">
            Thank You!
          </h1>
          <p className="text-gray-700 text-lg mb-4">
            Your approval and feedback have been recorded for{' '}
            <span className="font-semibold text-primary">{schoolInfo?.schoolName}</span>.
          </p>
          <p className="text-sm text-gray-600 mb-6">
            We will send the E-Certificates for all participating students to your registered school email address shortly.
          </p>
          <Link to="/">
            <Button variant="primary">Return to Swadhyay Seva Foundation</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-green-50/70 to-gray-50 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header Card */}
        <Card className="border-t-4 border-t-primary p-6 md:p-8 shadow-md">
          <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1">
            Swadhyay Seva Foundation
          </p>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-2">
            Swadhyay National Environment Painting Competition (SNEPC) 2026–27
          </h1>
          <p className="text-gray-600 mb-5">
            Please have the teacher-in-charge or coordinator fill this form.
          </p>

          {/* Auto-populated School Details */}
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm">
            <div className="font-semibold text-green-900 text-base mb-1">
              {schoolInfo?.schoolName}
            </div>
            <div className="text-green-800 flex flex-wrap gap-x-4 gap-y-1">
              {(schoolInfo?.city || schoolInfo?.state) && (
                <span>
                  📍 {[schoolInfo.city, schoolInfo.state].filter(Boolean).join(', ')}
                </span>
              )}
              <span>
                ✉️ {schoolInfo?.schoolEmail}
                {schoolInfo?.schoolEmail2 ? `, ${schoolInfo.schoolEmail2}` : ''}
              </span>
            </div>
          </div>
        </Card>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {QUESTIONS.map((q, idx) => (
            <Card key={q.key} className="p-6 shadow-sm">
              <label className="block text-base font-semibold text-gray-900 mb-4">
                {idx + 1}. {q.label} <span className="text-red-500">*</span>
              </label>
              <div className="space-y-2.5">
                {q.options.map((opt) => {
                  const checked = formData[q.key] === opt;
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        checked
                          ? 'bg-green-50 border-primary ring-1 ring-primary'
                          : 'bg-white border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.key}
                        value={opt}
                        checked={checked}
                        onChange={() => {
                          setFormData((prev) => ({ ...prev, [q.key]: opt }));
                          setErrors((prev) => ({ ...prev, [q.key]: null }));
                        }}
                        className="w-4 h-4 text-primary accent-green-700"
                      />
                      <span className="text-gray-800 font-medium">{opt}</span>
                    </label>
                  );
                })}
              </div>
              {errors[q.key] && (
                <p className="text-red-600 text-sm mt-2">{errors[q.key]}</p>
              )}
            </Card>
          ))}

          {/* Question 5: Testimonial */}
          <Card className="p-6 shadow-sm">
            <label
              htmlFor="testimonial"
              className="block text-base font-semibold text-gray-900 mb-1"
            >
              5. Kindly share a testimonial about your school's experience with the Painting Competition.{' '}
              <span className="text-red-500">*</span>
            </label>
            <p className="text-xs text-gray-500 mb-3">
              Minimum {MIN_TESTIMONIAL_WORDS} words required.
            </p>
            <textarea
              id="testimonial"
              rows={4}
              value={formData.testimonial}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, testimonial: e.target.value }));
                setErrors((prev) => ({ ...prev, testimonial: null }));
              }}
              placeholder="Write your school's experience here (minimum 30 words)..."
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
            <div className="flex items-center justify-between mt-2">
              <div>
                {errors.testimonial && (
                  <p className="text-red-600 text-sm">{errors.testimonial}</p>
                )}
              </div>
              {(() => {
                const words = countWords(formData.testimonial);
                const met = words >= MIN_TESTIMONIAL_WORDS;
                return (
                  <span
                    className={`text-xs font-semibold ${
                      met ? 'text-green-700' : 'text-amber-700'
                    }`}
                  >
                    {words} / {MIN_TESTIMONIAL_WORDS} words {met ? '✓' : ''}
                  </span>
                );
              })()}
            </div>
          </Card>

          {/* RULES & REGULATIONS AGREEMENT */}
          <Card className="p-6 shadow-sm">
            <div
              className={`p-5 rounded-2xl border transition-all ${
                errors.rulesAgreed
                  ? 'bg-red-50/70 border-red-300 ring-2 ring-red-100'
                  : formData.rulesAgreed
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-orange-50/60 border-orange-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200/80 mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xl">📜</span>
                  <h3 className="text-base font-bold text-gray-900">
                    Rules &amp; Regulations Agreement
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700 hover:text-orange-900 bg-white border border-orange-300 px-3.5 py-2 rounded-xl shadow-sm hover:bg-orange-50 transition w-fit"
                >
                  📖 Read Painting Competition Rules
                </button>
              </div>

              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  id="rulesAgreed"
                  name="rulesAgreed"
                  checked={formData.rulesAgreed}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, rulesAgreed: e.target.checked }));
                    if (errors.rulesAgreed) {
                      setErrors((prev) => ({ ...prev, rulesAgreed: null }));
                    }
                  }}
                  className="mt-1 w-5 h-5 text-orange-600 rounded border-gray-300 focus:ring-orange-500 cursor-pointer flex-shrink-0"
                />
                <div className="text-sm text-gray-700 leading-relaxed">
                  <span>I confirm that I have read and agree to the </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowRulesModal(true);
                    }}
                    className="font-bold text-orange-600 hover:text-orange-800 underline inline"
                  >
                    Painting Competition Rules &amp; Regulations.
                  </button>
                  <span className="text-red-500 font-bold ml-1">*</span>
                </div>
              </label>

              {errors.rulesAgreed && (
                <p className="mt-2 text-xs font-semibold text-red-600 flex items-center gap-1">
                  ⚠️ {errors.rulesAgreed}
                </p>
              )}
            </div>

            <div className="pt-5">
              <Button
                type="submit"
                disabled={submitting}
                className="w-full md:w-auto"
              >
                {submitting ? 'Submitting...' : 'Submit Feedback & Approve Rules'}
              </Button>
            </div>
          </Card>
        </form>
      </div>

      <CompetitionRulesModal
        open={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        competition={competitionRules.painting}
        showAgreeButton={true}
        onAgree={() => {
          setFormData((prev) => ({ ...prev, rulesAgreed: true }));
          if (errors.rulesAgreed) {
            setErrors((prev) => ({ ...prev, rulesAgreed: null }));
          }
        }}
      />
    </div>
  );
};

export default PaintingFeedbackForm;
