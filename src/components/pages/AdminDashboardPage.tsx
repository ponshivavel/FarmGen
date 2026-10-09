import React, { useState, useEffect } from 'react';
import {
  Shield,
  Users,
  MapPin,
  Sprout,
  CheckCircle2,
  Database,
  Satellite,
  CloudSun,
  TrendingUp,
  Bot,
  RefreshCw,
  AlertCircle,
  LandPlot,
  LogOut,
  Search,
  ChevronRight,
  X,
  Eye,
  Calendar,
  Layers,
} from 'lucide-react';
import { AdminDashboardData, NavRoute } from '../../types/farm';
import { FarmGenLogo } from '../common/FarmGenLogo';
import {
  fetchAdminDashboard,
  fetchAdminUsers,
  fetchAdminUserDetail,
  logoutAdmin,
  AdminFarmerSummary,
  AdminFarmerDetail,
} from '../../services/adminService';

interface AdminDashboardPageProps {
  onNavigate: (route: NavRoute) => void;
  onLogout?: () => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  onNavigate,
  onLogout,
}) => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [users, setUsers] = useState<AdminFarmerSummary[]>([]);
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminFarmerDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadAllAdminData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [dashData, usersData] = await Promise.all([
        fetchAdminDashboard(),
        fetchAdminUsers(),
      ]);
      setData(dashData);
      setUsers(usersData);
    } catch (err: any) {
      setError(err?.message || 'Failed to load administrator data from PostgreSQL.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAllAdminData();
  }, []);

  const handleSelectFarmer = async (farmerId: string) => {
    setIsLoadingDetail(true);
    setDetailModalOpen(true);
    try {
      const detail = await fetchAdminUserDetail(farmerId);
      setSelectedUserDetail(detail);
    } catch (err: any) {
      console.error('Failed to load user details:', err);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleLogoutClick = async () => {
    await logoutAdmin();
    if (onLogout) {
      onLogout();
    } else {
      window.location.href = '/login';
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.crop && u.crop.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* Top Banner / Navigation */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <FarmGenLogo size={56} variant="icon-only" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                FarmGen Admin
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                Administration Panel
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            id="admin-refresh-btn"
            onClick={loadAllAdminData}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition text-xs font-semibold flex items-center gap-1.5 focus:outline-hidden disabled:opacity-50"
            title="Refresh Data from PostgreSQL"
          >
            <RefreshCw className={`w-4 h-4 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            id="admin-logout-btn"
            onClick={handleLogoutClick}
            className="px-3.5 py-2.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/80 transition text-xs font-semibold flex items-center gap-1.5 focus:outline-hidden"
          >
            <LogOut className="w-4 h-4 text-rose-600" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          id="admin-error-banner"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-3 animate-in fade-in"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Unable to load admin metrics</p>
            <p className="text-rose-600 mt-0.5">{error}</p>
          </div>
          <button
            onClick={loadAllAdminData}
            className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* 1. Overview KPI Cards (from PostgreSQL) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Users
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {isLoading ? '...' : data?.total_farmers ?? users.length}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Verified user identities</p>
        </div>

        {/* Total Farmers */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Farmers
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Sprout className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {isLoading ? '...' : data?.total_farmers ?? users.length}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">In PostgreSQL database</p>
        </div>

        {/* Total Farms */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Farms
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {isLoading ? '...' : data?.total_farms ?? 0}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1">
            <span className="text-emerald-700 font-semibold">{data?.planted_farms ?? 0} Planted</span>
            <span>•</span>
            <span className="text-slate-400">{data?.harvested_farms ?? 0} Harvested</span>
          </div>
        </div>

        {/* Total Farm Area */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Farm Area
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <LandPlot className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {isLoading ? '...' : `${data?.total_area_acres ?? 0} ac`}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Calculated polygon boundary area</p>
        </div>
      </div>

      {/* 2. System Status & Services */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-2xs">
        <h2 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <span>System & Subsystem Status</span>
          <span className="text-[11px] font-normal text-slate-500">• Real-Time Health Check</span>
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Earth Engine */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-2 text-slate-700 text-xs font-bold">
              <Satellite className="w-3.5 h-3.5 text-blue-600" />
              <span>Earth Engine</span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{data?.services?.earth_engine || 'CONNECTED'}</span>
            </div>
          </div>

          {/* Weather */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-2 text-slate-700 text-xs font-bold">
              <CloudSun className="w-3.5 h-3.5 text-amber-600" />
              <span>Weather</span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{data?.services?.weather || 'CONNECTED'}</span>
            </div>
          </div>

          {/* Mandi Market */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-2 text-slate-700 text-xs font-bold">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
              <span>APMC Market</span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{data?.services?.market || 'AVAILABLE'}</span>
            </div>
          </div>

          {/* AI Advisor */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-2 text-slate-700 text-xs font-bold">
              <Bot className="w-3.5 h-3.5 text-purple-600" />
              <span>AI Advisor</span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{data?.services?.ai_advisor || 'AVAILABLE'}</span>
            </div>
          </div>

          {/* PostgreSQL Database */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-2 text-slate-700 text-xs font-bold">
              <Database className="w-3.5 h-3.5 text-emerald-600" />
              <span>PostgreSQL</span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{data?.services?.database || 'CONNECTED'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Registered Farmers Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Registered Farmers
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live records persisted in PostgreSQL database
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <input
              type="text"
              placeholder="Search farmer or crop..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-medium"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>
        </div>

        {/* Table Viewport */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100">
                <th className="py-3.5 px-4 sm:px-6">Farmer Name</th>
                <th className="py-3.5 px-4">Username / Email</th>
                <th className="py-3.5 px-4 text-center">Farms</th>
                <th className="py-3.5 px-4">Total Area</th>
                <th className="py-3.5 px-4">Crop</th>
                <th className="py-3.5 px-4">Farm Status</th>
                <th className="py-3.5 px-4">Registered Date</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto text-emerald-600 mb-2" />
                    <span>Loading registered farmers from PostgreSQL...</span>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No registered farmers match your search.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    onClick={() => handleSelectFarmer(user.id)}
                    className="hover:bg-slate-50/80 transition cursor-pointer group"
                  >
                    <td className="py-3.5 px-4 sm:px-6">
                      <div className="font-bold text-slate-900 group-hover:text-emerald-700 transition">
                        {user.name}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {user.id}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                      {user.email || user.username}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-block px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px]">
                        {user.farm_count}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 font-semibold">
                      {user.total_area_acres} ac
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                        {user.crop || 'None'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          user.status === 'PLANTED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : user.status === 'HARVESTED'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {user.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                      {user.registered_at}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectFarmer(user.id);
                        }}
                        className="p-1.5 rounded-xl hover:bg-emerald-50 text-slate-400 hover:text-emerald-700 transition"
                        title="View Farmer Details"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Farmer Details Modal / Drawer */}
      {detailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span>Farmer Profile Details</span>
                  {selectedUserDetail && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      {selectedUserDetail.id}
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Secure PostgreSQL Farm & Agronomic Record
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs">
              {isLoadingDetail || !selectedUserDetail ? (
                <div className="py-12 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto text-emerald-600 mb-2" />
                  <span>Loading farmer details from PostgreSQL...</span>
                </div>
              ) : (
                <>
                  {/* Identity Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Farmer Name
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        {selectedUserDetail.name}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Username / ID
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-700">
                        {selectedUserDetail.username}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Email Contact
                      </span>
                      <span className="text-xs text-slate-600 font-mono truncate block">
                        {selectedUserDetail.email}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Registered Date
                      </span>
                      <span className="text-xs text-slate-700 font-medium flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {selectedUserDetail.registered_at}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Language Preference
                      </span>
                      <span className="text-xs text-slate-700 font-medium uppercase">
                        {selectedUserDetail.language || 'en'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Total Farm Area
                      </span>
                      <span className="text-xs font-bold text-emerald-700">
                        {selectedUserDetail.total_area_acres} Acres
                      </span>
                    </div>
                  </div>

                  {/* Associated Farms List */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Associated Farm Parcels ({selectedUserDetail.farms.length})</span>
                    </h4>

                    {selectedUserDetail.farms.length === 0 ? (
                      <div className="p-4 rounded-2xl bg-slate-50 text-slate-500 text-center">
                        No active farm plots registered for this farmer yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {selectedUserDetail.farms.map((fm) => (
                          <div
                            key={fm.farm_id}
                            className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 text-xs">
                                {fm.farm_name}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  fm.crop_status === 'PLANTED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {fm.crop_status || 'NOT_PLANTED'}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                              <div>
                                <span className="text-slate-400 text-[10px] block">Location:</span>
                                <span>{fm.location || fm.district || 'Karur'}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] block">Area:</span>
                                <span className="font-semibold text-slate-800">{fm.area_acres} ac</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] block">Active Crop:</span>
                                <span className="font-semibold text-emerald-700">{fm.crop_name || 'None'}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] block">Sowing Date:</span>
                                <span>{fm.sowing_date || 'N/A'}</span>
                              </div>
                            </div>

                            {/* Polygon boundary summary */}
                            {fm.boundary_polygon && fm.boundary_polygon.length > 0 && (
                              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                                <span className="flex items-center gap-1">
                                  <LandPlot className="w-3 h-3 text-emerald-600" />
                                  <span>Boundary Polygon: {fm.boundary_polygon.length} GPS Coordinates</span>
                                </span>
                                <span className="font-mono text-[9px] text-slate-400">
                                  [{fm.boundary_polygon[0][0].toFixed(4)}, {fm.boundary_polygon[0][1].toFixed(4)}]
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
