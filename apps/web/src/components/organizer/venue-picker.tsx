"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Check, Plus, Search, X } from "lucide-react";
import { useForm } from "react-hook-form";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { createVenue, listVenues } from "@/lib/api/venues";
import { ApiError, getErrorMessage, getFieldErrors } from "@/lib/api/client";
import { useApiQuery } from "@/lib/hooks/use-api-query";
import { useToast } from "@/lib/toast/toast-provider";
import type { PaginatedResult, Venue } from "@/types/api";
import {
  venueFormSchema,
  type VenueFormValues,
} from "@/lib/validation/venue";
import { cn } from "@/lib/utils/cn";

interface VenuePickerProps {
  value: string;
  onChange: (venueId: string) => void;
  onBlur?: () => void;
  error?: string;
  initialVenue?: Venue | null;
  disabled?: boolean;
}

const PAGE_SIZE = 5;
const SEARCH_DEBOUNCE_MS = 350;

function VenueResultSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="rounded-lg border border-line p-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-3 w-64 max-w-full" />
        </div>
      ))}
    </div>
  );
}

function VenueDetails({ venue }: { venue: Venue }) {
  return (
    <>
      <p className="text-sm font-medium text-ink">{venue.name}</p>
      <p className="mt-0.5 text-xs leading-5 text-ink-muted">
        <span>{venue.address}</span> | <span>{venue.city}, {venue.country}</span>
      </p>
    </>
  );
}

interface VenueSearchResultsProps {
  query: string;
  selectedId: string;
  disabled: boolean;
  onSelect: (venue: Venue) => void;
  onCreate: () => void;
}

function VenueSearchResults({
  query,
  selectedId,
  disabled,
  onSelect,
  onCreate,
}: VenueSearchResultsProps) {
  const [page, setPage] = useState(1);
  const queryKey = JSON.stringify(["venues", query, page]);
  const { data, error, isLoading, isRefreshing, refresh } =
    useApiQuery<PaginatedResult<Venue>>(queryKey, (signal) =>
      listVenues(
        {
          query,
          page,
          limit: PAGE_SIZE,
        },
        signal,
      ),
    );

  const venues = data?.items ?? [];
  const pagination = data?.pagination;

  if (isLoading) {
    return <VenueResultSkeleton />;
  }

  if (error) {
    return (
      <Alert
        variant="error"
        title="Couldn't load venues"
        action={
          <Button variant="outline" size="sm" onClick={refresh}>
            Retry
          </Button>
        }
      >
        {error.message}
      </Alert>
    );
  }

  if (venues.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-surface px-4 py-8 text-center">
        <p className="text-sm font-medium text-ink">No venues found</p>
        <p className="mt-1 text-sm leading-6 text-ink-muted">
          {query
            ? `No venues match "${query}". You can create one instead.`
            : "There are no venues yet. Create the first one for your event."}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={onCreate}
          disabled={disabled}
        >
          <Plus className="size-4" aria-hidden />
          Create venue
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2" aria-busy={isRefreshing || undefined}>
      {venues.map((venue) => {
        const selected = venue.id === selectedId;

        return (
          <button
            key={venue.id}
            type="button"
            onClick={() => onSelect(venue)}
            disabled={disabled}
            className={cn(
              "flex w-full items-start justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors",
              selected
                ? "border-brand/40 bg-brand-soft"
                : "border-line bg-surface hover:border-line-strong hover:bg-surface-subtle",
              disabled ? "cursor-not-allowed opacity-60" : undefined,
            )}
          >
            <div className="min-w-0">
              <VenueDetails venue={venue} />
            </div>
            {selected ? (
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
                <Check className="size-3.5" aria-hidden />
                <span className="sr-only">Selected</span>
              </span>
            ) : (
              <span className="mt-0.5 shrink-0 text-xs font-medium text-ink-subtle">
                Select
              </span>
            )}
          </button>
        );
      })}

      {pagination ? (
        <div className="pt-2">
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            hasPreviousPage={pagination.hasPreviousPage}
            hasNextPage={pagination.hasNextPage}
            onPageChange={setPage}
            isLoading={isRefreshing}
          />
        </div>
      ) : null}
    </div>
  );
}

