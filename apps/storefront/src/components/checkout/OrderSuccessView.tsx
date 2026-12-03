"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import brandConfig from "@/data/brandConfig.json";
import {
  getOrderByCode,
  resolveOrderLineImageUrl,
  type ActiveOrderLine,
  type OrderDetails,
  type OrderFulfillment,
} from "@/lib/vendure/queries/orders";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  CheckCircle2,
  Package,
  Truck,
  Copy,
  Printer,
  ShoppingBag,
  MessageCircle,
  Clock,
  MapPin,
  CreditCard,
  Banknote,
  Sparkles,
  RefreshCw,
  XCircle,
  AlertCircle,
  Check,
} from "lucide-react";

interface OrderSuccessProps {
  orderCode?: string;
}

type FulfillmentStage =
  | "awaiting_payment"
  | "in_production"
  | "partially_shipped"
  | "shipped"
  | "partially_delivered"
  | "delivered"
  | "cancelled";

type StepStatus = "completed" | "active" | "upcoming";

interface TimelineStep {
  key: string;
  label: string;
  subtitle: string;
  status: StepStatus;
  icon: "placed" | "production" | "shipped" | "delivered";
}

function formatRupees(amountInPaise?: unknown): string {
  if (typeof amountInPaise !== "number") return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amountInPaise / 100));
}

function formatPlacedDate(dateString?: unknown): string {
  if (typeof dateString !== "string" || !dateString) return "Payment verified";
  try {
    return new Date(dateString).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "Payment verified";
  }
}

function formatFulfillmentStateLabel(state: string): string {
  switch (state) {
    case "Created":
    case "Pending":
      return "Preparing";
    case "Shipped":
      return "Shipped";
    case "Delivered":
      return "Delivered";
    case "Cancelled":
      return "Cancelled";
    default:
      return state;
  }
}

