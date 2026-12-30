import { Schema, model } from 'mongoose';

export const ROLES = ['passenger', 'driver', 'admin'] as const;
export const TICKET_STATUS = ['ACTIVE', 'LISTED', 'TRANSFERRED', 'USED', 'CANCELLED', 'EXPIRED'] as const;
export const LISTING_STATUS = ['ACTIVE', 'PROCESSING', 'SOLD', 'CANCELLED'] as const;
/** A ticket in one of these states keeps its seat taken. */
export const SEAT_HOLDING_STATUS = ['ACTIVE', 'LISTED'] as const;
export type Role = (typeof ROLES)[number];

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    /** The Supabase account that signs in as this user. Missing on accounts from before Supabase until their owner returns. */
    authId: { type: String, unique: true, sparse: true },
    username: { type: String, unique: true, sparse: true, lowercase: true },
    phone: String,
    phoneVerified: { type: Boolean, default: false },
    /** `sessions` holds the Supabase sessions that have passed the second step. */
    twoStep: { method: { type: String, enum: ['totp', 'phone', 'email'] }, email: String, sessions: { type: [String], default: undefined } },
    /** The latest code sent to a second email. */
    code: {
      type: new Schema({ hash: String, purpose: String, email: String, tries: Number, sentAt: Date, expiresAt: Date }, { _id: false }),
      select: false,
    },
    /** The full number is never saved. */
    nid: { hash: { type: String, unique: true, sparse: true }, last4: String, method: String, verifiedAt: Date },
    role: { type: String, enum: ROLES, default: 'passenger' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Anyone may type a number, but only one account can prove it is theirs and sign in with it.
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phoneVerified: true } });

const stationSchema = new Schema(
  { name: { type: String, required: true }, lat: Number, lng: Number },
  { _id: false },
);

const trainSchema = new Schema({
  name: { type: String, required: true },
  number: { type: String, required: true, unique: true },
  stations: [stationSchema],
  assignedDriver: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  /** How far along its run the train last was, as reported by its Train Master. Minutes are on the timetable's clock. */
  progress: { runDate: String, offset: Number, delay: Number },
  location: {
    lat: Number,
    lng: Number,
    speed: Number,
    recordedAt: Date,
    receivedAt: Date,
  },
});

const historySchema = new Schema(
  {
    event: { type: String, required: true },
    from: { type: Schema.Types.ObjectId, ref: 'User' },
    to: { type: Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
    note: String,
  },
  { _id: false },
);

const ticketSchema = new Schema({
  ticketCode: { type: String, required: true, unique: true },
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  train: { type: Schema.Types.ObjectId, ref: 'Train', required: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  departureTime: { type: Date, required: true },
  /** Bangladesh date the train leaves its first station, which identifies the run whose seat this is. */
  runDate: String,
  seat: { type: String, required: true },
  seatClass: { type: String, required: true },
  originalPrice: { type: Number, required: true, min: 0 },
  status: { type: String, enum: TICKET_STATUS, default: 'ACTIVE', index: true },
  previousTicket: { type: Schema.Types.ObjectId, ref: 'Ticket' },
  history: [historySchema],
});

ticketSchema.index(
  { train: 1, runDate: 1, seat: 1 },
  { unique: true, partialFilterExpression: { runDate: { $exists: true }, status: { $in: [...SEAT_HOLDING_STATUS] } } },
);

const listingSchema = new Schema(
  {
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    seller: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    buyer: { type: Schema.Types.ObjectId, ref: 'User' },
    askingPrice: { type: Number, required: true, min: 1 },
    status: { type: String, enum: LISTING_STATUS, default: 'ACTIVE' },
    payment: { reference: String, status: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
listingSchema.index({ ticket: 1 }, { unique: true, partialFilterExpression: { status: 'ACTIVE' } });
listingSchema.index({ status: 1, createdAt: -1 });

/** A text RailX is waiting for, from one phone, for one session. */
const phoneCheckSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  sessionId: { type: String, required: true },
  purpose: { type: String, enum: ['verify', 'sign-in'], required: true },
  phone: { type: String, required: true },
  code: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
phoneCheckSchema.index({ user: 1, sessionId: 1, purpose: 1 }, { unique: true });
phoneCheckSchema.index({ phone: 1, code: 1 });

export const PhoneCheck = model('PhoneCheck', phoneCheckSchema);
export const User = model('User', userSchema);
export const Train = model('Train', trainSchema);
export const Ticket = model('Ticket', ticketSchema);
export const ResaleListing = model('ResaleListing', listingSchema);
