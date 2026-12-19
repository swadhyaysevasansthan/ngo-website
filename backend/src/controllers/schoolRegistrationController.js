import pool, { safeRollback } from '../config/database.js';
import { sendSneacEmail as sendEmail } from '../config/sneacEmail.js';
import { hashToken, verifyTokenRecord } from '../utils/tokenService.js';
import {
  schoolCompetitionRegistrationTemplate,
  schoolDateAllotmentTemplate,
} from '../utils/emailTemplates.js';
import { getAttendanceSheetAttachment } from '../utils/attendanceSheets.js';

const resolveToken = async (rawToken, res, dbClient = pool) => {
  if (!rawToken) {
    res.status(400).json({
      success: false,
      message: 'Registration token is required.',
    });

    return null;
  }

  const tokenHash = hashToken(rawToken);

  const tokenResult = await dbClient.query(
    `SELECT
      t.*,
      r.id AS request_id,
      r.school_name,
      r.school_email,
      r.school_address,
      r.city,
      r.state,
      r.board_of_education,
      r.has_eco_club,
      r.principal_name,
      r.principal_email,
      r.principal_phone,
      r.status AS request_status

     FROM school_access_tokens t

     JOIN school_access_requests r
     ON r.id = t.request_id

     WHERE t.token_hash = $1`,
    [tokenHash]
  );

  if (tokenResult.rows.length === 0) {
    res.status(404).json({
      success: false,
      message: 'Invalid registration link.',
    });

    return null;
  }

  const row = tokenResult.rows[0];

  const verification = verifyTokenRecord(row);

  if (!verification.valid) {
    res.status(400).json({
      success: false,
      message: verification.reason,
    });

    return null;
  }

  if (row.request_status !== 'approved') {
    res.status(403).json({
      success: false,
      message: 'This school access request is not approved.',
    });

    return null;
  }

  return row;
};