function deriveFulfillmentProgress(order: OrderDetails | null): {
  stage: FulfillmentStage;
  statusLabel: string;
  badgeClass: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  steps: TimelineStep[];
  activeFulfillments: OrderFulfillment[];
} {
  const orderState = String(order?.state || "");
  const fulfillments = (order?.fulfillments || []) as OrderFulfillment[];
  const activeFulfillments = fulfillments.filter(
    (f) => f.state?.toLowerCase() !== "cancelled"
  );

  let stage: FulfillmentStage = "in_production";

  if (orderState === "Cancelled") {
    stage = "cancelled";
  } else if (
    orderState === "ArrangingPayment" ||
    orderState === "AddingItems" ||
    orderState === "Draft"
  ) {
    stage = "awaiting_payment";
  } else if (
    orderState === "Delivered" ||
    (activeFulfillments.length > 0 &&
      activeFulfillments.every((f) => f.state === "Delivered"))
  ) {
    stage = "delivered";
  } else if (
    orderState === "PartiallyDelivered" ||
    activeFulfillments.some((f) => f.state === "Delivered")
  ) {
    stage = "partially_delivered";
  } else if (
    orderState === "Shipped" ||
    (activeFulfillments.length > 0 &&
      activeFulfillments.every(
        (f) => f.state === "Shipped" || f.state === "Delivered"
      ))
  ) {
    stage = "shipped";
  } else if (
    orderState === "PartiallyShipped" ||
    activeFulfillments.some((f) => f.state === "Shipped")
  ) {
    stage = "partially_shipped";
  }

  const hasPendingFulfillment = activeFulfillments.some(
    (f) => f.state === "Pending" || f.state === "Created"
  );
  const placedText = formatPlacedDate(order?.orderPlacedAt);

  const stageMeta: Record<
    FulfillmentStage,
    {
      statusLabel: string;
      badgeClass: string;
      heroBadge: string;
      heroTitle: string;
      heroSubtitle: string;
    }
  > = {
    awaiting_payment: {
      statusLabel: "Awaiting Payment",
      badgeClass:
        "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
      heroBadge: "Order Pending Payment",
      heroTitle: "Complete Your Payment",
      heroSubtitle:
        "Your order has been created and is waiting for payment confirmation before entering production.",
    },
    in_production: {
      statusLabel: hasPendingFulfillment ? "Preparing Dispatch" : "In Production",
      badgeClass:
        "bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary",
      heroBadge: "Payment & Order Confirmed",
      heroTitle: "Thank You for Your Order!",
      heroSubtitle: hasPendingFulfillment
        ? "Your custom prints are being packed and prepared for courier handover."
        : "Your customized print order has been received and queued into our production pipeline.",
    },
    partially_shipped: {
      statusLabel: "Partially Shipped",
      badgeClass:
        "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
      heroBadge: "Partially Shipped",
      heroTitle: "Part of Your Order Has Shipped!",
      heroSubtitle:
        "Some items from your order have been dispatched. Remaining items are still in production.",
    },
    shipped: {
      statusLabel: "Shipped",
      badgeClass:
        "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
      heroBadge: "Order Dispatched",
      heroTitle: "Your Order Is On Its Way!",
      heroSubtitle:
        "Your custom print order has finished production and been handed over to our courier partner.",
    },
    partially_delivered: {
      statusLabel: "Partially Delivered",
      badgeClass:
        "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
      heroBadge: "Partially Delivered",
      heroTitle: "Part of Your Order Has Arrived!",
      heroSubtitle:
        "Some items have been delivered. Any remaining items are still in transit.",
    },
    delivered: {
      statusLabel: "Delivered",
      badgeClass:
        "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
      heroBadge: "Order Delivered",
      heroTitle: "Your Order Has Been Delivered!",
      heroSubtitle:
        "Your RS Prints package has been delivered. We hope you love your custom prints!",
    },
    cancelled: {
      statusLabel: "Cancelled",
      badgeClass:
        "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
      heroBadge: "Order Cancelled",
      heroTitle: "Order Cancelled",
      heroSubtitle:
        "This order has been cancelled. Reach out to our support team if you need any assistance.",
    },
  };

  const steps: TimelineStep[] = [
    {
      key: "placed",
      label: "Order Placed",
      subtitle: stage === "awaiting_payment" ? "Awaiting payment" : placedText,
      status: stage === "awaiting_payment" ? "active" : "completed",
      icon: "placed",
    },
    {
      key: "production",
      label: "In Production",
      subtitle:
        stage === "awaiting_payment"
          ? "Queued after payment"
          : stage === "in_production"
            ? hasPendingFulfillment
              ? "Preparing dispatch"
              : "Print calibration"
            : "Quality checked",
      status:
        stage === "awaiting_payment"
          ? "upcoming"
          : stage === "in_production"
            ? "active"
            : "completed",
      icon: "production",
    },
    {
      key: "shipped",
      label: "Shipped",
      subtitle:
        stage === "partially_shipped"
          ? "Partially shipped"
          : stage === "shipped"
            ? "In transit"
            : stage === "partially_delivered" || stage === "delivered"
              ? "Dispatched"
              : "Courier handover",
      status:
        stage === "shipped" || stage === "partially_shipped"
          ? "active"
          : stage === "partially_delivered" || stage === "delivered"
            ? "completed"
            : "upcoming",
      icon: "shipped",
    },
    {
      key: "delivered",
      label: "Delivered",
      subtitle:
        stage === "partially_delivered"
          ? "Partially delivered"
          : stage === "delivered"
            ? "At your doorstep"
            : "At your doorstep",
      status:
        stage === "delivered"
          ? "completed"
          : stage === "partially_delivered"
            ? "active"
            : "upcoming",
      icon: "delivered",
    },
  ];

  return {
    stage,
    ...stageMeta[stage],
    steps,
    activeFulfillments,
  };
}

