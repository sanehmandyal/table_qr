import mongoose from "mongoose";

const { Schema } = mongoose;

const subscriptionPlanSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, default: "" },
    priceMonthlyPaise: { type: Number, required: true, min: 0 },
    priceYearlyPaise: { type: Number, required: true, min: 0 },
    maxTables: { type: Number, required: true, min: 1 },
    maxStaff: { type: Number, required: true, min: 1 },
    trialDays: { type: Number, default: 14 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const hotelSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    status: { type: String, enum: ["pending", "active", "suspended"], default: "active" },
    email: { type: String, required: true },
    phone: { type: String, default: null },
    address: { type: String, default: null },
    websiteUrl: { type: String, default: null },
    openingHours: { type: String, default: "09:00" },
    closingHours: { type: String, default: "23:00" },
    description: { type: String, default: null },
    timezone: { type: String, default: "Asia/Kolkata" },
    isAcceptingOrders: { type: Boolean, default: true },
    logoUrl: { type: String, default: null },
    coverImageUrl: { type: String, default: null },
    paymentQrUrl: { type: String, default: null },
    upiId: { type: String, default: "" },
    qrPaymentEnabled: { type: Boolean, default: false },
    currency: { type: String, default: "INR" },
    taxPercent: { type: Number, default: 5, min: 0, max: 100 },
    serviceChargePercent: { type: Number, default: 0, min: 0, max: 100 },
    onlinePaymentEnabled: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const hotelStaffSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", default: null, index: true },
    role: {
      type: String,
      enum: ["super_admin", "restaurant_admin", "hotel_manager", "manager", "waiter", "kitchen_staff"],
      required: true,
    },
    fullName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: "" },
    monthlySalaryPaise: { type: Number, default: 0, min: 0 },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    mfaSecretEnc: { type: String, default: null },
    mfaPendingSecretEnc: { type: String, default: null },
  },
  { timestamps: true }
);

const hotelSubscriptionSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, unique: true },
    planId: { type: Schema.Types.ObjectId, ref: "SubscriptionPlan", required: true },
    status: {
      type: String,
      enum: ["trialing", "active", "past_due", "expired", "cancelled"],
      default: "trialing",
    },
    billingCycle: { type: String, enum: ["monthly", "yearly"], default: "monthly" },
    trialEndsAt: { type: Date, default: null },
    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd: { type: Date, required: true },
    razorpaySubscriptionId: { type: String, default: null },
  },
  { timestamps: true }
);

const hotelPaymentConfigSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, unique: true },
    razorpayKeyId: { type: String, required: true },
    razorpayKeySecretEnc: { type: String, required: true },
    razorpayWebhookSecretEnc: { type: String, default: null },
  },
  { timestamps: true }
);

const diningTableSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    name: { type: String, required: true },
    tableNumber: { type: String, default: "" },
    capacity: { type: Number, default: 4, min: 1, max: 50 },
    qrToken: { type: String, required: true, unique: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
diningTableSchema.index({ hotelId: 1, name: 1 }, { unique: true });

const tableSessionSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: "DiningTable", required: true },
    sessionToken: { type: String, required: true, unique: true },
    status: { type: String, enum: ["open", "bill_requested", "closed"], default: "open" },
    openedBy: { type: Schema.Types.ObjectId, ref: "HotelStaff", default: null },
    closedBy: { type: Schema.Types.ObjectId, ref: "HotelStaff", default: null },
    openedAt: { type: Date, default: Date.now },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
tableSessionSchema.index({ hotelId: 1, tableId: 1, status: 1 });

const menuCategorySchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    name: { type: String, required: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const menuItemSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "MenuCategory", required: true },
    name: { type: String, required: true },
    description: { type: String, default: null },
    basePricePaise: { type: Number, required: true, min: 0 },
    dietary: { type: String, enum: ["veg", "non_veg", "vegan", "egg"], default: "veg" },
    imageUrl: { type: String, default: null },
    prepTimeMinutes: { type: Number, default: 15, min: 1, max: 180 },
    isPopular: { type: Boolean, default: false },
    isRecommended: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const menuVariantSchema = new Schema({
  hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
  itemId: { type: Schema.Types.ObjectId, ref: "MenuItem", required: true, index: true },
  name: { type: String, required: true },
  priceDeltaPaise: { type: Number, default: 0 },
  isAvailable: { type: Boolean, default: true },
});

const menuAddonSchema = new Schema({
  hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
  itemId: { type: Schema.Types.ObjectId, ref: "MenuItem", required: true, index: true },
  name: { type: String, required: true },
  pricePaise: { type: Number, required: true, min: 0 },
  isAvailable: { type: Boolean, default: true },
});

const orderSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: "DiningTable", required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "TableSession", required: true, index: true },
    orderNumber: { type: Number, required: true },
    invoiceNumber: { type: String, default: null },
    status: {
      type: String,
      enum: ["received", "accepted", "preparing", "ready", "served", "completed", "rejected", "cancelled"],
      default: "received",
    },
    rejectionReason: { type: String, default: null },
    subtotalPaise: { type: Number, required: true, min: 0 },
    taxPaise: { type: Number, required: true, min: 0 },
    serviceChargePaise: { type: Number, default: 0, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ["counter", "cash", "qr", "razorpay"], default: "counter" },
    paymentStatus: { type: String, enum: ["pending", "paid", "failed", "refunded"], default: "pending" },
    customerNotes: { type: String, default: null },
  },
  { timestamps: true }
);
orderSchema.index({ hotelId: 1, orderNumber: 1 }, { unique: true });

