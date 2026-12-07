# Farmers Module — Codebase Review & Enhancement Plan

## 1. Executive Summary

This document reviews the current **Innovative Farmers** module across the database, backend API, Admin Panel, and public website, and specifies the architecture and implementation plan for expanding it to support:

1. **Structured Location & Farm Profile Data** (State, District, Block, Village, Village Terrain/Area, Land Holding, Desi Cow Count, Cow-Based Farming, Certification Status & Issuing Body, Farming Since).
2. **Structured Crop & Harvest Data** across 6 crop categories (**Vegetables, Fruits, Cereals, Pulses, Spices, Medicinal**) with **Crop Name**, **Output/Quantity**, and **Month of Harvesting**.
3. **Enhanced Public Discovery & Filtering** on `/innovative-farmers` (Search, Category/Tag, State, Crop Type, Cow-Based, and Certification filters).
4. **Rich Farmer Profile Display** on `/innovative-farmers/:slug` showcasing farm details and a categorized Crop & Harvest Schedule.

---

## 2. Current Module Review

### 2.1 Files Reviewed
- **Database**: `backend/database/farmers_tables.sql`
- **Backend**:
  - `backend/src/server.js` (mounts `/api/farmers` and `/api/admin/farmers`)
  - `backend/src/routes/farmerRoutes.js`
  - `backend/src/controllers/farmerController.js`
  - `backend/src/routes/adminFarmerRoutes.js`
  - `backend/src/controllers/adminFarmerController.js`
- **Frontend**:
  - `ngo-web/src/utils/api.js` (`farmerAPI`)
  - `ngo-web/src/routes/AppRoutes.jsx` (`/innovative-farmers`, `/innovative-farmers/:slug`)
  - `ngo-web/src/pages/InnovativeFarmers.jsx`
  - `ngo-web/src/pages/FarmerProfile.jsx`
  - `ngo-web/src/components/farmers/FarmerCard.jsx`
  - `ngo-web/src/components/farmers/FeaturedFarmerCard.jsx`
  - `ngo-web/src/components/FeaturedFarmers.jsx`
  - `ngo-web/src/components/admin/FarmersAdminTab.jsx`
  - `ngo-web/src/components/admin/FarmerForm.jsx`
  - `ngo-web/src/components/admin/FarmerCategoriesPanel.jsx`

### 2.2 Current Capabilities
- **Database**:
  - `farmers` table uses `UUID` primary key and `JSONB` arrays for `categories`, `achievements`, `products`, and `gallery`.
  - `farmer_categories` table stores filterable farming tags (`Organic Farming`, `Natural Farming`, `Agro Tourism`, `Dairy Farming`, `Wellness`, `Permaculture`).
- **Backend**:
  - Public endpoints: `GET /api/farmers` (returns a lightweight subset of active farmers), `GET /api/farmers/:slug` (returns full row), `GET /api/farmers/categories/all`.
  - Admin endpoints: CRUD on `/api/farmers/admin/*` and `/api/farmers/categories/*`, plus Cloudinary image uploads/deletions on `/api/admin/farmers/:id/*`.
- **Frontend**:
  - Admin Panel has a two-tab view (`Farmers` | `Categories`), a master-detail farmer editor, and Cloudinary image management.
  - Public `/innovative-farmers` page has a text search (matching `name` and `location`) and single-select `categories` pills.
  - Public `/innovative-farmers/:slug` page displays Hero, Profile Card, About, Achievements, Products & Services, Gallery (Swiper + Lightbox), and Contact Information.

### 2.3 Gaps & Bugs Identified in Current Code
1. **Schema Drift (`farmers_tables.sql`)**: `adminFarmerController.js` reads/writes `profile_image_public_id` and `cover_image_public_id`, but these columns are missing from `farmers_tables.sql`. They should be included in the new migration script (`ADD COLUMN IF NOT EXISTS`).
2. **Missing Input Styling (`FarmerForm.jsx`)**: The `Name` `<input>` (lines 213–229) is missing `className="border rounded-lg px-4 py-3"`, causing it to render without a border in the Admin Panel.
3. **Missing Null Guard (`adminFarmerController.js`)**: `uploadGalleryImages` accesses `farmer.rows[0].gallery` without checking `if (!farmer.rows.length)` (unlike `uploadProfileImage` and `uploadCoverImage`).
4. **Limited Public Listing Payload**: `getAllFarmers` in `farmerController.js` only selects `id, name, slug, designation, location, short_bio, profile_image, categories, is_featured`. It does not return state, crop types, or farming attributes needed for filtering and card badges.
5. **Unstructured Location & No Crop/Certification Fields**: Location is a single free-text `location` string; there are no fields for State/District/Block/Village, land size, cow count, cow-based farming, certification, or structured crops.

