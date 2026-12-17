import express from 'express';
import { body, query, param } from 'express-validator';

import {
  validateToken,
  submitPaintingRegistration,
  submitQuizRegistration,
  listRegistrations,
  allotPaintingDates,
  allotQuizDate,
  sendConfirmation,
  deleteRegistration,
  toggleCompetitionConcluded,
  toggleRulesAgreed,
} from '../controllers/schoolRegistrationController.js';

import {
  getPaintingFeedbackForm,
  submitPaintingFeedbackForm,
  getEligiblePaintingSchools,
  fixSchoolEmails,
  sendPaintingFeedbackEmails,
  listPaintingFeedbackResponses,
  deletePaintingFeedbackResponse,
} from '../controllers/paintingFeedbackController.js';



import { validateRequest } from '../middleware/validation.js';
import { rateLimiter } from '../middleware/rateLimiter.js';
import { verifyAdmin } from '../middleware/auth.js';

const router = express.Router();

// ─────────────────────────────────────────────
// Shared Validations
// ─────────────────────────────────────────────

const tokenValidation = [
  query('token')
    .trim()
    .notEmpty()
    .withMessage('Registration token is required'),
];

const teachersValidation = [
  body('teachers')
    .isArray({ min: 1 })
    .withMessage('At least one teacher is required'),

  body('teachers.*.name')
    .trim()
    .notEmpty()
    .withMessage('Teacher name is required'),

  body('teachers.*.email')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('Valid teacher email required'),

  body('teachers.*.phone')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .matches(/^[6-9]\d{9}$/)
    .withMessage('Valid Indian mobile number required'),
];

// ─────────────────────────────────────────────
// Painting Validation
// ─────────────────────────────────────────────

const paintingValidation = [
  ...tokenValidation,
  ...teachersValidation,

  body('competitionCategories')
    .isArray({ min: 1, max: 1 })
    .withMessage(
      'Exactly one competition category must be selected'
    )
    .custom((cats) => {
      if (!cats.every((c) => ['primary', 'secondary'].includes(c))) {
        throw new Error('Invalid category. Must be primary or secondary.');
      }
      return true;
    }),

  body('classCounts')
    .isObject()
    .withMessage('Class counts are required'),

  body('totalParticipants')
    .isInt({ min: 1 })
    .withMessage(
      'Total participants must be greater than 0'
    ),

  body('primaryCategoryTotal')
    .optional()
    .isInt({ min: 0 })
    .withMessage(
      'Primary category total must be valid'
    ),

  body('secondaryCategoryTotal')
    .optional()
    .isInt({ min: 0 })
    .withMessage(
      'Secondary category total must be valid'
    ),

  body('primaryPreferredDates')
    .optional()
    .isArray()
    .withMessage(
      'Primary preferred dates must be an array'
    ),

  body('secondaryPreferredDates')
    .optional()
    .isArray()
    .withMessage(
      'Secondary preferred dates must be an array'
    ),

  body('rulesAgreed')
    .custom((val) => {
      if (val !== true && val !== 'true') {
        throw new Error('You must accept the competition rules and regulations');
      }
      return true;
    }),
];

// ─────────────────────────────────────────────
// Quiz Validation
// ─────────────────────────────────────────────

const quizValidation = [
  ...tokenValidation,
  ...teachersValidation,

  body('classCounts')
    .isObject()
    .withMessage('Class counts are required'),

  body('totalParticipants')
    .isInt({ min: 1 })
    .withMessage('Total participants must be greater than 0'),

  body('availableComputers')
    .isInt({ min: 1 })
    .withMessage('Available computers required'),

  body('preferredDates')
    .isArray({ min: 1 })
    .withMessage('Preferred dates are required'),
];

// ─────────────────────────────────────────────
// Public Routes
// ─────────────────────────────────────────────

router.get(
  '/validate',
  tokenValidation,
  validateRequest,
  validateToken
);

router.post(
  '/painting',
  rateLimiter,
  paintingValidation,
  validateRequest,
  submitPaintingRegistration
);

router.post(
  '/quiz',
  rateLimiter,
  quizValidation,
  validateRequest,
  submitQuizRegistration
);

// ─────────────────────────────────────────────
// Admin Routes
// ─────────────────────────────────────────────

router.get(
  '/admin/:competitionType',
  verifyAdmin,
  param('competitionType')
    .isIn(['painting', 'quiz'])
    .withMessage('Invalid competition type'),

  validateRequest,
  listRegistrations
);