const orderItemSchema = new Schema({
  hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
  orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
  menuItemId: { type: Schema.Types.ObjectId, ref: "MenuItem", required: true },
  itemName: { type: String, required: true },
  variantName: { type: String, default: null },
  addonsJson: { type: Array, default: [] },
  unitPricePaise: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1, max: 50 },
  lineTotalPaise: { type: Number, required: true, min: 0 },
  notes: { type: String, default: null },
});

const waiterCallSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: "DiningTable", required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "TableSession", required: true },
    callType: { type: String, enum: ["waiter", "bill"], required: true },
    status: { type: String, enum: ["open", "acknowledged"], default: "open" },
  },
  { timestamps: true }
);

const paymentSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    paymentKind: { type: String, enum: ["food_order", "subscription"], required: true },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    amountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ["pending", "paid", "failed", "refunded"], default: "pending" },
  },
  { timestamps: true }
);

const webhookEventSchema = new Schema({
  eventId: { type: String, required: true, unique: true },
  source: { type: String, required: true },
  processedAt: { type: Date, default: Date.now },
});

const auditLogSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", default: null, index: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: "HotelStaff", default: null },
    actorRole: { type: String, default: null },
    action: { type: String, required: true },
    targetType: { type: String, default: null },
    targetId: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: null },
  },
  { timestamps: true }
);

const contactInquirySchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    hotelName: { type: String, default: null },
    phone: { type: String, default: null },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

const counterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

const staffTaskSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    staffId: { type: Schema.Types.ObjectId, ref: "HotelStaff", required: true, index: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    dueDate: { type: Date, default: null },
    status: { type: String, enum: ["pending", "in_progress", "completed"], default: "pending" },
    assignedBy: { type: Schema.Types.ObjectId, ref: "HotelStaff", default: null },
  },
  { timestamps: true }
);

const staffAttendanceSchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    staffId: { type: Schema.Types.ObjectId, ref: "HotelStaff", required: true, index: true },
    date: { type: String, required: true },
    status: { type: String, enum: ["present", "absent", "half_day", "leave"], required: true },
    notes: { type: String, default: "" },
    markedBy: { type: Schema.Types.ObjectId, ref: "HotelStaff", default: null },
  },
  { timestamps: true }
);
staffAttendanceSchema.index({ hotelId: 1, staffId: 1, date: 1 }, { unique: true });

const staffSalarySchema = new Schema(
  {
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    staffId: { type: Schema.Types.ObjectId, ref: "HotelStaff", required: true, index: true },
    month: { type: String, required: true },
    baseSalaryPaise: { type: Number, required: true, min: 0 },
    workingDays: { type: Number, default: 30, min: 1 },
    presentDays: { type: Number, default: 0, min: 0 },
    halfDays: { type: Number, default: 0, min: 0 },
    absentDays: { type: Number, default: 0, min: 0 },
    leaveDays: { type: Number, default: 0, min: 0 },
    bonusPaise: { type: Number, default: 0, min: 0 },
    deductionPaise: { type: Number, default: 0, min: 0 },
    netPayPaise: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ["generated", "paid"], default: "generated" },
    paidAt: { type: Date, default: null },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);
staffSalarySchema.index({ hotelId: 1, staffId: 1, month: 1 }, { unique: true });

export const SubscriptionPlan =
  mongoose.models.SubscriptionPlan || mongoose.model("SubscriptionPlan", subscriptionPlanSchema);
export const Hotel = mongoose.models.Hotel || mongoose.model("Hotel", hotelSchema);
export const HotelStaff =
  mongoose.models.HotelStaff || mongoose.model("HotelStaff", hotelStaffSchema);
export const HotelSubscription =
  mongoose.models.HotelSubscription || mongoose.model("HotelSubscription", hotelSubscriptionSchema);
export const HotelPaymentConfig =
  mongoose.models.HotelPaymentConfig ||
  mongoose.model("HotelPaymentConfig", hotelPaymentConfigSchema);
export const DiningTable =
  mongoose.models.DiningTable || mongoose.model("DiningTable", diningTableSchema);
export const TableSession =
  mongoose.models.TableSession || mongoose.model("TableSession", tableSessionSchema);
export const MenuCategory =
  mongoose.models.MenuCategory || mongoose.model("MenuCategory", menuCategorySchema);
export const MenuItem = mongoose.models.MenuItem || mongoose.model("MenuItem", menuItemSchema);
export const MenuVariant =
  mongoose.models.MenuVariant || mongoose.model("MenuVariant", menuVariantSchema);
export const MenuAddon = mongoose.models.MenuAddon || mongoose.model("MenuAddon", menuAddonSchema);
export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
export const OrderItem = mongoose.models.OrderItem || mongoose.model("OrderItem", orderItemSchema);
export const WaiterCall =
  mongoose.models.WaiterCall || mongoose.model("WaiterCall", waiterCallSchema);
export const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);
export const WebhookEvent =
  mongoose.models.WebhookEvent || mongoose.model("WebhookEvent", webhookEventSchema);
export const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);
export const ContactInquiry =
  mongoose.models.ContactInquiry || mongoose.model("ContactInquiry", contactInquirySchema);
export const Counter = mongoose.models.Counter || mongoose.model("Counter", counterSchema);
export const StaffTask =
  mongoose.models.StaffTask || mongoose.model("StaffTask", staffTaskSchema);
export const StaffAttendance =
  mongoose.models.StaffAttendance || mongoose.model("StaffAttendance", staffAttendanceSchema);
export const StaffSalary =
  mongoose.models.StaffSalary || mongoose.model("StaffSalary", staffSalarySchema);

export async function nextHotelOrderNumber(hotelId) {
  const doc = await Counter.findOneAndUpdate(
    { key: `order:${hotelId}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return doc.seq;
}
