import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { Connection, createConnection } from 'mongoose';
import { ModeratorAssignmentsService } from '../src/modules/administration/moderator-assignments.module';
import {
  ModeratorAssignment,
  ModeratorAssignmentSchema,
} from '../src/modules/administration/schemas/moderator-assignment.schema';
import {
  HotelBooking,
  HotelBookingSchema,
} from '../src/modules/hotel-bookings/schemas/hotel-booking.schema';
import { Hotel, HotelSchema } from '../src/modules/hotels/schemas/hotel.schema';
import {
  HotelRoom,
  HotelRoomSchema,
} from '../src/modules/hotels/schemas/room.schema';
import { todayUtc } from '../src/modules/hotels/stay-rules';
import { ReviewsService } from '../src/modules/reviews/reviews.service';
import {
  Review,
  ReviewSchema,
} from '../src/modules/reviews/schemas/review.schema';
import { User, UserSchema } from '../src/modules/users/schemas/user.schema';
import { UsersService } from '../src/modules/users/users.service';
import { seedDemoHotelReview } from '../src/scripts/seed-demo-hotel-review';

describe('Synthetic hotel review demo fixture', () => {
  jest.setTimeout(120_000);
  let mongo: MongoMemoryReplSet;
  let db: Connection;
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    db = await createConnection(mongo.getUri('giu_demo_test')).asPromise();
  });
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });

  it('rejects other databases; seeds one completed stay and lets the assigned moderator reply once', async () => {
    const other = db.useDb('giu_travel');
    await expect(
      seedDemoHotelReview(other, 'a@example.com', 'b@example.com'),
    ).rejects.toThrow('dedicated giu_demo');
    const users = db.model(User.name, UserSchema);
    const hotels = db.model(Hotel.name, HotelSchema);
    const rooms = db.model(HotelRoom.name, HotelRoomSchema);
    const assignments = db.model(
      ModeratorAssignment.name,
      ModeratorAssignmentSchema,
    );
    const bookings = db.model(HotelBooking.name, HotelBookingSchema);
    const reviews = db.model(Review.name, ReviewSchema);
    const [traveler, moderator, admin] = await users.create([
      {
        email: 'guest@example.com',
        fullName: 'Demo Guest',
        passwordHash: 'unused',
        roles: ['traveler'],
      },
      {
        email: 'mod@example.com',
        fullName: 'Demo Moderator',
        passwordHash: 'unused',
        roles: ['hotel_moderator'],
      },
      {
        email: 'admin@example.com',
        fullName: 'Demo Admin',
        passwordHash: 'unused',
        roles: ['admin'],
      },
    ]);
    const hotel = await hotels.create({
      name: 'Demo Hotel',
      address: 'Demo address',
      cityId: 'cairo',
      countryCode: 'EG',
      starRating: 4,
    });
    await assignments.create({
      userId: moderator._id,
      providerType: 'hotel',
      providerId: hotel._id,
      assignedBy: admin._id,
    });
    await rooms.create({
      hotelId: hotel._id,
      name: '101',
      type: 'Double',
      beds: 1,
      maxOccupancy: 2,
      pricePerNightMinor: 10000,
    });
    const first = await seedDemoHotelReview(
      db,
      traveler.email,
      moderator.email,
    );
    const again = await seedDemoHotelReview(
      db,
      traveler.email,
      moderator.email,
    );
    expect(first.created).toBe(true);
    expect(again).toMatchObject({
      created: false,
      bookingId: first.bookingId,
      reviewId: first.reviewId,
    });
    const booking = await bookings.findById(first.bookingId).lean();
    expect(booking).toMatchObject({ status: 'Completed', totalMinor: 20000 });
    expect(booking!.checkOut < todayUtc()).toBe(true);
    expect(booking!.paymentId).toBeUndefined();
    expect(await reviews.countDocuments()).toBe(1);
    expect(await hotels.findById(hotel.id).lean()).toMatchObject({
      ratingSum: 5,
      ratingCount: 1,
    });
    const service = new ReviewsService(
      reviews,
      bookings,
      hotels,
      users,
      db,
      new ModeratorAssignmentsService(assignments),
    );
    expect(
      await service.findForBooking(
        UsersService.view(traveler),
        first.bookingId,
      ),
    ).toMatchObject({ review: { rating: 5, reply: null } });
    const reply = await service.reply(
      UsersService.view(moderator),
      first.reviewId,
      { comment: 'Thank you for staying!' },
    );
    expect(reply).toMatchObject({ comment: 'Thank you for staying!' });
    await expect(
      seedDemoHotelReview(db, traveler.email, moderator.email),
    ).rejects.toThrow('replied to');
  });
});
