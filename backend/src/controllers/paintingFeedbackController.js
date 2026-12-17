import pool from '../config/database.js';
import { sendSneacEmail } from '../config/sneacEmail.js';
import { generateRawToken, getPrimaryFrontendUrl } from '../utils/tokenService.js';
import { paintingFeedbackRulesEmailTemplate } from '../utils/emailTemplates.js';
import { checkEmailForTypos } from '../utils/emailTypoChecker.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sendWithRetry = async (payload, maxRetries = 2) => {
  let lastResult;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    lastResult = await sendSneacEmail(payload);
    if (lastResult.success) return lastResult;

    const errMsg = (lastResult.error || '').toLowerCase();
    const isRateLimit =
      errMsg.includes('429') ||
      errMsg.includes('rate limit') ||
      errMsg.includes('too many requests');

    if (!isRateLimit || attempt === maxRetries) {
      return lastResult;
    }

    // Exponential backoff on Resend 429 rate-limit responses (1.5s, then 3s)
    await sleep(1500 * (attempt + 1));
  }
  return lastResult;
};

// ─── Public: Get feedback form details by token ─────────────────────────────

export const getPaintingFeedbackForm = async (req, res) => {
  const { token } = req.query;

  try {
    const result = await pool.query(
      `SELECT
        spf.id,
        spf.request_id,
        spf.rules_agreed AS feedback_rules_agreed,
        spf.submitted_at,
        r.school_name,
        r.school_email,
        r.school_email_2,
        r.mobile_number,
        r.principal_phone,
        r.landline_number,
        r.city,
        r.state,
        EXISTS (
          SELECT 1 FROM school_competition_registrations scr
          WHERE scr.request_id = spf.request_id
            AND scr.competition_type = 'painting'
            AND scr.rules_agreed = true
        ) AS reg_rules_agreed
       FROM school_painting_feedback spf
       JOIN school_access_requests r ON r.id = spf.request_id
       WHERE spf.token = $1`,
      [token]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Invalid or unrecognized feedback form link.',
      });
    }

    const row = result.rows[0];
    return res.json({
      success: true,
      data: {
        schoolName: row.school_name,
        schoolEmail: row.school_email,
        schoolEmail2: row.school_email_2 || '',
        city: row.city,
        state: row.state,
        alreadySubmitted: Boolean(row.submitted_at),
        rulesAgreed: Boolean(row.feedback_rules_agreed || row.reg_rules_agreed),
        submittedAt: row.submitted_at,
      },
    });
  } catch (error) {
    console.error('Get painting feedback form error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load feedback form.',
      error: error.message,
    });
  }
};

// ─── Public: Submit feedback + rules agreement ──────────────────────────────

export const submitPaintingFeedbackForm = async (req, res) => {
  const {
    token,
    overallExperience,
    rulesClarity,
    foundationSupport,
    participateAgain,
    testimonial,
    rulesAgreed,
  } = req.body;

  if (rulesAgreed !== true) {
    return res.status(400).json({
      success: false,
      message: 'You must agree to the Painting Competition Rules & Regulations.',
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      `SELECT id, request_id, submitted_at
       FROM school_painting_feedback
       WHERE token = $1
       FOR UPDATE`,
      [token]
    );

    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'Invalid feedback form link.',
      });
    }

    const record = existingRes.rows[0];

    if (record.submitted_at) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Your feedback and rules approval have already been recorded.',
      });
    }

    await client.query(
      `UPDATE school_painting_feedback
       SET overall_experience = $1,
           rules_clarity = $2,
           foundation_support = $3,
           participate_again = $4,
           testimonial = $5,
           rules_agreed = true,
           submitted_at = NOW(),
           updated_at = NOW()
       WHERE id = $6`,
      [
        overallExperience.trim(),
        rulesClarity.trim(),
        foundationSupport.trim(),
        participateAgain.trim(),
        testimonial.trim(),
        record.id,
      ]
    );

    // Mark ALL painting registrations for this school (primary & secondary) as rules_agreed = true
    await client.query(
      `UPDATE school_competition_registrations
       SET rules_agreed = true,
           rules_agreed_at = COALESCE(rules_agreed_at, NOW()),
           updated_at = NOW()
       WHERE request_id = $1
         AND competition_type = 'painting'`,
      [record.request_id]
    );

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Thank you! Your approval and feedback have been recorded.',
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Submit painting feedback error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit feedback.',
      error: error.message,
    });
  } finally {
    client.release();
  }
};

// ─── Admin: List eligible painting schools & stats ──────────────────────────