router.patch(
  '/admin/:id/allot-painting-dates',
  verifyAdmin,

  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid registration ID'),

  body().custom((value, { req }) => {

    const {
      primaryAllottedDate,
      secondaryAllottedDate,
    } = req.body;

    if (
      !primaryAllottedDate &&
      !secondaryAllottedDate
    ) {
      throw new Error(
        'At least one allotted date is required'
      );
    }

    return true;
  }),

  validateRequest,

  allotPaintingDates
);

router.patch(
  '/admin/:id/allot-quiz-date',
  verifyAdmin,

  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid registration ID'),

  body('allottedDate')
    .notEmpty()
    .withMessage('Allotted date required'),

  validateRequest,

  allotQuizDate
);

router.post(
  '/admin/:id/send-confirmation',

  verifyAdmin,

  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid registration ID'),

  validateRequest,

  sendConfirmation
);

router.delete(
  '/admin/:id',
  verifyAdmin,
  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid registration ID'),
  validateRequest,
  deleteRegistration
);

router.patch(
  '/admin/:id/toggle-concluded',
  verifyAdmin,
  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid registration ID'),
  body('isConcluded')
    .isBoolean()
    .withMessage('isConcluded must be a boolean'),
  validateRequest,
  toggleCompetitionConcluded
);

router.patch(
  '/admin/:id/toggle-rules-agreed',
  verifyAdmin,
  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid registration ID'),
  body('rulesAgreed')
    .isBoolean()
    .withMessage('rulesAgreed must be a boolean'),
  validateRequest,
  toggleRulesAgreed
);

// ─────────────────────────────────────────────
// Painting Feedback & Rules Agreement (Public)
// ─────────────────────────────────────────────

router.get(
  '/painting-feedback',
  query('token').trim().notEmpty().withMessage('Feedback token is required'),
  validateRequest,
  getPaintingFeedbackForm
);

router.post(
  '/painting-feedback',
  rateLimiter,
  body('token').trim().notEmpty().withMessage('Feedback token is required'),
  body('overallExperience')
    .isIn(['Excellent', 'Good', 'Average', 'Needs Improvement'])
    .withMessage('Please rate your overall experience'),
  body('rulesClarity')
    .isIn(['Very clear', 'Clear', 'Somewhat unclear', 'Unclear'])
    .withMessage('Please rate the clarity of rules and communication'),
  body('foundationSupport')
    .isIn(['Excellent', 'Good', 'Average', 'Poor'])
    .withMessage('Please rate the support from the Foundation team'),
  body('participateAgain')
    .isIn(['Yes', 'Maybe', 'No'])
    .withMessage('Please indicate if your school would like to participate again'),
  body('testimonial')
    .trim()
    .notEmpty()
    .withMessage('Please share a testimonial about your school\'s experience')
    .custom((value) => {
      const wordCount = value.trim().split(/\s+/).filter(Boolean).length;
      if (wordCount < 30) {
        throw new Error(`Testimonial must be at least 30 words (currently ${wordCount})`);
      }
      return true;
    })
    .isLength({ max: 3000 })
    .withMessage('Testimonial must be under 3000 characters'),
  body('rulesAgreed')
    .custom((v) => v === true)
    .withMessage('You must confirm and agree to the Painting Competition Rules & Regulations'),
  validateRequest,
  submitPaintingFeedbackForm
);

// ─────────────────────────────────────────────
// Painting Feedback & Rules Email (Admin)
// ─────────────────────────────────────────────

router.get(
  '/admin/painting-feedback/eligible',
  verifyAdmin,
  getEligiblePaintingSchools
);

router.get(
  '/admin/painting-feedback/responses',
  verifyAdmin,
  listPaintingFeedbackResponses
);

router.delete(
  '/admin/painting-feedback/responses/:id',
  verifyAdmin,
  param('id').isInt({ min: 1 }).withMessage('Invalid feedback ID'),
  validateRequest,
  deletePaintingFeedbackResponse
);

router.patch(
  '/admin/painting-feedback/fix-email/:requestId',
  verifyAdmin,
  param('requestId').isInt({ min: 1 }).withMessage('Invalid school request ID'),
  body('schoolEmail')
    .trim()
    .isEmail()
    .withMessage('Primary school email must be a valid email address'),
  body('schoolEmail2')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('Secondary school email must be a valid email address'),
  validateRequest,
  fixSchoolEmails
);

router.post(
  '/admin/painting-feedback/send',
  verifyAdmin,
  body('schools').isArray({ min: 1 }).withMessage('At least one school must be selected'),
  validateRequest,
  sendPaintingFeedbackEmails
);

export default router;