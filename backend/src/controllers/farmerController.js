import pool from '../config/database.js';

const VALID_CROP_TYPES = [
  'Vegetables',
  'Fruits',
  'Cereals',
  'Pulses',
  'Spices',
  'Medicinal',
];

const sanitizeCrops = (crops) => {
  if (!Array.isArray(crops)) return [];
  return crops
    .filter((c) => c && (String(c.name || '').trim() || String(c.notes || '').trim()))
    .map((c) => ({
      type: VALID_CROP_TYPES.includes(c.type) ? c.type : 'Vegetables',
      name: String(c.name || '').trim(),
      output: String(c.output || '').trim(),
      harvest_month: String(c.harvest_month || '').trim(),
      notes: String(c.notes || '').trim(),
    }));
};

const normalizeCertificationStatus = (status) => {
  const val = String(status || 'no').trim().toLowerCase();
  if (val === 'yes' || val === 'applied') return val;
  return 'no';
};

const buildLocationFallback = (location, district, state) => {
  const trimmed = String(location || '').trim();
  if (trimmed) return trimmed;
  const parts = [district, state].map((s) => String(s || '').trim()).filter(Boolean);
  return parts.join(', ');
};

export const getAllFarmers = async (req, res) => {
  try {
    const { state, category, cropType, cowBased, certified, search } = req.query;
    const conditions = ['is_active = true'];
    const params = [];

    if (state && state !== 'All') {
      params.push(state);
      conditions.push(`LOWER(state) = LOWER($${params.length})`);
    }
    if (category && category !== 'All') {
      params.push(JSON.stringify([category]));
      conditions.push(`categories @> $${params.length}::jsonb`);
    }
    if (cropType && cropType !== 'All') {
      params.push(JSON.stringify([{ type: cropType }]));
      conditions.push(`crops @> $${params.length}::jsonb`);
    }
    if (cowBased === 'true') {
      conditions.push('is_cow_based = true');
    }
    if (certified === 'yes' || certified === 'applied') {
      params.push(certified);
      conditions.push(`certification_status = $${params.length}`);
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(name ILIKE $${idx} OR location ILIKE $${idx} OR state ILIKE $${idx} OR district ILIKE $${idx} OR village ILIKE $${idx} OR crops::text ILIKE $${idx})`
      );
    }

    const result = await pool.query(
      `
      SELECT
        id,
        name,
        slug,
        designation,
        location,
        state,
        district,
        village,
        land_area,
        is_cow_based,
        certification_status,
        crops,
        short_bio,
        profile_image,
        categories,
        is_featured
      FROM farmers
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC
    `,
      params
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch farmers',
    });
  }
};

export const getFarmerBySlug = async (req, res) => {
  const { slug } = req.params;

  try {
    const result = await pool.query(
      `
      SELECT *
      FROM farmers
      WHERE slug = $1
      AND is_active = true
    `,
      [slug]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found',
      });
    }

    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch farmer',
    });
  }
};

export const adminGetFarmers = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT *
      FROM farmers
      ORDER BY created_at DESC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch farmers',
    });
  }
};

export const createFarmer = async (req, res) => {
  try {
    const {
      name,
      slug,
      designation,
      location,
      state,
      district,
      block,
      village,
      village_area_type,
      land_area,
      desi_cow_count,
      is_cow_based,
      certification_status,
      certificate_issued_by,
      farming_since,
      short_bio,
      detailed_bio,
      profile_image,
      cover_image,
      phone,
      email,
      website,
      instagram,
      facebook,
      address,
      categories,
      crops,
      achievements,
      products,
      gallery,
      is_featured,
      is_active,
    } = req.body;

    const resolvedLocation = buildLocationFallback(location, district, state);
    const cleanedCrops = sanitizeCrops(crops);

    const result = await pool.query(
      `
      INSERT INTO farmers (
        name,
        slug,
        designation,
        location,
        state,
        district,
        block,
        village,
        village_area_type,
        land_area,
        desi_cow_count,
        is_cow_based,
        certification_status,
        certificate_issued_by,
        farming_since,
        short_bio,
        detailed_bio,
        profile_image,
        cover_image,
        phone,
        email,
        website,
        instagram,
        facebook,
        address,
        categories,
        crops,
        achievements,
        products,
        gallery,
        is_featured,
        is_active
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
        $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
        $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32
      )
      RETURNING *
      `,
      [
        name,
        slug,
        designation,
        resolvedLocation,
        state?.trim() || null,
        district?.trim() || null,
        block?.trim() || null,
        village?.trim() || null,
        village_area_type?.trim() || null,
        land_area?.trim() || null,
        desi_cow_count?.trim() || null,
        Boolean(is_cow_based),
        normalizeCertificationStatus(certification_status),
        certificate_issued_by?.trim() || null,
        farming_since?.trim() || null,
        short_bio,
        detailed_bio,
        profile_image,
        cover_image,
        phone,
        email,
        website,
        instagram,
        facebook,
        address,
        JSON.stringify(categories || []),
        JSON.stringify(cleanedCrops),
        JSON.stringify(achievements || []),
        JSON.stringify(products || []),
        JSON.stringify(gallery || []),
        is_featured || false,
        is_active ?? true,
      ]
    );

    res.status(201).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to create farmer',
    });
  }
};

export const updateFarmer = async (req, res) => {
  const { id } = req.params;

  try {
    const {
      name,
      slug,
      designation,
      location,
      state,
      district,
      block,
      village,
      village_area_type,
      land_area,
      desi_cow_count,
      is_cow_based,
      certification_status,
      certificate_issued_by,
      farming_since,
      short_bio,
      detailed_bio,
      profile_image,
      cover_image,
      phone,
      email,
      website,
      instagram,
      facebook,
      address,
      categories,
      crops,
      achievements,
      products,
      gallery,
      is_featured,
      is_active,
    } = req.body;

    const resolvedLocation = buildLocationFallback(location, district, state);
    const cleanedCrops = sanitizeCrops(crops);

    const result = await pool.query(
      `
      UPDATE farmers
      SET
        name = $1,
        slug = $2,
        designation = $3,
        location = $4,
        state = $5,
        district = $6,
        block = $7,
        village = $8,
        village_area_type = $9,
        land_area = $10,
        desi_cow_count = $11,
        is_cow_based = $12,
        certification_status = $13,
        certificate_issued_by = $14,
        farming_since = $15,
        short_bio = $16,
        detailed_bio = $17,
        profile_image = $18,
        cover_image = $19,
        phone = $20,
        email = $21,
        website = $22,
        instagram = $23,
        facebook = $24,
        address = $25,
        categories = $26,
        crops = $27,
        achievements = $28,
        products = $29,
        gallery = $30,
        is_featured = $31,
        is_active = $32,
        updated_at = NOW()
      WHERE id = $33
      RETURNING *
      `,
      [
        name,
        slug,
        designation,
        resolvedLocation,
        state?.trim() || null,
        district?.trim() || null,
        block?.trim() || null,
        village?.trim() || null,
        village_area_type?.trim() || null,
        land_area?.trim() || null,
        desi_cow_count?.trim() || null,
        Boolean(is_cow_based),
        normalizeCertificationStatus(certification_status),
        certificate_issued_by?.trim() || null,
        farming_since?.trim() || null,
        short_bio,
        detailed_bio,
        profile_image,
        cover_image,
        phone,
        email,
        website,
        instagram,
        facebook,
        address,
        JSON.stringify(categories || []),
        JSON.stringify(cleanedCrops),
        JSON.stringify(achievements || []),
        JSON.stringify(products || []),
        JSON.stringify(gallery || []),
        is_featured ?? false,
        is_active ?? true,
        id,
      ]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found',
      });
    }

    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to update farmer',
    });
  }
};

export const deleteFarmer = async (req, res) => {
  const { id } = req.params;

  try {
    await pool.query(
      `
      DELETE FROM farmers
      WHERE id = $1
      `,
      [id]
    );

    res.json({
      success: true,
      message: 'Farmer deleted',
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to delete farmer',
    });
  }
};

export const getFarmerCategories = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT *
      FROM farmer_categories
      ORDER BY name ASC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch categories',
    });
  }
};

export const createFarmerCategory = async (req, res) => {
  try {
    const { name } = req.body;

    const result = await pool.query(
      `
      INSERT INTO farmer_categories(name)
      VALUES($1)
      RETURNING *
      `,
      [name]
    );

    res.status(201).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: 'Failed to create category',
    });
  }
};

export const updateFarmerCategory = async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;

  try {
    const categoryResult = await pool.query(
      `
      SELECT *
      FROM farmer_categories
      WHERE id = $1
      `,
      [id]
    );

    if (!categoryResult.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    const oldName =
      categoryResult.rows[0].name;

    await pool.query(
      `
      UPDATE farmer_categories
      SET name = $1
      WHERE id = $2
      `,
      [name, id]
    );

    const farmers =
      await pool.query(`
        SELECT id, categories
        FROM farmers
      `);

    for (const farmer of farmers.rows) {
      const updatedCategories =
        (farmer.categories || []).map(
          (category) =>
            category === oldName
              ? name
              : category
        );

      await pool.query(
        `
        UPDATE farmers
        SET categories = $1
        WHERE id = $2
        `,
        [
          JSON.stringify(
            updatedCategories
          ),
          farmer.id,
        ]
      );
    }

    res.json({
      success: true,
      message:
        'Category updated successfully',
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message:
        'Failed to update category',
    });
  }
};

export const deleteFarmerCategory =
  async (req, res) => {
    const { id } = req.params;

    try {
      const categoryResult =
        await pool.query(
          `
          SELECT *
          FROM farmer_categories
          WHERE id = $1
        `,
          [id]
        );

      if (!categoryResult.rows.length) {
        return res.status(404).json({
          success: false,
        });
      }

      const categoryName =
        categoryResult.rows[0].name;

      const farmers =
        await pool.query(`
          SELECT id, categories
          FROM farmers
        `);

      for (const farmer of farmers.rows) {
        const updatedCategories =
          (farmer.categories || []).filter(
            (category) =>
              category !== categoryName
          );

        await pool.query(
          `
          UPDATE farmers
          SET categories = $1
          WHERE id = $2
          `,
          [
            JSON.stringify(
              updatedCategories
            ),
            farmer.id,
          ]
        );
      }

      await pool.query(
        `
        DELETE FROM farmer_categories
        WHERE id = $1
        `,
        [id]
      );

      res.json({
        success: true,
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        success: false,
      });
    }
  };