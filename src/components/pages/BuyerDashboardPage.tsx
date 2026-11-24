import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  RefreshCw,
  LogOut,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  MapPin,
  Calendar,
  Phone,
  Mail,
  Edit2,
  Trash2,
  X,
  Package,
  Layers,
  ArrowRight,
  ShieldCheck,
  Check,
  Clock,
} from 'lucide-react';
import { FarmGenLogo } from '../common/FarmGenLogo';
import {
  fetchBuyerListings,
  createBuyerListing,
  updateBuyerListing,
  deleteBuyerListing,
  fetchBuyerProfile,
  BuyerListing,
  BuyerProfile,
} from '../../services/buyerService';
import { fetchReferenceRates } from '../../services/marketService';

interface BuyerDashboardPageProps {
  onLogout: () => void;
  buyerUser?: any;
}

const COMMON_CROPS = [
  'Tomato',
  'Rice',
  'Maize',
  'Cotton',
  'Sugarcane',
  'Chilli',
  'Groundnut',
  'Onion',
  'Potato',
  'Banana',
];

export const BuyerDashboardPage: React.FC<BuyerDashboardPageProps> = ({ onLogout, buyerUser }) => {
  const [profile, setProfile] = useState<BuyerProfile | null>(null);
  const [listings, setListings] = useState<BuyerListing[]>([]);
  const [referenceRates, setReferenceRates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingListing, setEditingListing] = useState<BuyerListing | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form Fields
  const [formData, setFormData] = useState({
    crop: 'Tomato',
    variety: 'Standard FAQ',
    quantity: '50',
    quantity_unit: 'quintal',
    offered_price: '3400',
    price_unit: 'INR/quintal',
    quality_grade: 'Grade A',
    delivery_location: 'Karur Mandi Commercial Yard',
    district: 'Karur',
    contact_method: 'Phone',
    contact_phone: '+91 ',
    contact_email: '',
    expiry_date: '',
    notes: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [profData, listingsData, refData] = await Promise.all([
        fetchBuyerProfile(),
        fetchBuyerListings(),
        fetchReferenceRates('Tomato', 'Karur'),
      ]);
      if (profData) {
        setProfile(profData);
        setFormData((prev) => ({
          ...prev,
          contact_phone: profData.phone || prev.contact_phone,
          contact_email: profData.email || prev.contact_email,
          district: profData.district || prev.district,
        }));
      }
      setListings(listingsData);
      setReferenceRates(refData);
    } catch (err: any) {
      setError(err?.message || 'Failed to load buyer marketplace data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openNewListingModal = () => {
    setEditingListing(null);
    setModalError(null);
    const thirtyDaysAhead = new Date();
    thirtyDaysAhead.setDate(thirtyDaysAhead.getDate() + 30);
    setFormData({
      crop: 'Tomato',
      variety: 'Standard FAQ',
      quantity: '50',
      quantity_unit: 'quintal',
      offered_price: '3400',
      price_unit: 'INR/quintal',
      quality_grade: 'Grade A',
      delivery_location: profile?.location || 'Karur Mandi Commercial Yard',
      district: profile?.district || 'Karur',
      contact_method: 'Phone',
      contact_phone: profile?.phone || '',
      contact_email: profile?.email || '',
      expiry_date: thirtyDaysAhead.toISOString().split('T')[0],
      notes: 'Prompt payment on weighing & inspection at delivery yard.',
    });
    setIsModalOpen(true);
  };

  const openEditListingModal = (item: BuyerListing) => {
    setEditingListing(item);
    setModalError(null);
    setFormData({
      crop: item.crop,
      variety: item.variety || 'Standard FAQ',
      quantity: String(item.quantity),
      quantity_unit: item.quantity_unit || 'quintal',
      offered_price: String(item.offered_price),
      price_unit: item.price_unit || 'INR/quintal',
      quality_grade: item.quality_grade || 'Grade A',
      delivery_location: item.delivery_location,
      district: item.district || 'Karur',
      contact_method: item.contact_method || 'Phone',
      contact_phone: item.contact_phone || '',
      contact_email: item.contact_email || '',
      expiry_date: item.expiry_date || '',
      notes: item.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const qty = parseFloat(formData.quantity);
    const price = parseFloat(formData.offered_price);

    if (!formData.crop.trim()) {
      setModalError('Please select a target commodity/crop.');
      return;
    }
    if (isNaN(qty) || qty <= 0) {
      setModalError('Quantity must be a positive number.');
      return;
    }
    if (isNaN(price) || price <= 0) {
      setModalError('Offered price must be a positive number.');
      return;
    }
    if (!formData.delivery_location.trim()) {
      setModalError('Please specify delivery or pickup location.');
      return;
    }

    setModalSubmitting(true);
    try {
      if (editingListing) {
        const res = await updateBuyerListing(editingListing.listing_id, {
          crop: formData.crop.trim(),
          variety: formData.variety.trim(),
          quantity: qty,
          quantity_unit: formData.quantity_unit,
          offered_price: price,
          price_unit: formData.price_unit,
          quality_grade: formData.quality_grade,
          delivery_location: formData.delivery_location.trim(),
          district: formData.district.trim(),
          contact_method: formData.contact_method,
          contact_phone: formData.contact_phone.trim(),
          contact_email: formData.contact_email.trim(),
          expiry_date: formData.expiry_date,
          notes: formData.notes.trim(),
        });
        if (!res.success) throw new Error(res.error || 'Failed to update listing');
        setSuccessMessage('Procurement demand updated successfully.');
      } else {
        const res = await createBuyerListing({
          crop: formData.crop.trim(),
          variety: formData.variety.trim(),
          quantity: qty,
          quantity_unit: formData.quantity_unit,
          offered_price: price,
          price_unit: formData.price_unit,
          quality_grade: formData.quality_grade,
          delivery_location: formData.delivery_location.trim(),
          district: formData.district.trim(),
          contact_method: formData.contact_method,
          contact_phone: formData.contact_phone.trim(),
          contact_email: formData.contact_email.trim(),
          expiry_date: formData.expiry_date,
          notes: formData.notes.trim(),
          status: 'ACTIVE',
        });
        if (!res.success) throw new Error(res.error || 'Failed to create listing');
        setSuccessMessage('Procurement demand published. Farmers can now view this listing.');
      }
      setIsModalOpen(false);
      const updatedListings = await fetchBuyerListings();
      setListings(updatedListings);
    } catch (err: any) {
      setModalError(err?.message || 'Error saving listing');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleToggleStatus = async (item: BuyerListing) => {
    const nextStatus: 'ACTIVE' | 'CLOSED' = item.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE';
    try {
      const res = await updateBuyerListing(item.listing_id, { status: nextStatus });
      if (res.success) {
        setListings((prev) =>
          prev.map((l) => (l.listing_id === item.listing_id ? { ...l, status: nextStatus } : l))
        );
        setSuccessMessage(`Listing marked as ${nextStatus}.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to update status');
    }
  };

  const handleDeleteListing = async (listingId: string) => {
    if (!confirm('Are you sure you want to withdraw and delete this demand listing?')) return;
    try {
      const ok = await deleteBuyerListing(listingId);
      if (ok) {
        setListings((prev) => prev.filter((l) => l.listing_id !== listingId));
        setSuccessMessage('Listing deleted successfully.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to delete listing');
    }
  };

  const totalDemandVolume = listings
    .filter((l) => l.status === 'ACTIVE')
    .reduce((acc, l) => acc + (l.quantity || 0), 0);

  const activeListingsCount = listings.filter((l) => l.status === 'ACTIVE').length;

  return (
    <div className="min-h-screen bg-[#F8FAF8] text-slate-800 p-4 sm:p-6 lg:p-8 font-sans">
      {/* Top Header */}
      <header className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <FarmGenLogo size={44} variant="icon-only" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Buyer Procurement Portal
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                COMMERCIAL BUYER
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {profile?.company_name || profile?.buyer_name || buyerUser?.buyer_name || 'Verified Agro Procurement Trader'} • {profile?.district || 'Tamil Nadu'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadData}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={openNewListingModal}
            className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Post New Crop Demand</span>
          </button>

          <button
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50/50 text-rose-700 text-xs font-semibold hover:bg-rose-100/60 transition flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto pt-6 space-y-6">
        {/* Alerts */}
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Active Procurement Demands
            </span>
            <div className="text-2xl font-black text-slate-900 mt-2">
              {activeListingsCount}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Currently broadcast to registered local farmers
            </p>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Total Target Volume
            </span>
            <div className="text-2xl font-black text-emerald-800 mt-2">
              {totalDemandVolume.toLocaleString('en-IN')} <span className="text-sm font-bold text-slate-500">quintals</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Cumulative open procurement volume
            </p>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Procurement Hub
            </span>
            <div className="text-base font-bold text-slate-900 mt-2 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>{profile?.district || 'Karur'}, Tamil Nadu</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Direct connection with regional farmers
            </p>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Trading Assurance
            </span>
            <div className="text-base font-bold text-emerald-700 mt-2 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Verified Direct Link</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Zero middlemen commissions on farmer listings
            </p>
          </div>
        </div>

        {/* Listings Section */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Your Open Procurement Listings
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Farmers see these demand listings when analyzing market intelligence for matching crops
              </p>
            </div>

            <button
              onClick={openNewListingModal}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Demand Listing</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100">
                  <th className="py-3.5 px-4 sm:px-6">Crop / Variety</th>
                  <th className="py-3.5 px-4">Demanded Quantity</th>
                  <th className="py-3.5 px-4">Offered Price</th>
                  <th className="py-3.5 px-4">Delivery Yard</th>
                  <th className="py-3.5 px-4">Contact Method</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Expiry Date</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Loading your procurement demands...
                    </td>
                  </tr>
                ) : listings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <div className="max-w-xs mx-auto space-y-2">
                        <Package className="w-8 h-8 mx-auto text-slate-300" />
                        <p className="text-xs text-slate-600 font-bold">No procurement demands posted yet.</p>
                        <p className="text-[11px] text-slate-400">
                          Click "+ Post New Crop Demand" to announce produce purchasing requirements to local farmers.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  listings.map((item) => {
                    const isActive = item.status === 'ACTIVE';
                    return (
                      <tr key={item.listing_id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3.5 px-4 sm:px-6">
                          <span className="font-bold text-slate-900 block">{item.crop}</span>
                          <span className="text-[11px] text-slate-400">{item.variety || 'Standard FAQ'} • {item.quality_grade || 'FAQ'}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-slate-800">
                            {item.quantity?.toLocaleString('en-IN')} {item.quantity_unit}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-extrabold text-emerald-800">
                            ₹{item.offered_price?.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] text-slate-400 block">per {item.price_unit?.replace('INR/', '') || 'quintal'}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="text-slate-800 block truncate max-w-[150px]">{item.delivery_location}</span>
                          <span className="text-[10px] text-slate-400">{item.district || 'Karur'}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="text-slate-700 block">{item.contact_method}</span>
                          <span className="text-[10px] text-slate-400 block">{item.contact_phone || item.contact_email}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
                          {item.expiry_date || 'N/A'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleToggleStatus(item)}
                              title={isActive ? 'Close / Withdraw Demand' : 'Reactivate Demand'}
                              className={`p-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                                isActive
                                  ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {isActive ? 'Close' : 'Reopen'}
                            </button>
                            <button
                              onClick={() => openEditListingModal(item)}
                              title="Edit Listing"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteListing(item.listing_id)}
                              title="Delete Listing"
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Reference Benchmarks Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-2xs">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-emerald-700" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Official Reference Rates (APMC / TNAU Benchmark)
            </h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Benchmark market prices published by agricultural marketing boards. Use these reference values to offer competitive farmgate quotes to growers.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {referenceRates.length > 0 ? (
              referenceRates.slice(0, 6).map((rate, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 block">{rate.crop}</span>
                    <span className="text-[10px] text-slate-400">{rate.market} • {rate.publication_date}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-extrabold text-emerald-800 text-sm">
                      ₹{rate.modal_price?.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-slate-400 block">/ {rate.unit?.replace('INR/', '') || 'qtl'}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-3 text-xs text-slate-400 py-3">
                Current reference benchmark rates will display here.
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Modal: Create / Edit Listing */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingListing ? 'Edit Procurement Demand' : 'Post New Crop Procurement Demand'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Announce purchase quantity, offered price, and delivery yard to local growers
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Commodity / Crop <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.crop}
                    onChange={(e) => setFormData({ ...formData, crop: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  >
                    {COMMON_CROPS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Variety Specification
                  </label>
                  <input
                    type="text"
                    value={formData.variety}
                    onChange={(e) => setFormData({ ...formData, variety: e.target.value })}
                    placeholder="e.g. Hybrid Shivam, Samba Mahsuri"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Procurement Quantity <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      min="1"
                      required
                      value={formData.quantity}
                      onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                      placeholder="e.g. 50"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                    <select
                      value={formData.quantity_unit}
                      onChange={(e) => setFormData({ ...formData, quantity_unit: e.target.value })}
                      className="px-2 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-hidden"
                    >
                      <option value="quintal">quintal</option>
                      <option value="kg">kg</option>
                      <option value="ton">ton</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Offered Price (₹) <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      min="1"
                      required
                      value={formData.offered_price}
                      onChange={(e) => setFormData({ ...formData, offered_price: e.target.value })}
                      placeholder="e.g. 3400"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                    <select
                      value={formData.price_unit}
                      onChange={(e) => setFormData({ ...formData, price_unit: e.target.value })}
                      className="px-2 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-hidden"
                    >
                      <option value="INR/quintal">₹/quintal</option>
                      <option value="INR/kg">₹/kg</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Quality Requirement / Grade
                  </label>
                  <input
                    type="text"
                    value={formData.quality_grade}
                    onChange={(e) => setFormData({ ...formData, quality_grade: e.target.value })}
                    placeholder="e.g. Grade A, FAQ Standard"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    District
                  </label>
                  <input
                    type="text"
                    value={formData.district}
                    onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                    placeholder="e.g. Karur, Namakkal, Salem"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Delivery Yard / Pickup Location <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.delivery_location}
                  onChange={(e) => setFormData({ ...formData, delivery_location: e.target.value })}
                  placeholder="e.g. Karur Mandi Yard 4, or Farmgate pickup within 25km"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Contact Preference
                  </label>
                  <select
                    value={formData.contact_method}
                    onChange={(e) => setFormData({ ...formData, contact_method: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-hidden"
                  >
                    <option value="Phone">Phone</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Email">Email</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={formData.contact_phone}
                    onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                    placeholder="+91 94431 23456"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={formData.expiry_date}
                    onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Procurement Terms &amp; Settlement Notes
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="e.g. Immediate bank transfer on weighbridge receipt. Moisture deduction as per standard."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSubmitting}
                  className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold hover:bg-emerald-800 transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {modalSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{editingListing ? 'Update Demand' : 'Publish Demand Listing'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
