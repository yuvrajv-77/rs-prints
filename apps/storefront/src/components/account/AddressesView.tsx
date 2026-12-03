"use client"

import React, { useEffect, useState } from "react"
import { useStore } from "@nanostores/react"
import { MapPin, Plus, Trash2, CheckCircle2, Loader2 } from "lucide-react"
import { $currentUser, fetchCurrentUser } from "@/stores/auth"
import {
  createCustomerAddress,
  updateCustomerAddress,
  deleteCustomerAddress,
} from "@/lib/vendure/mutations/customers"
import {
  sanitizeIndianPhone,
  validateIndianPhone,
  formatIndianPhone,
} from "@/lib/phone"

export default function AddressesView() {
  const authState = useStore($currentUser)
  const addresses = authState.customer?.addresses ?? []

  const [isAdding, setIsAdding] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [postalError, setPostalError] = useState<string | null>(null)

  const [newFullName, setNewFullName] = useState("")
  const [newPhone, setNewPhone] = useState("")
  const [newStreet1, setNewStreet1] = useState("")
  const [newStreet2, setNewStreet2] = useState("")
  const [newCity, setNewCity] = useState("")
  const [newState, setNewState] = useState("Maharashtra")
  const [newPostalCode, setNewPostalCode] = useState("")

  useEffect(() => {
    fetchCurrentUser()
  }, [])

  const handleSetDefault = async (id: string) => {
    setBusyId(id)
    setErrorMsg(null)
    try {
      await updateCustomerAddress({
        id,
        defaultShippingAddress: true,
        defaultBillingAddress: true,
      })
      await fetchCurrentUser()
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to update default address.")
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (id: string) => {
    setBusyId(id)
    setErrorMsg(null)
    try {
      await deleteCustomerAddress(id)
      await fetchCurrentUser()
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to delete address.")
    } finally {
      setBusyId(null)
    }
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setPhoneError(null)
    setPostalError(null)

    if (!newFullName.trim() || !newStreet1.trim() || !newCity.trim()) {
      setErrorMsg("Please fill in all required address fields.")
      return
    }

    const phoneErr = validateIndianPhone(newPhone, true)
    if (phoneErr) {
      setPhoneError(phoneErr)
      return
    }

    const cleanPostal = newPostalCode.replace(/\D/g, "")
    if (cleanPostal.length !== 6) {
      setPostalError("PIN code must be exactly 6 digits.")
      return
    }

    setIsSaving(true)
    try {
      await createCustomerAddress({
        fullName: newFullName.trim(),
        phoneNumber: formatIndianPhone(newPhone),
        streetLine1: newStreet1.trim(),
        streetLine2: newStreet2.trim() || undefined,
        city: newCity.trim(),
        province: newState.trim() || "Maharashtra",
        postalCode: cleanPostal,
        countryCode: "IN",
        defaultShippingAddress: addresses.length === 0,
        defaultBillingAddress: addresses.length === 0,
      })
      await fetchCurrentUser()
      setIsAdding(false)
      setNewFullName("")
      setNewPhone("")
      setNewStreet1("")
      setNewStreet2("")
      setNewCity("")
      setNewState("Maharashtra")
      setNewPostalCode("")
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to save address. Please try again.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="w-full">
      {/* Header & Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 font-heading sm:font-sans">
            Address Book
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Manage your delivery addresses saved to your account for fast checkout.
          </p>
        </div>

        {!isAdding && authState.customer && (
          <button
            onClick={() => setIsAdding(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#f0643b] hover:bg-[#df562f] text-white text-xs font-bold uppercase tracking-wider transition-all self-start sm:self-auto cursor-pointer"
          >
            <Plus className="size-4" />
            Add New Address
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Add New Address Form */}
      {isAdding && (
        <div className="mb-6 rounded-2xl border border-neutral-200/80 bg-white p-6 sm:p-8 shadow-xs">
          <h3 className="text-base font-bold text-neutral-900 mb-4">Add New Delivery Address</h3>
          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="e.g. Yuvraj Verma"
                  className="w-full rounded-md border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-400 focus:outline-none"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
                  Phone Number *
                </label>
                <div
                  className={`flex items-center rounded-md border overflow-hidden ${
                    phoneError
                      ? "border-red-400 focus-within:border-red-500"
                      : "border-neutral-200 focus-within:border-neutral-400"
                  }`}
                >
                  <span className="px-3 py-2.5 text-xs font-semibold text-neutral-600 bg-neutral-50 border-r border-neutral-200 select-none shrink-0">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={newPhone}
                    onChange={(e) => {
                      const sanitized = sanitizeIndianPhone(e.target.value)
                      setNewPhone(sanitized)
                      setPhoneError(
                        sanitized ? validateIndianPhone(sanitized, true) ?? null : null
                      )
                    }}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 text-sm font-mono focus:outline-none bg-transparent"
                    required
                  />
                </div>
                {phoneError && (
                  <p className="text-xs font-medium text-red-600">{phoneError}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
                Street Address / Flat / Building *
              </label>
              <input
                type="text"
                value={newStreet1}
                onChange={(e) => setNewStreet1(e.target.value)}
                placeholder="House No., Street Name, Area"
                className="w-full rounded-md border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-400 focus:outline-none"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
                Landmark / Locality (Optional)
              </label>
              <input
                type="text"
                value={newStreet2}
                onChange={(e) => setNewStreet2(e.target.value)}
                placeholder="Near City Mall, Opp. State Bank"
                className="w-full rounded-md border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
                  City *
                </label>
                <input
                  type="text"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  placeholder="e.g. Pune"
                  className="w-full rounded-md border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-400 focus:outline-none"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
                  State *
                </label>
                <input
                  type="text"
                  value={newState}
                  onChange={(e) => setNewState(e.target.value)}
                  placeholder="e.g. Maharashtra"
                  className="w-full rounded-md border border-neutral-200 px-3.5 py-2.5 text-sm focus:border-neutral-400 focus:outline-none"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
                  PIN Code *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newPostalCode}
                  onChange={(e) => {
                    setNewPostalCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    if (postalError) setPostalError(null)
                  }}
                  placeholder="e.g. 411001"
                  maxLength={6}
                  className={`w-full rounded-md border px-3.5 py-2.5 text-sm font-mono focus:outline-none ${
                    postalError
                      ? "border-red-400 focus:border-red-500"
                      : "border-neutral-200 focus:border-neutral-400"
                  }`}
                  required
                />
                {postalError && (
                  <p className="text-xs font-medium text-red-600">{postalError}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-neutral-100">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#f0643b] hover:bg-[#df562f] disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
              >
                {isSaving && <Loader2 className="size-3.5 animate-spin" />}
                Save Address
              </button>
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-lg border border-neutral-200 text-neutral-600 text-xs font-medium hover:bg-neutral-50 transition-all cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Loading / Empty / Address Cards */}
      {authState.loading && addresses.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-8 flex items-center justify-center gap-2 text-xs text-neutral-500">
          <Loader2 className="size-4 animate-spin" />
          Loading saved addresses...
        </div>
      ) : addresses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-8 text-center">
          <MapPin className="size-8 text-neutral-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-neutral-800">No saved addresses yet</p>
          <p className="text-xs text-neutral-500 mt-1">
            Add a delivery address here to select it with one click at checkout.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((address) => {
            const isDefault = Boolean(address.defaultShippingAddress)
            const isBusy = busyId === address.id
            return (
              <div
                key={address.id}
                className={`rounded-2xl border bg-white p-5 sm:p-6 shadow-xs flex flex-col justify-between transition-all ${
                  isDefault ? "border-neutral-900/80 ring-1 ring-neutral-900/10" : "border-neutral-200/80"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-neutral-100 text-neutral-700">
                        <MapPin className="size-3" />
                        Saved Address
                      </span>
                      {isDefault && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          <CheckCircle2 className="size-3" />
                          Default
                        </span>
                      )}
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-neutral-900 mb-1">
                    {address.fullName || `${authState.customer?.firstName ?? ""} ${authState.customer?.lastName ?? ""}`.trim()}
                  </h4>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {address.streetLine1}
                    {address.streetLine2 ? `, ${address.streetLine2}` : ""}
                    <br />
                    {address.city}
                    {address.province ? `, ${address.province}` : ""} - {address.postalCode}
                  </p>
                  {address.phoneNumber && (
                    <p className="text-xs font-medium text-neutral-500 mt-2">
                      Phone: <span className="text-neutral-800">{address.phoneNumber}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-4 mt-4 text-xs">
                  <div>
                    {!isDefault && (
                      <button
                        onClick={() => handleSetDefault(address.id)}
                        disabled={isBusy}
                        className="text-neutral-600 hover:text-neutral-900 font-medium underline-offset-4 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Set as default
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleDelete(address.id)}
                      disabled={isBusy}
                      className="text-red-500 hover:text-red-700 p-1 cursor-pointer disabled:opacity-50"
                      title="Delete address"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