export const getEligiblePaintingSchools = async (req, res) => {
  try {
    const result = await pool.query(
      `WITH painting_schools AS (
        SELECT
          scr.request_id,
          BOOL_OR(COALESCE(scr.rules_agreed, false)) AS rules_agreed,
          SUM(COALESCE(scr.total_participants, 0))::int AS total_participants,
          MIN(scr.submitted_at) AS first_submitted_at
        FROM school_competition_registrations scr
        WHERE scr.competition_type = 'painting'
        GROUP BY scr.request_id
      )
      SELECT
        ps.request_id,
        ps.rules_agreed,
        ps.total_participants,
        ps.first_submitted_at,
        r.school_name,
        r.school_email,
        r.school_email_2,
        r.mobile_number,
        r.principal_phone,
        r.landline_number,
        r.city,
        r.state,
        spf.email_sent_at,
        COALESCE(spf.email_sent_count, 0) AS email_sent_count,
        spf.last_sent_to,
        spf.submitted_at AS feedback_submitted_at
      FROM painting_schools ps
      JOIN school_access_requests r ON r.id = ps.request_id
      LEFT JOIN school_painting_feedback spf ON spf.request_id = ps.request_id
      ORDER BY spf.email_sent_at ASC NULLS FIRST, ps.first_submitted_at ASC`
    );

    const allSchools = result.rows;
    const agreedCount = allSchools.filter((s) => s.rules_agreed).length;
    const pendingSchools = allSchools.filter((s) => !s.rules_agreed);
    const pendingNotEmailedCount = pendingSchools.filter((s) => !s.email_sent_at).length;
    const pendingAlreadyEmailedCount = pendingSchools.filter((s) => Boolean(s.email_sent_at)).length;

    const eligible = pendingSchools.map((s) => {
      const email1Check = checkEmailForTypos(s.school_email);
      const email2Check = s.school_email_2
        ? checkEmailForTypos(s.school_email_2)
        : { email: '', valid: false, flagged: false, reason: null, suggestion: null };

      return {
        ...s,
        email1Check,
        email2Check,
        hasFlaggedEmail: email1Check.flagged || email2Check.flagged,
      };
    });

    return res.json({
      success: true,
      stats: {
        totalPaintingSchools: allSchools.length,
        agreedCount,
        pendingCount: pendingSchools.length,
        pendingNotEmailedCount,
        pendingAlreadyEmailedCount,
      },
      data: eligible,
    });
  } catch (error) {
    console.error('Get eligible painting schools error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load eligible painting schools.',
      error: error.message,
    });
  }
};

// ─── Admin: Fix school email(s) in school_access_requests ───────────────────

export const fixSchoolEmails = async (req, res) => {
  const { requestId } = req.params;
  const { schoolEmail, schoolEmail2 } = req.body;

  const cleanEmail1 = (schoolEmail || '').trim().toLowerCase();
  const cleanEmail2 = (schoolEmail2 || '').trim().toLowerCase();

  try {
    const result = await pool.query(
      `UPDATE school_access_requests
       SET school_email = $1,
           school_email_2 = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, school_name, school_email, school_email_2`,
      [cleanEmail1, cleanEmail2, requestId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'School access request not found.',
      });
    }

    const updated = result.rows[0];
    const email1Check = checkEmailForTypos(updated.school_email);
    const email2Check = updated.school_email_2
      ? checkEmailForTypos(updated.school_email_2)
      : { email: '', valid: false, flagged: false, reason: null, suggestion: null };

    return res.json({
      success: true,
      message: 'School email(s) updated successfully.',
      data: {
        ...updated,
        email1Check,
        email2Check,
        hasFlaggedEmail: email1Check.flagged || email2Check.flagged,
      },
    });
  } catch (error) {
    console.error('Fix school emails error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update school emails.',
      error: error.message,
    });
  }
};

// ─── Admin: Send feedback & rules email to selected painting schools ────────

