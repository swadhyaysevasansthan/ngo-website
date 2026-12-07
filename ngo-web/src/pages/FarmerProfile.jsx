import React, { useEffect, useState } from 'react';
import {
  useParams,
  Link,
} from 'react-router-dom';

import {
  MapPin,
  Phone,
  Mail,
  Globe,
  Facebook,
  Instagram,
  ArrowLeft,
  Award,
  Package,
  Sprout,
  ShieldCheck,
  Tractor,
  Leaf,
  Clock,
} from 'lucide-react';

import { farmerAPI } from '../utils/api';
import SEO from '../components/SEO';
import CropTypeIcon from '../components/farmers/CropTypeIcon';
import {
  CROP_TYPES,
  formatFarmerLocation,
} from '../constants/farmerConstants';

import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';

import 'swiper/css';
import 'swiper/css/navigation';

const FarmerProfile = () => {
  const { slug } = useParams();

  const [farmer, setFarmer] = useState(null);
  const [loading, setLoading] =
    useState(true);
  const [selectedImage, setSelectedImage] = useState(null);

  useEffect(() => {
    loadFarmer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (farmer) {
      document.title = `${farmer.name} - Swadhyay Seva Foundation`;
    }

    return () => {
      document.title =
        'Swadhyay Seva Foundation';
    };
  }, [farmer]);

  const loadFarmer = async () => {
    try {
      const res =
        await farmerAPI.getBySlug(slug);

      setFarmer(res.data.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading farmer profile...
      </div>
    );
  }

  if (!farmer) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center">
        <h2 className="text-3xl font-bold mb-4">
          Farmer Not Found
        </h2>

        <Link
          to="/innovative-farmers"
          className="text-primary"
        >
          Back to Farmers
        </Link>
      </div>
    );
  }

  const displayLocation = formatFarmerLocation(farmer);

  const groupedCrops = CROP_TYPES.reduce((acc, type) => {
    const items = (farmer.crops || []).filter(
      (c) => c?.type === type && (c.name || c.notes)
    );
    if (items.length > 0) {
      acc.push({ type, items });
    }
    return acc;
  }, []);

  const hasFarmDetails = Boolean(
    farmer.state ||
      farmer.district ||
      farmer.block ||
      farmer.village ||
      farmer.village_area_type ||
      farmer.land_area ||
      farmer.desi_cow_count ||
      farmer.is_cow_based ||
      (farmer.certification_status && farmer.certification_status !== 'no') ||
      farmer.certificate_issued_by ||
      farmer.farming_since
  );

  const certificationLabel =
    farmer.certification_status === 'yes'
      ? 'Certified'
      : farmer.certification_status === 'applied'
        ? 'Applied'
        : 'Not Certified';

  return (
    <div>
      <SEO
        title={farmer ? `${farmer.name} | Innovative Farmers | Swadhyay Seva Foundation` : undefined}
        description={farmer ? `${farmer.name} from ${displayLocation || 'India'} - Discover their sustainable practices, innovative natural farming techniques, and inspiring achievements.` : undefined}
        image={farmer?.profile_image || farmer?.cover_image}
      />

      {/* HERO */}

      <section className="relative">

        {farmer.cover_image ? (
          <div
            className="h-[350px] md:h-[450px] bg-cover bg-center"
            style={{
              backgroundImage: `url(${farmer.cover_image})`,
            }}
          />
        ) : (
          <div className="h-[350px] md:h-[450px] bg-gradient-to-r from-primary-600 to-saffron-600" />
        )}

        <div className="absolute inset-0 bg-black/25" />

        <div className="absolute top-6 left-6">
          <Link
            to="/innovative-farmers"
            className="inline-flex items-center gap-2 bg-white/90 px-4 py-2 rounded-lg"
          >
            <ArrowLeft size={18} />
            Back
          </Link>
        </div>

      </section>

      {/* PROFILE */}

      <section className="max-w-7xl mx-auto px-4">

        <div className="relative -mt-24 z-10">

          <div className="bg-white rounded-3xl shadow-xl p-8">

            <div className="flex flex-col md:flex-row gap-8">

              <div>

                <img
                  src={farmer.profile_image || '/images/team/user.png'}
                  alt={farmer.name}
                  className="w-40 h-40 rounded-2xl object-cover shadow-lg"
                />

              </div>

              <div className="flex-1">

                <div className="flex flex-wrap items-center gap-3 mb-3">

                  <h1 className="text-4xl font-bold">
                    {farmer.name}
                  </h1>

                  {farmer.is_featured && (
                    <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-sm font-semibold">
                      ⭐ Featured Farmer
                    </span>
                  )}

                </div>

                {farmer.designation && (
                  <p className="text-xl text-primary font-medium mb-3">
                    {farmer.designation}
                  </p>
                )}

                {displayLocation && (
                  <div className="flex items-center gap-2 text-gray-500 mb-4">
                    <MapPin size={18} />
                    {displayLocation}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">

                  {(farmer.categories || []).map(
                    (category) => (
                      <span
                        key={category}
                        className="bg-green-50 text-green-700 px-3 py-1 rounded-full text-sm"
                      >
                        {category}
                      </span>
                    )
                  )}

                  {farmer.is_cow_based && (
                    <span className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-full text-sm font-medium">
                      <Leaf size={14} />
                      Cow-Based Farming
                    </span>
                  )}

                  {farmer.certification_status === 'yes' && (
                    <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full text-sm font-medium">
                      <ShieldCheck size={14} />
                      Certified
                    </span>
                  )}

                  {farmer.certification_status === 'applied' && (
                    <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-800 border border-blue-200 px-3 py-1 rounded-full text-sm font-medium">
                      <Clock size={14} />
                      Certification Applied
                    </span>
                  )}

                </div>

              </div>

            </div>

          </div>

        </div>

      </section>

      {/* ABOUT */}

      {(farmer.detailed_bio ||
        farmer.short_bio) && (
          <section className="max-w-7xl mx-auto px-4 py-16">

            <h2 className="text-3xl font-bold mb-6">
              About
            </h2>

            <div className="bg-white rounded-2xl shadow-md p-8">
              <p className="text-gray-700 leading-8 whitespace-pre-line">
                {farmer.detailed_bio ||
                  farmer.short_bio}
              </p>
            </div>

          </section>
        )}

      {/* FARM & PRACTICES OVERVIEW */}

      {hasFarmDetails && (
        <section className="max-w-7xl mx-auto px-4 pt-12 pb-6">
          <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
            <Tractor className="text-primary" />
            Farm &amp; Practices Overview
          </h2>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(farmer.village || farmer.block || farmer.district || farmer.state) && (
              <div className="bg-white rounded-2xl shadow-md p-6 border border-gray-100">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Location Details
                </p>
                <div className="space-y-1 text-sm text-gray-700">
                  {farmer.village && (
                    <p><span className="font-medium">Village:</span> {farmer.village}</p>
                  )}
                  {farmer.block && (
                    <p><span className="font-medium">Block:</span> {farmer.block}</p>
                  )}
                  {farmer.district && (
                    <p><span className="font-medium">District:</span> {farmer.district}</p>
                  )}
                  {farmer.state && (
                    <p><span className="font-medium">State:</span> {farmer.state}</p>
                  )}
                  {farmer.village_area_type && (
                    <p><span className="font-medium">Terrain:</span> {farmer.village_area_type}</p>
                  )}
                </div>
              </div>
            )}

            {(farmer.land_area || farmer.farming_since) && (
              <div className="bg-white rounded-2xl shadow-md p-6 border border-gray-100">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Land &amp; Experience
                </p>
                <div className="space-y-2 text-sm text-gray-700">
                  {farmer.land_area && (
                    <p>
                      <span className="font-medium">Land Holding:</span>{' '}
                      <span className="text-gray-900 font-semibold">{farmer.land_area}</span>
                    </p>
                  )}
                  {farmer.farming_since && (
                    <p>
                      <span className="font-medium">Farming Since:</span>{' '}
                      <span className="text-gray-900 font-semibold">{farmer.farming_since}</span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {(farmer.is_cow_based || farmer.desi_cow_count) && (
              <div className="bg-white rounded-2xl shadow-md p-6 border border-gray-100">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Cow-Based Farming
                </p>
                <div className="space-y-2 text-sm text-gray-700">
                  <p>
                    <span className="font-medium">Cow-Based:</span>{' '}
                    <span className={`font-semibold ${farmer.is_cow_based ? 'text-amber-700' : 'text-gray-600'}`}>
                      {farmer.is_cow_based ? 'Yes' : 'No'}
                    </span>
                  </p>
                  {farmer.desi_cow_count && (
                    <p>
                      <span className="font-medium">Desi Cows:</span>{' '}
                      <span className="text-gray-900 font-semibold">{farmer.desi_cow_count}</span>
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl shadow-md p-6 border border-gray-100">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-600" />
                Certification
              </p>
              <div className="space-y-2 text-sm text-gray-700">
                <p>
                  <span className="font-medium">Status:</span>{' '}
                  <span
                    className={`font-semibold ${
                      farmer.certification_status === 'yes'
                        ? 'text-emerald-700'
                        : farmer.certification_status === 'applied'
                          ? 'text-blue-700'
                          : 'text-gray-600'
                    }`}
                  >
                    {certificationLabel}
                  </span>
                </p>
                {farmer.certificate_issued_by &&
                  farmer.certificate_issued_by.toLowerCase() !== 'no' && (
                    <p>
                      <span className="font-medium">Issued By:</span>{' '}
                      <span className="text-gray-900">{farmer.certificate_issued_by}</span>
                    </p>
                  )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* CROPS & HARVEST SCHEDULE */}

      {groupedCrops.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-12">
          <h2 className="text-3xl font-bold mb-8 flex items-center gap-3">
            <Sprout className="text-green-600" />
            Crops &amp; Harvest Schedule
          </h2>

          <div className="grid md:grid-cols-2 gap-6">
            {groupedCrops.map(({ type, items }) => (
                <div
                  key={type}
                  className="bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden"
                >
                  <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <CropTypeIcon type={type} size={18} className="text-primary" />
                      <span>{type}</span>
                    </h3>
                    <span className="text-xs font-medium text-gray-500">
                      {items.length} {items.length === 1 ? 'crop' : 'crops'}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs uppercase text-gray-500 bg-gray-50/60 border-b">
                        <tr>
                          <th className="px-5 py-3 font-semibold">Crop</th>
                          <th className="px-5 py-3 font-semibold">Output</th>
                          <th className="px-5 py-3 font-semibold">Harvest Month</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {items.map((crop, idx) => (
                          <tr key={idx} className="hover:bg-gray-50/50">
                            <td className="px-5 py-3 font-medium text-gray-900">
                              <div>{crop.name || '—'}</div>
                              {crop.notes && (
                                <div className="text-xs text-gray-500 font-normal mt-0.5">
                                  {crop.notes}
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-3 text-gray-700">
                              {crop.output || '—'}
                            </td>
                            <td className="px-5 py-3 text-gray-700">
                              {crop.harvest_month || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
            ))}
          </div>
        </section>
      )}

      {/* ACHIEVEMENTS */}

      {farmer.achievements?.length >
        0 && (
          <section className="max-w-7xl mx-auto px-4 pb-16">

            <h2 className="text-3xl font-bold mb-8 flex items-center gap-3">
              <Award />
              Achievements
            </h2>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">

              {farmer.achievements.map(
                (
                  achievement,
                  index
                ) => (
                  <div
                    key={index}
                    className="bg-white rounded-2xl shadow-md p-6"
                  >
                    {achievement}
                  </div>
                )
              )}

            </div>

          </section>
        )}

      {/* PRODUCTS */}

      {farmer.products?.length >
        0 && (
          <section className="max-w-7xl mx-auto px-4 pb-16">

            <h2 className="text-3xl font-bold mb-8 flex items-center gap-3">
              <Package />
              Products & Services
            </h2>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">

              {farmer.products.map(
                (
                  product,
                  index
                ) => (
                  <div
                    key={index}
                    className="bg-white rounded-2xl shadow-md p-6"
                  >
                    {product}
                  </div>
                )
              )}

            </div>

          </section>
        )}

      {/* GALLERY */}

      {farmer.gallery?.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pb-16">

          <h2 className="text-3xl font-bold mb-8">
            Gallery
          </h2>

          <Swiper
            modules={[Navigation]}
            navigation
            spaceBetween={20}
            breakpoints={{
              0: {
                slidesPerView: 1,
              },
              768: {
                slidesPerView: 2,
              },
              1024: {
                slidesPerView: 3,
              },
            }}
          >
            {farmer.gallery.map(
              (image, index) => (
                <SwiperSlide key={index}>
                  <img
                    src={image.url}
                    alt=""
                    onClick={() =>
                      setSelectedImage(image.url)
                    }
                    className="w-full h-80 object-cover rounded-2xl cursor-pointer"
                  />
                </SwiperSlide>
              )
            )}
          </Swiper>

        </section>
      )}

      {/* CONTACT */}

      {(farmer.phone ||
        farmer.email ||
        farmer.website ||
        farmer.address ||
        farmer.facebook ||
        farmer.instagram) && (
          <section className="max-w-7xl mx-auto px-4 pb-24">

            <h2 className="text-3xl font-bold mb-8">
              Contact Information
            </h2>

            <div className="grid md:grid-cols-2 gap-5">

              {farmer.phone && (
                <div className="bg-white rounded-2xl shadow-md p-5 flex gap-3">
                  <Phone />
                  {farmer.phone}
                </div>
              )}

              {farmer.email && (
                <div className="bg-white rounded-2xl shadow-md p-5 flex gap-3">
                  <Mail />
                  {farmer.email}
                </div>
              )}

              {farmer.website && (
                <a
                  href={farmer.website}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-white rounded-2xl shadow-md p-5 flex gap-3"
                >
                  <Globe />
                  Website
                </a>
              )}

              {farmer.instagram && (
                <a
                  href={farmer.instagram}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-white rounded-2xl shadow-md p-5 flex gap-3"
                >
                  <Instagram />
                  Instagram
                </a>
              )}

              {farmer.facebook && (
                <a
                  href={farmer.facebook}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-white rounded-2xl shadow-md p-5 flex gap-3"
                >
                  <Facebook />
                  Facebook
                </a>
              )}

              {farmer.address && (
                <div className="bg-white rounded-2xl shadow-md p-5 flex gap-3">
                  <MapPin />
                  {farmer.address}
                </div>
              )}

            </div>

          </section>
        )}
      {selectedImage && (
        <div
          className="fixed inset-0 bg-black/90 z-[9999] flex items-center justify-center p-4"
          onClick={() =>
            setSelectedImage(null)
          }
        >
          <img
            src={selectedImage}
            alt=""
            className="max-w-full max-h-full object-contain rounded-xl"
            onClick={(e) =>
              e.stopPropagation()
            }
          />

          <button
            className="absolute top-5 right-5 text-white text-4xl"
            onClick={() =>
              setSelectedImage(null)
            }
          >
            ×
          </button>
        </div>
      )}

    </div>
  );
};

export default FarmerProfile;