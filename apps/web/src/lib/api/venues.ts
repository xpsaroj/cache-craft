import type { PaginatedResult, Venue } from "@/types/api";
import { apiRequest, buildQueryString } from "./client";

export interface VenueListParams {
  query: string;
  page?: number;
  limit?: number;
}

export interface CreateVenueInput {
  name: string;
  address: string;
  city: string;
  country: string;
}

export function listVenues(
  params: VenueListParams,
  signal?: AbortSignal,
): Promise<PaginatedResult<Venue>> {
  return apiRequest<PaginatedResult<Venue>>(
    `/venues${buildQueryString({ ...params })}`,
    { signal },
  );
}

export function createVenue(input: CreateVenueInput): Promise<Venue> {
  return apiRequest<Venue>("/venues", {
    method: "POST",
    body: input,
  });
}