const insertTeachers = async (client, registrationId, teachers = []) => {
  for (const teacher of teachers) {
    await client.query(
      `INSERT INTO competition_registration_teachers (
        registration_id,
        category,
        role,
        teacher_name,
        teacher_email,
        teacher_phone,
        designation
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        registrationId,
        teacher.category || '',
        teacher.role || '',
        teacher.name?.trim() || '',
        teacher.email?.toLowerCase().trim() || '',
        teacher.phone?.trim() || '',
        teacher.designation?.trim() || '',
      ]
    );
  }
};

const getRegistrationTeachers = async (registrationId) => {
  const result = await pool.query(
    `SELECT *
     FROM competition_registration_teachers
     WHERE registration_id = $1
     ORDER BY id ASC`,
    [registrationId]
  );

  return result.rows;
};

const validateUniqueTeachers = (teachers = []) => {
  const names = new Set();
  const emails = new Set();
  const phones = new Set();

  for (const teacher of teachers) {
    const name = teacher.name?.trim().toLowerCase();
    const email = teacher.email?.trim().toLowerCase();
    const phone = teacher.phone?.trim();

    if (name) {
      if (names.has(name)) {
        return 'Duplicate teacher names are not allowed.';
      }

      names.add(name);
    }

    if (email) {
      if (emails.has(email)) {
        return 'Duplicate teacher emails are not allowed.';
      }

      emails.add(email);
    }

    if (phone) {
      if (phones.has(phone)) {
        return 'Duplicate teacher phone numbers are not allowed.';
      }

      phones.add(phone);
    }
  }

  return null;
};

export const validateToken = async (req, res) => {
  const { token } = req.query;

  try {
    const row = await resolveToken(token, res);

    if (!row) return;

    const regResult = await pool.query(
      `SELECT
        competition_type,
        total_participants,
        submitted_at,
        primary_allotted_date,
        secondary_allotted_date,
        competition_categories,
        confirmation_sent,
        primary_category_total,
        secondary_category_total

       FROM school_competition_registrations
       WHERE request_id = $1`,
      [row.request_id]
    );

    // Build per-category painting registrations so the home page can show
    // Primary and Secondary cards independently.
    let paintingPrimary = null;
    let paintingSecondary = null;

    for (const reg of regResult.rows) {
      if (reg.competition_type === 'painting') {
        const cats = reg.competition_categories || [];
        if (cats.includes('primary')) {
          paintingPrimary = {
            total_participants: reg.primary_category_total,
            submitted_at: reg.submitted_at,
            allotted_date: reg.primary_allotted_date,
            competition_categories: cats,
          };
        }
        if (cats.includes('secondary')) {
          paintingSecondary = {
            total_participants: reg.secondary_category_total,
            submitted_at: reg.submitted_at,
            allotted_date: reg.secondary_allotted_date,
            competition_categories: cats,
          };
        }
      }
    }

    const quizReg = regResult.rows.find((r) => r.competition_type === 'quiz') || null;

    return res.json({
      success: true,
      data: {
        school: {
          schoolName: row.school_name,
          schoolEmail: row.school_email,
          schoolAddress: row.school_address,
          city: row.city,
          state: row.state,
          boardOfEducation: row.board_of_education,
          hasEcoClub: row.has_eco_club,
          principalName: row.principal_name,
          principalEmail: row.principal_email,
          principalPhone: row.principal_phone,
        },
        tokenExpiresAt: row.expires_at,
        registrations: {
          paintingPrimary,
          paintingSecondary,
          quiz: quizReg
            ? {
                total_participants: quizReg.total_participants,
                submitted_at: quizReg.submitted_at,
                allotted_date: quizReg.allotted_date,
              }
            : null,
        },
      },
    });
  } catch (error) {
    console.error('Validate token error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to validate registration link.',
      error: error.message,
    });
  }
};

export const submitPaintingRegistration = async (req, res) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { token } = req.query;

    const {
      competitionCategories,
      teachers,
      classCounts,
      totalParticipants,
      primaryCategoryTotal,
      secondaryCategoryTotal,
      primaryPreferredDates,
      secondaryPreferredDates,
      rulesAgreed,
    } = req.body;

    const isRulesAgreed = rulesAgreed === true || rulesAgreed === 'true';

    // ─────────────────────────────────────────────
    // Duplicate Teacher Validation
    // ─────────────────────────────────────────────

    const duplicateError = validateUniqueTeachers(teachers);

    if (duplicateError) {
      await client.query('ROLLBACK');

      return res.status(400).json({
        success: false,
        message: duplicateError,
      });
    }

    // ─────────────────────────────────────────────
    // Resolve Token
    // ─────────────────────────────────────────────

    const row = await resolveToken(token, res, client);

    if (!row) {
      await safeRollback(client);
      return;
    }

    // ─────────────────────────────────────────────
    // Prevent Duplicate Registration & Upsert
    // ─────────────────────────────────────────────

    const submittedCategory = competitionCategories?.[0]; // 'primary' or 'secondary'

    const existing = await client.query(
      `SELECT *
       FROM school_competition_registrations
       WHERE request_id = $1
       AND competition_type = 'painting'`,
      [row.request_id]
    );

    let registration;

    if (existing.rows.length > 0) {
      const existingReg = existing.rows[0];
      const existingCats = existingReg.competition_categories || [];

      if (existingCats.includes(submittedCategory)) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `Your school has already submitted the painting competition registration for the ${submittedCategory} category.`,
        });
      }

      // Merge class counts
      const existingCounts = existingReg.class_counts || {};
      const newCounts = { ...existingCounts };
      Object.keys(classCounts || {}).forEach((cls) => {
        if (classCounts[cls]) {
          newCounts[cls] = classCounts[cls];
        }
      });

      // Merge categories
      const updatedCategories = Array.from(new Set([...existingCats, submittedCategory]));

      // Merge totals
      const newPrimaryTotal = submittedCategory === 'primary' ? primaryCategoryTotal : (existingReg.primary_category_total || 0);
      const newSecondaryTotal = submittedCategory === 'secondary' ? secondaryCategoryTotal : (existingReg.secondary_category_total || 0);
      const newTotalParticipants = newPrimaryTotal + newSecondaryTotal;

      // Merge preferred dates
      const newPrimaryDates = submittedCategory === 'primary' ? primaryPreferredDates : (existingReg.primary_preferred_dates || []);
      const newSecondaryDates = submittedCategory === 'secondary' ? secondaryPreferredDates : (existingReg.secondary_preferred_dates || []);

      const updateResult = await client.query(
        `UPDATE school_competition_registrations
         SET competition_categories = $1,
             class_counts = $2,
             primary_category_total = $3,
             secondary_category_total = $4,
             total_participants = $5,
             primary_preferred_dates = $6,
             secondary_preferred_dates = $7,
             rules_agreed = CASE WHEN $8 = true THEN true ELSE rules_agreed END,
             rules_agreed_at = CASE WHEN $8 = true THEN COALESCE(rules_agreed_at, NOW()) ELSE rules_agreed_at END,
             updated_at = NOW()
         WHERE id = $9
         RETURNING *`,
        [
          JSON.stringify(updatedCategories),
          JSON.stringify(newCounts),
          newPrimaryTotal,
          newSecondaryTotal,
          newTotalParticipants,
          JSON.stringify(newPrimaryDates),
          JSON.stringify(newSecondaryDates),
          isRulesAgreed,
          existingReg.id,
        ]
      );

      registration = updateResult.rows[0];
    } else {
      // First submission for painting
      const registrationResult = await client.query(
        `INSERT INTO school_competition_registrations (
          request_id,
          competition_type,
          competition_categories,
          class_counts,
          primary_category_total,
          secondary_category_total,
          total_participants,
          primary_preferred_dates,
          secondary_preferred_dates,
          rules_agreed,
          rules_agreed_at
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CASE WHEN $10 = true THEN NOW() ELSE NULL END)
        RETURNING *`,
        [
          row.request_id,
          'painting',
          JSON.stringify(competitionCategories),
          JSON.stringify(classCounts),
          primaryCategoryTotal,
          secondaryCategoryTotal,
          totalParticipants,
          JSON.stringify(primaryPreferredDates),
          JSON.stringify(secondaryPreferredDates),
          isRulesAgreed,
        ]
      );

      registration = registrationResult.rows[0];
    }

    // ─────────────────────────────────────────────
    // Insert Teachers
    // ─────────────────────────────────────────────

    await insertTeachers(
      client,
      registration.id,
      teachers
    );

    await client.query('COMMIT');

    // ─────────────────────────────────────────────
    // Success Response
    // ─────────────────────────────────────────────

    return res.status(201).json({
      success: true,
      message:
        'Painting competition registration submitted successfully.',
      data: registration,
    });

  } catch (error) {
    await safeRollback(client);

    console.error(
      'Submit painting registration error:',
      error
    );

    return res.status(500).json({
      success: false,
      message:
        'Failed to submit painting registration.',
      error: error.message,
    });

  } finally {
    client.release();
  }
};

export const submitQuizRegistration = async (req, res) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { token } = req.query;

    const {
      teachers,
      classCounts,
      totalParticipants,
      availableComputers,
      preferredDates,
    } = req.body;

    const duplicateError = validateUniqueTeachers(teachers);

    if (duplicateError) {
      await client.query('ROLLBACK');

      return res.status(400).json({
        success: false,
        message: duplicateError,
      });
    }

    const row = await resolveToken(token, res, client);

    if (!row) {
      await safeRollback(client);
      return;
    }

    const existing = await client.query(
      `SELECT id
       FROM school_competition_registrations
       WHERE request_id = $1
       AND competition_type = 'quiz'`,
      [row.request_id]
    );

    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');

      return res.status(400).json({
        success: false,
        message: 'Your school has already submitted the quiz competition registration.',
      });
    }

    const registrationResult = await client.query(
      `INSERT INTO school_competition_registrations (
        request_id,
        competition_type,
        class_counts,
        total_participants,
        available_computers,
        preferred_dates
      )
      VALUES ($1,$2,$3,$4,$5,$6)
      RETURNING *`,
      [
        row.request_id,
        'quiz',
        JSON.stringify(classCounts),
        totalParticipants,
        availableComputers,
        JSON.stringify(preferredDates),
      ]
    );

    const registration = registrationResult.rows[0];

    await insertTeachers(client, registration.id, teachers);

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: 'Quiz competition registration submitted successfully.',
      data: registration,
    });
  } catch (error) {
    await safeRollback(client);

    console.error(error);

    return res.status(500).json({
      success: false,
      message: 'Failed to submit quiz registration.',
      error: error.message,
    });
  } finally {
    client.release();
  }
};

export const listRegistrations = async (req, res) => {
  const { competitionType } = req.params;

  try {
    const result = await pool.query(
      `SELECT
        scr.*,
        r.school_name,
        r.school_email,
        r.school_address,
        r.city,
        r.state,
        r.board_of_education

       FROM school_competition_registrations scr

       JOIN school_access_requests r
       ON r.id = scr.request_id

       WHERE scr.competition_type = $1

       ORDER BY scr.submitted_at DESC`,
      [competitionType]
    );

    const registrations = result.rows;

    if (registrations.length > 0) {
      const regIds = registrations.map((r) => r.id);
      const teachersResult = await pool.query(
        `SELECT *
         FROM competition_registration_teachers
         WHERE registration_id = ANY($1::int[])
         ORDER BY id ASC`,
        [regIds]
      );

      const teachersByRegId = new Map();
      for (const teacher of teachersResult.rows) {
        if (!teachersByRegId.has(teacher.registration_id)) {
          teachersByRegId.set(teacher.registration_id, []);
        }
        teachersByRegId.get(teacher.registration_id).push(teacher);
      }

      for (const reg of registrations) {
        reg.teachers = teachersByRegId.get(reg.id) || [];
      }
    }

    return res.json({
      success: true,
      count: registrations.length,
      data: registrations,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch registrations.',
      error: error.message,
    });
  }
};

export const allotPaintingDates = async (req, res) => {

  const { id } = req.params;

  const {
    primaryAllottedDate,
    secondaryAllottedDate,
  } = req.body;

  try {

    const fields = [];
    const values = [];
    let index = 1;

    if (primaryAllottedDate) {
      fields.push(
        `primary_allotted_date = $${index}`
      );

      values.push(primaryAllottedDate);

      index++;
    }

    if (secondaryAllottedDate) {
      fields.push(
        `secondary_allotted_date = $${index}`
      );

      values.push(secondaryAllottedDate);

      index++;
    }

    fields.push(`updated_at = NOW()`);

    values.push(id);

    const result = await pool.query(
      `
      UPDATE school_competition_registrations

      SET ${fields.join(', ')}

      WHERE id = $${index}

      RETURNING *
      `,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found.',
      });
    }

    return res.json({
      success: true,
      message:
        'Painting dates allotted successfully.',
      data: result.rows[0],
    });

  } catch (error) {

    console.error(error);

    return res.status(500).json({
      success: false,
      message:
        'Failed to allot painting dates.',
      error: error.message,
    });
  }
};

export const allotQuizDate = async (req, res) => {
  const { id } = req.params;
  const { allottedDate } = req.body;

  try {
    const result = await pool.query(
      `UPDATE school_competition_registrations
       SET
         allotted_date = $1,
         updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [allottedDate, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found.',
      });
    }

    return res.json({
      success: true,
      message: 'Quiz date allotted successfully.',
      data: result.rows[0],
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: 'Failed to allot quiz date.',
      error: error.message,
    });
  }
};

