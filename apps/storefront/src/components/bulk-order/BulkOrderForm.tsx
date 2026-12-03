"use client"

import React, { useState, useMemo, useEffect, useRef } from "react"
import brandConfig from "@/data/brandConfig.json"
import { sanitizeIndianPhone, validateIndianPhone } from "@/lib/phone"
import { useForm } from "@tanstack/react-form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
} from "@/components/ui/select"
import { Card } from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Toaster, toast } from "@/components/ui/toast"
import { getAllCategories } from "@/lib/catalog"
import {
  Send,
  Building2,
  User,
  Mail,
  Package,
  MessageSquare,
  CheckCircle2,
  Plus,
  Minus,
} from "lucide-react"

export interface BulkCatalogProduct {
  id: string
  slug: string
  title: string
}

export interface BulkCatalogCategory {
  id: string
  title: string
  subcategoryIds?: string[]
  products: BulkCatalogProduct[]
}

interface BulkOrderFormProps {
  categories?: BulkCatalogCategory[]
}

interface ParsedUrlProductSpecs {
  categoryParam: string
  subcategoryParam: string
  productParam: string
  productNameParam: string
  quantityParam: number | null
  specsMessage: string
}

function parseUrlProductSpecs(): ParsedUrlProductSpecs {
  if (typeof window === "undefined") {
    return {
      categoryParam: "",
      subcategoryParam: "",
      productParam: "",
      productNameParam: "",
      quantityParam: null,
      specsMessage: "",
    }
  }

  const sp = new URLSearchParams(window.location.search)
  const categoryParam = (sp.get("category") || "").trim()
  const subcategoryParam = (sp.get("subcategory") || "").trim()
  const productParam = (sp.get("product") || "").trim()
  const productNameParam = (sp.get("productName") || "").trim()
  const variantParam = (sp.get("variant") || "").trim()
  const skuParam = (sp.get("sku") || "").trim()
  const optionsParam = (sp.get("options") || "").trim()
  const materialParam = (sp.get("material") || "").trim()
  const methodParam = (sp.get("method") || "").trim()
  const rawQty = sp.get("quantity")
  const parsedQty = rawQty ? Number(rawQty) : NaN
  const quantityParam = Number.isFinite(parsedQty) && parsedQty >= 40 ? parsedQty : null

  const specLines: string[] = []
  if (productNameParam || productParam) {
    specLines.push(`Product: ${productNameParam || productParam}`)
  }
  if (variantParam) {
    specLines.push(`Variant: ${variantParam}`)
  }
  if (optionsParam) {
    specLines.push(`Selected Options: ${optionsParam}`)
  }
  if (materialParam) {
    specLines.push(`Material: ${materialParam}`)
  }
  if (methodParam) {
    specLines.push(`Print Method: ${methodParam}`)
  }
  if (skuParam) {
    specLines.push(`SKU: ${skuParam}`)
  }

  const specsMessage =
    specLines.length > 0
      ? `Requesting a bulk quote with the following product specifications:\n${specLines.join("\n")}\n\nAdditional customization notes: `
      : ""

  return {
    categoryParam,
    subcategoryParam,
    productParam,
    productNameParam,
    quantityParam,
    specsMessage,
  }
}

