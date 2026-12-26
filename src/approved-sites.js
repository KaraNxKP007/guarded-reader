// Rule 1: the reader only opens these hosts. The name must match exactly, so
// "www.example.com" is a different site from "example.com".
// Read a site's terms and its robots.txt before you add it here.
export const approvedSites = ['example.com'];

// Our own practice site. It is allowed only when a test or the demo asks for it.
export const testSite = 'http://localhost:4100';
