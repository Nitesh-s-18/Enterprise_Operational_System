import { useEffect, useState } from 'react';
import { Truck, Calculator } from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function TransportPage() {
  const { user } = useAuth();
  const canEdit = ['ADMIN', 'MANAGER'].includes(user?.role);

  const [data, setData] = useState({ vehicles: [], shipments: [] });
  const [simWeight, setSimWeight] = useState(850);
  const [simDistance, setSimDistance] = useState(350);
  const [simResult, setSimResult] = useState(null);
  const [error, setError] = useState('');

  const loadTransport = async () => {
    try {
      const res = await api.get('/transport');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load transport data');
    }
  };

  useEffect(() => {
    loadTransport();
  }, []);

  useSyncRefresh(['shipment:updated', 'approval:approved', 'approval:rejected', 'order:created'], loadTransport);

  const runSimulation = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/transport/simulate', {
        totalWeightKg: Number(simWeight),
        distanceKm: Number(simDistance),
      });
      setSimResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Simulation failed');
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await api.patch(`/transport/shipments/${id}/status`, { status });
      await loadTransport();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update shipment');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Transportation & Fleet Allocation</h1>
        <p className="text-sm text-slate-500">Cheapest suitable vehicle allocation, trip calculation, capacity utilization, and route planning</p>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}

      {/* Freight & Vehicle Allocation Simulator */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Calculator className="w-4 h-4 text-indigo-600" />
          <span>Freight & Optimal Vehicle Calculator</span>
        </div>
        <form onSubmit={runSimulation} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-slate-600 mb-1">Load Weight (kg)</label>
            <input type="number" min={1} value={simWeight} onChange={(e) => setSimWeight(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg w-36" />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Distance (km)</label>
            <input type="number" min={1} value={simDistance} onChange={(e) => setSimDistance(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg w-36" />
          </div>
          <button type="submit" className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">
            Calculate Optimal Fleet
          </button>
        </form>

        {simResult?.recommendation && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500">Recommended Vehicle</span>
              <div className="font-semibold text-slate-900 mt-0.5">{simResult.recommendation.vehicle.name}</div>
            </div>
            <div>
              <span className="text-slate-500">Trips Required</span>
              <div className="font-semibold text-slate-900 mt-0.5">{simResult.recommendation.trips} trip(s)</div>
            </div>
            <div>
              <span className="text-slate-500">Freight Cost</span>
              <div className="font-bold text-indigo-700 mt-0.5">₹{simResult.recommendation.freightCost.toLocaleString('en-IN')}</div>
            </div>
            <div>
              <span className="text-slate-500">Capacity Utilisation</span>
              <div className="font-semibold text-slate-900 mt-0.5">{simResult.recommendation.capacityUtilisationPct}%</div>
            </div>
          </div>
        )}
      </div>

      {/* Fleet Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {data.vehicles.map((v) => (
          <div key={v._id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-indigo-700">{v.vehicleId}</span>
              <StatusBadge value={v.availabilityStatus} />
            </div>
            <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-slate-400" />
              {v.name}
            </div>
            <div className="text-xs text-slate-600 flex justify-between">
              <span>Capacity: {v.capacityKg} kg</span>
              <span>₹{v.costPerKm}/km</span>
            </div>
            <div className="text-xs text-slate-500">Driver: {v.driverName}</div>
          </div>
        ))}
      </div>

      {/* Shipments Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Planned & Active Shipments</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Shipment</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Route</th>
                <th className="px-4 py-3 text-right">Weight</th>
                <th className="px-4 py-3 text-right">Trips</th>
                <th className="px-4 py-3 text-right">Freight (₹)</th>
                <th className="px-4 py-3">ETA</th>
                <th className="px-4 py-3">Status</th>
                {canEdit && <th className="px-4 py-3 text-right">Update</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.shipments.map((s) => (
                <tr key={s._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{s.shipmentId}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.order?.orderId || '-'}</td>
                  <td className="px-4 py-3 text-xs">{s.vehicle?.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{s.routeStops?.join(' → ') || `${s.originCity} → ${s.destinationCity}`}</td>
                  <td className="px-4 py-3 text-right text-xs">{s.totalWeightKg} kg</td>
                  <td className="px-4 py-3 text-right text-xs">{s.trips}</td>
                  <td className="px-4 py-3 text-right font-semibold">₹{Number(s.freightCost).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-xs">{new Date(s.estimatedArrivalDate).toLocaleDateString()}</td>
                  <td className="px-4 py-3 space-y-1">
                    <StatusBadge value={s.status} />
                    {s.purchaseOrder && !s.authorized && !['ORDERED', 'IN_TRANSIT', 'RECEIVED', 'APPROVED'].includes(s.purchaseOrder.status) && (
                      <div className="text-[10px] text-amber-500 font-medium">Awaiting PO Approval</div>
                    )}
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <select
                        value={s.status}
                        onChange={(e) => {
                          setError('');
                          updateStatus(s._id, e.target.value);
                        }}
                        className="text-xs border border-slate-300 rounded px-2 py-1 bg-white"
                      >
                        <option value="PLANNED">PLANNED</option>
                        <option value="DISPATCHED">DISPATCHED</option>
                        <option value="IN_TRANSIT">IN_TRANSIT</option>
                        <option value="DELIVERED">DELIVERED</option>
                        <option value="DELAYED">DELAYED</option>
                      </select>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