function resolvePrefillSelection(
  categories: BulkCatalogCategory[],
  parsed: ParsedUrlProductSpecs
): {
  categoryId: string
  productValue: string
  customProductValue: string
} {
  const { categoryParam, subcategoryParam, productParam, productNameParam } = parsed
  const normalize = (val: string) => val.trim().toLowerCase()

  const targetCat = normalize(categoryParam)
  const targetSub = normalize(subcategoryParam)
  const targetProd = normalize(productParam)
  const targetProdName = normalize(productNameParam)

  let matchedCategory: BulkCatalogCategory | undefined

  // 1. Prefer matching the category that actually contains the requested product
  if (targetProd || targetProdName) {
    matchedCategory = categories.find((cat) =>
      cat.products.some(
        (p) =>
          (targetProd && (normalize(p.slug) === targetProd || normalize(p.id) === targetProd)) ||
          (targetProdName && normalize(p.title) === targetProdName)
      )
    )
  }

  // 2. Otherwise match by category slug/title or subcategory slug
  if (!matchedCategory && targetCat) {
    matchedCategory = categories.find(
      (cat) =>
        normalize(cat.id) === targetCat ||
        normalize(cat.title) === targetCat ||
        cat.subcategoryIds?.some((subId) => normalize(subId) === targetCat)
    )
  }

  if (!matchedCategory && targetSub) {
    matchedCategory = categories.find(
      (cat) =>
        normalize(cat.id) === targetSub ||
        cat.subcategoryIds?.some((subId) => normalize(subId) === targetSub)
    )
  }

  if (!matchedCategory) {
    return {
      categoryId: "",
      productValue: targetProd || targetProdName ? "other" : "",
      customProductValue: productNameParam || productParam,
    }
  }

  if (!targetProd && !targetProdName) {
    return {
      categoryId: matchedCategory.id,
      productValue: "",
      customProductValue: "",
    }
  }

  const matchedProduct = matchedCategory.products.find(
    (p) =>
      (targetProd && (normalize(p.slug) === targetProd || normalize(p.id) === targetProd)) ||
      (targetProdName && normalize(p.title) === targetProdName)
  )

  if (matchedProduct) {
    return {
      categoryId: matchedCategory.id,
      productValue: matchedProduct.slug,
      customProductValue: "",
    }
  }

  return {
    categoryId: matchedCategory.id,
    productValue: "other",
    customProductValue: productNameParam || productParam,
  }
}

