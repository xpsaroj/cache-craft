import { Controller, Post, Body, Query, Get, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { VenuesService } from './venues.service';
import { CreateVenueDto } from './dto/create-venue.dto';
import { SearchVenuesDto } from './dto/search-venues.dto';

@Controller('venues')
export class VenuesController {
  constructor(private readonly venuesService: VenuesService) { }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ORGANIZER')
  createVenue(@Body() dto: CreateVenueDto) {
    return this.venuesService.createVenue(dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ORGANIZER')
  searchVenues(@Query() dto: SearchVenuesDto) {
    return this.venuesService.searchVenue(dto);
  }
}
