export type ConditionType = 'NEW' | 'PRE_OWNED';
export type CosmeticConditionType = 'LIKE_NEW' | 'EXCELLENT' | 'GOOD' | 'FAIR';
export type PaymentMethodType = 'COD' | 'FULL_ONLINE';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  heroTagline: string | null;
  displayOrder: number;
  isActive: boolean;
  _count?: { products: number };
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  label: string | null;
  condition: ConditionType;
  storageCapacity: string;
  color: string;
  priceInr: number;
  discountedPriceInr: number | null;
  effectivePriceInr: number;
  stock: number;
  isActive: boolean;
  isDefault: boolean;
  batteryHealthPct: number | null;
  cosmeticCondition: CosmeticConditionType | null;
  defectsOrIssues: string | null;
  functionalCondition: string | null;
}

export interface ProductImage {
  id: string;
  productId: string;
  variantId: string | null;
  url: string;
  publicId: string | null;
  sourceType: 'CLOUDINARY' | 'EXTERNAL_URL';
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  category: { id: string; name: string; slug: string };
  generation: string;
  condition: ConditionType;
  description: string;
  specs: Record<string, string>;
  warrantyDuration: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isFeatured: boolean;
  salesCount: number;
  viewCount: number;
  totalStock: number;
  inStock: boolean;
  minEffectivePriceInr: number;
  maxEffectivePriceInr: number;
  minOriginalPriceInr: number;
  primaryImage: ProductImage | null;
  images: ProductImage[];
  variants: ProductVariant[];
  averageRating: number;
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicStoreConfig {
  store: {
    storeName: string;
    tagline: string;
    supportEmail: string;
    whatsappNumber: string;
    warehouseCity: string;
    warehouseAddress: string;
    codAdvanceInr: number;
    fullPaymentDiscountInr: number;
    shippingFeeInr: number;
    announcementBanner: string | null;
    announcementActive: boolean;
    noReturnPolicySummary: string;
    cancellationPolicySummary: string;
    shippingPolicySummary: string;
  };
  delivery: {
    currency: 'INR';
    delhiCheckoutEnabled: boolean;
    haryanaVisible: boolean;
    haryanaCheckoutEnabled: boolean;
    gstConfigured: boolean;
    interstateBlockedMessage: string;
  };
  categories: Category[];
  integrations: {
    googleClientId: string | null;
    googleAuthEnabled: boolean;
    paymentProvider: 'cashfree' | 'razorpay';
    paymentEnv: 'sandbox' | 'live';
    paymentConfigured: boolean;
    whatsappCloudConfigured: boolean;
  };
}

export interface CustomerUser {
  id: string;
  role: 'CUSTOMER';
  name: string;
  email: string | null;
  phone: string | null;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  hasPassword: boolean;
  hasGoogleLinked: boolean;
}

export interface Address {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pinCode: string;
  isDefault: boolean;
}

export interface CartItem {
  id?: string;
  variantId: string;
  productId: string;
  productName: string;
  slug: string;
  categoryName: string;
  generation: string;
  condition: ConditionType;
  storageCapacity: string;
  color: string;
  batteryHealthPct: number | null;
  cosmeticCondition: CosmeticConditionType | null;
  unitPriceInr: number;
  originalPriceInr: number;
  quantity: number;
  lineTotalInr: number;
  availableStock: number;
  inStock: boolean;
  imageUrl: string | null;
}

export interface OrderItem {
  id: string;
  productId: string | null;
  variantId: string | null;
  productNameSnapshot: string;
  categoryNameSnapshot: string;
  generationSnapshot: string;
  skuSnapshot: string;
  conditionSnapshot: ConditionType;
  storageSnapshot: string;
  colorSnapshot: string;
  batteryHealthPctSnapshot: number | null;
  cosmeticConditionSnapshot: CosmeticConditionType | null;
  defectsSnapshot: string | null;
  functionalSnapshot: string | null;
  warrantySnapshot: string;
  imageUrlSnapshot: string | null;
  unitPriceInr: number;
  quantity: number;
  lineTotalInr: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingLine1: string;
  shippingLine2: string | null;
  shippingLandmark: string | null;
  shippingCity: string;
  shippingState: string;
  shippingPinCode: string;
  paymentMethod: PaymentMethodType;
  orderStatus:
    | 'PENDING'
    | 'CONFIRMED'
    | 'PROCESSING'
    | 'SHIPPED'
    | 'OUT_FOR_DELIVERY'
    | 'DELIVERED'
    | 'CANCELLED';
  paymentStatus:
    | 'PENDING'
    | 'ADVANCE_PAID'
    | 'FULLY_PAID'
    | 'COD_BALANCE_PENDING'
    | 'REFUNDED'
    | 'PARTIALLY_REFUNDED';
  subtotalInr: number;
  onlineDiscountInr: number;
  shippingFeeInr: number;
  totalAmountInr: number;
  codAdvanceInr: number;
  codRemainingInr: number;
  onlinePayableInr: number;
  onlinePaidInr: number;
  refundedAmountInr: number;
  courierCompany: string | null;
  trackingId: string | null;
  trackingUrl: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  gstApplied: boolean;
  gstinUsed: string | null;
  receiptTitle: string;
  createdAt: string;
  items: OrderItem[];
  payments: Array<{
    id: string;
    provider: string;
    environment: string;
    gatewayOrderId: string | null;
    gatewayPaymentId: string | null;
    amountInr: number;
    purpose: string;
    status: string;
    paidAt: string | null;
  }>;
  timelineEvents: Array<{
    id: string;
    status: string;
    title: string;
    description: string | null;
    createdBy: string;
    createdAt: string;
  }>;
  cancellationRequests: Array<{
    id: string;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    adminNote: string | null;
    refundProcessed: boolean;
    refundReference: string | null;
    createdAt: string;
    reviewedAt: string | null;
  }>;
}

export interface ReviewItem {
  id: string;
  productId: string;
  rating: number;
  title: string | null;
  comment: string;
  reviewerName: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
}
