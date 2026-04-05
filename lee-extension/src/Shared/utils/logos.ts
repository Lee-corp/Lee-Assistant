// Global in-memory cache for resolved logo URLs.
// Key: normalized domain or company name.
// Value: string (successful URL) or null (confirmed failure).
const logoCache = new Map<string, string | null>();

/**
 * Retrieves a resolved logo from the global cache.
 */
export const getCachedLogo = (key: string): string | null | undefined => {
  return logoCache.get(key);
};

/**
 * Sets a resolved logo result in the global cache.
 */
export const setCachedLogo = (key: string, result: string | null): void => {
  logoCache.set(key, result);
};

/**
 * Resolves potential logo URLs from a company name or website domain.
 * Returns an array of prioritized URLs to try sequentially.
 * 
 * @param nameOrWebsite The company name (e.g., "Google") or domain (e.g., "google.com")
 * @returns An array of URL strings for logo providers or empty array if input is invalid
 */
export const logoResolver = (nameOrWebsite?: string): string[] => {
  if (!nameOrWebsite) return [];

  // Clean the input: remove whitespace, convert to lowercase
  let cleaned = nameOrWebsite.trim().toLowerCase();
  if (!cleaned) return [];

  // If it's already a URL, extract the hostname
  let domain = cleaned;
  if (cleaned.startsWith("http")) {
    try {
      domain = new URL(cleaned).hostname;
    } catch {
      // Keep as is if URL is invalid
    }
  }

  // Remove "www." prefix if present
  domain = domain.replace(/^www\./, "");

  // If it doesn't look like a domain (no dot), try to normalize and append .com
  if (!domain.includes(".")) {
    const nameOnly = domain.replace(/[^a-z0-9]/g, "");
    if (!nameOnly) return [];
    domain = `${nameOnly}.com`;
  }

  // Return prioritized sources
  return [
    // Source 1: Google Favicon (highest coverage, supports sz=128)
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
    // Source 2: Icon Horse (High quality, returns 404 for missing ones)
    `https://icon.horse/icon/${domain}`,
    // Source 3: UpLead (Good for corporate logos, gives 404 for missing ones)
    `https://logo.uplead.com/${domain}`
  ];
};
