import React, { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Fuel,
  ImagePlus,
  Info,
  Radio,
  Trash2,
  Truck,
  CheckCircle2,
} from 'lucide-react';
import { z } from 'zod';
import { useFleet } from '../context/FleetContext';
import type { FuelType, VehicleType } from '../types/fleet';
import { cn, getFuelLiters, isValidIndianPlate } from '../lib/utils';
import { Button, Card, ConfirmModal, FuelProgressBar, StatusPill, VehicleTypeIcon } from '../components/ui/Primitives';

const vehicleSchema = z.object({
  vehicleNumber: z
    .string()
    .trim()
    .min(6, 'Enter a valid registration number (e.g. KA01AB1234)')
    .refine((val) => isValidIndianPlate(val), {
      message: 'Use standard RTO format like KA01AB1234',
    }),
  type: z.enum(['Truck', 'Van', 'Car', 'Bus']),
  fleet: z.string().trim().min(1, 'Select or enter a fleet group'),
  make: z.string().optional(),
  model: z.string().optional(),
  year: z.string().optional(),
  fuelType: z.enum(['Diesel', 'Petrol', 'CNG', 'EV']),
  fuelCapacityL: z.coerce
    .number({ invalid_type_error: 'Enter tank capacity in liters' })
    .min(10, 'Minimum tank capacity is 10 L')
    .max(1000, 'Maximum tank capacity is 1000 L'),
  currentFuelPct: z.coerce.number().min(0).max(100),
  targetMileageKmL: z.string().optional(),
  gpsDeviceId: z
    .string()
    .trim()
    .min(5, 'GPS Device ID must be at least 5 characters')
    .max(24, 'GPS Device ID too long'),
  location: z.string().optional(),
  odometerKm: z.coerce.number().min(0).optional(),
});

type FormState = {
  vehicleNumber: string;
  type: VehicleType;
  fleet: string;
  make: string;
  model: string;
  year: string;
  fuelType: FuelType;
  fuelCapacityL: string;
  currentFuelPct: string;
  targetMileageKmL: string;
  gpsDeviceId: string;
  location: string;
  odometerKm: string;
  imageUrl?: string;
};

