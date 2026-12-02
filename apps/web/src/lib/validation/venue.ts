import { z } from "zod";

export const venueFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(5, "Use at least 5 characters.")
    .max(255, "Use 255 characters or fewer."),
  address: z
    .string()
    .trim()
    .min(5, "Use at least 5 characters.")
    .max(500, "Use 500 characters or fewer."),
  city: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters.")
    .max(255, "Use 255 characters or fewer."),
  country: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters.")
    .max(255, "Use 255 characters or fewer."),
});

export type VenueFormValues = z.infer<typeof venueFormSchema>;