---

## 3. New Data Model & Features

Based on the provided spreadsheets and farm data sheets, the following data points will be supported:

### 3.1 New Farmer Profile Fields
| Spreadsheet Field | DB Column | Type | Example Values / Notes |
|---|---|---|---|
| `STATE` | `state` | `VARCHAR(100)` | `Rajasthan`, `Uttar Pradesh` (normalized for filtering) |
| `DISTRICT` | `district` | `VARCHAR(100)` | `Nagaur`, `Kanpur Dehat`, `Varanasi` |
| `BLOCK` | `block` | `VARCHAR(100)` | `Khinvsar`, `Sarvankhera`, `Pindra` |
| `VILLAGE` | `village` | `VARCHAR(150)` | `Panchala Siddha`, `Dalpatpur`, `Phoolpur` |
| `AREA / HEIGHT OF VILLAGE` | `village_area_type` | `VARCHAR(100)` | `Maidaani`, `Hilly`, etc. |
| `LAND` | `land_area` | `VARCHAR(100)` | `45 Bigha`, `8 acres`, `3.75 Hectare` |
| `DESI COW COUNTS` | `desi_cow_count` | `VARCHAR(255)` | Stored as text to support both numbers (`5`, `0`) and details (`4 cows, 2 bulls`, `3 Gir Cow`, `1 Gangateeri & 2 Gir`) |
| `IS FARMING IS COW BASED` | `is_cow_based` | `BOOLEAN` (default `false`) | `true` (`YES`) / `false` (`NO`) |
| `CERTIFIED OR NOT` | `certification_status` | `VARCHAR(30)` (default `'no'`) | `'yes'` (Certified), `'no'` (Not Certified), `'applied'` (Applied) |
| `CERTIFICATE ISSUED BY` | `certificate_issued_by` | `VARCHAR(255)` | `PGS India`, `India Organic UP`, `Rajasthan State Organic Certification Agency` |
| `FROM WHICH YEAR` | `farming_since` | `VARCHAR(100)` | Supports year (`2016`, `1995`) or duration (`Since 50 years`, `2 years`) |

> **Backward Compatibility**: The existing `location` column is preserved. In the Admin Panel, if `location` is left blank while `district`/`state` are filled, `location` can auto-populate as `District, State` (or `State`) so existing cards and SEO descriptions continue working seamlessly.

### 3.2 Structured Crops (`crops` JSONB)
Each farmer can have any number of crop entries across **6 standardized crop types**:
1. **Vegetables**
2. **Fruits**
3. **Cereals**
4. **Pulses**
5. **Spices**
6. **Medicinal** (Medicinal Plants)

Each crop object in the `crops` JSONB array will have the following shape:
```json
{
  "type": "Vegetables",
  "name": "Onion",
  "output": "100 quin",
  "harvest_month": "May-June",
  "notes": ""
}
```
- **Why JSONB?** It matches the existing `farmers` schema pattern (`categories`, `achievements`, `products`, `gallery`), keeps `createFarmer` / `updateFarmer` atomic in a single SQL query, and supports fast PostgreSQL GIN indexing (`@>`) as well as clean frontend grouping.
- **Handling `"NA"` / `"No"` / Seasonal Notes**: Entries like `NA` or `No` in the spreadsheet are omitted. General notes like `"All seasonal vegetables in small quantities"` can be stored in `notes` (either on a crop row or as a category note).

---

## 4. Implementation Plan