export function VenuePicker({
  value,
  onChange,
  onBlur,
  error,
  initialVenue = null,
  disabled = false,
}: VenuePickerProps) {
  const { toast } = useToast();
  const [selectedVenueCache, setSelectedVenueCache] = useState<Venue | null>(
    null,
  );
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const hasSearchInput = searchInput.trim().length > 0;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VenueFormValues>({
    resolver: zodResolver(venueFormSchema),
    defaultValues: { name: "", address: "", city: "", country: "" },
    mode: "onTouched",
  });

  const selectedVenue =
    selectedVenueCache?.id === value
      ? selectedVenueCache
      : initialVenue?.id === value
        ? initialVenue
        : null;

  const handleSelect = (venue: Venue) => {
    setSelectedVenueCache(venue);
    onChange(venue.id);
    onBlur?.();
  };

  const handleClear = () => {
    setSelectedVenueCache(null);
    onChange("");
    onBlur?.();
  };

  const openCreate = () => {
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const closeCreate = () => {
    setCreateError(null);
    setIsCreateOpen(false);
    reset();
  };

  const handleClearSearch = () => {
    setSearchInput("");
    setDebouncedQuery("");
    closeCreate();
  };

  const onCreateVenue = handleSubmit(async (values) => {
    setCreateError(null);

    try {
      const venue = await createVenue({
        name: values.name.trim(),
        address: values.address.trim(),
        city: values.city.trim(),
        country: values.country.trim(),
      });

      setSelectedVenueCache(venue);
      onChange(venue.id);
      onBlur?.();
      closeCreate();
      setSearchInput("");
      setDebouncedQuery("");
      toast({
        title: "Venue created",
        description: `${venue.name} is now selected for this event.`,
        variant: "success",
      });
    } catch (createVenueError) {
      if (createVenueError instanceof ApiError) {
        const fieldErrors = getFieldErrors(createVenueError);
        let mapped = false;

        for (const fieldError of fieldErrors) {
          const key = fieldError.field as keyof VenueFormValues;
          const message = fieldError.messages[0];

          if (
            message &&
            ["name", "address", "city", "country"].includes(key)
          ) {
            setError(key, { type: "server", message });
            mapped = true;
          }
        }

        if (!mapped) {
          setCreateError(getErrorMessage(createVenueError));
        }

        return;
      }

      setCreateError(getErrorMessage(createVenueError));
    }
  });

  return (
    <div className="space-y-4">
      <input
        type="hidden"
        value={value}
        readOnly
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
      />

      {selectedVenue || value ? (
        <FormField id="event-venue" label="Venue" error={error} required>
          {() => (
            <div>
              {selectedVenue ? (
                <div className="flex items-start justify-between gap-3 rounded-lg border border-brand/30 bg-brand-soft p-4">
                  <div className="flex min-w-0 gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-surface text-brand-strong">
                      <Building2 className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <VenueDetails venue={selectedVenue} />
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClear}
                    disabled={disabled}
                  >
                    <X className="size-4" aria-hidden />
                    Change
                  </Button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface-subtle p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      Selected venue
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-ink-muted">
                      {value}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClear}
                    disabled={disabled}
                  >
                    <X className="size-4" aria-hidden />
                    Change
                  </Button>
                </div>
              )}
            </div>
          )}
        </FormField>
      ) : null}

      <div className="rounded-xl border border-line bg-surface-subtle p-4 sm:p-5">
        <FormField
          id="venue-search"
          label="Search venues"
          error={value ? undefined : error}
        >
          {(fieldProps) => (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle"
                    aria-hidden
                  />
                  <Input
                    {...fieldProps}
                    type="text"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search by name, address, city, or country"
                    className="pl-9"
                    disabled={disabled}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {searchInput ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearSearch}
                    disabled={disabled}
                  >
                    <X className="size-4" aria-hidden />
                    Clear search
                  </Button>
                ) : null}
                
              </div>
            </div>
          )}
        </FormField>

        {debouncedQuery ? (
          <div className="mt-4">
            <VenueSearchResults
              key={debouncedQuery}
              query={debouncedQuery}
              selectedId={value}
              disabled={disabled}
              onSelect={handleSelect}
              onCreate={openCreate}
            />
          </div>
        ) : null}

        {isCreateOpen ? (
          <div className="mt-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Create a venue
                </h3>
                <p className="mt-1 text-sm leading-6 text-ink-muted">
                  Add the venue details once and select it for this event.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={closeCreate}
                aria-label="Close create venue form"
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>

            <div className="mt-4 space-y-4">
              {createError ? (
                <Alert variant="error" title="Couldn't create venue">
                  {createError}
                </Alert>
              ) : null}

              <FormField
                id="new-venue-name"
                label="Venue name"
                error={errors.name?.message}
                required
              >
                {(fieldProps) => (
                  <Input
                    {...fieldProps}
                    placeholder="The Grand Hall"
                    {...register("name")}
                  />
                )}
              </FormField>

              <FormField
                id="new-venue-address"
                label="Address"
                error={errors.address?.message}
                required
              >
                {(fieldProps) => (
                  <Input
                    {...fieldProps}
                    placeholder="123 Main Street"
                    {...register("address")}
                  />
                )}
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="new-venue-city"
                  label="City"
                  error={errors.city?.message}
                  required
                >
                  {(fieldProps) => (
                    <Input
                      {...fieldProps}
                      placeholder="San Francisco"
                      {...register("city")}
                    />
                  )}
                </FormField>

                <FormField
                  id="new-venue-country"
                  label="Country"
                  error={errors.country?.message}
                  required
                >
                  {(fieldProps) => (
                    <Input
                      {...fieldProps}
                      placeholder="United States"
                      {...register("country")}
                    />
                  )}
                </FormField>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  onClick={onCreateVenue}
                  isLoading={isSubmitting}
                >
                  Save venue
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={closeCreate}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