export default function BulkOrderForm({ categories: initialCategories = [] }: BulkOrderFormProps) {
  const [catalogCategories, setCatalogCategories] = useState<BulkCatalogCategory[]>(initialCategories)
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(initialCategories.length === 0)
  const [initialUrlSpecs] = useState<ParsedUrlProductSpecs>(() => parseUrlProductSpecs())
  const initialPrefill = useMemo(
    () => resolvePrefillSelection(initialCategories, initialUrlSpecs),
    [initialCategories, initialUrlSpecs]
  )

  const [selectedCategory, setSelectedCategory] = useState<string>(initialPrefill.categoryId)
  const [selectedProduct, setSelectedProduct] = useState<string>(initialPrefill.productValue)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const hasAppliedUrlPrefillRef = useRef<boolean>(initialCategories.length > 0)

  // Flat list of all products across dynamic categories
  const allProducts = useMemo(() => {
    const seen = new Set<string>()
    const list: BulkCatalogProduct[] = []
    for (const cat of catalogCategories) {
      for (const prod of cat.products) {
        if (!seen.has(prod.slug)) {
          seen.add(prod.slug)
          list.push(prod)
        }
      }
    }
    return list
  }, [catalogCategories])

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const cat of catalogCategories) {
      map.set(cat.id, cat.title)
    }
    return map
  }, [catalogCategories])

  const productLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const prod of allProducts) {
      map.set(prod.slug, prod.title)
    }
    map.set("other", "Other / Custom Specification")
    return map
  }, [allProducts])

  // Filter products matching currently selected category
  const availableProducts = useMemo(() => {
    if (!selectedCategory) return []
    const matched = catalogCategories.find((c) => c.id === selectedCategory)
    return matched ? matched.products : []
  }, [selectedCategory, catalogCategories])

  // TanStack Form Setup
  const form = useForm({
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      companyName: "",
      category: initialPrefill.categoryId,
      product: initialPrefill.productValue,
      customProduct: initialPrefill.customProductValue,
      quantity: initialUrlSpecs.quantityParam ?? 50,
      timeline: "Standard (5-7 business days)",
      message: initialUrlSpecs.specsMessage,
    },
    onSubmit: async ({ value }) => {
      // Validate minimum quantity
      if (value.quantity < 40) {
        toast.add({
          title: "Minimum Quantity Not Met",
          description: "Bulk orders require a minimum of 40 units.",
          type: "error",
        })
        return
      }

      if (!value.category) {
        toast.add({
          title: "Category Required",
          description: "Please select a product category for your bulk order.",
          type: "error",
        })
        return
      }

      if (!value.product && !value.customProduct) {
        toast.add({
          title: "Product Required",
          description: "Please select or specify a product.",
          type: "error",
        })
        return
      }

      setIsSubmitting(true)

      try {
        // Resolve category title
        const catObj = catalogCategories.find((c) => c.id === value.category)
        const categoryTitle = catObj ? catObj.title : value.category

        // Resolve product title
        let productTitle = value.product
        if (value.product === "other" || !value.product) {
          productTitle = value.customProduct ? `Custom: ${value.customProduct}` : "Custom Specified Product"
        } else {
          const matchedProd = allProducts.find((p) => p.slug === value.product)
          if (matchedProd) productTitle = matchedProd.title
        }

        // WhatsApp number from config
        const whatsappNumber = "917905146108"

        // Format professional WhatsApp message with clean markdown & universal emojis
        const messageLines = [
          "📦 *NEW BULK ORDER INQUIRY - RS PRINTS*",
          "----------------------------------------",
          "👤 *Client Details:*",
          `- *Name:* ${value.fullName.trim()}`,
          `- *Phone:* ${value.phone.trim()}`,
          `- *Email:* ${value.email.trim()}`,
          `- *Company:* ${value.companyName.trim() || "Individual / Not specified"}`,
          "",
          "📋 *Order Requirements:*",
          `- *Category:* ${categoryTitle}`,
          `- *Product:* ${productTitle}`,
          `- *Quantity:* ${value.quantity} units`,
          `- *Delivery Timeline:* ${value.timeline}`,
          "",
          "💬 *Customization & Printing Details:*",
          `${value.message.trim()}`,
          "----------------------------------------",
          `_Sent via ${brandConfig.brand.name} Bulk Order Portal (${brandConfig.brand.siteUrl.replace(/^https?:\/\//, "")})_`,
        ]

        const formattedText = messageLines.join("\n")
        // Use api.whatsapp.com/send directly to avoid wa.me 302 redirect header encoding corruption
        const waUrl = `https://api.whatsapp.com/send?phone=${whatsappNumber}&text=${encodeURIComponent(formattedText)}`

        toast.add({
          title: "Opening WhatsApp...",
          description: "Your bulk inquiry has been formatted. Sending via WhatsApp.",
          type: "success",
        })

        // Give toast time to show, then open WhatsApp
        setTimeout(() => {
          window.open(waUrl, "_blank")
          setIsSubmitting(false)
        }, 300)
      } catch {
        setIsSubmitting(false)
        toast.add({
          title: "Error Sending Request",
          description: "Something went wrong formatting your order. Please try again.",
          type: "error",
        })
      }
    },
  })

  // Fallback client fetch if SSR did not provide categories
  useEffect(() => {
    if (initialCategories.length > 0) return

    let active = true
    getAllCategories()
      .then((cats) => {
        if (!active) return
        const mapped: BulkCatalogCategory[] = cats
          .map((cat) => {
            const seenSlugs = new Set<string>()
            const uniqueProducts = cat.products
              .filter((p) => {
                if (!p.slug || seenSlugs.has(p.slug)) return false
                seenSlugs.add(p.slug)
                return true
              })
              .map((p) => ({
                id: p.id,
                slug: p.slug,
                title: p.title,
              }))
            return {
              id: cat.id,
              title: cat.title,
              subcategoryIds: cat.subcategories.map((sub) => sub.id),
              products: uniqueProducts,
            }
          })
          .filter((cat) => cat.products.length > 0)

        setCatalogCategories(mapped)

        if (!hasAppliedUrlPrefillRef.current && mapped.length > 0) {
          hasAppliedUrlPrefillRef.current = true
          const prefill = resolvePrefillSelection(mapped, initialUrlSpecs)
          if (prefill.categoryId) {
            setSelectedCategory(prefill.categoryId)
            form.setFieldValue("category", prefill.categoryId)
          }
          if (prefill.productValue) {
            setSelectedProduct(prefill.productValue)
            form.setFieldValue("product", prefill.productValue)
          }
          if (prefill.customProductValue) {
            form.setFieldValue("customProduct", prefill.customProductValue)
          }
        }
      })
      .catch((err) => {
        console.warn("Could not load dynamic categories on client:", err)
      })
      .finally(() => {
        if (active) setIsLoadingCatalog(false)
      })

    return () => {
      active = false
    }
  }, [initialCategories.length, initialUrlSpecs, form])

  return (
    <div className="w-full">
      <Toaster />

      <Card className="p-6 sm:p-8 md:p-10 border-border/80 shadow-md bg-card">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            form.handleSubmit()
          }}
          className="space-y-8"
        >
          {/* ======================================================== */}
          {/* SECTION 1: CLIENT & COMPANY INFORMATION                 */}
          {/* ======================================================== */}
          <FieldSet>
            <FieldLegend className="text-lg font-bold text-foreground flex items-center gap-2">
              <User className="size-5 text-primary" />
              <span>Contact &amp; Business Information</span>
            </FieldLegend>
            <FieldDescription>
              We'll use these details to share your digital mockups, quotation, and dispatch updates.
            </FieldDescription>

            <FieldGroup className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              {/* Full Name */}
              <form.Field
                name="fullName"
                validators={{
                  onChange: ({ value }) =>
                    !value.trim() ? "Full name is required." : undefined,
                }}
              >
                {(field) => {
                  const error = field.state.meta.isTouched && field.state.meta.errors[0]
                  return (
                    <Field data-invalid={!!error}>
                      <FieldLabel htmlFor={field.name}>
                        Full Name <span className="text-destructive">*</span>
                      </FieldLabel>
                      <InputGroup className="h-10 rounded-xl bg-input/40 border border-border/80">
                        <InputGroupAddon align="inline-start">
                          <User className="size-4 text-muted-foreground" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id={field.name}
                          name={field.name}
                          type="text"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(sanitizeIndianPhone(e.target.value))}
                          placeholder="e.g. Vikram Sharma"
                          aria-invalid={!!error}
                        />
                      </InputGroup>
                      {error && <FieldError>{error}</FieldError>}
                    </Field>
                  )
                }}
              </form.Field>

              {/* Phone Number */}
              <form.Field
                name="phone"
                validators={{
                  onChange: ({ value }) => validateIndianPhone(value, true),
                }}
              >
                {(field) => {
                  const error = field.state.meta.isTouched && field.state.meta.errors[0]
                  return (
                    <Field data-invalid={!!error}>
                      <FieldLabel htmlFor={field.name}>
                        Phone / WhatsApp Number <span className="text-destructive">*</span>
                      </FieldLabel>
                      <InputGroup className="h-10 rounded-xl bg-input/40 border border-border/80">
                        <InputGroupAddon align="inline-start">
                          <span className="text-xs font-mono font-medium text-muted-foreground">+91</span>
                        </InputGroupAddon>
                        <InputGroupInput
                          id={field.name}
                          name={field.name}
                          type="tel"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(sanitizeIndianPhone(e.target.value))}
                          placeholder="98765 43210"
                          aria-invalid={!!error}
                          maxLength={10}
                          
                          inputMode="numeric"
                        />
                      </InputGroup>
                      {error && <FieldError>{error}</FieldError>}
                    </Field>
                  )
                }}
              </form.Field>

              {/* Email Address */}
              <form.Field
                name="email"
                validators={{
                  onChange: ({ value }) => {
                    if (!value.trim()) return "Email address is required."
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                      return "Please enter a valid email address (e.g. name@domain.com)."
                    }
                    return undefined
                  },
                }}
              >
                {(field) => {
                  const error = field.state.meta.isTouched && field.state.meta.errors[0]
                  return (
                    <Field data-invalid={!!error}>
                      <FieldLabel htmlFor={field.name}>
                        Email Address <span className="text-destructive">*</span>
                      </FieldLabel>
                      <InputGroup className="h-10 rounded-xl bg-input/40 border border-border/80">
                        <InputGroupAddon align="inline-start">
                          <Mail className="size-4 text-muted-foreground" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id={field.name}
                          name={field.name}
                          type="email"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(sanitizeIndianPhone(e.target.value))}
                          placeholder="vikram@company.com"
                          aria-invalid={!!error}
                        />
                      </InputGroup>
                      {error && <FieldError>{error}</FieldError>}
                    </Field>
                  )
                }}
              </form.Field>

              {/* Company / Brand Name (Optional) */}
              <form.Field name="companyName">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor={field.name}>
                      Company / Brand Name <span className="text-xs text-muted-foreground font-normal">(Optional)</span>
                    </FieldLabel>
                    <InputGroup className="h-10 rounded-xl bg-input/40 border border-border/80">
                      <InputGroupAddon align="inline-start">
                        <Building2 className="size-4 text-muted-foreground" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id={field.name}
                        name={field.name}
                        type="text"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="e.g. Acme Tech / Studio 9"
                      />
                    </InputGroup>
                    <FieldDescription>For GST invoice &amp; corporate branding.</FieldDescription>
                  </Field>
                )}
              </form.Field>
            </FieldGroup>
          </FieldSet>

          {/* ======================================================== */}
          {/* SECTION 2: PRODUCT SELECTION & QUANTITY                 */}
          {/* ======================================================== */}
          <FieldSet>
            <FieldLegend className="text-lg font-bold text-foreground flex items-center gap-2 pt-2 border-t border-border/60">
              <Package className="size-5 text-primary" />
              <span>Order Specifications</span>
            </FieldLegend>
            <FieldDescription>
              Select your desired category, target product, and order volume.
            </FieldDescription>

            <FieldGroup className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              {/* Category Select */}
              <form.Field
                name="category"
                validators={{
                  onChange: ({ value }) => (!value ? "Please select a product category." : undefined),
                }}
              >
                {(field) => {
                  const error = field.state.meta.isTouched && field.state.meta.errors[0]
                  return (
                    <Field data-invalid={!!error}>
                      <FieldLabel htmlFor={field.name}>
                        Product Category <span className="text-destructive">*</span>
                      </FieldLabel>
                      <Select
                        value={field.state.value}
                        itemToStringLabel={(val) =>
                          val ? categoryLabelMap.get(String(val)) ?? String(val) : ""
                        }
                        onValueChange={(val) => {
                          const nextVal = val ?? ""
                          field.handleChange(nextVal)
                          setSelectedCategory(nextVal)
                          // Reset product selection on category change
                          form.setFieldValue("product", "")
                          setSelectedProduct("")
                        }}
                        disabled={isLoadingCatalog && catalogCategories.length === 0}
                      >
                        <SelectTrigger className="w-full h-10 rounded-xl bg-input/40 border border-border/80">
                          <SelectValue
                            placeholder={
                              isLoadingCatalog && catalogCategories.length === 0
                                ? "Loading categories..."
                                : "Select category..."
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectLabel>Catalog Categories</SelectLabel>
                            {catalogCategories.map((cat) => (
                              <SelectItem key={cat.id} value={cat.id}>
                                {cat.title}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      {error && <FieldError>{error}</FieldError>}
                    </Field>
                  )
                }}
              </form.Field>

              {/* Product Select (Dynamically Populated from Vendure Collections) */}
              <form.Field
                name="product"
                validators={{
                  onChange: ({ value }) => {
                    const custom = form.getFieldValue("customProduct")
                    if (!value && !custom) return "Please choose or specify a product."
                    return undefined
                  },
                }}
              >
                {(field) => {
                  const error = field.state.meta.isTouched && field.state.meta.errors[0]
                  return (
                    <Field data-invalid={!!error}>
                      <FieldLabel htmlFor={field.name}>
                        Product Selection <span className="text-destructive">*</span>
                      </FieldLabel>
                      <Select
                        value={field.state.value}
                        itemToStringLabel={(val) =>
                          val ? productLabelMap.get(String(val)) ?? String(val) : ""
                        }
                        onValueChange={(val) => {
                          const nextVal = val ?? ""
                          field.handleChange(nextVal)
                          setSelectedProduct(nextVal)
                        }}
                        disabled={!selectedCategory && selectedProduct !== "other"}
                      >
                        <SelectTrigger className="w-full h-10 rounded-xl bg-input/40 border border-border/80">
                          <SelectValue
                            placeholder={
                              selectedCategory
                                ? "Select specific product..."
                                : "Choose category first"
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectLabel>Available Products</SelectLabel>
                            {availableProducts.map((p) => (
                              <SelectItem key={p.slug} value={p.slug}>
                                {p.title}
                              </SelectItem>
                            ))}
                            <SelectItem value="other">
                              Other / Custom Specification
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      {error && <FieldError>{error}</FieldError>}
                    </Field>
                  )
                }}
              </form.Field>

              {/* Custom Product Specification if 'other' is selected */}
              {selectedProduct === "other" && (
                <div className="md:col-span-2 animate-in fade-in duration-200">
                  <form.Field name="customProduct">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={field.name}>
                          Specify Your Desired Custom Item <span className="text-destructive">*</span>
                        </FieldLabel>
                        <Input
                          id={field.name}
                          name={field.name}
                          value={field.state.value}
                          onChange={(e) => field.handleChange(sanitizeIndianPhone(e.target.value))}
                          placeholder="e.g. 24oz Stainless Steel Tumbler with Matte Black Powder Coating"
                          className="h-10 rounded-xl bg-input/40 border border-border/80"
                        />
                      </Field>
                    )}
                  </form.Field>
                </div>
              )}

              {/* Quantity Field (MUST BE >= 40) */}
              <form.Field
                name="quantity"
                validators={{
                  onChange: ({ value }) => {
                    const num = Number(value)
                    if (isNaN(num) || num < 40) {
                      return "Bulk orders require a minimum of 40 units."
                    }
                    return undefined
                  },
                }}
              >
                {(field) => {
                  const error = field.state.meta.isTouched && field.state.meta.errors[0]
                  return (
                    <Field data-invalid={!!error}>
                      <FieldLabel htmlFor={field.name}>
                        Quantity (Min. 40 units) <span className="text-destructive">*</span>
                      </FieldLabel>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-10 shrink-0 rounded-xl border border-border/80"
                          onClick={() => {
                            const current = Number(field.state.value) || 40
                            const next = Math.max(40, current - 10)
                            field.handleChange(next)
                          }}
                        >
                          <Minus className="size-4" />
                        </Button>

                        <Input
                          id={field.name}
                          name={field.name}
                          type="number"
                          min={40}
                          step={5}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(Number(e.target.value))}
                          aria-invalid={!!error}
                          className="h-10 rounded-xl bg-input/40 border border-border/80 text-center font-mono font-bold text-base"
                        />

                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-10 shrink-0 rounded-xl border border-border/80"
                          onClick={() => {
                            const current = Number(field.state.value) || 40
                            field.handleChange(current + 10)
                          }}
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>

                      {error ? (
                        <FieldError>{error}</FieldError>
                      ) : (
                        <FieldDescription>
                          Use -/+ buttons or enter any quantity of 40 or higher.
                        </FieldDescription>
                      )}
                    </Field>
                  )
                }}
              </form.Field>

              {/* Delivery Timeline / Expected Date */}
              <form.Field name="timeline">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor={field.name}>Desired Delivery Timeline</FieldLabel>
                    <Select
                      value={field.state.value}
                      onValueChange={(val) => {
                        const nextVal = val ?? "Standard (5-7 business days)"
                        field.handleChange(nextVal)
                      }}
                    >
                      <SelectTrigger className="w-full h-10 rounded-xl bg-input/40 border border-border/80">
                        <SelectValue placeholder="Select timeline..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectLabel>Options</SelectLabel>
                          <SelectItem value="Standard (5-7 business days)">
                            Standard (5-7 business days)
                          </SelectItem>
                          <SelectItem value="Urgent (2-3 business days)">
                            Urgent Express (2-3 business days)
                          </SelectItem>
                          <SelectItem value="Within 2-3 weeks">
                            Planned Event (2-3 weeks)
                          </SelectItem>
                          <SelectItem value="Flexible / Just inquiring">
                            Flexible / Planning stage
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>Fast express dispatch options available.</FieldDescription>
                  </Field>
                )}
              </form.Field>
            </FieldGroup>
          </FieldSet>

          {/* ======================================================== */}
          {/* SECTION 3: PRINTING DETAILS & CUSTOM MESSAGE            */}
          {/* ======================================================== */}
          <FieldSet>
            <FieldLegend className="text-lg font-bold text-foreground flex items-center gap-2 pt-2 border-t border-border/60">
              <MessageSquare className="size-5 text-primary" />
              <span>Customization Requirements &amp; Notes</span>
            </FieldLegend>
            <FieldDescription>
              Describe your logo placement, print style, size distributions (S/M/L/XL), or any special packaging needs.
            </FieldDescription>

            <FieldGroup className="pt-2">
              <form.Field
                name="message"
                validators={{
                  onChange: ({ value }) =>
                    !value.trim()
                      ? "Please provide brief details about your printing needs."
                      : value.trim().length < 10
                      ? "Please provide a little more detail (at least 10 characters)."
                      : undefined,
                }}
              >
                {(field) => {
                  const error = field.state.meta.isTouched && field.state.meta.errors[0]
                  return (
                    <Field data-invalid={!!error}>
                      <FieldLabel htmlFor={field.name}>
                        Project Specifications &amp; Instructions <span className="text-destructive">*</span>
                      </FieldLabel>
                      <Textarea
                        id={field.name}
                        name={field.name}
                        rows={4}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="e.g. We need 100 black cotton round neck t-shirts with our company logo embroidered on the left chest and full color printed graphic on the back. Sizing: 25 M, 50 L, 25 XL. Need sample mockup before production."
                        aria-invalid={!!error}
                        className="rounded-xl bg-input/40 border border-border/80 p-3 min-h-28 text-sm"
                      />
                      {error && <FieldError>{error}</FieldError>}
                    </Field>
                  )
                }}
              </form.Field>
            </FieldGroup>
          </FieldSet>

          {/* Value Reminder Banner */}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-foreground font-medium">
              <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
              <span>Includes Free Digital Mockup &amp; Priority Production Scheduling</span>
            </div>
            <div className="text-muted-foreground">
              WhatsApp Instant Quotation &bull; No Obligation
            </div>
          </div>

          {/* ======================================================== */}
          {/* SUBMIT BUTTON WITH WHATSAPP DISPATCH                    */}
          {/* ======================================================== */}
          <div className="pt-2">
            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="w-full h-12 rounded-xl text-base font-semibold shadow-md flex items-center justify-center gap-2.5 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-all hover:shadow-lg active:scale-[0.99]"
            >
              <Send className="size-4" />
              <span>{isSubmitting ? "Opening WhatsApp..." : "Send Bulk Inquiry on WhatsApp"}</span>
            </Button>
            <p className="text-[11px] text-center text-muted-foreground mt-2">
              Clicking will format all inquiry details and open our official WhatsApp studio line (+91 98765 43210).
            </p>
          </div>
        </form>
      </Card>
    </div>
  )
}