export const sendConfirmation = async (req, res) => {
  const { id } = req.params;

  try {
    // ─────────────────────────────────────────────
    // GET REGISTRATION
    // ─────────────────────────────────────────────

    const registrationResult = await pool.query(
      `SELECT
        scr.*,
        sar.school_name,
        sar.school_email

       FROM school_competition_registrations scr

       JOIN school_access_requests sar
       ON sar.id = scr.request_id

       WHERE scr.id = $1`,
      [id]
    );

    if (registrationResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found.',
      });
    }

    const registration =
      registrationResult.rows[0];

    const teachers =
      await getRegistrationTeachers(
        registration.id
      );

    // ─────────────────────────────────────────────
    // ATTENDANCE SHEET ATTACHMENT
    // (different sheet depending on painting vs quiz)
    // ─────────────────────────────────────────────

    const attendanceSheetAttachment =
      getAttendanceSheetAttachment(
        registration.competition_type
      );

    const attendanceSheetAttachments =
      attendanceSheetAttachment
        ? [attendanceSheetAttachment]
        : [];

    // ─────────────────────────────────────────────
    // PAINTING FLOW
    // ─────────────────────────────────────────────

    if (
      registration.competition_type ===
      'painting'
    ) {

      const primaryTeachers =
        teachers.filter(
          (t) => t.category === 'primary'
        );

      const secondaryTeachers =
        teachers.filter(
          (t) => t.category === 'secondary'
        );

      // ─────────────────────────────
      // PRIMARY TEACHERS EMAIL
      // ─────────────────────────────

      if (
        primaryTeachers.length > 0 &&
        registration.primary_allotted_date
      ) {

        const primaryTemplate =
          schoolDateAllotmentTemplate({
            schoolName:
              registration.school_name,
            teacherName:
              primaryTeachers?.[0]
                ?.teacher_name ||
              'Teacher Coordinator',
            competitionType: 'painting',
            category: 'primary',
            primaryAllottedDate: registration.primary_allotted_date,
            totalParticipants: registration.primary_category_total,
            hasAttendanceSheet: attendanceSheetAttachments.length > 0,
            classCounts: registration.class_counts,
            teachers: primaryTeachers,
            submittedAt: registration.submitted_at,
          });

        const primaryEmails =
          primaryTeachers
            .map((t) => t.teacher_email)
            .filter(Boolean);

        if (primaryEmails.length > 0) {
          await sendEmail({
            to: primaryEmails,
            subject:
              primaryTemplate.subject,
            html: primaryTemplate.html,
            text: primaryTemplate.text,
            attachments: attendanceSheetAttachments,
          });
        }
      }

      // ─────────────────────────────
      // SECONDARY TEACHERS EMAIL
      // ─────────────────────────────

      if (
        secondaryTeachers.length > 0 &&
        registration.secondary_allotted_date
      ) {

        const secondaryTemplate =
          schoolDateAllotmentTemplate({
            schoolName:
              registration.school_name,

            teacherName:
              secondaryTeachers?.[0]
                ?.teacher_name ||
              'Teacher Coordinator',

            competitionType:
              'painting',

            category: 'secondary',

            secondaryAllottedDate:
              registration.secondary_allotted_date,

            totalParticipants:
              registration.secondary_category_total,

            hasAttendanceSheet:
              attendanceSheetAttachments.length > 0,

            classCounts: registration.class_counts,
            teachers: secondaryTeachers,
            submittedAt: registration.submitted_at,
          });

        const secondaryEmails =
          secondaryTeachers
            .map((t) => t.teacher_email)
            .filter(Boolean);

        if (secondaryEmails.length > 0) {
          await sendEmail({
            to: secondaryEmails,
            subject:
              secondaryTemplate.subject,
            html: secondaryTemplate.html,
            text: secondaryTemplate.text,
            attachments: attendanceSheetAttachments,
          });
        }
      }

      // ─────────────────────────────
      // SCHOOL EMAIL
      // ─────────────────────────────

      if (registration.school_email) {

        const hasPrimary =
          !!registration.primary_allotted_date;

        const hasSecondary =
          !!registration.secondary_allotted_date;

        // 'school'    → both dates allotted  (shows both blocks)
        // 'primary'   → only primary allotted (shows primary block only)
        // 'secondary' → only secondary allotted (shows secondary block only)
        const schoolEmailCategory =
          hasPrimary && hasSecondary
            ? 'school'
            : hasSecondary
              ? 'secondary'
              : 'primary';

        const schoolTemplate =
          schoolDateAllotmentTemplate({
            schoolName:
              registration.school_name,

            teacherName:
              'School Coordinator',

            competitionType:
              'painting',

            category: schoolEmailCategory,

            primaryAllottedDate:
              registration.primary_allotted_date,

            secondaryAllottedDate:
              registration.secondary_allotted_date,

            totalParticipants:
              registration.total_participants,

            hasAttendanceSheet:
              attendanceSheetAttachments.length > 0,

            classCounts: registration.class_counts,
            teachers: teachers,
            submittedAt: registration.submitted_at,
          });

        await sendEmail({
          to: [registration.school_email],

          subject:
            schoolTemplate.subject,

          html:
            schoolTemplate.html,

          text:
            schoolTemplate.text,

          attachments: attendanceSheetAttachments,
        });
      }

    } else {

      // ─────────────────────────────────────────
      // QUIZ FLOW
      // ─────────────────────────────────────────

      const emails = new Set();

      if (registration.school_email) {
        emails.add(
          registration.school_email
        );
      }

      teachers.forEach((teacher) => {
        if (teacher.teacher_email) {
          emails.add(
            teacher.teacher_email
          );
        }
      });

      const template =
        schoolDateAllotmentTemplate({
          schoolName:
            registration.school_name,

          teacherName:
            teachers?.[0]
              ?.teacher_name ||
            'Teacher Coordinator',

          competitionType:
            'quiz',

          allottedDate:
            registration.allotted_date,

          totalParticipants:
            registration.total_participants,

          hasAttendanceSheet:
            attendanceSheetAttachments.length > 0,

          classCounts: registration.class_counts,
          teachers: teachers,
          availableComputers: registration.available_computers,
          submittedAt: registration.submitted_at,
        });

      await sendEmail({
        to: Array.from(emails),

        subject: template.subject,

        html: template.html,

        text: template.text,

        attachments: attendanceSheetAttachments,
      });
    }

    // ─────────────────────────────────────────────
    // UPDATE STATUS
    // ─────────────────────────────────────────────

    await pool.query(
      `UPDATE school_competition_registrations
       SET
         confirmation_sent = true,
         confirmation_sent_at = NOW()
       WHERE id = $1`,
      [id]
    );

    return res.json({
      success: true,
      message:
        'Confirmation email sent successfully.',
    });

  } catch (error) {

    console.error(
      'Send confirmation error:',
      error
    );

    return res.status(500).json({
      success: false,
      message:
        'Failed to send confirmation email.',
      error: error.message,
    });
  }
};

