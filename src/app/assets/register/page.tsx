
"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  PackagePlus,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Hash,
  FileSpreadsheet,
} from "lucide-react";

type Category = {
  id: string;
  name: string;
  code: string;
};

type Sublocation = {
  id: string;
  name: string;
  code: string;
};

type Location = {
  id: string;
  name: string;
  code: string;
  children: Sublocation[];
};

type Department = {
  id: string;
  name: string;
};

type CreatedRequest = {
  id: string;
  proposedAssetCode: string;
  name: string;
};

export default function AssetRegistrationPage() {
  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categoryMessage, setCategoryMessage] = useState("");

  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createdRequests, setCreatedRequests] = useState<CreatedRequest[]>([]);

  const [mainLocationId, setMainLocationId] = useState("");

  const initialForm = {
    name: "",
    description: "",
    manufacturer: "",
    model: "",
    serialNumber: "",
    categoryId: "",
    departmentId: "",
    locationId: "",
    purchaseDate: "",
    purchasePrice: "",
    currency: "TZS",
    warrantyUntil: "",
    trackingMethod: "INDIVIDUAL",
    quantity: "1",
    assignedToName: "",
    assignedToEmployeeNo: "",
    condition: "GOOD",
  };

  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    async function loadFormData() {
      try {
        const response = await fetch("/api/asset-registration", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Failed to load form data.");
        }

        setCategories(data.categories || []);
        setLocations(data.locations || []);
        setDepartments(data.departments || []);
        setCategoryMessage(data.categoryMessage || "");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load registration data."
        );
      } finally {
        setLoadingData(false);
      }
    }

    loadFormData();
  }, []);

  function updateField(
    event: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleMainLocationChange(
    event: React.ChangeEvent<HTMLSelectElement>
  ) {
    setMainLocationId(event.target.value);

    setForm((previous) => ({
      ...previous,
      locationId: "",
    }));
  }

  const selectedMainLocation = locations.find(
    (location) => location.id === mainLocationId
  );

  const availableSublocations = selectedMainLocation?.children || [];

  const selectedCategory = categories.find(
    (category) => category.id === form.categoryId
  );

  const selectedSublocation = availableSublocations.find(
    (location) => location.id === form.locationId
  );

  function makePreviewSubCode(name: string): string {
    const normalized = name.trim().toUpperCase();

    const aliases: Record<string, string> = {
      "MD'S OFFICE": "mdo",
      "PS OFFICE": "pso",
      "ICT OFFICE": "ict",
      "FINANCE OFFICE": "fin",
      "FINANCE MANAGER OFFICE": "fmo",
      "HUMAN RESOURCE OFFICE": "hro",
      "ENGINEERING OFFICE": "eng",
      "LEGAL OFFICE": "leg",
      "BOARD ROOM": "br",
      "SERVER ROOM": "srv",
    };

    if (aliases[normalized]) {
      return aliases[normalized];
    }

    return normalized
      .replace(/[^A-Z0-9 ]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => word[0])
      .join("")
      .toLowerCase();
  }

  function makePreviewMainCode(location: Location): string {
    if (location.name.trim().toUpperCase() === "ADMINISTRATION BLOCK") {
      return "adm";
    }

    return location.code
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  const assetCodePreview =
    selectedCategory && selectedMainLocation && selectedSublocation
      ? `klicl/${selectedCategory.code.toLowerCase()}/${makePreviewMainCode(
          selectedMainLocation
        )}/${makePreviewSubCode(selectedSublocation.name)}-####`
      : "";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");
    setCreatedRequests([]);

    if (!form.name.trim() || !form.categoryId) {
      setError("Asset name and category are required.");
      return;
    }

    if (!mainLocationId || !form.locationId) {
      setError("Please select both Main Location and Sublocation.");
      return;
    }

    if (categories.length === 0) {
      setError(
        "You cannot submit an asset registration because no category is assigned to your Head Custodian."
      );
      return;
    }

    const quantity = Number(form.quantity);

    if (
      form.trackingMethod === "QUANTITY" &&
      (!Number.isSafeInteger(quantity) || quantity < 1)
    ) {
      setError("Quantity must be a whole number greater than zero.");
      return;
    }

    if (
      form.trackingMethod === "QUANTITY" &&
      form.serialNumber.trim()
    ) {
      setError(
        "A quantity-tracked asset cannot have one serial number representing the entire group."
      );
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        purchasePrice: form.purchasePrice
          ? Number(form.purchasePrice)
          : null,
        trackingMethod: form.trackingMethod,
        quantity:
          form.trackingMethod === "QUANTITY" ? quantity : 1,

        // Manual employee assignment fields.
        assignedToName: form.assignedToName.trim() || null,
        assignedToEmployeeNo: form.assignedToEmployeeNo.trim() || null,

        // Do not use the old Employee database dropdown.
        assignedToEmployeeId: null,

        departmentId: form.departmentId || null,
        locationId: form.locationId,
        purchaseDate: form.purchaseDate || null,
        warrantyUntil: form.warrantyUntil || null,
        serialNumber: form.serialNumber.trim() || null,
      };

      const response = await fetch("/api/asset-registration", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to submit registration.");
      }

      const requests: CreatedRequest[] = data.requests || [];

      setCreatedRequests(requests);

      setMessage(
        `${requests.length} asset registration request(s) submitted successfully.`
      );

      setForm(initialForm);
      setMainLocationId("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-800 outline-none transition focus:border-amber-700 focus:ring-2 focus:ring-amber-100";

  const labelClass =
    "mb-2 block text-sm font-semibold text-gray-700";

  return (
    <div className="min-h-screen bg-[#f5f1eb] p-4 md:p-8">
      <div className="mx-auto max-w-5xl">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mb-6 flex items-center gap-2 text-sm font-semibold text-[#6b4a32] hover:text-[#241812]"
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[#8a5a35]">
              <ClipboardList size={17} />
              Asset Management
            </div>

            <h1 className="text-3xl font-bold text-[#241812]">
              Register New Asset
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Enter asset information and submit it for Head Custodian approval.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/assets/register/import")}
              className="flex items-center gap-2 border border-[#8a5a35] bg-white px-4 py-3 text-sm font-semibold text-[#6b4a32] transition hover:bg-[#f5f1eb]"
            >
              <FileSpreadsheet size={20} />
              Excel Import
            </button>

            <div className="flex items-center gap-2 border border-[#d8c8b7] bg-white px-4 py-3">
              <PackagePlus className="text-[#8a5a35]" size={22} />
              <span className="text-sm font-semibold text-[#241812]">
                New Registration
              </span>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {message && (
          <div className="mb-5 border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Submission successful</p>
                <p className="mt-1">{message}</p>
              </div>
            </div>

            {createdRequests.length > 0 && (
              <div className="mt-4 border-t border-green-200 pt-3">
                <p className="mb-2 font-semibold">
                  Generated Asset Code(s)
                </p>

                <div className="space-y-2">
                  {createdRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center"
                    >
                      <span>{request.name}</span>
                      <code className="font-semibold">
                        {request.proposedAssetCode}
                      </code>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {loadingData ? (
          <div className="flex min-h-64 items-center justify-center gap-3 bg-white text-gray-600">
            <Loader2 className="animate-spin" />
            Loading registration data...
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="border border-[#e5dcd2] bg-white shadow-sm"
          >
            <div className="border-b border-gray-200 px-6 py-5 md:px-8">
              <h2 className="font-bold text-[#241812]">
                01. Basic Asset Information
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Enter the main identification details of the asset.
              </p>
            </div>

            <div className="grid gap-5 p-6 md:grid-cols-2 md:p-8">
              <div className="md:col-span-2">
                <label className={labelClass}>Asset Name *</label>
                <input
                  name="name"
                  value={form.name}
                  onChange={updateField}
                  placeholder="e.g. HP ProBook Laptop"
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label className={labelClass}>Category *</label>
                <select
                  name="categoryId"
                  value={form.categoryId}
                  onChange={updateField}
                  className={inputClass}
                  required
                  disabled={categories.length === 0}
                >
                  <option value="">
                    {categories.length > 0
                      ? "Select asset category"
                      : "No categories assigned"}
                  </option>

                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name} ({category.code})
                    </option>
                  ))}
                </select>

                {categoryMessage && (
                  <p className="mt-2 text-sm text-amber-700">
                    {categoryMessage}
                  </p>
                )}

                {categories.length > 0 && (
                  <p className="mt-2 text-xs text-gray-500">
                    Only categories assigned to your Head Custodian are shown.
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass}>Condition *</label>
                <select
                  name="condition"
                  value={form.condition}
                  onChange={updateField}
                  className={inputClass}
                >
                  <option value="NEW">New</option>
                  <option value="GOOD">Good</option>
                  <option value="FAIR">Fair</option>
                  <option value="POOR">Poor</option>
                  <option value="DAMAGED">Damaged</option>
                </select>
              </div>

              <div>
                <label className={labelClass}>Manufacturer</label>
                <input
                  name="manufacturer"
                  value={form.manufacturer}
                  onChange={updateField}
                  placeholder="e.g. HP, Dell, Canon"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Model</label>
                <input
                  name="model"
                  value={form.model}
                  onChange={updateField}
                  placeholder="Enter model number"
                  className={inputClass}
                />
              </div>

              <div className="md:col-span-2">
                <label className={labelClass}>Serial Number</label>
                <input
                  name="serialNumber"
                  value={form.serialNumber}
                  onChange={updateField}
                  placeholder="Enter unique serial number"
                  className={inputClass}
                  disabled={form.trackingMethod === "QUANTITY"}
                />

                {form.trackingMethod === "QUANTITY" && (
                  <p className="mt-2 text-xs text-gray-500">
                    Serial number is unavailable for quantity-based assets.
                  </p>
                )}
              </div>

              <div className="md:col-span-2">
                <label className={labelClass}>Description</label>
                <textarea
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  rows={3}
                  placeholder="Additional asset details..."
                  className={inputClass}
                />
              </div>
            </div>

            <div className="border-y border-gray-200 px-6 py-5 md:px-8">
              <h2 className="font-bold text-[#241812]">
                02. Asset Location & Ownership
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Select the main location first, then choose its sublocation.
              </p>
            </div>

            <div className="grid gap-5 p-6 md:grid-cols-2 md:p-8">
              <div>
                <label className={labelClass}>Main Location *</label>
                <select
                  value={mainLocationId}
                  onChange={handleMainLocationChange}
                  className={inputClass}
                  required
                >
                  <option value="">Select main location</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Sublocation *</label>
                <select
                  name="locationId"
                  value={form.locationId}
                  onChange={updateField}
                  className={inputClass}
                  required
                  disabled={
                    !mainLocationId || availableSublocations.length === 0
                  }
                >
                  <option value="">
                    {!mainLocationId
                      ? "Select main location first"
                      : availableSublocations.length > 0
                        ? "Select sublocation"
                        : "No sublocations available"}
                  </option>

                  {availableSublocations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Department</label>
                <select
                  name="departmentId"
                  value={form.departmentId}
                  onChange={updateField}
                  className={inputClass}
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="border border-[#e5dcd2] bg-[#faf8f5] p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#6b4a32]">
                  <Hash size={17} />
                  Asset Code Preview
                </div>

                {assetCodePreview ? (
                  <>
                    <code className="block break-all text-sm font-bold text-[#241812]">
                      {assetCodePreview}
                    </code>
                    <p className="mt-2 text-xs text-gray-500">
                      The final sequence number will be assigned automatically
                      when you submit this registration.
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-gray-500">
                    Select a category, main location and sublocation to preview
                    the asset code format.
                  </p>
                )}
              </div>
            </div>

            <div className="border-y border-gray-200 px-6 py-5 md:px-8">
              <h2 className="font-bold text-[#241812]">
                03. Asset Tracking & Assignment
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Select the tracking method and optionally enter employee details.
              </p>
            </div>

            <div className="grid gap-5 p-6 md:grid-cols-2 md:p-8">
              <div>
                <label className={labelClass}>Tracking Method *</label>
                <select
                  name="trackingMethod"
                  value={form.trackingMethod}
                  onChange={updateField}
                  className={inputClass}
                  required
                >
                  <option value="INDIVIDUAL">Individual Asset</option>
                  <option value="QUANTITY">Quantity-Based Asset</option>
                </select>

                <p className="mt-2 text-xs text-gray-500">
                  Individual: each asset has its own record. Quantity: one
                  record represents multiple similar items.
                </p>
              </div>

              {form.trackingMethod === "QUANTITY" && (
                <div>
                  <label className={labelClass}>Quantity *</label>
                  <input
                    type="number"
                    name="quantity"
                    min="1"
                    step="1"
                    value={form.quantity}
                    onChange={updateField}
                    placeholder="e.g. 50"
                    className={inputClass}
                    required
                  />
                </div>
              )}

              <div>
                <label className={labelClass}>Employee Name (Optional)</label>
                <input
                  type="text"
                  name="assignedToName"
                  value={form.assignedToName}
                  onChange={updateField}
                  placeholder="Enter employee full name"
                  className={inputClass}
                  autoComplete="off"
                />
              </div>

              <div>
                <label className={labelClass}>Employee Number (Optional)</label>
                <input
                  type="text"
                  name="assignedToEmployeeNo"
                  value={form.assignedToEmployeeNo}
                  onChange={updateField}
                  placeholder="e.g. KLICL/EMP/001"
                  className={inputClass}
                  autoComplete="off"
                />
              </div>

              <div className="md:col-span-2 border border-blue-100 bg-blue-50 p-4">
                <p className="text-sm font-semibold text-blue-900">
                  Employee Assignment Information
                </p>
                <p className="mt-1 text-xs leading-5 text-blue-800">
                  Both fields are optional. You may enter the employee name,
                  employee number, or both. The assignment will only be created
                  after the Head Custodian approves this registration.
                </p>
              </div>
            </div>

            <div className="border-y border-gray-200 px-6 py-5 md:px-8">
              <h2 className="font-bold text-[#241812]">
                04. Purchase & Warranty Information
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Enter purchase and warranty details where available.
              </p>
            </div>

            <div className="grid gap-5 p-6 md:grid-cols-2 md:p-8">
              <div>
                <label className={labelClass}>Purchase Date</label>
                <input
                  type="date"
                  name="purchaseDate"
                  value={form.purchaseDate}
                  onChange={updateField}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Purchase Price (TZS)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="purchasePrice"
                  value={form.purchasePrice}
                  onChange={updateField}
                  placeholder="0.00"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Warranty Expiry Date</label>
                <input
                  type="date"
                  name="warrantyUntil"
                  value={form.warrantyUntil}
                  onChange={updateField}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 border-t border-gray-200 bg-[#faf8f5] px-6 py-6 md:flex-row md:items-center md:px-8">
              <div className="text-xs leading-5 text-gray-500">
                By submitting, this asset will be sent to your assigned Head
                Custodian for review. It will not enter the official asset
                register until approved.
              </div>

              <button
                type="submit"
                disabled={
                  submitting ||
                  loadingData ||
                  categories.length === 0 ||
                  locations.length === 0
                }
                className="flex shrink-0 items-center justify-center gap-2 bg-[#241812] px-7 py-3.5 text-sm font-bold text-white transition hover:bg-[#8a5a35] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Save size={18} />
                    Submit for Approval
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
