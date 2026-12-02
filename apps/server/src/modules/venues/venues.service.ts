import { Injectable, Inject } from '@nestjs/common';
import { and, count, ilike, or } from 'drizzle-orm';

import { DRIZZLE } from 'src/database/database.constants';
import type { DrizzleDb } from 'src/database/database.types';
import { venues } from 'src/database/schema';
import { CreateVenueDto } from './dto/create-venue.dto';
import { SearchVenuesDto } from './dto/search-venues.dto';
import { createPaginatedResult } from 'src/common/utils/create-paginated-result';

@Injectable()
export class VenuesService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) { }

  async createVenue(dto: CreateVenueDto) {
    const [venue] = await this.db
      .insert(venues)
      .values({
        ...dto,
      })
      .returning({
        id: venues.id,
        name: venues.name,
        address: venues.address,
        city: venues.city,
        country: venues.country,
      });

    return venue;
  }

  async searchVenue(dto: SearchVenuesDto) {
    const { page, limit } = dto;
    const searchTerm = `%${dto.query.trim()}%`;

    const where = or(
      ilike(venues.name, searchTerm),
      ilike(venues.address, searchTerm),
      ilike(venues.city, searchTerm),
      ilike(venues.country, searchTerm),
    );

    const offset = (page - 1) * limit;

    const [items, [{ totalItems }]] = await Promise.all([
      this.db
        .select({
          id: venues.id,
          name: venues.name,
          address: venues.address,
          city: venues.city,
          country: venues.country,
        })
        .from(venues)
        .where(where)
        .limit(limit)
        .offset(offset),

      this.db
        .select({
          totalItems: count(),
        })
        .from(venues)
        .where(where),
    ]);

    return createPaginatedResult(items, {
      page,
      limit,
      totalItems,
    });
  }
}