export const deleteRegistration = async (req, res) => {
  const { id } = req.params;

  try {
    // Delete teachers first
    await pool.query(
      `DELETE FROM competition_registration_teachers WHERE registration_id = $1`,
      [id]
    );

    // Delete registration record
    const result = await pool.query(
      `DELETE FROM school_competition_registrations WHERE id = $1 RETURNING *`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found.',
      });
    }

    return res.json({
      success: true,
      message: 'Registration deleted successfully.',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Delete registration error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete registration.',
      error: error.message,
    });
  }
};

export const toggleCompetitionConcluded = async (req, res) => {
  const { id } = req.params;
  const { isConcluded } = req.body;

  try {
    const result = await pool.query(
      `UPDATE school_competition_registrations
       SET is_concluded = $1,
           concluded_at = CASE WHEN $1 = true THEN NOW() ELSE NULL END
       WHERE id = $2
       RETURNING *`,
      [isConcluded, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found.',
      });
    }

    return res.json({
      success: true,
      message: `Competition marked as ${isConcluded ? 'concluded' : 'in progress'}.`,
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Toggle competition concluded error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update competition status.',
      error: error.message,
    });
  }
};

export const toggleRulesAgreed = async (req, res) => {
  const { id } = req.params;
  const { rulesAgreed } = req.body;

  try {
    const result = await pool.query(
      `UPDATE school_competition_registrations
       SET rules_agreed = $1,
           rules_agreed_at = CASE WHEN $1 = true THEN COALESCE(rules_agreed_at, NOW()) ELSE NULL END,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [rulesAgreed, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found.',
      });
    }

    return res.json({
      success: true,
      message: `Rules agreement updated to ${rulesAgreed ? 'Yes (Agreed)' : 'No (Not Agreed)'}.`,
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Toggle rules agreed error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update rules agreement status.',
      error: error.message,
    });
  }
};