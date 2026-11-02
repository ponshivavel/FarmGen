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
  ShoppingBag,
  Truck,
  FileText,
  Calculator,
  Search,
  Filter,
  ExternalLink,
  Sprout,
  DollarSign,
  ChevronRight,
  Printer,
  Sparkles,
} from 'lucide-react';
import { FarmGenLogo } from '../common/FarmGenLogo';
import {
  fetchBuyerListings,
  createBuyerListing,
  updateBuyerListing,
  deleteBuyerListing,
  fetchBuyerProfile,
  fetchBuyerOrders,
  createBuyerOrder,
  updateBuyerOrderStatus,
  fetchProduceFeed,
  BuyerListing,
  BuyerProfile,
  BuyerOrder,
  ProduceFeedItem,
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
  // Navigation Tabs: Available Produce (Buy Now), Procurement Demands, Active Orders, Margin Calculator
  const [activeTab, setActiveTab] = useState<'PRODUCE_FEED' | 'DEMAND_LISTINGS' | 'ORDERS' | 'CALCULATOR'>(
    'PRODUCE_FEED'
  );

  const [profile, setProfile] = useState<BuyerProfile | null>(null);
  const [listings, setListings] = useState<BuyerListing[]>([]);
  const [orders, setOrders] = useState<BuyerOrder[]>([]);
  const [produceFeed, setProduceFeed] = useState<ProduceFeedItem[]>([]);
  const [referenceRates, setReferenceRates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters for Produce Feed
  const [cropFilter, setCropFilter] = useState<string>('All');
  const [districtFilter, setDistrictFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal State for New/Edit Demand Listing
  const [isListingModalOpen, setIsListingModalOpen] = useState<boolean>(false);
  const [editingListing, setEditingListing] = useState<BuyerListing | null>(null);
  const [listingSubmitting, setListingSubmitting] = useState<boolean>(false);
  const [listingModalError, setListingModalError] = useState<string | null>(null);

  // Form Fields for Demand Listing
  const [listingFormData, setListingFormData] = useState({
    crop: 'Tomato',
    variety: 'Standard FAQ',
    quantity: '50',
    quantity_unit: 'quintal',
    offered_price: '3400',
    price_unit: 'INR/quintal',
    quality_grade: 'Grade A',
    delivery_location: 'Karur Mandi Commercial Yard 4',
    district: 'Karur',
    contact_method: 'Phone',
    contact_phone: '+91 ',
    contact_email: '',
    expiry_date: '',
    notes: 'Prompt payment on weighbridge slip & quality inspection.',
  });

  // Modal State for Buying Produce (Procurement Order)
  const [isOrderModalOpen, setIsOrderModalOpen] = useState<boolean>(false);
  const [selectedProduce, setSelectedProduce] = useState<ProduceFeedItem | null>(null);
  const [orderSubmitting, setOrderSubmitting] = useState<boolean>(false);
  const [orderModalError, setOrderModalError] = useState<string | null>(null);
  const [orderFormData, setOrderFormData] = useState({
    quantity: '40',
    unit_price: '3400',
    delivery_location: 'Karur Mandi Commercial Yard 4',
    district: 'Karur',
    pickup_date: '',
    payment_terms: 'Direct RTGS upon weighbridge slip',
    quality_grade: 'Grade A',
    notes: 'Farmgate truck dispatched with weighbridge inspection team.',
  });

  // Digital Receipt Modal
  const [receiptModalOrder, setReceiptModalOrder] = useState<BuyerOrder | null>(null);

  // Arbitrage / Margin Calculator State
  const [calcCrop, setCalcCrop] = useState<string>('Tomato');
  const [calcQuantity, setCalcQuantity] = useState<number>(50);
  const [calcBuyPrice, setCalcBuyPrice] = useState<number>(3400);
  const [calcMandiPrice, setCalcMandiPrice] = useState<number>(3750);
  const [calcLogistics, setCalcLogistics] = useState<number>(80);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [profData, listingsData, ordersData, feedData, refData] = await Promise.all([
        fetchBuyerProfile().catch(() => null),
        fetchBuyerListings().catch(() => []),
        fetchBuyerOrders().catch(() => []),
        fetchProduceFeed().catch(() => []),
        fetchReferenceRates('Tomato', 'Karur').catch(() => []),
      ]);

      if (profData) {
        setProfile(profData);
        setListingFormData((prev) => ({
          ...prev,
          contact_phone: profData.phone || prev.contact_phone,
          contact_email: profData.email || prev.contact_email,
          district: profData.district || prev.district,
          delivery_location: profData.location || prev.delivery_location,
        }));
      }
      setListings(listingsData);
      setOrders(ordersData);
      setProduceFeed(feedData);
      setReferenceRates(refData);
    } catch (err: any) {
      setError(err?.message || 'Failed to load procurement marketplace data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Open New Demand Modal
  const openNewListingModal = () => {
    setEditingListing(null);
    setListingModalError(null);
    const thirtyDaysAhead = new Date();
    thirtyDaysAhead.setDate(thirtyDaysAhead.getDate() + 30);
    setListingFormData({
      crop: 'Tomato',
      variety: 'Standard FAQ',
      quantity: '50',
      quantity_unit: 'quintal',
      offered_price: '3400',
      price_unit: 'INR/quintal',
      quality_grade: 'Grade A',
      delivery_location: profile?.location || 'Karur Mandi Commercial Yard 4',
      district: profile?.district || 'Karur',
      contact_method: 'Phone',
      contact_phone: profile?.phone || '+91 98421 78901',
      contact_email: profile?.email || 'buyer@farmgen.com',
      expiry_date: thirtyDaysAhead.toISOString().split('T')[0],
      notes: 'Prompt RTGS payment on weighbridge receipt & physical inspection.',
    });
    setIsListingModalOpen(true);
  };

  // Open Edit Demand Modal
  const openEditListingModal = (item: BuyerListing) => {
    setEditingListing(item);
    setListingModalError(null);
    setListingFormData({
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
    setIsListingModalOpen(true);
  };

  // Submit Demand Listing
  const handleListingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setListingModalError(null);

    const qty = parseFloat(listingFormData.quantity);
    const price = parseFloat(listingFormData.offered_price);

    if (!listingFormData.crop.trim()) {
      setListingModalError('Please select a target commodity/crop.');
      return;
    }
    if (isNaN(qty) || qty <= 0) {
      setListingModalError('Quantity must be a positive number.');
      return;
    }
    if (isNaN(price) || price <= 0) {
      setListingModalError('Offered price must be a positive number.');
      return;
    }
    if (!listingFormData.delivery_location.trim()) {
      setListingModalError('Please specify delivery or pickup location.');
      return;
    }

    setListingSubmitting(true);
    try {
      if (editingListing) {
        const res = await updateBuyerListing(editingListing.listing_id, {
          crop: listingFormData.crop.trim(),
          variety: listingFormData.variety.trim(),
          quantity: qty,
          quantity_unit: listingFormData.quantity_unit,
          offered_price: price,
          price_unit: listingFormData.price_unit,
          quality_grade: listingFormData.quality_grade,
          delivery_location: listingFormData.delivery_location.trim(),
          district: listingFormData.district.trim(),
          contact_method: listingFormData.contact_method,
          contact_phone: listingFormData.contact_phone.trim(),
          contact_email: listingFormData.contact_email.trim(),
          expiry_date: listingFormData.expiry_date,
          notes: listingFormData.notes.trim(),
        });
        if (!res.success) throw new Error(res.error || 'Failed to update listing');
        setSuccessMessage('Procurement demand updated successfully.');
      } else {
        const res = await createBuyerListing({
          crop: listingFormData.crop.trim(),
          variety: listingFormData.variety.trim(),
          quantity: qty,
          quantity_unit: listingFormData.quantity_unit,
          offered_price: price,
          price_unit: listingFormData.price_unit,
          quality_grade: listingFormData.quality_grade,
          delivery_location: listingFormData.delivery_location.trim(),
          district: listingFormData.district.trim(),
          contact_method: listingFormData.contact_method,
          contact_phone: listingFormData.contact_phone.trim(),
          contact_email: listingFormData.contact_email.trim(),
          expiry_date: listingFormData.expiry_date,
          notes: listingFormData.notes.trim(),
          status: 'ACTIVE',
        });
        if (!res.success) throw new Error(res.error || 'Failed to create listing');
        setSuccessMessage('Procurement demand published. Farmers can now view this listing.');
      }
      setIsListingModalOpen(false);
      const updatedListings = await fetchBuyerListings();
      setListings(updatedListings);
    } catch (err: any) {
      setListingModalError(err?.message || 'Error saving listing');
    } finally {
      setListingSubmitting(false);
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

  // Open Direct Purchase / Order Modal from Produce Feed
  const openBuyProduceModal = (item: ProduceFeedItem) => {
    setSelectedProduce(item);
    setOrderModalError(null);
    const sevenDaysAhead = new Date();
    sevenDaysAhead.setDate(sevenDaysAhead.getDate() + 7);

    setOrderFormData({
      quantity: String(Math.min(item.available_quantity, 50)),
      unit_price: String(item.expected_price),
      delivery_location: profile?.location || 'Karur Mandi Commercial Yard 4',
      district: item.district || 'Karur',
      pickup_date: sevenDaysAhead.toISOString().split('T')[0],
      payment_terms: 'Direct RTGS upon weighbridge slip',
      quality_grade: item.quality_grade,
      notes: `Procurement order for ${item.crop} (${item.variety}) from ${item.farm_name}. Farmgate loading scheduled.`,
    });
    setIsOrderModalOpen(true);
  };

  // Submit Direct Purchase Order
  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduce) return;
    setOrderModalError(null);

    const qty = parseFloat(orderFormData.quantity);
    const price = parseFloat(orderFormData.unit_price);

    if (isNaN(qty) || qty <= 0) {
      setOrderModalError('Please specify a positive procurement quantity.');
      return;
    }
    if (qty > selectedProduce.available_quantity) {
      setOrderModalError(`Maximum available harvest quantity is ${selectedProduce.available_quantity} ${selectedProduce.quantity_unit}.`);
      return;
    }
    if (isNaN(price) || price <= 0) {
      setOrderModalError('Offered purchase price must be greater than zero.');
      return;
    }

    setOrderSubmitting(true);
    try {
      const res = await createBuyerOrder({
        farmer_id: selectedProduce.farmer_id,
        farmer_name: selectedProduce.farmer_name,
        farm_name: selectedProduce.farm_name,
        crop: selectedProduce.crop,
        variety: selectedProduce.variety,
        quantity: qty,
        quantity_unit: selectedProduce.quantity_unit,
        unit_price: price,
        total_price: qty * price,
        delivery_location: orderFormData.delivery_location.trim(),
        district: orderFormData.district.trim(),
        pickup_date: orderFormData.pickup_date,
        status: 'CONFIRMED',
        payment_terms: orderFormData.payment_terms,
        quality_grade: orderFormData.quality_grade,
        notes: orderFormData.notes.trim(),
      });

      if (!res.success) {
        throw new Error(res.error || 'Failed to place procurement order');
      }

      setIsOrderModalOpen(false);
      setSuccessMessage(`Order placed successfully for ${qty} ${selectedProduce.quantity_unit} of ${selectedProduce.crop} from ${selectedProduce.farm_name}!`);
      // Refresh orders
      const updatedOrders = await fetchBuyerOrders();
      setOrders(updatedOrders);
      // Switch to orders tab so the marketer sees the newly confirmed deal
      setActiveTab('ORDERS');
    } catch (err: any) {
      setOrderModalError(err?.message || 'Error placing procurement order');
    } finally {
      setOrderSubmitting(false);
    }
  };

  // Advance Order Status Workflow
  const handleAdvanceOrderStatus = async (order: BuyerOrder) => {
    const nextStatusMap: Record<string, string> = {
      OFFER_SENT: 'CONFIRMED',
      CONFIRMED: 'PICKUP_SCHEDULED',
      PICKUP_SCHEDULED: 'DELIVERED',
      DELIVERED: 'SETTLED',
    };
    const next = nextStatusMap[order.status];
    if (!next) return;

    try {
      const res = await updateBuyerOrderStatus(order.order_id, next, `Advanced to ${next} by buyer.`);
      if (res.success) {
        setOrders((prev) =>
          prev.map((o) => (o.order_id === order.order_id ? { ...o, status: next as any } : o))
        );
        setSuccessMessage(`Order ${order.order_id} advanced to ${next}.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to update order status');
    }
  };

  // Metrics Calculations
  const totalDemandVolume = listings
    .filter((l) => l.status === 'ACTIVE')
    .reduce((acc, l) => acc + (l.quantity || 0), 0);
  const activeListingsCount = listings.filter((l) => l.status === 'ACTIVE').length;
  const totalOrdersValue = orders.reduce((acc, o) => acc + (o.total_price || 0), 0);
  const totalOrdersVolume = orders.reduce((acc, o) => acc + (o.quantity || 0), 0);

  // Filtered Produce Feed
  const filteredProduceFeed = produceFeed.filter((item) => {
    const matchCrop = cropFilter === 'All' || item.crop.toLowerCase() === cropFilter.toLowerCase();
    const matchDistrict = districtFilter === 'All' || item.district.toLowerCase() === districtFilter.toLowerCase();
    const matchSearch =
      !searchQuery.trim() ||
      item.crop.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.farm_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.farmer_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.location.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCrop && matchDistrict && matchSearch;
  });

  // Unique crops and districts for filter pills
  const feedCrops = ['All', ...Array.from(new Set(produceFeed.map((p) => p.crop)))];
  const feedDistricts = ['All', ...Array.from(new Set(produceFeed.map((p) => p.district)))];

  // Margin Calculator Metrics
  const calcGrossRevenue = calcQuantity * calcMandiPrice;
  const calcProcureCost = calcQuantity * calcBuyPrice;
  const calcTotalLogistics = calcQuantity * calcLogistics;
  const calcNetProfit = calcGrossRevenue - (calcProcureCost + calcTotalLogistics);
  const calcMarginPercent = calcProcureCost > 0 ? (calcNetProfit / calcProcureCost) * 100 : 0;

  return (
    <div className="min-h-screen bg-[#F8FAF8] text-slate-800 p-4 sm:p-6 lg:p-8 font-sans">
      {/* Top Header */}
      <header className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <FarmGenLogo size={46} variant="icon-only" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Buyer Portal
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                Produce Buyer
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {profile?.company_name || buyerUser?.company_name || 'Kaveri Agro Commodities & Trading Co.'} • {profile?.buyer_name || buyerUser?.buyer_name || 'Anand Kumar'} ({profile?.district || 'Karur'})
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
            className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold hover:bg-indigo-800 transition flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Post Buying Request</span>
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
        {/* Notifications / Alerts */}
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

        {/* Commercial Marketer Overview Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Available Farmer Lots
            </span>
            <div className="text-2xl font-black text-slate-900 mt-2">
              {produceFeed.length} <span className="text-xs font-semibold text-slate-500">lots ready</span>
            </div>
            <p className="text-[11px] text-emerald-700 font-medium mt-1">
              Direct procurement access without middlemen
            </p>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Direct Orders Placed
            </span>
            <div className="text-2xl font-black text-indigo-700 mt-2">
              {orders.length} <span className="text-xs font-semibold text-slate-500">deals</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {totalOrdersVolume.toLocaleString('en-IN')} quintals contracted
            </p>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Contracted Procurement Value
            </span>
            <div className="text-2xl font-black text-slate-900 mt-2">
              ₹{totalOrdersValue.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Direct settlement value to local growers
            </p>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Active Buy Demands
            </span>
            <div className="text-2xl font-black text-emerald-800 mt-2">
              {activeListingsCount} <span className="text-xs font-semibold text-slate-500">open listings</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {totalDemandVolume.toLocaleString('en-IN')} quintals demanded
            </p>
          </div>
        </div>

        {/* Tab Navigation Menu */}
        <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('PRODUCE_FEED')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'PRODUCE_FEED'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>🌾 Available Crops to Buy ({produceFeed.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('ORDERS')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'ORDERS'
                ? 'bg-indigo-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>🚚 Direct Orders &amp; Contracts ({orders.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('DEMAND_LISTINGS')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'DEMAND_LISTINGS'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>📋 My Open Procurement Demands ({listings.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('CALCULATOR')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'CALCULATOR'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>📊 Mandi Arbitrage &amp; Margin Calculator</span>
          </button>
        </div>

        {/* TAB 1: AVAILABLE PRODUCE FEED ("CAN BUY IT") */}
        {activeTab === 'PRODUCE_FEED' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex flex-1 items-center gap-2 w-full md:w-auto">
                <div className="relative flex-1 max-w-sm">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search crop, farm name, or district..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              {/* Crop Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 uppercase mr-1">Crop:</span>
                {feedCrops.map((c) => (
                  <button
                    key={c}
                    onClick={() => setCropFilter(c)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                      cropFilter === c
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Produce Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProduceFeed.length === 0 ? (
                <div className="col-span-3 py-16 text-center bg-white rounded-3xl border border-slate-200 p-8">
                  <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-700">No matching farmer produce found</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Try adjusting the search filters or check back as local farmers register upcoming harvest dates.
                  </p>
                </div>
              ) : (
                filteredProduceFeed.map((produce) => (
                  <div
                    key={produce.produce_id}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs hover:shadow-md transition p-5 flex flex-col justify-between"
                  >
                    <div>
                      {/* Card Header: Crop & Stage */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-extrabold text-slate-900">
                              {produce.crop}
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {produce.variety}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
                            {produce.farm_name} • {produce.farmer_name}
                          </span>
                        </div>

                        <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                          {produce.quality_grade}
                        </span>
                      </div>

                      {/* Key Produce Details */}
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/60 space-y-2 mb-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 text-[11px]">Available Volume:</span>
                          <span className="font-extrabold text-slate-900 text-sm">
                            {produce.available_quantity} {produce.quantity_unit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 text-[11px]">Expected Farmgate Price:</span>
                          <span className="font-extrabold text-emerald-800 text-sm">
                            ₹{produce.expected_price.toLocaleString('en-IN')}{' '}
                            <span className="text-[10px] text-slate-500 font-normal">/ {produce.quantity_unit}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 text-[11px]">Location &amp; Hub:</span>
                          <span className="font-semibold text-slate-800 flex items-center gap-1 text-[11px]">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            <span>{produce.district}, TN</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 text-[11px]">Harvest Date:</span>
                          <span className="font-semibold text-slate-800 flex items-center gap-1 text-[11px]">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>{produce.harvest_date}</span>
                          </span>
                        </div>
                      </div>

                      {/* Agronomic / Quality Notes */}
                      <p className="text-[11px] text-slate-600 line-clamp-2 italic mb-4">
                        "{produce.farmer_notes}"
                      </p>
                    </div>

                    {/* Action: Buy / Send Procurement Offer */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <a
                        href={`tel:${produce.farmer_phone}`}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 text-slate-500" />
                        <span>Call Farmer</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => openBuyProduceModal(produce)}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Buy / Procure Now</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ACTIVE PROCUREMENT ORDERS & DIRECT DEALS */}
        {activeTab === 'ORDERS' && (
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Direct Procurement Deals &amp; Orders Tracker
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track contracted crop purchases, dispatch logistics, and payment settlements with farmers
                </p>
              </div>

              <button
                onClick={() => setActiveTab('PRODUCE_FEED')}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buy More Produce</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100">
                    <th className="py-3.5 px-4 sm:px-6">Order ID &amp; Crop</th>
                    <th className="py-3.5 px-4">Farmer &amp; Origin</th>
                    <th className="py-3.5 px-4">Quantity</th>
                    <th className="py-3.5 px-4">Agreed Value</th>
                    <th className="py-3.5 px-4">Delivery Yard</th>
                    <th className="py-3.5 px-4">Pickup Date</th>
                    <th className="py-3.5 px-4">Status Workflow</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="max-w-xs mx-auto space-y-2">
                          <Package className="w-8 h-8 mx-auto text-slate-300" />
                          <p className="text-xs text-slate-600 font-bold">No procurement deals placed yet.</p>
                          <p className="text-[11px] text-slate-400">
                            Switch to "Available Crops to Buy" to browse local farm yields and place your first procurement deal.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    orders.map((order) => {
                      const isSettled = order.status === 'SETTLED';
                      return (
                        <tr key={order.order_id} className="hover:bg-slate-50/60 transition">
                          <td className="py-3.5 px-4 sm:px-6">
                            <span className="font-mono text-[11px] text-indigo-700 font-bold block">{order.order_id}</span>
                            <span className="font-bold text-slate-900 text-xs">{order.crop} ({order.variety || 'FAQ'})</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-800 block">{order.farmer_name}</span>
                            <span className="text-[10px] text-slate-500">{order.farm_name} ({order.district || 'Karur'})</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-extrabold text-slate-900">
                              {order.quantity} {order.quantity_unit}
                            </span>
                            <span className="text-[10px] text-slate-400 block">{order.quality_grade}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-extrabold text-emerald-800 block">
                              ₹{order.total_price?.toLocaleString('en-IN')}
                            </span>
                            <span className="text-[10px] text-slate-400">@ ₹{order.unit_price}/qtl</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-slate-800 block truncate max-w-[140px]">{order.delivery_location}</span>
                            <span className="text-[10px] text-slate-500">{order.payment_terms}</span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            {order.pickup_date || 'Prompt'}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border inline-block ${
                                order.status === 'SETTLED'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : order.status === 'DELIVERED'
                                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                                  : order.status === 'PICKUP_SCHEDULED'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {order.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isSettled && (
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceOrderStatus(order)}
                                  className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold border border-indigo-200 transition cursor-pointer"
                                >
                                  Advance Status
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setReceiptModalOrder(order)}
                                title="View Weighbridge & Settlement Slip"
                                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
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
        )}

        {/* TAB 3: PROCUREMENT DEMAND LISTINGS */}
        {activeTab === 'DEMAND_LISTINGS' && (
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Your Open Procurement Demands (Broadcasted to Farmers)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Local farmers see these buying requirements when analyzing market opportunities for their crops
                </p>
              </div>

              <button
                onClick={openNewListingModal}
                className="px-3.5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold hover:bg-indigo-800 transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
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
                  {listings.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="max-w-xs mx-auto space-y-2">
                          <Package className="w-8 h-8 mx-auto text-slate-300" />
                          <p className="text-xs text-slate-600 font-bold">No procurement demands posted yet.</p>
                          <p className="text-[11px] text-slate-400">
                            Click "+ Add Demand Listing" to broadcast produce buying requirements to regional growers.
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
                            <span className="text-[11px] text-slate-400">
                              {item.variety || 'Standard FAQ'} • {item.quality_grade || 'FAQ'}
                            </span>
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
                            <span className="text-[10px] text-slate-400 block">
                              per {item.price_unit?.replace('INR/', '') || 'quintal'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-slate-800 block truncate max-w-[150px]">
                              {item.delivery_location}
                            </span>
                            <span className="text-[10px] text-slate-400">{item.district || 'Karur'}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-slate-700 block">{item.contact_method}</span>
                            <span className="text-[10px] text-slate-400 block">
                              {item.contact_phone || item.contact_email}
                            </span>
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
                          <td className="py-3.5 px-4 text-slate-500">{item.expiry_date || 'N/A'}</td>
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
        )}

        {/* TAB 4: MANDI ARBITRAGE & MARGIN CALCULATOR */}
        {activeTab === 'CALCULATOR' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Input Controls */}
            <div className="lg:col-span-1 bg-white p-6 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4 text-xs">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <Calculator className="w-4 h-4 text-amber-600" />
                <h3 className="font-bold text-slate-900 text-sm">Procurement Spread Parameters</h3>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Target Commodity / Crop
                </label>
                <select
                  value={calcCrop}
                  onChange={(e) => setCalcCrop(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                >
                  {COMMON_CROPS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Procurement Volume (Quintals)
                </label>
                <input
                  type="number"
                  min="1"
                  value={calcQuantity}
                  onChange={(e) => setCalcQuantity(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Farmgate Purchase Price (₹/Quintal)
                </label>
                <input
                  type="number"
                  min="1"
                  value={calcBuyPrice}
                  onChange={(e) => setCalcBuyPrice(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-emerald-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  APMC Mandi Wholesale Benchmark (₹/Quintal)
                </label>
                <input
                  type="number"
                  min="1"
                  value={calcMandiPrice}
                  onChange={(e) => setCalcMandiPrice(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-indigo-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Estimated Logistics &amp; Grading (₹/Quintal)
                </label>
                <input
                  type="number"
                  min="0"
                  value={calcLogistics}
                  onChange={(e) => setCalcLogistics(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                />
              </div>
            </div>

            {/* Results Display */}
            <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-4">
                  <TrendingUp className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-slate-900 text-sm">Trading Margin &amp; Return Analysis</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Total Purchase Cost
                    </span>
                    <span className="text-xl font-black text-slate-900 mt-1 block">
                      ₹{calcProcureCost.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Plus ₹{calcTotalLogistics.toLocaleString('en-IN')} logistics
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/70">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block">
                      Wholesale Market Realization
                    </span>
                    <span className="text-xl font-black text-indigo-900 mt-1 block">
                      ₹{calcGrossRevenue.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-indigo-600">
                      At ₹{calcMandiPrice}/qtl benchmark
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${calcNetProfit >= 0 ? 'bg-emerald-50/70 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
                    <span className={`text-[10px] font-bold uppercase tracking-wider block ${calcNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      Net Trading Margin
                    </span>
                    <span className={`text-xl font-black mt-1 block ${calcNetProfit >= 0 ? 'text-emerald-900' : 'text-rose-900'}`}>
                      {calcNetProfit >= 0 ? '+' : ''}₹{calcNetProfit.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] font-bold block mt-0.5">
                      ROI: {calcMarginPercent.toFixed(1)}% ({calcNetProfit >= 0 ? 'Profitable' : 'Deficit'})
                    </span>
                  </div>
                </div>

                {/* Per Quintal Breakdown */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2.5">
                  <span className="font-bold text-slate-700 block text-[11px]">Per-Quintal Economics Breakdown:</span>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Farmgate Purchase Offer to Grower:</span>
                    <span className="font-semibold text-slate-900">₹{calcBuyPrice}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Handling, Grading &amp; Farmgate Truck Dispatch:</span>
                    <span className="font-semibold text-slate-900">+₹{calcLogistics}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 border-t border-slate-200 pt-1">
                    <span>Total Landed Procurement Cost per Quintal:</span>
                    <span className="font-bold text-slate-900">₹{calcBuyPrice + calcLogistics}</span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-emerald-800 border-t border-slate-200 pt-1">
                    <span>Net Margin per Quintal:</span>
                    <span>+₹{calcMandiPrice - (calcBuyPrice + calcLogistics)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Ready to lock this price with local growers?
                </span>
                <button
                  onClick={openNewListingModal}
                  className="px-4 py-2 rounded-xl bg-indigo-700 text-white font-bold hover:bg-indigo-800 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Broadcast this Quote to Farmers</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Reference Benchmark Rates Section */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Official Reference Mandi Rates (APMC / TNAU Benchmark)
              </h3>
            </div>
            <span className="text-[10px] text-slate-400">Updated from Agmarknet &amp; Tamil Nadu APMC yards</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {referenceRates.length > 0 ? (
              referenceRates.slice(0, 8).map((rate, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900 block">{rate.crop}</span>
                    <span className="text-[10px] text-slate-500">{rate.market} • {rate.publication_date || 'Today'}</span>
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
              <div className="col-span-4 text-xs text-slate-400 py-3">
                Current reference benchmark rates will display here.
              </div>
            )}
          </div>
        </div>
      </main>

      {/* MODAL 1: BUY PRODUCE (DIRECT PROCUREMENT ORDER) */}
      {isOrderModalOpen && selectedProduce && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Buy Produce: {selectedProduce.crop}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    Direct Farm Purchase
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Buying directly from {selectedProduce.farmer_name} ({selectedProduce.farm_name}, {selectedProduce.district})
                </p>
              </div>
              <button
                onClick={() => setIsOrderModalOpen(false)}
                className="p-1 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleOrderSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
              {orderModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{orderModalError}</span>
                </div>
              )}

              {/* Crop & Origin Summary */}
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between">
                <div>
                  <span className="font-bold text-emerald-950 block text-xs">{selectedProduce.crop} - {selectedProduce.variety}</span>
                  <span className="text-[11px] text-emerald-800">{selectedProduce.quality_grade} • Harvest: {selectedProduce.harvest_date}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-emerald-700 uppercase font-bold block">Available Lot</span>
                  <span className="font-extrabold text-emerald-900 text-sm">
                    {selectedProduce.available_quantity} {selectedProduce.quantity_unit}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Procure Quantity ({selectedProduce.quantity_unit}) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    max={selectedProduce.available_quantity}
                    required
                    value={orderFormData.quantity}
                    onChange={(e) => setOrderFormData({ ...orderFormData, quantity: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Offered Purchase Price (₹/{selectedProduce.quantity_unit}) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={orderFormData.unit_price}
                    onChange={(e) => setOrderFormData({ ...orderFormData, unit_price: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-emerald-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Deal Value Calculation */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-600 font-medium">Total Deal Value:</span>
                <span className="font-extrabold text-slate-900 text-base">
                  ₹{(
                    (parseFloat(orderFormData.quantity) || 0) *
                    (parseFloat(orderFormData.unit_price) || 0)
                  ).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Delivery Yard or Farmgate Collection <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={orderFormData.delivery_location}
                  onChange={(e) => setOrderFormData({ ...orderFormData, delivery_location: e.target.value })}
                  placeholder="e.g. Karur Mandi Commercial Yard 4 or Farmgate Pickup"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Pickup / Dispatch Date
                  </label>
                  <input
                    type="date"
                    value={orderFormData.pickup_date}
                    onChange={(e) => setOrderFormData({ ...orderFormData, pickup_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Payment Terms
                  </label>
                  <select
                    value={orderFormData.payment_terms}
                    onChange={(e) => setOrderFormData({ ...orderFormData, payment_terms: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden"
                  >
                    <option value="Direct RTGS upon weighbridge slip">Direct RTGS upon weighbridge slip</option>
                    <option value="50% Advance + 50% on Delivery">50% Advance + 50% on Delivery</option>
                    <option value="Cash on Delivery">Cash on Delivery</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Special Procurement &amp; Handling Instructions
                </label>
                <textarea
                  rows={2}
                  value={orderFormData.notes}
                  onChange={(e) => setOrderFormData({ ...orderFormData, notes: e.target.value })}
                  placeholder="e.g. Moisture deduction as per standard; farmgate truck loading at 08:00 AM"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsOrderModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={orderSubmitting}
                  className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold hover:bg-emerald-800 transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {orderSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Confirming Purchase...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Confirm Direct Purchase</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: CREATE / EDIT DEMAND LISTING */}
      {isListingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingListing ? 'Edit Procurement Demand' : 'Post New Crop Procurement Demand'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Announce purchase volume, offered price, and delivery yard to local growers
                </p>
              </div>
              <button
                onClick={() => setIsListingModalOpen(false)}
                className="p-1 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleListingSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
              {listingModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{listingModalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Commodity / Crop <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={listingFormData.crop}
                    onChange={(e) => setListingFormData({ ...listingFormData, crop: e.target.value })}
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
                    value={listingFormData.variety}
                    onChange={(e) => setListingFormData({ ...listingFormData, variety: e.target.value })}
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
                      value={listingFormData.quantity}
                      onChange={(e) => setListingFormData({ ...listingFormData, quantity: e.target.value })}
                      placeholder="e.g. 50"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                    <select
                      value={listingFormData.quantity_unit}
                      onChange={(e) => setListingFormData({ ...listingFormData, quantity_unit: e.target.value })}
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
                      value={listingFormData.offered_price}
                      onChange={(e) => setListingFormData({ ...listingFormData, offered_price: e.target.value })}
                      placeholder="e.g. 3400"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                    <select
                      value={listingFormData.price_unit}
                      onChange={(e) => setListingFormData({ ...listingFormData, price_unit: e.target.value })}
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
                    value={listingFormData.quality_grade}
                    onChange={(e) => setListingFormData({ ...listingFormData, quality_grade: e.target.value })}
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
                    value={listingFormData.district}
                    onChange={(e) => setListingFormData({ ...listingFormData, district: e.target.value })}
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
                  value={listingFormData.delivery_location}
                  onChange={(e) => setListingFormData({ ...listingFormData, delivery_location: e.target.value })}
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
                    value={listingFormData.contact_method}
                    onChange={(e) => setListingFormData({ ...listingFormData, contact_method: e.target.value })}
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
                    value={listingFormData.contact_phone}
                    onChange={(e) => setListingFormData({ ...listingFormData, contact_phone: e.target.value })}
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
                    value={listingFormData.expiry_date}
                    onChange={(e) => setListingFormData({ ...listingFormData, expiry_date: e.target.value })}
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
                  value={listingFormData.notes}
                  onChange={(e) => setListingFormData({ ...listingFormData, notes: e.target.value })}
                  placeholder="e.g. Immediate bank transfer on weighbridge receipt. Moisture deduction as per standard."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsListingModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={listingSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-700 text-white font-bold hover:bg-indigo-800 transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {listingSubmitting ? (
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

      {/* MODAL 3: DIGITAL WEIGHBRIDGE & SETTLEMENT SLIP */}
      {receiptModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden p-6 text-xs space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="font-extrabold text-slate-900 text-sm block">FarmGen Procurement Deal Slip</span>
                <span className="font-mono text-[11px] text-slate-500">{receiptModalOrder.order_id}</span>
              </div>
              <button
                onClick={() => setReceiptModalOrder(null)}
                className="p-1 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 py-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Buyer Company:</span>
                <span className="font-bold text-slate-800">{receiptModalOrder.company_name || 'Agro Trading Co.'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Seller / Farmer:</span>
                <span className="font-bold text-slate-800">{receiptModalOrder.farmer_name} ({receiptModalOrder.farm_name})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Commodity &amp; Variety:</span>
                <span className="font-bold text-slate-800">{receiptModalOrder.crop} ({receiptModalOrder.variety || 'FAQ'})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Net Weighed Quantity:</span>
                <span className="font-bold text-slate-900">{receiptModalOrder.quantity} {receiptModalOrder.quantity_unit}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Contracted Rate:</span>
                <span className="font-bold text-slate-900">₹{receiptModalOrder.unit_price} / {receiptModalOrder.quantity_unit}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-emerald-800">
                <span>Total Settlement:</span>
                <span>₹{receiptModalOrder.total_price.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-500">Deal Status:</span>
                <span className="font-bold text-indigo-700">{receiptModalOrder.status}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-500">Payment Terms:</span>
                <span className="text-slate-700">{receiptModalOrder.payment_terms}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Slip</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptModalOrder(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