export const sendPaintingFeedbackEmails = async (req, res) => {
  const { schools } = req.body;
  // schools: [{ requestId, includeEmail1: true, includeEmail2: true }]

  if (!Array.isArray(schools) || schools.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Please select at least one school.',
    });
  }

  if (schools.length > 200) {
    return res.status(400).json({
      success: false,
      message: 'Maximum 200 schools can be sent in a single batch.',
    });
  }

  try {
    const selectionMap = new Map();
    for (const item of schools) {
      const id = Number(item.requestId);
      if (Number.isInteger(id) && id > 0) {
        selectionMap.set(id, {
          includeEmail1: item.includeEmail1 !== false,
          includeEmail2: item.includeEmail2 !== false,
        });
      }
    }

    const requestIds = Array.from(selectionMap.keys());
    if (requestIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid school IDs provided.',
      });
    }

    // Fetch only painting schools that haven't agreed to rules yet
    const schoolRowsRes = await pool.query(
      `SELECT
        r.id AS request_id,
        r.school_name,
        r.school_email,
        r.school_email_2,
        BOOL_OR(COALESCE(scr.rules_agreed, false)) AS rules_agreed
       FROM school_access_requests r
       JOIN school_competition_registrations scr
         ON scr.request_id = r.id AND scr.competition_type = 'painting'
       WHERE r.id = ANY($1::int[])
       GROUP BY r.id, r.school_name, r.school_email, r.school_email_2`,
      [requestIds]
    );

    const eligibleRows = schoolRowsRes.rows.filter((r) => !r.rules_agreed);
    const frontendUrl = getPrimaryFrontendUrl();
    const emailsEnabled = process.env.ENABLE_EMAILS !== 'false';

    let sentCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    const results = [];

    // Send sequentially (~1.6 req/s with 600ms delay) to stay well below Resend's per-second rate limit
    for (let i = 0; i < eligibleRows.length; i++) {
      const school = eligibleRows[i];
      const prefs = selectionMap.get(school.request_id) || {
        includeEmail1: true,
        includeEmail2: true,
      };

      const rawCandidates = [];
      if (prefs.includeEmail1 && school.school_email) {
        rawCandidates.push(school.school_email.trim().toLowerCase());
      }
      if (prefs.includeEmail2 && school.school_email_2) {
        rawCandidates.push(school.school_email_2.trim().toLowerCase());
      }

      // Deduplicate and ensure valid basic format
      const recipients = [...new Set(rawCandidates)].filter((e) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)
      );

      if (recipients.length === 0) {
        skippedCount++;
        results.push({
          requestId: school.request_id,
          schoolName: school.school_name,
          status: 'skipped',
          reason: 'No valid recipient email selected',
        });
        continue;
      }

      try {
        // Ensure feedback row & token exist (reuses existing token if already generated)
        const newToken = generateRawToken();
        await pool.query(
          `INSERT INTO school_painting_feedback (request_id, token)
           VALUES ($1, $2)
           ON CONFLICT (request_id) DO NOTHING`,
          [school.request_id, newToken]
        );

        const tokenRes = await pool.query(
          `SELECT token FROM school_painting_feedback WHERE request_id = $1`,
          [school.request_id]
        );
        const token = tokenRes.rows[0].token;
        const feedbackLink = `${frontendUrl}/painting-feedback?token=${token}`;

        const emailContent = paintingFeedbackRulesEmailTemplate({
          schoolName: school.school_name,
          feedbackLink,
        });

        if (emailsEnabled) {
          const sendRes = await sendWithRetry({
            to: recipients,
            subject: emailContent.subject,
            html: emailContent.html,
            text: emailContent.text,
          });

          if (!sendRes.success) {
            failedCount++;
            results.push({
              requestId: school.request_id,
              schoolName: school.school_name,
              recipients,
              status: 'failed',
              error: sendRes.error || 'Email send failed',
            });
            if (i + 1 < eligibleRows.length) await sleep(600);
            continue;
          }
        }

        await pool.query(
          `UPDATE school_painting_feedback
           SET email_sent_at = NOW(),
               email_sent_count = email_sent_count + 1,
               last_sent_to = $1,
               updated_at = NOW()
           WHERE request_id = $2`,
          [JSON.stringify(recipients), school.request_id]
        );

        sentCount++;
        results.push({
          requestId: school.request_id,
          schoolName: school.school_name,
          recipients,
          status: 'sent',
        });
      } catch (err) {
        failedCount++;
        results.push({
          requestId: school.request_id,
          schoolName: school.school_name,
          recipients,
          status: 'failed',
          error: err.message,
        });
      }

      if (i + 1 < eligibleRows.length) {
        await sleep(600);
      }
    }

    return res.json({
      success: true,
      message: `Processed ${eligibleRows.length} school(s): ${sentCount} sent, ${skippedCount} skipped, ${failedCount} failed.`,
      sentCount,
      skippedCount,
      failedCount,
      results,
    });
  } catch (error) {
    console.error('Send painting feedback emails error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to send feedback emails.',
      error: error.message,
    });
  }
};

// ─── Admin: List submitted feedback responses ───────────────────────────────

export const listPaintingFeedbackResponses = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        spf.*,
        r.school_name,
        r.school_email,
        r.school_email_2,
        r.mobile_number,
        r.principal_phone,
        r.landline_number,
        r.city,
        r.state
       FROM school_painting_feedback spf
       JOIN school_access_requests r ON r.id = spf.request_id
       WHERE spf.submitted_at IS NOT NULL
       ORDER BY spf.submitted_at DESC`
    );

    return res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error('List painting feedback responses error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch feedback responses.',
      error: error.message,
    });
  }
};

// ─── Admin: Delete/reset feedback so school can reopen link and resubmit ────

export const deletePaintingFeedbackResponse = async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      `SELECT id, request_id
       FROM school_painting_feedback
       WHERE id = $1
       FOR UPDATE`,
      [id]
    );

    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'Feedback response not found.',
      });
    }

    const { request_id: requestId } = existingRes.rows[0];

    // Clear submitted answers & timestamp, but preserve token and email send history
    // so the school's existing link can be reopened immediately.
    await client.query(
      `UPDATE school_painting_feedback
       SET overall_experience = NULL,
           rules_clarity = NULL,
           foundation_support = NULL,
           participate_again = NULL,
           testimonial = NULL,
           rules_agreed = false,
           submitted_at = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [id]
    );

    await client.query(
      `UPDATE school_competition_registrations
       SET rules_agreed = false,
           rules_agreed_at = NULL,
           updated_at = NOW()
       WHERE request_id = $1
         AND competition_type = 'painting'`,
      [requestId]
    );

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Feedback deleted and rules agreement reset. The school can now reopen their link to submit again.',
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Delete painting feedback response error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete feedback response.',
      error: error.message,
    });
  } finally {
    client.release();
  }
};
