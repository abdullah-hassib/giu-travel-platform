import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { Connection, createConnection } from 'mongoose';
import {
  ModeratorAssignment,
  ModeratorAssignmentSchema,
} from '../modules/administration/schemas/moderator-assignment.schema';
import {
  HotelBooking,
  HotelBookingSchema,
} from '../modules/hotel-bookings/schemas/hotel-booking.schema';
import { Hotel, HotelSchema } from '../modules/hotels/schemas/hotel.schema';
import {
  HotelRoom,
  HotelRoomSchema,
} from '../modules/hotels/schemas/room.schema';
import { addDays, todayUtc } from '../modules/hotels/stay-rules';
import { Review, ReviewSchema } from '../modules/reviews/schemas/review.schema';
import { User, UserSchema } from '../modules/users/schemas/user.schema';

/** An explicitly synthetic historical stay. Never used to settle a real payment. */
export async function seedDemoHotelReview(
  db: Connection,
  travelerEmail: string,
  moderatorEmail: string,
) {
  if (!/^giu[_-]demo(?:[_-][a-z0-9_-]+)?$/i.test(db.name)) {
    throw new Error(
      'Use a dedicated giu_demo database, never a shared or production database.',
    );
  }
  const users = db.model(User.name, UserSchema);
  const assignments = db.model(
    ModeratorAssignment.name,
    ModeratorAssignmentSchema,
  );
  const hotels = db.model(Hotel.name, HotelSchema);
  const rooms = db.model(HotelRoom.name, HotelRoomSchema);
  const bookings = db.model(HotelBooking.name, HotelBookingSchema);
  const reviews = db.model(Review.name, ReviewSchema);
  await Promise.all(
    [users, assignments, hotels, rooms, bookings, reviews].map((model) =>
      model.init(),
    ),
  );

  return db.transaction(async (session) => {
    const traveler = await users
      .findOne({
        email: travelerEmail,
        roles: 'traveler',
        status: 'active',
        mustChangePassword: false,
      })
      .session(session);
    const moderator = await users
      .findOne({
        email: moderatorEmail,
        roles: 'hotel_moderator',
        status: 'active',
        mustChangePassword: false,
      })
      .session(session);
    if (!traveler || !moderator)
      throw new Error(
        'Create and activate both demo accounts first; complete any required password change.',
      );
    const assignment = await assignments
      .findOne({ userId: moderator._id, providerType: 'hotel' })
      .session(session);
    const hotel =
      assignment &&
      (await hotels
        .findOne({ _id: assignment.providerId, active: true })
        .session(session));
    if (!hotel)
      throw new Error('Assign the moderator an active demo hotel first.');
    const reference =
      'DEMO-' +
      createHash('sha256')
        .update(`${traveler.id}:${hotel.id}`)
        .digest('hex')
        .slice(0, 16)
        .toUpperCase();
    const existing = await bookings.findOne({ reference }).session(session);
    if (existing) {
      const review = await reviews
        .findOne({ bookingId: existing._id })
        .session(session);
      if (!review || review.hidden || review.reply)
        throw new Error(
          'The demo fixture already exists but is missing, hidden, or replied to; use a fresh demo traveler or hotel.',
        );
      return {
        bookingId: existing.id,
        reviewId: review.id,
        hotelId: hotel.id,
        reference,
        created: false,
      };
    }
    const room = await rooms
      .findOne({ hotelId: hotel._id, active: true })
      .sort({ _id: 1 })
      .session(session);
    if (!room)
      throw new Error('Add at least one active room to the demo hotel.');
    const today = todayUtc();
    const checkIn = addDays(today, -4),
      checkOut = addDays(today, -2);
    const nights = 2;
    const [booking] = await bookings.create(
      [
        {
          userId: traveler._id,
          guestName: traveler.fullName,
          hotelId: hotel._id,
          hotelName: hotel.name,
          reference,
          status: 'Completed',
          checkIn,
          checkOut,
          nights,
          rooms: [
            {
              roomId: room._id,
              name: room.name,
              type: room.type,
              adults: 1,
              childrenAges: [],
              pricePerNightMinor: room.pricePerNightMinor,
              subtotalMinor: nights * room.pricePerNightMinor,
            },
          ],
          totalMinor: nights * room.pricePerNightMinor,
          currency: 'USD',
          holdExpiresAt: new Date(`${checkIn}T00:10:00Z`),
          confirmedAt: new Date(`${checkIn}T00:00:00Z`),
          policies: {
            checkInTime: hotel.checkInTime,
            checkOutTime: hotel.checkOutTime,
            cancellationTiers: hotel.cancellationTiers,
          },
        },
      ],
      { session },
    );
    const [review] = await reviews.create(
      [
        {
          bookingId: booking._id,
          hotelId: hotel._id,
          userId: traveler._id,
          rating: 5,
          comment:
            'Demo review: friendly staff, a comfortable room and an excellent stay.',
        },
      ],
      { session },
    );
    await hotels.updateOne(
      { _id: hotel._id },
      { $inc: { ratingSum: 5, ratingCount: 1 } },
      { session },
    );
    return {
      bookingId: booking.id,
      reviewId: review.id,
      hotelId: hotel.id,
      reference,
      created: true,
    };
  });
}

async function main() {
  const uri = process.env.MONGODB_URI;
  const traveler = process.env.DEMO_TRAVELER_EMAIL?.trim().toLowerCase();
  const moderator = process.env.DEMO_MODERATOR_EMAIL?.trim().toLowerCase();
  if (
    process.env.DEMO_SEED_CONFIRM !== 'synthetic-demo-only' ||
    process.env.NODE_ENV === 'production' ||
    !uri ||
    !traveler ||
    !moderator
  ) {
    throw new Error(
      'Set DEMO_SEED_CONFIRM=synthetic-demo-only, MONGODB_URI, DEMO_TRAVELER_EMAIL and DEMO_MODERATOR_EMAIL in private local configuration.',
    );
  }
  const db = createConnection(uri, {
    serverSelectionTimeoutMS: 5000,
  });
  try {
    await db.asPromise();
    const result = await seedDemoHotelReview(db, traveler, moderator);
    console.log('Synthetic demo stay:', result);
  } finally {
    await db.close();
  }
}

if (require.main === module) {
  void main().catch(() => {
    // Connection errors can contain credentials; never log a raw failure.
    console.error(
      'Demo seed failed. Check dedicated giu_demo DB, connection, accounts, assignment, room and existing fixture.',
    );
    process.exitCode = 1;
  });
}