export default function OrderSuccessView({ orderCode: propCode }: OrderSuccessProps) {
  const [code] = useState<string>(() => {
    if (propCode) return propCode;
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("code") || "";
    }
    return "";
  });
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(code));
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const lastFetchedAtRef = useRef<number>(0);

  const loadOrder = useCallback(async (orderCodeToLoad: string, isRefresh = false) => {
    if (!orderCodeToLoad) {
      setLoading(false);
      return;
    }

    if (isRefresh) {
      setRefreshing(true);
    }

    try {
      const res = await getOrderByCode(orderCodeToLoad);
      lastFetchedAtRef.current = Date.now();
      if (!res) {
        setOrder(null);
        setErrorMsg("We could not find an order matching this reference code.");
      } else {
        setOrder(res);
        setErrorMsg(null);
      }
    } catch (err: unknown) {
      console.error("Failed to load order confirmation details:", err);
      if (!isRefresh) {
        setErrorMsg(
          "Unable to load order details right now. If this order was placed under your account, please sign in and try again."
        );
      } else {
        toast.add({
          title: "Refresh Failed",
          description: "Could not fetch the latest fulfillment status.",
          type: "error",
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!code) return;
    let active = true;
    getOrderByCode(code)
      .then((res) => {
        if (!active) return;
        lastFetchedAtRef.current = Date.now();
        if (!res) {
          setOrder(null);
          setErrorMsg("We could not find an order matching this reference code.");
        } else {
          setOrder(res);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        console.error("Failed to load order confirmation details:", err);
        setErrorMsg(
          "Unable to load order details right now. If this order was placed under your account, please sign in and try again."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [code]);

  useEffect(() => {
    if (!code || typeof document === "undefined") return;

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetchedAtRef.current > 10_000
      ) {
        loadOrder(code, true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [code, loadOrder]);

  function handleCopy(value: string, label: string, key: string) {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    toast.add({
      title: `${label} Copied`,
      description: `${value} copied to clipboard.`,
      type: "info",
    });
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2500);
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-20 flex flex-col items-center justify-center min-h-[50vh] text-center">
        <Spinner className="size-10 text-primary mb-4" />
        <p className="text-sm font-medium text-muted-foreground animate-pulse">
          Loading order confirmation receipt...
        </p>
      </div>
    );
  }

  if (!code || (!order && errorMsg)) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-xl">
        <div className="rounded-2xl border bg-card p-8 text-center shadow-xs space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <AlertCircle className="size-7" />
          </div>
          <h1 className="text-xl font-bold text-foreground font-heading">
            {code ? "Order Details Unavailable" : "Missing Order Reference"}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {errorMsg ||
              "No order code was provided in the URL. You can view your orders from your account history."}
          </p>
          {code && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted font-mono text-xs font-semibold">
              Order Code: {code}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {code && (
              <Button
                variant="outline"
                size="sm"
                className="gap-2 cursor-pointer text-xs"
                onClick={() => loadOrder(code, false)}
              >
                <RefreshCw className="size-3.5" />
                <span>Try Again</span>
              </Button>
            )}
            <Button
              size="sm"
              className="gap-2 cursor-pointer text-xs font-semibold"
              onClick={() => (window.location.href = "/account/orders")}
            >
              <span>View My Orders</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const shippingAddress = order?.shippingAddress;
  const payments = order?.payments || [];
  const primaryPayment = payments[0];
  const isCod = primaryPayment?.method === "cash-on-delivery" || !primaryPayment;
  const lines = order?.lines || [];

  const fulfillmentProgress = deriveFulfillmentProgress(order);
  const { stage, statusLabel, badgeClass, heroBadge, heroTitle, heroSubtitle, steps, activeFulfillments } =
    fulfillmentProgress;

  const selectedShippingMethod = order?.shippingLines?.[0]?.shippingMethod;
  const checkoutDeliveryMethod = selectedShippingMethod?.name || "";
  const fulfillmentMethods = Array.from(
    new Set(
      activeFulfillments
        .map((f) => f.method?.trim())
        .filter((m): m is string => Boolean(m))
    )
  );
  const primaryDeliveryMethod =
    checkoutDeliveryMethod || fulfillmentMethods[0] || "Standard Delivery";
  const distinctCarrierMethods = fulfillmentMethods.filter(
    (m) => m.toLowerCase() !== primaryDeliveryMethod.toLowerCase()
  );

  const trackingFulfillments = activeFulfillments.filter((f) =>
    Boolean(f.trackingCode?.trim())
  );

  const paymentBadge = (() => {
    if (stage === "cancelled") {
      return {
        label: "Cancelled",
        className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
      };
    }
    if (isCod) {
      if (stage === "delivered") {
        return {
          label: "Paid on Delivery",
          className:
            "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
        };
      }
      return {
        label: "Pending Delivery",
        className:
          "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
      };
    }
    const paymentState = primaryPayment?.state || "Settled";
    return {
      label: paymentState,
      className:
        paymentState === "Declined" || paymentState === "Error"
          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    };
  })();

  const renderStepIcon = (icon: TimelineStep["icon"], status: StepStatus) => {
    if (status === "completed") {
      return <CheckCircle2 className="size-5" />;
    }
    switch (icon) {
      case "placed":
        return <CheckCircle2 className="size-5" />;
      case "production":
        return <Package className="size-5" />;
      case "shipped":
        return <Truck className="size-5" />;
      case "delivered":
        return <CheckCircle2 className="size-5" />;
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 max-w-4xl">
      {/* Dynamic Status Hero Header */}
      <div className="text-center space-y-4 mb-10">
        {stage === "cancelled" ? (
          <div className="relative mx-auto flex size-20 sm:size-24 items-center justify-center rounded-3xl bg-red-500/10 text-red-600 dark:bg-red-500/20 dark:text-red-400 ring-8 ring-red-500/5">
            <XCircle className="size-10 sm:size-12 stroke-[2.2]" />
          </div>
        ) : stage === "shipped" || stage === "partially_shipped" ? (
          <div className="relative mx-auto flex size-20 sm:size-24 items-center justify-center rounded-3xl bg-sky-500/10 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400 ring-8 ring-sky-500/5">
            <Truck className="size-10 sm:size-12 stroke-[2.2]" />
            <div className="absolute -top-1 -right-1 flex size-6 items-center justify-center rounded-full bg-sky-600 text-white text-xs shadow-md">
              <Sparkles className="size-3.5 fill-current" />
            </div>
          </div>
        ) : (
          <div className="relative mx-auto flex size-20 sm:size-24 items-center justify-center rounded-3xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 ring-8 ring-emerald-500/5">
            <CheckCircle2 className="size-10 sm:size-12 stroke-[2.2]" />
            <div className="absolute -top-1 -right-1 flex size-6 items-center justify-center rounded-full bg-primary text-white text-xs shadow-md">
              <Sparkles className="size-3.5 fill-current" />
            </div>
          </div>
        )}

        <div>
          <Badge
            variant="secondary"
            className={`mb-2 font-bold px-3 py-1 ${badgeClass}`}
          >
            {heroBadge}
          </Badge>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground font-heading">
            {heroTitle}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto mt-2">
            {heroSubtitle}
          </p>
        </div>

        {/* Order Code Banner */}
        {code && (
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-card border shadow-2xs">
            <span className="text-xs text-muted-foreground font-medium">Order Reference:</span>
            <span className="font-mono text-sm sm:text-base font-bold text-foreground">
              {code}
            </span>
            <button
              onClick={() => handleCopy(code, "Order Code", "order-code")}
              className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Copy Order Code"
            >
              {copiedKey === "order-code" ? (
                <Check className="size-4 text-emerald-600" />
              ) : (
                <Copy className="size-4" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Production & Delivery Progress Timeline */}
      <div className="rounded-2xl border bg-card p-6 shadow-xs mb-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="size-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Fulfillment Status</h2>
            <Badge variant="secondary" className={`text-[11px] font-semibold ${badgeClass}`}>
              {statusLabel}
            </Badge>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => loadOrder(code, true)}
            disabled={refreshing}
            className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </Button>
        </div>

        {stage === "cancelled" ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-4 flex items-center gap-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
            <XCircle className="size-5 shrink-0" />
            <span>
              This order was cancelled and will not be fulfilled. Please contact support if you need help placing a new order.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 sm:gap-2 relative">
            {steps.map((step) => {
              const isCompleted = step.status === "completed";
              const isActive = step.status === "active";

              return (
                <div
                  key={step.key}
                  className={`flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 ${
                    step.status === "upcoming" ? "opacity-55" : ""
                  }`}
                >
                  <div
                    className={`size-9 rounded-full flex items-center justify-center shrink-0 ${
                      isCompleted
                        ? "bg-emerald-500 text-white shadow-xs"
                        : isActive
                          ? "bg-primary text-white shadow-xs animate-pulse"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {renderStepIcon(step.icon, step.status)}
                  </div>
                  <div>
                    <div
                      className={`text-xs ${
                        isActive
                          ? "font-bold text-primary"
                          : isCompleted
                            ? "font-bold text-foreground"
                            : "font-semibold text-foreground"
                      }`}
                    >
                      {step.label}
                    </div>
                    <div className="text-[11px] text-muted-foreground">{step.subtitle}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Separator />

        {/* Delivery Method & Tracking Code Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl bg-muted/40 border border-border/60 p-3.5 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Truck className="size-3.5 text-primary" />
              <span>Delivery Method</span>
            </div>
            <div className="text-xs sm:text-sm font-bold text-foreground">
              {primaryDeliveryMethod}
            </div>
            {distinctCarrierMethods.length > 0 && (
              <div className="text-[11px] text-muted-foreground">
                Courier: <span className="font-semibold text-foreground">{distinctCarrierMethods.join(", ")}</span>
              </div>
            )}
            {selectedShippingMethod?.description && (
              <div className="text-[11px] text-muted-foreground">
                {selectedShippingMethod.description}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-muted/40 border border-border/60 p-3.5 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Package className="size-3.5 text-primary" />
              <span>Tracking Code</span>
            </div>

            {trackingFulfillments.length > 0 ? (
              <div className="space-y-1.5">
                {trackingFulfillments.map((f, index) => {
                  const tracking = f.trackingCode!.trim();
                  const copyId = `tracking-${f.id}`;
                  return (
                    <div
                      key={f.id || index}
                      className="flex items-center justify-between gap-2 rounded-lg bg-background border px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs sm:text-sm font-bold text-foreground truncate">
                          {tracking}
                        </div>
                        {(trackingFulfillments.length > 1 || f.method) && (
                          <div className="text-[10px] text-muted-foreground">
                            {f.method ? `${f.method} • ` : ""}
                            {formatFulfillmentStateLabel(f.state)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(tracking, "Tracking Code", copyId)}
                        className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                        title="Copy Tracking Code"
                      >
                        {copiedKey === copyId ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                {stage === "cancelled"
                  ? "Not applicable (order cancelled)"
                  : "Pending dispatch — tracking code will appear once shipped."}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2-Column Summary: Items Breakdown & Delivery Details */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mb-8">
        {/* Left: Ordered Items */}
        <div className="md:col-span-7 rounded-2xl border bg-card p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-foreground border-b pb-3 flex items-center justify-between">
            <span>Ordered Items ({lines.length})</span>
            {order?.totalQuantity && (
              <Badge variant="outline" className="text-xs font-normal">
                {order.totalQuantity} items total
              </Badge>
            )}
          </h3>

          <div className="divide-y divide-border/40">
            {lines.map((line: ActiveOrderLine) => {
              const variant = line.productVariant;
              const imageUrl = resolveOrderLineImageUrl(line);

              return (
                <div key={line.id} className="flex items-center gap-4 py-3 first:pt-0">
                  <div className="size-14 rounded-xl border bg-muted/30 overflow-hidden shrink-0 flex items-center justify-center">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={variant?.name || "Product"}
                        className="size-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                          if (fallback) fallback.style.display = "flex";
                        }}
                      />
                    ) : null}
                    <div
                      className="size-full items-center justify-center text-muted-foreground"
                      style={{ display: imageUrl ? "none" : "flex" }}
                    >
                      <Package className="size-5" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs sm:text-sm font-semibold text-foreground truncate">
                      {variant?.product?.name || variant?.name}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      Qty: {line.quantity} × {formatRupees(line.unitPriceWithTax)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs sm:text-sm font-bold text-foreground">
                      {formatRupees(line.linePriceWithTax)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <Separator />

          {/* Pricing breakdown */}
          <div className="space-y-2 text-xs pt-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Items Subtotal</span>
              <span className="font-semibold text-foreground">
                {formatRupees(order?.subTotalWithTax)}
              </span>
            </div>

            {order?.discounts && order.discounts.length > 0 && (
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                <span>Discount Applied</span>
                <span>
                  -{formatRupees(
                    order.discounts.reduce(
                      (a: number, d) =>
                        a + (typeof d.amountWithTax === "number" ? d.amountWithTax : 0),
                      0
                    )
                  )}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-muted-foreground">
              <span>Shipping Fee</span>
              <span className="font-semibold text-foreground">
                {order?.shippingWithTax === 0 ? "FREE" : formatRupees(order?.shippingWithTax)}
              </span>
            </div>

            <Separator />

            <div className="flex items-center justify-between text-sm font-bold text-foreground pt-1">
              <span>{isCod && stage !== "delivered" ? "Total Payable" : "Total Paid"}</span>
              <span className="text-lg text-primary">{formatRupees(order?.totalWithTax)}</span>
            </div>
          </div>
        </div>

        {/* Right: Shipping & Payment Meta */}
        <div className="md:col-span-5 space-y-6">
          {/* Shipping Address */}
          <div className="rounded-2xl border bg-card p-6 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <MapPin className="size-3.5 text-primary" />
              <span>Delivery Destination</span>
            </h3>

            {shippingAddress ? (
              <div className="text-xs text-foreground space-y-1">
                <div className="font-bold text-sm text-foreground">{shippingAddress.fullName}</div>
                <div className="text-muted-foreground">{shippingAddress.streetLine1}</div>
                {shippingAddress.streetLine2 && (
                  <div className="text-muted-foreground">{shippingAddress.streetLine2}</div>
                )}
                <div className="text-muted-foreground">
                  {shippingAddress.city}, {shippingAddress.province} - {shippingAddress.postalCode}
                </div>
                {shippingAddress.phoneNumber && (
                  <div className="text-muted-foreground pt-1 font-mono">
                    Phone: +91 {shippingAddress.phoneNumber}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                Address provided at checkout will receive courier tracking via SMS.
              </div>
            )}
          </div>

          {/* Payment Method Details */}
          <div className="rounded-2xl border bg-card p-6 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <CreditCard className="size-3.5 text-primary" />
              <span>Payment Details</span>
            </h3>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {isCod ? (
                  <div className="p-2 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                    <Banknote className="size-4" />
                  </div>
                ) : (
                  <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    <CreditCard className="size-4" />
                  </div>
                )}
                <div>
                  <div className="text-xs font-bold text-foreground">
                    {isCod ? "Cash on Delivery" : "Razorpay Online (UPI/Cards)"}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {isCod
                      ? stage === "delivered"
                        ? "Collected on delivery"
                        : "Pay upon receipt"
                      : "Paid & Verified Instantly"}
                  </div>
                </div>
              </div>

              <Badge
                variant="secondary"
                className={`text-[10px] font-semibold ${paymentBadge.className}`}
              >
                {paymentBadge.label}
              </Badge>
            </div>
          </div>

          {/* WhatsApp Support CTA */}
          <div className="rounded-2xl border bg-gradient-to-br from-emerald-500/10 via-background to-emerald-500/5 p-5 shadow-xs border-emerald-500/20 space-y-3">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
              <MessageCircle className="size-4" />
              <span>Get WhatsApp Updates</span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Have questions about your custom artwork preview or delivery timeline? Our support team is ready to assist on WhatsApp.
            </p>
            <a
              href={`${brandConfig.contact.whatsapp.url}?text=${encodeURIComponent(
                `Hi ${brandConfig.brand.name} team! I recently placed order #${code || ""}. Could you give me an update on its production status?`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm"
            >
              <MessageCircle className="size-3.5 fill-current" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      {/* Footer Navigation Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t">
        <Button
          variant="outline"
          size="sm"
          className="gap-2 cursor-pointer text-xs"
          onClick={() => window.print()}
        >
          <Printer className="size-3.5" />
          <span>Print Receipt</span>
        </Button>

        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            className="gap-2 cursor-pointer text-xs"
            onClick={() => (window.location.href = "/account/orders")}
          >
            <span>View All Orders</span>
          </Button>
          <Button
            size="sm"
            className="gap-2 cursor-pointer text-xs font-semibold"
            onClick={() => (window.location.href = "/categories")}
          >
            <ShoppingBag className="size-3.5" />
            <span>Continue Shopping</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
