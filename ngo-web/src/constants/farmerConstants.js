export const CROP_TYPES = [
  'Vegetables',
  'Fruits',
  'Cereals',
  'Pulses',
  'Spices',
  'Medicinal',
];

export const CROP_TYPE_META = {
  Vegetables: { icon: '🥬', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Fruits: { icon: '🍎', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  Cereals: { icon: '🌾', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  Pulses: { icon: '🫘', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200' },
  Spices: { icon: '🌶️', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  Medicinal: { icon: '🌿', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200' },
};

export const CERTIFICATION_OPTIONS = [
  { value: 'no', label: 'Not Certified' },
  { value: 'yes', label: 'Certified' },
  { value: 'applied', label: 'Applied' },
];

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
];

export const formatFarmerLocation = (farmer) => {
  if (!farmer) return '';
  const structured = [farmer.district, farmer.state]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(', ');
  return structured || farmer.location || '';
};

export const getUniqueCropTypes = (crops = []) => {
  if (!Array.isArray(crops)) return [];
  const seen = new Set();
  crops.forEach((c) => {
    if (c?.type && (c.name || c.notes)) {
      seen.add(c.type);
    }
  });
  return CROP_TYPES.filter((type) => seen.has(type));
};
