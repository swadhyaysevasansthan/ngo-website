import React from 'react';
import {
  Carrot,
  Apple,
  Wheat,
  Sprout,
  Flame,
  Leaf,
} from 'lucide-react';

const ICON_MAP = {
  Vegetables: Carrot,
  Fruits: Apple,
  Cereals: Wheat,
  Pulses: Sprout,
  Spices: Flame,
  Medicinal: Leaf,
};

const CropTypeIcon = ({ type, size = 14, className = '' }) => {
  const Icon = ICON_MAP[type] || Sprout;
  return <Icon size={size} className={className} />;
};

export default CropTypeIcon;
