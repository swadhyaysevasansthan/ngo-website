import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { schoolRegistrationAPI } from '../utils/api';
import Card from '../components/Card1';
import Button from '../components/Button1';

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
    if (!formData.testimonial.trim()) {
      nextErrors.testimonial = 'Please share a short testimonial about your school\'s experience.';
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
              className="block text-base font-semibold text-gray-900 mb-3"
            >
              5. Kindly share a testimonial about your school's experience with the Painting Competition.{' '}
              <span className="text-red-500">*</span>
            </label>
            <textarea
              id="testimonial"
              rows={4}
              value={formData.testimonial}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, testimonial: e.target.value }));
                setErrors((prev) => ({ ...prev, testimonial: null }));
              }}
              placeholder="Write your school's experience here..."
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
            {errors.testimonial && (
              <p className="text-red-600 text-sm mt-2">{errors.testimonial}</p>
            )}
          </Card>

          {/* Rules & Regulations + Agreement */}
          <Card className="p-6 shadow-sm border border-amber-200 bg-amber-50/40">
            <h2 className="text-lg font-bold text-gray-900 mb-2">
              Painting Competition Rules &amp; Regulations
            </h2>
            <p className="text-sm text-gray-700 mb-3">
              Read the full rules:{' '}
              <a
                href="https://www.swadhyayseva.org/sneac2026-27"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-semibold underline hover:text-green-800"
              >
                https://www.swadhyayseva.org/sneac2026-27
              </a>
            </p>

            <div className="bg-white rounded-xl border border-amber-200 p-4 text-sm text-gray-700 space-y-2 mb-5">
              <p className="font-semibold text-gray-900">Key points:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Classes: Primary (3rd–5th) and Secondary (6th–8th), judged separately.</li>
                <li>Theme: Environment &amp; Sustainability. A3 paper only; any medium.</li>
                <li>Not allowed: digital, AI-generated, printed, traced or copied artwork.</li>
                <li>Each school selects Top 5 Primary + Top 5 Secondary (10 entries) for National evaluation.</li>
                <li>Scanned copies/PDFs to be submitted digitally; original paintings to be couriered to the Foundation.</li>
                <li>Minimum 4 GPS-enabled photographs and 1 video per group.</li>
                <li>Participation is free of cost.</li>
              </ul>

              <div className="pt-3 border-t border-gray-100">
                <p className="font-semibold text-gray-900 mb-1">
                  Submission Permissions (Rule 15):
                </p>
                <p className="text-xs leading-relaxed text-gray-600">
                  By submitting artwork to Swadhyay Seva Foundation, each participating school, on behalf of the participating students, irrevocably assigns and transfers to the Foundation all right, title and ownership of the artworks. The Foundation may use, reproduce, publish, display, adapt and distribute the artworks for any purpose, including promotional, educational, charitable and commercial purposes, without any further consent, attribution or payment. The school confirms the artworks are the original work of the students and that it has the authority to grant these rights.
                </p>
              </div>
            </div>

            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                formData.rulesAgreed
                  ? 'bg-green-50 border-primary'
                  : 'bg-white border-gray-300 hover:bg-gray-50'
              }`}
            >
              <input
                type="checkbox"
                checked={formData.rulesAgreed}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, rulesAgreed: e.target.checked }));
                  setErrors((prev) => ({ ...prev, rulesAgreed: null }));
                }}
                className="mt-1 w-5 h-5 text-primary accent-green-700 rounded"
              />
              <span className="text-sm md:text-base font-semibold text-gray-900">
                I confirm that I have read and agree to the Painting Competition Rules &amp; Regulations.{' '}
                <span className="text-red-500">*</span>
              </span>
            </label>
            {errors.rulesAgreed && (
              <p className="text-red-600 text-sm mt-2">{errors.rulesAgreed}</p>
            )}
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={submitting}
              className="w-full md:w-auto px-8 py-3 text-base font-semibold"
            >
              {submitting ? 'Submitting...' : 'Submit Feedback & Approve Rules'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PaintingFeedbackForm;
