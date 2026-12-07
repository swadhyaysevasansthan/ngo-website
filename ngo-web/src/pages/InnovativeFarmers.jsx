import React, { useEffect, useMemo, useState } from 'react';
import { Leaf, ShieldCheck } from 'lucide-react';
import FarmerCard from '../components/farmers/FarmerCard';
import { farmerAPI } from '../utils/api';
import { CROP_TYPES } from '../constants/farmerConstants';

const InnovativeFarmers = () => {
  const [farmers, setFarmers] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] =
    useState('All');
  const [selectedState, setSelectedState] = useState('All');
  const [selectedCropType, setSelectedCropType] = useState('All');
  const [cowBasedOnly, setCowBasedOnly] = useState(false);
  const [certifiedOnly, setCertifiedOnly] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [farmersRes, categoriesRes] =
        await Promise.all([
          farmerAPI.getAll(),
          farmerAPI.getCategories(),
        ]);

      setFarmers(
        farmersRes.data.data || []
      );

      setCategories(
        categoriesRes.data.data || []
      );
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const availableStates = useMemo(() => {
    const set = new Set();
    farmers.forEach((f) => {
      if (f.state && f.state.trim()) {
        set.add(f.state.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [farmers]);

  const hasActiveFilters =
    search.trim() !== '' ||
    selectedCategory !== 'All' ||
    selectedState !== 'All' ||
    selectedCropType !== 'All' ||
    cowBasedOnly ||
    certifiedOnly;

  const clearAllFilters = () => {
    setSearch('');
    setSelectedCategory('All');
    setSelectedState('All');
    setSelectedCropType('All');
    setCowBasedOnly(false);
    setCertifiedOnly(false);
  };

  const filteredFarmers = useMemo(() => {
    const q = search.trim().toLowerCase();

    return farmers.filter((farmer) => {
      const cropMatchInSearch =
        Array.isArray(farmer.crops) &&
        farmer.crops.some((c) =>
          c?.name?.toLowerCase().includes(q)
        );

      const searchMatch =
        !q ||
        farmer.name?.toLowerCase().includes(q) ||
        farmer.location?.toLowerCase().includes(q) ||
        farmer.state?.toLowerCase().includes(q) ||
        farmer.district?.toLowerCase().includes(q) ||
        farmer.village?.toLowerCase().includes(q) ||
        cropMatchInSearch;

      const categoryMatch =
        selectedCategory === 'All'
          ? true
          : farmer.categories?.includes(
              selectedCategory
            );

      const stateMatch =
        selectedState === 'All'
          ? true
          : farmer.state?.trim().toLowerCase() ===
            selectedState.toLowerCase();

      const cropTypeMatch =
        selectedCropType === 'All'
          ? true
          : Array.isArray(farmer.crops) &&
            farmer.crops.some(
              (c) =>
                c?.type === selectedCropType &&
                (c.name || c.notes)
            );

      const cowBasedMatch = cowBasedOnly
        ? Boolean(farmer.is_cow_based)
        : true;

      const certifiedMatch = certifiedOnly
        ? farmer.certification_status === 'yes'
        : true;

      return (
        searchMatch &&
        categoryMatch &&
        stateMatch &&
        cropTypeMatch &&
        cowBasedMatch &&
        certifiedMatch
      );
    });
  }, [
    farmers,
    search,
    selectedCategory,
    selectedState,
    selectedCropType,
    cowBasedOnly,
    certifiedOnly,
  ]);

  return (
    <div>

      {/* HERO */}

      <section className="relative overflow-hidden bg-gradient-to-r from-primary-600 to-saffron-600 text-white py-24">

        <div className="absolute inset-0 bg-black/10" />

        <div className="relative max-w-7xl mx-auto px-4 text-center">

          <h1 className="text-4xl md:text-6xl font-bold mb-6">
            Our Innovative Farmers
          </h1>

          <p className="text-lg md:text-xl max-w-3xl mx-auto text-green-50">
            Celebrating farmers who are
            transforming agriculture through
            innovation, sustainability and
            community leadership.
          </p>

        </div>
      </section>

      {/* FILTERS */}

      <section className="max-w-7xl mx-auto px-4 py-10">
        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-4 flex flex-wrap lg:flex-nowrap items-center gap-3">
          <input
            type="text"
            placeholder="Search name, state, district, or crop..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full lg:flex-1 min-w-[200px] border rounded-xl px-4 py-2.5 text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
          />

          <select
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="border rounded-xl px-3.5 py-2.5 text-sm bg-white min-w-[140px]"
            aria-label="Filter by state"
          >
            <option value="All">All States</option>
            {availableStates.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="border rounded-xl px-3.5 py-2.5 text-sm bg-white min-w-[155px]"
            aria-label="Filter by category"
          >
            <option value="All">All Categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.name}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            value={selectedCropType}
            onChange={(e) => setSelectedCropType(e.target.value)}
            className="border rounded-xl px-3.5 py-2.5 text-sm bg-white min-w-[145px]"
            aria-label="Filter by crop type"
          >
            <option value="All">All Crops</option>
            {CROP_TYPES.map((cropType) => (
              <option key={cropType} value={cropType}>
                {cropType}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setCowBasedOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium border whitespace-nowrap transition ${
              cowBasedOnly
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Leaf size={15} />
            <span>Cow-Based</span>
          </button>

          <button
            type="button"
            onClick={() => setCertifiedOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium border whitespace-nowrap transition ${
              certifiedOnly
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <ShieldCheck size={15} />
            <span>Certified</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 whitespace-nowrap transition"
            >
              Clear
            </button>
          )}
        </div>
      </section>

      {/* FEATURED */}
      {/* 
      {featuredFarmers.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pb-12">

          <h2 className="text-3xl font-bold mb-8">
            ⭐ Featured Farmers
          </h2>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {featuredFarmers.map(
              (farmer) => (
                <FarmerCard
                  key={farmer.id}
                  farmer={farmer}
                />
              )
            )}
          </div>

        </section>
      )} */}

      {/* ALL FARMERS */}

      <section className="max-w-7xl mx-auto px-4 pb-20">

        <div className="flex items-center justify-between mb-8">
          <h2 className="text-3xl font-bold">
            All Farmers
          </h2>
          {!loading && (
            <span className="text-sm text-gray-500">
              Showing {filteredFarmers.length} {filteredFarmers.length === 1 ? 'farmer' : 'farmers'}
            </span>
          )}
        </div>

        {loading ? (
          <div className="text-center py-12">
            Loading...
          </div>
        ) : filteredFarmers.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-md p-12 text-center">
            <h3 className="text-2xl font-semibold text-gray-700">
              No farmers found
            </h3>

            <p className="text-gray-500 mt-2">
              Try changing your search or category filter.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredFarmers.map((farmer) => (
              <FarmerCard
                key={farmer.id}
                farmer={farmer}
              />
            ))}
          </div>
        )}
      </section>

    </div>
  );
};

export default InnovativeFarmers;