### Phase 1: Database Migration (`backend/database/farmers_v2_migration.sql`)
Create a safe, idempotent migration script (and update `farmers_tables.sql` for fresh setups):
```sql
ALTER TABLE farmers
  ADD COLUMN IF NOT EXISTS profile_image_public_id TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_public_id TEXT,
  ADD COLUMN IF NOT EXISTS state VARCHAR(100),
  ADD COLUMN IF NOT EXISTS district VARCHAR(100),
  ADD COLUMN IF NOT EXISTS block VARCHAR(100),
  ADD COLUMN IF NOT EXISTS village VARCHAR(150),
  ADD COLUMN IF NOT EXISTS village_area_type VARCHAR(100),
  ADD COLUMN IF NOT EXISTS land_area VARCHAR(100),
  ADD COLUMN IF NOT EXISTS desi_cow_count VARCHAR(255),
  ADD COLUMN IF NOT EXISTS is_cow_based BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS certification_status VARCHAR(30) DEFAULT 'no',
  ADD COLUMN IF NOT EXISTS certificate_issued_by VARCHAR(255),
  ADD COLUMN IF NOT EXISTS farming_since VARCHAR(100),
  ADD COLUMN IF NOT EXISTS crops JSONB DEFAULT '[]';

-- Optional indexes for fast filtering
CREATE INDEX IF NOT EXISTS idx_farmers_state ON farmers (state);
CREATE INDEX IF NOT EXISTS idx_farmers_is_cow_based ON farmers (is_cow_based);
CREATE INDEX IF NOT EXISTS idx_farmers_certification_status ON farmers (certification_status);
CREATE INDEX IF NOT EXISTS idx_farmers_crops_gin ON farmers USING GIN (crops);
```

---

### Phase 2: Backend Updates (`backend/src/controllers/`)

#### 2.1 `farmerController.js`
1. **`getAllFarmers` (Public Listing)**:
   - Include the new summary fields in the `SELECT`:
     `state, district, village, land_area, is_cow_based, certification_status, crops`
   - Support optional query parameters (`?state=&category=&cropType=&cowBased=&certified=&search=`) **or** return all active farmers with these fields so client-side instant filtering remains snappy (while also supporting query-param filtering on the API if the list grows large).
   - Add a helper endpoint `GET /api/farmers/filters` (optional) or derive distinct `states` and `cropTypes` dynamically from active farmers.
2. **`getFarmerBySlug` (Public Profile)**:
   - Already uses `SELECT * FROM farmers WHERE slug = $1 AND is_active = true`, so all new columns and `crops` will automatically be returned.
3. **`createFarmer` & `updateFarmer` (Admin)**:
   - Accept and persist all 11 new fields (`state`, `district`, `block`, `village`, `village_area_type`, `land_area`, `desi_cow_count`, `is_cow_based`, `certification_status`, `certificate_issued_by`, `farming_since`) and `JSON.stringify(crops || [])`.
   - Normalize `state` (e.g., trim whitespace) and auto-fallback `location` if empty (`[district, state].filter(Boolean).join(', ')`).
   - Clean empty crop rows before saving (ignore rows where `name` is empty).

#### 2.2 `adminFarmerController.js`
- Add `if (!farmer.rows.length)` guard in `uploadGalleryImages` to prevent crashes on invalid farmer IDs.

---

### Phase 3: Admin Panel Updates (`ngo-web/src/components/admin/`)

1. **`FarmersAdminTab.jsx`**:
   - Update `emptyFarmer` default state with all new fields (`state: ''`, `district: ''`, `block: ''`, `village: ''`, `village_area_type: ''`, `land_area: ''`, `desi_cow_count: ''`, `is_cow_based: false`, `certification_status: 'no'`, `certificate_issued_by: ''`, `farming_since: ''`, `crops: []`).
   - Enhance the left sidebar search to also match by `state` and `district`, and show `District, State` (or `location`) in the list item subtitle.
2. **`FarmerForm.jsx`**:
   - Fix missing border class on the `Name` input.
   - Reorganize the form into clear, collapsible/bordered sections:
     - **Basic Info**: Name, Slug, Designation, Display Location (auto-filled from District + State if blank).
     - **Structured Location**: State (dropdown of Indian states + custom/other option for consistency), District, Block, Village, Village Area/Terrain Type (e.g., Maidaani).
     - **Farm & Certification Details**: Land Area, Farming Since, Desi Cow Count, Is Farming Cow-Based (checkbox/toggle), Certification Status (`Yes` / `No` / `Applied`), Certificate Issued By (shown/enabled when status is `yes` or `applied`).
     - **Crops & Harvest Schedule (`CropManager` subcomponent)**:
       - Organized by the 6 crop types (**Vegetables, Fruits, Cereals, Pulses, Spices, Medicinal**) or with a Crop Type selector per row.
       - Each row has: **Crop Type** (dropdown), **Crop Name**, **Output / Quantity** (e.g., `100 quin`), **Month of Harvesting** (e.g., `May-June`), **Notes** (optional), and **Remove** button.
       - `+ Add Crop` button (and quick-add per category).
     - **Existing Sections**: Bios, Profile/Cover Images, Contact & Social (note: Phone supports multiple comma-separated numbers), Categories, Products & Services, Achievements, Gallery, Featured/Active toggles.