export const AddEditVehiclePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { allVehicles, getVehicleById, addVehicle, updateVehicle, settings } = useFleet();
  const existing = id ? getVehicleById(id) : undefined;

  const initialForm: FormState = useMemo(() => {
    const fallbackParts = (existing?.makeModel ?? '').split(' ');
    const fallbackMake = existing?.make ?? (fallbackParts[0] || '');
    const fallbackModel = existing?.model ?? (fallbackParts.slice(1).join(' ') || '');
    return {
      vehicleNumber: existing?.vehicleNumber ?? '',
      type: existing?.type ?? 'Truck',
      fleet: existing?.fleet ?? 'Fleet A',
      make: fallbackMake,
      model: fallbackModel,
      year: existing?.year ? String(existing.year) : '2025',
      fuelType: existing?.fuelType ?? 'Diesel',
      fuelCapacityL: existing?.fuelCapacityL ? String(existing.fuelCapacityL) : '',
      currentFuelPct: existing ? String(existing.currentFuelPct) : '80',
      targetMileageKmL: existing?.targetMileageKmL ? String(existing.targetMileageKmL) : '',
      gpsDeviceId: existing?.gpsDeviceId ?? '',
      location: existing?.location ?? 'Bengaluru Depot, KA',
      odometerKm: existing ? String(existing.odometerKm) : '0',
      imageUrl: existing?.imageUrl,
    };
  }, [existing]);

  const [form, setForm] = useState<FormState>(initialForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  if (isEdit && !existing) {
    return (
      <Card className="p-10 text-center">
        <h2 className="text-lg font-semibold text-[#0F172A]">Vehicle not found</h2>
        <p className="text-sm text-[#64748B] mt-1">
          The requested vehicle record could not be located.
        </p>
        <Button className="mt-4" onClick={() => navigate('/vehicles')}>
          Back to Vehicle Management
        </Button>
      </Card>
    );
  }

  const updateField = <K extends keyof FormState>(key: K, val: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setDirty(true);
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleImageFile = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrors((prev) => ({ ...prev, imageUrl: 'Upload a JPG, PNG, or WEBP image.' }));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, imageUrl: 'Image must be 2 MB or smaller.' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => updateField('imageUrl', reader.result as string);
    reader.readAsDataURL(file);
  };

  const validateAndSubmit = (addAnother = false) => {
    const parsed = vehicleSchema.safeParse(form);
    const nextErrors: Record<string, string> = {};

    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        const key = String(issue.path[0]);
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      });
    }

    const normalizedPlate = form.vehicleNumber.toUpperCase().replace(/\s+/g, '');
    const normalizedGps = form.gpsDeviceId.toUpperCase().trim();

    if (
      allVehicles.some(
        (v) => v.vehicleNumber === normalizedPlate && v.id !== existing?.id
      )
    ) {
      nextErrors.vehicleNumber = 'A vehicle with this registration number already exists.';
    }

    if (
      normalizedGps &&
      allVehicles.some((v) => v.gpsDeviceId === normalizedGps && v.id !== existing?.id)
    ) {
      nextErrors.gpsDeviceId = 'This GPS Device ID is already assigned to another vehicle.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const payload = {
      vehicleNumber: normalizedPlate,
      type: form.type,
      fleet: form.fleet,
      make: form.make || undefined,
      model: form.model || undefined,
      makeModel: [form.make, form.model].filter(Boolean).join(' ').trim() || undefined,
      year: form.year ? Number(form.year) : undefined,
      fuelType: form.fuelType,
      fuelCapacityL: Number(form.fuelCapacityL),
      currentFuelPct: Number(form.currentFuelPct),
      targetMileageKmL: form.targetMileageKmL ? Number(form.targetMileageKmL) : undefined,
      gpsDeviceId: normalizedGps,
      location: form.location || undefined,
      odometerKm: form.odometerKm ? Number(form.odometerKm) : 0,
      imageUrl: form.imageUrl,
    };

    if (isEdit && existing) {
      updateVehicle(existing.id, payload);
      setDirty(false);
      navigate(`/vehicles/${existing.id}`);
    } else {
      const created = addVehicle(payload);
      setDirty(false);
      if (addAnother) {
        setForm({ ...initialForm, fleet: form.fleet, type: form.type });
        setErrors({});
      } else {
        navigate(`/vehicles/${created.id}`);
      }
    }
  };

  const handleCancel = () => {
    if (dirty) setShowCancelConfirm(true);
    else navigate(isEdit && existing ? `/vehicles/${existing.id}` : '/vehicles');
  };

  const capacityNum = Number(form.fuelCapacityL) || 0;
  const fuelPctNum = Number(form.currentFuelPct) || 0;
  const previewLiters = capacityNum > 0 ? getFuelLiters(fuelPctNum, capacityNum) : 0;

  return (
    <div className="space-y-5">
      {/* Header with Back Arrow (fixes PDF Page 8 dead-end nav) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Button
            variant="secondary"
            size="icon"
            onClick={handleCancel}
            aria-label="Go back"
            className="mt-0.5"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              {isEdit ? `Edit Vehicle — ${existing?.vehicleNumber}` : 'Add Vehicle'}
            </h1>
            <p className="text-sm text-[#475569] mt-0.5">
              {isEdit
                ? 'Update registration, tank capacity, fleet group, or GPS assignment.'
                : 'Register a new vehicle and link its tank capacity and GPS device across all FleetTrack modules.'}
            </p>
          </div>
        </div>
        <Link
          to={isEdit && existing ? `/vehicles/${existing.id}` : '/vehicles'}
          className="text-xs font-medium text-[#2563EB] hover:underline self-start sm:self-center"
        >
          Back to {isEdit ? 'Vehicle Details' : 'Vehicle List'}
        </Link>
      </div>

      {/* Main Responsive 8/4 Form Layout */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          validateAndSubmit(false);
        }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        {/* Left 8 Cols: Grouped Form Sections */}
        <div className="lg:col-span-8 space-y-5">
          {/* Section 1: Basic Info */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#F1F5F9]">
              <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">1. Basic Vehicle Information</h2>
                <p className="text-xs text-[#64748B]">Registration identifier, category, and fleet group</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Vehicle Number <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="text"
                  value={form.vehicleNumber}
                  onChange={(e) => updateField('vehicleNumber', e.target.value.toUpperCase())}
                  placeholder="e.g. KA01AB1234"
                  className={cn(
                    'w-full h-10 px-3 rounded-lg border text-sm font-mono uppercase focus:outline-none focus:ring-2',
                    errors.vehicleNumber
                      ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                      : 'border-[#CBD5E1] focus:border-[#2563EB] focus:ring-[#DBEAFE]'
                  )}
                />
                {errors.vehicleNumber ? (
                  <p className="text-xs text-[#DC2626] mt-1">{errors.vehicleNumber}</p>
                ) : (
                  <p className="text-[11px] text-[#64748B] mt-1">Standard RTO format without spaces</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Vehicle Type <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  value={form.type}
                  onChange={(e) => updateField('type', e.target.value as VehicleType)}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                >
                  <option value="Truck">Truck</option>
                  <option value="Van">Van</option>
                  <option value="Car">Car</option>
                  <option value="Bus">Bus</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Fleet / Group <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  value={form.fleet}
                  onChange={(e) => updateField('fleet', e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                >
                  <option value="Fleet A">Fleet A — Heavy Logistics</option>
                  <option value="Fleet B">Fleet B — Regional Delivery</option>
                  <option value="Fleet C">Fleet C — City Mobility</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Manufacturing Year
                </label>
                <input
                  type="number"
                  min={2010}
                  max={2027}
                  value={form.year}
                  onChange={(e) => updateField('year', e.target.value)}
                  placeholder="e.g. 2025"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Make</label>
                <input
                  type="text"
                  value={form.make}
                  onChange={(e) => updateField('make', e.target.value)}
                  placeholder="e.g. Tata"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Model</label>
                <input
                  type="text"
                  value={form.model}
                  onChange={(e) => updateField('model', e.target.value)}
                  placeholder="e.g. Prima 5530.S"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                />
              </div>
            </div>
          </Card>

          {/* Section 2: Fuel & Tank Specifications (Required capacity fixes workflow blocker) */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#F1F5F9]">
              <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <Fuel className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">2. Fuel &amp; Tank Specifications</h2>
                <p className="text-xs text-[#64748B]">
                  Required to convert live sensor % into liters and calculate mileage in Fuel Monitoring
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Fuel Type <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  value={form.fuelType}
                  onChange={(e) => updateField('fuelType', e.target.value as FuelType)}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                >
                  <option value="Diesel">Diesel</option>
                  <option value="Petrol">Petrol</option>
                  <option value="CNG">CNG</option>
                  <option value="EV">EV</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Fuel Tank Capacity <span className="text-[#DC2626]">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={form.fuelCapacityL}
                    onChange={(e) => updateField('fuelCapacityL', e.target.value)}
                    placeholder="e.g. 200"
                    className={cn(
                      'w-full h-10 pl-3 pr-10 rounded-lg border text-sm tabular-nums focus:outline-none focus:ring-2',
                      errors.fuelCapacityL
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#CBD5E1] focus:border-[#2563EB] focus:ring-[#DBEAFE]'
                    )}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#64748B]">
                    L
                  </span>
                </div>
                {errors.fuelCapacityL && (
                  <p className="text-xs text-[#DC2626] mt-1">{errors.fuelCapacityL}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Current Fuel Level (%)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={form.currentFuelPct}
                    onChange={(e) => updateField('currentFuelPct', e.target.value)}
                    className="flex-1 accent-[#2563EB]"
                  />
                  <span className="w-16 text-right text-sm font-semibold tabular-nums text-[#0F172A]">
                    {form.currentFuelPct}%
                  </span>
                </div>
                {capacityNum > 0 && (
                  <p className="text-[11px] text-[#64748B] mt-1 tabular-nums">
                    Equivalent to ~{previewLiters} L of {capacityNum} L tank
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Target Mileage (optional)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    value={form.targetMileageKmL}
                    onChange={(e) => updateField('targetMileageKmL', e.target.value)}
                    placeholder="e.g. 5.5"
                    className="w-full h-10 pl-3 pr-14 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#64748B]">
                    km/L
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* Section 3: GPS Device & Assignment */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#F1F5F9]">
              <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">3. GPS Device &amp; Initial Status</h2>
                <p className="text-xs text-[#64748B]">Link hardware tracker for live map location and alerts</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  GPS Device ID <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="text"
                  value={form.gpsDeviceId}
                  onChange={(e) => updateField('gpsDeviceId', e.target.value.toUpperCase())}
                  placeholder="e.g. GT123499"
                  className={cn(
                    'w-full h-10 px-3 rounded-lg border text-sm font-mono uppercase focus:outline-none focus:ring-2',
                    errors.gpsDeviceId
                      ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                      : 'border-[#CBD5E1] focus:border-[#2563EB] focus:ring-[#DBEAFE]'
                  )}
                />
                {errors.gpsDeviceId && (
                  <p className="text-xs text-[#DC2626] mt-1">{errors.gpsDeviceId}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Odometer Reading (km)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.odometerKm}
                  onChange={(e) => updateField('odometerKm', e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Base / Depot Location
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => updateField('location', e.target.value)}
                  placeholder="e.g. Peenya Depot, Bengaluru, KA"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#DBEAFE] focus:outline-none"
                />
                <p className="text-[11px] text-[#64748B] mt-1.5 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  Coordinates, speed, and moving status will auto-sync once connected to a live GPS API. Currently uses sample data.
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Right 4 Cols: Compact Photo Uploader + Live Preview Card */}
        <div className="lg:col-span-4 space-y-5">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Vehicle Photo (Optional)</h2>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleImageFile(e.target.files?.[0])}
              className="hidden"
            />

            {form.imageUrl ? (
              <div className="space-y-2.5">
                <div className="aspect-video w-full rounded-lg overflow-hidden border border-[#E2E8F0] bg-[#F8FAFC]">
                  <img
                    src={form.imageUrl}
                    alt="Vehicle preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Replace Photo
                  </Button>
                  <Button
                    variant="outline-danger"
                    size="sm"
                    onClick={() => updateField('imageUrl', undefined)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleImageFile(e.dataTransfer.files?.[0]);
                }}
                className={cn(
                  'aspect-video w-full rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center p-4 cursor-pointer transition-colors',
                  dragOver
                    ? 'border-[#2563EB] bg-[#EFF6FF]'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#93C5FD] hover:bg-[#EFF6FF]/40'
                )}
              >
                <div className="w-10 h-10 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#2563EB] mb-2 shadow-sm">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[#0F172A]">
                  Click to upload or drag &amp; drop
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">JPG, PNG, WEBP · Max 2 MB · 16:9</p>
              </div>
            )}
            {errors.imageUrl && <p className="text-xs text-[#DC2626]">{errors.imageUrl}</p>}
          </Card>

          {/* Live Listing Preview Card */}
          <Card className="p-5 space-y-3 bg-[#F8FAFC]/70">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                Live Listing Preview
              </h2>
              <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
            </div>

            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-sm font-bold text-[#0F172A]">
                    {form.vehicleNumber || 'KA00XX0000'}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[#64748B] mt-0.5">
                    <VehicleTypeIcon type={form.type} className="w-3.5 h-3.5" />
                    {form.type} · {form.fleet} · {form.fuelType}
                  </div>
                </div>
                <StatusPill status={existing?.status ?? 'Idle'} />
              </div>

              <FuelProgressBar
                pct={fuelPctNum}
                capacityL={capacityNum || undefined}
                lowThreshold={settings.lowFuelThresholdPct}
                moderateThreshold={settings.moderateFuelThresholdPct}
                showLiters={capacityNum > 0}
              />

              <div className="text-[11px] text-[#64748B] flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                <span className="truncate">{form.location || 'Depot not set'}</span>
                <span className="font-mono shrink-0 ml-2">{form.gpsDeviceId || 'GPS ID'}</span>
              </div>
            </div>
          </Card>
        </div>

        {/* Sticky Form Action Footer */}
        <div className="lg:col-span-12 sticky bottom-0 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3.5 bg-white/95 backdrop-blur border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 z-20">
          <span className="text-xs text-[#64748B]">
            {dirty ? 'You have unsaved changes' : 'Fields marked * are required'}
          </span>
          <div className="flex items-center gap-2.5">
            <Button variant="secondary" onClick={handleCancel}>
              Cancel
            </Button>
            {!isEdit && (
              <Button variant="secondary" onClick={() => validateAndSubmit(true)}>
                Save &amp; Add Another
              </Button>
            )}
            <Button type="submit">{isEdit ? 'Save Changes' : 'Add Vehicle'}</Button>
          </div>
        </div>
      </form>

      <ConfirmModal
        open={showCancelConfirm}
        title="Discard unsaved changes?"
        description="Your edits to this vehicle form have not been saved yet. Leaving now will discard them."
        confirmLabel="Discard Changes"
        variant="danger"
        onConfirm={() => navigate(isEdit && existing ? `/vehicles/${existing.id}` : '/vehicles')}
        onClose={() => setShowCancelConfirm(false)}
      />
    </div>
  );
};
