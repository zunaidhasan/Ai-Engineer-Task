# Field normalization prompt (v1.0)
Normalize dates to ISO YYYY-MM-DD and currency codes to ISO 4217 (USD, EUR, INR...)
only when unambiguous. Keep every original value alongside the normalized one.
Ambiguous dates (e.g. 03/04/2025) stay null-normalized with the original preserved.