---

### Phase 4: Public Website Updates (`ngo-web/src/`)

#### 4.1 `InnovativeFarmers.jsx` (Public Listing & Filters)
Add a clean, responsive filter bar above the farmer grid:
1. **Search Bar**: Searches across `name`, `location`, `state`, `district`, `village`, and **crop names** (e.g., searching `"Turmeric"` or `"Nagaur"` finds matching farmers).
2. **Existing Category/Tag Pills**: `All`, `Agro Tourism`, `Dairy Farming`, `Eco Tourism`, `Farm Stay`, `Natural Farming`, `Organic Farming`, etc.
3. **New Filter Controls**:
   - **State Filter** (Dropdown): Dynamically populated from active farmers (e.g., `All States`, `Rajasthan`, `Uttar Pradesh`).
   - **Crop Type Filter** (Pills or Dropdown): `All Crops`, `Vegetables`, `Fruits`, `Cereals`, `Pulses`, `Spices`, `Medicinal`.
   - **Practice & Certification Quick Filters** (Toggle pills / checkboxes):
     - `🐄 Cow-Based Farming`
     - `✅ Certified Organic/Natural`
4. **Filter UX**:
   - All filters combine with `AND` logic (e.g., *State = Rajasthan* + *Crop Type = Spices* + *Cow-Based = Yes*).
   - Display result count (`Showing X farmers`) and a `Clear Filters` button when any filter is active.

#### 4.2 `FarmerCard.jsx` & `FeaturedFarmerCard.jsx`
- **Location**: Display `district, state` (falling back to `location`).
- **Badges**: Show subtle badges if `is_cow_based` (`🐄 Cow-Based`) or `certification_status === 'yes'` (`✅ Certified`).
- **Crop Types Summary**: Show a compact row of unique crop types grown (e.g., `🌱 Vegetables • Cereals • Spices`) so visitors can scan a farmer's produce at a glance.

#### 4.3 `FarmerProfile.jsx` (Public Farmer Profile)
Enhance the profile page with two new dedicated sections between **About** and **Achievements**:
1. **Farm & Practices Overview** (4-column / 2-column info cards):
   - **Location**: Village, Block, District, State (+ Village Area Type if set).
   - **Land Holding**: e.g., `45 Bigha` / `8 acres`.
   - **Cow-Based Farming**: `Yes` / `No` + Desi Cow Count (e.g., `5 Desi Cows` or `4 cows, 2 bulls`).
   - **Certification**: Status (`Certified` / `Applied` / `Not Certified`), Issuing Body (`PGS India`, etc.), and `Farming Since` (`2016`).
2. **Crops & Harvest Calendar**:
   - Only render crop categories where the farmer has at least 1 crop entry.
   - Group crops by type (**Vegetables, Fruits, Cereals, Pulses, Spices, Medicinal**) with category icons/badges.
   - For each category, display a clean responsive table or card list showing:
     - **Crop Name**
     - **Output / Quantity**
     - **Month of Harvesting**
     - *(Optional)* Notes

---

## 5. Optional / Future Enhancement: Bulk Data Import
Since existing farmer records are maintained in `.xlsx` / `.csv` sheets (with 4 farmers arranged side-by-side per block), we can also add a one-time **Node.js import script** (`backend/database/import_farmers.js`) or an **Admin Excel Upload** feature to parse that exact sheet layout, normalize state names (`U.P.` → `Uttar Pradesh`, `RAJASTHAN` → `Rajasthan`), skip `NA`/`No` crop rows, and seed the database cleanly.

---

## 6. Confirmation Checklist Before Implementation
Please review and confirm:
1. **Crop Types**: Are the 6 categories (**Vegetables, Fruits, Cereals, Pulses, Spices, Medicinal**) complete? Yes
2. **Public Contact Privacy**: Should `phone` / `mobile no.` continue to be displayed publicly on `FarmerProfile.jsx` (as it is currently)? Yes
3. **Filters on Public Page**: Are **Categories/Tags**, **State**, **Crop Type**, **Cow-Based**, and **Certified** the exact filters you want? Yes
4. **Data Import**: Would you like a one-time import script for your existing `.xlsx`/`.csv` farmer sheet included in the implementation? No
